// Items that belong together: moving, trimming, splitting and grouping several at once.
import { shiftKeys } from './keyframes.js';
import { addTrack, adjustRipple, clipFades, clipLength, clipStep, elapsedAt, fileShift, freezeClip, isFrozen, mainTrackId, roomFor, roundTime, sourceAfter, sourceLimit, splitClip, trackEntries, withClips } from './project-model.js';

export const near = (a, b, room = 0.002) => Math.abs(a - b) <= room;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const entriesOf = (project) => project.tracks.flatMap(trackEntries);
const isMain = ({ track }) => track.id === mainTrackId;
export const mapClips = (project, change) => ({ ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.map(change) })) });

// The chosen items, and everything that is grouped with one of them.
export function withGroups(project, ids) {
  const clips = project.tracks.flatMap((track) => track.clips);
  const groups = new Set(clips.filter(({ id, group }) => group && ids.has(id)).map(({ group }) => group));
  return groups.size ? new Set([...ids, ...clips.filter(({ group }) => groups.has(group)).map(({ id }) => id)]) : new Set(ids);
}
const ungrouped = ({ group, ...clip }) => clip;
export function groupItems(project, ids, name = crypto.randomUUID()) {
  return mapClips(project, (clip) => ids.has(clip.id) ? { ...clip, group: name } : clip);
}
export function ungroupItems(project, ids) {
  const all = withGroups(project, ids);
  return mapClips(project, (clip) => clip.group && all.has(clip.id) ? ungrouped(clip) : clip);
}

// Sound that was taken out of a video and still plays at the same moment as its picture. The sound of another recording of
// that moment counts too.
export function inStep(entry, other) {
  const [a, b] = [entry.clip, other.clip];
  if (a.id === b.id || !a.group || a.group !== b.group || isFrozen(a) || isFrozen(b)) return false;
  const by = fileShift(a, b);
  return by !== undefined && near(other.start - entry.start, elapsedAt(a, b.in + by), 0.02);
}

// An empty row goes away, except the main one.
export function tidyRow(next, id) {
  const track = next.tracks.find((lane) => lane.id === id);
  if (!track || track.clips.length || id === mainTrackId) return next;
  return { ...next, tracks: next.tracks.filter((lane) => lane !== track) };
}

// After any edit: a row that lost its last clip goes away with it. A row that was empty before stays, so a new one can wait for its first clip.
export function tidyRows(before, after) {
  if (before.tracks === after.tracks) return after;
  return before.tracks.reduce((next, { id, clips }) => clips.length ? tidyRow(next, id) : next, after);
}

const without = (project, ids) => ({ ...project, tracks: project.tracks.map((track) => track.clips.some(({ id }) => ids.has(id)) ? { ...track, clips: track.clips.filter(({ id }) => !ids.has(id)) } : track) });
// Puts items back on their own row, or on another one where there is room.
export function place(project, items) {
  let next = project;
  for (const { clip, track: home } of items) {
    const fits = (lane) => lane && lane.id !== mainTrackId && lane.kind === home.kind && !lane.locked && roomFor(lane.clips, clip);
    let track = next.tracks.find(({ id }) => id === home.id);
    if (!fits(track)) track = next.tracks.find(fits);
    if (!track) ({ next, track } = addTrack(next, home.kind));
    next = withClips(next, track.id, [...track.clips, clip]);
  }
  return next;
}

