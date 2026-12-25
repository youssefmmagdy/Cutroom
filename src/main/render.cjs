// Turns a project into an MP4 or a still. A hidden page draws the frames with the preview's own code;
// FFmpeg decodes the sources, mixes the sound and packs the result.
const { BrowserWindow } = require('electron');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { readyFaces } = require('./people.cjs');
const { base, ffmpeg, inputs, limiter, mixAudio, progressReader, run, silentAudio } = require('./media.cjs');
const { audioStems, canvasSize, cleanCurve, defaultCanvas, evaluate, speedPieces } = require('../renderer/project-model.js');

const origin = 'cutroom://editor/';
const even = (number) => Math.max(2, Math.round(number / 2) * 2);
const jobs = new Map();

function resolution([canvasWidth, canvasHeight], size) {
  const ratio = canvasWidth / canvasHeight;
  // A number is the longest side.
  if (Number.isFinite(size)) return [canvasWidth, canvasHeight].map((side) => even(side * size / Math.max(canvasWidth, canvasHeight)));
  if (size === 'source') return [even(canvasWidth), even(canvasHeight)];
  const height = size === '1080' ? 1080 : 720;
  return ratio >= 1 ? [Math.min(height * 4, even(height * ratio)), height] : [height, Math.min(height * 4, even(height / ratio))];
}

