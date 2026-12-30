// Small tools for cutting: a finished video is split at its shots, the cuts go onto the beat, another file takes the place of
// a clip, and two recordings of the same moment are laid on top of each other.
import { rollCut, splitTogether } from './arrange.js';
import { clipLimit } from './cuts.js';
import { carryKeys } from './keyframes.js';
import { notFollowing } from './mask-tools.js';
import { addTrack, clipLength, clipSpeed, elapsedAt, evaluate, isFrozen, mainTrackId, onFrame, originalClip, roomFor, roundTime, sourceLimit, trackEntries, withClips } from './project-model.js';
import { lowerUnder } from './sound-mix.js';

export class ToolProblem extends Error {}
const seconds = (value) => `${Number(value.toFixed(1))} s`;
const entryOf = (project, id) => evaluate(project).entries.find(({ clip }) => clip.id === id);

// `shots` says for each file where its picture changes, in seconds of the file.
export function splitAtShots(project, assets, ids, shots, rate) {
  let next = project;
  let count = 0;
  let full = false;
  const added = [];
  let room = clipLimit - project.tracks.reduce((sum, { clips }) => sum + clips.length, 0);
  for (const id of ids) {
    const entry = entryOf(next, id);
    if (!entry || entry.track.locked || entry.track.kind !== 'video' || isFrozen(entry.clip)) continue;
    const { clip } = entry;
    // From the last one back, so the first part keeps its name and its place.
    for (const time of (shots.get(clip.assetId) ?? []).filter((shot) => shot > clip.in + 0.1 && shot < clip.out - 0.1).toReversed()) {
      const now = entryOf(next, id);
      const linked = now.clip.group ? next.tracks.flatMap(({ clips }) => clips).filter(({ group }) => group === now.clip.group).length : 1;
      if (room < linked) { full = true; break; }
      const cut = splitTogether(next, assets, now, now.start + elapsedAt(now.clip, time), rate);
      next = cut.next;
      added.push(cut.right.id);
      room -= linked;
      count++;
    }
  }
  return { next: count ? next : null, count, added, full };
}

// Moves every cut of the main track to the nearest beat. The video stays as long as it is, and nothing else moves.
// `reach` is how far a cut may go, as a part of the time between two beats.
export function cutsToBeats(project, assets, beats, { rate = 30, reach = 0.5 } = {}) {
  const sorted = [...new Set(beats)].sort((a, b) => a - b);
  const gaps = sorted.slice(1).map((beat, index) => beat - sorted[index]).sort((a, b) => a - b);
  const usual = gaps[gaps.length >> 1] ?? 0;
  const cutsOf = (from) => trackEntries(from.tracks.find(({ id }) => id === mainTrackId));
  // Two pieces of one running shot look the same wherever the cut between them is, so that cut is left alone.
  const runsOn = ({ clip: one }, { clip: other }) => one.assetId === other.assetId && !isFrozen(one) && !isFrozen(other) && !one.curve && !other.curve && clipSpeed(one) === clipSpeed(other) && Math.abs(one.out - other.in) < 0.02;
  const all = cutsOf(project);
  const count = Math.max(0, all.length - 1);
  const joined = all.slice(1).filter((entry, index) => runsOn(all[index], entry)).length;
  const result = { cuts: count - joined, joined, moved: 0, there: 0, stuck: 0 };
  let next = project;
  let last = -1;
  for (let index = 0; index < count; index++) {
    if (runsOn(all[index], all[index + 1])) continue;
    const { clip, end } = cutsOf(next)[index];
    let best = -1;
    // Two cuts never share a beat.
    for (let at = last + 1; at < sorted.length; at++) {
      if (best >= 0 && Math.abs(sorted[at] - end) >= Math.abs(sorted[best] - end)) break;
      best = at;
    }
    if (best < 0 || Math.abs(sorted[best] - end) > usual * reach + 0.001) continue;
    const goal = onFrame(sorted[best], rate);
    if (Math.abs(goal - end) < 0.5 / rate) { last = best; result.there++; continue; }
    const rolled = rollCut(next, assets, clip.id, 'out', goal);
    // A clip without enough footage cannot reach its beat. Then the cut stays where it was.
    if (!rolled || Math.abs(cutsOf(rolled)[index].end - goal) > 1 / rate) { result.stuck++; continue; }
    next = rolled;
    last = best;
    result.moved++;
  }
  return { ...result, next: result.moved ? next : null };
}

// Whether a file can take the place of a clip. Without a reason against it, the answer is empty.
export function swapHindrance(entry, asset) {
  const { clip, track } = entry;
  if (asset.missing) return 'This file is missing.';
  if (track.kind === 'audio' ? !asset.hasAudio : !['video', 'image'].includes(asset.kind)) return track.kind === 'audio' ? 'This file has no sound.' : 'This file has no picture.';
  const need = isFrozen(clip) ? clipLength(clip) : clip.out - clip.in;
  return asset.kind !== 'image' && need > sourceLimit({}, asset) + 0.002 ? `Too short: it has ${seconds(asset.duration)}, the clip needs ${seconds(need)}.` : '';
}