// After any edit: what is grouped with a clip of the main video goes along when that clip gets another place.
export function keepTogether(before, after) {
  if (before.tracks === after.tracks || !after.tracks.some((track) => track.clips.some(({ group }) => group))) return after;
  const count = new Map();
  for (const { clips } of after.tracks) for (const { group } of clips) if (group) count.set(group, (count.get(group) ?? 0) + 1);
  const next = [...count.values()].includes(1) ? mapClips(after, (clip) => count.get(clip.group) === 1 ? ungrouped(clip) : clip) : after;
  const old = new Map(entriesOf(before).map((entry) => [entry.clip.id, entry]));
  const now = entriesOf(next);
  const anchors = now.filter((entry) => entry.clip.group && isMain(entry) && old.has(entry.clip.id) && isMain(old.get(entry.clip.id)));
  const moved = [];
  for (const entry of now) {
    const was = old.get(entry.clip.id);
    // What the edit itself moved stays where the edit put it.
    if (!entry.clip.group || isMain(entry) || entry.track.locked || !was || isMain(was) || !near(was.start, entry.start, 0.000002)) continue;
    const far = ({ clip }) => { const { start, end } = old.get(clip.id); return Math.max(start - was.start, was.start - end, 0); };
    const anchor = anchors.filter(({ clip }) => clip.group === entry.clip.group).sort((a, b) => far(a) - far(b))[0];
    const by = anchor ? anchor.start - old.get(anchor.clip.id).start : 0;
    if (Math.abs(by) > 0.000002) moved.push({ track: entry.track, clip: { ...entry.clip, start: roundTime(Math.max(0, entry.start + by)) } });
  }
  return moved.length ? place(without(next, new Set(moved.map(({ clip }) => clip.id))), moved) : next;
}

// Moves several items by the same time. The dragged one decides how far and can change its row, the others keep theirs.
// Clips of the main video move as one block between the others. The answer is null when that is not possible.
export function moveTogether(project, ids, cues, leaderId, position) {
  const all = entriesOf(project);
  const chosen = all.filter(({ clip }) => ids.has(clip.id));
  const leader = chosen.find(({ clip }) => clip.id === leaderId) ?? project.captions.find(({ id }) => id === leaderId);
  if (!leader || chosen.some(({ track }) => track.locked)) return null;
  const main = chosen.filter(isMain);
  const free = chosen.filter((entry) => !isMain(entry));
  const lead = leader.track && !isMain(leader) ? leader : undefined;
  let by = (position.time ?? leader.start) - leader.start;
  let next = without(project, ids);
  let placed = [];
  let shift = () => by;
  const rowFor = (clip, home, row) => {
    const target = position.track !== undefined && next.tracks.find((track) => track.id === position.track);
    if (target && target.kind === home.kind && !target.locked && roomFor(target.clips, clip)) return withClips(next, target.id, [...target.clips, clip]);
    if (row === undefined) return place(next, [{ clip, track: home }]);
    const added = addTrack(next, home.kind, row);
    return withClips(added.next, added.track.id, [clip]);
  };
  if (main.length === 1 && leader.track && isMain(leader) && position.track !== mainTrackId && (position.track !== undefined || position.row !== undefined)) {
    // Out of the main video, onto another row.
    next = adjustRipple(next, leader.end, leader.start - leader.end);
    if (!next) return null;
    next = rowFor({ ...leader.clip, start: roundTime(Math.max(0, leader.start + by)) }, leader.track, position.row);
  } else if (main.length) {
    const rest = next.tracks.find(({ id }) => id === mainTrackId).clips;
    let index;
    if (leader.track && isMain(leader)) index = leader.track.clips.slice(0, position.index).filter(({ id }) => !ids.has(id)).length;
    else {
      const cuts = rest.reduce((list, clip) => [...list, list.at(-1) + clipLength(clip)], [0]);
      const wanted = main[0].start + by;
      index = cuts.reduce((best, cut, i) => Math.abs(cut - wanted) < Math.abs(cuts[best] - wanted) ? i : best, 0);
    }
    next = withClips(next, mainTrackId, [...rest.slice(0, index), ...main.map(({ clip }) => clip), ...rest.slice(index)]);
    const now = new Map(entriesOf(next).map((entry) => [entry.clip.id, entry.start]));
    const far = (start, entry) => Math.max(entry.start - start, start - entry.end, 0);
    shift = (start) => { const anchor = main.toSorted((a, b) => far(start, a) - far(start, b))[0]; return now.get(anchor.clip.id) - anchor.start; };
  } else if (lead && position.track === mainTrackId && lead.track.kind === 'video') {
    // Into the main video.
    const lane = next.tracks.find(({ id }) => id === mainTrackId);
    if (lane.locked) return null;
    const { start, ...clip } = lead.clip;
    const clips = lane.clips.toSpliced(position.index, 0, clip);
    next = withClips(next, mainTrackId, clips);
    const at = trackEntries(next.tracks.find(({ id }) => id === mainTrackId))[Math.min(position.index, clips.length - 1)].start;
    next = adjustRipple(next, at, clipLength(clip));
    if (!next) return null;
    by = at - lead.start;
  } else {
    by = Math.max(by, -Math.min(...free.map(({ start }) => start), ...project.captions.filter(({ id }) => cues.has(id)).map(({ start }) => start)));
    if (lead) next = rowFor({ ...lead.clip, start: roundTime(Math.max(0, lead.start + by)) }, lead.track, position.row);
  }
  const done = new Set(entriesOf(next).map(({ clip }) => clip.id));
  placed = free.filter(({ clip }) => !done.has(clip.id)).map(({ clip, track, start }) => ({ track, clip: { ...clip, start: roundTime(Math.max(0, start + shift(start))) } }));
  next = place(next, placed);
  for (const { track } of free) next = tidyRow(next, track.id);
  const captions = cues.size ? next.captions.map((cue) => {
    if (!cues.has(cue.id)) return cue;
    const start = roundTime(Math.max(0, cue.start + shift(cue.start)));
    return { ...cue, start, end: roundTime(start + cue.end - cue.start) };
  }).sort((a, b) => a.start - b.start) : next.captions;
  return { ...next, captions };
}

