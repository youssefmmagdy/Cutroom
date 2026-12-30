// Ways to trim beyond pulling an edge: slide, ripple, stretch, join, and the nearest cut to the playhead. Nothing here touches the window.
import { changeTogether, edgeRoom, endingWith, entriesOf, inStep, mapClips, movedEdges, near, neighbours, place, rollCut, startingWith, withFades, withGroups } from './arrange.js';
import { shiftRow } from './source-edits.js';
import { shiftKeys } from './keyframes.js';
import { cleanCurve, clipLength, clipSpeed, clipStep, continues, elapsedAt, frameEdge, isFrozen, mainTrackId, onFrame, roundTime, sourceAfter, sourceLimit, speedLimits, trackEntries, trimRoom } from './project-model.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const isMain = ({ track }) => track.id === mainTrackId;
const find = (project, id) => entriesOf(project).find(({ clip }) => clip.id === id);
const without = (project, ids) => ({ ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.filter(({ id }) => !ids.has(id)) })) });
export const isStill = (clip, asset) => !asset || asset.kind === 'image' || isFrozen(clip);

// A clip moves between its neighbours: the one before gets longer or shorter, the one after makes up for it. On an upper row a side can
// also be free.
export function slideClip(project, assets, id, by) {
  const entry = find(project, id);
  if (!entry || entry.track.locked) return null;
  const [before] = neighbours(project, id, 'in') ?? [];
  const [, after] = neighbours(project, id, 'out') ?? [];
  if (isMain(entry) ? !before || !after : !before && !after) return null;
  const all = entriesOf(project);
  const [lefts, rights] = [before ? endingWith(all, before) : [], after ? startingWith(all, after) : []];
  let [low, high] = edgeRoom(assets, lefts, rights);
  const others = trackEntries(entry.track).filter((item) => item.clip.id !== id);
  if (!before) low = Math.max(low, Math.max(0, ...others.filter(({ end }) => end <= entry.start + 0.002).map(({ end }) => end)) - entry.start);
  if (!after) high = Math.min(high, ...others.filter(({ start }) => start >= entry.end - 0.002).map(({ start }) => start - entry.end));
  const shift = clamp(by, low, high);
  const changed = movedEdges(lefts, rights, shift);
  // On the main row the place comes from the clips before. Everywhere else it is written down.
  const mates = all.filter((other) => !other.track.locked && !isMain(other) && !changed.has(other.clip.id) && (other.clip.id === id || inStep(entry, other)));
  const next = mapClips(without(project, new Set(mates.filter((other) => other.clip.id !== id).map(({ clip }) => clip.id))), (clip) => changed.get(clip.id) ?? (clip.id === id && clip.start !== undefined ? { ...clip, start: roundTime(clip.start + shift) } : clip));
  return place(next, mates.filter((other) => other.clip.id !== id).map(({ track, clip, start }) => ({ track, clip: { ...clip, start: roundTime(start + shift) } })));
}

// Pulls an edge, and everything after it on the row follows. `value` is the new start or end in the file.
export function rippleTrim(project, assets, id, edge, value) {
  const entry = find(project, id);
  if (!entry || entry.track.locked) return null;
  const { clip, track, start, end } = entry;
  const asset = assets.get(clip.assetId);
  const least = Math.min(clipStep(asset), clip.out - clip.in);
  const updated = { ...clip, [edge]: roundTime(edge === 'in' ? clamp(value, isStill(clip, asset) ? -1e6 : 0, clip.out - least) : clamp(value, clip.in + least, sourceLimit(clip, asset) ?? 1e6)) };
  const by = roundTime(clipLength(updated) - (end - start));
  if (Math.abs(by) < 0.000002) return project;
  const fit = (item) => withFades(item.in < 0 ? { ...shiftKeys(item, -item.in), in: 0, out: roundTime(item.out - item.in) } : item);
  if (isMain(entry)) return changeTogether(project, assets, id, fit(updated), withGroups(project, new Set([id])));
  // Its own linked sound gets the same edge and stays under its picture.
  const mates = entriesOf(project).filter((other) => !isMain(other) && !other.track.locked && inStep(entry, other) && other.clip.assetId === clip.assetId);
  const follow = (other) => {
    const next = { ...other.clip, ...(near(other.clip[edge], clip[edge]) && { [edge]: updated[edge] }) };
    return withFades({ ...next, start: roundTime(start + elapsedAt(updated, next.in)) });
  };
  const change = (state) => place(mapClips(without(state, new Set(mates.map((other) => other.clip.id))), (item) => item.id === id ? fit(updated) : item), mates.map((other) => ({ track: other.track, clip: follow(other) })));
  if (by < 0) return shiftRow(change(project), track.id, end, by);
  const moved = shiftRow(project, track.id, end, by);
  return moved && change(moved);
}

