// Layouts and video templates by hand, each as one step of undo, and the preview against a saved picture: node scripts/look.cjs scripts/check-layouts.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { dialog, nativeImage } = require('electron');
const { bigProject } = require('./check-speed.cjs');

module.exports = async ({ js, open, key, wait, until, window, data, shots }) => {
  const file = path.join(data, 'layouts.cutroom');
  fs.writeFileSync(file, JSON.stringify({ ...bigProject({ clips: 5, captions: 0, titles: 0, sounds: 0, name: 'Layouts' }), position: 1 }));
  await open(file);
  const project = () => JSON.parse(fs.readFileSync(file, 'utf8')).project;
  const text = () => { const { tracks, transitions, items } = project(); return JSON.stringify({ tracks, transitions, items }); };
  const saved = async (work) => {
    const before = text();
    await work();
    for (let turn = 0; turn < 300; turn++) { await wait(60); try { if (text() !== before) return project(); } catch {} }
    throw new Error(`The edit was not saved. The app says: ${await js(`return document.getElementById('toast').textContent`)}`);
  };
  const clips = (from) => from.tracks.flatMap(({ clips: list, id }) => list.map((clip) => ({ ...clip, track: id })));
  const tab = async (name) => { await js(`document.getElementById('library-${name}').click()`); await until(`document.querySelector('.library-card')`); await wait(400); };
  const card = (name) => js(`[...document.querySelectorAll('.library-card')].find((card) => card.querySelector('strong').textContent === ${JSON.stringify(name)}).click()`);
  // One step of undo has to bring everything back.
  const back = async (before, name) => { await js('document.activeElement?.blur()'); await saved(() => key('z', ['control'])); assert.equal(text(), before, `${name} is one step of undo`); };

  // The picture in the preview and the one that is saved, at the same size, from 0 to 255.
  const compare = async (name) => {
    await js(`document.activeElement?.blur()`);
    key('Escape'); await wait(900);
    const target = path.join(shots, `${name}.png`);
    fs.rmSync(target, { force: true });
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
    await js(`document.getElementById('save-cover').click()`);
    for (let turn = 0; turn < 300 && !(fs.existsSync(target) && !nativeImage.createFromPath(target).isEmpty()); turn++) await wait(100);
    // The preview is smaller, so fine sand and water differ a little. A picture in a wrong place or color differs clearly.
    // The frame around a selected picture is not part of it.
    await js(`for (const box of document.querySelectorAll('.picture-controls, .motion-path')) box.style.visibility = 'hidden'`);
    await wait(600);
    const { x, y, width, height } = JSON.parse(await js(`const { left, top, width, height } = document.getElementById('video').getBoundingClientRect(); return JSON.stringify({ x: Math.round(left), y: Math.round(top), width: Math.round(width), height: Math.round(height) })`));
    const seen = await window.webContents.capturePage({ x, y, width, height });
    // Small enough that half a pixel does not count: the preview can lie between two of them.
    const size = { width: 240, height: Math.round(240 * height / width), quality: 'best' };
    const [a, b] = [seen, nativeImage.createFromPath(target)].map((image) => image.resize(size).toBitmap());
    let [sum, clear] = [0, 0];
    for (let index = 0; index < a.length; index += 4) { const gap = Math.max(...[0, 1, 2].map((part) => Math.abs(a[index + part] - b[index + part]))); sum += gap; if (gap > 40) clear++; }
    const [average, far] = [sum / (a.length / 4), clear / (a.length / 4)];
    fs.writeFileSync(path.join(shots, `${name}-preview.png`), seen.toPNG());
    console.log(`${name}: preview and saved picture differ by ${average.toFixed(2)} of 255 on average, ${(far * 100).toFixed(2)}% clearly`);
    assert.ok(average < 8 && far < 0.01, `${name}: ${average} on average, ${far * 100}% clearly`);
  };

  const start = text();
  const whole = clips(project());
  await js(`for (const [index, clip] of [...document.querySelectorAll('[data-lane=main] .timeline-clip')].slice(0, 4).entries()) { const { x, y } = clip.getBoundingClientRect(); const event = { bubbles: true, cancelable: true, ctrlKey: index > 0, button: 0, clientX: x + 20, clientY: y + 12, pointerId: 1 }; clip.dispatchEvent(new PointerEvent('pointerdown', event)); clip.dispatchEvent(new PointerEvent('pointerup', event)); clip.dispatchEvent(new MouseEvent('click', event)); }`);
  await until(`document.querySelectorAll('.timeline-clip.selected').length === 4`);
  await tab('layouts');
  const before = await js(`return document.getElementById('toast').textContent`);
  await card('Three columns');
  await until(`document.getElementById('toast').textContent !== ${JSON.stringify(before)}`);
  assert.match(await js(`return document.getElementById('toast').textContent`), /needs 3 pictures/);
  assert.equal(text(), start, 'a wrong number changes nothing');

  const made = clips(await saved(() => card('Four')));
  assert.equal(new Set(made.filter(({ id }) => whole.slice(0, 4).some((one) => one.id === id)).map(({ track }) => track)).size, 4, 'four rows');
  for (const one of whole) { const now = made.find(({ id }) => id === one.id); assert.deepEqual([now.in, now.out, now.volume, now.muted], [one.in, one.out, one.volume, one.muted], 'nothing is cut'); }
  await compare('layout');
  // The preview above took the selection away. The button takes the pictures of the last layout.
  const arranged = text();
  await saved(() => js(`document.getElementById('layout-next').click()`));
  await back(arranged, 'The next place');
  await back(start, 'A layout');
  console.log('ok layouts');

  await tab('templates');
  const count = clips(project()).length;
  const video = clips(await saved(() => card('Photo dump')));
  assert.ok(video.length > count + 6 && whole.every(({ id, in: from, out }) => video.some((one) => one.id === id && one.in === from && one.out === out)), 'a template only adds');
  await js('document.activeElement?.blur()');
  for (let turn = 0; turn < 75; turn++) key('Right');
  await wait(600);
  await compare('template');
  await back(start, 'A template');
  console.log('ok templates');
};
