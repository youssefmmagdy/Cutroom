// Records only a window of its own, with a drawn camera and made-up sounds, and measures the files. Nothing of the real screen, camera
// or microphone is used. node scripts/look.cjs scripts/check-recorder.cjs [part=main|rescue|full]
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { BrowserWindow, desktopCapturer, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ffmpeg = path.join(__dirname, '../vendor/ffmpeg/ffmpeg.exe');
const beat = 1000;
// White for a tenth of a second at the start of every second of the clock, and a number that changes with every picture.
const stagePage = `<body style="margin:0;background:#123"><canvas id=c width=1280 height=720></canvas><script>
  const g = c.getContext('2d'); let n = 0;
  const draw = () => { const now = Date.now(); g.fillStyle = now % ${beat} < 100 ? '#fff' : '#103050'; g.fillRect(0, 0, 1280, 720);
    for (let bit = 0; bit < 20; bit++) { g.fillStyle = now >> bit & 1 ? '#fff' : '#000'; g.fillRect(bit * 64, 0, 64, 90); } g.fillStyle = '#f33'; g.fillRect((n++ * 7) % 1280, 700, 20, 20); };
  setInterval(draw, 8);
</script>`;
// The devices of the page: a camera that flashes and a sound that beeps at the same moments as the window.
const standIns = `
  const sound = new AudioContext({ sampleRate: 48000 });
  await sound.resume();
  const beeps = () => {
    const tone = new OscillatorNode(sound, { frequency: 1000 });
    const gate = new GainNode(sound, { gain: 0 });
    const out = new MediaStreamAudioDestinationNode(sound, { channelCount: 1 });
    tone.connect(gate).connect(out);
    tone.start();
    let next = Math.ceil(Date.now() / ${beat}) * ${beat};
    setInterval(() => { while (next < Date.now() + 500) { const at = sound.currentTime + (next - Date.now()) / 1000; if (at > sound.currentTime) { gate.gain.setValueAtTime(0.5, at); gate.gain.setValueAtTime(0, at + 0.1); } next += ${beat}; } }, 100);
    return out.stream.getAudioTracks()[0];
  };
  const camera = () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
    const g = canvas.getContext('2d');
    let n = 0;
    setInterval(() => { g.fillStyle = Date.now() % ${beat} < 100 ? '#fff' : '#302010'; g.fillRect(0, 0, 640, 360); { const now = Date.now(); for (let bit = 0; bit < 20; bit++) { g.fillStyle = now >> bit & 1 ? '#fff' : '#000'; g.fillRect(bit * 32, 0, 32, 45); } } g.fillStyle = '#3f3'; g.fillRect((n++ * 5) % 640, 340, 20, 20); }, 8);
    return canvas.captureStream(30);
  };
  // What the worker counted.
  const Plain = Worker;
  window.Worker = class extends Plain { constructor(...all) { super(...all); this.addEventListener('message', ({ data }) => { if (data.type === 'stopped') window.recorderReport = data; }); } };
  const devices = navigator.mediaDevices;
  const show = window.show = devices.getDisplayMedia.bind(devices);
  devices.getDisplayMedia = async (wish) => { const stream = await show({ ...wish, audio: false }); if (wish.audio) stream.addTrack(beeps()); return stream; };
  devices.getUserMedia = async (wish) => wish.video ? camera() : new MediaStream([beeps()]);
`;

const decode = (file, ...how) => execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', file, ...how, '-'], { maxBuffer: 1e9, windowsHide: true });
function pictures(file, fps) {
  const gray = decode(file, '-vf', 'scale=2:2:flags=area,format=gray', '-fps_mode', 'passthrough', '-f', 'rawvideo');
  const light = Array.from({ length: gray.length / 4 }, (_, index) => gray[index * 4]);
  const text = execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'info', '-skip_frame', 'nokey', '-i', file, '-vf', 'showinfo', '-f', 'null', '-'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] , encoding: 'utf8' });
  return { count: light.length, flashes: light.flatMap((value, index) => index && value > 150 && light[index - 1] <= 150 ? [index / fps] : []), text };
}
function keyTimes(file) {
  const { spawnSync } = require('node:child_process');
  const { stderr } = spawnSync(ffmpeg, ['-hide_banner', '-skip_frame', 'nokey', '-i', file, '-fps_mode', 'passthrough', '-vf', 'showinfo', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true });
  return { keys: [...stderr.matchAll(/pts_time:([\d.]+)/g)].map(([, time]) => Number(time)), about: stderr.match(/Video: .*/)?.[0], length: stderr.match(/Duration: (\S+),/)?.[1] };
}
function beepsOf(file) {
  const data = decode(file, '-ac', '1', '-ar', '48000', '-f', 's16le');
  const found = [];
  for (let index = 0, quiet = 1e9; index < data.length / 2; index++) { if (Math.abs(data.readInt16LE(index * 2)) > 1500) { if (quiet > 9600) found.push(index / 48000); quiet = 0; } else quiet++; }
  return { found, length: data.length / 2 / 48000 };
}
// Every picture carries the time when it was drawn, as twenty black and white fields. The beeps say which moment of the recording was
// which time of the clock. The answer is how much later than its sound each picture is shown.
function lateness(file, fps, starts) {
  const raw = decode(file, '-vf', 'crop=iw:ih/16:0:ih/32,scale=20:1:flags=area,format=gray', '-fps_mode', 'passthrough', '-f', 'rawvideo');
  const all = Array.from({ length: raw.length / 20 }, (_, index) => {
    const drawn = Array.from({ length: 20 }, (_, bit) => raw[index * 20 + bit] > 127 ? 2 ** bit : 0).reduce((sum, value) => sum + value, 0);
    const late = starts.map((start) => { const value = (start + index / fps * 1000 - drawn) % 2 ** 20; return value > 2 ** 19 ? value - 2 ** 20 : value < -(2 ** 19) ? value + 2 ** 20 : value; });
    return late.reduce((best, value) => Math.abs(value) < Math.abs(best) ? value : best);
  }).sort((a, b) => a - b);
  const at = (part) => Math.round(all[Math.min(all.length - 1, Math.floor(all.length * part))]);
  return { least: at(0), low: at(0.05), middle: at(0.5), high: at(0.95), most: at(1) };
}
const apart = (from, to) => from.map((time) => to.reduce((best, other) => Math.abs(other - time) < Math.abs(best) ? other - time : best, 9)).filter((value) => Math.abs(value) < 0.45);
const ms = (values) => values.map((value) => Math.round(value * 1000));

