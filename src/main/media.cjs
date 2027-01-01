const { spawn } = require('./helpers.cjs');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { retimeAudio } = require('./retime-audio.cjs');
const { logColor } = require('../renderer/camera-logs.js');
const { valueAt } = require('../renderer/keyframes.js');
const { audioStems, clipFades, clipLength, clipSpeed, evaluate, sourceAfter } = require('../renderer/project-model.js');
const { blendFilters } = require('../renderer/sound-blend.js');
const { isToneCode, toneFilters } = require('../renderer/sound-mix.js');
const { blockLength, blockRate } = require('../renderer/scrub-sound.js');
const { isEmojiFile, shownName } = require('./animated-emoji.cjs');
const { movingSizes, readMoving } = require('../renderer/moving-pictures.js');
const { sideFilter } = require('../renderer/sound-sides.js');
const { levelFilter, soundVariant, voiceEffects } = require('../renderer/voice-effects.js');

const mediaDirectory = process.resourcesPath && __dirname.includes('app.asar')
  ? path.join(process.resourcesPath, 'ffmpeg')
  : path.join(__dirname, '../../vendor/ffmpeg');
const ffmpeg = path.join(mediaDirectory, 'ffmpeg.exe');
const ffprobe = path.join(mediaDirectory, 'ffprobe.exe');
const audioExtensions = ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus', 'aiff', 'aif', 'wma'];
const extensions = ['mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi', 'mpg', 'mpeg', 'mts', 'm2ts',
  ...audioExtensions, 'png', 'jpg', 'jpeg', 'webp', 'gif'];
