// Takes pieces of time out of a video. The talking is cut through, together with the sound that is linked to it.
// Text, effects, photos and music are not: they get shorter, so nothing jumps inside them.
import { inStep, tidyRow } from './arrange.js';
import { keepSecond } from './caption-second.js';
import { carryKeys } from './keyframes.js';
import { clipFades, clipLength, elapsedAt, evaluate, isFrozen, mainTrackId, onFrame, roundTime, sourceAfter, trackEntries } from './project-model.js';

const tiny = 0.000002;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
// A video on another row that is longer than this shows the same scene from elsewhere, or a screen. It has to keep step.
const secondCamera = 20;
// A sound effect stays whole. Longer sounds are music and end with their picture.
const soundEffect = 4;
export const clipLimit = 1500;

// The pieces in order, on whole frames, none twice. What is left between two pieces is at least a few frames long.
export function cleanTimes(times, duration, rate = 30) {
  const edge = (time) => time <= 1 / rate ? 0 : time >= duration - 1 / rate ? duration : onFrame(time, rate);
  const list = [];
  for (const [start, end] of times.filter(({ start, end }) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .map(({ start, end }) => [edge(start), edge(end)]).sort((a, b) => a[0] - b[0])) {
    if (end - start < tiny) continue;
    const last = list.at(-1);
    if (last && start - last.end < 2.5 / rate) last.end = Math.max(last.end, end);
    else list.push({ start, end });
  }
  return list;
}

// Where a moment is after the pieces are gone. `times` come from cleanTimes.
export function timeAfter(times) {
  const gone = [0];
  for (const { start, end } of times) gone.push(gone.at(-1) + end - start);
  return (time) => {
    let low = 0;
    let high = times.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (times[middle].start < time) low = middle + 1;
      else high = middle;
    }
    const last = times[low - 1];
    return roundTime(time - gone[low] + (last ? Math.max(0, last.end - time) : 0));
  };
}

function kept(start, end, times) {
  const parts = [];
  let from = start;
  for (const [index, piece] of times.entries()) {
    if (piece.end <= from + tiny) continue;
    if (piece.start >= end - tiny) break;
    if (piece.start > from + tiny) parts.push({ from, to: piece.start, after: index });
    from = Math.max(from, piece.end);
  }
  if (from < end - tiny) parts.push({ from, to: end, after: times.filter((piece) => piece.end <= from + tiny).length });
  return parts;
}

const withFades = (clip) => clip.fadeIn || clip.fadeOut ? { ...clip, ...clipFades(clip) } : clip;

function piecesOf({ clip, start, end, track }, times, after) {
  return kept(start, end, times).map(({ from, to, after: number }, index) => {
    const [head, tail] = [from - start < tiny, end - to < tiny];
    const next = { ...clip, id: index ? crypto.randomUUID() : clip.id, in: head ? clip.in : roundTime(sourceAfter(clip, from - start)), out: tail ? clip.out : roundTime(sourceAfter(clip, to - start)) };
    if (!head) { delete next.motionIn; if (clip.fadeIn) next.fadeIn = 0; }
    if (!tail) { delete next.motionOut; if (clip.fadeOut) next.fadeOut = 0; }
    if (track.id !== mainTrackId) next.start = after(from);
    return { clip: withFades(next), number };
  }).filter(({ clip: next }) => next.out - next.in > tiny);
}

