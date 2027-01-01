const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { carryKeys, cleanEase, clipAt, dropKeys, easeAt, easeKeys, easeOf, editValues, fromKeyframes, keyTimes, moveKeys, putKeys, stillKeys, textAt, toggleKeysAt, valueAt } = require('../src/renderer/keyframes.js');
const { audioStems, maskAt, layerLook, splitClip, transformAt } = require('../src/renderer/project-model.js');
const { defaultTransform } = require('../src/renderer/project-model.js');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { normalizeCaptionAppearance } = require('../src/renderer/caption-styles.js');

const file = 'a'.repeat(32);
const near = (value, wanted, room = 1e-6) => assert.ok(Math.abs(value - wanted) <= room, `${value} is not ${wanted}`);

// What Cutroom did up to version 1.20 with one of its keyframes, kept here to compare with.
function oldTransform(clip, moment) {
  const points = clip.keyframes;
  const index = points.findIndex(({ time }) => time >= moment);
  const right = points[index] ?? points.at(-1);
  const left = index > 0 ? points[index - 1] : right;
  const portion = left === right ? 0 : (moment - left.time) / (right.time - left.time);
  return Object.fromEntries(['x', 'y', 'scale', 'opacity'].map((key) => [key, left[key] + (right[key] - left[key]) * portion]));
}

test('old keyframes look the same after they are converted', () => {
  let seed = 7;
  const chance = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  for (let round = 0; round < 60; round++) {
    let time = 0;
    const fixed = { y: chance() < 0.5, opacity: chance() < 0.5 };
    const keyframes = Array.from({ length: 1 + Math.floor(chance() * 9) }, () => ({ time: (time += 0.1 + chance()), x: chance() * 4 - 2, y: fixed.y ? 0.3 : chance(), scale: chance() < 0.4 ? 1 : 0.05 + chance() * 3, opacity: fixed.opacity ? 0.5 : chance() }));
    const clip = { id: 'c1', assetId: file, in: 0, out: 12, volume: 1, transform: { x: 1, y: 1, scale: 2, angle: 30, opacity: 0.2, left: 0.1 }, keyframes };
    const project = { name: 'Old', items: [file], captions: [], tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [clip] }] };
    const [saved] = validatedProject(project, new Map([[file, { kind: 'video', duration: 20, hasAudio: true }]])).tracks[0].clips;
    assert.equal(saved.keyframes, undefined);
    if (fixed.y) assert.equal(saved.keys?.y, undefined);
    for (let moment = -0.5; moment < 13; moment += 0.0713) {
      const [before, after] = [oldTransform(clip, moment), transformAt(saved, moment)];
      for (const key of ['x', 'y', 'scale', 'opacity']) near(after[key], before[key]);
      assert.deepEqual([after.angle, after.left], [30, 0.1]);
    }
  }
  assert.deepEqual(fromKeyframes({ id: 'c' }), { id: 'c' });
});

test('the ways between keyframes go as their names say', () => {
  near(easeAt(undefined, 0.3), 0.3);
  near(easeAt('smooth', 0.5), 0.5, 1e-4);
  assert.ok(easeAt('smooth', 0.2) < 0.12 && easeAt('smooth', 0.8) > 0.88);
  assert.ok(easeAt('slowStart', 0.5) < 0.35 && easeAt('slowEnd', 0.5) > 0.65);
  near(easeAt('slowStart', 0.3), 1 - easeAt('slowEnd', 0.7), 1e-4);
  assert.deepEqual([easeAt('hold', 0.99), easeAt('hold', 1)], [0, 1]);
  near(easeAt([1 / 3, 1 / 3, 2 / 3, 2 / 3], 0.4), 0.4, 1e-4);
  assert.ok(easeAt([0.3, 1.6, 0.6, 1], 0.6) > 1, 'an own curve can go past its goal');
  assert.deepEqual([cleanEase('even'), cleanEase('nothing'), cleanEase([5, 9, -1, 0]), cleanEase('hold')], [undefined, undefined, [1, 2, 0, 0], 'hold']);
  const points = [{ time: 1, value: 10, ease: 'hold' }, { time: 3, value: 20 }, { time: 5, value: 0 }];
  assert.deepEqual([0, 1, 2.9, 3, 4, 9].map((time) => valueAt(points, time)), [10, 10, 10, 20, 10, 0]);
});

