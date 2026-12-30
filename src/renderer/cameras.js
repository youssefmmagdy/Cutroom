// Multi-camera clips: several recordings of the same moment are one clip, and each piece of it shows one of them. Every piece
// lists all of them in `cams` (see `cleanCams`), so another camera is only another file and another place in it. The sound lies on
// a row of its own and stays the same. Nothing is drawn into a new file.
import { inStep, place, splitTogether, tidyRow } from './arrange.js';
import { ToolProblem } from './cut-tools.js';
import { stillKeys } from './keyframes.js';
import { notFollowing } from './mask-tools.js';
import { adjustRipple, clipFades, elapsedAt, evaluate, fileShift, isFrozen, mainTrackId, onFrame, originalClip, roundTime, sourceLimit, withClips } from './project-model.js';

export const cameraLimit = 9;
const near = (a, b, room = 0.002) => Math.abs(a - b) <= room;
const entriesOf = (project) => evaluate(project).entries;
const entryOf = (project, id) => entriesOf(project).find(({ clip }) => clip.id === id);
// The order of recordings: the main row first, then the pictures and then the sounds. Rows count from the main one outwards,
// as their names do, and within a row the time counts.
export function inRowOrder(tracks, entries) {
  const rows = tracks.map(({ id }) => id);
  const rank = ({ track, start }) => [track.id === mainTrackId ? 0 : track.kind === 'video' ? 1 : 2, Math.abs(rows.indexOf(track.id) - rows.indexOf(mainTrackId)), start];
  return [...entries].sort((a, b) => { const [x, y] = [rank(a), rank(b)]; return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
}

export const fileOf = (clip) => clip.source?.assetId ?? clip.assetId;
// The camera that a piece shows, counted from 0, or -1.
export const cameraOf = (clip) => clip.cams?.findIndex(({ assetId }) => assetId === fileOf(clip)) ?? -1;
const shares = (clip, other) => Boolean(clip.cams && other.cams?.some(({ assetId }) => clip.cams.some((cam) => cam.assetId === assetId)));

// What a clip says about its sound, without its picture.
export function soundPart(clip) {
  const { transform, keys, color, grade, mask, blend, key, motionIn, motionOut, motionLoop, motionBlur, follow, face, outline, masks, corners, space, pin, card, device, cams, marks, ...sound } = clip;
  return { ...sound, ...(keys?.volume && { keys: { volume: keys.volume } }) };
}

// Lays several files on one clock. `list` holds entries of the timeline, the first one decides. `compare(a, b)` compares the
// sound of two files and answers { shift, sure }, or nothing. What has no common sound keeps its place on the timeline beside
// the first one, or starts together with it.
export async function shareClock(list, compare) {
  const [first] = list;
  const files = [...new Map(list.map((entry) => [fileOf(entry.clip), entry]).reverse()).entries()].reverse();
  const shifts = new Map([[fileOf(first.clip), 0]]);
  const how = new Map();
  let left = files.filter(([id]) => !shifts.has(id));
  for (let round = 0; round < 2 && left.length; round++) {
    const still = [];
    for (const [id, entry] of left) {
      for (const [known, shift] of [...shifts]) {
        const found = await compare(known, id);
        if (!(found?.sure >= 0.5)) continue;
        shifts.set(id, roundTime(shift - found.shift));
        how.set(id, 'sound');
        break;
      }
      if (!shifts.has(id)) still.push([id, entry]);
    }
    if (still.length === left.length) break;
    left = still;
  }
  const from = originalClip(first.clip);
  for (const [id, entry] of files) {
    if (shifts.has(id)) continue;
    const clip = originalClip(entry.clip);
    const beside = entry.start < first.end - 0.05 && entry.end > first.start + 0.05;
    shifts.set(id, roundTime(clip.in - from.in - (beside ? entry.start - first.start : 0)));
    how.set(id, beside ? 'place' : 'start');
  }
  return { shifts, how };
}

// Makes one clip out of several recordings. `pictures` are entries with a video, and the first one keeps its place, its length and
// its look. `sounds` are entries of microphones: they take over from the sound of the camera, wherever they run.
export function makeCameras(project, assets, { pictures, sounds = [], shifts }) {
  const files = [...new Set(pictures.map(({ clip }) => fileOf(clip)))];
  if (files.length < 2) throw new ToolProblem('Select two or more videos of the same moment first.');
  if (files.length > cameraLimit) throw new ToolProblem(`A multi-camera clip has room for ${cameraLimit} cameras.`);
  if ([...pictures, ...sounds].some(({ track }) => track.locked)) throw new ToolProblem('One of these rows is locked.');
  const all = entriesOf(project);
  const kept = pictures.filter(({ clip }) => fileOf(clip) === files[0]);
  if (kept.some(({ clip }) => clip.work?.reverse)) throw new ToolProblem('A clip that plays backwards cannot be the first camera.');
  const cams = files.map((assetId) => ({ assetId, shift: shifts.get(assetId) }));
  const mates = (entry) => all.filter((other) => other.track.kind === 'audio' && !other.track.locked && fileOf(other.clip) === fileOf(entry.clip) && inStep(entry, other));
  // Where the sound comes from: the microphones, or the first camera that is not silent.
  const loud = (entry) => assets.get(entry.clip.assetId)?.hasAudio && (!entry.clip.muted ? entry : mates(entry).find(({ clip }) => !clip.muted));
  const voice = pictures.map(loud).find(Boolean);
  const microphones = [...new Map(sounds.filter(({ clip }) => !files.includes(fileOf(clip))).map((entry) => [fileOf(entry.clip), entry])).values()];

  const gone = new Set([...pictures.filter((entry) => !kept.includes(entry)), ...sounds, ...pictures.flatMap(mates)].map(({ clip }) => clip.id));
  let next = project;
  for (const { clip, track, start, end } of all.filter((entry) => gone.has(entry.clip.id)).sort((a, b) => b.start - a.start)) {
    next = withClips(next, track.id, next.tracks.find(({ id }) => id === track.id).clips.filter(({ id }) => id !== clip.id));
    if (track.id === mainTrackId) next = adjustRipple(next, end, start - end);
    if (!next) throw new ToolProblem('The other rows have no room to move along. Turn off “Ripple other tracks” first.');
  }
  next = { ...next, transitions: next.transitions.filter(({ from, to }) => !gone.has(from) && !gone.has(to)) };

  const added = [];
  for (const entry of kept) {
    const { clip, track } = entry;
    const { start } = entryOf(next, clip.id);
    // Each piece of the first camera keeps the settings of its own sound, and a silent one stays silent.
    const spoken = voice && (fileOf(voice.clip) === files[0] ? loud(entry) : voice);
    const picture = { ...stillKeys(clip, ['volume']), cams };
    const group = clip.group ?? crypto.randomUUID();
    // One recording under this piece, as far as it runs there. Times are those of the picture's file.
    const under = (source, from = clip.in, to = clip.out) => {
      const id = fileOf(source.clip);
      const own = cams.some(({ assetId }) => assetId === id) ? cams : [...cams, { assetId: id, shift: shifts.get(id) }];
      const { fadeIn, fadeOut, start: was, off, speed, curve, preservePitch, ...sound } = soundPart(originalClip(source.clip));
      const by = fileShift({ assetId: id, cams: own }, picture);
      const first = Math.max(from, -by);
      const last = Math.min(to, sourceLimit(sound, assets.get(id)) - by);
      if (last - first < 0.1) return undefined;
      return { from: first, to: last, home: source.track, clip: { ...sound, id: crypto.randomUUID(), assetId: id, in: roundTime(Math.max(0, first + by)), out: roundTime(last + by), muted: false, group, cams: own,
        start: roundTime(start + elapsedAt(clip, first)), ...(clip.speed !== undefined && { speed: clip.speed }), ...(clip.preservePitch !== undefined && { preservePitch: clip.preservePitch }),
        ...(clip.curve && { curve: clip.curve.map((point) => ({ ...point, time: roundTime(Math.max(0, point.time + by)) })) }) } };
    };
    const parts = (microphones.length ? microphones : spoken ? [spoken] : []).map((source) => under(source)).filter(Boolean);
    if (microphones.length && spoken) {
      // The camera fills what no microphone heard.
      let open = [[clip.in, clip.out]];
      for (const { from, to } of parts) open = open.flatMap(([a, b]) => [[a, Math.min(b, from)], [Math.max(a, to), b]]).filter(([a, b]) => b - a > 0.3);
      parts.push(...open.map(([a, b]) => under(spoken, a, b)).filter(Boolean));
    }
    next = withClips(next, track.id, next.tracks.find(({ id }) => id === track.id).clips.map((item) => item.id === clip.id ? { ...picture, ...(parts.length && { muted: true, group }) } : item));
    next = place(next, parts.map(({ home, clip: sound }) => ({ clip: sound, track: home.kind === 'audio' ? home : { id: '', kind: 'audio' } })));
    added.push(...parts.map(({ clip: sound }) => sound.id));
  }
  for (const { track } of all.filter((entry) => gone.has(entry.clip.id))) next = tidyRow(next, track.id);
  return { next, id: kept[0].clip.id, cams, added, sound: !added.length ? '' : microphones.length ? 'microphone' : 'camera' };
}

const bound = new Set(['id', 'in', 'out', 'start', 'group', 'fadeIn', 'fadeOut', 'motionIn', 'motionOut']);
const others = (clip) => JSON.stringify(Object.entries(clip).filter(([key, value]) => !bound.has(key) && value !== undefined).sort(([a], [b]) => a < b ? -1 : 1));
const runsOn = (left, right) => left.track.id === right.track.id && near(left.end, right.start) && near(left.clip.out, right.clip.in) && others(left.clip) === others(right.clip) &&
  !left.clip.fadeOut && !left.clip.motionOut && !right.clip.fadeIn && !right.clip.motionIn;
// Two pieces that run on from one to the other are one again, together with their sound. Without an answer they stay two.
export function joinPieces(project, leftId, rightId) {
  const all = entriesOf(project);
  const [left, right] = [leftId, rightId].map((id) => all.find(({ clip }) => clip.id === id));
  if (!left || !right || !runsOn(left, right) || project.transitions.some(({ from, to }) => from === leftId && to === rightId)) return undefined;
  const mates = (entry) => entry.clip.group ? all.filter(({ clip }) => clip.group === entry.clip.group && clip.id !== entry.clip.id) : [];
  const free = mates(left);
  const pairs = [[left, right]];
  for (const other of left.clip.group === right.clip.group ? [] : mates(right)) {
    const partner = free.find((entry) => runsOn(entry, other));
    if (!partner) return undefined;
    pairs.push([partner, other]);
  }
  const grown = new Map(pairs.map(([{ clip }, { clip: { out, fadeOut, motionOut } }]) => {
    const whole = { ...clip, out, ...(fadeOut && { fadeOut }), ...(motionOut && { motionOut }) };
    return [clip.id, whole.fadeIn || whole.fadeOut ? { ...whole, ...clipFades(whole) } : whole];
  }));
  const gone = new Set(pairs.map(([, { clip }]) => clip.id));
  return { ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.filter(({ id }) => !gone.has(id)).map((clip) => grown.get(clip.id) ?? clip) })),
    transitions: project.transitions.map((edit) => edit.from === rightId ? { ...edit, from: leftId } : edit) };
}

