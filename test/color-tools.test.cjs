const assert = require('node:assert/strict');
const { test } = require('node:test');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { cleanGrade } = require('../src/renderer/color-grade.js');
const { colorParts, gradeWorks, pickFrom, skinPick, whiteBalance } = require('../src/renderer/color-tools.js');
const { colorMatrix } = require('../src/renderer/project-model.js');

const [wide, high] = [256, 32];
// A picture of rows, each a function from 0 to 1 that gives a color from 0 to 255.
const rows = (list) => { const data = Buffer.alloc(wide * high * 3); for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) list[Math.floor(y * list.length / high)](x / (wide - 1)).forEach((value, channel) => { data[(y * wide + x) * 3 + channel] = Math.round(value); }); return data; };
const hsl = (turn, strong, light) => [0, 8, 4].map((offset) => { const place = (offset + turn * 12) % 12; return 255 * (light - strong * Math.min(light, 1 - light) * Math.max(-1, Math.min(place - 3, 9 - place, 1))); });
async function pictureOf(f, id, data) {
  const { writeFile } = require('node:fs/promises'); const os = require('node:os'); const path = require('node:path');
  const file = path.join(os.tmpdir(), `cutroom-test-${process.pid}-${id}.ppm`);
  await writeFile(file, Buffer.concat([Buffer.from(`P6\n${wide} ${high}\n255\n`), data]));
  await f.create(id, 'png', ['-i', file]);
  await require('node:fs/promises').rm(file);
}
const read = (file) => encode(['-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
const line = (data, row, count) => { const y = Math.floor((row + 0.5) * high / count); return Array.from({ length: wide }, (_, x) => [...data.subarray((y * wide + x) * 3, (y * wide + x) * 3 + 3)]); };
const farthest = (one, other) => Math.max(...one.map((value, channel) => Math.abs(value - other[channel])));
// The largest jump between neighbors.
const step = (points) => Math.max(...points.slice(1).map((point, index) => farthest(point, points[index])));
const pick = (at, change, more) => ({ at, reach: [12, 0.25, 0.4], soft: 0.4, hue: 0, saturation: 0, light: 0, warmth: 0, ...change, ...more });

test('the color tools keep what is valid and leave out what changes nothing', () => {
  assert.equal(cleanGrade({ byColor: { hue: [[0.2, 0.5], [0.6, 0.5]] }, vibrance: 0, picks: [] }), undefined);
  assert.equal(cleanGrade({ picks: [{ at: [1, 2] }, null], byColor: { nothing: [[0, 1]] }, vibrance: 'x' }), undefined);
  const grade = cleanGrade({ vibrance: 3, picks: Array(6).fill(pick([-10, 2, 0.5], { hue: 4 })), byColor: { hue: [[0.7, 0.2], [0.1, 0.5], ['a', 1]], tones: [[0, 0.5], [1, 0.9]] } });
  assert.deepEqual([grade.vibrance, grade.picks.length, grade.picks[0].at, grade.picks[0].hue], [1, 4, [350, 1, 0.5], 1]);
  assert.deepEqual(grade.byColor, { hue: [[0.1, 0.5], [0.7, 0.2]], tones: [[0, 0.5], [1, 0.9]] });
  assert.deepEqual(cleanGrade(grade), grade);
  // A color that was chosen and not changed is kept, and costs nothing.
  const idle = cleanGrade({ picks: [skinPick] });
  assert.ok(idle.picks[0].skin && !gradeWorks(idle) && gradeWorks(idle, 0));
  assert.deepEqual(pickFrom(Uint8Array.from([128, 128, 128, 255, 129, 128, 127, 255])).reach[0], 180);
});

test('a gray card with a color cast becomes neutral, or as neutral as two settings can make it', () => {
  for (const saturation of [1, 1.4, 0.7]) for (const color of [[0.55, 0.5, 0.45], [0.3, 0.32, 0.35], [0.7, 0.72, 0.7]]) {
    const { warmth, tint, left } = whiteBalance(color, saturation);
    const seen = colorMatrix({ saturation, warmth, tint }).map((row) => row.reduce((sum, value, channel) => sum + value * color[channel], 0));
    assert.ok(Math.abs((Math.max(...seen) - Math.min(...seen)) / Math.max(...seen) - left) < 0.001);
    if (Math.abs(warmth) < 1 && Math.abs(tint) < 1) assert.ok(left < 0.02, JSON.stringify({ saturation, color, left }));
  }
  // An orange lamp is out of reach. The answer still is the best one there is.
  const lamp = whiteBalance([0.8, 0.5, 0.2]);
  assert.ok(lamp.warmth === -1 && lamp.left > 0.02 && lamp.toward === 'orange');
  assert.deepEqual([whiteBalance([0.4, 0.4, 0.4]).warmth, whiteBalance([0.4, 0.4, 0.4]).tint].map(Math.abs), [0, 0]);
});

test('each color tool changes what it should, leaves the rest and makes no steps', async (t) => {
  const f = await fixtures(t);
  const [red, skin, darkSkin, sky] = [[200, 40, 36], [212, 164, 132], [106, 68, 50], [120, 160, 210]];
  const patches = [red, skin, darkSkin, sky, [140, 140, 140], [60, 160, 60], [250, 250, 250], [20, 20, 20]];
  await pictureOf(f, 'chart', rows([(x) => patches[Math.min(7, Math.floor(x * 8))], (x) => [x * 255, x * 255, x * 255], (x) => hsl(x * 0.999, 0.9, 0.5), (x) => hsl(0.02 + x * 0.12, 0.35 + 0.3 * x, 0.3 + 0.4 * x), (x) => hsl(1 + (x - 0.5) / 6, 0.7, 0.47)]));
  // What a click on the red patch chooses.
  const { at: reds, reach, soft } = pickFrom(Uint8Array.from([...red, 255]));
  assert.deepEqual([reach.map((value) => Number(value.toFixed(4))), soft], [[12, 0.25, 0.4], 0.4]);
  const grades = { none: undefined, idle: { picks: [pick(reds)] }, red: { picks: [pick(reds, { hue: 0.7 })] }, narrow: { picks: [pick(reds, { saturation: -0.6 }, { reach: [4, 1, 1], soft: 1 })] }, skin: { picks: [{ ...skinPick, light: 0.4, warmth: 0.5 }] },
    hue: { byColor: { hue: [[0.24, 0.5], [0.33, 0.8], [0.42, 0.5]] } }, strong: { byColor: { saturation: [[0.45, 0.5], [0.57, 0.8], [0.7, 0.5]] } }, bright: { byColor: { light: [[0.45, 0.5], [0.57, 0.8], [0.7, 0.5]] } }, tones: { byColor: { tones: [[0, 0], [0.5, 0.5], [1, 0.8]] } },
    vibrance: { vibrance: 1 }, pale: { vibrance: -1 }, all: { vibrance: 0.5, picks: [pick(reds, { hue: 0.2 })], byColor: { hue: [[0.5, 0.7]] }, curves: { all: [[0, 0], [0.5, 0.6], [1, 1]] } } };
  const names = Object.keys(grades);
  // One finished picture holds the chart once for each grade, one below the other.
  const [file] = await f.exports([{ still: true, time: 0.1, canvas: { mode: 'custom', width: wide, height: high * names.length }, tracks: names.map((name, index) => ({ id: index ? `r${index}` : 'main', kind: 'video',
    clips: [{ id: `c${index}`, assetId: 'chart', start: 0, in: 0, out: 1, volume: 1, transform: { x: 0, y: (index + 0.5) / names.length - 0.5, scale: 1, angle: 0, opacity: 1 }, ...(grades[name] && { grade: cleanGrade(grades[name]) }) }] })) }]);
  const data = await read(file);
  const seen = Object.fromEntries(names.map((name, index) => [name, [0, 1, 2, 3, 4].map((row) => line(data.subarray(index * high * wide * 3), row, 5))]));
  const patch = (name, index) => seen[name][0][index * 32 + 16];
  const parts = (color) => colorParts(color.map((value) => value / 255));
  const moved = (name, index) => farthest(patch(name, index), patch('none', index));

  t.diagnostic(JSON.stringify(Object.fromEntries(names.map((name) => [name, [0, 1, 2, 3, 4, 5, 6, 7].map((index) => moved(name, index))]))));
  assert.deepEqual(seen.idle, seen.none);
  // Red changes, the skin beside it does not.
  assert.ok(moved('red', 0) > 100 && [1, 2, 3, 4, 5, 6, 7].every((index) => moved('red', index) <= 1), JSON.stringify(seen.red[0]));
  assert.ok(moved('skin', 1) > 15 && moved('skin', 2) > 5 && [0, 3, 4, 5, 6, 7].every((index) => moved('skin', index) <= 1));
  assert.ok(moved('hue', 5) > 20 && [0, 1, 2, 3, 4, 6, 7].every((index) => moved('hue', index) <= 1));
  assert.ok(parts(patch('strong', 3))[1] > parts(sky)[1] * 1.3 && parts(patch('bright', 3))[2] > parts(sky)[2] + 0.08 && moved('strong', 1) <= 1);
  assert.ok(parts(patch('tones', 2))[1] < parts(darkSkin)[1] * 0.75 && parts(patch('tones', 1))[1] > parts(skin)[1]);
  // Weak colors gain the most, strong ones and skin hardly anything.
  const gain = (index) => parts(patch('vibrance', index))[1] / parts(patches[index])[1] - 1;
  assert.ok(gain(3) > 0.2 && Math.abs(gain(1)) < 0.12 && Math.abs(gain(0)) < 0.12 && gain(3) > 2 * gain(1), [0, 1, 2, 3, 5].map(gain).join());
  assert.ok(gain(1) >= 0 && gain(5) >= 0);
  for (const name of names) {
    // Gray stays gray. Only the tone curve moves the gray ramp.
    const off = Math.max(...seen[name][1].map((point) => Math.max(...point) - Math.min(...point)));
    assert.ok(off <= 1, `${name}: gray gets a color of ${off}`);
    if (name !== 'all') assert.ok(Math.max(...seen[name][1].map((point, x) => farthest(point, seen.none[1][x]))) <= 1, name);
  }
  // Ramps of color go on evenly. The first holds every hue in 256 points, so a red that turns green crosses its edge within three of them.
  // The last one shows the reds six times finer: a real step would stay as high there.
  const report = names.map((name) => [name, step(seen[name][2]), step(seen[name][3]), step(seen[name][4])]);
  t.diagnostic(JSON.stringify(report));
  for (const [name, hue, soft, fine] of report) assert.ok(hue <= 60 && soft <= 9 && fine <= 14, `${name} makes a step: ${hue}, ${soft}, ${fine}`);
});
