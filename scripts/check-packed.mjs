// Uses a finished Cutroom the way a person does, unseen and unheard: opens the sample, puts a new transition and a new
// effect in, exports, and looks at the video. Run it for every release, in about a minute:
//   node scripts/check-packed.mjs "dist/<version>/win-unpacked/Cutroom.exe" [folder with the files of the translator for Arabic]
// The program runs on a desktop of its own (hidden-desktop.ps1) with its own data, so an open Cutroom is left alone.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = import.meta.dirname, exe = path.resolve(process.argv[2] ?? '');
const pictures = path.join(os.tmpdir(), 'cutroom-shots', 'packed');
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
if (!fs.existsSync(exe) || !exe.endsWith('.exe')) { console.log('Give the path of a finished Cutroom.exe.'); process.exit(1); }

const data = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'cutroom-packed-')), temp = path.join(data, 'temp'), made = path.join(data, 'made.mp4');
fs.mkdirSync(temp); fs.mkdirSync(pictures, { recursive: true });
const translator = process.argv[3];
if (translator) fs.cpSync(path.join(translator, 'translate'), path.join(data, 'downloads', 'translate'), { recursive: true });
const port = 9400 + Math.floor(Math.random() * 400);
const words = [`--remote-debugging-port=${port}`, '--mute-audio', `--user-data-dir=${data}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-renderer-backgrounding'];
const starter = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, 'hidden-desktop.ps1'), '-Exe', exe, '-Words', words.join(' '), '-Seconds', '150', '-SaveAs', made],
  { windowsHide: true, env: { ...process.env, CUTROOM_PIPE: `cutroom-packed-${process.pid}`, TEMP: temp, TMP: temp } });
const over = new Promise((done) => starter.on('exit', done));
let told = '', failed = 0;
for (const stream of [starter.stdout, starter.stderr]) stream.on('data', (part) => { told += part; });
const check = (good, text) => { if (!good) failed++; console.log(good ? '  ok' : '  WRONG', text); };

// The window, over its debugging port.
let page;
for (const end = Date.now() + 40000; Date.now() < end && !page; await wait(300)) {
  try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(({ type, url }) => type === 'page' && url.endsWith('index.html')); } catch {}
}
const errors = [], waiting = new Map(); let turn = 0, socket;
const send = (method, params = {}) => new Promise((done) => { waiting.set(++turn, done); socket.send(JSON.stringify({ id: turn, method, params })); });
const js = async (code) => {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
  if (exceptionDetails) throw Error((exceptionDetails.exception?.description ?? exceptionDetails.text).split('\n')[0] + ' in ' + code.slice(0, 80));
  return result.value;
};
const until = async (code, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(200)) if (await js(`return ${code}`)) return;
  throw Error(`never came: ${code}`);
};
const picture = async (name) => fs.writeFileSync(path.join(pictures, `${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));

