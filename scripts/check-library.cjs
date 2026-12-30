// Stickers, drawn marks and sounds from their lists into a project and back: node scripts/look.cjs scripts/check-library.cjs
// With shots=<folder> it also takes a picture of every group.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { nativeImage } = require('electron');
const { renderGraphic } = require('../src/main/render.cjs');
const { bigProject } = require('./check-speed.cjs');

module.exports = async ({ js, open, key, wait, until, shot, data, options }) => {
  const file = path.join(data, 'library.cutroom');
  fs.writeFileSync(file, JSON.stringify(bigProject({ clips: 3, captions: 2, name: 'Library' })));
  await open(file);
  const project = () => JSON.parse(fs.readFileSync(file, 'utf8')).project;
  const clips = () => project().tracks.flatMap((track) => track.clips.map((clip) => ({ ...clip, kind: track.kind })));
  const text = () => JSON.stringify(project().tracks);
  const before = text();
  // The app writes the project its own way when it saves it for the first time.
  let start;
  const known = new Set(clips().map(({ id }) => id));
  // One edit, what it added, and one step of undo that takes it away again.
  const adds = async (name, work, check) => {
    const saved = async (goal) => { for (let turn = 0; turn < 300; turn++) { await wait(60); try { if (goal(text())) return; } catch {} } throw new Error(`${name}: the project did not change.`); };
    await work();
    await saved((now) => now !== (start ?? before));
    check(clips().filter(({ id }) => !known.has(id)));
    await js('document.activeElement?.blur()');
    key('z', ['control']);
    await saved((now) => start ? now === start : clips().length === known.size);
    start ??= text();
  };
  const panel = `document.getElementById('library-panel')`;
  const kind = (name) => js(`[...document.querySelectorAll('.sticker-kinds button')].find((button) => button.textContent === ${JSON.stringify(name)}).click()`);
  const card = (id) => `document.querySelector('[data-sticker=${JSON.stringify(id)}]')`;
  const shown = () => js(`return [...document.querySelectorAll('.sticker-card:not([hidden]) .sticker')].filter((one) => !one.closest('section').hidden).map((one) => one.dataset.sticker)`);
  const search = (words) => js(`const field = document.querySelector('.sticker-search'); field.value = ${JSON.stringify(words)}; field.dispatchEvent(new Event('input'))`);

  await js(`document.getElementById('library-stickers').click()`);
  await until(`document.querySelectorAll('.sticker-card').length > 600`);
  for (const [name, least] of [['Moving', 100], ['Words', 80], ['Drawn', 60]]) {
    await kind(name);
    assert.ok((await shown()).length >= least, name);
    if (!options.pictures) continue;
    for (let top = 0, last = -1, page = 1; top !== last; page++) {
      await wait(500);
      await shot(`${name}-${page}`, await js(`const { x, y, width, height } = ${panel}.getBoundingClientRect(); return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }`));
      last = top;
      top = await js(`${panel}.scrollTop += 520; return ${panel}.scrollTop`);
    }
  }
  // Every card is drawn once it can be seen.
  await kind('Moving');
  await until(`(() => { const { top, bottom } = ${panel}.getBoundingClientRect(); return [...document.querySelectorAll('.sticker-card:not([hidden]) .text-stage')].filter((one) => { const at = one.getBoundingClientRect(); return at.height && at.top > top && at.bottom < bottom; }).every((one) => one.textContent); })()`);

  await adds('A moving sticker', () => js(`${card('moving-🚗')}.click()`), ([clip]) => assert.deepEqual([clip.kind, clip.text, clip.appearance.loop], ['title', '🚗', { kind: 'shiver', duration: 0.9 }]));
  await adds('An Arabic word', () => js(`${card('moving-word-يلا بينا')}.click()`), ([clip]) => assert.deepEqual([clip.text, clip.appearance.loop.kind], ['يلا بينا', 'wordBeat']));
  await adds('A countdown', () => js(`${card('moving-count-five')}.click()`), ([clip]) => assert.deepEqual([clip.out, clip.count], [5, { from: 5, time: 5, even: true }]));

  // The color counts for all marks and is still there when the tab opens again.
  await kind('Drawn');
  // Every mark as the picture that the app makes of it, small, and compared with all others.
  const { shapeNames, shapes } = require('../src/renderer/shape-library.js');
  const seen = [];
  for (const mark of Object.keys(shapeNames)) {
    const image = nativeImage.createFromBuffer(await renderGraphic(shapes[`${mark}-red`]));
    const pixels = image.resize({ width: 48, height: 48 }).toBitmap();
    seen.push([mark, Array.from({ length: 48 * 48 }, (_, index) => pixels[index * 4 + 2]), image.getAspectRatio()]);
  }
  const marks = { count: seen.length, closest: ['', 1], faint: seen.filter(([, cover]) => cover.reduce((sum, value) => sum + value, 0) / 255 / 48 / 48 < 0.03).map(([mark]) => mark) };
  seen.forEach(([mark, a, shape], index) => { for (const [other, b, second] of seen.slice(index + 1)) {
    const apart = a.reduce((sum, value, at) => sum + Math.abs(value - b[at]), 0) / Math.max(1, a.reduce((sum, value, at) => sum + Math.max(value, b[at]), 0)) + Math.abs(Math.log(shape / second));
    if (apart < marks.closest[1]) marks.closest = [`${mark} ${other}`, apart];
  } });
  assert.ok(marks.count >= 60, `${marks.count} marks`);
  assert.deepEqual(marks.faint, []);
  assert.ok(marks.closest[1] > 0.15, `too much alike: ${marks.closest.join(' ')}`);
  console.log(`${marks.count} marks, the closest are ${marks.closest.join(' ')}`);
  await js(`document.querySelector('.ink-choice [data-ink=blue]').click()`);
  assert.ok(await js(`return [...document.querySelectorAll('.shape-sticker')].every((one) => one.dataset.ink === 'blue' && one.innerHTML.includes('#3f8cff'))`));
  await js(`document.getElementById('library-text').click(); document.getElementById('library-stickers').click()`);
  assert.equal(await js(`return document.querySelector('.ink-choice [data-ink][aria-pressed=true]').dataset.ink`), 'blue');
  await adds('A drawn mark', () => js(`${card('shape-loopArrow')}.click()`), ([clip]) => assert.deepEqual([clip.kind, clip.assetId], ['video', 'shape-loopArrow-blue']));
  await adds('A mark that is dragged', () => js(`const from = ${card('shape-priceTag')}; const dataTransfer = new DataTransfer(); from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
    const row = document.querySelector('.timeline-clip').getBoundingClientRect(); const over = document.elementFromPoint(row.left + 60, row.top - 6) ?? document.querySelector('.timeline-clip');
    const at = { bubbles: true, cancelable: true, dataTransfer, clientX: row.left + 60, clientY: row.top - 6 };
    over.dispatchEvent(new DragEvent('dragover', at)); await new Promise((resolve) => setTimeout(resolve, 200)); over.dispatchEvent(new DragEvent('drop', at)); from.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer }));`),
  ([clip]) => { assert.equal(clip.assetId, 'shape-priceTag-blue'); assert.ok(clip.start > 0.05, 'it lies where it was dropped'); });

  await js(`${card('moving-🍕')}.nextElementSibling.click(); ${card('shape-crown')}.nextElementSibling.click()`);
  await kind('Favorites');
  assert.deepEqual((await shown()).sort(), ['moving-🍕', 'shape-crown']);
  await search('ramadan');
  const found = await shown();
  assert.ok(found.includes('moving-🏮') && found.length > 8 && found.length < 40, found.join(' '));
  await search('no such thing');
  assert.deepEqual(await shown(), []);
  await search('');

  // Sounds: every group has rows, a new one can be heard and lands on the timeline by its button and by hand.
  const { librarySounds, sounds, soundGroups } = require('../src/renderer/sound-library.js');
  await js(`document.getElementById('library-audio').click()`);
  const part = (id) => js(`document.querySelector('#audio-nav [data-part=${id}]').click(); return document.querySelectorAll('.sound-list .sound-card').length`);
  assert.equal(await part('all'), librarySounds.length);
  for (const group of Object.keys(soundGroups)) assert.equal(await part(group), librarySounds.filter(([, sound]) => sound.group === group).length, group);
  await part('doors');
  if (options.pictures) await shot('Sounds');
  const row = `document.querySelector('[data-sound="door-creak"]')`;
  await js(`${row}.querySelector('.library-card').click()`);
  await until(`document.getElementById('player-name').textContent === 'Door creaks' && document.getElementById('player-seek').value > 0.1`);
  const lands = ([clip]) => { assert.deepEqual([clip.kind, clip.assetId, clip.volume], ['audio', 'sound-door-creak', sounds['door-creak'].level]); assert.ok(Math.abs(clip.out - sounds['door-creak'].length) < 0.1, `${clip.out} seconds`); };
  await adds('A sound', () => js(`${row}.querySelector('.media-add').click()`), lands);
  await adds('A sound that is dragged', () => js(`const from = ${row}.querySelector('.library-card'); const dataTransfer = new DataTransfer(); from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    const at = document.querySelector('.timeline-clip').getBoundingClientRect(); const over = document.querySelector('.timeline-clip'); const spot = { bubbles: true, cancelable: true, dataTransfer, clientX: at.left + 60, clientY: at.top + 20 };
    over.dispatchEvent(new DragEvent('dragover', spot)); await new Promise((resolve) => setTimeout(resolve, 200)); over.dispatchEvent(new DragEvent('drop', spot)); from.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer }));`), lands);
  await js(`${row}.querySelector('.sound-star').click()`);
  assert.equal(await part('favorites'), 1);
};