const timing = ['in', 'out', 'speed', 'curve'];
export const withFades = (clip) => clip.fadeIn || clip.fadeOut ? { ...clip, ...clipFades(clip) } : clip;
// Changes one item. When its length changes, the chosen items go along: linked sound keeps step with its picture, and
// other items that start or end at the same moment get the same new start or end.
export function changeTogether(project, assets, id, updated, ids) {
  const all = entriesOf(project);
  const entry = all.find(({ clip }) => clip.id === id);
  const { clip, track, start, end } = entry;
  const retimed = updated.assetId === clip.assetId && timing.some((key) => JSON.stringify(updated[key]) !== JSON.stringify(clip[key]));
  const mates = retimed ? all.filter((other) => other.clip.id !== id && ids.has(other.clip.id) && !other.track.locked) : [];
  const changed = (edge) => Math.abs(updated[edge] - clip[edge]) > 0.000001;
  const speeds = JSON.stringify([updated.speed, updated.curve]) !== JSON.stringify([clip.speed, clip.curve]);
  const follow = (other) => {
    const next = { ...other.clip };
    // The other one can be another recording of the same moment, with its own length.
    const by = fileShift(next, clip) ?? 0;
    const limit = by && sourceLimit(next, assets.get(next.assetId)) || Infinity;
    for (const edge of ['in', 'out']) if (changed(edge) && near(next[edge], clip[edge] + by)) next[edge] = by ? roundTime(clamp(updated[edge] + by, 0, limit)) : updated[edge];
    if (speeds) for (const key of ['speed', 'curve', 'preservePitch']) if (updated[key] === undefined) delete next[key]; else next[key] = updated[key];
    if (speeds && by && next.curve) next.curve = next.curve.map((point) => ({ ...point, time: roundTime(Math.max(0, point.time + by)) }));
    return next.out - next.in > 0.001 ? next : { ...other.clip };
  };
  // The main video has no gaps, so its clip leads and the sound finds its place under it.
  const picture = !isMain(entry) && mates.find((other) => isMain(other) && inStep(entry, other));
  if (picture) {
    const next = follow(picture);
    if (timing.some((key) => next[key] !== picture.clip[key])) {
      const { in: from, out, speed, curve, start: placed, ...own } = updated;
      const same = withClips(project, track.id, track.clips.map((item) => item === clip ? { ...clip, ...own } : item));
      return changeTogether(same, assets, picture.clip.id, next, new Set([...ids, id]));
    }
  }
  const at = isMain(entry) ? start : updated.start;
  const length = clipLength(updated);
  const moved = [];
  for (const other of mates) {
    let next;
    if (inStep(entry, other)) {
      if (isMain(other)) continue;
      next = follow(other);
      const by = fileShift(next, clip) ?? 0;
      next.start = roundTime(at + elapsedAt(updated, next.in - by));
      if (next.start < 0) { next.in = roundTime(sourceAfter(updated, -at) + by); next.start = 0; }
    } else if (!isMain(other) && !speeds) {
      const asset = assets.get(other.clip.assetId);
      const step = Math.min(clipStep(asset), other.clip.out - other.clip.in);
      next = { ...other.clip };
      if (changed('in') && near(other.start, start)) {
        const by = elapsedAt(clip, updated.in);
        next.in = roundTime(clamp(sourceAfter(next, by), asset && asset.kind !== 'image' ? 0 : -1e6, next.out - step));
        if (!isMain(entry)) next.start = roundTime(Math.max(0, other.start + elapsedAt(other.clip, next.in)));
        if (next.in < 0) next = { ...shiftKeys(next, -next.in), in: 0, out: roundTime(next.out - next.in) };
      }
      if (changed('out') && near(other.end, end)) next.out = roundTime(clamp(sourceAfter(next, at + length - next.start), next.in + step, sourceLimit(next, asset) ?? 1e6));
    } else continue;
    if (JSON.stringify(next) !== JSON.stringify(other.clip)) moved.push({ track: other.track, clip: withFades(next) });
  }
  let next = without(project, new Set(moved.map(({ clip: { id: name } }) => name)));
  const clips = next.tracks.find((lane) => lane.id === track.id).clips.map((item) => item.id === id ? updated : item);
  if (!isMain(entry) && !roomFor(clips, updated)) return null;
  next = withClips(next, track.id, clips);
  if (isMain(entry)) next = adjustRipple(next, end, length - (end - start));
  return next && place(next, moved);
}