module.exports = async ({ app, window, js, until, shot, wait, data, options, taken }) => {
  const part = options.part ?? 'main';
  const folder = path.join(data, 'recordings', 'screen');
  const click = (selector) => js(`const one = document.querySelector(${JSON.stringify(selector)}); if (!one || one.disabled || !one.checkVisibility()) throw new Error('Cannot be clicked: ' + ${JSON.stringify(selector)}); one.click()`);
  const refused = (code) => js(`return navigator.mediaDevices.${code}.then((stream) => { stream.getTracks().forEach((track) => track.stop()); return 'allowed'; }, (error) => error.name)`);

  if (part === 'rest') {
    await until(`document.getElementById('record-rest')?.open`);
    await shot('rest');
    await click('#record-rest [value=rescue]');
    await until(`document.querySelectorAll('.timeline-clip').length >= 4`, 30000);
    const [name] = fs.readdirSync(folder);
    const files = Object.fromEntries(fs.readdirSync(path.join(folder, name)).map((file) => [file.split(' ')[0].toLowerCase(), path.join(folder, name, file)]));
    const lengths = [pictures(files.screen, 60).count / 60, pictures(files.camera, 30).count / 30, beepsOf(files.microphone).length, beepsOf(files.computer).length];
    console.log('rescued seconds of about 6', lengths.map((one) => one.toFixed(2)).join(' '));
    assert.ok(lengths.every((length) => length > 4 && length < 7));
    return;
  }
  assert.notEqual(await refused('getUserMedia({ video: true })'), 'allowed', 'the camera is refused while the recorder is closed');
  assert.notEqual(await refused('getUserMedia({ video: true, audio: true })'), 'allowed');
  assert.notEqual(await refused('getDisplayMedia({ video: true })'), 'allowed', 'the screen is refused while the recorder is closed');
  assert.equal(await refused('getUserMedia({ audio: true })'), 'allowed', 'the voice-over still works');

  const stage = new BrowserWindow({ width: 1280, height: 720, useContentSize: true, frame: false, show: false, title: 'Stage of the test', webPreferences: { backgroundThrottling: false } });
  await stage.loadURL(`data:text/html,${encodeURIComponent(stagePage)}`);
  stage.showInactive();
  await wait(500);
  const id = stage.getMediaSourceId();
  const empty = { isEmpty: () => true };
  // One window that is really there, and a screen and a window that are only names.
  desktopCapturer.getSources = async () => [{ id: 'screen:1:0', name: 'Screen 1', display_id: '1', thumbnail: empty }, { id, frame: options.windows ? undefined : stage.webContents.mainFrame, name: 'Stage of the test', display_id: '', thumbnail: await stage.webContents.capturePage() }, { id: 'window:9:0', name: 'Another window with a rather long name that does not fit', display_id: '', thumbnail: empty }];
  // The pointer walks a known way: it rests, goes to the upper left at 3 s, and to the lower right at 9 s.
  let pointer = () => [0.5, 0.5];
  const box = { x: 0, y: 0, width: 1280, height: 720 };
  const { scaleFactor } = screen.getPrimaryDisplay();
  screen.getAllDisplays = () => [{ id: 1, scaleFactor, size: { width: 1280, height: 720 }, bounds: box, workArea: box }];
  screen.getCursorScreenPoint = () => { const [x, y] = pointer(); return { x: Math.round(x * 1280), y: Math.round(y * 720) }; };

  // The own windows are never offered.
  const home = await js(`return document.body.classList.contains('at-home')`);
  assert.ok(home);
  await shot('home');
  await click('[data-home=record]');
  await until(`document.querySelectorAll('.record-source').length === 3`);
  await click('button[data-mode=window]');
  await until(`document.querySelectorAll('.record-source:not([hidden])').length === 2`);
  if (part === 'main') {
    await until(`document.getElementById('record-mic').value`);
    await js(`document.getElementById('record-camera-on').click()`);
    await until(`document.getElementById('record-live').videoWidth > 0`);
    await wait(500);
    await shot('choose');
    await click('button[data-mode=camera]');
    await wait(400);
    await shot('only-camera');
    await click('button[data-mode=window]');
  }
  const stands = `${standIns} window.standsIn = true;`;
  await js(stands);
  if (part !== 'main') await js(`const box = document.getElementById('record-camera-on'); if (!box.checked) box.click(); const count = document.getElementById('record-countdown'); if (count.checked) count.click();`);
  if (options.fps) await click(`[data-fps="${options.fps}"]`);
  await js(`document.querySelector('.record-source[data-id="${id}"]').click()`);
  await click('[data-record=start]');
  await js(`new MutationObserver(() => { const { textContent } = document.getElementById('toast'); if (textContent) console.warn('TOAST ' + textContent); }).observe(document.getElementById('toast'), { childList: true, subtree: true, characterData: true })`);
  let bar;
  for (let turn = 0; !bar && turn < 80; turn++) { await wait(100); bar = BrowserWindow.getAllWindows().find((one) => one.webContents.getURL().endsWith('record-bar.html')); }
  assert.ok(bar, 'the bar is there');
  const inBar = (code) => bar.webContents.executeJavaScript(code, true);
  const phase = async (wanted) => { for (let turn = 0; turn < 150; turn++) { if (await inBar(`document.body.dataset.phase`) === wanted) return; await wait(60); } throw new Error(`The bar never showed ${wanted}`); };
  const barShot = async (name) => { const file = path.join(options.shots, `${name}.png`); fs.writeFileSync(file, (await bar.webContents.capturePage()).toPNG()); console.log('picture', file); };
  if (part === 'main') { await phase('countdown'); assert.ok(BrowserWindow.getAllWindows().every((one) => !one.isVisible() || one.getPosition()[0] < -5000), 'nothing shows on the screen'); await barShot('bar-countdown'); }
  await phase('running');
  const begun = Date.now();
  const closed = bar.webContents;
  closed.once('destroyed', () => console.log('the bar closed after', Date.now() - begun));

  if (part === 'rescue') {
    await wait(6000);
    // The program is stopped in the middle, as in a crash.
    process.kill(process.pid, 'SIGKILL');
  }
  if (part === 'full') {
    await wait(2500);
    require('node:fs/promises').statfs = async () => ({ bavail: 10, bsize: 4096 });
    await until(`document.querySelectorAll('.timeline-clip').length >= 3`, 20000);
    await until(`document.getElementById('record-next')?.open`);
    const words = await js(`return document.querySelector('#record-next p').textContent`);
    await click('#record-next [value=edit]');
    assert.match(words, /almost full/);
    await shot('full');
    return;
  }

  let away = 0;
  pointer = () => { const time = (Date.now() - begun) / 1000 - away; return time < 3 ? [0.5, 0.5] : time < 6.5 ? [0.2, 0.25] : time < 9 ? [0.3 + (time % 1) * 0.6, 0.5] : [0.8, 0.75]; };
  await wait(4600);
  await barShot('bar-running');
  await inBar(`document.getElementById('pause').click()`);
  await phase('paused');
  await barShot('bar-paused');
  const pausedAt = Date.now();
  await wait(1370);
  await inBar(`document.getElementById('pause').click()`);
  await phase('running');
  away = (Date.now() - pausedAt) / 1000;
  await wait(8000);
  assert.ok(taken.has('Control+F9'), 'the key is taken while recording');
  taken.get('Control+F9')();
  await until(`document.querySelectorAll('.timeline-clip').length >= 4`, 30000);
  await until(`document.getElementById('record-next')?.open`);
  await click('#record-next [value=edit]');
  assert.ok(!taken.has('Control+F9'), 'the key is free again');
  assert.equal(BrowserWindow.getAllWindows().length, 2, 'the bar is gone');
  assert.notEqual(await js(`return show({ video: true }).then(() => 'allowed', (error) => error.name)`).catch(() => 'refused'), 'allowed', 'the screen is refused again');
  await until(`document.getElementById('zoom-ideas').open`);
  await wait(1500);
  await shot('zooms');
  const [name] = fs.readdirSync(folder);
  const files = Object.fromEntries(fs.readdirSync(path.join(folder, name)).map((file) => [file.split(' ')[0].toLowerCase(), path.join(folder, name, file)]));
  const fps = Number(options.fps) || 60;
  const seen = { screen: pictures(files.screen, fps), camera: pictures(files.camera, 30) };
  const heard = { microphone: beepsOf(files.microphone), computer: beepsOf(files.computer) };
  const about = { screen: keyTimes(files.screen), camera: keyTimes(files.camera) };
  console.log('files', fs.readdirSync(path.join(folder, name)).map((file) => `${file} ${Math.round(fs.statSync(path.join(folder, name, file)).size / 1000)} kB`).join(', '));
  console.log('screen', seen.screen.count, about.screen.about, about.screen.length, 'camera', seen.camera.count, about.camera.length, 'sounds', heard.microphone.length, heard.computer.length);
  console.log('seen', ms(seen.screen.flashes).join(' '), '| camera', ms(seen.camera.flashes).join(' '), '| heard', ms(heard.microphone.found).join(' '));
  const offsets = { camera: apart(seen.screen.flashes, seen.camera.flashes), microphone: apart(seen.screen.flashes, heard.microphone.found), computer: apart(seen.screen.flashes, heard.computer.found) };
  for (const [what, values] of Object.entries(offsets)) console.log('milliseconds after the screen:', what, ms(values).join(' '));
  // Which time of the clock the recording began, before the pause and after it.
  const startOf = (from, until, extra) => { const all = heard.microphone.found.filter((time) => time > from && time < until).map((time) => Math.round((begun + extra + time * 1000) / beat) * beat - time * 1000).sort((a, b) => a - b); return all[Math.floor(all.length / 2)]; };
  const starts = [startOf(0.1, 4.4, 0), startOf(5, 99, away * 1000)];
  const late = { screen: lateness(files.screen, fps, starts), camera: lateness(files.camera, 30, starts) };
  for (const [what, values] of Object.entries(late)) console.log('milliseconds later than its sound:', what, JSON.stringify(values));
  console.log('report', JSON.stringify(await js(`return window.recorderReport ?? null`)));
  for (const { keys } of Object.values(about)) keys.reduce((before, key) => { assert.ok(key - before <= 1.001, `a key picture each second: ${keys}`); return key; }, 0);
  const length = seen.screen.count / fps;
  assert.ok(length > 12 && length < 14.5, `the length ${length}`);
  for (const other of [seen.camera.count / 30, heard.microphone.length, heard.computer.length]) assert.ok(Math.abs(other - length) < 0.06, `${other} is as long as ${length}`);
  for (const [what, values] of Object.entries(offsets)) { assert.ok(values.length >= 10, what); }
  for (const [what, { low, middle, high }] of Object.entries(late)) assert.ok(low >= -34 && high <= 34 && Math.abs(middle) <= 25, `${what}: ${JSON.stringify(late[what])}`);

  // The suggested zooms: one for each place, at the right time.
  const spots = await js(`return [...document.querySelectorAll('.zoom-list li strong')].map((one) => one.textContent)`);
  console.log('zooms', spots.join(', '));
  assert.equal(spots.length, 2);
  await click('[data-zoom=add]');
  await wait(600);
  await shot('landed');
  const saved = () => { const [file] = fs.readdirSync(path.join(data, 'projects')).filter((one) => one.endsWith('.cutroom')); return JSON.parse(fs.readFileSync(path.join(data, 'projects', file), 'utf8')).project; };
  const rows = (project) => project.tracks.map(({ kind, clips }) => `${kind} ${clips.length}`).join(', ');
  for (let turn = 0; turn < 30 && rows(saved()) !== 'video 1, effect 2, video 1, audio 1, audio 1'; turn++) await wait(300);
  assert.equal(rows(saved()), 'video 1, effect 2, video 1, audio 1, audio 1', 'the camera lies above the zooms, the screen below them');
  const [first, second] = saved().tracks[1].clips;
  console.log('first zoom', JSON.stringify(first), JSON.stringify(second.zoom));
  assert.ok(first.start > 2.3 && first.start < 3.2 && first.zoom.x < 0.2 && second.zoom.x > 0.8, 'at the right time and place');
  // One step of undo takes all of them back, and the list opens again from the clip.
  await click('#undo');
  await wait(1500);
  assert.equal(rows(saved()), 'video 1, video 1, audio 1, audio 1');
  assert.equal(saved().itemInfo[saved().tracks[1].clips[0].assetId].spots.length, 2);
  // The list opens again with a right-click on the clip of the screen, and what is switched off is left away.
  await js(`const one = document.querySelector('.timeline-clip[data-clip="${saved().tracks[1].clips[0].id}"]'); const { left, top } = one.getBoundingClientRect(); one.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: left + 40, clientY: top + 30 }))`);
  await wait(300);
  await js(`const item = [...document.querySelectorAll('[role=menuitem]')].find((one) => one.textContent.startsWith('Suggested zooms')); if (!item) throw new Error('The menu does not offer the zooms'); item.click()`);
  await until(`document.getElementById('zoom-ideas').open`);
  await js(`document.querySelectorAll('.zoom-list input')[1].click()`);
  assert.equal(await js(`return document.querySelector('[data-zoom=add]').textContent`), 'Add 1 zoom');
  await click('[data-zoom=add]');
  for (let turn = 0; turn < 20 && rows(saved()) !== 'video 1, effect 1, video 1, audio 1, audio 1'; turn++) await wait(300);
  assert.equal(rows(saved()), 'video 1, effect 1, video 1, audio 1, audio 1');
};
