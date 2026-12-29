const assert = require('node:assert/strict');
const { test } = require('node:test');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { cleanShape, drawnPart, shapeKinds, shapeParts, titleName, wayOf, wholeShape } = require('../src/renderer/shape-items.js');
const { readyShapes } = require('../src/renderer/shape-ready.js');

const id = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const points = (d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
const lengthOf = (list) => list.reduce((sum, [x, y], index) => index ? sum + Math.hypot(x - list[index - 1][0], y - list[index - 1][1]) : 0, 0);
const project = (clips) => validatedProject({ name: 'P', canvas: { mode: 'source' }, items: [], transitions: [], captions: [],
  tracks: [{ id: id(2), kind: 'title', name: 'Text', clips, locked: false, hidden: false, muted: false }, { id: 'main', kind: 'video', name: 'Main video', clips: [], locked: false, hidden: false, muted: false }] }, new Map());

test('a project keeps shapes, without anything unknown and without what is usual', () => {
  assert.equal(cleanShape({ kind: 'constructor' }), undefined);
  assert.deepEqual(cleanShape({ kind: 'arrow', width: 2.4, bend: 999, bad: 1, line: 'red', heads: 'toString', from: { x: 'a', y: 5 } }), { kind: 'arrow', from: { x: -18, y: 5 }, bend: 100 });
  // Something always stays to be seen.
  const empty = cleanShape({ kind: 'ellipse', fill: null, line: null });
  assert.ok(wholeShape(empty).line);
  const clip = { id: id(3), start: 0, in: 0, out: 3, text: '', shape: { kind: 'step', number: 4 }, appearance: { style: 'plain' } };
  assert.deepEqual(project([clip]).tracks[0].clips[0].shape, { kind: 'step', number: 4 });
  assert.equal(titleName(clip), 'Numbered step');
  assert.throws(() => project([{ ...clip, shape: undefined }]), /invalid title/);
  assert.throws(() => project([{ ...clip, shape: { kind: 'none' } }]), /invalid title/);
  for (const { figure, name } of readyShapes) {
    const once = cleanShape(figure);
    assert.deepEqual(cleanShape(once), once, name);
    assert.ok(Object.keys(figure).every((key) => key === 'kind' || key in shapeKinds[figure.kind].usual), name);
  }
});

test('an arrow that draws itself is half as long after half of its time', () => {
  for (const bend of [0, 40, -90]) for (const heads of ['one', 'both']) {
    const shape = wholeShape({ kind: 'arrow', bend, heads, from: { x: -30, y: 10 }, to: { x: 30, y: -5 }, draw: { in: 2, out: 1 } });
    const whole = lengthOf(wayOf(shape));
    // From the start to the tip of the head, along the way of the arrow.
    const drawnTo = (elapsed) => {
      const part = drawnPart(shape, elapsed, 6);
      const { parts } = shapeParts(shape, part);
      if (!parts.length) return 0;
      const tip = points(parts.at(heads === 'both' ? -2 : -1).d)[0];
      let [best, at, found] = [Infinity, 0, 0];
      const way = wayOf(shape);
      for (let index = 1; index < way.length; index++) {
        const [a, b] = [way[index - 1], way[index]];
        const step = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let on = 0; on <= 1; on += 0.02) { const off = Math.hypot(a[0] + (b[0] - a[0]) * on - tip[0], a[1] + (b[1] - a[1]) * on - tip[1]); if (off < best) [best, found] = [off, at + step * on]; }
        at += step;
      }
      return found / whole;
    };
    // The soft edge around the head reaches the last bit, so its corner stands a little before the end.
    for (const [elapsed, wanted] of [[0, 0], [0.5, 0.25], [1, 0.5], [2, 1], [4, 1]]) assert.ok(Math.abs(drawnTo(elapsed) - wanted) < 0.03, `${bend} ${heads} at ${elapsed}: ${drawnTo(elapsed)}`);
    assert.equal(drawnPart(shape, 5.5, 6).from, 0.5, 'and at the end it goes the same way');
  }
  const frame = { kind: 'frame', draw: { in: 1, out: 0 } };
  const [half, all] = [0.5, 1].map((to) => { const list = points(shapeParts(frame, { from: 0, to }).parts[0].d); return lengthOf(to === 1 ? [...list, list[0]] : list); });
  assert.ok(Math.abs(half / all - 0.5) < 0.01);
});

const width = 1080;
const scene = (items, size, more = {}) => ({ canvas: { mode: 'custom', width: size[0], height: size[1], background: '#3c78a0' }, time: 1, ...more,
  tracks: [...items.map(({ x = 50, y = 50, scale = 100, angle, text = '', shape, look }, index) => ({ id: `t${index}`, kind: 'title', clips: [{ id: `c${index}`, start: 0, in: 0, out: 3, text, shape, appearance: { style: 'plain', color: '#17131f', ...look, layout: { x, y, scale, alignment: 5, ...(angle && { angle }) } } }] })),
    { id: 'main', kind: 'video', clips: [{ id: 'b', assetId: more.back ?? 'back', in: 0, out: 3, volume: 1 }] }] });