// Cuts an item in two, together with the sound that is linked to it.
export function splitTogether(project, assets, entry, time, rate) {
  const first = splitClip(project, entry, assets.get(entry.clip.assetId), time, rate);
  let { next } = first;
  const { group } = entry.clip;
  if (!group) return first;
  const all = entriesOf(project).filter(({ clip }) => clip.group === group && clip.id !== entry.clip.id);
  for (const other of all) {
    const step = clipStep(assets.get(other.clip.assetId));
    if (other.track.locked || !inStep(entry, other) || first.cutTime < other.start + step || first.cutTime > other.end - step) continue;
    next = splitClip(next, entriesOf(next).find(({ clip }) => clip.id === other.clip.id), assets.get(other.clip.assetId), first.cutTime, rate).next;
  }
  // Both halves of a linked pair are pairs of their own. In other groups everything stays together.
  if (all.every((other) => inStep(entry, other))) {
    const name = crypto.randomUUID();
    const later = new Set(entriesOf(next).filter(({ clip, start }) => clip.group === group && start >= first.cutTime - 0.002).map(({ clip }) => clip.id));
    next = mapClips(next, (clip) => later.has(clip.id) ? { ...clip, group: name } : clip);
  }
  return { ...first, next };
}

// Holds a frame. Linked sound stops for as long, so both go on together.
export function freezeTogether(project, assets, entry, time, length, rate) {
  const asset = assets.get(entry.clip.assetId);
  const plain = freezeClip(project, entry, asset, time, length, rate);
  const mates = entriesOf(project).filter((other) => !isMain(other) && !other.track.locked && inStep(entry, other));
  if (!plain.next || !mates.length) return plain;
  let start = project;
  const later = new Set(mates.filter((other) => other.start >= plain.cutTime - 0.002).map(({ clip }) => clip.id));
  for (const other of mates) {
    const step = clipStep(assets.get(other.clip.assetId));
    if (plain.cutTime < other.start + step || plain.cutTime > other.end - step) continue;
    const cut = splitClip(start, entriesOf(start).find(({ clip }) => clip.id === other.clip.id), assets.get(other.clip.assetId), plain.cutTime);
    start = cut.next;
    later.add(cut.right.id);
  }
  const places = new Map(entriesOf(start).map((item) => [item.clip.id, item.start]));
  const result = freezeClip(start, entriesOf(start).find(({ clip }) => clip.id === entry.clip.id), asset, time, length, rate);
  if (!result.next) return result;
  const moved = entriesOf(result.next).filter(({ clip, start: now }) => later.has(clip.id) && near(now, places.get(clip.id), 0.000002))
    .map(({ clip, track }) => ({ track, clip: { ...clip, start: roundTime(clip.start + length) } }));
  return { ...result, next: place(without(result.next, new Set(moved.map(({ clip }) => clip.id))), moved) };
}