// Pulls an edge without changing what is seen: the same content fills the new length at another speed. Pictures and text last longer,
// and their keyframes spread out with them.
export function stretchClip(project, assets, id, edge, time, rate) {
  const entry = find(project, id);
  if (!entry || entry.track.locked) return null;
  const { clip, track, start, end } = entry;
  const asset = assets.get(clip.assetId);
  const old = end - start;
  const rest = trackEntries(track).filter((item) => item.clip.id !== id);
  const floor = isMain(entry) ? -Infinity : Math.max(0, ...rest.filter((item) => item.end <= start + 0.002).map((item) => item.end));
  const roof = isMain(entry) ? Infinity : Math.min(Infinity, ...rest.filter((item) => item.start >= end - 0.002).map((item) => item.start));
  const at = clamp(onFrame(time, rate), floor, roof);
  let length = edge === 'in' ? end - at : at - start;
  const still = isStill(clip, asset);
  const speeds = clip.curve ? clip.curve.map(({ speed }) => speed) : [clipSpeed(clip)];
  if (!still) length = clamp(length, old * Math.max(...speeds) / speedLimits[1], old * Math.min(...speeds) / speedLimits[0]);
  length = Math.max(length, 1 / rate);
  // Within the limits of the speed it ends on a whole picture too.
  if (!still && !near(at, edge === 'in' ? end - length : start + length, 0.000002)) length = (length > old ? Math.floor : Math.ceil)(length * rate - 0.00001 * Math.sign(length - old)) / rate;
  const by = old / length;
  if (near(by, 1, 0.0000001)) return project;
  const next = { ...clip, ...(edge === 'in' && clip.start !== undefined && { start: roundTime(end - length) }) };
  if (still) {
    const spread = (moment) => roundTime(clip.in + (moment - clip.in) / by);
    next.out = roundTime(clip.in + length);
    if (clip.keys) next.keys = Object.fromEntries(Object.entries(clip.keys).map(([name, points]) => [name, points.map((point) => ({ ...point, time: Math.max(0, spread(point.time)) }))]));
  } else if (clip.curve) {
    next.curve = cleanCurve(clip.curve.map((point) => ({ ...point, speed: point.speed * by })));
    // The speeds of a curve are rounded, so the last hair of the content makes up for it.
    next.out = roundTime(Math.min(sourceAfter(next, length), sourceLimit(clip, asset) ?? Infinity));
  } else next.speed = roundTime(clipSpeed(clip) * by);
  if (near(next.speed ?? 0, 1, 0.000002)) delete next.speed;
  return changeTogether(project, assets, id, withFades(next), withGroups(project, new Set([id])));
}

// What two halves of a split have for themselves. In everything else they have to be the same to be joined without a loss.
const ownParts = new Set(['id', 'in', 'out', 'start', 'fadeIn', 'fadeOut', 'motionIn', 'motionOut', 'soundBlend', 'group', 'count']);
export function goesOn(left, right) {
  const [a, b] = [left.clip, right.clip];
  if (left.track.kind !== right.track.kind || !near(left.end, right.start)) return false;
  if (a.assetId === undefined ? b.assetId === undefined && a.text === b.text && near(a.out, b.in) : isFrozen(a) && isFrozen(b) && a.assetId === b.assetId && near(a.freeze, b.freeze) && near(a.out, b.in)) return true;
  return continues(left, right);
}
const looksOf = (clip) => JSON.stringify(Object.entries(clip).filter(([name]) => !ownParts.has(name)).sort(([a], [b]) => a < b ? -1 : 1));
function merged(a, b) {
  const { fadeIn, fadeOut, motionOut, soundBlend, group, ...clip } = a;
  const fades = { fadeIn: fadeIn ?? 0, fadeOut: b.fadeOut ?? 0 };
  const owner = group ?? b.group;
  return { ...clip, out: b.out, ...((fades.fadeIn || fades.fadeOut) && fades), ...(b.motionOut && { motionOut: b.motionOut }), ...(b.soundBlend && { soundBlend: b.soundBlend }), ...(owner && { group: owner }) };
}