test('each property has its own keyframes, and the rest stays as it is', () => {
  let clip = { id: 'c', assetId: 'a', in: 0, out: 10, volume: 0.5, transform: { x: 0.1 }, mask: { shape: 'circle', x: 0, y: 0, width: 0.5, height: 0.5, angle: 0, feather: 0 } };
  clip = putKeys(clip, 1, { x: 0, volume: 1 });
  clip = editValues(clip, 3, { x: 0.4, angle: 20, volume: 9 });
  assert.deepEqual(clip.keys, { x: [{ time: 1, value: 0 }, { time: 3, value: 0.4 }], volume: [{ time: 1, value: 1 }, { time: 3, value: 3 }] });
  assert.equal(clip.transform.angle, 20);
  near(transformAt(clip, 2).x, 0.2);
  assert.equal(clipAt(clip, 2).keys, undefined);
  clip = easeKeys(clip, 1.5, 'smooth', ['x']);
  assert.deepEqual(easeOf(clip, 2).map(({ name, ease }) => [name, ease]), [['x', 'smooth'], ['volume', 'even']]);
  // A keyframe between two others takes over the way of the one before it.
  assert.equal(putKeys(clip, 2, { x: 0.3 }).keys.x[1].ease, 'smooth');
  assert.deepEqual(keyTimes(moveKeys(clip, 3, 6)), [1, 6]);
  const once = dropKeys(clip, 1, ['x']);
  assert.deepEqual([once.keys.x.length, dropKeys(once, 3, ['x']).keys.x, dropKeys(once, 3, ['x']).transform.x], [1, undefined, 0.4]);
  near(stillKeys(clip, ['x'], 3).transform.x, 0.4);
  // Masks, crops, colors and layers.
  clip = putKeys(putKeys(clip, 0, { 'mask.x': 0, left: 0, right: 0, 'color.light': 1 }), 10, { 'mask.x': 1, left: 0.9, right: 0.9, 'color.light': 2 });
  near(maskAt(clip, 5).x, 0.5);
  near(clipAt(clip, 5).color.light, 1.5);
  const { left, right } = transformAt(clip, 9.9);
  assert.ok(left + right <= 0.99 + 1e-9, 'a part of the picture stays');
  const layer = { clip: { id: 'l', start: 2, in: 0, out: 4, preset: 'zoom', zoom: { from: 1.5, to: 1.5, x: 0, y: 0.5, ramp: 0, release: 0 }, keys: { 'zoom.x': [{ time: 0, value: 0 }, { time: 4, value: 1 }] } }, track: { kind: 'effect' }, start: 2, end: 6 };
  near(layerLook(layer, 4).x, 0.5);
  const blur = { clip: { id: 'b', start: 0, in: 0, out: 2, preset: 'blur', intensity: 1, keys: { intensity: [{ time: 0, value: 0 }, { time: 2, value: 1 }] } }, track: { kind: 'effect' }, start: 0, end: 2 };
  assert.equal(layerLook(blur, 0), null);
  near(layerLook(blur, 1).blur * 2, layerLook(blur, 2).blur);
});

