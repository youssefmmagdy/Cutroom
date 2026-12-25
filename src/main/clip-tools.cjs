// Makes new media files from what is on the timeline: a clip that runs backwards, and a recorded voice.
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { base, ffmpeg, inputs, run } = require('./media.cjs');

const reverseLimit = 600;
const videoOut = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-bf', '0', '-g', '15', '-pix_fmt', 'yuv420p'];
const exists = (file) => fs.access(file).then(() => true, () => false);
const safeName = (name) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').trim().slice(0, 80) || 'Clip';

// Frames can only be turned around in memory, so a clip is taken apart into short pieces, last one first.
async function reversedCopy(asset, from, to, folder) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) throw new Error('This clip cannot be reversed.');
  if (to - from > reverseLimit) throw new Error('Clips up to 10 minutes can be reversed. Split this one first.');
  if (asset.transparent && asset.kind === 'video') throw new Error('A see-through video cannot be reversed.');
  const hash = createHash('sha256').update(`reverse ${asset.fingerprint} ${from.toFixed(4)} ${to.toFixed(4)}`).digest('hex').slice(0, 16);
  const place = path.join(folder, hash);
  const video = asset.kind === 'video';
  const file = path.join(place, `${safeName(path.parse(asset.name).name)} reversed.${video ? 'mp4' : 'm4a'}`);
  if (await exists(file)) return file;
  await fs.mkdir(place, { recursive: true });
  const staging = await fs.mkdtemp(path.join(place, 'work-'));
  try {
    const fps = Math.min(60, asset.fps || 30);
    const count = Math.max(1, Math.ceil((to - from) * fps - 0.001));
    const length = video ? count / fps : to - from;
    const parts = [];
    if (video) {
      const size = Math.max(4, Math.min(Math.round(fps), Math.floor(260e6 / (asset.width * asset.height * 1.5))));
      for (let start = Math.floor((count - 1) / size) * size; start >= 0; start -= size) {
        const frames = Math.min(size, count - start);
        const part = path.join(staging, `${parts.length}.mp4`);
        await run(ffmpeg, [...base, '-ss', (from + start / fps).toFixed(6), '-t', ((frames + 2) / fps).toFixed(6), ...inputs, '-i', asset.file, '-map', `0:${asset.videoIndex}`,
          '-vf', `setpts=PTS-STARTPTS,fps=${fps}:start_time=0,tpad=stop=${frames}:stop_mode=clone,trim=end_frame=${frames},reverse,setpts=N/(${fps}*TB),setsar=1`, '-an', ...videoOut, part], { quiet: true });
        parts.push(part);
      }
      await fs.writeFile(path.join(staging, 'list.txt'), parts.map((part) => `file '${path.basename(part)}'`).join('\n'));
    }
    const sound = path.join(staging, 'sound.wav');
    if (asset.hasAudio) {
      await run(ffmpeg, [...base, '-ss', from.toFixed(6), '-t', (to - from).toFixed(6), ...inputs, '-i', asset.file, '-map', `0:${asset.audioIndex}`, '-vn', '-ac', '2', '-ar', '48000',
        '-af', `asetpts=PTS-STARTPTS,apad,atrim=end=${length.toFixed(6)},areverse`, '-c:a', 'pcm_s16le', sound], { quiet: true });
    }
    const temp = path.join(staging, path.basename(file));
    await run(ffmpeg, [...base, ...(video ? ['-f', 'concat', '-safe', '0', '-i', path.join(staging, 'list.txt')] : []), ...(asset.hasAudio ? ['-i', sound] : []),
      ...(video ? ['-map', '0:v:0', '-c:v', 'copy'] : []), ...(asset.hasAudio ? ['-map', `${video ? 1 : 0}:a:0`, '-c:a', 'aac', '-b:a', '192k'] : []), '-movflags', '+faststart', temp], { quiet: true });
    await fs.rename(temp, file);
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
  return beatsOf(levels.map((level, index) => index < 2 ? 0 : Math.max(0, level[0] - levels[index - 2][0]) * 1.5 + Math.max(0, level[1] - levels[index - 2][1])));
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

module.exports = { beatsOf, findBeats, reversedCopy, saveRecording };
