// Moves that film and social editors are known for, each one with a single click. They are made of normal items: zoom layers,
// a held picture, sounds, texts. Every part can be changed or taken out afterwards.
import { freezeTogether } from './arrange.js';
import { clipLimit, cutTimes } from './cuts.js';
import { clipAt } from './keyframes.js';
import { moreMoves } from './move-library.js';
import { startingVolume } from './sound-library.js';
import { addTextTemplate, drawing, put, text } from './templates.js';
import { addTrack, canvasSize, clipFades, clipLength, defaultTransform, elapsedAt, evaluate, isFrozen, mainTrackId, onFrame, pictureGeometry, roomFor, roundTime, sourceAfter, sourceLimit, transitionLimit, withClips } from './project-model.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const newId = () => crypto.randomUUID();
const tiny = 0.000002;
// A reason that a move does not fit here. People read it.
export class MoveProblem extends Error {}
const fail = (message) => { throw new MoveProblem(message); };
const overVideo = 'Put the playhead over a video clip first.';

// All times of a move count from the playhead.
const moment = (work, by) => roundTime(work.at + by);
const mainEntries = (work) => evaluate(work.next).entries.filter(({ track }) => track.id === mainTrackId);
const targetEntries = (work) => {
  if (work.selected.size) {
    const chosen = evaluate(work.next).entries.filter(({ clip, track }) => work.selected.has(clip.id) && track.kind === 'video');
    if (chosen.length) return chosen;
  }
  return mainEntries(work);
};
const freeMain = (work) => { if (work.next.tracks.find(({ id }) => id === mainTrackId).locked) fail('Unlock the main video first.'); };

// `below` is a row that the clip has to stay under.
function add(work, kind, clip, below) {
  ({ next: work.next, track: work.row } = put(work.next, kind, clip, below));
  work.added.push(clip.id);
  return clip;
}

// Nothing reaches past the end of the video, or a black picture would follow it.
function span(work, by, length) {
  const start = Math.max(0, moment(work, by));
  const end = Math.min(work.end, moment(work, by + length));
  return end - start >= 0.05 ? { start, in: 0, out: roundTime(end - start) } : null;
}

function layer(work, kind, preset, by, length, more = {}, below) {
  const place = span(work, by, length);
  return place && add(work, kind, { id: newId(), ...place, preset, intensity: 1, ...more }, below ?? work.below);
}
const effect = (work, ...rest) => layer(work, 'effect', ...rest);
const filter = (work, ...rest) => layer(work, 'filter', ...rest);
const zoom = (work, by, length, settings, below) => effect(work, 'zoom', by, length, { zoom: { from: 1, to: 1, x: 0.5, y: 0.38, ramp: 0, release: 0, ...settings } }, below);

function sound(work, id, by, { until = false, loud = 1 } = {}) {
  const asset = work.sound(id);
  if (!asset) return;
  // A build-up ends at its moment. Without enough room before it, only its end is heard.
  const from = moment(work, until ? by - asset.duration : by);
  const skip = Math.max(0, -from);
  const start = roundTime(from + skip);
  const out = roundTime(Math.min(asset.duration, skip + work.end - start));
  if (out - skip < 0.05) return;
  const clip = { id: newId(), assetId: asset.id, start, in: roundTime(skip), out, volume: roundTime(startingVolume(asset) * loud), muted: false };
  if (out < asset.duration - 0.01) Object.assign(clip, clipFades({ ...clip, fadeOut: roundTime(Math.min(0.2, (out - skip) / 3)) }));
  work.items.add(asset.id);
  add(work, 'audio', clip);
}

function words(work, by, length, parts) {
  const place = span(work, by, length);
  if (!place || place.out < 0.3) return;
  const { project, ids } = addTextTemplate(work.next, { length, parts }, place.start, work.shape, work.assets, place.out);
  for (const id of project.items) work.items.add(id);
  work.next = project;
  work.added.push(...ids);
}

