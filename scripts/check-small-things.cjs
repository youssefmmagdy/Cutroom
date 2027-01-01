// The length of an animation for clips and texts, the card that is dragged, and what the search points at.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async ({ js, until, shot, wait, key, window, data }) => {
  const wrong = []; const check = (good, words) => { console.log(good ? 'ok' : 'WRONG', words); if (!good) wrong.push(words); };
  const type = async (words) => { key('k', ['control']); await until(`document.getElementById('command-search').open`); await wait(150); await js(`const f = document.getElementById('search-words'); f.focus(); f.select();`); await window.webContents.insertText(words); await wait(500); return js(`return document.querySelector('#command-search [aria-selected=true]')?.textContent.trim().replace(/\\s+/g, ' ').slice(0, 80)`); };
  const run = async (words) => { const first = await type(words); key('Enter'); await wait(260); return first; };
  const tab = (name) => js(`[...document.querySelectorAll('#inspector-tabs [role=tab]')].find((one) => one.textContent.trim() === '${name}').click()`);
  const saved = async () => { await wait(2300); const folder = path.join(data, 'projects'); return JSON.parse(fs.readFileSync(path.join(folder, fs.readdirSync(folder).find((one) => one.endsWith('.cutroom'))), 'utf8')).project; };
  const length = (holder, value) => js(`const field = [...document.querySelectorAll('#${holder} .motion-head input[type=number]')].find((one) => one.checkVisibility()); if (!field) throw new Error('no length to see'); if (field.disabled) throw new Error('the length is off'); field.value = '${value}'; field.dispatchEvent(new Event('change', { bubbles: true })); return field.value`);
  await js(`document.querySelector('[data-home="sample"]').click()`);
  await until(`document.querySelectorAll('.timeline-clip').length === 3`);
  await wait(500);
  await js(`document.activeElement?.blur()`);
  await js(`const one = document.querySelector('.timeline-clip');
  const { left, top } = one.getBoundingClientRect();
  const at = { bubbles: true, button: 0, pointerId: 1, clientX: left + 60, clientY: top + 12 }; one.dispatchEvent(new PointerEvent('pointerdown', at)); one.dispatchEvent(new PointerEvent('pointerup', at));`);
  await wait(400);
  await tab('Animation');
  await wait(400);
  const row = `[...document.querySelectorAll('#clip-motion-cards .motion-head .setting-row')].find((one) => one.checkVisibility())`;
  check(await js(`const row = ${row}; return Boolean(row) && row.querySelector('input').disabled`), 'without an animation the length is there, but off');
  await js(`document.querySelector('#clip-motion-cards [data-kind="pop"]').click()`);
  await wait(500);
  await length('clip-motion-cards', 2);
  await wait(500);
  await shot('length');
  await js(`document.getElementById('inspector-content').scrollTop = 700`);
  await wait(400);
  check(await js(`const box = document.getElementById('inspector-content').getBoundingClientRect();
  const head = document.querySelector('#clip-motion-cards .motion-head').getBoundingClientRect(); return document.getElementById('inspector-content').scrollTop > 300 && head.top >= box.top - 2 && head.top < box.top + 60`), 'the length stays in view below the cards');
  await shot('scrolled');
  let project = await saved(); check(project.tracks.flatMap(({ clips }) => clips).some(({ motionIn }) => motionIn?.kind === 'pop' && motionIn.duration === 2), 'the clip takes 2 s to come in');
  await run('add text');
  await wait(900);
  await tab('Animation');
  await wait(400);
  await js(`document.querySelector('#title-motion-cards [data-kind="pop"], #title-motion-cards [data-kind="rise"]').click()`);
  await wait(500);
  await length('title-motion-cards', 1.5); await wait(400); await shot('text'); project = await saved(); check(project.tracks.flatMap(({ clips }) => clips).some(({ appearance }) => appearance?.inParts?.time === 1.5), 'the text takes 1.5 s to come in');
  // The dragged card is the clip.
  await js(`document.querySelector('[data-library="stickers"]').click()`);
  await wait(900);
  await js(`document.getElementById('toast').hidden = true`);
  const drag = (name, x, y, on) => js(`window.dragData ??= new DataTransfer(); const from = document.querySelector('[data-sticker]'); (${on}).dispatchEvent(new DragEvent('${name}', { bubbles: true, cancelable: true, dataTransfer: window.dragData, clientX: ${x}, clientY: ${y} }))`);
  const before = await js(`return document.querySelectorAll('#timeline .timeline-clip, .clip-lane .timeline-clip').length`);
  await drag('dragstart', 200, 420, 'from');
  await drag('dragover', 700, 420, 'document.elementFromPoint(700, 420)');
  await wait(250);
  const card = await js(`const card = document.querySelector('.drag-card'); return card && !card.hidden && { name: card.querySelector('.timeline-label')?.textContent, width: card.offsetWidth, height: card.offsetHeight }`);
  check(card?.name, `the dragged card: ${JSON.stringify(card)}`);
  await shot('drag');
  const lane = await js(`const { left, top } = document.querySelector('.clip-lane').getBoundingClientRect(); return { x: Math.round(Math.max(left, 0) + 420), y: Math.round(top + 20) }`);
  for (let turn = 0; turn < 3; turn++) { await drag('dragover', lane.x + turn, lane.y, `document.elementFromPoint(${lane.x}, ${lane.y})`); await wait(150); }
  const landing = await js(`return { card: document.querySelector('.drag-card')?.hidden, name: document.querySelector('.timeline-clip.landing .timeline-label')?.textContent }`);
  check(landing.card === true && landing.name === card?.name, `over the timeline only the clip is left: ${JSON.stringify(landing)}`);
  await shot('over');
  await drag('drop', lane.x, lane.y, `document.elementFromPoint(${lane.x}, ${lane.y})`);
  await drag('dragend', lane.x, lane.y, 'from');
  await wait(500);
  check(!await js(`return document.querySelector('.drag-card')`) && await js(`return document.querySelectorAll('.clip-lane .timeline-clip').length`) > before - 1, 'the card is gone and the sticker is there');
  // The search shows where things are.
  const pointed = () => js(`const one = document.querySelector('.pointed'); return one && (one.id || one.dataset.card || one.dataset.library || one.dataset.kind || one.textContent.trim().slice(0, 30))`);
  for (const [words, home] of [['freeze', 'freeze'], ['vivid', 'filters:vivid'], ['split', 'split'], ['stickers', 'library-stickers']]) { const first = await run(words); let seen; for (let turn = 0; turn < 8 && !(seen = await pointed()); turn++) await wait(60); check(seen === home, `"${words}" (${first}) points at ${seen}`); if (words === 'freeze' || words === 'vivid') await shot(words); await wait(1900); }
  check(/Length.*Animation/.test(await type('animation length')), 'the length is found');
  key('Escape');
  assert.deepEqual(wrong, []);
};
