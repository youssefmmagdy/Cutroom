const test = require('node:test');
const assert = require('node:assert/strict');
const { shapes } = require('../src/renderer/shape-library.js');
const { stickerGroups, stickers } = require('../src/renderer/sticker-library.js');
const { captionLoops, captionStyles, loopTurn, normalizeCaptionAppearance, textMotion, textState } = require('../src/renderer/caption-styles.js');
const { countedText } = require('../src/renderer/counting.js');

test('every sticker has its own id, a name and a look that exists', () => {
  const all = stickerGroups.flatMap(({ items }) => items);
  assert.ok(all.length > 600, `${all.length} stickers`);
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length, 'no sticker is there twice');
  for (const { id, text, name, look, scale, figure, mark } of all) {
    assert.ok((text || figure) && name && !name.includes('undefined'), id);
    if (mark) { assert.ok(['red', 'black'].every((ink) => shapes[stickers[`shape-${mark}-${ink}`].shape]), id); continue; }
    assert.equal(stickers[id].text, text, id);
    assert.ok(Object.hasOwn(captionStyles, look.style), id);
    const appearance = normalizeCaptionAppearance({ ...look, layout: { scale } });
    assert.equal(appearance.layout.scale, scale, id);
    for (const key of ['color', 'box', 'font']) if (look[key] && look[key] !== captionStyles[look.style].box?.color) assert.equal(appearance[key], look[key], `${id} ${key}`);
  }
});

test('stickers of 1.33.0 are still there with their movement', () => {
  const before = { 'moving-❤️': 'heartbeat', 'moving-🔥': 'tremble', 'moving-👋🏻': 'sway', 'moving-🪙': 'coin', 'moving-🔔': 'pendulum', 'moving-🦋': 'float', 'moving-word-SUBSCRIBE': 'pulse', 'moving-word-خصم': 'sway' };
  for (const [id, loop] of Object.entries(before)) assert.deepEqual(stickers[id].look.loop, { kind: loop }, id);
  assert.equal(stickers['shape-ring-red'].shape, 'ring-red');
});

test('every moving sticker moves, and no two look alike', () => {
  const moving = stickerGroups.filter(({ kind }) => kind === 'Moving').flatMap(({ items }) => items);
  const words = stickerGroups.filter(({ name }) => name.startsWith('Moving words')).flatMap(({ items }) => items);
  assert.ok(moving.length >= 100 && words.length >= 40, `${moving.length} and ${words.length}`);
  assert.ok(words.filter(({ text }) => /\p{Script=Arabic}/u.test(text)).length >= 20);
  const looks = new Set();
  for (const { id, text, look } of [...moving, ...words]) {
    assert.ok(Object.hasOwn(captionLoops, look.loop.kind), `${id}: ${look.loop.kind}`);
    const appearance = normalizeCaptionAppearance({ animation: 'none', ...look });
    assert.ok(!look.loop.duration || appearance.loop.duration === look.loop.duration, id);
    // Somewhere in one round it stands elsewhere than at the beginning.
    const { own } = loopTurn(appearance.loop, 0);
    const places = Array.from({ length: 24 }, (_, step) => {
      const time = step / 24 * appearance.loop.duration;
      const turn = loopTurn(appearance.loop, time);
      const motion = { x: 0, y: 0, scale: 1, wide: 1, high: 1, angle: 0, opacity: 1 };
      own?.at(motion, turn.phase, { index: 0, count: 3, side: -1 });
      return JSON.stringify(own ? motion : textMotion(textState({ text, start: 0, end: 60 }, appearance, time)));
    });
    assert.ok(new Set(places).size > 1, `${id} moves`);
    looks.add(`${text} ${look.style}`);
  }
  assert.equal(looks.size, moving.length + words.length);
});

test('stickers that count show every second', () => {
  const { text, count, length } = stickers['moving-count-three'];
  assert.deepEqual([0.1, 1.1, 2.1].map((time) => countedText({ text, count, start: 0, end: length }, time)), ['3', '2', '1']);
  const clock = stickers['moving-count-minute'];
  assert.equal(countedText({ ...clock, start: 0, end: clock.length }, 0.5), '0:30');
  assert.equal(countedText({ ...stickers['moving-count-arabic'], start: 0, end: 3 }, 1.2), '٢');
});
