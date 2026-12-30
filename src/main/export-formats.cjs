// The files for professionals: made straight from the drawn pictures, without H.264 in between. And what a graphics chip can code.
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { feed } = require('./people.cjs');
const { base, ffmpeg, run } = require('./media.cjs');
const { endingOf, flavorOf } = require('../renderer/export-kinds.js');

const colorTags = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
// The pictures come as red, green and blue in full range and get the colors of HD video, rounded with care.
const toVideo = (format) => ['-vf', `scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=${format},setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv`];
const prores = (profile, pixels, extra = []) => [...toVideo(pixels), '-c:v', 'prores_ks', '-profile:v', profile, '-vendor', 'apl0', ...extra, ...colorTags];

function videoCoding(format, flavor) {
  if (format === 'prores') return flavor === '4444' ? prores('4', 'yuv444p10le') : prores({ proxy: '0', lt: '1', 422: '2', hq: '3' }[flavor], 'yuv422p10le');
  if (format === 'dnxhr') return [...toVideo('yuv422p'), '-c:v', 'dnxhd', '-profile:v', `dnxhr_${flavor}`, ...colorTags];
  if (flavor === 'prores') return prores('4', 'yuva444p10le', ['-alpha_bits', '16']);
  if (flavor === 'png') return ['-c:v', 'png', '-pred', 'mixed', '-compression_level', '3'];
  return [...toVideo('yuva420p'), '-c:v', 'libvpx-vp9', '-crf', '18', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '5', '-row-mt', '1', '-tile-columns', '2', '-auto-alt-ref', '0', ...colorTags];
}

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
// A new folder can be looked at by Windows for a moment, and then it cannot get its name.
async function moveInto(from, to) {
  for (let turn = 0; ; turn++) try { return await fs.rename(from, to); } catch (error) { if (turn > 9 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error; await wait(200); }
}

async function freeFolder(destination) {
  if (await fs.access(destination).then(() => true, () => false)) throw new Error(`There is something with the name “${path.basename(destination)}” already. Choose another name.`);
}

// `tools` are the parts of render.cjs that every export uses.
async function renderRaw({ assets, project, size, fps, format, flavor: wanted, range, loudnessTarget, peakLimit, destination, signal, advance }, { inPage, sceneOf, frameRange, soundOf }) {
  const flavor = flavorOf(format, wanted);
  const { folder, ending } = endingOf(format, flavor);
  if (folder) await freeFolder(destination);
  const scene = sceneOf(project, assets, size, fps);
  const { width, height, frames } = scene;
  if (format === 'dnxhr' && (width < 256 || height < 120)) throw new Error('DNxHR needs a picture of at least 256 × 120. Choose a larger size.');
  const { first, last } = frameRange(range, frames, fps);
  const length = (last - first) / fps;
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-export-'));
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}${folder ? '' : `.${ending}`}`);
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) cancel();
  try {
    if (folder) await fs.mkdir(output);
    const { mixed, filters } = await soundOf({ project, assets, staging, duration: frames / fps, from: first / fps, length, loudnessTarget, peakLimit, signal: stop.signal, advance: (part) => advance(part * 0.05) });
    const sound = mixed ? ['-af', [...filters, 'aresample=48000', `apad=whole_dur=${length.toFixed(6)}`, `atrim=end_sample=${Math.round(length * 48000)}`].join(',')] : [];
    const coding = flavor === 'webm' ? ['-c:a', 'libopus', '-b:a', '256k'] : ['-c:a', 'pcm_s24le'];
    if (folder && mixed) await run(ffmpeg, [...base, '-i', mixed, ...sound, ...coding, '-rf64', 'auto', path.join(output, 'Sound.wav')], { signal });
    let child;
    const packed = run(ffmpeg, [...base, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-video_size', `${width}x${height}`, '-framerate', String(fps), '-i', 'pipe:0',
      ...(mixed && !folder ? ['-i', mixed, '-map', '0:v:0', '-map', '1:a:0', ...sound, ...coding, '-ar', '48000'] : ['-an']), ...videoCoding(format, flavor),
      ...(ending === 'mov' ? ['-video_track_timescale', String(fps * 1000), '-movflags', '+write_colr'] : []), folder ? path.join(output, 'Picture %05d.png') : output],
    { signal: stop.signal, onStart(started) { child = started; } });
    packed.catch(() => {});
    const drawn = inPage('renderClear', { ...scene, solid: format !== 'clear', write: feed(child), fps, first, last, signal: stop.signal,
      advance: (frame) => advance(0.05 + Math.max(0, Math.min(1, (frame - first) / (last - first))) * 0.93) }).then(() => child.stdin.end());
    await Promise.all([packed, drawn].map((work) => work.catch((error) => { cancel(); throw error; })));
    if (signal?.aborted) throw new Error('Operation cancelled.');
    await moveInto(output, destination);
    return { length, from: first / fps };
  } finally {
    signal?.removeEventListener('abort', cancel);
    await Promise.allSettled([fs.rm(staging, { recursive: true, force: true }), fs.rm(output, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })]);
  }
}

// AV1 is coded only by the graphics chip, because it takes far too long otherwise. One short trial tells which way works here.
const av1Encoders = [['av1_nvenc', '-preset', 'p5'], ['av1_qsv', '-preset', 'medium'], ['av1_amf', '-quality', 'quality']];
let trial;
function av1Encoder() {
  trial ??= (async () => {
    for (const encoder of av1Encoders) {
      const works = await run(ffmpeg, [...base, '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=0.3', '-pix_fmt', 'nv12', '-c:v', ...encoder, '-b:v', '1M', '-f', 'null', '-']).then(() => true, () => false);
      if (works) return encoder;
    }
    return null;
  })();
  return trial;
}

// Codes a nearly perfect film so that the finished file is never larger than the limit and uses the room it has.
// `pack(encoding)` writes `output`. Two passes meet a size well, and what is still over or far under gets another turn.
async function packToSize({ film, fps, plan, limit, staging, output, signal, pack, advance }) {
  const log = path.join(staging, 'passes');
  const coding = (rate, pass) => ['-c:v', 'libx264', '-preset', plan.width * plan.height > 2.1e6 ? 'faster' : 'medium', '-pix_fmt', 'yuv420p', '-b:v', String(Math.round(rate)), '-g', String(fps * 4), '-pass', String(pass), '-passlogfile', log];
  await run(ffmpeg, [...base, ...film, ...coding(plan.bitrate, 1), '-an', '-f', 'null', '-'], { signal });
  advance(0.4);
  const kept = path.join(staging, 'fits.mp4');
  let rate = plan.bitrate;
  let fits;
  let over = Infinity;
  for (let turn = 0; turn < 6; turn++) {
    await pack(coding(rate, 2));
    const { size } = await fs.stat(output);
    const share = size / limit;
    advance(Math.min(1, 0.7 + turn * 0.1));
    if (share > 1) {
      over = rate;
      rate = fits ? Math.sqrt(fits.rate * rate) : rate * 0.95 / share;
      continue;
    }
    // A calm film does not get larger with more bits, and then it has all it needs.
    const grown = !fits || size > fits.size * 1.05;
    if (!fits || size > fits.size) { fits = { rate, size }; await fs.copyFile(output, kept); }
    if (share > 0.93 || !grown || plan.bitrate >= plan.most) break;
    rate = Number.isFinite(over) ? Math.sqrt(rate * over) : rate * Math.min(3, 0.97 / share);
  }
  if (!fits) throw new Error('The video does not fit into this file size. Choose a larger one, or export a part.');
  await fs.copyFile(kept, output);
}

module.exports = { av1Encoder, freeFolder, moveInto, packToSize, renderRaw };