// The whole item at its new place, shorter by what went under it. Its points stay at the moments they were set for.
function shortened({ clip, start, end, track }, after, latest, asset) {
  const from = after(start);
  const effect = track.kind === 'audio' && end - start <= soundEffect;
  const length = roundTime(Math.min(effect ? end - start : after(end) - from, latest - from));
  if (length < 0.03) return null;
  const next = { ...clip, ...(track.id !== mainTrackId && { start: from }) };
  if (length > end - start - tiny) return next;
  if (clip.keys) {
    const media = asset && asset.kind !== 'image' && !isFrozen(clip);
    const move = (time) => roundTime(sourceAfter(clip, after(start + elapsedAt(clip, time)) - from));
    // What moves with the picture of a video stays with that picture. The volume belongs to what is heard with it.
    const [own, moved] = media ? [Object.fromEntries(Object.entries(clip.keys).filter(([name]) => name !== 'volume')), clip.keys.volume ? { volume: clip.keys.volume } : {}] : [{}, clip.keys];
    const carried = Object.fromEntries(Object.entries(carryKeys(moved, move, false)).map(([name, points]) => [name, points.filter(({ time }, index) => points[index + 1] === undefined || points[index + 1].time > time)]));
    next.keys = { ...own, ...carried };
  }
  next.out = roundTime(sourceAfter(clip, length));
  return withFades(clip.reveal ? revealed({ ...clip, start }, next, after) : next);
}

// A caption without the words that are gone. Words without a time of their own count as said between their neighbours.
export function cutCaption(cue, times, after) {
  const [start, end] = [after(cue.start), after(cue.end)];
  const whole = roundTime(end - start) >= roundTime(cue.end - cue.start) - tiny;
  if (whole) return { ...cue, start, end };
  const gone = (time) => times.some((piece) => time >= piece.start && time < piece.end);
  const tokens = [...cue.text.matchAll(/\S+/g)].map((match) => {
    const said = cue.words?.filter(({ from, to }) => from < match.index + match[0].length && to > match.index) ?? [];
    return { from: match.index, to: match.index + match[0].length, text: match[0], ...(said.length && { time: [said[0].start, said.at(-1).end] }) };
  });
  if (!cue.words?.length || tokens.every(({ time }) => !time)) return end - start < 0.1 ? null : revealed(cue, { ...cue, start, end }, after);
  for (const [index, token] of tokens.entries()) {
    if (token.time) continue;
    const before = tokens.slice(0, index).findLast(({ time }) => time)?.time[1] ?? 0;
    const next = tokens.slice(index).find(({ time }) => time)?.time[0] ?? cue.end - cue.start;
    token.time = [Math.min(before, next), Math.max(before, next)];
  }
  const said = tokens.filter(({ time }) => !gone(cue.start + (time[0] + time[1]) / 2));
  if (!said.length || end - start < 0.1) return null;
  let text = '';
  const words = [];
  let previous;
  for (const token of said) {
    if (previous) text += cue.text.slice(previous.to, token.from).includes('\n') ? '\n' : ' ';
    for (const word of cue.words) {
      if (word.to <= token.from || word.from >= token.to) continue;
      const [first, last] = [word.start, word.end].map((time) => roundTime(clamp(after(cue.start + time) - start, 0, end - start)));
      if (last > first) words.push({ from: Math.max(0, word.from - token.from) + text.length, to: Math.min(token.text.length, word.to - token.from) + text.length, start: first, end: last });
    }
    text += token.text;
    previous = token;
  }
  const { second: old, ...rest } = cue;
  const second = keepSecond(old, tokens.map((token) => ({ length: token.text.length, kept: said.includes(token) })));
  const next = { ...rest, start, end, text, ...(second && { second }) };
  if (words.length) next.words = words;
  else delete next.words;
  return revealed(cue, next, after);
}
// The moment the second line comes in, if there still is one.
function revealed(old, item, after) {
  if (!old.reveal) return item;
  const { reveal, ...rest } = item;
  const next = roundTime(after(old.start + old.reveal) - item.start);
  const length = item.end === undefined ? item.out - item.in : item.end - item.start;
  return item.text.includes('\n') && next > 0 && next < length ? { ...rest, reveal: next } : rest;
}