test("keyframes toggle across selected clips at each clip's own source time", () => {
  const video = { id: 'v', assetId: file, in: 0, out: 10, volume: 1, transform: { x: 0.3 } };
  const song = { id: 's', assetId: 'song', in: 0, out: 10, volume: 0.4 };
  const ready = putKeys(video, 2, { x: 0.3 });
  const candidates = [{ clip: ready, track: { kind: 'video' }, source: 2 }, { clip: song, track: { kind: 'audio' }, source: 4 }];
  const batch = toggleKeysAt(candidates);
  assert.deepEqual(batch[0].next.keys.x, [{ time: 2, value: 0.3 }]);
  assert.deepEqual(batch[1].next.keys, { volume: [{ time: 4, value: 0.4 }] });
  const removed = toggleKeysAt(batch.map(({ next }, index) => ({ ...candidates[index], clip: next })));
  assert.equal(removed[0].next.keys, undefined);
  assert.equal(removed[1].next.keys, undefined);

  const keyed = [
    { clip: putKeys(video, 2, { x: 0.3, y: 0.2 }), track: { kind: 'video' }, source: 2, names: ['x'] },
    { clip: putKeys(video, 4, { x: -0.1, opacity: 0.5 }), track: { kind: 'video' }, source: 4, names: ['x'] }
  ];
  const dots = toggleKeysAt(keyed);
  assert.deepEqual(dots.map(({ next }) => Object.keys(next.keys).sort()), [['y'], ['opacity']]);
  assert.deepEqual(toggleKeysAt(dots.map(({ next }, index) => ({ ...keyed[index], clip: next }))).map(({ next }) => Object.keys(next.keys).sort()), [['x', 'y'], ['opacity', 'x']].map((names) => names.sort()));
});

test('a cut clip goes on where it was, and a turned one runs back the same way', () => {
  const clip = { id: 'c', assetId: 'a', start: 0, in: 2, out: 8, speed: 2, volume: 1, keys: { x: [{ time: 2, value: 0, ease: 'slowStart' }, { time: 6, value: 1, ease: [0.2, 0.1, 0.7, 1.4] }, { time: 8, value: -1 }] } };
  const track = { id: 't', kind: 'video', clips: [clip] };
  const { left, right } = splitClip({ tracks: [track], transitions: [] }, { clip, track, start: 0, end: 3 }, { fps: 30 }, 1.5);
  for (const moment of [2, 3, 4.9, 5, 5.1, 7, 8]) for (const piece of [left, right]) near(transformAt(piece, moment).x, transformAt(clip, moment).x);
  const turned = carryKeys(clip.keys, (time) => 8 - time, true);
  for (let moment = 2; moment <= 8; moment += 0.25) near(valueAt(turned.x, 8 - moment), valueAt(clip.keys.x, moment), 1e-4);
  const held = carryKeys({ x: [{ time: 0, value: 1, ease: 'hold' }, { time: 2, value: 5 }] }, (time) => 2 - time, true);
  assert.deepEqual([valueAt(held.x, 0), valueAt(held.x, 0.01), valueAt(held.x, 2)], [5, 1, 1]);
});

test('damaged keyframes are refused, and foreign ones are left out', () => {
  const project = (keys, kind = 'video') => ({ name: 'Keys', items: [file], captions: [], tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [] },
    { id: 'b1', kind, name: 'Row', clips: [kind === 'title' ? { id: 'c1', start: 0, in: -1, out: 5, text: 'Hi', keys } : { id: 'c1', assetId: file, start: 0, in: 0, out: 5, volume: 1, muted: false, keys }] }] });
  const registry = new Map([[file, { kind: 'video', duration: 10, hasAudio: true }]]);
  const saved = (...args) => validatedProject(project(...args), registry).tracks[1].clips[0].keys;
  const keys = { x: [{ time: 1, value: 0.5, ease: 'smooth' }, { time: 2, value: 1 }], volume: [{ time: 0, value: 2 }], unknown: [{ time: 0, value: 1 }], 'mask.x': [{ time: 0, value: 0 }] };
  assert.deepEqual(saved(keys), { x: keys.x, volume: keys.volume });
  assert.deepEqual(saved(keys, 'audio'), { volume: keys.volume });
  assert.deepEqual(saved({ x: [{ time: -0.5, value: 150 }], opacity: [{ time: 0, value: 0 }] }, 'title'), { x: [{ time: -0.5, value: 150 }], opacity: [{ time: 0, value: 0 }] });
  for (const bad of [{ x: 'no' }, { x: [{ time: 2, value: 0 }, { time: 1, value: 0 }] }, { x: [{ time: 1, value: 9 }] }, { x: [{ time: 99, value: 0 }] }, { x: [null] }, []]) assert.throws(() => saved(bad), /keyframe/i);
});