// All sound stops for a moment. Volume points that are there already stay as they were outside of it.
function silence(work, by, length, fade = 0.04) {
  const [from, to] = [Math.max(0, moment(work, by)), Math.min(work.end, moment(work, by + length))];
  const quieter = ({ clip, start, end }) => {
    const source = (time) => roundTime(clamp(sourceAfter(clip, clamp(time, start, end) - start), clip.in, clip.out));
    const value = (time) => roundTime(clipAt(clip, source(time)).volume);
    const [first, last] = [source(from - fade), source(to + fade)];
    const points = new Map((clip.keys?.volume ?? []).filter(({ time }) => time < first || time > last).map((point) => [point.time, point]));
    for (const [time, level] of [[from - fade, value(from - fade)], [to + fade, value(to + fade)], [from, 0], [to, 0]]) points.set(source(time), { time: source(time), value: level });
    return { ...clip, keys: { ...clip.keys, volume: [...points.values()].sort((a, b) => a.time - b.time) } };
  };
  const heard = new Map(evaluate(work.next).entries.filter(({ clip, track, start, end }) => start < to - tiny && end > from + tiny && !track.locked && !track.muted && !clip.muted && !clip.off && !isFrozen(clip) &&
    !work.added.includes(clip.id) && (clip.volume > 0 || clip.keys?.volume) && work.assets.get(clip.assetId)?.hasAudio).map((entry) => [entry.clip.id, entry]));
  work.next = { ...work.next, tracks: work.next.tracks.map((track) => track.clips.some(({ id }) => heard.has(id)) ? { ...track, clips: track.clips.map((clip) => heard.has(clip.id) ? quieter(heard.get(clip.id)) : clip) } : track) };
}

// The picture stands still for `length` seconds. Everything after it moves along, so texts and captions stay right.
function hold(work, length) {
  const chosen = work.selected.size ? evaluate(work.next).entries.find(({ clip, track }) => work.selected.has(clip.id) && track.kind === 'video') : undefined;
  const entry = chosen ?? (mainEntries(work).find(({ start, end }) => work.at >= start - tiny && work.at < end - tiny) ?? mainEntries(work).at(-1));
  const asset = work.assets.get(entry?.clip.assetId);
  if (!entry || asset?.missing) fail(overVideo);
  if (asset.kind === 'image') {
    if (!chosen) fail(overVideo);
    if (entry.track.locked) fail('Unlock the selected image first.');
    work.at = roundTime(Math.max(entry.start, Math.min(work.at, entry.end)));
    work.below = entry.track.id;
    return;
  }
  if (asset.kind !== 'video' || isFrozen(entry.clip)) fail(overVideo);
  freeMain(work);
  const { rippleOthers } = work.next;
  const along = freezeTogether({ ...work.next, rippleOthers: true }, work.assets, entry, Math.min(work.at, entry.end), length, work.rate);
  const { next, still, cutTime } = along.next ? along : freezeTogether({ ...work.next, rippleOthers: false }, work.assets, entry, Math.min(work.at, entry.end), length, work.rate);
  work.next = { ...next, rippleOthers };
  work.at = roundTime(cutTime);
  work.end = evaluate(work.next).duration;
  work.added.push(still.id);
}

