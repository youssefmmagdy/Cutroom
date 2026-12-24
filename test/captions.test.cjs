const test = require('node:test');
const assert = require('node:assert/strict');
const { captionsCollide, clearCaption, normalizeCaptionAppearance, projectCaptionAppearance, styleEveryCaption } = require('../src/renderer/caption-styles.js');

const wide = 16 / 9;
const defaults = normalizeCaptionAppearance();
const cue = (id, start, end, look) => ({ id, start, end, text: `Caption ${id}`, ...(look && { appearance: normalizeCaptionAppearance({ ...defaults, ...look }) }) });
const place = (y) => ({ layout: { ...defaults.layout, y } });

test('a caption on top of others gets a free place on screen', () => {
  for (const aspect of [wide, 1, 9 / 16]) {
    let shown = [cue('a', 0, 5)];
    for (const id of ['b', 'c', 'd']) {
      const next = clearCaption(cue(id, 1, 4), shown, defaults, aspect);
      assert.ok(shown.every((other) => !captionsCollide(next, other, defaults, aspect)), `${id} covers nothing`);
      assert.ok(next.appearance.layout.y < 93 && next.appearance.layout.y > 40, `${id} stays close: ${next.appearance.layout.y}`);
      shown = [...shown, next];
    }
  }
  const later = cue('b', 5, 6);
  assert.equal(clearCaption(later, [cue('a', 0, 5)], defaults, wide), later, 'a caption that only follows another stays where it is');
  const top = clearCaption(cue('b', 0, 1, { layout: { ...defaults.layout, y: 4, alignment: 8 } }), [cue('a', 0, 5, { layout: { ...defaults.layout, y: 4, alignment: 8 } })], defaults, wide);
  assert.ok(top.appearance.layout.y > 4, 'without room above it goes below');
});

test('a change for all captions copies only that change', () => {
  const project = { captions: [cue('a', 0, 1), cue('b', 1, 2, { color: '#ff0000' }), cue('c', 2, 3, { color: '#00ff00', ...place(50) })], captionAppearance: defaults };
  const font = styleEveryCaption(project, defaults, normalizeCaptionAppearance({ ...defaults, font: 'Georgia' }), wide, 'a');
  assert.equal(projectCaptionAppearance(font).font, 'Georgia');
  assert.deepEqual(font.captions.map(({ appearance }) => appearance && [appearance.font, appearance.color, appearance.layout.y]),
    [undefined, ['Georgia', '#ff0000', 93], ['Georgia', '#00ff00', 50]]);
  const moved = styleEveryCaption(project, defaults, normalizeCaptionAppearance({ ...defaults, ...place(70) }), wide, 'a');
  assert.deepEqual(moved.captions.map(({ appearance }) => appearance?.layout.y), [undefined, 70, 70]);
  const red = project.captions[1].appearance;
  const copied = styleEveryCaption(project, null, red, wide, 'b');
  assert.deepEqual(copied.captions.map((item) => item.appearance), [undefined, undefined, undefined], 'one look for all is the default look');
  assert.equal(projectCaptionAppearance(copied).color, '#ff0000');
});

test('moving all captions keeps captions that share time apart, and the chosen one in place', () => {
  const project = { captions: [cue('a', 0, 5), cue('b', 1, 4, place(80))], captionAppearance: defaults };
  const next = styleEveryCaption(project, defaults, normalizeCaptionAppearance({ ...defaults, ...place(60) }), wide, 'b');
  const [a, b] = next.captions;
  assert.equal((b.appearance ?? projectCaptionAppearance(next)).layout.y, 60);
  assert.ok(!captionsCollide(a, b, projectCaptionAppearance(next), wide));
});
