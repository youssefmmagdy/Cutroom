// The other controls of the recorder, with a camera that plays a file and Chromium's made-up microphone: only the camera, discard, a
// window that closes in the middle, and stop while it still counts down.
// node scripts/look.cjs scripts/check-recorder-controls.cjs camera=<file.mjpeg>
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { BrowserWindow, desktopCapturer } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// When something fails, the window says why.
module.exports = async (tools) => {
  try { await steps(tools); } catch (error) {
    console.log('THE WINDOW', JSON.stringify(await tools.js(`return { camera: document.getElementById('record-camera-trouble').textContent, microphone: document.getElementById('record-mic-trouble').textContent, cameras: [...document.getElementById('record-cameras').options].map((one) => one.text + ' ' + one.value.slice(0, 5)), open: document.getElementById('record-dialog').open, mode: document.getElementById('record-dialog').dataset.mode, live: String(document.getElementById('record-live').srcObject?.active), again: await navigator.mediaDevices.getUserMedia({ video: true }).then(() => 'opens', (reason) => reason.name) }`)));
    throw error;
  }
};
async function steps({ js, until, shot, wait, data, shots, taken }) {
  const folder = path.join(data, 'recordings', 'screen');
  const click = (selector) => js(`const one = document.querySelector(${JSON.stringify(selector)}); if (!one || one.disabled || !one.checkVisibility()) throw new Error('Cannot be clicked: ' + ${JSON.stringify(selector)}); one.click()`);
  const check = (id, on) => js(`const box = document.getElementById('${id}'); if (box.checked !== ${on}) box.click();`);
  const barThere = () => BrowserWindow.getAllWindows().find((one) => one.webContents.getURL().endsWith('record-bar.html'));
  const phase = async (wanted) => { for (let turn = 0; turn < 200; turn++, await wait(60)) { const bar = barThere(); if (bar && await bar.webContents.executeJavaScript('document.body.dataset.phase').catch(() => '') === wanted) return bar; } throw new Error(`The bar never showed ${wanted}`); };
  const gone = async () => { for (let turn = 0; turn < 100 && barThere(); turn++) await wait(60); assert.ok(!barThere(), 'the bar is gone'); assert.ok(!taken.has('Control+F9'), 'the key is free'); };
  const recordings = () => fs.existsSync(folder) ? fs.readdirSync(folder) : [];
  const clips = () => js(`return document.querySelectorAll('.timeline-clip').length`);
  const told = () => js(`return document.getElementById('toast').textContent`);

  const stage = new BrowserWindow({ width: 1000, height: 701, useContentSize: true, frame: false, show: false, webPreferences: { backgroundThrottling: false } });
  await stage.loadURL('data:text/html,<body style="background:%23253">');
  stage.showInactive();
  const empty = { isEmpty: () => true };
  let there = [{ id: 'window:7:0', frame: stage.webContents.mainFrame, name: 'A window', display_id: '', thumbnail: empty }];
  desktopCapturer.getSources = async () => there;

  await js(`new MutationObserver(() => { const { textContent } = document.getElementById('toast'); if (textContent) console.warn('TOAST ' + textContent); }).observe(document.getElementById('toast'), { childList: true, subtree: true, characterData: true })`);

  // Only the camera, thrown away again. The first click on Discard only asks.
  await click('[data-home=record]');
  await click('button[data-mode=camera]');
  await check('record-countdown', false);
  await until(`!document.querySelector('[data-record=start]').disabled && document.getElementById('record-mic').value`);
  await click('[data-record=start]');
  let bar = await phase('running');
  await wait(1500);
  assert.equal(recordings().length, 1);
  await bar.webContents.executeJavaScript(`document.getElementById('discard').click()`);
  await wait(300);
  assert.equal(await bar.webContents.executeJavaScript(`document.getElementById('discard').textContent`), 'Really?');
  assert.ok(barThere());
  await bar.webContents.executeJavaScript(`document.getElementById('discard').click()`).catch(() => {});
  await gone();
  await wait(300);
  assert.deepEqual(recordings(), []);
  assert.ok(await js(`return document.body.classList.contains('at-home')`), 'no project was made');

  // Stop while it still counts: nothing was recorded.
  await click('[data-home=record]');
  assert.equal(await js(`return document.querySelector('button[data-mode=camera]').getAttribute('aria-pressed')`), 'true', 'the last choice is remembered');
  await check('record-countdown', true);
  await until(`!document.querySelector('[data-record=start]').disabled`);
  await click('[data-record=start]');
  await phase('countdown');
  taken.get('Control+F9')();
  await gone();
  assert.deepEqual(recordings(), []);

  // Only the camera, kept: one full picture and its sound in a new project.
  await click('[data-home=record]');
  await check('record-countdown', false);
  await until(`!document.querySelector('[data-record=start]').disabled && document.getElementById('record-mic').value`);
  await click('[data-record=start]');
  bar = await phase('running');
  // After a moment only a small button is left at the right end. A click brings the card back, and it stays while it is paused.
  const press = (id) => bar.webContents.executeJavaScript(`document.getElementById('${id}').click()`);
  const wide = async (wanted) => { for (let turn = 0; turn < 120 && bar.getBounds().width !== wanted; turn++) await wait(60); assert.equal(bar.getBounds().width, wanted); await wait(250); };
  const right = () => { const { x, width } = bar.getBounds(); return x + width; };
  const picture = async (name) => fs.writeFileSync(path.join(shots, `${name}.png`), (await bar.webContents.capturePage()).toPNG());
  const edge = right();
  await picture('card');
  await wide(40);
  assert.ok(Math.abs(right() - edge) <= 2, 'the button lies where the card ended');
  await picture('button');
  await press('open');
  await wide(462);
  await press('pause');
  await wait(3600);
  assert.equal(bar.getBounds().width, 462, 'the card stays while it is paused');
  await picture('paused');
  bar.emit('will-move');
  await press('pause');
  await wait(3600);
  assert.equal(bar.getBounds().width, 462, 'the card stays in the hand that moves it');
  bar.emit('moved');
  await wide(40);
  assert.ok(Math.abs(right() - edge) <= 2, 'and it comes back to the same place');
  await press('stop').catch(() => {});
  await until(`document.querySelectorAll('.timeline-clip').length === 2`);
  await gone();
  // What to do with it is a question. "Edit it" leaves everything as it is.
  await until(`document.getElementById('record-next')?.open`);
  await shot('question');
  assert.equal(await js(`return document.activeElement.value`), 'edit');
  await click('#record-next [value=edit]');
  assert.ok(!await js(`return document.querySelector('dialog[open]')?.id`), 'nothing else is asked');

  // No window is there; then one, which is closed in the middle. What was recorded until then follows the first clips.
  there = [];
  await click('#record-screen');
  await click('button[data-mode=window]');
  await until(`!document.getElementById('record-empty').hidden`);
  assert.ok(await js(`return document.querySelector('[data-record=start]').disabled`));
  await shot('nothing-there');
  there = [{ id: 'window:7:0', frame: stage.webContents.mainFrame, name: 'A window', display_id: '', thumbnail: empty }];
  await click('[data-record=again]');
  await until(`document.querySelector('.record-source:not([hidden])')`);
  await check('record-sound', false);
  await check('record-camera-on', true);
  await until(`document.getElementById('record-live').videoWidth > 0`);
  await click('[data-record=start]');
  await phase('running');
  await wait(2500);
  stage.destroy();
  await until(`document.querySelectorAll('.timeline-clip').length === 5`);
  await gone();
  await until(`document.getElementById('record-next')?.open`);
  assert.match(await js(`return document.querySelector('#record-next p').textContent`), /window that was recorded was closed/);
  // "Save as a video" makes one file of this recording alone, with its picture and its sound.
  await click('#record-next [value=save]');
  await until(`document.getElementById('export-dialog').open`);
  assert.match(await js(`return document.getElementById('export-name').textContent`), /Only the recording/);
  await shot('save');
  await click('#export-submit');
  let video;
  for (let turn = 0; turn < 240 && !(video && /^Saved/.test(await told())); turn++) { await wait(250); video = fs.readdirSync(data).find((one) => /^Recording \d{4}-\d\d-\d\d .*\.mp4$/.test(one)); }
  assert.ok(video, 'the recording was saved');
  const { streams, format } = JSON.parse(execFileSync(path.join(__dirname, '..', 'vendor', 'ffmpeg', 'ffprobe.exe'), ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path.join(data, video)], { encoding: 'utf8', windowsHide: true }));
  assert.deepEqual(streams.map((one) => one.codec_type).sort(), ['audio', 'video']);
  assert.ok(format.duration > 1.5 && format.duration < 5, `only this recording is in the file: ${format.duration} s`);
  console.log('saved', video, format.duration, 's');
  const [file] = fs.readdirSync(path.join(data, 'projects')).filter((one) => one.endsWith('.cutroom'));
  await wait(2500);
  const { project } = JSON.parse(fs.readFileSync(path.join(data, 'projects', file), 'utf8'));
  const main = project.tracks.find(({ clips: all }) => all.length === 2 && all.every(({ start }) => start === undefined));
  assert.ok(main, 'both pictures lie on the main row');
  assert.equal(new Set(project.tracks.flatMap((track) => track.clips).map(({ take }) => take)).size, 2);
  assert.equal(await clips(), 5);
  await shot('two-recordings');
}