// Puts another file into a clip. Its place, length, look, movement and keyframes stay. `from` is where the new file starts.
export function swapMedia(project, assets, id, asset, from = 0) {
  const entry = entryOf(project, id);
  if (!entry || !['video', 'audio'].includes(entry.track.kind)) throw new ToolProblem('Choose a video, a photo or a sound on the timeline first.');
  if (entry.track.locked) throw new ToolProblem('This track is locked.');
  const hindrance = swapHindrance(entry, asset);
  if (hindrance) throw new ToolProblem(hindrance);
  // What was worked out for the old picture does not fit the new one: faces, a followed point and finished copies.
  const { face, freeze, keys, curve, speed, cams, moving, take, ...clip } = notFollowing(originalClip(entry.clip));
  const old = originalClip(entry.clip);
  const still = asset.kind === 'image';
  const held = isFrozen(old);
  const length = clipLength(old);
  const need = held ? length : old.out - old.in;
  const start = still ? 0 : Math.max(0, Math.min(from, sourceLimit({}, asset) - need));
  const place = (time) => roundTime(Math.max(0, still && !held ? elapsedAt(old, time) : time - old.in + start));
  const next = { ...clip, ...(asset.moving && { moving: moving ?? {} }), assetId: asset.id, in: roundTime(start), out: roundTime(still ? length : start + need), ...(cams?.some(({ assetId }) => assetId === asset.id) && { cams }),
    ...(keys && { keys: carryKeys(keys, place) }), ...(!still && !held && speed !== undefined && { speed }),
    ...(!still && !held && curve && { curve: curve.map((point) => ({ ...point, time: place(point.time) })) }) };
  const items = project.items.includes(asset.id) ? project.items : [...project.items, asset.id];
  return withClips({ ...project, items }, entry.track.id, entry.track.clips.map((item) => item.id === id ? next : item));
}

// The loudness of a wave as its small rises and falls, so a far microphone and a near one look alike.
function shapeOf(wave) {
  const level = Float64Array.from(wave, (value) => Math.log1p(value / 3));
  const near = 40;
  const sums = new Float64Array(level.length + 1);
  for (let index = 0; index < level.length; index++) sums[index + 1] = sums[index] + level[index];
  return level.map((value, index) => {
    const [from, to] = [Math.max(0, index - near), Math.min(level.length, index + near + 1)];
    return value - (sums[to] - sums[from]) / (to - from);
  });
}

function transform(real, imaginary, back) {
  const size = real.length;
  for (let index = 1, other = 0; index < size; index++) {
    let bit = size >> 1;
    for (; other & bit; bit >>= 1) other ^= bit;
    other ^= bit;
    if (index < other) { [real[index], real[other]] = [real[other], real[index]]; [imaginary[index], imaginary[other]] = [imaginary[other], imaginary[index]]; }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = (back ? 2 : -2) * Math.PI / length;
    const half = length >> 1;
    const [cos, sin] = [new Float64Array(half), new Float64Array(half)];
    for (let step = 0; step < half; step++) { cos[step] = Math.cos(angle * step); sin[step] = Math.sin(angle * step); }
    for (let from = 0; from < size; from += length) {
      for (let step = 0; step < half; step++) {
        const [a, b] = [from + step, from + step + half];
        const re = real[b] * cos[step] - imaginary[b] * sin[step];
        const im = real[b] * sin[step] + imaginary[b] * cos[step];
        real[b] = real[a] - re;
        imaginary[b] = imaginary[a] - im;
        real[a] += re;
        imaginary[a] += im;
      }
    }
  }
}

// How much later the same moment comes in the first wave than in the second, in seconds. Both have a hundred values a second.
// `sure` goes from 0 to 1: how alike they are there, and how far ahead of every other place. Strangers stay under a half.
export function soundShift(first, second) {
  const [a, b] = [shapeOf(first), shapeOf(second)];
  const least = Math.min(300, Math.min(a.length, b.length) >> 1);
  if (least < 50) return { shift: 0, sure: 0 };
  let size = 1;
  while (size < a.length + b.length) size *= 2;
  const [real, imaginary, other, unreal] = Array.from({ length: 4 }, () => new Float64Array(size));
  real.set(a);
  other.set(b);
  transform(real, imaginary);
  transform(other, unreal);
  for (let index = 0; index < size; index++) {
    const re = real[index] * other[index] + imaginary[index] * unreal[index];
    imaginary[index] = imaginary[index] * other[index] - real[index] * unreal[index];
    real[index] = re;
  }
  transform(real, imaginary, true);
  const energy = (list) => { const sums = new Float64Array(list.length + 1); list.forEach((value, index) => { sums[index + 1] = sums[index] + value * value; }); return sums; };
  const [powerA, powerB] = [energy(a), energy(b)];
  // Close to 1 where both waves rise and fall together. Long overlaps count more than short ones.
  const likeness = (lag) => {
    const [from, to] = [Math.max(0, -lag), Math.min(b.length, a.length - lag)];
    if (to - from < least) return 0;
    const power = Math.sqrt((powerA[to + lag] - powerA[from + lag]) * (powerB[to] - powerB[from]));
    return power < 1e-6 ? 0 : real[(lag + size) % size] / size / power * Math.min(1, (to - from) / (4 * least)) ** 0.25;
  };
  let best = 0;
  let top = -1;
  for (let lag = least - b.length; lag <= a.length - least; lag++) { const value = likeness(lag); if (value > top) { top = value; best = lag; } }
  let rival = 0;
  for (let lag = least - b.length; lag <= a.length - least; lag++) if (Math.abs(lag - best) > 30) rival = Math.max(rival, likeness(lag));
  const [before, after] = [likeness(best - 1), likeness(best + 1)];
  const bend = before - 2 * top + after;
  const fine = bend < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (before - after) / bend)) : 0;
  return { shift: Math.round((best + fine) * 10) / 1000, sure: Math.max(0, Math.min(1, (top - rival) * 2.5)) };
}