test('an animated text moves, turns and grows as one piece', () => {
  const appearance = normalizeCaptionAppearance({ style: 'classic', opacity: 0.5, layout: { x: 50, y: 40, scale: 100, alignment: 5 } });
  assert.deepEqual(textAt({ appearance }, 1), { appearance });
  const item = { appearance, in: 1, keys: { x: [{ time: 1, value: 50 }, { time: 3, value: 100 }], scale: [{ time: 1, value: 100 }, { time: 3, value: 300 }], opacity: [{ time: 1, value: 0 }, { time: 3, value: 1 }] } };
  const { appearance: plain, move } = textAt(item, 1);
  assert.deepEqual(move, { x: 0.25, y: 0, grow: 2, angle: 0, opacity: 0.5 });
  assert.equal(plain.opacity, undefined);
  assert.equal(textAt(item, 1.5).appearance, plain, 'the letters are laid out once');
});

test('volume keyframes are heard at their own time', async (t) => {
  const media = await fixtures(t);
  await media.create('tone', 'wav', ['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=6', '-c:a', 'pcm_s16le']);
  const base = { id: 's', assetId: 'tone', start: 0.5, in: 1, out: 5, volume: 1, muted: false };
  const track = (clip) => ({ tracks: [{ id: 'main', kind: 'video', clips: [] }, { id: 'a1', kind: 'audio', clips: [clip] }] });
  const volume = [{ time: 2, value: 1 }, { time: 3, value: 0.2, ease: 'hold' }, { time: 4, value: 0.8 }];
  assert.equal(audioStems([{ clip: { ...base, volume: 0, keys: { volume } }, track: {}, start: 0 }], new Map([['tone', { hasAudio: true }]])).length, 1);
  const files = await media.exports([track(base), track({ ...base, keys: { volume } }), track({ ...base, speed: 2, keys: { volume } })]);
  const levels = [];
  for (const file of files) {
    const wave = await encode(['-i', file, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'pipe:1']);
    levels.push((time) => { let sum = 0; for (let index = 0; index < 960; index++) sum += wave.readFloatLE((Math.round((time - 0.01) * 48000) + index) * 4) ** 2; return Math.sqrt(sum / 960); });
  }
  const [plain, shaped, fast] = levels;
  // The clip starts at 0.5 with second 1 of its file, so second 3 of the file is heard at 2.5.
  for (const [time, wanted] of [[1, 1], [2, 0.6], [2.5, 0.2], [3, 0.2], [3.45, 0.2], [3.55, 0.8], [4.3, 0.8]]) near(shaped(time) / plain(time), wanted, 0.03);
  for (const [time, wanted] of [[0.9, 1], [1.25, 0.6], [1.7, 0.2], [2.1, 0.8]]) near(fast(time) / plain(1), wanted, 0.04);
});

