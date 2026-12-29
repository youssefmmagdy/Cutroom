const assert = require('node:assert/strict');
const { test } = require('node:test');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { captionAnimations, captionExits, captionLoops, captionStyles, normalizeCaptionAppearance, textBubbles, textMotion, textState } = require('../src/renderer/caption-styles.js');
const { captionLook, captionLooks } = require('../src/renderer/caption-looks.js');
const { addTextTemplate, textTemplates } = require('../src/renderer/templates.js');
const { moreTemplates } = require('../src/renderer/text-templates.js');
const { changedText, textLoops, textMoves } = require('../src/renderer/text-moves.js');

// Many texts on one picture, each in a cell of its own, so one run looks at all of them.
const [columns, wide, high, width] = [6, 320, 120, 1920];
const pages = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, page) => list.slice(page * size, (page + 1) * size));
function sheet(items, more = {}) {
  const height = Math.ceil(items.length / columns) * high;
  const canvas = { mode: 'custom', width, height, background: '#3c78a0' };
  return { canvas, time: 10, ...more, tracks: [...items.map(({ text, length = 3, at = 1, look }, index) => ({ id: `t${index}`, kind: 'title', clips: [{ id: `c${index}`, start: 10 - at, in: 0, out: length, text,
    appearance: { ...look, layout: { width: 16, alignment: 5, x: (index % columns + 0.5) * 100 / columns, y: (Math.floor(index / columns) + 0.5) * high / height * 100, ...look.layout, scale: 34 / Math.min(width, height) / captionStyles[look.style].size * 100 } } }] })),
    { id: 'main', kind: 'video', clips: [{ id: 'b', assetId: 'back', in: 0, out: 20, volume: 1 }] }] };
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
// Each point as the middle of the 3 x 3 around it. A moving text falls between the points of the picture, where the preview draws
// its letters anew and the export moves a finished picture: the edges differ by half a point, which is not to be seen.
function softened(data, across = wide) {
  const soft = Buffer.alloc(data.length);
  const row = across * 3;
  for (let at = row + 3; at < data.length - row - 3; at++) {
    let sum = 0;
    for (const line of [-row, 0, row]) sum += data[at + line - 3] + data[at + line] + data[at + line + 3];
    soft[at] = sum / 9;
  }
  return soft;
}
// Everything that is wrong, in words: empty, not the same in the export, or like another one.
function faults(cells, names, { apart = 0.12, same = 0.02, least = 900, moving = false } = {}) {
  const found = [];
  const share = (value) => `${(value * 100).toFixed(1)} %`;
  for (const [index, { shown, exported }] of cells.entries()) {
    const { ink } = compare(shown, exported);
    const { off } = moving ? compare(softened(shown), softened(exported)) : compare(shown, exported);
    if (ink < least) found.push(`${names[index]} shows ${ink} points`);
    if (off / ink > same) found.push(`${names[index]}: ${share(off / ink)} differs from the export`);
    for (let other = index + 1; apart && other < cells.length; other++) {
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

test('new movements end where the text stands, change letters within their script, and obey what the user chose', () => {
  const plain = textMotion({ animation: 'none', entering: 1 });
  const parts = [{ index: 0, count: 1, side: 0 }, { index: 2, count: 7, side: -0.33 }, { index: 6, count: 7, side: 1 }];
  const sizes = [Object.keys(captionAnimations).length - 1, Object.keys(captionExits).length - 1, Object.keys(captionLoops).length];
  assert.ok(sizes[0] >= 70 && sizes[1] >= 60 && sizes[2] >= 30, sizes.join());
  for (const names of [captionAnimations, captionExits, captionLoops]) assert.equal(new Set(Object.values(names)).size, Object.keys(names).length, 'every name is there once');
  for (const [id, { at }] of Object.entries(textMoves)) if (at) for (const part of parts) {
    for (let step = 0; step <= 40; step++) for (const [name, value] of Object.entries(textMotion({ animation: id, entering: step / 40 }, part)))
      assert.ok([value].flat(3).every((number) => typeof number === 'boolean' || Number.isFinite(number)), `${id} ${name} at ${step}`);
    const { pivot, skew = 0, light = 1, fringe = 0, across = 0, down = 0, clip, bar, slot, ...end } = textMotion({ animation: id, entering: 1 }, part);
    for (const [name, value] of Object.entries({ ...end, skew, light, fringe, across, down })) assert.ok(Math.abs(value - ({ ...plain, light: 1 }[name] ?? 0)) < 1e-6, `${id} ends with ${name} ${value}`);
    assert.ok(!clip && !bar, `${id} leaves something cut`);
  }
  // A round ends where the next one begins.
  for (const [id, { at }] of Object.entries(textLoops)) for (const part of parts) {
    if (['nervous', 'brokenNeon', 'wordBlink'].includes(id)) continue;
    const [first, last] = [0, 0.99999].map((phase) => { const motion = { ...plain }; at(motion, phase, part); return motion; });
    for (const name of Object.keys(plain)) assert.ok(Math.abs(first[name] - last[name]) < 0.01, `${id} jumps in ${name}`);
  }
  const text = 'Hello 25, سلام ٢٥';
  for (const kind of ['scramble', 'decode', 'splitFlap']) {
    const changed = changedText(text, kind, 0.1, 0.1);
    assert.equal(changed.length, text.length);
    assert.notEqual(changed, text);
    for (const [index, letter] of [...text].entries()) assert.equal(/[\u0600-\u06ff]/.test(letter), /[\u0600-\u06ff]/.test(changed[index]), `${kind} keeps the script`);
    assert.equal(changedText(text, kind, 1, 1), text);
  }
  const split = (look) => textState({ text, start: 0, end: 4 }, normalizeCaptionAppearance(look), 0.2).split;
  assert.ok(split({ animation: 'cascade' }));
  assert.equal(split({ animation: 'cascade', inParts: { by: 'all' } }), undefined);
  assert.ok(split({ animation: 'stamp', inParts: { by: 'word' } }));
  assert.equal(normalizeCaptionAppearance({ animation: 'none', loop: { kind: 'dance' } }).loop.duration, textLoops.dance.time);
});

test('every new way to come moves unlike the others, and is the same in the preview and in the export', async (t) => {
  const names = Object.keys(textMoves);
  const time = (id) => textMoves[id].time ?? 0.9;
  const moments = await drawn(t, [0.22, 0.45].flatMap((part) => names.map((id) => ({ at: time(id) * part, text: 'Big day سلام', look: { style: 'classic', animation: id } }))), 48);
  const [early, late] = [moments.slice(0, names.length), moments.slice(names.length)];
  const both = early.map((cells, index) => ({ shown: Buffer.concat([cells.shown, late[index].shown]), exported: Buffer.concat([cells.exported, late[index].exported]) }));
  // The old TV begins as a line three points high, which is nearly all edge.
  assert.deepEqual(faults(both, names, { apart: 0.15, same: 0.1, least: 300, moving: true }).filter((fault) => !/^oldTv: 1\d/.test(fault)), []);
});

test('every new way to go and to repeat is the same in the preview and in the export', async (t) => {
  const outs = Object.keys(textMoves).filter((id) => textMoves[id].gone);
  const loops = Object.keys(textLoops);
  const cells = await drawn(t, [...outs.map((id) => ({ at: 3 - (textMoves[id].time ?? 0.9) * 0.55, text: 'Big day سلام', look: { style: 'classic', animation: 'none', exit: id } })),
    ...loops.map((id) => ({ at: textLoops[id].time * 0.36, text: 'Big day سلام', look: { style: 'classic', animation: 'none', loop: { kind: id, duration: textLoops[id].time } } }))], 48);
  // The limit is no wider than it has to be: one text two points further to the right is found.
  const { exported } = cells[outs.indexOf('wipeRight')];
  assert.equal(faults([{ exported, shown: Buffer.concat([exported.subarray(6), exported.subarray(0, 6)]) }], ['moved'], { same: 0.1, moving: true }).length, 1);
  assert.deepEqual(faults(cells, [...outs, ...loops], { apart: 0, same: 0.1, least: 300, moving: true }), []);
});

test('every bubble has a form of its own and is the same in the export, also behind words that move', async (t) => {
  const shapes = Object.entries(textBubbles);
  assert.ok(shapes.length >= 35, `${shapes.length} bubbles`);
  assert.equal(new Set(shapes.map(([, { label }]) => label)).size, shapes.length);
  for (const [id, { group }] of shapes) assert.ok(group, id);
  // One color for all, so that only the form counts.
  const look = (shape, more) => ({ style: 'plain', stroke: 0, color: '#17131f', animation: 'none', bubble: { shape, color: '#ffffff' }, ...more });
  const cells = await drawn(t, [...shapes.map(([shape]) => ({ text: 'Ag سلام', look: look(shape) })), ...shapes.map(([shape]) => ({ text: 'Ag سلام', look: look(shape, { animation: 'fade', inParts: { by: 'word', time: 0.5 } }) }))], 48);
  const names = shapes.map(([id]) => id);
  // Some speech bubbles differ only in the place of their tail.
  assert.deepEqual(faults(cells.slice(0, names.length), names, { apart: 0.02, least: 300 }), []);
  const moving = cells.slice(names.length);
  assert.deepEqual(faults(moving, names, { apart: 0, least: 300, same: 0.05, moving: true }), []);
  // The bubble behind moving words is not cut off anywhere.
  assert.deepEqual(faults(moving.map(({ exported }, index) => ({ exported, shown: cells[index].exported })), names, { apart: 0, least: 300, same: 0.05, moving: true }), []);
});

test('every look for captions has a group, looks like no other, and is the same in the export', async (t) => {
  const looks = Object.entries(captionLooks);
  assert.ok(looks.length >= 35, `${looks.length} looks`);
  assert.equal(new Set(looks.map(([, { name }]) => name)).size, looks.length);
  for (const [id, { group, detail }] of looks) assert.ok(group && detail, id);
  const cells = await drawn(t, looks.map(([id]) => ({ at: 0.8, length: 1.6, text: 'Ag سلام', look: { ...captionLook(id, 1), layout: undefined } })), 48);
  assert.deepEqual(faults(cells, looks.map(([id]) => id), { apart: 0.12, least: 300, same: 0.06, moving: true }), []);
});

test('text templates are drawn the same in the export, in both forms of the picture', async (t) => {
  const { create, exports } = await fixtures(t);
  await create('back', 'png', ['-f', 'lavfi', '-i', 'color=0x3c78a0:s=108x108:d=1', '-frames:v', '1']);
  // Every third one, which takes in all groups. Wide and tall by turns.
  const list = Object.keys(moreTemplates).filter((_, index) => index % 3 === 0).map((id, index) => ({ id, w: index % 2 ? 180 : 320, h: index % 2 ? 320 : 180 }));
  const jobs = list.flatMap(({ id, w, h }) => {
    const canvas = { mode: 'custom', width: w, height: h, background: '#3c78a0' };
    const { project } = addTextTemplate({ canvas, items: [], tracks: [{ id: 'main', kind: 'video', clips: [{ id: 'b', assetId: 'back', in: 0, out: 30, volume: 1 }] }] }, id, 0, () => undefined, new Map());
    // On a full frame, so that the preview and the export show the same moment.
    const time = Math.floor(Math.max(textTemplates[id].length * 0.62, textTemplates[id].length - 1.05) * 2) / 2;
    return [true, false].map((preview) => ({ ...(preview ? { preview } : { still: true }), time, canvas, tracks: project.tracks }));
  });
  const data = await Promise.all((await exports(jobs)).map(pixels));
  const found = [];
  for (const [index, { id, w }] of list.entries()) {
    const [shown, exported] = [data[index * 2], data[index * 2 + 1]];
    const { ink } = compare(shown, exported);
    const { off } = compare(softened(shown, w), softened(exported, w));
    if (ink < 900) found.push(`${id} shows ${ink} points`);
    if (off / ink > 0.03) found.push(`${id} ${w}: ${(off / ink * 100).toFixed(1)} % differs from the export`);
  }
  assert.deepEqual(found, []);
});
