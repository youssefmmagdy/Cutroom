// The window with only the picture: the same picture as the preview, how far it is behind, what it costs, and that it closes again.
// Nothing of it comes onto the display. node scripts/look.cjs scripts/check-second-screen.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BrowserWindow, screen } = require('electron');
const { bigProject } = require('./check-speed.cjs');

module.exports = async ({ js, until, shot, wait, key, mouse, open, window, data, shots }) => {
  const made = bigProject({ clips: 12, name: 'Second' });
  made.position = 2.5;
  made.project.canvas = { mode: 'custom', width: 1080, height: 1920, background: '#203040' };
  Object.assign(made.project.tracks[0].clips[0], { out: 6, text: 'Second\nscreen' });
  const file = path.join(data, 'second.cutroom');
  fs.writeFileSync(file, JSON.stringify(made));
  await open(file);
  await wait(1500);
  const others = () => BrowserWindow.getAllWindows().filter((one) => one !== window && one.webContents.getURL().endsWith('second-screen.html'));
  const press = async () => { const [x, y] = JSON.parse(await js(`const box = document.getElementById('second-screen').getBoundingClientRect(); return JSON.stringify([box.x + box.width / 2, box.y + box.height / 2])`)); mouse('mouseMove', x, y); mouse('mouseDown', x, y); mouse('mouseUp', x, y); await wait(200); };
  assert.equal(others().length, 0);
  // One picture of the preview, painted anew each time, with and without the other window.
  const steps = () => js(`const gaps = []; const from = performance.now(); for (let turn = 0; turn < 40; turn++) { const start = performance.now(); document.getElementById('next-frame').click(); await new Promise(requestAnimationFrame); gaps.push(performance.now() - start); await new Promise((done) => setTimeout(done, 20)); } gaps.sort((a, b) => a - b); return gaps[20]`);
  const without = await steps();
  await press();
  for (let turn = 0; turn < 50 && !others().length; turn++) await wait(100);
  const [second] = others();
  assert.ok(second, 'no window came');
  const inside = (code) => second.webContents.executeJavaScript(code, true);
  for (let turn = 0; turn < 50 && await inside(`document.getElementById('second-frame').hidden`); turn++) await wait(100);
  const away = () => { const { x } = second.getBounds(); assert.ok(x < -5000 && screen.getAllDisplays().every(({ bounds }) => bounds.x > x + 3000), `the window stands at ${x}`); assert.equal(second.isFullScreen(), false); };
  away();
  second.setSize(720, 1000);
  await wait(400);
  const withIt = await steps();
  const cost = JSON.parse(await js(`const list = [...document.getElementById('second-screen').spent].sort((a, b) => a - b); return JSON.stringify([list[list.length >> 1], list[Math.floor(list.length * 0.95)], list.length, document.getElementById('second-screen').spent.map((time, at) => [at, Math.round(time)]).filter(([, time]) => time > 2).join(' ')])`));
  console.log(`a step without it ${without.toFixed(1)} ms, with it ${withIt.toFixed(1)} ms; the copy itself ${cost[0].toFixed(2)} ms in the middle, ${cost[1].toFixed(2)} ms at 95 %, of ${cost[2]}, slow ones: ${cost[3]}`);

  // The same picture, with the texts. The preview is compared without its handles, which the other window must not have.
  await js(`document.head.append(Object.assign(document.createElement('style'), { textContent: '#monitor-frame .picture-controls, #monitor-frame .motion-path, #monitor-frame .zoom-point { display: none !important; } #monitor-frame, #video { border-radius: 0 !important; }' }))`);
  assert.equal(await inside(`document.querySelectorAll('.picture-controls, .picture-box, svg.motion-path, button').length`), 0);
  const compare = async (name) => {
    const box = JSON.parse(await js(`const { x, y, width, height } = document.getElementById('monitor-frame').getBoundingClientRect(); return JSON.stringify({ x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) })`));
    const there = JSON.parse(await inside(`(() => { const { x, y, width, height } = document.getElementById('second-frame').getBoundingClientRect(); return JSON.stringify({ x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }); })()`));
    const pictures = [await window.webContents.capturePage(box), await second.webContents.capturePage(there)];
    fs.writeFileSync(path.join(shots, `${name}-preview.png`), pictures[0].toPNG());
    fs.writeFileSync(path.join(shots, `${name}-second.png`), pictures[1].toPNG());
    const [a, b] = pictures.map((picture) => picture.resize({ width: 108, height: 192, quality: 'best' }).toBitmap());
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
    return sum / a.length;
  };
  for (const [time, name] of [['0:01', 'text'], ['0:07', 'later']]) {
    await js(`document.getElementById('current-time').click()`);
    await wait(150);
    await js(`const field = document.querySelector('.monitor-time input'); field.value = '${time}'; field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await js(`document.activeElement?.blur()`);
    await wait(900);
    const off = await compare(name);
    console.log(`${name}: ${off.toFixed(2)} of 255 apart`);
    assert.ok(off < 4, `${name} is another picture`);
  }

  // While it plays: for how many pictures the two are not the same.
  key('Space');
  await wait(500);
  const behind = JSON.parse(await js(`const other = window.open('', 'second-screen'); const mine = document.getElementById('video'); const copy = other.document.getElementById('second-picture');
    const small = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: 12, height: 12 }).getContext('2d', { willReadFrequently: true })); let run = 0; let most = 0; let pictures = 0; let before; const apart = [];
    for (const end = performance.now() + 3000; performance.now() < end;) { await new Promise(requestAnimationFrame); const [a, b] = [mine, copy].map((canvas, index) => { small[index].drawImage(canvas, 0, 0, 12, 12); return small[index].getImageData(0, 0, 12, 12).data; }); const off = (one, two) => two ? one.reduce((sum, value, i) => sum + Math.abs(value - two[i]), 0) / one.length : 99; if (off(a, before) > 0.02) pictures++; before = a; const now = off(a, b); if (now) apart.push(now); run = now < 0.25 ? 0 : run + 1; most = Math.max(most, run); }
    apart.sort((a, b) => a - b); return JSON.stringify({ most, pictures, apart: [apart.length, apart[apart.length >> 1], apart.at(-1)] })`));
  console.log(`playing: ${behind.pictures} pictures in 3 s, at most ${behind.most} behind (${behind.apart})`);
  const played = JSON.parse(await js(`const list = document.getElementById('second-screen').spent.slice(-behindCount).sort((a, b) => a - b); return JSON.stringify([list.reduce((sum, one) => sum + one, 0) / list.length, list[list.length >> 1], list[Math.floor(list.length * 0.95)], document.getElementById('video').width])`.replace('behindCount', behind.pictures)));
  console.log(`playing at ${played[3]} pixels wide: a copy costs ${played.slice(0, 3).map((one) => one.toFixed(2)).join(', ')} ms (average, middle, 95 %)`);
  assert.ok(played[0] <= 2, 'too slow while it plays');
  assert.ok(behind.most <= 2 && behind.pictures > 10);
  assert.equal(await inside(`document.querySelectorAll('audio, video').length`), 0);
  // A font that the app has loaded itself is there too.
  await js(`const face = new FontFace('Check face', 'local("Georgia")'); await face.load(); document.fonts.add(face)`);
  await wait(300);
  assert.equal(await inside(`(() => { const wide = (font) => { const ruler = document.createElement('canvas').getContext('2d'); ruler.font = '40px ' + font; return ruler.measureText('Wimm mill').width; }; return wide('"Check face", monospace') !== wide('monospace') && wide('"Check face", monospace') === wide('Georgia'); })()`), true, 'the font is missing');
  // A key in the other window works in the editor.
  const playing = () => js(`return document.getElementById('play').getAttribute('aria-label')`);
  const was = await playing();
  second.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
  second.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
  await wait(400);
  assert.notEqual(await playing(), was);

  // Escape closes it, the button opens and closes it, and a display that goes away takes it along.
  away();
  const closed = async (how) => { for (let turn = 0; turn < 30 && others().length; turn++) await wait(100); assert.equal(others().length, 0, how); await until(`document.getElementById('second-screen').getAttribute('aria-pressed') === 'false'`); };
  second.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
  await closed('Escape');
  const again = async () => { await press(); for (let turn = 0; turn < 50 && !others().length; turn++) await wait(100); await wait(300); assert.equal(others().length, 1); assert.ok(others()[0].getBounds().x < -5000); };
  await again();
  await press();
  await closed('the button');
  await again();
  const { display } = JSON.parse(fs.readFileSync(path.join(data, 'second-screen.json'), 'utf8'));
  screen.emit('display-removed', {}, { id: display + 1 });
  assert.equal(others().length, 1);
  screen.emit('display-removed', {}, { id: display });
  await closed('the display');
  await shot('editor');
};