// Without `through` only the main video and what is linked to it is cut through. The ids in it are others that talk.
// The answer is null when the main row is locked. Items on other locked rows stay where they are.
export function cutTimes(project, assets, wanted, { rate = 30, through = new Set() } = {}) {
  const { entries, duration } = evaluate(project);
  const times = cleanTimes(wanted, duration, rate);
  const removed = roundTime(times.reduce((sum, { start, end }) => sum + end - start, 0));
  const main = entries.filter(({ track }) => track.id === mainTrackId);
  if (!times.length) return { next: project, removed: 0, times, after: (time) => time };
  if (main.length && main[0].track.locked) return null;
  const after = timeAfter(times);
  const moving = ({ clip }) => { const asset = assets.get(clip.assetId); return asset && asset.kind !== 'image' && !isFrozen(clip); };
  const talking = new Set(entries.filter((entry) => moving(entry) && !entry.track.locked && (entry.track.id === mainTrackId || through.has(entry.clip.id) ||
    entry.track.kind === 'video' && clipLength(entry.clip) > secondCamera)).map(({ clip }) => clip.id));
  for (const entry of entries) if (!entry.track.locked && moving(entry) && entries.some((other) => talking.has(other.clip.id) && inStep(other, entry))) talking.add(entry.clip.id);
  // Pairs of a picture and its sound stay pairs, one for each piece. In other groups everything stays together.
  const members = Map.groupBy(entries.filter(({ clip }) => clip.group), ({ clip }) => clip.group);
  const pairs = new Set([...members].filter(([, list]) => list.every((entry) => talking.has(entry.clip.id) && (entry === list[0] || inStep(list[0], entry)))).map(([group]) => group));
  const names = new Map();
  const groupOf = (group, number) => {
    if (!number) return group;
    const key = `${group} ${number}`;
    if (!names.has(key)) names.set(key, crypto.randomUUID());
    return names.get(key);
  };
  const ids = new Map();
  let next = { ...project, tracks: project.tracks.map((track) => {
    if (track.locked) return track;
    const list = entries.filter((entry) => entry.track.id === track.id).sort((a, b) => a.start - b.start);
    return { ...track, clips: list.flatMap((entry, index) => {
      if (talking.has(entry.clip.id)) {
        const pieces = piecesOf(entry, times, after).map(({ clip, number }) => pairs.has(clip.group) ? { ...clip, group: groupOf(clip.group, number) } : clip);
        ids.set(entry.clip.id, pieces.map(({ id }) => id));
        return pieces;
      }
      const latest = after(list[index + 1]?.start ?? duration);
      const clip = shortened(entry, after, latest, assets.get(entry.clip.assetId));
      ids.set(entry.clip.id, clip ? [clip.id] : []);
      return clip ?? [];
    }) };
  }) };
  for (const track of project.tracks) if (track.clips.length) next = tidyRow(next, track.id);
  // Transitions stay on the cuts that are still there, and so do blends.
  next.tracks = next.tracks.map((track) => track.clips.some(({ soundBlend }) => soundBlend) ? { ...track, clips: track.clips.map((clip) => {
    const pieces = clip.soundBlend && [...ids].find(([, list]) => list.includes(clip.id));
    const to = pieces && pieces[1].at(-1) === clip.id && ids.get(clip.soundBlend.to)?.[0];
    return !clip.soundBlend || to === clip.soundBlend.to ? clip : { ...clip, soundBlend: to ? { ...clip.soundBlend, to } : undefined };
  }) } : track);
  next.transitions = (project.transitions ?? []).flatMap((edit) => {
    const [from, to] = [ids.get(edit.from)?.at(-1), ids.get(edit.to)?.[0]];
    return from && to ? [{ ...edit, from, to }] : [];
  });
  next.captions = project.captions.flatMap((cue) => cutCaption(cue, times, after) ?? []).sort((a, b) => a.start - b.start);
  if (project.markers) next.markers = movedMarkers(project.markers, entries.filter(({ track, clip }) => track.kind === 'audio' && !talking.has(clip.id)), after);
  next = settled(project, next);
  return { next, removed, times, after, ids, locked: project.tracks.filter((track) => track.locked && trackEntries(track).some(({ end }) => end > times[0].start)).map(({ name }) => name) };
}