// The clip of the main video at a moment, once more above it and without its sound. `shift` shows an earlier part of it, and
// `change(transform, asset, tall)` gives what is different; `tall` is the picture's part of the height of the video. The answer is the row it lies on.
function copy(work, by, length, change, shift = 0, goesOn = !shift) {
  const start = moment(work, by);
  const entry = targetEntries(work).find((item) => start >= item.start - tiny && start < item.end - 0.05);
  const asset = work.assets.get(entry?.clip.assetId);
  if (!asset || asset.missing || !['video', 'image'].includes(asset.kind)) return undefined;
  const until = Math.min(work.end, roundTime(start + length));
  const end = Math.min(entry.end, until);
  if (end - start < 0.05) return undefined;
  const { fadeIn, fadeOut, group, motionIn, motionOut, motionLoop, marks, ...clip } = entry.clip;
  const { volume, ...keys } = clip.keys ?? {};
  if (Object.keys(keys).length) clip.keys = keys;
  else delete clip.keys;
  const transform = { ...defaultTransform, ...clip.transform };
  const canvas = canvasSize(work.next, work.assets);
  const late = Math.max(shift, entry.start - start);
  const piece = { ...clip, id: newId(), start, in: roundTime(sourceAfter(entry.clip, start - entry.start + late)), out: roundTime(sourceAfter(entry.clip, end - entry.start + late)), muted: true,
    ...change(transform, asset, pictureGeometry(transform, asset.width, asset.height, ...canvas).h / canvas[1]) };
  // It goes on over a cut, in one piece for each clip.
  const more = goesOn && until - end > 0.1;
  if (more) delete piece.motionOut;
  if (goesOn === 'later') delete piece.motionIn;
  add(work, 'video', Object.fromEntries(Object.entries(piece).filter(([, value]) => value !== undefined)));
  const { row } = work;
  if (more) copy(work, end - work.at, until - end, change, 0, 'later');
  return row;
}
// The same, standing still.
const still = (work, by, length, change) => copy(work, by, length, (transform, asset) => {
  const { clip, start, end } = targetEntries(work).find((item) => moment(work, by) >= item.start - tiny && moment(work, by) < item.end - 0.05);
  const held = asset.kind === 'video' && !isFrozen(clip) && { freeze: roundTime(sourceAfter(clip, moment(work, by) - start)), in: 0, out: roundTime(Math.min(length, end - moment(work, by))), speed: undefined, curve: undefined, keys: undefined };
  return { ...held, ...change(transform, asset) };
}, 0, false);

// The cut of the main video that is nearest to the playhead.
function nearestCut(work) {
  const main = mainEntries(work);
  if (main.length < 2) fail('This goes on a cut between two clips. Split a clip or add another one first.');
  const index = main.slice(0, -1).reduce((best, { end }, at) => Math.abs(end - work.at) < Math.abs(main[best].end - work.at) ? at : best, 0);
  work.at = main[index].end;
  return [main[index], main[index + 1]];
}

const changeClip = (work, id, change) => { work.next = { ...work.next, tracks: work.next.tracks.map((track) => track.clips.some((clip) => clip.id === id) ? { ...track, clips: track.clips.map((clip) => clip.id === id ? change(clip) : clip) } : track) }; };

// The sound of one side of a cut reaches past it: the next one is heard early, or the last one stays a little longer.
function overlapSound(work, early) {
  freeMain(work);
  const [left, right] = nearestCut(work);
  const [entry, other] = early ? [right, left] : [left, right];
  const { clip, start } = entry;
  const asset = work.assets.get(clip.assetId);
  if (!asset?.hasAudio || asset.missing || isFrozen(clip)) fail(early ? 'The clip after this cut has no sound.' : 'The clip before this cut has no sound.');
  if (clip.muted) fail('The sound of this clip is on its own row already. Drag its edge past the cut.');
  // How much of the source is left on that side, in seconds of the timeline.
  const spare = early ? -elapsedAt(clip, Math.max(0, clip.in - 3 * (clip.speed ?? 1))) : elapsedAt(clip, Math.min(sourceLimit(clip, asset), clip.out + 3 * (clip.speed ?? 1))) - clipLength(clip);
  const by = onFrame(Math.min(0.7, spare, clipLength(other.clip) * 0.6), work.rate);
  if (!(by >= 0.12)) fail(early ? 'This video has no sound before the place where the clip starts. Shorten the start of the clip a little first.' : 'This video has no sound after the place where the clip ends. Shorten the end of the clip a little first.');
  const { transform, keys, color, grade, mask, motionIn, motionOut, motionLoop, ...rest } = clip;
  const piece = { ...rest, ...(keys?.volume && { keys: { volume: keys.volume } }), id: newId(), start: roundTime(early ? start - by : start), group: clip.group ?? newId() };
  if (early) piece.in = roundTime(sourceAfter(clip, -by));
  else piece.out = roundTime(sourceAfter(clip, clipLength(clip) + by));
  piece[early ? 'fadeIn' : 'fadeOut'] = roundTime(Math.min(0.25, by));
  Object.assign(piece, clipFades(piece));
  if (piece.start < 0) fail('There is no room before this cut.');
  changeClip(work, clip.id, (item) => ({ ...item, muted: true, group: piece.group }));
  // The other side makes room for it.
  if (!other.clip.muted && work.assets.get(other.clip.assetId)?.hasAudio) changeClip(work, other.clip.id, (item) => { const next = { ...item, [early ? 'fadeOut' : 'fadeIn']: Math.max(by, item[early ? 'fadeOut' : 'fadeIn'] ?? 0) }; return { ...next, ...clipFades(next) }; });
  let track = work.next.tracks.find((lane) => lane.kind === 'audio' && !lane.locked && roomFor(lane.clips, piece));
  if (!track) ({ next: work.next, track } = addTrack(work.next, 'audio'));
  work.next = withClips(work.next, track.id, [...track.clips, piece]);
  work.chosen = piece.id;
}

