// Turns a project into an MP4 or a still. A hidden page draws the frames with the preview's own code;
// FFmpeg decodes the sources, mixes the sound and packs the result.
const { BrowserWindow } = require('electron');
const { spawn } = require('./helpers.cjs');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { feed, readyFaces } = require('./people.cjs');
const { base, ffmpeg, inputs, limiter, mixAudio, progressReader, run, silentAudio, toSdr } = require('./media.cjs');
const { audioStems, canvasSize, cleanCurve, clipLength, defaultCanvas, evaluate, exportSize, speedPieces, videoBitrate } = require('../renderer/project-model.js');

const { addTracks, captionSets, writeBeside } = require('./caption-files.cjs');
const { av1Encoder, packToSize, renderRaw } = require('./export-formats.cjs');
const { renderParts } = require('./sound-parts.cjs');
const { exportKinds } = require('../renderer/export-kinds.js');
const { megabyte, sizePlan } = require('../renderer/file-size.js');

const origin = 'cutroom://editor/';
const jobs = new Map();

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
    // The parts of a text that move alone lie beside each other, which can need more room than the picture has.
    if (box.pieces && (box.width > width || box.height > height)) {
      page.size = '';
      await tools.sendCommand('Emulation.setDeviceMetricsOverride', { width: Math.max(width, box.width), height: Math.max(height, box.height), deviceScaleFactor: 1, mobile: false });
    }
    const clip = { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 };
    const { data } = await tools.sendCommand('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip });
    if (box.by) { box.x += box.by.x; box.y += box.by.y; box.centerX += box.by.x; box.centerY += box.by.y; }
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
  const scale = asset.hdr ? [`scale=${w}:${h}:flags=bicubic`, ...toSdr(asset)].join(',') : `scale=${w}:${h}:flags=bicubic:${format === 'RGBA' ? matrix.slice(0, -1) || 'eval=init' : `${matrix}out_color_matrix=bt709:out_range=tv`}`;
  const output = ['-an', '-frames:v', String(count), '-f', 'rawvideo', 'pipe:1'];
  const software = [...inputs, ...(asset.decoder ? ['-c:v', asset.decoder] : []), '-ss', time.toFixed(6), '-i', asset.file, '-map', `0:${asset.videoIndex}`,
    '-vf', [...timing, scale, pixels].join(','), ...output];
  const hardware = ['-hwaccel', 'd3d11va', '-hwaccel_output_format', 'd3d11', ...software.slice(0, software.indexOf('-vf')),
    '-vf', ['hwmap=derive_device=qsv', 'format=qsv', `vpp_qsv=w=${w}:h=${h}:scale_mode=hq`, 'hwdownload', 'format=nv12', ...timing].join(','), ...output];
  const attempts = asset.accelerated && job.hardware && w <= asset.width && format === 'NV12' ? [hardware, software] : [software];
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
      return new Response(png ?? null, { headers: { 'x-text-box': JSON.stringify(box, (_, value) => typeof value === 'number' ? Math.round(value * 1e5) / 1e5 : value) } });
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
// What the page draws goes into the file `output`, or to `write` piece by piece.
async function inPage(call, { project, assets, output, write, signal, advance = () => {}, ...settings }) {
  const id = randomUUID();
  const file = write ? { write, async close() {} } : await fs.open(output, 'w');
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
    const list = [...assets].map(([id, { name, kind, duration, width, height, fps, transparent, moving }]) =>
      ({ id, name, kind, duration, width, height, fps, transparent, moving }));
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

// With a `length` the picture lasts at least that long, down to its last frame.
function sceneOf(project, assets, size, fps, length) {
  const canvas = canvasSize(project, assets);
  const [width, height] = exportSize(canvas, size);
  const { duration, entries } = evaluate(project);
  const { tracks, transitions, captions = [], captionStyle, captionLayout, captionAppearance, captionShow } = project;
  const { background } = project.canvas ?? defaultCanvas;
  const used = new Set(entries.map(({ clip }) => clip.assetId));
  return { width, height, frames: Math.max(1, length ? Math.ceil(length * fps - 0.001) : Math.round(duration * fps)),
    assets: new Map([...assets].filter(([id]) => used.has(id))),
    project: { tracks, transitions, captions, captionStyle, captionLayout, captionAppearance, captionShow, background, width: canvas[0], height: canvas[1] } };
}

async function loudness(file, filters, signal) { return (await loudnessReport(file, filters, signal)).loudness; }
// With `peaks` also the highest moment between two samples, in dB, and how far quiet and loud parts lie apart.
async function loudnessReport(file, filters, signal, peaks) {
  let report = '';
  await run(ffmpeg, ['-hide_banner', '-nostdin', '-i', file, '-af', [...filters, `ebur128=framelog=quiet${peaks ? ':peak=true' : ''}`].join(','), '-f', 'null', '-'],
    { signal, onDiagnostic: (data) => { report = (report + data).slice(-4000); } });
  const end = report.slice(report.lastIndexOf('Integrated loudness'));
  const number = (pattern) => Number(pattern.exec(end)?.[1]);
  return { loudness: number(/I:\s+(-?[\d.]+) LUFS/), range: number(/LRA:\s+(-?[\d.]+) LU/), peak: number(/Peak:\s+(-?[\d.]+) dBFS/) };
}

// The limiter counts samples, and the sound between two of them can go a little higher. This much is left for that, in dB.
const between = 1.7237 - 1;
const peakFilter = (limit) => `alimiter=limit=${limit}:attack=3:release=80:level=0:latency=1`;
// The filters for a goal of the project. With a peak limit of its own the highest moment is measured, and the limiter set lower if it has to be.
async function finishing(file, { loudnessTarget, peakLimit }, signal) {
  const sample = peakLimit === undefined ? undefined : 10 ** ((peakLimit - between) / 20);
  const make = async (limit) => loudnessTarget ? loudnessFilters(file, loudnessTarget, signal, limit && peakFilter(limit.toFixed(4)))
    : { filters: [limit ? peakFilter(limit.toFixed(4)) : limiter], gain: 0, ...(limit && { measured: await loudness(file, [], signal) }) };
  let made = await make(sample);
  for (let turn = 0, limit = sample; limit && turn < 2; turn++) {
    const { peak } = await loudnessReport(file, made.filters, signal, true);
    if (!(peak > peakLimit)) break;
    limit *= 10 ** ((peakLimit - peak - 0.1) / 20);
    made = await make(limit);
  }
  return made;
}

// One steady gain and a peak limiter, so quiet moments stay quiet.
async function loudnessFilters(file, target, signal, peaks = peakFilter(0.82)) {
  const measured = await loudness(file, [], signal);
  if (!Number.isFinite(measured) || measured < -50) return { filters: [peaks === peakFilter(0.82) ? limiter : peaks], measured: Number.isFinite(measured) ? measured : null, gain: 0 };
  let gain = Math.min(30, target - measured);
  // The limiter takes a little loudness away, so measure with it and make up for that.
  for (let pass = 0; pass < 2; pass++) {
    const missing = target - await loudness(file, [`volume=${gain.toFixed(2)}dB`, peaks], signal);
    if (!Number.isFinite(missing) || Math.abs(missing) < 0.2) break;
    gain = Math.min(30, gain + Math.min(6, missing));
  }
  return { filters: [`volume=${gain.toFixed(2)}dB`, peaks], measured, gain };
}

// The range is a part of the timeline, in seconds. The frames of a partial export are the same ones as in the whole video.
function frameRange(range, frames, fps) {
  const first = range ? Math.max(0, Math.min(frames - 1, Math.round(range.from * fps))) : 0;
  const last = range ? Math.max(first + 1, Math.min(frames, Math.round(range.to * fps))) : frames;
  return { first, last };
}

// The sound of the timeline as one file, with the filters that bring it to its level. Nothing when it is silent.
async function soundOf({ project, assets, staging, duration, from, length, loudnessTarget, peakLimit, signal, advance = () => {} }) {
  const stems = audioStems(evaluate(project).entries, assets, project.transitions).filter((clip) => clip.start < from + length && clip.start + clipLength(clip) > from);
  let mixed = await mixAudio({ stems, assets, staging, duration, signal, advance });
  if (!mixed) return {};
  if (from || length < duration - 0.0005) {
    const part = path.join(staging, 'part.wav');
    await run(ffmpeg, [...base, '-ss', from.toFixed(6), '-t', length.toFixed(6), '-i', mixed, '-c:a', 'pcm_f32le', '-rf64', 'auto', part], { signal });
    mixed = part;
  }
  return { mixed, ...await finishing(mixed, { loudnessTarget, peakLimit }, signal) };
}

// Simple, untouched source footage can keep its original video packets. The sound still follows the normal compound mix.
async function renderCompoundCopy({ project, assets, fps, part, destination, signal, advance, sequence, codec }) {
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-compound-'));
  const list = path.join(staging, 'files.txt');
  const video = path.join(staging, 'video.mkv');
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}.mp4`);
  const frames = Math.max(1, Math.ceil(part * fps - 0.001));
  const length = frames / fps;
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) cancel();
  try {
    const quote = (file) => `'${file.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`;
    await fs.writeFile(list, `ffconcat version 1.0\n${sequence.map(({ file }) => `file ${quote(file)}`).join('\n')}\n`);
    const fail = (error) => { stop.abort(); throw error; };
    const sound = soundOf({ project, assets, staging, duration: length, from: 0, length, signal: stop.signal,
      advance: (progress) => advance(progress * 0.2) }).catch(fail);
    const picture = run(ffmpeg, [...base, '-f', 'concat', '-safe', '0', '-i', list, '-map', '0:v:0', '-an', '-c:v', 'copy',
      '-bsf:v', `${codec}_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0`,
      '-map_metadata', '-1', '-map_metadata:s', '-1', '-map_chapters', '-1', '-f', 'matroska', '-progress', 'pipe:1', video],
    { signal: stop.signal, onOutput: progressReader((time) => advance(0.2 + Math.min(1, time / length) * 0.65)) }).catch(fail);
    const [{ mixed, filters }] = await Promise.all([sound, picture]);
    const audio = mixed ? ['-i', mixed] : [];
    await run(ffmpeg, [...base, '-i', video, ...audio, '-map', '0:v:0', ...(mixed ? ['-map', '1:a:0', '-af', filters.join(',')] : []),
      '-c:v', 'copy', ...(codec === 'hevc' ? ['-tag:v', 'hvc1'] : []), ...(mixed ? ['-c:a', 'aac', '-ar', '48000', '-b:a', '320k'] : []),
      '-map_metadata', '-1', '-map_metadata:s', '-1', '-map_chapters', '-1', '-movflags', '+faststart', '-progress', 'pipe:1', output],
    { signal, onOutput: progressReader((time) => advance(0.85 + Math.min(1, time / length) * 0.14)) });
    await fs.rename(output, destination);
    advance(1);
  } finally {
    signal?.removeEventListener('abort', cancel);
    await Promise.allSettled([fs.rm(staging, { recursive: true, force: true }), fs.rm(output, { force: true })]);
  }
}

