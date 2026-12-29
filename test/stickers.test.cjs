const test = require('node:test');
const assert = require('node:assert/strict');
const { shapes } = require('../src/renderer/shape-library.js');
const { stickerGroups, stickers } = require('../src/renderer/sticker-library.js');
const { captionStyles, normalizeCaptionAppearance } = require('../src/renderer/caption-styles.js');

test('every sticker has its own id, a name and a look that exists', () => {
  const all = stickerGroups.flatMap(({ items }) => items);
  assert.ok(all.length > 400, `${all.length} stickers`);
  assert.equal(Object.keys(stickers).length, all.length, 'no sticker is there twice');
  for (const { id, text, name, look, scale, shape, figure } of all) {
    assert.ok((text || figure) && name && !name.includes('undefined'), id);
    if (shape) { assert.ok(shapes[shape], id); continue; }
    assert.ok(Object.hasOwn(captionStyles, look.style), id);
    const appearance = normalizeCaptionAppearance({ ...look, layout: { scale } });
    assert.equal(appearance.layout.scale, scale, id);
    for (const key of ['color', 'box', 'font']) if (look[key] && look[key] !== captionStyles[look.style].box?.color) assert.equal(appearance[key], look[key], `${id} ${key}`);
  }
});