// Shows an earlier or later part of the source in the same place and length. `by` is in seconds of the source.
export function slipClip(project, assets, id, by) {
  const all = entriesOf(project);
  const entry = all.find(({ clip }) => clip.id === id);
  const asset = entry && assets.get(entry.clip.assetId);
  if (!asset || entry.track.locked || asset.missing || asset.kind === 'image' || isFrozen(entry.clip)) return null;
  const chosen = [entry, ...all.filter((other) => !other.track.locked && inStep(entry, other))];
  const low = Math.max(...chosen.map(({ clip }) => -clip.in));
  const high = Math.min(...chosen.map(({ clip }) => sourceLimit(clip, assets.get(clip.assetId)) - clip.out));
  const shift = roundTime(clamp(by, Math.min(0, low), Math.max(0, high)));
  const ids = new Set(chosen.map(({ clip }) => clip.id));
  return mapClips(project, (clip) => ids.has(clip.id) ? { ...shiftKeys(clip, shift), in: roundTime(clip.in + shift), out: roundTime(clip.out + shift),
    ...(clip.curve && { curve: clip.curve.map((point) => ({ ...point, time: roundTime(point.time + shift) })) }) } : clip);
}

// The two items that meet at an edge, or nothing.
export function neighbours(project, id, edge) {
  const entry = entriesOf(project).find(({ clip }) => clip.id === id);
  const other = entry && trackEntries(entry.track).find((item) => item.clip.id !== id && near(edge === 'in' ? item.end : item.start, edge === 'in' ? entry.start : entry.end));
  return other && (edge === 'in' ? [other, entry] : [entry, other]);
}
// Everything that ends, or starts, together with a clip: the clip and the sound that is linked to it.
export const endingWith = (all, left) => [left, ...all.filter((other) => !other.track.locked && !isMain(other) && inStep(left, other) && near(other.end, left.end))];
export const startingWith = (all, right) => [right, ...all.filter((other) => !other.track.locked && !isMain(other) && inStep(right, other) && near(other.start, right.start))];
// How far, in seconds of the timeline, the ends of `lefts` and the starts of `rights` can move before a clip or its file runs out.
export function edgeRoom(assets, lefts, rights) {
  const still = (clip) => { const kind = assets.get(clip.assetId)?.kind; return kind === undefined || kind === 'image' || isFrozen(clip); };
  const step = ({ clip }) => Math.min(clipStep(assets.get(clip.assetId)), clipLength(clip));
  const low = Math.max(...lefts.map((entry) => entry.start - entry.end + step(entry)), ...rights.map(({ clip }) => still(clip) ? -Infinity : elapsedAt(clip, 0)));
  const high = Math.min(...rights.map((entry) => entry.end - entry.start - step(entry)), ...lefts.map(({ clip, start, end }) => still(clip) ? Infinity : elapsedAt(clip, sourceLimit(clip, assets.get(clip.assetId))) - (end - start)));
  return [Math.min(0, low), Math.max(0, high)];
}
// The clips with their ends, or starts, moved by so many seconds, by id.
export function movedEdges(lefts, rights, by) {
  const changed = new Map();
  for (const { clip, start, end } of lefts) changed.set(clip.id, withFades({ ...clip, out: roundTime(sourceAfter(clip, end - start + by)) }));
  for (const { clip } of rights) {
    const next = { ...clip, in: roundTime(sourceAfter(clip, by)), ...(clip.start !== undefined && { start: roundTime(clip.start + by) }) };
    changed.set(clip.id, withFades(next.in < 0 ? { ...shiftKeys(next, -next.in), in: 0, out: roundTime(next.out - next.in) } : next));
  }
  return changed;
}
// Moves the cut between two neighbours. Everything else stays where it is.
export function rollCut(project, assets, id, edge, time) {
  const pair = neighbours(project, id, edge);
  if (!pair || pair[0].track.locked) return null;
  const all = entriesOf(project);
  const [lefts, rights] = [endingWith(all, pair[0]), startingWith(all, pair[1])];
  const changed = movedEdges(lefts, rights, clamp(time - pair[0].end, ...edgeRoom(assets, lefts, rights)));
  return mapClips(project, (clip) => changed.get(clip.id) ?? clip);
}