// How loud the timeline is, and how much louder or quieter the export makes it. The preview uses the same gain.
async function measureSound({ assets, loudnessTarget, peakLimit, signal, ...project }) {
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-export-'));
  const { duration } = evaluate(project);
  try {
    const { mixed, filters, measured = null, gain = 0 } = await soundOf({ project, assets, staging, duration, from: 0, length: duration, loudnessTarget, peakLimit, signal });
    // `after` is the finished sound: its loudness, its range and its highest peak.
    return { sound: Boolean(mixed), measured: measured ?? null, gain, ...(mixed && { after: await loudnessReport(mixed, filters, signal, true) }) };
  } finally { await fs.rm(staging, { recursive: true, force: true }).catch(() => {}); }
}

const soundFormats = { wav: ['-c:a', 'pcm_s24le', '-rf64', 'auto'], mp3: ['-c:a', 'libmp3lame', '-b:a', '320k', '-id3v2_version', '3'] };

// Only the sound of the timeline, for a podcast or another program.
async function renderSound({ assets, format, fps = 30, range, loudnessTarget, peakLimit, part, destination, signal, advance, ...project }) {
  if (!Object.hasOwn(soundFormats, format)) throw new Error('Choose WAV or MP3.');
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-export-'));
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}.${format}`);
  const frames = Math.max(1, part ? Math.ceil(part * fps - 0.001) : Math.round(evaluate(project).duration * fps));
  const { first, last } = frameRange(range, frames, fps);
  try {
    const { mixed, filters } = await soundOf({ project, assets, staging, duration: frames / fps, from: first / fps, length: (last - first) / fps, loudnessTarget, peakLimit, signal,
      advance: (part) => advance(part * 0.8) });
    if (!mixed) throw new Error('There is no sound in this part of the timeline.');
    await run(ffmpeg, [...base, '-i', mixed, '-af', [...filters, 'aresample=48000'].join(','), ...soundFormats[format], output], { signal });
    await fs.rename(output, destination);
    advance(1);
  } finally { await Promise.allSettled([fs.rm(staging, { recursive: true, force: true }), fs.rm(output, { force: true })]); }
}

// The page's own encoder makes HEVC in few sizes, so FFmpeg turns a nearly perfect H.264 file into it, on the graphics chip where it can.
const hevcEncoders = [['hevc_qsv', '-preset', 'medium'], ['hevc_nvenc', '-preset', 'p5'], ['hevc_amf', '-quality', 'quality'], ['libx265', '-preset', 'fast', '-x265-params', 'log-level=error']];

// A GIF has 256 colors. First the ones this film needs most are found, then it is drawn with them.
async function writeGif({ video, fps, staging, output, packing }) {
  const palette = path.join(staging, 'palette.png');
  const film = [...base, '-r', String(fps), '-f', 'h264', '-i', video];
  const colors = '[0:v]scale=in_color_matrix=bt709:in_range=tv,format=bgra';
  await run(ffmpeg, [...film, '-filter_complex', `${colors},palettegen`, '-update', '1', '-frames:v', '1', palette], { signal: packing.signal });
  await run(ffmpeg, [...film, '-i', palette, '-filter_complex', `${colors}[film];[film][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
    '-loop', '0', '-progress', 'pipe:1', output], packing);
}