// Lays a second recording so that it plays the same moments as the first one. `shift` comes from soundShift(first, second).
// A sound takes over from the camera's own sound. A second camera goes above the first one, without its sound.
export function lineUp(project, assets, firstId, secondId, shift) {
  const [first, second] = [firstId, secondId].map((id) => entryOf(project, id));
  if (!first || !second) throw new ToolProblem('Choose two recordings of the same moment.');
  if ([first, second].some(({ clip }) => isFrozen(clip) || clip.curve || clipSpeed(clip) !== 1 || clip.work?.reverse)) throw new ToolProblem('Both need to run at their normal speed. Change that first.');
  if (second.track.locked || first.track.locked) throw new ToolProblem('This track is locked.');
  const others = project.tracks.flatMap(({ clips }) => clips).filter(({ id, group, assetId }) => group && group === second.clip.group && id !== second.clip.id && id !== first.clip.id && assetId !== first.clip.assetId);
  if (others.length) throw new ToolProblem('This recording is linked to other items. Unlink it first with Ctrl+Shift+G.');
  const sound = second.track.kind === 'audio' && first.track.kind === 'video';
  const { clip } = second;
  const limit = sourceLimit(clip, assets.get(clip.assetId));
  let [from, to] = [clip.in, clip.out];
  // A separate microphone runs as long as the picture it belongs to.
  if (sound) [from, to] = [Math.max(0, first.clip.in - shift), Math.min(limit, first.clip.out - shift)];
  let start = first.start + from + shift - first.clip.in;
  if (start < 0) { from -= start; start = 0; }
  if (to - from < 0.1) throw new ToolProblem('These two recordings do not overlap here.');
  const { group: linked, ...free } = clip;
  const moved = { ...free, in: roundTime(from), out: roundTime(to), start: roundTime(start) };
  let next = withClips(project, second.track.id, second.track.clips.filter(({ id }) => id !== clip.id));
  const covers = sound && moved.start <= first.start + 0.1 && moved.start + clipLength(moved) >= first.end - 0.1 * (first.end - first.start);
  if (sound) {
    // Both at once would sound hollow, so the camera is silent while the microphone runs, also when its sound has its own row.
    const group = first.clip.group ?? crypto.randomUUID();
    moved.group = group;
    const quiet = (entry) => {
      if (covers) return { muted: true };
      const volume = lowerUnder(entry.clip, entry.start, [{ start: moved.start, end: moved.start + clipLength(moved) - 0.1 }], { to: 0, fade: 0.05 });
      return volume && { keys: { ...entry.clip.keys, volume } };
    };
    const own = new Map(evaluate(next).entries.filter((entry) => entry.clip.id === first.clip.id || first.clip.group && entry.clip.group === first.clip.group && entry.clip.assetId === first.clip.assetId).map((entry) => [entry.clip.id, entry]));
    next = { ...next, tracks: next.tracks.map((track) => ({ ...track, clips: track.clips.map((item) => own.has(item.id) ? { ...item, group, ...(!item.muted && quiet(own.get(item.id))) } : item) })) };
  } else moved.muted = true;
  let track = next.tracks.find(({ id }) => id === second.track.id);
  // From the main row, a second camera goes to a row of its own above it.
  const above = next.tracks.findIndex(({ id }) => id === first.track.id);
  const fits = track.id !== mainTrackId && roomFor(track.clips, moved) && (track.kind === 'audio' || next.tracks.indexOf(track) < above);
  if (!fits) {
    track = next.tracks.find((lane, index) => lane.kind === second.track.kind && lane.id !== mainTrackId && !lane.locked && roomFor(lane.clips, moved) && (lane.kind === 'audio' || index < above));
    if (!track) ({ next, track } = addTrack(next, second.track.kind, second.track.kind === 'audio' ? undefined : above));
  }
  next = withClips(next, track.id, [...track.clips, moved].sort((a, b) => a.start - b.start));
  return { next, id: moved.id, start: moved.start, sound, covers };
}