async function use() {
  if (!page) throw Error(`no window. ${told}`);
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, stop) => { socket.addEventListener('open', done); socket.addEventListener('error', stop); });
  socket.addEventListener('message', ({ data: text }) => {
    const { id, result, method, params } = JSON.parse(text);
    if (id) { waiting.get(id)?.(result ?? {}); waiting.delete(id); }
    else if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    else if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(`${params.entry.text} ${params.entry.url ?? ''}`);
  });
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await until(`document.getElementById('status-text')?.textContent !== 'Opening editor…'`); await wait(400);
  const graphics = await js(`const gl = document.createElement('canvas').getContext('webgl2'), names = gl?.getExtension('WEBGL_debug_renderer_info'); return gl ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)) : ''`);
  check(graphics && !/SwiftShader|Basic Render/.test(graphics), `the graphics card draws: ${graphics.slice(0, 80) || 'nothing'}`);
  await js(`document.querySelector('[data-home="sample"]').click()`); await until(`document.querySelectorAll('.timeline-clip').length === 3`);

  // Every card that can be seen has its picture.
  for (const list of ['transitions', 'effects']) {
    await js(`document.querySelector('[data-library="${list}"]').click()`);
    const missing = `[...document.querySelectorAll('.look-card canvas, .look-card img')].filter((one) => {
      const box = one.getBoundingClientRect(); if (!box.width || !one.parentElement.closest('.look-card').contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))) return false;
      if (one.tagName === 'IMG') return !one.naturalWidth;
      if (!one.width) return true;
      const small = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d'); small.drawImage(one, 0, 0, 8, 8);
      return !small.getImageData(0, 0, 8, 8).data.some((value, at) => at % 4 < 3 && value > 12); }).length`;
    await until(`!(${missing}) && document.querySelector('.look-card')`, 20000).then(() => check(true, `the cards of ${list} have pictures`), () => check(false, `the cards of ${list} have pictures`));
    await js(`const cards = [...document.querySelectorAll('.look-card')].filter((one) => one.offsetParent), card = cards[${list === 'effects' ? 70 : 60}]; (card.querySelector('button') ?? card).click()`); await wait(700);
  }
  check(await js(`return document.querySelectorAll('.timeline-clip').length === 4`), 'the new effect is on the timeline');

  // What depends on how the program is packed: FFmpeg makes the moving sea, newer sounds are stored as Opus, the translator runs beside the window.
  check(await js(`const image = new Image(); image.src = '/sea/headland-loop.jpg'; await image.decode(); return image.naturalWidth > 2000`), 'the sea under the cards moves');
  const near = await js(`return (await window.cutroom.sound('thunder-near')).duration`);
  check(near > 3, `a newer sound is there, ${near} s long`);
  if (translator) {
    const text = await js(`return (await window.cutroom.translate('run', { way: 'offline', from: 'en', to: 'ar', lines: [{ text: 'The weather is nice today', start: 0, end: 2 }] })).texts[0]`);
    check(/الطقس|الجو/.test(text), `the translator works without internet: ${text}`);
    const egyptian = await js(`return (await window.cutroom.translate('run', { way: 'offline', from: 'ar', to: 'en', lines: [{ text: 'بلاش تضيع وقتك على كلام فاضي', start: 0, end: 2 }] })).texts[0]`);
    check(/waste your time/i.test(egyptian), `and understands Egyptian Arabic: ${egyptian}`);
  }

  await js(`[...document.querySelectorAll('button')].find((one) => one.textContent.trim() === 'Export video' && one.offsetParent).click()`); await wait(900); await picture('export');
  const from = Date.now();
  await js(`[...document.querySelectorAll('dialog[open] button, .export-panel button')].find((one) => /^Save /.test(one.textContent.trim()) && one.offsetParent && !one.disabled).click()`);
  await until(`[...document.querySelectorAll('button')].some((one) => one.offsetParent && one.textContent.trim() === 'Export finished')`, 90000);
  await wait(500); await picture('after');
  check(fs.existsSync(made), `the video is where it was saved, after ${Math.round((Date.now() - from) / 1000)} s${fs.existsSync(made) ? '' : `. ${told.trim()}`}`);
  if (!fs.existsSync(made)) return;
  const tool = (name, options) => { const { stdout, stderr } = spawnSync(path.join(path.dirname(exe), 'resources/ffmpeg', name), options, { encoding: 'utf8', windowsHide: true }); return `${stdout}${stderr}`; };
  const streams = tool('ffprobe.exe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,duration', '-of', 'compact=p=0', made]).trim().replaceAll(/\r?\n/g, ', ');
  check(/h264\|width=1920\|height=1080\|duration=26\.0/.test(streams) && /aac\|duration=2[56]\./.test(streams), streams);
  const loud = Number(/max_volume: (-?[\d.]+)/.exec(tool('ffmpeg.exe', ['-hide_banner', '-nostats', '-i', made, '-vn', '-af', 'volumedetect', '-f', 'null', '-']))?.[1]);
  check(loud > -20 && loud <= 0, `its sound is heard, ${loud} dB at most`);
  tool('ffmpeg.exe', ['-y', '-v', 'error', '-ss', '11.2', '-i', made, '-vf', 'fps=5,scale=420:-2,tile=4x3', '-frames:v', '1', path.join(pictures, 'video.png')]);
}

try { await use(); } catch (error) { check(false, error.message); if (socket) await picture('failed').catch(() => {}); }
check(!errors.length, `no errors in the window${errors.length ? `: ${errors.slice(0, 5).join(' | ').slice(0, 700)}` : ''}`);
const pid = /pid (\d+)/.exec(told)?.[1];
if (pid) spawnSync('taskkill', ['/pid', pid, '/t', '/f'], { windowsHide: true });
await over; await wait(500);
fs.rmSync(data, { recursive: true, force: true, maxRetries: 6, retryDelay: 400 });
console.log(`${failed ? `${failed} wrong` : 'all good'}, pictures in ${pictures}`);
process.exit(failed ? 1 : 0);