// The empty space around a moment on a row, with something after it.
export function gapAt(project, trackId, time) {
  const track = project.tracks.find(({ id }) => id === trackId);
  if (!track || track.id === mainTrackId || track.locked) return;
  const list = trackEntries(track).sort((a, b) => a.start - b.start);
  if (list.some(({ start, end }) => time > start + 0.002 && time < end - 0.002)) return;
  const next = list.find(({ start }) => start >= time - 0.002);
  const from = Math.max(0, ...list.filter(({ end }) => end <= time + 0.002).map(({ end }) => end));
  return next && next.start - from > 0.002 ? { from, to: next.start } : undefined;
}
// Moves what comes after a gap to its start, with everything in the same groups.
export function closeGap(project, trackId, time) {
  const gap = gapAt(project, trackId, time);
  if (!gap) return null;
  const all = entriesOf(project);
  const ids = withGroups(project, new Set(all.filter(({ track, start }) => track.id === trackId && start >= gap.to - 0.002).map(({ clip }) => clip.id)));
  const chosen = all.filter(({ clip }) => ids.has(clip.id));
  if (chosen.some((entry) => isMain(entry) || entry.track.locked)) return null;
  const by = Math.min(gap.to - gap.from, ...chosen.map(({ start }) => start));
  return place(without(project, ids), chosen.map(({ clip, track, start }) => ({ track, clip: { ...clip, start: roundTime(start - by) } })));
}

// Closes every gap on every editable non-main track. A gap is removed as a timeline edit,
// so linked items move with their groups and locked tracks stay untouched.
export function closeAllGaps(project) {
  let next = project;
  for (const track of project.tracks) {
    if (track.id === mainTrackId || track.locked) continue;
    let changed = true;
    while (changed) {
      changed = false;
      const current = next.tracks.find(({ id }) => id === track.id);
      if (!current) break;
      const list = trackEntries(current).sort((a, b) => a.start - b.start);
      for (let index = 1; index < list.length; index++) {
        if (list[index].start - list[index - 1].end > 0.002) {
          const closed = closeGap(next, track.id, (list[index - 1].end + list[index].start) / 2);
          if (closed) { next = closed; changed = true; break; }
        }
      }
    }
  }
  return next;
}