// Only the part of a project between two moments. It starts at 0, and every clip of the main video keeps its id. No row may be locked.
export function onlyPart(project, assets, start, end) {
  const { entries, duration } = evaluate(project);
  if (duration > start) return cutTimes(project, assets, rest([{ start, end: Math.min(end, duration) }], duration), { rate: 1e6, through: new Set(entries.map(({ clip }) => clip.id)) }).next;
  return { ...project, captions: project.captions.map((cue) => ({ ...cue, start: roundTime(cue.start - start), end: roundTime(cue.end - start) })) };
}

// Beats belong to the music they were found in. Other marks belong to a moment of the video.
function movedMarkers(markers, music, after) {
  return markers.flatMap((mark) => {
    const song = mark.beat && music.find(({ start, end }) => mark.time >= start - 0.002 && mark.time <= end + 0.002);
    if (!song) { const { length, ...rest } = mark; const left = length ? after(mark.time + length) - after(mark.time) : 0; return { ...rest, time: after(mark.time), ...(left >= 0.05 && { length: left }) }; }
    const time = roundTime(mark.time + after(song.start) - song.start);
    return time <= after(song.end) + 0.002 ? { ...mark, time } : [];
  }).sort((a, b) => a.time - b.time);
}

// Grouped items go along when their clip on the main video gets another place. Here everything has its place already, so an
// item that stayed where it was gets a new id, and nothing moves it a second time.
function settled(before, next) {
  const old = new Map(before.tracks.flatMap(trackEntries).map((entry) => [entry.clip.id, entry]));
  const now = next.tracks.flatMap(trackEntries);
  const movedGroups = new Set(now.filter(({ clip, track, start }) => clip.group && track.id === mainTrackId && old.has(clip.id) && Math.abs(old.get(clip.id).start - start) > tiny).map(({ clip }) => clip.group));
  if (!movedGroups.size) return next;
  return { ...next, tracks: next.tracks.map((track) => track.id === mainTrackId || track.locked ? track : { ...track, clips: track.clips.map((clip) =>
    movedGroups.has(clip.group) && Math.abs((old.get(clip.id)?.start ?? Infinity) - clip.start) <= tiny ? { ...clip, id: crypto.randomUUID() } : clip) }) };
}

// The pauses between words. `speech` says where somebody talks and `regions` which parts of the video are talking at all, so a
// scene without words is never a pause. `keep` seconds stay, a little more after a word than before the next one.
export function pausesIn(speech, regions, { least = 0.7, keep = 0.35 } = {}) {
  const pauses = [];
  for (const region of joined(regions, 0.05)) {
    let at = region.start;
    const said = joined(speech.filter(({ start, end }) => end > region.start && start < region.end), 0.001);
    for (const { start, end } of [...said, { start: region.end, end: region.end }]) {
      const quiet = start - at;
      if (quiet >= least - tiny && quiet > keep + 0.1) {
        const piece = { start: at === region.start ? at : at + keep * 0.55, end: start === region.end ? start : start - keep * 0.45 };
        if (piece.end - piece.start > 0.05) pauses.push({ start: roundTime(piece.start), end: roundTime(piece.end), quiet: roundTime(quiet), from: roundTime(at), to: roundTime(start) });
      }
      at = Math.max(at, end);
    }
  }
  return pauses;
}

// Pieces that touch or nearly touch become one.
export function joined(pieces, room = 0) {
  const list = [];
  for (const { start, end } of [...pieces].sort((a, b) => a.start - b.start)) {
    const last = list.at(-1);
    if (last && start <= last.end + room) last.end = Math.max(last.end, end);
    else list.push({ start, end });
  }
  return list;
}

// The opposite of some pieces: what is left of the time from 0 to `duration`.
export function rest(pieces, duration) {
  let from = 0;
  const list = [];
  for (const { start, end } of [...joined(pieces), { start: duration, end: duration }]) {
    if (start - from > tiny) list.push({ start: from, end: start });
    from = Math.max(from, end);
  }
  return list;
}
