// Makes new media files from what is on the timeline: a clip that runs backwards, is steadier or has more frames, and a recorded voice.
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { base, ffmpeg, imageFormat, inputs, progressReader, run, toSdr } = require('./media.cjs');
const { feed, matteSize, personMatte } = require('./people.cjs');
const { separate } = require('./separate.cjs');
const { cleanWork } = require('../renderer/project-model.js');

const videoOut = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-bf', '0', '-g', '15', '-pix_fmt', 'yuv420p'];
const exists = (file) => fs.access(file).then(() => true, () => false);
const safeName = (name) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').trim().slice(0, 80) || 'Clip';
const encode = (args, file, options) => run(ffmpeg, [...base, ...args, '-progress', 'pipe:1', file], { quiet: true, ...options });

// Each kind of work reads the picture of `asset` from `from` for `count` frames and writes a new file without sound.
const picture = (asset, from, seconds) => ['-ss', from.toFixed(6), '-t', seconds.toFixed(6), ...inputs, '-i', asset.file, '-map', `0:${asset.videoIndex}`, '-an'];
const evenFrames = (fps, frames) => `setpts=PTS-STARTPTS,fps=${fps}:start_time=0,tpad=stop=${frames}:stop_mode=clone,trim=end_frame=${frames}`;

async function steadyPicture(asset, from, count, fps, { steady = 0, noise = 0, flicker = false }, folder, file, { signal, advance }) {
  const seconds = count / fps;
  const clean = [...(flicker ? ['deflicker=size=9:mode=am'] : []), ...(noise ? [`hqdn3d=${2 + noise * 2}:${1.5 + noise * 1.5}:${4 + noise * 3}:${3 + noise * 2.5}`] : [])];
  const reader = (start, share) => progressReader((time) => advance(start + share * Math.min(1, time / seconds)));
  if (steady) await run(ffmpeg, [...base, ...picture(asset, from, seconds + 2 / fps), '-vf', `${evenFrames(fps, count)},vidstabdetect=shakiness=8:accuracy=15:result=moves.trf`,
    '-progress', 'pipe:1', '-f', 'null', '-'], { quiet: true, signal, cwd: folder, onOutput: reader(0, 0.4) });
  const still = steady ? [`vidstabtransform=input=moves.trf:smoothing=${[0, 8, 20, 45][steady]}:optzoom=1:interpol=bicubic`] : [];
  await encode([...picture(asset, from, seconds + 2 / fps), '-vf', [evenFrames(fps, count), ...toSdr(asset), ...still, ...clean, 'setsar=1'].join(','), ...videoOut], file,
    { signal, cwd: folder, onOutput: reader(steady ? 0.4 : 0, steady ? 0.6 : 1) });
}

// New pictures are worked out between the ones that are there. That takes long, so several parts are made side by side.
async function smoothPicture(asset, from, count, fps, times, folder, file, { signal, advance }) {
  const size = Math.max(6, Math.min(30, Math.ceil(count / 12)));
  const parts = Array.from({ length: Math.ceil(count / size) }, (_, index) => index);
  const workers = Math.max(1, Math.min(12, Math.floor(os.availableParallelism() * 0.6), Math.floor(os.freemem() / 1.2e9)));
  let next = 0;
  let done = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (next < parts.length) {
      const part = parts[next++];
      const start = part * size;
      const frames = Math.min(size, count - start);
      const lead = Math.min(2, start);
      const total = lead + frames + Math.min(3, count - start - frames);
      const filters = [evenFrames(fps, total), ...toSdr(asset), 'tpad=stop=3:stop_mode=clone', `minterpolate=fps=${fps * times}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`,
        `trim=start_frame=${lead * times}:end_frame=${(lead + frames) * times}`, `setpts=N/(${fps * times}*TB)`, 'setsar=1'];
      await run(ffmpeg, [...base, ...picture(asset, Math.max(0, from + (start - lead) / fps), (total + 2) / fps), '-vf', filters.join(','), ...videoOut, path.join(folder, `smooth-${part}.mp4`)], { quiet: true, signal });
      advance(++done / parts.length);
    }
  }));
  await joinParts(parts.map((part) => `smooth-${part}.mp4`), folder, file, signal);
}

async function joinParts(names, folder, file, signal) {
  await fs.writeFile(path.join(folder, 'list.txt'), names.map((name) => `file '${name}'`).join('\n'));
  await run(ffmpeg, [...base, '-f', 'concat', '-safe', '0', '-i', path.join(folder, 'list.txt'), '-map', '0:v:0', '-c:v', 'copy', file], { quiet: true, signal });
  await Promise.all(names.map((name) => fs.rm(path.join(folder, name), { force: true })));
}

