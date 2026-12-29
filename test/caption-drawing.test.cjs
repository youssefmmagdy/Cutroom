const assert = require('node:assert/strict');
const { test } = require('node:test');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');

const back = [0x3c, 0x78, 0xa0];
const [width, height] = [540, 960];
const pixels = (file) => encode(['-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
const id = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const spoken = (text) => [...text.matchAll(/\S+/g)].map((match, index) => ({ from: match.index, to: match.index + match[0].length, start: index * 0.4, end: index * 0.4 + 0.35 }));
// Captions in rows of one upright picture. Each one is { text, second, look }.
const scene = (list, more) => ({ canvas: { mode: 'custom', width, height, background: '#3c78a0' }, time: 1, ...more,
  captions: list.map(({ text, second, look }, index) => ({ id: id(index), start: 0, end: 4, text, words: spoken(text), ...(second && { second }),
    appearance: { ...look, layout: { ...look.layout, x: 50, y: Math.round((index + 0.5) * 100 / list.length), alignment: 5 } } })),
  tracks: [{ id: 'main', kind: 'video', clips: [{ id: 'b', assetId: 'back', in: 0, out: 4, volume: 1 }] }] });
const both = (list, more) => [{ ...scene(list, more), still: true }, { ...scene(list, more), preview: true }];

// The share of the pixels with text that are clearly different, for the rows from `from` to `to`.
function difference(a, b, from = 0, to = height) {
  let [off, ink] = [0, 0];
  for (let at = from * width * 3; at < to * width * 3; at += 3) {
    if (Math.max(Math.abs(a[at] - b[at]), Math.abs(a[at + 1] - b[at + 1]), Math.abs(a[at + 2] - b[at + 2])) > 60) off++;
    if (Math.abs(a[at] - back[0]) + Math.abs(a[at + 1] - back[1]) + Math.abs(a[at + 2] - back[2]) > 30) ink++;
  }
  return { share: off / Math.max(1, ink), ink };
}
async function setup(t) {
  const { create, exports } = await fixtures(t);
  await create('back', 'png', ['-f', 'lavfi', '-i', 'color=0x3c78a0:s=108x192:d=1', '-frames:v', '1']);
  return async (jobs) => Promise.all((await exports(jobs)).map(pixels));
}

const [english, arabic] = ['The first thing (new) you see, 24 times', 'أول حاجة (جديدة) بتشوفها، 24 مرة'];
test('two languages look the same in the preview and in the export', { timeout: 120000 }, async (t) => {
  const draw = await setup(t);
  const plain = { style: 'reel', accent: null, animation: 'none' };
  const list = [
    { text: english, second: arabic, look: { ...plain, highlight: true, highlightKind: 'box', highlightColor: '#7c4dff', second: { color: '#ffe03d' } } },
    { text: arabic, second: english, look: { ...plain, second: { place: 'above', size: 80 } } },
    { text: english, second: arabic, look: { ...plain, style: 'boxed' } },
    { text: arabic, second: english, look: { ...plain, animation: 'popcorn', inParts: { by: 'letter', time: 2 }, second: { font: 'Georgia' } } },
    { text: 'this is the secret of it', second: 'ده السر بتاعها', look: { ...plain, stack: 'key', accent: '#5dff9b', gradient: { colors: ['#ff3d81', '#ffb02e'], angle: 90 } } },
    { text: 'شوفوا الفرق الكبير ده', look: { ...plain, stack: 'block', keywords: ['الفرق'], keyScale: 140, shadow: {} } }];
  const [still, seen, first, second, onlyFirst, onlySecond] = await draw([...both(list), ...['first', 'second'].map((captionShow) => ({ ...scene(list, { captionShow }), still: true })),
    { ...scene(list.map(({ text, look }) => ({ text, look }))), still: true }, { ...scene(list.map((cue) => ({ text: cue.second ?? cue.text, look: { ...cue.look, highlight: false } }))), still: true }]);
  const row = height / list.length;
  for (const index of list.keys()) {
    const { share, ink } = difference(still, seen, Math.round(index * row), Math.round((index + 1) * row));
    assert.ok(ink > 800, `row ${index} has text`);
    assert.ok(share < 0.03, `row ${index}: ${(share * 100).toFixed(1)}% are different`);
  }
  assert.ok(difference(first, onlyFirst).share === 0, 'only the first language is the caption without its translation');
  assert.ok(difference(second, onlySecond).share === 0, 'only the second language is a caption of its own');
  assert.ok(difference(still, first).share > 0.1);
});