const imageFormats = { png: 'png_pipe', jpg: 'jpeg_pipe', jpeg: 'jpeg_pipe', webp: 'webp_pipe', gif: 'gif' };
const allowedFormats = 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpeg,mpegts,mp3,wav,aac,flac,ogg,aiff,asf,png_pipe,jpeg_pipe,webp_pipe,gif';
const inputs = ['-protocol_whitelist', 'file,pipe', '-format_whitelist', allowedFormats];
// A picture is read as the kind of picture its name says. FFmpeg would take a .jpg for a numbered series.
const imageFormat = (file) => { const extension = path.extname(file).slice(1).toLowerCase(); return Object.hasOwn(imageFormats, extension) ? ['-f', imageFormats[extension]] : []; };
const base = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y'];
const workload = ['-filter_threads', '2', '-threads', '4'];
const silentAudio = (time) => ['-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo:d=${time.toFixed(6)}`];
const limiter = 'alimiter=limit=0.98:level=0:latency=1';

// Phones often film in HDR: brighter lights and more colors than an ordinary video can hold. Taken as it is, such a picture
// looks gray and pale. These filters bring it into ordinary colors. They are slow on large pictures, so scale it first.
const hdrKinds = { 'arib-std-b67': 'hlg', smpte2084: 'pq' };
const hdrCurves = { hlg: 'arib-std-b67', pq: 'smpte2084' };
const toSdr = ({ hdr }) => hdr ? [`zscale=tin=${hdrCurves[hdr]}:pin=bt2020:min=bt2020nc:t=linear:npl=260`, 'format=gbrpf32le', 'zscale=p=bt709',
  'tonemap=mobius:param=0.3:desat=0', 'zscale=t=bt709:m=bt709:r=tv', 'format=yuv420p'] : [];

function run(program, args, { signal, onOutput, onDiagnostic, onStart, cwd, quiet } = {}) {
  if (signal?.aborted) return Promise.reject(new Error('Operation cancelled.'));
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { windowsHide: true, cwd, stdio: [onStart ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    // A program that stops early closes its input. Its exit code tells why.
    child.stdin?.on('error', () => {});
    onStart?.(child);
    // Work in the background must not slow the editor down.
    if (quiet && child.pid) try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
    const chunks = [];
    let errors = '';
    const cancel = () => child.kill();
    signal?.addEventListener('abort', cancel, { once: true });
    child.stdout.on('data', (data) => onOutput ? onOutput(data) : chunks.push(data));
    child.stderr.on('data', (data) => {
      errors = (errors + data).slice(-4000);
      onDiagnostic?.(data);
    });
    child.once('error', reject);
    child.once('close', (code) => {
      signal?.removeEventListener('abort', cancel);
      if (signal?.aborted) return reject(new Error('Operation cancelled.'));
      if (code !== 0) {
        const error = new Error(errors.trim() || `Media engine stopped (exit ${code}).`);
        error.exitCode = code;
        return reject(error);
      }
      resolve(Buffer.concat(chunks));
    });
  });
}

function rate(value) {
  const [numerator, denominator] = String(value).split('/').map(Number);
  return denominator > 0 && numerator > 0 ? numerator / denominator : 0;
}

// The timing of a moving picture, or nothing for a still one.
async function movingPicture(file, size) {
  const handle = await fs.open(file);
  let head;
  try { head = (await handle.read(Buffer.alloc(65536), 0, 65536, 0)).buffer; } finally { await handle.close(); }
  const moves = head.toString('latin1', 0, 3) === 'GIF' || head.toString('latin1', 8, 16) === 'WEBPVP8X' && head[20] & 2 || head[0] === 0x89 && head.includes('acTL');
  if (!moves) return null;
  const tooLarge = (why) => new Error(`This moving picture is too large (${why}). Make it smaller, or import it as a video.`);
  if (size > movingSizes.bytes) throw tooLarge(`${Math.round(size / 1e6)} MB, at most ${movingSizes.bytes / 1e6} MB`);
  const data = await fs.readFile(file);
  const found = readMoving(data);
  if (found && found.width * found.height > movingSizes.pixels) throw tooLarge(`${found.width} × ${found.height} points`);
  if (found?.ends.length > movingSizes.frames) throw tooLarge(`${found.ends.length} pictures`);
  return found && { ...found, data };
}

// FFmpeg cannot read moving WebP files, so it gets their first picture as a file of its own.
async function firstPicture({ data, width, height, first }, file) {
  if (await cached(file)) return file;
  const parts = [data.subarray(first.from, first.to)];
  if (parts[0].toString('latin1', 0, 4) === 'ALPH') {
    const head = Buffer.alloc(18);
    head.write('VP8X');
    head.writeUInt32LE(10, 4);
    head[8] = 0x10;
    head.writeUIntLE(first.width - 1, 12, 3);
    head.writeUIntLE(first.height - 1, 15, 3);
    parts.unshift(head);
  }
  const start = Buffer.from('RIFF0000WEBP', 'latin1');
  start.writeUInt32LE(4 + parts.reduce((sum, { length }) => sum + length, 0), 4);
  const temp = `${file}.${randomUUID()}`;
  try {
    await fs.writeFile(`${temp}.webp`, Buffer.concat([start, ...parts]));
    await run(ffmpeg, [...base, ...inputs, '-f', 'webp_pipe', '-i', `${temp}.webp`, '-vf', `format=rgba,pad=${width}:${height}:${first.x}:${first.y}:color=black@0`, '-frames:v', '1', '-update', '1', `${temp}.png`]);
    await fs.rename(`${temp}.png`, file);
    return file;
  } finally { for (const kind of ['webp', 'png']) await fs.rm(`${temp}.${kind}`, { force: true }).catch(() => {}); }
}

// What FFmpeg reads for the still picture of a file.
const stillFile = (asset) => asset.still ?? asset.file;

// `opening` is for the files of a saved project: earlier versions took a moving PNG of any size as a still picture, so it stays one.
async function inspect(file, sample, cache, opening = false) {
  const extension = typeof file === 'string' && path.extname(file).toLowerCase().slice(1);
  if (!extension || !path.isAbsolute(file) || !extensions.includes(extension)) {
    throw new Error('Choose a supported video, audio or image file.');
  }
  const absolute = await fs.realpath(file);
  const stat = await fs.stat(absolute);
  if (!stat.isFile()) throw new Error('The source is unavailable.');
  const image = Object.hasOwn(imageFormats, extension);
  const moving = image ? await movingPicture(absolute, stat.size).catch((error) => { if (opening && extension === 'png') return null; throw error; }) : null;
  const id = sample ? `sample-${sample}` : createHash('sha256').update(absolute).digest('hex').slice(0, 32);
  const still = moving?.first && await firstPicture(moving, path.join(cache, `${createHash('sha256').update(`${id}:${stat.size}:${stat.mtimeMs}`).digest('hex').slice(0, 24)}-first.png`))
    .catch(() => { throw new Error('This moving picture is damaged and cannot be read.'); });
  const result = await run(ffprobe, ['-v', 'error', ...inputs, ...(image ? [...imageFormat(still ?? absolute), '-show_frames', '-read_intervals', '%+#1'] : []),
    '-show_streams', '-show_format', '-of', 'json', still ?? absolute]).catch((error) => { throw moving ? new Error('This moving picture is damaged and cannot be read.') : error; });
  const data = JSON.parse(result);
  const video = data.streams.find((stream) => stream.codec_type === 'video' && !stream.disposition?.attached_pic);
  const audio = data.streams.find((stream) => stream.codec_type === 'audio');
  const stream = video ?? audio;
  const duration = image ? 3600 : Number(stream?.duration) || Number(data.format?.duration);
  if (!stream || (video && (!video.width || !video.height)) || !Number.isFinite(duration) || duration <= 0 || image && !video) {
    throw new Error('The file does not contain usable video, audio or an image.');
  }
  // Phones store many photos lying down, with a note on how to turn them. The note belongs to the picture itself, not to the stream.
  const notes = [...(video?.side_data_list ?? []), ...(image && data.frames?.[0]?.side_data_list || [])];
  const rotation = Number(notes.find((entry) => 'rotation' in entry)?.rotation ?? video?.tags?.rotate ?? 0);
  const rotated = Math.abs(rotation % 180) === 90;
  const sar = rate(video?.sample_aspect_ratio?.replace(':', '/')) || 1;
  const width = video ? Math.max(2, Math.round(video.width * sar)) : 0;
  const height = video?.height ?? 0;
  const clearWebm = (video?.tags?.alpha_mode ?? video?.tags?.ALPHA_MODE) === '1';
  const hdr = image ? undefined : hdrKinds[video?.color_transfer];
  // Copies of HDR videos from versions that did not know HDR are not used again.
  const fingerprint = createHash('sha256').update(`${id}:${stat.size}:${stat.mtimeMs}${hdr ? ':sdr' : ''}`).digest('hex').slice(0, 24);
  const publicInfo = {
    id, name: shownName(path.basename(file)), duration, kind: image ? 'image' : video ? 'video' : 'audio',
    width: rotated ? height : width, height: rotated ? width : height,
    fps: video && !image ? rate(video.avg_frame_rate) || rate(video.r_frame_rate) || 30 : 0,
    sampleRate: Number(audio?.sample_rate) || 0,
    hasAudio: Boolean(audio), sample: Boolean(sample), missing: false
  };
  const proxy = path.join(cache, `${fingerprint}-preview.${video ? 'mp4' : 'm4a'}`);
  return { ...publicInfo, file: absolute, sampleKey: sample, fingerprint, proxy,
    voice: path.join(cache, `${fingerprint}-voice.m4a`), videoIndex: video?.index,
    audioIndex: audio?.index, square: Math.abs(sar - 1) < 0.001,
    accelerated: ['h264', 'hevc'].includes(video?.codec_name) && video.pix_fmt === 'yuv420p' && !hdr && !rotation && Math.abs(sar - 1) < 0.001,
    ...(hdr && { hdr }), ...(still && { still }),
    ...(moving && { moving: { frames: moving.ends.length, length: moving.length } }),
    transparent: /^(yuva|rgba|bgra|argb|abgr|gbrap)/.test(video?.pix_fmt ?? '') || clearWebm,
    // FFmpeg's usual VP8 and VP9 decoders drop the transparency of a WebM file.
    decoder: clearWebm ? { vp8: 'libvpx', vp9: 'libvpx-vp9' }[video.codec_name] : undefined,
    // Players assume these colors when a file does not say.
    matrix: image || (video?.color_space && video.color_space !== 'unknown') ? null : width * height > 1024 * 600 ? 'bt709' : 'smpte170m',
    revision: `${stat.size}:${stat.mtimeMs}`, proxyWork: null };
}

const url = (asset, kind) => `cutroom://media/${asset.id}/${kind}?v=${asset.fingerprint}`;

// Files that Cutroom drew from the inside of a compound clip. It can draw them again.
const drawnPart = (asset) => /[\\/]graphics[\\/]compounds[\\/]/.test(asset.file ?? '');

function publicAsset(asset) {
  const { id, name, duration, kind, width, height, fps, sampleRate, hasAudio, sample, missing } = asset;
  return { id, name, duration, kind, width, height, fps, sampleRate, hasAudio, sample, missing, ...(asset.transparent && { transparent: true }), ...(asset.moving && { moving: asset.moving }), ...(asset.file && isEmojiFile(asset.file) && { emoji: true }), ...(asset.hdr && { hdr: asset.hdr }), ...(asset.file && /[\\/]graphics[\\/](?:clips|compounds)[\\/]/.test(asset.file) && { made: true }), ...(drawnPart(asset) && { compound: true }), ...(asset.file && !asset.sampleKey && !asset.soundKey && !asset.shapeKey && { own: true }),
    preview: missing ? null : url(asset, 'original') };
}

async function cached(file) {
  try { await fs.access(file); return true; } catch { return false; }
}

async function makePreview(asset) {
  if (asset.kind === 'image') return url(asset, 'original');
  if (await cached(asset.proxy)) return url(asset, 'proxy');
  if (!asset.proxyWork) {
    asset.proxyWork = (async () => {
      const temp = `${asset.proxy}.${randomUUID()}${path.extname(asset.proxy)}`;
      try {
        const audio = asset.hasAudio ? ['-map', `0:${asset.audioIndex}`, '-c:a', 'aac', '-ac', '2', '-b:a', '128k'] : ['-an'];
        // Frequent key frames make scrubbing quick.
        const factor = Math.min(1, 1280 / Math.max(asset.width, asset.height));
        const [width, height] = [asset.width, asset.height].map((side) => Math.max(2, Math.round(side * factor / 2) * 2));
        const map = ['-map', `0:${asset.videoIndex}`];
        const finish = [...audio, '-movflags', '+faststart', temp];
        const software = [...base, ...workload, ...inputs, '-i', asset.file, ...(asset.kind === 'video' ? [...map,
          '-vf', [`scale=${width}:${height}`, ...toSdr(asset), 'setsar=1'].join(','), '-c:v', 'libx264', '-threads', '4', '-preset', 'ultrafast', '-crf', '21',
          '-g', '15', '-pix_fmt', 'yuv420p'] : ['-vn']), ...finish];
        const hardware = asset.kind === 'video' && asset.accelerated && [...base, '-hwaccel', 'qsv', '-hwaccel_output_format', 'qsv',
          ...inputs, '-i', asset.file, ...map, '-vf', `vpp_qsv=w=${width}:h=${height}`, '-c:v', 'h264_qsv', '-preset', 'veryfast',
          '-global_quality', '23', '-g', '15', '-bf', '0', ...finish];
        if (!hardware || !await run(ffmpeg, hardware, { quiet: true }).then(() => true, () => false)) await run(ffmpeg, software, { quiet: true });
        await fs.rename(temp, asset.proxy);
      } finally {
        await fs.rm(temp, { force: true }).catch(() => {});
      }
    })().finally(() => { asset.proxyWork = null; });
  }
  await asset.proxyWork;
  return url(asset, 'proxy');
}

// Speech without hum and hiss, at an even level. The preview and the export both play this file.
// The noise remover answers 25 ms late, so that much is cut from the start.
const voiceFilters = (noise) => ['aresample=48000:async=1:first_pts=0', 'apad=pad_dur=0.025', 'highpass=f=75', `afftdn=nr=16:nf=${noise}`,
  'atrim=start=0.025', 'asetpts=PTS-STARTPTS', 'loudnorm=I=-16:TP=-1.5:LRA=7', 'aresample=48000'].join(',');

// How loud the pauses are, in dB: the level that a tenth of the recording stays under.
async function noiseLevel(asset) {
  const window = 800;
  const levels = [];
  let sum = 0;
  let count = 0;
  let remainder = Buffer.alloc(0);
  await run(ffmpeg, [...base, ...workload, ...inputs, '-i', asset.file, '-map', `0:${asset.audioIndex}`, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'], {
    quiet: true, onOutput: (chunk) => {
      const buffer = remainder.length ? Buffer.concat([remainder, chunk]) : chunk;
      const length = buffer.length - buffer.length % 2;
      for (let at = 0; at < length; at += 2) {
        sum += (buffer.readInt16LE(at) / 32768) ** 2;
        if (++count < window) continue;
        if (sum) levels.push(10 * Math.log10(sum / window));
        sum = count = 0;
      }
      remainder = buffer.subarray(length);
    } });
  levels.sort((a, b) => a - b);
  return Math.round(Math.min(-32, Math.max(-75, (levels[Math.floor(levels.length * 0.1)] ?? -60) + 4)));
}

// A finished sound of a file: cleaned, with an effect, or both. The name says which, see `soundVariant`.
const voiceFile = (asset, variant) => variant === 'clean' ? asset.voice : asset.voice.replace(/\.m4a$/, `-${variant}.m4a`);
const voiceWork = new Map();

// Every try with the equalizer leaves a file. Only the newest forty of a source stay; the others are made again when needed.
async function forgetTones(asset) {
  const [folder, start] = [path.dirname(asset.voice), path.basename(asset.voice, '.m4a')];
  const files = (await fs.readdir(folder)).filter((name) => name.startsWith(start) && /-[tr]\d{14}(?:-level|-roweven)*\.m4a$/.test(name));
  if (files.length <= 40) return;
  const dated = await Promise.all(files.map(async (name) => ({ file: path.join(folder, name), time: (await fs.stat(path.join(folder, name))).mtimeMs })));
  await Promise.allSettled(dated.sort((a, b) => b.time - a.time).slice(40).map(({ file }) => fs.rm(file, { force: true })));
}

async function finishedVoice(asset, variant) {
  const file = voiceFile(asset, variant);
  if (await cached(file)) return file;
  if (!voiceWork.has(file)) voiceWork.set(file, (async () => {
    // Each step works on the file of the steps before it: cleaned, then an effect, then the tone, then the loudness.
    const parts = variant.split('-');
    const step = parts.pop();
    if (!['clean', 'level', 'roweven'].includes(step) && !isToneCode(step) && !Object.hasOwn(voiceEffects, step)) throw new Error('This voice effect does not exist.');
    const cleaned = parts.length ? await finishedVoice(asset, parts.join('-')) : null;
    const temp = `${file}.${randomUUID()}.m4a`;
    const filters = step === 'clean' ? voiceFilters(await noiseLevel(asset))
      : `aresample=48000:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,${step === 'level' ? levelFilter : step === 'roweven' ? voiceEffects.even[1] : isToneCode(step) ? toneFilters(step) : voiceEffects[step][1]}`;
    try {
      await run(ffmpeg, [...base, ...workload, ...inputs, '-i', cleaned ?? asset.file, '-map', `0:${cleaned ? 0 : asset.audioIndex}`, '-vn', '-ac', '2',
        '-af', filters, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', temp], { quiet: true });
      await fs.rename(temp, file);
      if (/[tr]\d{14}/.test(variant)) await forgetTones(asset);
    } finally { await fs.rm(temp, { force: true }).catch(() => {}); }
  })().finally(() => voiceWork.delete(file)));
  await voiceWork.get(file);
  return file;
}

// A few seconds of sound as numbers, for scrubbing. A finished sound that is not ready yet is replaced by the plain one.
async function soundBlock(asset, variant, number) {
  const voice = variant && await cached(voiceFile(asset, variant)) ? voiceFile(asset, variant) : '';
  return run(ffmpeg, [...base, ...workload, ...inputs, '-ss', (number * blockLength).toFixed(3), '-t', (blockLength + 0.5).toFixed(3), '-i', voice || asset.file, '-map', `0:${voice ? 0 : asset.audioIndex}`,
    '-vn', '-ac', '2', '-ar', String(blockRate), '-f', 's16le', 'pipe:1']);
}

// The file that holds a finished sound, or the plain one, and which of its streams.
const soundFile = async (asset, variant) => variant ? { file: await finishedVoice(asset, variant), index: 0 } : { file: asset.file, index: asset.audioIndex };

async function voicePreview(asset, variant) {
  await finishedVoice(asset, variant);
  return url(asset, `voice-${variant}`);
}

// One frame as 96 by 96 points of red, green and blue.
async function smallPicture(asset, time) {
  const chunks = [];
  const at = asset.kind === 'image' ? [] : ['-ss', Math.max(0, Math.min(time, asset.duration - 0.1)).toFixed(3)];
  await run(ffmpeg, [...base, ...workload, ...inputs, ...at, ...imageFormat(stillFile(asset)), '-i', stillFile(asset), '-map', `0:${asset.videoIndex ?? 'v:0'}`, '-frames:v', '1',
    '-vf', ['scale=96:96:flags=area', ...toSdr(asset), 'format=rgb24'].join(','), '-f', 'rawvideo', 'pipe:1'], { quiet: true, onOutput: (chunk) => chunks.push(chunk) });
  const data = Buffer.concat(chunks);
  if (data.length < 3) throw new Error('This frame could not be read.');
  return data;
}

// What a frame looks like in a few numbers: how light its middle is, how far dark and light lie apart, how colorful it is,
// and whether it leans to red (above 0) or blue. `log` names the curve of a camera: then the normal colors count.
async function measure(asset, time, log) {
  const data = await smallPicture(asset, time);
  const normal = log && logColor(log);
  const levels = [];
  let [red, blue, colorful] = [0, 0, 0];
  for (let index = 0; index + 2 < data.length; index += 3) {
    const point = [data[index] / 255, data[index + 1] / 255, data[index + 2] / 255];
    const [r, g, b] = normal ? normal(point) : point;
    levels.push(0.213 * r + 0.715 * g + 0.072 * b);
    const top = Math.max(r, g, b);
    colorful += top ? (top - Math.min(r, g, b)) / top : 0;
    red += r;
    blue += b;
  }
  levels.sort((a, b) => a - b);
  const part = (portion) => levels[Math.floor((levels.length - 1) * portion)];
  const sum = levels.reduce((total, level) => total + level, 0) || 1;
  return { mid: sum / levels.length, spread: part(0.96) - part(0.04), colorful: colorful / levels.length, cast: (red - blue) / sum };
}

async function thumbnail(asset, cache, sampleDirectory) {
  if (asset.sampleKey) return path.join(sampleDirectory, `${asset.sampleKey}.jpg`);
  const file = path.join(cache, `${asset.fingerprint}-cover.jpg`);
  if (await cached(file)) return file;
  const temp = `${file}.${randomUUID()}.jpg`;
  try {
    const capture = async (start) => run(ffmpeg, [...base, ...workload, ...inputs,
      '-ss', start.toFixed(4), ...imageFormat(stillFile(asset)), '-i', stillFile(asset), '-map', `0:${asset.videoIndex}`,
      '-frames:v', '1', '-vf', ['scale=400:240:force_original_aspect_ratio=decrease:force_divisible_by=2', ...toSdr(asset)].join(','), '-q:v', '3', '-update', '1', temp]);
    await capture(asset.kind === 'image' ? 0 : Math.min(asset.duration * 0.14, 3));
    if (!(await cached(temp))) await capture(0);
    await fs.rename(temp, file);
    return file;
  } finally {
    await fs.rm(temp, { force: true }).catch(() => {});
  }
}

// One frame of a source as the cover of a project on the start page. Made once for each source and moment.
async function projectCover({ file, at, hdr }, cache) {
  const stat = await fs.stat(file);
  const cover = path.join(cache, `${createHash('sha256').update(`${file}:${stat.size}:${stat.mtimeMs}:${at}${hdr ? ':sdr' : ''}`).digest('hex').slice(0, 32)}-project.jpg`);
  if (await cached(cover)) return cover;
  const temp = `${cover}.${randomUUID()}.jpg`;
  const moving = /\.webp$/i.test(file) && await movingPicture(file, stat.size);
  if (moving) file = await firstPicture(moving, cover.replace(/\.jpg$/, '.png'));
  try {
    const capture = (start) => run(ffmpeg, [...base, ...workload, ...inputs, '-ss', start.toFixed(4), ...imageFormat(file), '-i', file, '-map', '0:v:0',
      '-frames:v', '1', '-vf', ['scale=480:480:force_original_aspect_ratio=increase:force_divisible_by=2', ...toSdr({ hdr })].join(','), '-q:v', '3', '-update', '1', temp]);
    await capture(at);
    if (!(await cached(temp)) && at) await capture(0);
    await fs.rename(temp, cover);
    return cover;
  } finally {
    await fs.rm(temp, { force: true }).catch(() => {});
  }
}

// Small frames spread over the whole source, side by side in one picture, for the timeline.
const stripFrames = (asset) => Math.min(80, Math.max(1, Math.ceil(asset.duration / 1.5)));

async function filmstrip(asset, cache) {
  if (asset.kind !== 'video') return null;
  const file = path.join(cache, `${asset.fingerprint}-frames.jpg`);
  if (await cached(file)) return file;
  const temp = `${file}.${randomUUID()}.jpg`;
  const count = stripFrames(asset);
  const make = async (skip, watch, onDiagnostic) => run(ffmpeg, [...base, ...workload, ...skip, ...inputs, '-i', asset.file, '-map', `0:${asset.videoIndex}`,
    '-vf', `setpts=PTS-STARTPTS,${watch}fps=${count}/${asset.duration.toFixed(4)}:start_time=0:eof_action=pass,${['scale=-2:88', ...toSdr(asset)].join(',')},setsar=1,tpad=stop_mode=clone:stop=${count},tile=${count}x1`,
    '-frames:v', '1', '-q:v', '4', '-update', '1', temp], { quiet: true, onDiagnostic });
  try {
    // Key frames alone are read in no time. Some files have so few of them that most pictures would come from another moment.
    const times = [0];
    let rest = '';
    await make(['-loglevel', 'info', '-skip_frame', 'nokey'], 'showinfo=checksum=0,', (text) => {
      const lines = (rest + text).split('\n');
      rest = lines.pop();
      for (const line of lines) { const [, time] = line.match(/showinfo.* pts_time:\s*([\d.]+)/) ?? []; if (time) times.push(Number(time)); }
    });
    const gap = [...times, asset.duration].reduce((widest, time, index, all) => Math.max(widest, index ? time - all[index - 1] : 0), 0);
    if (gap > asset.duration / count * 1.6 && asset.width * asset.height * (asset.fps || 30) * asset.duration < 8e9) await make([], '');
    await fs.rename(temp, file);
    return file;
  } finally { await fs.rm(temp, { force: true }).catch(() => {}); }
}

// The loudest moment of every hundredth of a second, from 0 to 255.
const peakRate = 100;
const peakSamples = 80;
async function waveform(asset, cache) {
  if (!asset.hasAudio) return new Uint8Array();
  const file = path.join(cache, `${asset.fingerprint}-peaks-v2.bin`);
  if (await cached(file)) return new Uint8Array(await fs.readFile(file));
  const peaks = new Uint8Array(Math.max(1, Math.ceil(asset.duration * peakRate)));
  let position = 0;
  let remainder = Buffer.alloc(0);
  await run(ffmpeg, [...base, ...workload, ...inputs, '-i', asset.file, '-map', `0:${asset.audioIndex}`,
    '-vn', '-ac', '1', '-ar', String(peakRate * peakSamples), '-c:a', 'pcm_s16le', '-f', 's16le', 'pipe:1'], {
    onOutput(data) {
      const buffer = remainder.length ? Buffer.concat([remainder, data]) : data;
      const length = buffer.length - buffer.length % 2;
      for (let offset = 0; offset < length; offset += 2) {
        const bucket = Math.min(peaks.length - 1, Math.floor(position++ / peakSamples));
        const value = Math.min(255, Math.ceil(Math.abs(buffer.readInt16LE(offset)) / 128));
        if (value > peaks[bucket]) peaks[bucket] = value;
      }
      remainder = buffer.subarray(length);
    }
  });
  await fs.writeFile(file, peaks);
  return peaks;
}

function progressReader(advance) {
  let pending = '';
  return (chunk) => {
    const lines = (pending + chunk).split(/\r?\n/);
    pending = lines.pop();
    for (const line of lines) {
      if (line.startsWith('out_time_us=')) {
        const seconds = Number(line.slice(12)) / 1e6;
        if (Number.isFinite(seconds)) advance(seconds);
      }
    }
  };
}

function tempoFilters(clip) {
  const speed = clipSpeed(clip);
  if (speed === 1) return [];
  if (clip.preservePitch === false) return ["asetrate=" + Math.round(48000 * speed), 'aresample=48000'];
  const filters = [];
  let remaining = speed;
  while (remaining < 0.5 || remaining > 2) {
    const factor = remaining < 0.5 ? 0.5 : 2;
    filters.push(`atempo=${factor}`);
    remaining /= factor;
  }
  return [...filters, `atempo=${remaining}`];
}

// The volume of a clip through its length, as samples. Slow enough to stay small, quick enough for a jump.
const levelRate = 4800;
async function writeLevel(clip, file) {
  const count = Math.ceil(clipLength(clip) * levelRate) + levelRate / 10;
  const output = await fs.open(file, 'w');
  try {
    for (let from = 0; from < count; from += 1 << 16) {
      const part = Float32Array.from({ length: Math.min(1 << 16, count - from) }, (_, index) => valueAt(clip.keys.volume, sourceAfter(clip, (from + index) / levelRate)));
      await output.write(Buffer.from(part.buffer));
    }
  } finally { await output.close(); }
}

async function mixAudio({ stems, assets, staging, duration, signal, advance }) {
  const batchSize = 12;
  const batches = Math.ceil(stems.length / batchSize);
  const stereo = 'aformat=sample_rates=48000:sample_fmts=fltp:channel_layouts=stereo';
  const voices = new Map();
  for (const clip of stems) {
    const variant = soundVariant(clip);
    const key = `${clip.assetId} ${variant}`;
    if (variant && !voices.has(key)) voices.set(key, await finishedVoice(assets.get(clip.assetId), variant));
  }
  // A clip with a speed curve gets its sound ready first.
  const curved = new Map();
  for (const clip of stems.filter((stem) => stem.curve)) {
    const asset = assets.get(clip.assetId);
    const voice = voices.get(`${clip.assetId} ${soundVariant(clip)}`);
    const [raw, file] = ['raw', 'out'].map((name) => path.join(staging, `curve-${curved.size}.${name}`));
    await run(ffmpeg, [...base, ...inputs, '-ss', clip.in.toFixed(6), '-t', (clip.out - clip.in).toFixed(6), '-i', voice || asset.file, '-map', `0:${voice ? 0 : asset.audioIndex}`,
      '-af', `asetpts=PTS-STARTPTS,aresample=48000,${stereo}`, '-f', 'f32le', '-c:a', 'pcm_f32le', raw], { signal });
    await retimeAudio(clip, raw, file, clip.preservePitch !== false, signal);
    await fs.rm(raw, { force: true });
    curved.set(clip, file);
  }
  // Sound that starts or stops in the middle of a wave clicks. A few thousandths of a second of fade take that away.
  const edge = 0.004;
  // Volume that changes is a sound of its own, which the clip is multiplied with.
  const levels = new Map();
  for (const clip of stems.filter((stem) => stem.keys?.volume)) {
    const file = path.join(staging, `level-${levels.size}.raw`);
    await writeLevel(clip, file);
    levels.set(clip, file);
  }
  let previous;
  for (let batch = 0; batch < batches; batch++) {
    const clips = stems.slice(batch * batchSize, (batch + 1) * batchSize);
    const graph = [];
    let count = clips.length;
    const sources = clips.flatMap((clip, index) => {
      const asset = assets.get(clip.assetId);
      const voice = voices.get(`${clip.assetId} ${soundVariant(clip)}`);
      const samples = Math.round(clipLength(clip) * 48000);
      const delay = Math.round(clip.start * 48000);
      const fades = clipFades(clip);
      const least = (side) => clip.smooth?.[side] && !clip[side === 'in' ? 'blendIn' : 'blendOut'] ? Math.min(edge, clipLength(clip) / 4) : 0;
      const fadeIn = Math.round(Math.max(least('in'), fades.fadeIn) * 48000);
      const fadeOut = Math.min(samples - fadeIn, Math.round(Math.max(least('out'), fades.fadeOut) * 48000));
      const filters = ['asetpts=PTS-STARTPTS', 'aresample=48000', stereo, ...sideFilter(clip), ...(curved.has(clip) ? [] : tempoFilters(clip)),
        `volume=${(levels.has(clip) ? 1 : clip.volume) * (clip.loud ?? 1)}`, 'apad', `atrim=end_sample=${samples}`,
        ...(fadeIn > 0 ? [`afade=t=in:ns=${fadeIn}`] : []),
        ...(fadeOut > 0 ? [`afade=t=out:ss=${samples - fadeOut}:ns=${fadeOut}`] : []), ...blendFilters(clip, samples), `adelay=${delay}S:all=1`];
      const ready = curved.get(clip);
      const input = `[${index + 1}:${voice || ready ? 0 : asset.audioIndex}]`;
      if (levels.has(clip)) {
        const shaped = filters.slice(filters.indexOf('apad'));
        graph.push(`${input}${filters.slice(0, filters.indexOf('apad')).join(',')},apad[flat${index}]`, `[${++count}:0]aresample=48000,pan=stereo|c0=c0|c1=c0,${stereo}[level${index}]`,
          `[flat${index}][level${index}]amultiply,${shaped.join(',')}[stem${index}]`);
      } else graph.push(`${input}${filters.join(',')}[stem${index}]`);
      if (ready) return ['-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', ready];
      return [...inputs, '-ss', clip.in.toFixed(6), '-t', (clip.out - clip.in).toFixed(6), '-i', voice || asset.file];
    });
    const pads = clips.map((_, index) => `[stem${index}]`).join('');
    graph.push(`[0:a:0]${pads}amix=inputs=${clips.length + 1}:duration=first:normalize=0[mixed]`);
    const output = path.join(staging, `mix-${batch}.wav`);
    await run(ffmpeg, [...base, '-filter_complex_threads', '2', ...(previous ? ['-i', previous] : silentAudio(duration)),
      ...sources, ...clips.flatMap((clip) => levels.has(clip) ? ['-f', 'f32le', '-ar', String(levelRate), '-ac', '1', '-i', levels.get(clip)] : []), '-filter_complex', graph.join(';'), '-map', '[mixed]', '-c:a', 'pcm_f32le', '-rf64', 'auto',
      '-progress', 'pipe:1', output], {
      signal, onOutput: progressReader((time) => advance((batch + Math.min(1, time / duration)) / batches))
    });
    if (previous) await fs.rm(previous, { force: true });
    previous = output;
  }
  return previous;
}

async function prepareSpeechAudio({ assets, staging, signal, advance, ...project }) {
  const { entries, duration } = evaluate(project);
  const stems = audioStems(entries, assets);
  if (!stems.length) throw new Error('There is no enabled audio on the timeline to transcribe.');
  const mixed = await mixAudio({ stems, assets, staging, duration, signal, advance: (part) => advance(part * 0.93) });
  await run(ffmpeg, [...base, '-i', mixed, '-af', limiter, '-map', '0:a:0',
    '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', path.join(staging, 'timeline.wav')], { signal });
  advance(1);
  return duration;
}

module.exports = { extensions, audioExtensions, drawnPart, inspect, measure, smallPicture, publicAsset, makePreview, voiceFile, voicePreview, soundBlock, soundFile, thumbnail, projectCover, filmstrip, stripFrames, waveform, prepareSpeechAudio, run,
  base, ffmpeg, ffprobe, imageFormat, imageFormats, inputs, limiter, mixAudio, progressReader, silentAudio, stillFile, toSdr };