// With a `part`, its length in seconds, the file is made to be edited further: nearly without loss, and without silence for a sound.
// `limit` is the largest size in MB, `review` what stands over the picture of a review copy, and `captionMode` can be 'track' or 'files'.
async function renderMovie({ assets, size: wantedSize, fps, quality, format: kind = 'mp4', flavor, limit, review, captionMode, range, loudnessTarget, peakLimit, part, destination, signal, advance, ...wanted }) {
  if (Object.hasOwn(soundFormats, kind)) return renderSound({ ...wanted, assets, format: kind, fps, range, loudnessTarget, peakLimit, part, destination, signal, advance });
  if (kind === 'parts') return renderParts({ project: wanted, assets, fps, range, loudnessTarget, peakLimit, destination, signal, advance }, { frameRange, soundOf });
  const words = ['track', 'files'].includes(captionMode);
  const project = await readyFaces(words ? { ...wanted, captions: [] } : wanted, assets, signal);
  const setsOf = (time) => words ? captionSets(wanted, time) : [];
  if (exportKinds[kind].raw) {
    // The tracks go in with a copy, so the file is only given its name when they are there.
    const track = captionMode === 'track' ? path.join(path.dirname(destination), `.cutroom-${randomUUID()}.mov`) : undefined;
    const replace = await fs.access(destination).then(() => true, () => false);
    try {
      const time = await renderRaw({ assets, project, size: wantedSize, fps, format: kind, flavor, range, loudnessTarget, peakLimit, destination: track ?? destination, signal, advance }, { inPage, sceneOf, frameRange, soundOf });
      const sets = setsOf(time);
      if (track) await withTracks({ file: track, destination, sets, length: time.length, signal });
      else if (sets.length) await writeBeside({ file: destination, sets, length: time.length, replace });
    } finally { if (track) await fs.rm(track, { force: true }).catch(() => {}); }
    return;
  }
  const format = kind === 'review' ? 'mp4' : kind;
  let size = wantedSize;
  let plan;
  if (limit && format === 'mp4') {
    const all = evaluate(project).duration;
    const seconds = range ? Math.min(all, range.to) - range.from : all;
    // The words of a track need a little room too.
    const extra = captionMode === 'track' ? 4000 + 400 * wanted.captions.length : 0;
    plan = { ...sizePlan({ canvas: canvasSize(project, assets), size, fps, seconds, limit, extra }), seconds };
    if (!plan.possible) throw new Error(`${seconds < 90 ? `${Math.round(seconds)} seconds` : `${Math.round(seconds / 60)} minutes`} of video do not fit into ${limit} MB. Choose a larger file size, or export a part.`);
    if (plan.lowered) size = Math.max(plan.width, plan.height);
  }
  const av1 = format === 'av1' && await av1Encoder();
  if (format === 'av1' && !av1) throw new Error('The graphics chip of this computer cannot make AV1. Choose HEVC, which makes small files too.');
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-export-'));
  const gif = format === 'gif';
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}.${gif ? 'gif' : 'mp4'}`);
  const scene = sceneOf(project, assets, size, fps, part);
  const { width, height, frames } = scene;
  const { first, last } = frameRange(range, frames, fps);
  const length = (last - first) / fps;
  const hevc = format === 'hevc';
  const recoded = hevc || av1 || plan;
  const bitrate = part ? Math.min(160e6, Math.max(12e6, width * height * fps * 0.32)) : gif ? Math.max(4e6, videoBitrate({ width, height, fps, quality: 'high' }) * 3) : videoBitrate({ width, height, fps, quality, format });
  const drawn = recoded || gif ? 0.65 : 0.95;
  const video = path.join(staging, 'video.h264');
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) cancel();
  try {
    const sound = gif ? Promise.resolve({}) : soundOf({ project, assets, staging, duration: frames / fps, from: first / fps, length, loudnessTarget, peakLimit, signal: stop.signal });
    const picture = inPage('renderVideo', { ...scene, output: video, fps, first, last, signal: stop.signal,
      ...(review && { review }),
      bitrate: recoded ? Math.min(240e6, Math.max(bitrate * 3, width * height * fps * 0.5)) : bitrate,
      advance: (frame) => advance(Math.max(0, Math.min(1, (frame - first) / (last - first))) * drawn) });
    const [{ mixed, filters }] = await Promise.all([sound, picture].map((work) => work.catch((error) => { cancel(); throw error; })));
    const packing = { signal, onOutput: progressReader((time) => advance(drawn + Math.min(1, time / length) * (0.99 - drawn))) };
    if (gif) await writeGif({ video, fps, staging, output, packing });
    const pack = (encoding) => run(ffmpeg, [...base, '-fflags', '+genpts', '-r', String(fps), '-f', 'h264', '-i', video,
      ...(mixed ? ['-i', mixed] : part ? [] : silentAudio(length)), '-map', '0:v:0', ...(mixed || !part ? ['-map', '1:a:0'] : []), ...(mixed ? ['-af', filters.join(',')] : []),
      ...encoding, '-bsf:v', av1 ? 'av1_metadata=color_primaries=1:transfer_characteristics=1:matrix_coefficients=1:color_range=tv' : `${hevc ? 'hevc' : 'h264'}_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0`,
      '-c:a', 'aac', '-ar', '48000', '-b:a', part ? '320k' : plan ? String(plan.audio) : '192k', '-movflags', '+faststart', '-progress', 'pipe:1', output], packing);
    const tracks = captionMode === 'track' ? setsOf({ from: first / fps, length }) : [];
    const finished = path.join(staging, 'tracks.mp4');
    if (plan) await packToSize({ film: ['-r', String(fps), '-f', 'h264', '-i', video], fps, plan, limit: limit * megabyte, staging, output, signal,
      advance: (part) => advance(drawn + part * (0.98 - drawn)),
      async pack(encoding) {
        packing.onOutput = undefined;
        await pack(encoding);
        if (tracks.length) { await addTracks({ file: output, output: finished, sets: tracks, length, staging, signal }); await fs.copyFile(finished, output); }
      } });
    else if (format === 'mp4') await pack(['-c:v', 'copy']);
    // AV1 holds the same picture with about a fifth less than HEVC.
    if (av1) await pack(['-c:v', ...av1, '-pix_fmt', 'nv12', '-b:v', String(Math.round(bitrate * 0.5)), '-maxrate', String(bitrate), '-bufsize', String(bitrate), '-g', String(fps * 2)]);
    if (hevc) for (const [index, encoder] of hevcEncoders.entries()) {
      try {
        await pack(['-c:v', ...encoder, '-pix_fmt', encoder[0] === 'libx265' ? 'yuv420p' : 'nv12', '-b:v', String(bitrate), '-maxrate', String(bitrate * 2), '-bufsize', String(bitrate * 2), '-g', String(fps * 2), '-tag:v', 'hvc1']);
        break;
      } catch (error) { if (signal?.aborted || index === hevcEncoders.length - 1) throw error; }
    }
    if (tracks.length && !plan) { await addTracks({ file: output, output: finished, sets: tracks, length, staging, signal }); await fs.copyFile(finished, output); }
    if (signal?.aborted) throw new Error('Operation cancelled.');
    const replace = captionMode === 'files' && await fs.access(destination).then(() => true, () => false);
    await fs.rename(output, destination);
    if (captionMode === 'files') await writeBeside({ file: destination, sets: setsOf({ from: first / fps, length }), length, replace });
    advance(1);
  } finally {
    signal?.removeEventListener('abort', cancel);
    await Promise.allSettled([fs.rm(staging, { recursive: true, force: true }), fs.rm(output, { force: true })]);
  }
}

// Gives a film its caption tracks and then its name. Without captions it only gets its name.
async function withTracks({ file, destination, sets, length, signal }) {
  if (!sets.length) { await fs.rename(file, destination); return; }
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-export-'));
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}.mov`);
  try {
    await addTracks({ file, output, sets, length, staging, signal });
    await fs.rename(output, destination);
  } finally { await Promise.allSettled([fs.rm(staging, { recursive: true, force: true }), fs.rm(output, { force: true })]); }
}