// A transition on the nearest cut.
function joined(work, kind, length) {
  freeMain(work);
  const [left, right] = nearestCut(work);
  const duration = Math.min(length, transitionLimit(left, right, kind, work.assets));
  if (duration < 0.08) fail('The clips beside this cut are too short for a transition.');
  work.next = { ...work.next, transitions: [...(work.next.transitions ?? []).filter(({ from }) => from !== left.clip.id), { from: left.clip.id, to: right.clip.id, kind, duration, sound: true }] };
}

const camera = (name, detail, length, add, more) => ({ name, detail, length, add, group: 'Video', sounds: [], best: 0.4, ...more });
const story = (name, detail, length, add, more = {}) => ({ ...camera(name, detail, length, add, more), group: more.group ?? 'Story' });
const talk = (name, detail, length, add, more = {}) => ({ ...camera(name, detail, length, add, more), group: more.group ?? 'Text' });
const ending = (name, detail, length, add, more = {}) => ({ ...camera(name, detail, length, add, more), group: more.group ?? 'Ending' });

// `length` is about how long it lasts, `best` the moment that shows it best, counted from where it was put. `texts` are placeholders
// for people's own words. `card` says how the little sample in the library is made: two shots of two seconds, with the move `at` a moment.
export const moves = Object.freeze({
  crashZoom: camera('Crash zoom', 'Rushes in on the face, with a whoosh and a hit. For the most important word', 1.6, (work) => {
    zoom(work, 0, 1.6, { to: 1.7, ramp: 0.18, release: 0.28 });
    sound(work, 'whoosh-fast', 0);
    sound(work, 'thud', 0.16);
  }, { sounds: ['whoosh-fast', 'thud'] }),
  punchIn: camera('Punch-in', 'Cuts a little closer for one sentence, as if there was a second camera', 2, (work) => { zoom(work, 0, 2, { from: 1.22, to: 1.22 }); }),
  slowPush: camera('Slow push', 'Comes closer through the whole shot, so slowly that people feel it before they see it', 3, (work) => {
    const entry = mainEntries(work).find(({ start, end }) => work.at >= start - tiny && work.at < end - tiny) ?? mainEntries(work).at(-1) ?? fail(overVideo);
    work.at = entry.start;
    zoom(work, 0, entry.end - entry.start, { to: 1.16 });
  }, { best: 1.9, card: { at: 0 } }),
  reveal: camera('Pull back', 'Starts very close and pulls back to show everything', 2, (work) => {
    zoom(work, 0, 1.4, { from: 2.4, to: 1, ramp: 0.8 });
    sound(work, 'whoosh-deep', 0);
  }, { sounds: ['whoosh-deep'], best: 0.1, card: { at: 0.4 } }),
  impact: camera('Hit', 'The picture shakes and flashes on one hard moment', 0.6, (work) => {
    effect(work, 'shake', 0, 0.5);
    effect(work, 'flash', 0, 0.25, { intensity: 0.7 });
    sound(work, 'slam', 0);
  }, { sounds: ['slam'], best: 0.1, card: { at: 0.8 } }),
  secondCamera: camera('Second camera', 'Every second shot of a talking video comes a little closer, so jump cuts look intended', 3, (work) => {
    freeMain(work);
    const main = mainEntries(work);
    const wanted = main.filter(({ clip }) => work.selected.has(clip.id));
    const list = wanted.length > 1 ? wanted : main;
    let closer = false;
    let count = 0;
    for (const [index, { clip }] of list.entries()) {
      const before = list[index - 1]?.clip;
      closer = Boolean(before) && before.assetId === clip.assetId && !isFrozen(clip) && !closer;
      if (!closer || clip.keys?.scale || clip.keys?.y || Math.abs((clip.transform?.scale ?? 1) - (before.transform?.scale ?? 1)) > 0.02) continue;
      count++;
      changeClip(work, clip.id, (item) => { const place = { ...defaultTransform, ...item.transform }; return { ...item, transform: { ...place, scale: roundTime(Math.min(4, place.scale * 1.18)), y: roundTime(place.y * 1.18 + 0.12 * 0.18) } }; });
    }
    if (!count) fail('This is for jump cuts: two clips in a row from the same video. The Speech tools tab makes them.');
    work.told = `${count} ${count === 1 ? 'shot comes' : 'shots come'} closer.`;
  }, { best: 0.6, card: { same: true, at: 2 } }),
  whip: camera('Whip with a whoosh', 'Swings across the nearest cut and adds a fast whoosh', 0.4, (work) => {
    joined(work, 'whip', 0.4);
    sound(work, 'whoosh-fast', -0.12);
  }, { sounds: ['whoosh-fast'], best: -0.02, card: { at: 2 }, group: 'Transitions' }),

  character: story('Meet the character', 'The picture freezes in black and white and the name slams in', 2.4, (work) => {
    hold(work, 2.4);
    filter(work, 'noir', 0, 2.4);
    zoom(work, 0, 2.4, { to: 1.1 });
    effect(work, 'flash', 0, 0.3);
    words(work, 0.25, 2.15, [text(work.texts[0], 70, 260, { style: 'classic', bold: true, color: '#ffd83d', animation: 'zoom', exit: 'fade' }), text(work.texts[1], 82, 125, { style: 'boxed', animation: 'left', exit: 'fade' }, { at: 0.25 })]);
    sound(work, 'shutter', 0);
    sound(work, 'thud', 0.28);
  }, { sounds: ['shutter', 'thud'], texts: ['THE NAME', 'and who this is'], best: 1.4, card: { at: 0.8 } }),
  scratch: story('Record scratch', 'Everything stops: “Yep, that’s me.” Then the story goes on', 2.6, (work) => {
    hold(work, 2.6);
    silence(work, 0, 2.6);
    zoom(work, 0, 2.6, { to: 1.12 });
    words(work, 0.6, 2, [text(work.texts[0], 80, 150, { style: 'classic', bold: true, animation: 'fade', exit: 'fade' })]);
    sound(work, 'record-scratch', 0);
  }, { sounds: ['record-scratch'], texts: ['Yep, that’s me.'], best: 1.6, card: { at: 0.8 } }),
  flashback: story('Flashback', 'A white flash, soft old colors and “Earlier that day”, until the end of this clip', 3, (work) => {
    // At the very end of a clip it starts with the next one.
    const entry = mainEntries(work).find(({ end }) => work.at < end - 0.4) ?? fail('Put the playhead further before the end of the video.');
    work.at = Math.max(work.at, entry.start);
    const length = roundTime(entry.end - work.at);
    filter(work, 'faded', 0, length);
    effect(work, 'edgeBlur', 0, length, { intensity: 0.6 });
    effect(work, 'flash', 0, 0.5);
    if (work.end - entry.end > 0.5) effect(work, 'flash', length, 0.4);
    words(work, 0.3, Math.min(2.4, length - 0.3), [text(work.texts[0], 80, 135, { style: 'typed', animation: 'type', exit: 'fade' })]);
    sound(work, 'whoosh-deep', -0.35);
  }, { sounds: ['whoosh-deep'], texts: ['Earlier that day'], best: 1.2, card: { at: 0.3 } }),
  silenceHit: story('Silence before the hit', 'All sound stops for half a second, then the hit lands twice as hard', 1.6, (work) => {
    if (work.at < 0.15) fail('Put the playhead on the moment of the hit, after the start of the video.');
    silence(work, -0.55, 0.55);
    zoom(work, 0, 0.7, { from: 1.3, to: 1, ramp: 0.45 });
    effect(work, 'shake', 0, 0.45);
    sound(work, 'boom', 0);
  }, { sounds: ['boom'], best: -0.2, group: 'Audio', card: { at: 1.2, note: '🔇 Silence', from: -0.55, to: 0 } }),
  buildUp: story('Build-up', 'A rising sound and a slow zoom that end in a flash at the playhead', 2, (work) => {
    if (work.at < 0.4) fail('Put the playhead on the moment of the reveal, after the start of the video.');
    const before = Math.min(1.6, work.at);
    zoom(work, -before, before, { to: 1.3 });
    effect(work, 'flash', 0, 0.45);
    sound(work, 'riser', 0, { until: true });
    sound(work, 'boom', 0, { loud: 0.8 });
  }, { sounds: ['riser', 'boom'], best: -0.2, group: 'Audio', card: { at: 1.6 } }),
  cutToBlack: story('Smash to black', 'One second of black without any sound, right after the punchline', 1, (work) => {
    hold(work, 1);
    silence(work, 0, 1);
    effect(work, 'blackout', 0, 1);
  }, { best: -0.05, card: { at: 1.2 } }),

  hook: talk('3-second hook', 'A line that makes people stay, with a quick zoom at the very start of the video', 3, (work) => {
    work.at = 0;
    zoom(work, 0, 1.2, { from: 1.35, to: 1, ramp: 0.5 });
    words(work, 0, 3, [text(work.texts[0], 24, 185, { style: 'sticker', animation: 'pop', exit: 'pop' })]);
    sound(work, 'whoosh', 0);
  }, { sounds: ['whoosh'], texts: ['WAIT FOR THE END'], best: 0.9, card: { at: 0 } }),
  count: talk('Count the points', 'A big number with a pop. Every click counts on: 1, 2, 3', 1.8, (work) => {
    const seen = evaluate(work.next).entries.filter(({ clip, track, start }) => track.kind === 'title' && /^\d{1,2}$/.test(clip.text) && start < work.at - 0.05).map(({ clip }) => Number(clip.text));
    words(work, 0, 1.8, [text(String(Math.min(99, Math.max(0, ...seen) + 1)), 26, 380, { style: 'sticker', x: 50, animation: 'bounce', exit: 'pop' })]);
    sound(work, 'pop', 0);
  }, { sounds: ['pop'], best: 0.7, card: { at: 0.4 } }),
  lookHere: talk('Look here', 'A hand-drawn ring and an arrow. Drag them to the right place', 2.4, (work) => {
    words(work, 0, 2.4, [drawing('ring-red', 50, 48, 0.42), drawing('down-red', 50, 24, 0.2, { at: 0.2 })]);
    sound(work, 'swipe', 0);
  }, { sounds: ['swipe'], shapes: ['ring-red', 'down-red'], best: 1, card: { at: 0.4 } }),
  soundFirst: talk('Hear it first (J-cut)', 'The sound of the next clip starts before its picture. Goes on the nearest cut', 0.7, (work) => overlapSound(work, true), { best: -0.3, card: { at: 2, note: '🔊 Next clip', from: -0.7, to: 0 } }),
  soundStays: talk('Let it finish (L-cut)', 'The sound of this clip goes on under the next picture. Goes on the nearest cut', 0.7, (work) => overlapSound(work, false), { best: 0.3, card: { at: 2, note: '🔊 Last clip', from: 0, to: 0.7 } }),

  softEnd: ending('Soft ending', 'Picture and sound go out together in the last second', 1.2, (work) => {
    const length = Math.min(1.2, work.end / 2);
    work.at = roundTime(work.end - length);
    effect(work, 'fadeOut', 0, length);
    const last = evaluate(work.next).entries.filter(({ clip, track, end }) => !track.locked && end > work.end - 0.4 && !clip.muted && !clip.off && work.assets.get(clip.assetId)?.hasAudio && !isFrozen(clip));
    for (const { clip, end } of last) changeClip(work, clip.id, (item) => { const next = { ...item, fadeOut: Math.max(item.fadeOut ?? 0, roundTime(Math.max(0.1, length - (work.end - end)))) }; return { ...next, ...clipFades(next) }; });
  }, { best: 0.6, card: { at: 2 } }),
  loop: ending('Endless loop', 'The end melts into the beginning, so nobody sees where the video starts again', 1, (work) => {
    freeMain(work);
    const [first] = mainEntries(work);
    const asset = work.assets.get(first?.clip.assetId);
    if (!asset || asset.missing || work.end < 2) fail('This needs a video of two seconds or more.');
    const length = onFrame(Math.min(0.6, clipLength(first.clip) / 3), work.rate);
    const { motionIn, fadeIn, group, ...start } = first.clip;
    const cut = cutTimes(work.next, work.assets, [{ start: 0, end: length }], { rate: work.rate });
    const main = cut.next.tracks.find(({ id }) => id === mainTrackId);
    const piece = { ...start, id: newId(), in: first.clip.in, out: roundTime(sourceAfter(first.clip, length)) };
    work.next = withClips(cut.next, mainTrackId, [...main.clips, piece]);
    // Music that lasted until the end still does.
    const long = new Map(evaluate(work.project).entries.filter(({ clip, track, end }) => track.kind === 'audio' && !track.locked && end > work.end - 0.1 && !clip.group).map((entry) => [entry.clip.id, entry]));
    work.next = { ...work.next, tracks: work.next.tracks.map((track) => track.kind !== 'audio' || track.locked ? track : { ...track, clips: track.clips.map((clip) => {
      const old = long.get(clip.id);
      return old && clip.in === old.clip.in ? { ...clip, out: roundTime(sourceAfter(old.clip, work.end - clip.start)) } : clip;
    }) }) };
    const list = mainEntries(work);
    const [before, last] = list.slice(-2);
    const duration = Math.min(0.5, transitionLimit(before, last, 'dissolve', work.assets));
    if (duration >= 0.08) work.next = { ...work.next, transitions: [...(work.next.transitions ?? []), { from: before.clip.id, to: last.clip.id, kind: 'dissolve', duration, sound: true }] };
    work.at = roundTime(before.end - 0.6);
  }, { best: 0.6, card: { at: 0 } }),

  ...moreMoves({ camera, story, talk, ending, effect, filter, zoom, sound, words, silence, hold, joined, copy, still, nearestCut, text, drawing, fail })
});

