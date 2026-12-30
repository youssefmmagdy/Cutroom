// The marked part of a file, and the four ways to put it on the timeline. Nothing here touches the window.
import { splitTogether, inStep, place, gapAt } from './arrange.js';
import { addTrack, adjustRipple, clipLength, clipStep, mainTrackId, onFrame, projectRate, roomFor, roundTime, speedLimits, timedEntry, trackEntries, withClips } from './project-model.js';

export const insertWays = Object.freeze({ insert: 'Insert', overwrite: 'Overwrite', top: 'On top', fit: 'Fit' });
export const insertParts = Object.freeze({ both: 'Picture and sound', picture: 'Only picture', sound: 'Only sound' });

const entriesOf = (project) => project.tracks.flatMap(trackEntries);
const rowOf = (project, id) => project.tracks.find((track) => track.id === id);
const near = (a, b, room = 0.002) => Math.abs(a - b) <= room;

// What the project knows about a file. An empty entry goes away, so a project without marks stays as it is.
export function withItemInfo(project, id, changes) {
  const entry = Object.fromEntries(Object.entries({ ...project.itemInfo?.[id], ...changes }).filter(([, value]) => value !== undefined));
  const { [id]: old, ...others } = project.itemInfo ?? {};
  const itemInfo = Object.keys(entry).length ? { ...others, [id]: entry } : others;
  const { itemInfo: before, ...rest } = project;
  return Object.keys(itemInfo).length ? { ...rest, itemInfo } : rest;
}
export const isMarked = (project, id) => project.itemInfo?.[id]?.in !== undefined || project.itemInfo?.[id]?.out !== undefined;

// Where the marked part starts and ends. Its length is a whole number of pictures of the project, so what comes after stays on one too.
export function markedPart(project, assets, asset) {
  const { in: from = 0, out } = project.itemInfo?.[asset.id] ?? {};
  const rate = projectRate(project, assets, asset);
  const start = Math.min(from, Math.max(0, asset.duration - 1 / rate));
  const until = Math.min(out ?? asset.duration, asset.duration);
  if (asset.kind === 'audio') return { in: roundTime(start), out: roundTime(until) };
  return { in: roundTime(start), out: roundTime(start + Math.max(1, Math.floor((until - start) * rate + 0.01)) / rate) };
}

// A clip that shows only the marked part. `parts` leaves the picture or the sound of a video away.
export function partClip(project, assets, base, asset, parts = 'both') {
  const clip = { ...base, ...(asset.kind !== 'image' && isMarked(project, asset.id) && markedPart(project, assets, asset)) };
  if (parts === 'picture' && asset.kind === 'video') clip.muted = true;
  return clip;
}
export const rowKind = (asset, parts) => asset.kind === 'audio' || parts === 'sound' ? 'audio' : 'video';

// The row for something that shall be seen or heard as well: the chosen one, one above every picture of that time, or a new one.
export function freeRow(project, kind, clip, wanted) {
  const { start, end } = timedEntry(clip);
  const free = (lane) => lane.kind === kind && lane.id !== mainTrackId && !lane.locked && roomFor(lane.clips, clip);
  const highest = kind === 'video' ? project.tracks.findIndex((lane) => lane.kind === 'video' && trackEntries(lane).some((entry) => entry.start < end - 0.002 && entry.end > start + 0.002)) : -1;
  const limit = highest < 0 ? Infinity : highest;
  const chosen = project.tracks.findIndex((lane) => lane.id === wanted);
  const track = chosen >= 0 && chosen < limit && free(project.tracks[chosen]) ? project.tracks[chosen]
    : project.tracks.findLast((lane, index) => index < limit && !lane.hidden && free(lane));
  return track ? { next: project, track } : addTrack(project, kind);
}

// Everything on a row from a moment on moves, with the sound or the picture that is linked to it.
export function shiftRow(project, trackId, from, by) {
  const all = entriesOf(project);
  const own = all.filter(({ track, start }) => track.id === trackId && start >= from - 0.002);
  const mates = all.filter((other) => other.track.id !== trackId && other.track.id !== mainTrackId && !other.track.locked && own.some((entry) => inStep(entry, other)));
  const ids = new Set([...own, ...mates].map(({ clip }) => clip.id));
  const move = ({ clip, start }) => ({ ...clip, start: roundTime(Math.max(0, start + by)) });
  const next = { ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.filter(({ id }) => !ids.has(id)) })) };
  if (own.some((entry) => !roomFor(rowOf(next, trackId).clips, move(entry)))) return null;
  const moved = new Map(own.map((entry) => [entry.clip.id, move(entry)]));
  // The clips of the row keep their order, only their place changes.
  const kept = { ...next, tracks: next.tracks.map((track) => track.id === trackId ? { ...track, clips: rowOf(project, trackId).clips.map((clip) => moved.get(clip.id) ?? clip) } : track) };
  return place(kept, mates.map((entry) => ({ track: entry.track, clip: move(entry) })));
}

// Cuts whatever runs over a moment of a row, with its linked sound. Next to an edge there is nothing to cut.
function cutAt(project, assets, trackId, time, rate) {
  const entry = trackEntries(rowOf(project, trackId)).find(({ start, end }) => time > start + 0.5 / rate && time < end - 0.5 / rate);
  return entry ? splitTogether(project, assets, entry, time, rate).next : project;
}

const lockedRow = (track) => ({ problem: `The track “${track.name}” is locked. Press its lock first.` });