// A part of a timeline that has no main video, with everything around its pictures see-through. VP9 keeps that, and the preview can play it.
async function renderClear({ assets, fps, part, destination, signal, advance, size = 'source', ...wanted }) {
  const project = await readyFaces(wanted, assets, signal);
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-export-'));
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}.webm`);
  const scene = sceneOf(project, assets, size, fps, part);
  const { width, height, frames } = scene;
  const length = frames / fps;
  const video = path.join(staging, 'video.webm');
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) cancel();
  try {
    let child;
    const sound = soundOf({ project, assets, staging, duration: length, from: 0, length, signal: stop.signal });
    const packed = run(ffmpeg, [...base, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-video_size', `${width}x${height}`, '-framerate', String(fps), '-i', 'pipe:0', '-an',
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuva420p', '-c:v', 'libvpx-vp9', '-crf', '14', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '6', '-row-mt', '1', '-tile-columns', '2', '-auto-alt-ref', '0', '-g', '15',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', video], { signal: stop.signal, onStart(started) { child = started; } });
    packed.catch(() => {});
    const drawn = inPage('renderClear', { ...scene, write: feed(child), fps, first: 0, last: frames, signal: stop.signal, advance: (frame) => advance(Math.min(1, frame / frames) * 0.95) }).then(() => child.stdin.end());
    const [{ mixed, filters }] = await Promise.all([sound, packed, drawn].map((work) => work.catch((error) => { cancel(); throw error; })));
    await run(ffmpeg, [...base, '-i', video, ...(mixed ? ['-i', mixed] : []), '-map', '0:v:0', ...(mixed ? ['-map', '1:a:0', '-af', filters.join(','), '-c:a', 'libopus', '-ar', '48000', '-b:a', '256k'] : []), '-c:v', 'copy', output], { signal });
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

module.exports = { closePages, measureSound, renderClear, renderCompoundCopy, renderGraphic, renderMovie, renderStill, serveRender };