// Frames can only be turned around in memory, so a clip is taken apart into short pieces, last one first.
async function backwardsPicture(asset, from, count, fps, folder, file, { signal, advance }) {
  const size = Math.max(4, Math.min(Math.round(fps), Math.floor(260e6 / (asset.width * asset.height * 1.5))));
  const names = [];
  const first = Math.floor((count - 1) / size) * size;
  for (let start = first; start >= 0; start -= size) {
    const frames = Math.min(size, count - start);
    names.push(`back-${names.length}.mp4`);
    await run(ffmpeg, [...base, ...picture(asset, from + start / fps, (frames + 2) / fps), '-vf', [evenFrames(fps, frames), ...toSdr(asset), `reverse,setpts=N/(${fps}*TB),setsar=1`].join(','),
      ...videoOut, path.join(folder, names.at(-1))], { quiet: true, signal });
    advance(names.length / (first / size + 1));
  }
  await joinParts(names, folder, file, signal);
}

// Leaves only the person. What is behind them becomes clear, in a format that can be see-through.
const largestCutout = 1920;
async function personPicture(asset, from, count, fps, target, { signal, advance }) {
  const [width, height] = matteSize(asset);
  const factor = Math.min(1, largestCutout / Math.max(asset.width, asset.height));
  const [w, h] = [asset.width, asset.height].map((side) => 2 * Math.round(side * factor / 2));
  const still = asset.kind === 'image';
  const stop = new AbortController();
  const both = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  let child;
  const written = run(ffmpeg, [...base, ...(still ? [...inputs, ...imageFormat(asset.file), '-i', asset.file] : ['-ss', from.toFixed(6), '-t', ((count + 2) / fps).toFixed(6), ...inputs, '-i', asset.file]),
    '-f', 'rawvideo', '-pix_fmt', 'gray', '-video_size', `${width}x${height}`, '-framerate', String(fps), '-i', 'pipe:0', '-an',
    '-filter_complex', still ? `[0:${asset.videoIndex}]scale=${asset.width}:${asset.height},format=rgb24[seen];[1:v]scale=${asset.width}:${asset.height}:flags=bicubic,format=gray[shape];[seen][shape]alphamerge,format=rgba[out]`
      : `[0:${asset.videoIndex}]${evenFrames(fps, count)},${asset.hdr ? [`scale=${w}:${h}:flags=bicubic`, ...toSdr(asset)].join(',') : `scale=${w}:${h}:flags=bicubic${asset.matrix ? `:in_color_matrix=${asset.matrix}` : ''}:out_color_matrix=bt709:out_range=tv`},setsar=1,format=yuv420p[seen];`
        + `[1:v]scale=${w}:${h}:flags=bicubic,format=gray[shape];[seen][shape]alphamerge,format=yuva420p[out]`,
    '-map', '[out]', '-frames:v', String(count), ...(still ? [] : ['-c:v', 'libvpx-vp9', '-crf', '20', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '7', '-row-mt', '1', '-tile-columns', '2', '-auto-alt-ref', '0', '-g', '15',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']), target], { quiet: true, signal: both, onStart(started) { child = started; } });
  written.catch(() => {});
  try {
    await Promise.all([personMatte(asset, { from, count, fps }, feed(child), { signal: both, advance }).then(() => child.stdin.end()), written]);
  } catch (error) { stop.abort(); await written.catch(() => {}); throw error; }
}

// A photo without its background.
async function personPhoto(asset, folder, { signal, advance }) {
  const hash = createHash('sha256').update(`person 1 ${asset.fingerprint}`).digest('hex').slice(0, 16);
  const file = path.join(folder, hash, `${safeName(path.parse(asset.name).name)}.png`);
  if (await exists(file)) return file;
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = path.join(path.dirname(file), `work-${randomUUID()}.png`);
  try {
    await personPicture(asset, 0, 1, 1, temp, { signal, advance });
    await fs.rename(temp, file);
  } finally { await fs.rm(temp, { force: true }).catch(() => {}); }
  return file;
}

const workLimit = { smooth: 120, person: 300, any: 600, only: 3600 };

// Voice and music come out of the same work, so both files are kept.
async function separated(asset, from, to, { only, reverse }, folder, options) {
  if (!asset.hasAudio) throw new Error('This clip has no sound.');
  if (to - from > workLimit.only) throw new Error('This works for clips of up to an hour. Split this one first.');
  const place = path.join(folder, createHash('sha256').update(`apart 1 ${Boolean(reverse)} ${asset.fingerprint} ${from.toFixed(4)} ${to.toFixed(4)}`).digest('hex').slice(0, 16));
  const name = safeName(path.parse(asset.name).name).slice(0, 60);
  const fileOf = (part) => path.join(place, `${name} (${part}).m4a`);
  if (await exists(fileOf(only))) return fileOf(only);
  await fs.mkdir(place, { recursive: true });
  const staging = await fs.mkdtemp(path.join(place, 'work-'));
  try {
    const made = await separate(asset, from, to, staging, { ...options, reverse });
    for (const part of ['voice', 'music']) await fs.rename(made[part], fileOf(part));
  } finally { await fs.rm(staging, { recursive: true, force: true }).catch(() => {}); }
  return fileOf(only);
}

// Makes a copy of one part of a file with everything in `work` done to it. The same request finds the same copy again.
async function workedCopy(asset, from, to, wanted, folder, { signal, advance = () => {} } = {}) {
  const work = cleanWork(wanted);
  if (!work || !Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) throw new Error('This clip cannot be changed this way.');
  if (work.only) return separated(asset, from, to, work, folder, { signal, advance });
  const video = asset.kind === 'video';
  if (asset.kind === 'image') {
    if (!work.person) throw new Error('A photo cannot be changed this way.');
    return personPhoto(asset, folder, { signal, advance });
  }
  if (to - from > workLimit.any) throw new Error('This works for clips of up to 10 minutes. Split this one first.');
  if (video && work.smooth && to - from > workLimit.smooth) throw new Error('Smooth slow motion works for clips of up to 2 minutes. Split this one first.');
  if (video && work.person && to - from > workLimit.person) throw new Error('Removing the background works for clips of up to 5 minutes. Split this one first.');
  if (asset.transparent && video) throw new Error('A see-through video cannot be changed this way.');
  if (!video && !work.reverse) throw new Error('A sound can only be reversed.');
  const hash = createHash('sha256').update(`${JSON.stringify(work)} ${asset.fingerprint} ${from.toFixed(4)} ${to.toFixed(4)}`).digest('hex').slice(0, 16);
  const place = path.join(folder, hash);
  const file = path.join(place, `${safeName(path.parse(asset.name).name)}.${video ? work.person ? 'webm' : 'mp4' : 'm4a'}`);
  if (await exists(file)) return file;
  await fs.mkdir(place, { recursive: true });
  const staging = await fs.mkdtemp(path.join(place, 'work-'));
  try {
    let fps = Math.min(60, asset.fps || 30);
    let count = Math.max(1, Math.ceil((to - from) * fps - 0.001));
    const length = video ? count / fps : to - from;
    let source = asset;
    let start = from;
    if (video) {
      const steps = [
        ...(work.steady || work.noise || work.flicker ? [[1, (target, options) => steadyPicture(source, start, count, fps, work, staging, target, options)]] : []),
        ...(work.smooth ? [[8, async (target, options) => { await smoothPicture(source, start, count, fps, work.smooth, staging, target, options); fps *= work.smooth; count *= work.smooth; }]] : []),
        ...(work.reverse ? [[1, (target, options) => backwardsPicture(source, start, count, fps, staging, target, options)]] : []),
        ...(work.person ? [[8, (target, options) => personPicture(source, start, count, fps, target, options)]] : [])];
      const total = steps.reduce((sum, [weight]) => sum + weight, 0);
      let before = 0;
      for (const [index, [weight, step]] of steps.entries()) {
        const target = path.join(staging, `step-${index}.${work.person && index === steps.length - 1 ? 'webm' : 'mp4'}`);
        await step(target, { signal, advance: (part) => advance((before + weight * part) / total * 0.97) });
        before += weight;
        if (index) await fs.rm(source.file, { force: true });
        source = { ...asset, file: target, videoIndex: 0, decoder: undefined, hdr: undefined };
        start = 0;
      }
    }
    const sound = path.join(staging, 'sound.wav');
    if (asset.hasAudio) {
      await run(ffmpeg, [...base, '-ss', from.toFixed(6), '-t', (to - from).toFixed(6), ...inputs, '-i', asset.file, '-map', `0:${asset.audioIndex}`, '-vn', '-ac', '2', '-ar', '48000',
        '-af', `asetpts=PTS-STARTPTS,apad,atrim=end=${length.toFixed(6)}${work.reverse ? ',areverse' : ''}`, '-c:a', 'pcm_s16le', sound], { quiet: true, signal });
    }
    const temp = path.join(staging, path.basename(file));
    await run(ffmpeg, [...base, ...(video ? ['-i', source.file] : []), ...(asset.hasAudio ? ['-i', sound] : []),
      ...(video ? ['-map', '0:v:0', '-c:v', 'copy'] : []), ...(asset.hasAudio ? ['-map', `${video ? 1 : 0}:a:0`, '-c:a', ...(work.person ? ['libopus'] : ['aac']), '-b:a', '192k'] : []), ...(work.person ? [] : ['-movflags', '+faststart']), temp], { quiet: true, signal });
    await fs.rename(temp, file);
    advance(1);
  } finally { await fs.rm(staging, { recursive: true, force: true }).catch(() => {}); }
  return file;
}

// The browser records in its own format. The voice is kept as an ordinary M4A file.
async function saveRecording(data, skip, folder) {
  await fs.mkdir(folder, { recursive: true });
  const raw = path.join(folder, `.${randomUUID()}.webm`);
  const taken = new Set((await fs.readdir(folder)).map((name) => name.toLowerCase()));
  let number = 1;
  while (taken.has(`voice-over ${number}.m4a`)) number++;
  const file = path.join(folder, `Voice-over ${number}.m4a`);
  const temp = path.join(folder, `.${randomUUID()}.m4a`);
  try {
    await fs.writeFile(raw, data);
    // Two channels: FFmpeg's encoder can hang on one channel at this quality.
    await run(ffmpeg, [...base, '-i', raw, '-map', '0:a:0', '-vn', '-ac', '2', '-af', ['aresample=48000',
      ...(skip >= 0.001 ? [`atrim=start=${skip.toFixed(4)}`, 'asetpts=PTS-STARTPTS'] : [])].join(','),
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', temp], { quiet: true });
    await fs.rename(temp, file);
  } finally { await Promise.all([raw, temp].map((name) => fs.rm(name, { force: true }).catch(() => {}))); }
  return file;
}

const step = 0.01;

// Where the beats of a piece of music are. The onsets give the tempo, then the best evenly spaced path through them is followed.
async function findBeats(asset) {
  const rate = 11025;
  const hop = Math.round(rate * step);
  const levels = [];
  let low = 0;
  let sums = [0, 0];
  let count = 0;
  let remainder = Buffer.alloc(0);
  await run(ffmpeg, [...base, ...inputs, '-i', asset.file, '-map', `0:${asset.audioIndex}`, '-vn', '-ac', '1', '-ar', String(rate), '-f', 's16le', 'pipe:1'], {
    quiet: true, onOutput(chunk) {
      const buffer = remainder.length ? Buffer.concat([remainder, chunk]) : chunk;
      const length = buffer.length - buffer.length % 2;
      for (let at = 0; at < length; at += 2) {
        const value = buffer.readInt16LE(at) / 32768;
        low += (value - low) * 0.08;
        sums[0] += low * low;
        sums[1] += (value - low) ** 2;
        if (++count < hop) continue;
        levels.push(sums.map((sum) => Math.log(1e-5 + sum / hop)));
        sums = [0, 0];
        count = 0;
      }
      remainder = buffer.subarray(length);
    } });
  // One step is a whole number of samples, so it is a little shorter than a hundredth of a second.
  const real = hop / rate / step;
  return beatsOf(levels.map((level, index) => index < 2 ? 0 : Math.max(0, level[0] - levels[index - 2][0]) * 1.5 + Math.max(0, level[1] - levels[index - 2][1]))).map((time) => Math.round(time * real * 1000) / 1000);
}

function beatsOf(rise) {
  const count = rise.length;
  if (count < 200 || !rise.some((value) => value > 0)) return [];
  // Loud and quiet parts count the same.
  let mean = 0;
  const onsets = rise.map((value) => { mean += (value - mean) * 0.01; return value / (mean + 0.05); });
  let best = 0;
  let period = 50;
  for (let lag = 33; lag <= 100; lag++) {
    let sum = 0;
    for (let index = lag; index < count; index++) sum += onsets[index] * (onsets[index - lag] + 0.5 * (onsets[index - lag - 1] ?? 0) + 0.5 * (onsets[index - lag + 1] ?? 0));
    const score = sum / (count - lag) * Math.exp(-0.5 * (Math.log2(lag / 50) / 0.7) ** 2);
    if (score > best) { best = score; period = lag; }
  }
  const score = [];
  const previous = [];
  for (let index = 0; index < count; index++) {
    let top = 0;
    let from = -1;
    for (let gap = Math.round(period * 0.7); gap <= Math.round(period * 1.4) && gap <= index; gap++) {
      const value = score[index - gap] - 30 * Math.log(gap / period) ** 2;
      if (value > top) { top = value; from = index - gap; }
    }
    score.push(top + onsets[index]);
    previous.push(from);
  }
  let at = count - 1;
  for (let index = Math.max(0, count - period); index < count; index++) if (score[index] > score[at]) at = index;
  const beats = [];
  for (; at >= 0; at = previous[at]) beats.unshift(Math.round(Math.max(0, at - 3) * step * 100) / 100);
  return beats;
}

module.exports = { beatsOf, findBeats, safeName, saveRecording, workedCopy };