async function hiddenPage(file, width = 800, height = 600) {
  const window = new BrowserWindow({ show: false, width, height, transparent: true, frame: false,
    webPreferences: { offscreen: { deviceScaleFactor: 1 }, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  await window.loadURL(origin + file);
  return window;
}

const ask = (window, call, value) => window.webContents.executeJavaScript(`window.${call}(${JSON.stringify(value)})`);

// One page draws the text of every export. Requests take turns, because it shows one text at a time.
let textPage;
let textQueue = Promise.resolve();
async function openTextPage() {
  const window = await hiddenPage('text-page.html');
  window.webContents.debugger.attach('1.3');
  await window.webContents.debugger.sendCommand('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  return { window, size: '' };
}

function drawText(request, call = 'drawText') {
  const work = textQueue.then(async () => {
    textPage ??= openTextPage();
    const page = await textPage;
    const tools = page.window.webContents.debugger;
    const { width, height } = request;
    if (page.size !== `${width}x${height}`) {
      await tools.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      page.size = `${width}x${height}`;
    }
    const box = await ask(page.window, call, request);
    if (!box) return { box };
    const clip = { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 };
    const { data } = await tools.sendCommand('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip });
    return { box, png: Buffer.from(data, 'base64') };
  });
  textQueue = work.catch(() => { textPage = undefined; });
  return work;
}

async function closePages() {
  const page = await textPage?.catch(() => null);
  textPage = undefined;
  if (page && !page.window.isDestroyed()) page.window.destroy();
  for (const job of jobs.values()) job.stop(new Error('Cutroom is closing.'));
}

// Raw frames of one clip at the project's frame rate. Windows decodes large files on the graphics chip and Intel
// graphics shrink them. QuickSync's own decoder is not used here: it lands a few frames early after a seek.
async function* decode(job, asset, settings) {
  // At the very end, or after it in a transition, the last frame stands still. The sound of a file can be longer than
  // its picture, so when nothing is left there, the frames a little earlier are used.
  const last = Math.max(0, asset.duration - 1.5 / (asset.fps || settings.fps));
  for (const time of [...(settings.time < last ? [settings.time] : []), last, ...[0.25, 1, 4].map((back) => Math.max(0, asset.duration - back))]) {
    let any = false;
    for await (const chunk of decodeFrom(job, asset, { ...settings, time })) { any = true; yield chunk; }
    if (any || job.stopped) return;
  }
}

// The moment of each source frame on a speed curve, as an expression for FFmpeg.
function curveTimes(curve, from, to) {
  const pieces = speedPieces({ curve }, from, Math.max(to, from + 0.001));
  let before = 0;
  const parts = pieces.map((piece) => {
    const local = `(ld(0)-${piece.from.toFixed(6)})`;
    const time = Math.abs(piece.change) < 0.000001 ? `${local}/${piece.speed.toFixed(9)}`
      : `log(max(1e-6,1+${local}*${(piece.change / piece.speed).toFixed(9)}))/${piece.change.toFixed(9)}`;
    const text = `${before.toFixed(9)}+${time}`;
    before += piece.length;
    return text;
  });
  const chosen = parts.slice(0, -1).reduceRight((rest, part, index) => `if(lt(ld(0),${pieces[index].to.toFixed(6)}),${part},${rest})`, parts.at(-1));
  return `st(0,${from.toFixed(6)}+(PTS-STARTPTS)*TB);(${chosen})/TB`;
}

async function* decodeFrom(job, asset, { w, h, count, fps, speed, curve, time, format }) {
  const timing = [curve ? `setpts='${curveTimes(curve, time, asset.duration)}'` : `setpts=(PTS-STARTPTS)/${speed}`, `fps=${fps}:start_time=0`,
    'tpad=stop_mode=clone:stop_duration=3600'];
  const matrix = asset.matrix ? `in_color_matrix=${asset.matrix}:` : '';
  const pixels = format === 'RGBA' ? 'format=rgba' : 'format=nv12';
  const scale = `scale=${w}:${h}:flags=bicubic:${format === 'RGBA' ? matrix.slice(0, -1) || 'eval=init' : `${matrix}out_color_matrix=bt709:out_range=tv`}`;
  const output = ['-an', '-frames:v', String(count), '-f', 'rawvideo', 'pipe:1'];
  const software = [...inputs, ...(asset.decoder ? ['-c:v', asset.decoder] : []), '-ss', time.toFixed(6), '-i', asset.file, '-map', `0:${asset.videoIndex}`,
    '-vf', [...timing, scale, pixels].join(','), ...output];
  const hardware = ['-hwaccel', 'd3d11va', '-hwaccel_output_format', 'd3d11', ...software.slice(0, software.indexOf('-vf')),
    '-vf', ['hwmap=derive_device=qsv', 'format=qsv', `vpp_qsv=w=${w}:h=${h}:scale_mode=hq`, 'hwdownload', 'format=nv12', ...timing].join(','), ...output];
  const attempts = asset.accelerated && job.hardware && w < asset.width && format === 'NV12' ? [hardware, software] : [software];
  for (const [index, args] of attempts.entries()) {
    const child = spawn(ffmpeg, [...base, ...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    job.children.add(child);
    let errors = '';
    let started = false;
    child.stderr.on('data', (data) => { errors = (errors + data).slice(-2000); });
    const closed = new Promise((resolve) => { child.once('error', () => resolve(-1)); child.once('close', resolve); });
    try {
      for await (const chunk of child.stdout) { started = true; yield chunk; }
      const code = await closed;
      if (code === 0 || job.stopped) return;
      if (started || index === attempts.length - 1) throw new Error(`${asset.name} could not be read. ${errors.trim().split('\n').at(-1) ?? ''}`);
      job.hardware = false;
    } finally {
      child.kill();
      job.children.delete(child);
    }
  }
}

const failed = (error) => new Response(error.message, { status: 500 });

// Answers the requests that the hidden export page makes for its own running job.
async function serveRender(request) {
  const { pathname, searchParams } = new URL(request.url);
  const [, , id, action, name] = pathname.split('/');
  const job = jobs.get(id);
  if (!job) return new Response(null, { status: 404 });
  try {
    if (action === 'out' && request.method === 'POST') {
      const data = Buffer.from(await request.arrayBuffer());
      if (data.length) await job.file.write(data);
      job.advance(Number(searchParams.get('frame')));
      return new Response('ok');
    }
    if (action === 'text' && request.method === 'POST') {
      const { box, png } = await drawText(await request.json());
      return new Response(png ?? null, { headers: { 'x-text-box': JSON.stringify(box) } });
    }
    const asset = job.assets.get(name ?? searchParams.get('asset'));
    if (!asset) return new Response(null, { status: 404 });
    if (action === 'image') return new Response(await fs.readFile(asset.file));
    if (action === 'video') {
      const number = (key, low, high) => {
        const value = Number(searchParams.get(key));
        if (!Number.isFinite(value) || value < low || value > high) throw new Error('Invalid export request.');
        return value;
      };
      const frames = decode(job, asset, { w: number('w', 2, 8192), h: number('h', 2, 8192), count: number('count', 1, 1e8), fps: number('fps', 1, 120),
        speed: number('speed', 0.01, 100), curve: searchParams.has('curve') ? cleanCurve(JSON.parse(searchParams.get('curve'))) : undefined, time: number('time', 0, 1e7), format: searchParams.get('format') === 'RGBA' ? 'RGBA' : 'NV12' });
      // The page drops a clip as soon as it leaves the screen, sometimes while its next piece is on the way.
      let dropped = false;
      return new Response(new ReadableStream({
        async pull(controller) {
          try {
            const { done, value } = await frames.next();
            if (dropped) return;
            if (done) controller.close();
            else controller.enqueue(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
          } catch (error) {
            if (dropped) return;
            job.stop(error);
            controller.error(error);
          }
        },
        cancel() { dropped = true; return frames.return(); }
      }));
    }
  } catch (error) { return failed(error); }
  return new Response(null, { status: 404 });
}

// Runs one call in a fresh hidden page and cleans up after it, whatever happens.
async function inPage(call, { project, assets, output, signal, advance = () => {}, ...settings }) {
  const id = randomUUID();
  const file = await fs.open(output, 'w');
  let window;
  let stop;
  const stopped = new Promise((_, reject) => { stop = reject; });
  stopped.catch(() => {});
  const job = { assets, file, advance, children: new Set(), hardware: true, stopped: false, stop };
  const cancel = () => stop(new Error('Operation cancelled.'));
  signal?.addEventListener('abort', cancel, { once: true });
  jobs.set(id, job);
  try {
    if (signal?.aborted) cancel();
    window = await Promise.race([hiddenPage('export-page.html'), stopped]);
    window.webContents.once('render-process-gone', () => stop(new Error('The graphics driver stopped the export. Try again.')));
    const list = [...assets].map(([id, { name, kind, duration, width, height, fps, transparent }]) =>
      ({ id, name, kind, duration, width, height, fps, transparent }));
    await Promise.race([ask(window, call, { ...settings, job: id, project, assetList: list }), stopped]);
  } finally {
    job.stopped = true;
    jobs.delete(id);
    signal?.removeEventListener('abort', cancel);
    for (const child of job.children) child.kill();
    if (window && !window.isDestroyed()) window.destroy();
    await file.close();
  }
}

function sceneOf(project, assets, size, fps) {
  const canvas = canvasSize(project, assets);
  const [width, height] = resolution(canvas, size);
  const { duration, entries } = evaluate(project);
  const { tracks, transitions, captions = [], captionStyle, captionLayout, captionAppearance } = project;
  const { background } = project.canvas ?? defaultCanvas;
  const used = new Set(entries.map(({ clip }) => clip.assetId));
  return { width, height, frames: Math.max(1, Math.round(duration * fps)),
    assets: new Map([...assets].filter(([id]) => used.has(id))),
    project: { tracks, transitions, captions, captionStyle, captionLayout, captionAppearance, background, width: canvas[0], height: canvas[1] } };
}

async function loudness(file, filters, signal) {
  let report = '';
  await run(ffmpeg, ['-hide_banner', '-nostdin', '-i', file, '-af', [...filters, 'ebur128=framelog=quiet'].join(','), '-f', 'null', '-'],
    { signal, onDiagnostic: (data) => { report = (report + data).slice(-4000); } });
  return Number(/I:\s+(-?[\d.]+) LUFS/.exec(report.slice(report.lastIndexOf('Integrated loudness')))?.[1]);
}

// One steady gain and a peak limiter, so quiet moments stay quiet.
async function loudnessFilters(file, target, signal) {
  const peaks = 'alimiter=limit=0.82:attack=3:release=80:level=0:latency=1';
  const measured = await loudness(file, [], signal);
  if (!Number.isFinite(measured) || measured < -50) return [limiter];
  let gain = Math.min(30, target - measured);
  // The limiter takes a little loudness away, so measure with it and make up for that.
  for (let pass = 0; pass < 2; pass++) {
    const missing = target - await loudness(file, [`volume=${gain.toFixed(2)}dB`, peaks], signal);
    if (!Number.isFinite(missing) || Math.abs(missing) < 0.2) break;
    gain = Math.min(30, gain + Math.min(6, missing));
  }
  return [`volume=${gain.toFixed(2)}dB`, peaks];
}

// Bits for each pixel of each frame.
const bitDensity = { high: 0.24, standard: 0.13, small: 0.055 };

async function renderMovie({ assets, size, fps, quality, loudnessTarget, destination, signal, advance, ...wanted }) {
  const project = await readyFaces(wanted, assets, signal);
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-export-'));
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}.mp4`);
  const scene = sceneOf(project, assets, size, fps);
  const { width, height, frames } = scene;
  const length = frames / fps;
  const video = path.join(staging, 'video.h264');
  const stems = audioStems(evaluate(project).entries, assets);
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) cancel();
  try {
    async function sound() {
      const mixed = await mixAudio({ stems, assets, staging, duration: length, signal: stop.signal, advance() {} });
      return { mixed, filters: mixed && (loudnessTarget ? await loudnessFilters(mixed, loudnessTarget, stop.signal) : [limiter]) };
    }
    const picture = inPage('renderVideo', { ...scene, output: video, fps, first: 0, last: frames, signal: stop.signal,
      bitrate: Math.round(width * height * fps * (bitDensity[quality] ?? bitDensity.standard)),
      advance: (frame) => advance(Math.min(1, frame / frames) * 0.95) });
    const [{ mixed, filters }] = await Promise.all([sound(), picture].map((work) => work.catch((error) => { cancel(); throw error; })));
    await run(ffmpeg, [...base, '-fflags', '+genpts', '-r', String(fps), '-f', 'h264', '-i', video,
      ...(mixed ? ['-i', mixed] : silentAudio(length)), '-map', '0:v:0', '-map', '1:a:0', ...(mixed ? ['-af', filters.join(',')] : []),
      '-c:v', 'copy', '-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0',
      '-c:a', 'aac', '-ar', '48000', '-b:a', '192k', '-movflags', '+faststart', '-progress', 'pipe:1', output], {
      signal, onOutput: progressReader((time) => advance(0.95 + Math.min(1, time / length) * 0.04))
    });
    if (signal?.aborted) throw new Error('Operation cancelled.');
    await fs.rename(output, destination);
    advance(1);
  } finally {
    signal?.removeEventListener('abort', cancel);
    await Promise.allSettled([fs.rm(staging, { recursive: true, force: true }), fs.rm(output, { force: true })]);
  }
}

// One frame of the finished picture, exactly as the export draws it.
async function renderStill({ assets, time, size = 'source', fps = 30, quality = 0.95, destination, signal, ...wanted }) {
  const project = await readyFaces(wanted, assets, signal);
  const scene = sceneOf(project, assets, size, fps);
  const first = Math.max(0, Math.min(scene.frames - 1, Math.floor(time * fps + 0.0001)));
  const temporary = path.join(path.dirname(destination), `.cutroom-${randomUUID()}.tmp`);
  try {
    await inPage('renderPicture', { ...scene, output: temporary, fps, first, signal, quality, type: /\.png$/i.test(destination) ? 'image/png' : 'image/jpeg' });
    await fs.rename(temporary, destination);
  } finally { await fs.rm(temporary, { force: true }).catch(() => {}); }
}

// Draws an SVG as a transparent PNG. As an image it can run no scripts and load no files.
const renderGraphic = async (request) => (await drawText(request, 'drawGraphic')).png;

module.exports = { closePages, renderGraphic, renderMovie, renderStill, serveRender };
