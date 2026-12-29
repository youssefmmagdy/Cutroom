const assert = require('node:assert/strict');
const { test } = require('node:test');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { captionStyles } = require('../src/renderer/caption-styles.js');

// Many texts on one picture, each in a cell of its own, so one run looks at all of them.
const [columns, wide, high, width] = [6, 320, 120, 1920];
const pages = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, page) => list.slice(page * size, (page + 1) * size));
function sheet(items, more = {}) {
  const height = Math.ceil(items.length / columns) * high;
  const canvas = { mode: 'custom', width, height, background: '#3c78a0' };
  return { canvas, time: 1, ...more, tracks: [...items.map(({ text, length = 3, look }, index) => ({ id: `t${index}`, kind: 'title', clips: [{ id: `c${index}`, start: 0, in: 0, out: length, text,
    appearance: { ...look, layout: { width: 16, alignment: 5, x: (index % columns + 0.5) * 100 / columns, y: (Math.floor(index / columns) + 0.5) * high / height * 100, ...look.layout, scale: 34 / Math.min(width, height) / captionStyles[look.style].size * 100 } } }] })),
    { id: 'main', kind: 'video', clips: [{ id: 'b', assetId: 'back', in: 0, out: 10, volume: 1 }] }] };
}
const pixels = (file) => encode(['-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
const cell = (data, index) => {
  const rows = [];
  for (let y = 0; y < high; y++) { const from = ((Math.floor(index / columns) * high + y) * width + index % columns * wide) * 3; rows.push(data.subarray(from, from + wide * 3)); }
  return Buffer.concat(rows);
};
function compare(a, b, step = 60) {
  let [off, ink] = [0, 0];
  for (let at = 0; at < a.length; at += 3) {
    if (Math.max(Math.abs(a[at] - b[at]), Math.abs(a[at + 1] - b[at + 1]), Math.abs(a[at + 2] - b[at + 2])) > step) off++;
    if (Math.abs(a[at] - 60) + Math.abs(a[at + 1] - 120) + Math.abs(a[at + 2] - 160) > 40) ink++;
  }
  return { off, ink };
}
// Everything that is wrong, in words: empty, not the same in the export, or like another one.
function faults(cells, names, { apart = 0.12, same = 0.02 } = {}) {
  const found = [];
  const share = (value) => `${(value * 100).toFixed(1)} %`;
  for (const [index, { shown, exported }] of cells.entries()) {
    const { off, ink } = compare(shown, exported);
    if (ink < 900) found.push(`${names[index]} shows ${ink} points`);
    if (off / ink > same) found.push(`${names[index]}: ${share(off / ink)} differs from the export`);
    for (let other = index + 1; other < cells.length; other++) {
      const { off: apartBy, ink: all } = compare(exported, cells[other].exported, 30);
      if (apartBy / all < apart) found.push(`${names[index]} and ${names[other]} look alike: ${share(apartBy / all)}`);
    }
  }
  return found;
}
async function drawn(t, items, size, options = {}) {
  const { create, exports } = await fixtures(t);
  await create('back', 'png', ['-f', 'lavfi', '-i', 'color=0x3c78a0:s=108x108:d=1', '-frames:v', '1']);
  const parts = pages(items, size);
  const files = await exports(parts.flatMap((part) => [...options.preview === false ? [] : [{ preview: true, ...sheet(part, options) }], { still: true, ...sheet(part, options) }]));
  const data = await Promise.all(files.map(pixels));
  const by = options.preview === false ? 1 : 2;
  return items.map((_, index) => { const page = Math.floor(index / size) * by; return { shown: cell(data[page], index % size), exported: cell(data[page + by - 1], index % size) }; });
}

test('every style of text has a group, looks like no other, and is the same in the preview and in the export', async (t) => {
  const styles = Object.entries(captionStyles);
  assert.ok(styles.length >= 120, `${styles.length} styles`);
  assert.equal(new Set(styles.map(([, { label }]) => label)).size, styles.length, 'every name is there once');
  for (const [id, { group, label }] of styles) assert.ok(group && label.length < 21, id);
  const cells = await drawn(t, styles.map(([style]) => ({ text: 'Ag سلام', look: { style, animation: 'none' } })), 48);
  assert.deepEqual(faults(cells, styles.map(([id]) => id)), []);
});