test('Claude reads and writes keyframes with the names of its other fields', () => {
  const assets = new Map([[file, { id: file, name: 'a.mp4', kind: 'video', duration: 10, fps: 30, width: 1920, height: 1080, hasAudio: true }]]);
  const start = { name: 'P', canvas: { mode: 'custom', width: 1920, height: 1080, background: '#000000' }, items: [file], captions: [], transitions: [], tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [{ id: 'aa', assetId: file, in: 2, out: 8, speed: 2, volume: 1, muted: false }] }] };
  const run = (project, ...edits) => applyEdits(project, assets, edits).project;
  const one = (project, id) => describeProject(project, assets).tracks.flatMap(({ items }) => items).find((item) => item.id === id);
  let project = run(start, { do: 'change', id: 'aa', animate: [{ at: 0, x: 0, volume: 1, ease: 'smooth' }, { at: 1, x: 0.5 }, { at: 2, volume: 0.2, 'color.light': 1.5 }] });
  const [clip] = project.tracks[0].clips;
  assert.deepEqual(clip.keys, { x: [{ time: 2, value: 0, ease: 'smooth' }, { time: 4, value: 0.5 }], volume: [{ time: 2, value: 1, ease: 'smooth' }, { time: 6, value: 0.2 }], 'color.light': [{ time: 6, value: 1.5 }] });
  const points = one(project, 'aa').animate;
  assert.deepEqual(points, [{ at: 0, x: 0, volume: 1, ease: 'smooth' }, { at: 1, x: 0.5 }, { at: 2, volume: 0.2, 'color.light': 1.5 }]);
  assert.deepEqual(run(project, { do: 'change', id: 'aa', animate: points }).tracks[0].clips[0].keys, clip.keys, 'what is read can be sent back');
  assert.doesNotThrow(() => validatedProject(project, assets));
  // A plain value replaces the keyframes of its own property only.
  project = run(project, { do: 'change', id: 'aa', transform: { x: 0.1 }, volume: 0.5 });
  assert.deepEqual([Object.keys(project.tracks[0].clips[0].keys), project.tracks[0].clips[0].transform.x, project.tracks[0].clips[0].volume], [['color.light'], 0.1, 0.5]);
  assert.equal(run(project, { do: 'change', id: 'aa', animate: null }).tracks[0].clips[0].keys, undefined);
  project = run(start, { do: 'add_text', text: 'Hi', start: 1, end: 3, animate: [{ at: 1, y: 80, size: 50, ease: 'slowEnd' }, { at: 2, y: 20, size: 100 }] }, { do: 'add_effect', preset: 'blur', start: 0, end: 2, animate: [{ at: 0, intensity: 0 }, { at: 1, intensity: 1 }] },
    { do: 'add_effect', preset: 'zoom', start: 3, end: 5, animate: [{ at: 3, 'zoom.x': 0 }, { at: 5, 'zoom.x': 1 }] });
  const text = project.tracks.find(({ kind }) => kind === 'title').clips[0];
  assert.deepEqual(text.keys, { y: [{ time: 0, value: 80, ease: 'slowEnd' }, { time: 1, value: 20 }], scale: [{ time: 0, value: 50, ease: 'slowEnd' }, { time: 1, value: 100 }] });
  assert.deepEqual(one(project, text.id).animate[1], { at: 2, y: 20, size: 100 });
  assert.deepEqual(run(project, { do: 'change', id: text.id, start: 4 }).tracks.find(({ kind }) => kind === 'title').clips[0].keys, text.keys);
  for (const [animate, why] of [[[{ at: 1, spin: 3 }], /no field "spin"/], [[{ at: 9, x: 0 }], /outside/], [[{ at: 1 }], /needs a value/], [[{ at: 1, x: 9 }], /from -2 to 2/], [[{ at: 1, x: 0, ease: 'bounce' }], /ease must be/]])
    assert.throws(() => run(start, { do: 'change', id: 'aa', animate }), why);
});

