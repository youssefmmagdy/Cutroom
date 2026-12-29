const assert = require('node:assert/strict');
const { moreBubbles } = require('../src/renderer/text-bubbles.js');
const { test } = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { canvas, encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { isSoundVariant, soundVariant } = require('../src/renderer/voice-effects.js');
const { captionStyles, normalizeCaptionAppearance, textBubbles } = require('../src/renderer/caption-styles.js');
const { layerLook } = require('../src/renderer/project-model.js');

const { width, height } = canvas;
const clip = (id, inPoint, out) => ({ id, assetId: id, in: inPoint, out, volume: 1 });
const main = (clips) => ({ id: 'main', kind: 'video', clips });
const layer = (changes) => ({ id: 'fx1', start: 0, in: 0, out: 1, intensity: 1, ...changes });
const mask = { shape: 'box', x: -0.25, y: 0, width: 0.5, height: 1, angle: 0, feather: 0, round: 0, invert: false };
const still = (file) => encode(['-ss', '0.5', '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
const pixel = (data, x, y) => [...data.subarray((y * width + x) * 3, (y * width + x) * 3 + 3)];
const strayed = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);

test('a filter works only inside its mask, and only as much as its opacity', async (t) => {
  const media = await fixtures(t);
  await media.create('a', 'mp4', ['-f', 'lavfi', '-i', `color=c=red:s=${width}x${height}:r=24:d=1`, '-c:v', 'libx264']);
  const job = (changes) => ({ tracks: [{ id: 'f', kind: 'filter', clips: [layer({ preset: 'mono', ...changes })] }, main([clip('a', 0, 1)])], transitions: [] });
  const files = await media.exports([job({}), job({ mask }), job({ mask: { ...mask, invert: true } }), job({ opacity: 0.5 }), job({ opacity: 0 })]);
  const [whole, left, right, half, none] = (await Promise.all(files.map(still))).map((data) =>
    [Math.round(width / 4), Math.round(width * 3 / 4)].map((x) => strayed(pixel(data, x, Math.round(height / 2)))));
  for (const value of [...whole, left[0], right[1]]) assert.ok(value < 25, `grey: ${value}`);
  for (const value of [...none, left[1], right[0]]) assert.ok(value > 190, `red: ${value}`);
  for (const value of half) assert.ok(value > 80 && value < 170, `half: ${value}`);
});

test('the speed of an effect moves its clock, and a layer without a mask looks as before', () => {
  const look = (changes, time) => layerLook({ track: { kind: 'effect' }, clip: layer({ preset: 'glitch', out: 4, ...changes }), start: 0, end: 4 }, time);
  assert.deepEqual(look({ pace: 2 }, 0.4), look({}, 0.8));
  assert.notDeepEqual(look({ pace: 2 }, 0.4), look({}, 0.4));
  assert.equal(look({}, 0.4).within, undefined);
  assert.equal(look({ opacity: 0.3 }, 0.4).within.opacity, 0.3);
});

test('the new settings are saved, and broken ones are not', () => {
  const file = 'a'.repeat(32);
  const assets = new Map([[file, { kind: 'video', duration: 20, hasAudio: true }]]);
  const save = (fx, text, video) => validatedProject({ name: 'P', items: [file], captions: [], tracks: [
    { id: 'a1', kind: 'title', name: 'Text', clips: [{ id: 'a2', start: 0, in: 0, out: 2, text: 'Hello', appearance: text }] },
    { id: 'b1', kind: 'effect', name: 'Effects', clips: [layer({ id: 'b2', preset: 'glitch', ...fx })] },
    { id: 'main', kind: 'video', name: 'Main video', clips: [{ id: 'c2', assetId: file, in: 0, out: 5, volume: 1, ...video }] }] }, assets).tracks.map(({ clips }) => clips[0]);
  const [title, effect, video] = save({ opacity: 0.4, pace: 2, mask }, { style: 'classic', underline: true, letters: 'upper', bubble: { shape: 'thought', color: '#ff0000' } }, { level: true });
  assert.deepEqual([effect.opacity, effect.pace, effect.mask.shape], [0.4, 2, 'box']);
  assert.deepEqual([title.appearance.underline, title.appearance.letters, title.appearance.bubble], [true, 'upper', { shape: 'thought', color: '#ff0000' }]);
  assert.equal(video.level, true);
  const plain = normalizeCaptionAppearance({ style: Object.keys(captionStyles)[0], letters: 'constructor', bubble: { shape: 'constructor' } });
  assert.deepEqual([plain.letters, plain.bubble], [undefined, undefined]);
});

test('an even loudness is the last part of the name of a sound', () => {
  assert.equal(soundVariant({ level: true }), 'level');
  assert.equal(soundVariant({ voice: true, voiceEffect: 'deep', level: true }), 'clean-deep-level');
  assert.ok(isSoundVariant('clean-deep-level'));
  assert.ok(!isSoundVariant('level-deep'));
});

test('a bubble is drawn behind the text in the exported video', async (t) => {
  const media = await fixtures(t);
  await media.create('a', 'mp4', ['-f', 'lavfi', '-i', `color=c=black:s=${width}x${height}:r=24:d=1`, '-c:v', 'libx264']);
  const job = (bubble) => ({ tracks: [{ id: 't', kind: 'title', clips: [{ id: 't1', start: 0, in: 0, out: 1, text: 'Hello',
    appearance: normalizeCaptionAppearance({ style: 'classic', color: '#ffffff', stroke: 0, ...(bubble && { bubble }), layout: { scale: 300, alignment: 5, x: 50, y: 50 } }) }] }, main([clip('a', 0, 1)])], transitions: [] });
  // The ones of one solid color. The others can be seen through or have colors of their own: text-library.test.cjs looks at all.
  const shapes = Object.keys(textBubbles).filter((shape) => !textBubbles[shape].line && !moreBubbles[shape]);
  const files = await media.exports([job(), ...shapes.map((shape) => job({ shape, color: '#00a040' }))]);
  const [without, ...drawn] = (await Promise.all(files.map(still))).map((data) => {
    let green = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const [r, g, b] = pixel(data, x, y); if (g > 90 && r < 70 && b < 110) green++; }
    return green;
  });
  assert.ok(without < 5, `${without}`);
  drawn.forEach((green, index) => assert.ok(green > 150, `${shapes[index]}: ${green}`));
});
