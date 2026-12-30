// Works in the hidden app like a person, goes back and forward through the list of past edits, and compares the saved project each
// time. `part=memory` measures what 200 steps cost with 160 clips. node scripts/look.cjs scripts/check-past-edits.cjs [part=memory]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bigProject } = require('./check-speed.cjs');

module.exports = async ({ js, until, shot, wait, key, mouse, open, window, data, options }) => {
  const memory = options.part === 'memory';
  const file = path.join(data, 'past.cutroom');
  fs.writeFileSync(file, JSON.stringify({ ...bigProject({ clips: memory ? 160 : 12, name: 'Past' }), position: 3 }));
  await open(file);
  await wait(900);
  const rows = async () => JSON.parse(await js(`return JSON.stringify([...document.querySelectorAll('.edit-row')].map((row) => [Number(row.dataset.by), row.querySelector('span').textContent]))`));
  if (memory) {
    window.webContents.debugger.attach();
    const heap = async () => { for (let turn = 0; turn < 3; turn++) await window.webContents.debugger.sendCommand('HeapProfiler.collectGarbage'); return (await window.webContents.debugger.sendCommand('Runtime.getHeapUsage')).usedSize / 1e6; };
    const press = async (count) => { for (let turn = 0; turn < count; turn++) { key('v'); if (turn % 10 === 9) await wait(60); } await until(`!document.getElementById('undo').disabled`); await wait(1500); };
    key('a', ['control']);
    await press(6);
    const sizes = [await heap()];
    for (const count of [94, 100, 100]) { await press(count); sizes.push(await heap()); }
    const time = await js(`const from = performance.now(); document.getElementById('edits-open').click(); document.getElementById('edit-list').offsetHeight; return performance.now() - from`);
    const list = await rows();
    const back = await js(`const from = performance.now(); document.querySelector('.edit-row[data-by="-150"]').click(); return performance.now() - from`);
    const listed = await heap();
    console.log(`memory with 6, 100, 200 and 300 edits of all items: ${sizes.map((size) => size.toFixed(1)).join(', ')} MB, with the open list ${listed.toFixed(1)}; ${list.length} rows in ${time.toFixed(0)} ms, 150 steps back in ${back.toFixed(0)} ms`);
    assert.equal(list.length, 201);
    return;
  }

  // What is on the disk is the project, without the place of the playhead.
  const saved = async () => { await wait(60); await until(`document.getElementById('project-status').textContent === 'Saved'`); return JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8')).project); };
  const click = async (selector) => { const [x, y] = JSON.parse(await js(`const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return JSON.stringify([box.left + Math.min(box.width / 2, 60), box.top + box.height / 2])`)); mouse('mouseMove', x, y); mouse('mouseDown', x, y); mouse('mouseUp', x, y); await wait(150); };
  // Once written by the app itself, so that the file is as the app writes it.
  key('m');
  await wait(300);
  await saved();
  key('z', ['control']);
  await wait(300);
  const states = [await saved()];
  const done = async (act) => { await act(); const now = await saved(); assert.notEqual(now, states.at(-1), `edit ${states.length} changed nothing`); states.push(now); };
  await click('#edits-open');
  await click('#edits-close');
  await done(() => key('s'));
  await done(() => key('m'));
  await done(() => key('v'));
  await done(() => key('d', ['control']));
  await done(() => key('Delete'));
  await done(() => js(`document.querySelector('[data-library=captions]').click(); [...document.querySelectorAll('.library-card')].find((card) => card.textContent.includes('Appearance')).click(); document.getElementById('caption-text-mode').click(); document.querySelector('#caption-list button').click(); document.getElementById('caption-text').focus()`)
    .then(async () => { for (const letter of 'So ') { await window.webContents.insertText(letter); await wait(40); } }));
  await js(`document.activeElement.blur()`);
  key('h', ['control', 'shift']);
  await wait(200);
  const list = await rows();
  console.log(list.map(([by, name]) => `${by} ${name}`).join(' | '));
  assert.equal(list.length, states.length);
  assert.deepEqual(list.map(([by]) => by), states.map((_, index) => 0 - index));
  await shot('list');
  // To any point and forward again, in one step each, and always exactly the same project.
  for (const to of [3, 5, 0, 6, 1, 2, 6]) {
    const now = await js(`return Number(document.querySelector('.edit-row[aria-current]').dataset.index)`);
    await click(`.edit-row[data-by="${to - (states.length - 1 - now)}"]`);
    assert.equal(await saved(), states[to], `state ${to}`);
  }
  await click('.edit-row[data-by="-4"]');
  assert.deepEqual((await rows()).map(([, name]) => name), list.map(([, name]) => name));
  await shot('back');

  // Keep this state, by hand.
  await click('#keep-open');
  await window.webContents.insertText("Before the client's changes");
  await shot('keep');
  await click('#keep-save');
  await until(`document.getElementById('keep-field').hidden`);
  // New work drops what was taken back.
  await click('#edits-close');
  key('m');
  await saved();
  key('h', ['control', 'shift']);
  await wait(200);
  const after = await rows();
  assert.equal(after.length, 4);
  assert.equal(after.filter(([by]) => by > 0).length, 0);
  key('Escape');
  await js(`document.querySelector('[data-project=versions]').click()`);
  await until(`document.getElementById('versions-dialog').open`);
  await shot('versions');
  assert.equal(await js(`return document.querySelector('#versions-list li strong').textContent`), "Before the client's changes");
  await js(`document.querySelector('#versions-list li button').click()`);
  await until(`document.getElementById('project-name').textContent.includes('client')`);
  const made = fs.readdirSync(data, { recursive: true }).filter((name) => name.endsWith('.cutroom') && JSON.parse(fs.readFileSync(path.join(data, name), 'utf8')).project.name === "Past (Before the client's changes)");
  assert.equal(made.length, 1);
  const { name, ...kept } = JSON.parse(fs.readFileSync(path.join(data, made[0]), 'utf8')).project;
  const { name: old, ...wanted } = JSON.parse(states[2]);
  assert.deepEqual(kept, wanted);
  console.log('opened', name);
};
