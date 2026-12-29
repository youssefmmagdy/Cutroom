const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { normalizeCaptionAppearance } = require('../src/renderer/caption-styles.js');
const { partTiming, pieceStates, ranksOf, unitsOf } = require('../src/renderer/text-parts.js');
const { validatedProject } = require('../src/main/project-check.cjs');

const id = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const back = [0x3c, 0x78, 0xa0];
const greeting = 'السلام عليكم';

// One picture of titles, drawn by the preview and by the export. Each title is { text, y, look }.
const scene = (titles, width, height, more) => ({ canvas: { mode: 'custom', width, height, background: '#3c78a0' }, time: 1, ...more,
  tracks: [...titles.map(({ text, x = 50, y = 50, scale = 100, look }, index) => ({ id: `t${index}`, kind: 'title', clips: [{ id: `c${index}`, start: 0, in: 0, out: 3, text, appearance: { style: 'reel', ...look, layout: { scale, x, y, alignment: 5, ...look?.layout } } }] })),
    { id: 'main', kind: 'video', clips: [{ id: 'b', assetId: 'back', in: 0, out: 3, volume: 1 }] }] });
const background = (create) => create('back', 'png', ['-f', 'lavfi', '-i', 'color=0x3c78a0:s=108x192:d=1', '-frames:v', '1']);
const pixels = (file, size) => encode(['-i', file, ...(size ? ['-vf', `scale=${size}:flags=area`] : []), '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
const apart = (a, b, at) => Math.max(Math.abs(a[at] - b[at]), Math.abs(a[at + 1] - b[at + 1]), Math.abs(a[at + 2] - b[at + 2]));

// How many pixels are clearly different, as a share of those that hold text.
function difference(a, b) {
  let [off, ink] = [0, 0];
  for (let at = 0; at < a.length; at += 3) {
    if (apart(a, b, at) > 40) off++;
    if (Math.abs(a[at] - back[0]) + Math.abs(a[at + 1] - back[1]) + Math.abs(a[at + 2] - back[2]) > 30) ink++;
  }
  assert.ok(ink > 500, 'the picture holds text');
  return off / ink;
}
// How much of the picture is not background, and its outer edges.
function inkOf(data, width) {
  let ink = 0;
  const edges = [Infinity, Infinity, 0, 0];
  for (let at = 0; at < data.length; at += 3) {
    if (Math.abs(data[at] - back[0]) + Math.abs(data[at + 1] - back[1]) + Math.abs(data[at + 2] - back[2]) < 90) continue;
    const [x, y] = [at / 3 % width, Math.floor(at / 3 / width)];
    ink++;
    edges[0] = Math.min(edges[0], x); edges[1] = Math.min(edges[1], y); edges[2] = Math.max(edges[2], x + 1); edges[3] = Math.max(edges[3], y + 1);
  }
  return { ink, edges };
}
// The separate islands of bright ink, from left to right: { size, x, y }.
function islands(data, width, few = 6) {
  const bright = Uint8Array.from({ length: data.length / 3 }, (_, at) => data[at * 3] > 215 ? 1 : 0);
  const found = [];
  for (let start = 0; start < bright.length; start++) {
    if (!bright[start]) continue;
    const stack = [start];
    bright[start] = 0;
    let [size, x, y] = [0, 0, 0];
    while (stack.length) {
      const at = stack.pop();
      const column = at % width;
      size++; x += column; y += (at - column) / width;
      for (const next of [at - width - 1, at - width, at - width + 1, at - 1, at + 1, at + width - 1, at + width, at + width + 1]) {
        if (bright[next] && Math.abs(next % width - column) < 2) { bright[next] = 0; stack.push(next); }
      }
    }
    if (size >= few) found.push({ size, x: x / size, y: y / size });
  }
  return found.sort((a, b) => a.x - b.x);
}

test('only known values stay in the look of a text, and usual ones are left out', () => {
  const plain = normalizeCaptionAppearance({});
  assert.deepEqual(['shadow', 'glow', 'gradient', 'align', 'line', 'curve', 'inParts', 'outParts', 'loopParts'].filter((field) => plain[field] !== undefined), []);
  const look = normalizeCaptionAppearance({ shadow: { color: '#FF0000', distance: 9, angle: 400, bad: 1 }, glow: { size: 'x' }, gradient: { colors: ['#ff0000', 'red', '#00ff00', '#0000ff', '#ffffff'] },
    align: 'constructor', line: 99, curve: 250, animation: 'pop', inParts: { by: 'letter', order: 'bad', time: 99 }, layout: { width: 300 } });
  assert.equal(look.shadow.color, '#ff0000');
  assert.ok(look.shadow.distance <= 1 && look.shadow.angle < 360 && look.shadow.bad === undefined);
  assert.ok(Number.isFinite(look.glow.size));
  assert.equal(look.gradient.colors.length, 3);
  assert.deepEqual([look.align, look.line, look.curve, look.inParts.by, look.inParts.time], [undefined, 3, 100, 'letter', 10]);
  assert.ok((look.layout.width ?? 100) <= 100);
  // A project keeps them when it is saved and opened, for captions and titles.
  const title = { id: id(3), start: 0, in: 0, out: 3, text: 'a', appearance: look };
  const project = validatedProject({ name: 'P', canvas: { mode: 'source' }, items: [], transitions: [], captions: [{ id: id(1), start: 0, end: 1, text: 'a' }], captionAppearance: look,
    tracks: [{ id: id(2), kind: 'title', name: 'Text', clips: [title], locked: false, hidden: false, muted: false }, { id: 'main', kind: 'video', name: 'Main video', clips: [], locked: false, hidden: false, muted: false }] }, new Map());
  assert.deepEqual(project.tracks[0].clips[0].appearance, look);
  assert.deepEqual(project.captionAppearance, look);
});

test('letters, words and lines come one after another in the chosen order', () => {
  assert.deepEqual(ranksOf(5, 'start'), [0, 1, 2, 3, 4]);
  assert.deepEqual(ranksOf(5, 'end'), [4, 3, 2, 1, 0]);
  assert.deepEqual(ranksOf(5, 'middle'), [2, 1, 0, 1, 2]);
  assert.deepEqual([...ranksOf(9, 'mixed')].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.notDeepEqual(ranksOf(9, 'mixed'), ranksOf(9, 'start'));
  for (const overlap of [0, 0.5, 0.9]) {
    const { last, each, step } = partTiming(8, { order: 'start', overlap }, 2);
    assert.ok(Math.abs(last * step + each - 2) < 1e-9, 'the whole text is there after its length');
  }
  // An Arabic word is one thing, a Latin word is made of letters, and a letter keeps its marks.
  assert.deepEqual(unitsOf('ab مرحبا é').map(({ letters, joined }) => [letters.length, joined]), [[2, false], [5, true], [1, false]]);
  const look = { animation: 'fade', inParts: { by: 'word', overlap: 0, order: 'start' } };
  const pieces = [0, 1].map((index) => ({ levels: { word: { index, x: index, y: 0 } } }));
  assert.deepEqual([0.5, 1.5, 2].map((elapsed) => pieceStates(pieces, { word: 2 }, look, { elapsed, length: 9, in: 2 }).map(({ opacity }) => opacity > 0.99 ? 1 : opacity > 0 ? 0.5 : 0)), [[0.5, 0], [1, 0.5], [1, 1]]);
});

const looks = [
  { text: greeting, y: 9, look: { shadow: { color: '#ff0040', distance: 0.2, angle: 45, softness: 0.05, strength: 1 } } },
  { text: 'Glow 2025', y: 22, look: { stroke: 0, glow: { color: '#ffd83d', size: 0.6 } } },
  { text: `${greeting} Sale`, y: 35, look: { gradient: { colors: ['#ff3d81', '#ffd83d', '#19c3ff'], angle: 90 } } },
  { text: 'One two three four five', y: 52, look: { align: 'left', line: 1.6, layout: { width: 40 } } },
  { text: 'صباح الخير يا أصدقاء', y: 74, look: { curve: 55, shadow: {}, gradient: { colors: ['#ffffff', '#ffd83d'] } } },
  { text: 'Down we go', y: 92, look: { curve: -40, glow: { size: 0.3 } } }];

test('every look is the same in the preview and in the export, small and large', async (t) => {
  const { create, exports } = await fixtures(t);
  await background(create);
  const files = await exports([[1080, 1920], [2160, 3840]].flatMap(([width, height]) => [{ preview: true, ...scene(looks, width, height) }, { still: true, ...scene(looks, width, height) }]));
  const [small, smallExport, large, largeExport] = await Promise.all([...files.map((file) => pixels(file))]);
  assert.ok(difference(small, smallExport) < 0.002, `1080 x 1920: ${difference(small, smallExport)}`);
  assert.ok(difference(large, largeExport) < 0.002, `2160 x 3840: ${difference(large, largeExport)}`);
  // Twice the picture is twice the text: made smaller again, both sizes show the same.
  const [a, b] = [inkOf(smallExport, 1080), inkOf(largeExport, 2160)];
  a.edges.forEach((edge, index) => assert.ok(Math.abs(edge - b.edges[index] / 2) <= 1.5, `${a.edges} / ${b.edges}`));
  assert.ok(Math.abs(b.ink / a.ink / 4 - 1) < 0.01, `${a.ink} / ${b.ink}`);
});

test('Arabic stays joined, straight, bent, with an outline and after every movement', async (t) => {
  const { create, exports } = await fixtures(t);
  await background(create);
  // Large, because the two dots of one letter nearly touch.
  const [width, height] = [1800, 800];
  const line = (look, more) => scene([{ text: greeting, scale: 240, look: { style: 'plain', stroke: 0, color: '#ffffff', ...look } }], width, height, more);
  const same = { gradient: { colors: ['#ffffff', '#ffffff'] } };
  const parts = ['pop', 'rise', 'spin'].map((animation, index) => line({ animation, inParts: { by: ['letter', 'word', 'line'][index], time: 0.8 } }, { time: 0.9 }));
  const plain = [line({}), line(same), line({ curve: 20 }), line({ curve: 60 }), line({ curve: -80 }), ...parts];
  const outlined = [{}, { curve: 50 }, { curve: -100 }].map((look) => line({ stroke: 0.12, strokeColor: '#ffffff', ...look }));
  const jobs = [...plain, ...outlined, line({ curve: 100 })];
  const files = await exports(jobs.map((job) => ({ still: true, ...job })));
  const counts = (await Promise.all(files.map((file) => pixels(file)))).map((data) => islands(data, width).length);
  assert.ok(counts[0] > 5, `${counts}`);
  assert.deepEqual(counts.slice(0, plain.length), plain.map(() => counts[0]));
  assert.deepEqual(counts.slice(plain.length, -1), outlined.map(() => counts[plain.length]));
  // On the inside of a nearly full circle there is little room: the two dots of one letter touch there. No letter comes apart.
  assert.ok([counts[0], counts[0] - 1].includes(counts.at(-1)), `${counts}`);
});

test('a line of Arabic, English and numbers keeps its order when it bends or moves in parts', async (t) => {
  const { create, exports } = await fixtures(t);
  await background(create);
  const [width, height] = [1080, 400];
  const line = (look, more) => ({ still: true, ...scene([{ text: 'عرض Sale 50 اليوم', scale: 130, look: { style: 'plain', stroke: 0, color: '#ffffff', ...look } }], width, height, more) });
  const slow = { animation: 'fade', inParts: { by: 'word', overlap: 0, time: 2.8 } };
  const files = await exports([line({}), line({ gradient: { colors: ['#ffffff', '#ffffff'] } }), line({ curve: 25 }), line({ ...slow, exit: 'none' }, { time: 1.4 })]);
  const [plain, layered, bent, half] = await Promise.all(files.map((file) => pixels(file)));
  const [before, copied, after] = [plain, layered, bent].map((data) => islands(data, width));
  assert.equal(before.length, copied.length);
  before.forEach(({ x, y }, index) => assert.ok(Math.hypot(x - copied[index].x, y - copied[index].y) < 1, 'drawn in layers, every letter stays in its place'));
  assert.equal(before.length, after.length);
  // The same pieces of ink follow each other from left to right.
  const large = (list) => list.filter(({ size }) => size > 200).map(({ size }) => size);
  large(before).forEach((size, index) => assert.ok(Math.abs(size - large(after)[index]) < size * 0.12, `${large(before)} / ${large(after)}`));
  // After half of the time the first two of four words are there: the Arabic one at the right, and Sale. The number between
  // them, the third word, has its room but is not there yet.
  const seen = islands(half, width);
  const near = ({ x, y }) => seen.some((other) => Math.hypot(x - other.x, y - other.y) < 1.5);
  const waiting = before.filter((island) => !near(island) && island.x > seen[0].x);
  assert.equal(waiting.length, 2, 'the two digits');
  assert.equal(before.filter(near).length, seen.length);
  assert.ok(seen[0].x > width * 0.4 && waiting.every(({ x }) => x < seen.at(-1).x));
});

test('bent text stays in its box and in the picture, and the mouse finds it where it is seen', async (t) => {
  const { create, exports } = await fixtures(t);
  await background(create);
  const [width, height, step] = [540, 960, 6];
  const at = (curve, y) => ({ text: 'Big summer sale مرحبا بكم', y, scale: 110, look: { color: '#ffffff', stroke: 0, style: 'plain', curve } });
  const scenes = [[at(100, 6), at(-100, 94)], [at(60, 2), at(-60, 98)], [at(15, 3), at(-15, 97)], [{ ...at(80, 40), x: 4 }, { ...at(-90, 70), x: 97 }]];
  const files = await exports(scenes.map((titles) => ({ preview: true, hits: step, ...scene(titles, width, height) })));
  for (const [index, file] of files.entries()) {
    const { boxes, found } = JSON.parse(fs.readFileSync(`${file}.json`, 'utf8'));
    const data = await pixels(file);
    let ink = 0;
    for (const [left, top, right, bottom] of boxes) assert.ok(left > -1 && top > -1 && right < width + 1 && bottom < height + 1, `inside the picture: ${index} ${[left, top, right, bottom]}`);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 3] < 150) continue;
      const block = boxes.findIndex(([left, top, right, bottom]) => x >= left - 1 && x <= right + 1 && y >= top - 1 && y <= bottom + 1);
      assert.notEqual(block, -1, `ink at ${x}, ${y} is outside of every box`);
      if (x % step || y % step) continue;
      ink++;
      assert.notEqual(found[y / step][x / step], -1, `the mouse misses the ink at ${x}, ${y}`);
    }
    assert.ok(ink > 40);
  }
});