const timing = ['id', 'start', 'in', 'out', 'speed', 'curve', 'preservePitch', 'volume', 'muted', 'fadeIn', 'fadeOut', 'group', 'off', 'by', 'cams', 'motionIn', 'motionOut'];
const pick = (clip, keys) => Object.fromEntries(keys.filter((key) => clip[key] !== undefined).map((key) => [key, clip[key]]));
// How the pieces of a camera look: color, place and the rest. What belongs to one moment of a file stays out.
function lookOf(clip) {
  const { assetId, source, work, face, follow, keys, freeze, ...rest } = notFollowing(originalClip(clip));
  const look = Object.fromEntries(Object.entries(rest).filter(([key]) => !timing.includes(key)));
  return look;
}
const shifted = (clip, assetId, by) => ({ ...clip, assetId, in: roundTime(Math.max(0, clip.in + by)), out: roundTime(clip.out + by),
  ...(clip.curve && { curve: clip.curve.map((point) => ({ ...point, time: roundTime(Math.max(0, point.time + by)) })) }) });

// Shows another camera. `at` is the moment on the timeline from which on it is seen, up to the end of the piece that runs there.
// Without it the whole piece changes. The new part looks like the nearest other piece of that camera. `looks` remembers how a
// camera looked that is not seen any more.
export function switchCamera(project, assets, id, number, { at, rate = 30, looks = new Map() } = {}) {
  const entry = entryOf(project, id);
  const cam = entry?.clip.cams?.[number];
  if (!cam || entry.track.kind !== 'video') throw new ToolProblem('There is no such camera here.');
  const name = `Camera ${number + 1}`;
  if (entry.track.locked) throw new ToolProblem('This row is locked.');
  if (cameraOf(entry.clip) === number) return { next: project, id, number, same: true };
  const asset = assets.get(cam.assetId);
  if (!asset || asset.missing) throw new ToolProblem(`The file of ${name.toLowerCase()} is missing.`);
  if (asset.kind !== 'video') throw new ToolProblem('There is no such camera here.');
  const old = originalClip(entry.clip);
  const by = fileShift({ assetId: cam.assetId, cams: old.cams }, old);
  const frame = 1 / rate;
  looks.set(fileOf(old), lookOf(old));
  const look = nearestLook(project, entry, number) ?? looks.get(cam.assetId);
  let next = project;
  let target = id;
  let short = false;
  if (isFrozen(old)) {
    const freeze = roundTime(old.freeze + by);
    if (freeze < 0 || freeze > asset.duration) throw new ToolProblem(`${name} was not recording at this moment.`);
    next = replaced(project, entry, { ...pick(old, timing), ...look, assetId: cam.assetId, freeze });
    return { next, id, number, short };
  }
  // The part of this piece in which the other camera was recording, on whole frames.
  const [first, last] = [Math.max(old.in, -by), Math.min(old.out, sourceLimit({}, asset) - by)];
  const [from, to] = [entry.start + elapsedAt(old, first), entry.start + elapsedAt(old, last)];
  const begin = first > old.in + 0.001 ? Math.ceil(from * rate - 0.001) / rate : entry.start;
  const stop = last < old.out - 0.001 ? Math.floor(to * rate + 0.001) / rate : entry.end;
  const wanted = at === undefined || at < entry.start + 1.5 * frame ? entry.start : onFrame(at, rate);
  if (wanted > entry.end - 1.5 * frame) throw new ToolProblem('Put the playhead before the end of the clip first.');
  const start = Math.max(begin, wanted);
  if (stop - start < 1.5 * frame || at !== undefined && begin > wanted + frame / 2) throw new ToolProblem(`${name} was not recording at this moment.`);
  if (start > entry.start + frame / 2) {
    const cut = splitTogether(next, assets, entryOf(next, target), start, rate);
    next = cut.next;
    target = cut.right.id;
  }
  if (stop < entry.end - frame / 2) {
    next = splitTogether(next, assets, entryOf(next, target), stop, rate).next;
    short = true;
  }
  const piece = entryOf(next, target);
  next = replaced(next, piece, { ...shifted(pick(originalClip(piece.clip), timing), cam.assetId, by), ...look });
  // Pieces of one camera beside each other do not need a cut.
  const row = entriesOf(next).filter(({ track }) => track.id === piece.track.id).sort((a, b) => a.start - b.start);
  const index = row.findIndex(({ clip }) => clip.id === target);
  const after = row[index + 1] && joinPieces(next, target, row[index + 1].clip.id);
  if (after) next = after;
  const before = row[index - 1] && joinPieces(next, row[index - 1].clip.id, target);
  if (before) { next = before; target = row[index - 1].clip.id; }
  return { next, id: target, number, short, joined: Boolean(before || after) };
}
const replaced = (project, { track, clip }, piece) => withClips(project, track.id, project.tracks.find(({ id }) => id === track.id).clips.map((item) => item.id === clip.id ? piece : item));
function nearestLook(project, entry, number) {
  const { assetId } = entry.clip.cams[number];
  const alike = entriesOf(project).filter(({ clip, track }) => track.kind === 'video' && fileOf(clip) === assetId && shares(clip, entry.clip))
    .sort((a, b) => Math.abs(a.start - entry.start) - Math.abs(b.start - entry.start))[0];
  return alike && lookOf(alike.clip);
}