test('animated pictures and texts are exported as the preview shows them', async (t) => {
  const media = await fixtures(t);
  await media.create('white', 'png', ['-f', 'lavfi', '-i', 'color=white:s=32x32', '-frames:v', '1']);
  const linear = (name, from, to, ease) => ({ [name]: [{ time: 0, value: from, ...(ease && { ease }) }, { time: 2, value: to }] });
  const clip = (keys, more = {}) => ({ id: 'c', assetId: 'white', start: 0, in: 0, out: 2, volume: 1, transform: { ...defaultTransform, scale: 0.3 }, ...more, keys });
  const track = (item, kind = 'video') => ({ canvas: { mode: 'custom', width: 160, height: 96, background: '#000000' }, tracks: [{ id: 'main', kind: 'video', clips: [] }, { id: 'v', kind, clips: [item] }] });
  const items = [clip({ ...linear('x', -0.3, 0.3, 'smooth'), ...linear('y', -0.2, 0.2, 'hold') }), clip(linear('opacity', 0, 1)), clip(linear('mask.x', -0.25, 0.25), { mask: { shape: 'rectangle', x: 0, y: 0, width: 0.5, height: 1, angle: 0, feather: 0, round: 0 } }), clip(linear('color.brightness', 1, 0.5)), clip(linear('tall', 1, 3))];
  const word = { id: 't', start: 0, in: 0, out: 2, text: 'I', appearance: normalizeCaptionAppearance({ style: 'classic', animation: 'none', layout: { x: 50, y: 50, scale: 200, alignment: 5 } }), keys: { ...linear('x', 25, 75), ...linear('opacity', 1, 0.4) } };
  const files = await media.exports([...items.map((item) => track(item)), track(word, 'title')]);
  // The middle of the light part of a frame, and how light it is there.
  const measure = async (file, at) => {
    const data = await encode(['-ss', String(at), '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1']);
    let [sum, across, down, top] = [0, 0, 0, 0];
    const lit = [];
    for (let index = 0; index < data.length; index++) { const value = Math.max(0, data[index] - 24); sum += value; across += value * (index % 160 + 0.5); down += value * (Math.floor(index / 160) + 0.5); top = Math.max(top, data[index]); if (data[index] > 128) lit.push([index % 160, Math.floor(index / 160)]); }
    const [wide, high] = [0, 1].map((part) => { const all = lit.map((spot) => spot[part]); return Math.max(...all) - Math.min(...all) + 1; });
    return { x: across / sum / 160 - 0.5, y: down / sum / 96 - 0.5, top, wide, high };
  };
  for (const at of [0.25, 0.75, 1.5]) {
    // The middle of a frame of 1/24 second.
    const frame = Math.round(at * 24) / 24;
    const [move, fade, mask, dim, tall, words] = await Promise.all(files.map((file) => measure(file, frame)));
    near(tall.wide, 29, 2);
    near(tall.high, 29 * (1 + frame), 3);
    const now = transformAt(items[0], frame);
    near(move.x, now.x, 0.012);
    near(move.y, now.y, 0.015);
    near(fade.top / 255, frame / 2, 0.05);
    near(mask.x, maskAt(items[2], frame).x * 0.3 * 96 / 160, 0.012);
    near(dim.top / 255, clipAt(items[3], frame).color.brightness, 0.06);
    near(words.x, 0.25 * frame - 0.25, 0.015);
  }
});

test('the height of a picture can differ from its width, and stays that way in a saved project', () => {
  const { pictureGeometry } = require('../src/renderer/project-model.js');
  const size = (transform) => { const { w, h } = pictureGeometry(transform, 1920, 1080, 1920, 1080); return [w, h]; };
  assert.deepEqual([size({}), size({ scale: 0.5, tall: 1.5 })], [[1920, 1080], [960, 810]]);
  const project = (transform) => ({ name: 'p', items: [file], captions: [], transitions: [], canvas: { mode: 'landscape', background: '#000000' }, tracks: [{ id: 'main', kind: 'video', name: 'Main', clips: [{ id: 'c'.repeat(32), assetId: file, in: 0, out: 1, volume: 1, muted: false, transform }] }] });
  const saved = (transform) => validatedProject(project(transform), new Map([[file, { kind: 'video', duration: 5, hasAudio: false }]]));
  assert.equal(saved({ scale: 0.5, tall: 1.5 }).tracks.flatMap(({ clips }) => clips)[0].transform.tall, 1.5);
});