function joinPair(project, left, right) {
  const all = entriesOf(project);
  const pairs = [[left, right]];
  for (const mate of all) if (!mate.track.locked && inStep(left, mate)) {
    const other = all.find((item) => item.track.id === mate.track.id && item.clip.id !== mate.clip.id && inStep(right, item) && goesOn(mate, item));
    if (other) pairs.push([mate, other]);
  }
  const joined = new Map(pairs.map(([a, b]) => [a.clip.id, merged(a.clip, b.clip)]));
  const gone = new Set(pairs.map(([, b]) => b.clip.id));
  const [group, old] = [left.clip.group, right.clip.group];
  let next = mapClips(without(project, gone), (clip) => joined.get(clip.id) ?? (group && old && clip.group === old ? { ...clip, group } : clip));
  const link = project.transitions.find(({ from }) => from === left.clip.id);
  next = { ...next, transitions: project.transitions.filter((edit) => edit !== link || edit.to !== right.clip.id).map((edit) => edit.from === right.clip.id ? { ...edit, from: left.clip.id } : edit) };
  const [a, b] = [left.clip, right.clip];
  const lost = [looksOf(a) !== looksOf(b) && 'look', (a.fadeOut || b.fadeIn || a.motionOut || b.motionIn) && 'fades', link?.to === b.id && 'transition'].filter(Boolean);
  return { next, lost };
}

// Joins neighbours that are one running shot. With `ids` only at cuts where a chosen clip is involved. The answer says how many cuts went
// and what of the later clips was given up.
export function joinClips(project, trackId, ids) {
  let next = project;
  let count = 0;
  let last;
  const lost = new Set();
  const track = project.tracks.find(({ id }) => id === trackId);
  if (!track || track.locked) return { next, count, lost: [] };
  // With several chosen clips both sides of a cut have to be chosen.
  const wanted = (a, b) => !ids || (ids.size > 1 ? ids.has(a) && ids.has(b) : ids.has(a) || ids.has(b));
  const was = new Map();
  for (let index = 0; ;) {
    const list = trackEntries(next.tracks.find(({ id }) => id === trackId)).sort((a, b) => a.start - b.start);
    const [left, right] = [list[index], list[index + 1]];
    if (!right) break;
    if (!wanted(was.get(left.clip.id) ?? left.clip.id, right.clip.id) || !goesOn(left, right)) { index++; continue; }
    const result = joinPair(next, left, right);
    next = result.next;
    for (const what of result.lost) lost.add(what);
    was.set(left.clip.id, right.clip.id);
    last = left.clip.id;
    count++;
  }
  return { next, count, lost: [...lost], id: last };
}

// The cut or edge of a row that is nearest to a moment, or of one clip on it.
export function nearestEdge(project, trackId, time, id) {
  const track = project.tracks.find((lane) => lane.id === trackId);
  if (!track) return;
  const list = trackEntries(track);
  const edges = list.filter(({ clip }) => !id || clip.id === id).flatMap((entry) => ['in', 'out'].map((edge) => ({ entry, edge, at: edge === 'in' ? entry.start : entry.end })))
    // The main video starts at zero, whatever is trimmed there.
    .filter(({ entry, edge }) => track.id !== mainTrackId || edge === 'out' || entry.start > 0.002);
  return edges.sort((a, b) => Math.abs(a.at - time) - Math.abs(b.at - time))[0];
}
// Brings that cut to a moment. Between two clips it rolls, a free edge is trimmed. `reached` is false where the footage ended before.
export function edgeTo(project, assets, { entry, edge }, time, rate) {
  const at = onFrame(time, rate);
  const { clip, track } = entry;
  if (track.locked) return null;
  let next;
  if (neighbours(project, clip.id, edge)) next = rollCut(project, assets, clip.id, edge, at);
  else {
    const asset = assets.get(clip.assetId);
    const still = isStill(clip, asset);
    const least = Math.min(clipStep(asset), clip.out - clip.in);
    const value = trimRoom(track, clip, edge, frameEdge(entry, edge, at, rate));
    const limited = edge === 'in' ? clamp(value, still ? -1e6 : 0, clip.out - least) : clamp(value, clip.in + least, sourceLimit(clip, asset) ?? 1e6);
    let updated = { ...clip, [edge]: roundTime(limited), ...(edge === 'in' && { start: roundTime(Math.max(0, clip.start + elapsedAt(clip, limited))) }) };
    if (updated.in < 0) updated = { ...shiftKeys(updated, -updated.in), in: 0, out: roundTime(updated.out - updated.in) };
    next = changeTogether(project, assets, clip.id, withFades(updated), withGroups(project, new Set([clip.id])));
  }
  const now = next && find(next, clip.id);
  return next && { next, reached: near(edge === 'in' ? now.start : now.end, at, 0.5 / rate) };
}

// How much footage a cut has beyond it: before the start of the right clip and after the end of the left one, in seconds of the timeline.
export function footageAround(assets, left, right) {
  const still = (entry) => isStill(entry.clip, assets.get(entry.clip.assetId));
  return { left: left && (still(left) ? Infinity : Math.max(0, elapsedAt(left.clip, sourceLimit(left.clip, assets.get(left.clip.assetId))) - (left.end - left.start))),
    right: right && (still(right) ? Infinity : Math.max(0, -elapsedAt(right.clip, 0))) };
}