const pixels = (file, filter) => encode(['-i', file, ...(filter ? ['-vf', filter] : []), '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
function difference(a, b) {
  let [off, ink] = [0, 0];
  for (let at = 0; at < a.length; at += 3) {
    if (Math.max(Math.abs(a[at] - b[at]), Math.abs(a[at + 1] - b[at + 1]), Math.abs(a[at + 2] - b[at + 2])) > 60) off++;
    if (Math.abs(a[at] - 60) + Math.abs(a[at + 1] - 120) + Math.abs(a[at + 2] - 160) > 30) ink++;
  }
  assert.ok(ink > 500);
  return off / ink;
}
const shadow = { color: '#000000', distance: 0.2, angle: 45, softness: 0.3, strength: 0.8 };
const pages = [
  [{ y: 8, x: 25, shape: { kind: 'arrow', bend: 40 }, look: { shadow } }, { y: 8, x: 75, shape: { kind: 'arrow', heads: 'both', draw: { in: 2, out: 0 } } },
    { y: 22, x: 25, shape: { kind: 'line', dash: 2 }, look: { gradient: { colors: ['#ff3d81', '#ffd83d'], angle: 90 } } }, { y: 22, x: 75, shape: { kind: 'marker' }, look: { opacity: 0.5 } },
    { y: 38, x: 27, angle: 20, shape: { kind: 'box', line: '#ffffff' }, look: { shadow } }, { y: 38, x: 75, scale: 70, shape: { kind: 'ellipse', dash: 1, fill: '#ff3d81' }, look: { opacity: 0.6 } },
    { y: 55, text: 'Open the menu', shape: { kind: 'step', number: 3 } }, { y: 65, text: 'افتح القائمة', shape: { kind: 'step', number: 12 }, look: { shadow } },
    { y: 79, text: 'اضغط هنا للحفظ', shape: { kind: 'callout', to: { x: -30, y: 14 } }, angle: -8, look: { glow: { size: 0.4 } } }, { y: 93, x: 75, scale: 60, shape: { kind: 'frame' } }],
  [{ y: 40, scale: 120, shape: { kind: 'spotlight', form: 'box', wide: 60, high: 30 }, angle: 12 }]];

test('shapes are the same in the preview and in the export, small and large', async (t) => {
  const { create, exports } = await fixtures(t);
  await create('back', 'png', ['-f', 'lavfi', '-i', 'color=0x3c78a0:s=108x192:d=1', '-frames:v', '1']);
  const sizes = [[1080, 1920], [2160, 3840]];
  const files = await exports(sizes.flatMap((size) => pages.flatMap((page) => [{ preview: true, ...scene(page, size) }, { still: true, ...scene(page, size) }])));
  const data = await Promise.all(files.map((file) => pixels(file)));
  for (let index = 0; index < data.length; index += 2) assert.ok(difference(data[index], data[index + 1]) < 0.01, `${index}: ${difference(data[index], data[index + 1])}`);
  // The large picture shows the same as the small one, twice as large.
  const large = await pixels(files[5], 'scale=1080:1920:flags=area');
  assert.ok(difference(data[1], large) < 0.02, `sizes: ${difference(data[1], large)}`);
});

test('a magnifier enlarges the picture under it, and only there', async (t) => {
  const { create, exports } = await fixtures(t);
  const size = [1080, 720];
  await create('back', 'png', ['-f', 'lavfi', '-i', 'testsrc2=s=1080x720:d=1', '-frames:v', '1']);
  const lens = { x: 40, y: 45, shape: { kind: 'magnifier', wide: 40, high: 40, zoom: 2, draw: { in: 0, out: 0 } } };
  const under = { x: 40, y: 45, text: 'Not enlarged', look: { color: '#ffffff' } };
  const files = await exports([scene([], size), scene([lens], size), scene([lens, under], size)].map((job) => ({ still: true, ...job })));
  const [plain, enlarged, words] = await Promise.all(files.map((file) => pixels(file)));
  const middle = [0.4 * size[0], 0.45 * size[1]];
  const at = (data, x, y) => { const place = (Math.round(y) * size[0] + Math.round(x)) * 3; return [data[place], data[place + 1], data[place + 2]]; };
  const apart = (a, b) => Math.max(...a.map((value, index) => Math.abs(value - b[index])));
  let [inside, wrong, outside, changed] = [0, 0, 0, 0];
  for (let y = 4; y < size[1] - 4; y += 5) for (let x = 4; x < size[0] - 4; x += 5) {
    const far = Math.hypot(x - middle[0], y - middle[1]);
    if (far < 132) { inside++; if (apart(at(enlarged, x, y), at(plain, middle[0] + (x - middle[0]) / 2, middle[1] + (y - middle[1]) / 2)) > 60) wrong++; }
    if (far > 160) { outside++; if (apart(at(enlarged, x, y), at(plain, x, y)) > 8) changed++; }
  }
  assert.ok(inside > 1500 && wrong / inside < 0.06, `${wrong} of ${inside}`);
  assert.equal(changed, 0, `${changed} of ${outside}`);
  // A text in a row below the lens lies under it and is not enlarged.
  assert.deepEqual(at(words, ...middle), at(enlarged, ...middle));
  assert.ok(words.equals(enlarged) || difference(words, enlarged) < 0.01);
});