// All pieces that were made from the same recordings.
export const piecesOf = (project, clip, kind) => entriesOf(project).filter((entry) => entry.track.kind === kind && shares(entry.clip, clip));
// The sound under a moment of a multi-camera clip.
export const soundsAt = (project, clip, time) => piecesOf(project, clip, 'audio').filter(({ start, end }) => time >= start - 0.001 && time < end);

// The sound of the whole multi-camera clip comes from another recording. Pieces that it does not cover keep theirs.
export function soundFrom(project, assets, clip, assetId) {
  let changed = 0;
  let left = 0;
  const pieces = new Map();
  for (const { clip: sound, track } of piecesOf(project, clip, 'audio')) {
    if (track.locked || fileOf(sound) === assetId) continue;
    const old = originalClip(sound);
    const cams = old.cams.some((cam) => cam.assetId === assetId) ? old.cams : undefined;
    const by = cams && fileShift({ assetId, cams }, old);
    if (by === undefined || old.in + by < -0.02 || old.out + by > sourceLimit({}, assets.get(assetId)) + 0.02) { left++; continue; }
    const { keys, ...plain } = old;
    const next = shifted(plain, assetId, by);
    pieces.set(sound.id, { ...next, out: Math.min(next.out, sourceLimit({}, assets.get(assetId))) });
    changed++;
  }
  return { changed, left, next: changed ? { ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.map((item) => pieces.get(item.id) ?? item) })) } : project };
}

// Moves one camera against the others, for recordings without a common sound. Its pieces show the picture that is `by` seconds later.
export function shiftCamera(project, assets, clip, number, by) {
  const { assetId } = clip.cams[number];
  const limit = sourceLimit({}, assets.get(assetId));
  const pieces = new Map();
  for (const { clip: item, track } of piecesOf(project, clip, 'video')) {
    const cams = item.cams.map((cam) => cam.assetId === assetId ? { ...cam, shift: roundTime(cam.shift + by) } : cam);
    if (fileOf(item) !== assetId || isFrozen(item) || item.source) { pieces.set(item.id, { ...item, cams }); continue; }
    if (track.locked) throw new ToolProblem('A piece of this camera is on a locked row.');
    if (item.in + by < -0.0005 || item.out + by > limit + 0.0005) throw new ToolProblem('A piece of this camera has no more footage on that side.');
    pieces.set(item.id, { ...shifted(item, assetId, by), out: roundTime(Math.min(limit, item.out + by)), cams });
  }
  return { ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.map((item) => pieces.get(item.id) ?? item) })) };
}