// Adds a move at `time`. `sound(id)` and `shape(key)` give library files that were loaded before, or nothing.
// The answer has the new project, what was added, and from where to where it is worth a look.
export function addMove(project, id, { assets, time, rate = 30, selected = new Set(), texts = [], sound: soundOf = () => undefined, shape = () => undefined }) {
  const move = moves[id];
  const { duration, entries } = evaluate(project);
  if (!entries.some(({ track }) => track.id === mainTrackId)) fail('Put a video on the timeline first.');
  const work = { project, next: project, assets, rate, selected, sound: soundOf, shape, at: onFrame(clamp(time, 0, Math.max(0, duration - 2 / rate)), rate), end: duration, added: [], items: new Set(project.items), texts: (move.texts ?? []).map((usual, index) => texts[index] ?? usual) };
  work.main = () => mainEntries(work);
  work.change = (clip, change) => changeClip(work, clip, change);
  move.add(work);
  if (work.next.tracks.reduce((sum, { clips }) => sum + clips.length, 0) > clipLimit) fail('This project has reached its clip limit.');
  // The parts stay together when one of them is moved, and go together when one of them is deleted.
  if (work.added.length > 1) {
    const parts = new Set(work.added);
    const group = newId();
    work.next = { ...work.next, tracks: work.next.tracks.map((track) => track.clips.some((clip) => parts.has(clip.id)) ? { ...track, clips: track.clips.map((clip) => parts.has(clip.id) ? { ...clip, group } : clip) } : track) };
  }
  const { duration: total } = evaluate(work.next);
  return { project: { ...work.next, items: [...work.items] }, added: work.added, chosen: work.chosen ?? work.added.find((part) => evaluate(work.next).entries.some(({ clip, track }) => clip.id === part && track.kind === 'title')) ?? work.added[0],
    start: Math.max(0, work.at - 0.6), end: Math.min(total, work.at + move.length + 0.5), best: clamp(work.at + move.best, 0, Math.max(0, total - 0.05)), at: work.at, told: work.told };
}
export const soundsIn = (id) => moves[id]?.sounds ?? [];
export const shapesOf = (id) => moves[id]?.shapes ?? [];