// Puts `clip` on the timeline at `time`. The answer is { next, id, at } with a note where something is worth saying, or { problem }.
export function insertPart(project, assets, clip, { way, kind, time, target }) {
  const asset = assets.get(clip.assetId);
  const rate = projectRate(project, assets, asset);
  const at = onFrame(time, rate);
  const chosen = rowOf(project, target);
  const aimed = chosen?.kind === kind ? chosen : undefined;
  if (way === 'fit') return fitPart(project, assets, clip, { kind, at, time, aimed });
  const row = aimed ?? (kind === 'video' ? rowOf(project, mainTrackId) : undefined);
  // Sound without a chosen row has nothing to push away or to replace.
  if (way === 'top' || !row) {
    const placed = { ...clip, start: at };
    const { next, track } = freeRow(project, kind, placed, target);
    return { next: withClips(next, track.id, [...track.clips, placed]), id: clip.id, at };
  }
  if (row.locked) return lockedRow(row);
  return way === 'insert' ? pushIn(project, assets, clip, row, at, rate) : putOver(project, assets, clip, row, at, rate);
}

function pushIn(project, assets, clip, row, at, rate) {
  const length = clipLength(clip);
  let next = cutAt(project, assets, row.id, at, rate);
  if (row.id !== mainTrackId) {
    next = shiftRow(next, row.id, at, length);
    if (!next) return { problem: 'There is no room for this on the track.' };
    return { next: withClips(next, row.id, [...rowOf(next, row.id).clips, { ...clip, start: at }]), id: clip.id, at };
  }
  const list = trackEntries(rowOf(next, mainTrackId));
  const before = list.filter(({ start, end }) => (start + end) / 2 <= at);
  const boundary = before.at(-1)?.end ?? 0;
  next = withClips(next, mainTrackId, [...before.map((entry) => entry.clip), clip, ...list.slice(before.length).map((entry) => entry.clip)]);
  // Behind the last clip nothing has to make room.
  if (before.length === list.length) return { next, id: clip.id, at: boundary };
  // Text, captions and other rows stay with the pictures that they belong to, whatever the switch for other edits says.
  const moved = adjustRipple({ ...next, rippleOthers: true }, boundary, length);
  if (!moved) return { problem: 'There is no room for this edit on the other tracks. Move the clips there first.' };
  return { next: { ...moved, rippleOthers: project.rippleOthers }, id: clip.id, at: boundary };
}

function putOver(project, assets, clip, row, at, rate) {
  const end = roundTime(at + clipLength(clip));
  const main = row.id === mainTrackId;
  let next = cutAt(cutAt(project, assets, row.id, at, rate), assets, row.id, end, rate);
  const list = trackEntries(rowOf(next, row.id));
  const inside = list.filter((entry) => (entry.start + entry.end) / 2 > at && (entry.start + entry.end) / 2 < end);
  // The linked sound of a picture that goes is replaced too, but only where the new part brings a sound of its own.
  const loud = asset(assets, clip)?.hasAudio && !clip.muted;
  const mates = loud ? entriesOf(next).filter((other) => other.track.kind === 'audio' && other.track.id !== row.id && !other.track.locked && inside.some((entry) => inStep(entry, other))) : [];
  const gone = new Set([...inside, ...mates].map((entry) => entry.clip.id));
  next = { ...next, tracks: next.tracks.map((track) => track.clips.some(({ id }) => gone.has(id)) ? { ...track, clips: track.clips.filter(({ id }) => !gone.has(id)) } : track) };
  const kept = rowOf(next, row.id).clips;
  if (!main) return { next: withClips(next, row.id, [...kept, { ...clip, start: at }]), id: clip.id, at };
  const index = list.filter((entry) => (entry.start + entry.end) / 2 <= at).length;
  return { next: withClips(next, row.id, kept.toSpliced(index, 0, clip)), id: clip.id, at: list[index]?.start ?? list.at(-1)?.end ?? 0 };
}
const asset = (assets, clip) => assets.get(clip.assetId);

// The range, or the gap at the playhead, is filled exactly. Stills last as long as needed, everything else changes its speed.
function fitPart(project, assets, clip, { kind, at, time, aimed }) {
  const { range } = project;
  const rows = [aimed, ...project.tracks.filter((track) => track.kind === kind && track !== aimed)].filter((track) => track && track.id !== mainTrackId && !track.locked);
  const found = range ? undefined : rows.map((track) => ({ track, gap: gapAt(project, track.id, time) })).find(({ gap }) => gap);
  const goal = range ? { from: range.start, to: range.end } : found?.gap;
  if (!goal) return { problem: 'There is no gap at the playhead. Put the playhead into a gap between two clips of an upper row, or set a range with Shift I and Shift O.' };
  const length = goal.to - goal.from;
  const still = asset(assets, clip)?.kind === 'image';
  const speed = roundTime((clip.out - clip.in) / length);
  if (!still && (speed < speedLimits[0] || speed > speedLimits[1])) return { problem: `This part is too ${speed > 1 ? 'long' : 'short'}: it would have to play at ${speed > 1 ? Math.round(speed) : speed.toFixed(2)} times its speed, and ${speedLimits[speed > 1 ? 1 : 0]} is the limit. Mark a ${speed > 1 ? 'shorter' : 'longer'} part.` };
  const placed = { ...clip, start: roundTime(goal.from), ...(still ? { out: roundTime(clip.in + length) } : near(speed, 1, 0.000002) ? {} : { speed }) };
  const { next, track } = found ? { next: project, track: found.track } : freeRow(project, kind, placed, aimed?.id);
  return { next: withClips(next, track.id, [...track.clips, placed]), id: clip.id, at: placed.start, note: still || placed.speed === undefined ? '' : `It plays at ${speed.toFixed(2)} times its speed to fill ${length.toFixed(2)} s.` };
}
