// Measures a media file: where people speak, where the picture cuts, and how loud it is.
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const { base, ffmpeg, inputs, run } = require('./media.cjs');

const rate = 16000;
const step = 0.01;
const wide = 90;
const high = 160;

function read(args, size, use, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, [...base, ...args, 'pipe:1'], { windowsHide: true, signal, stdio: ['ignore', 'pipe', 'ignore'] });
    let rest = Buffer.alloc(0);
    child.stdout.on('data', (data) => {
      rest = rest.length ? Buffer.concat([rest, data]) : data;
      let at = 0;
      for (; at + size <= rest.length; at += size) use(rest.subarray(at, at + size));
      rest = rest.subarray(at);
    });
    child.once('error', reject);
    child.once('close', (code) => code === 0 ? resolve() : reject(new Error('This file could not be measured.')));
  });
}

const median = (values) => values.length ? [...values].sort((a, b) => a - b)[values.length >> 1] : 0;

// Speech runs from energy between 250 and 4000 Hz: 17 dB under the loudest sound nearby counts as quiet.
function speechRuns(levels) {
  const near = Math.round(1.5 / step);
  const top = Math.max(...levels, -120);
  const speaking = levels.map((level, index) => {
    let local = -120;
    for (let other = Math.max(0, index - near); other <= Math.min(levels.length - 1, index + near); other += 5) local = Math.max(local, levels[other]);
    return level > local - 17 && level > top - 38;
  });
  const runs = [];
  for (const [index, on] of speaking.entries()) {
    if (!on) continue;
    const last = runs.at(-1);
    if (last && index - last[1] <= 0.09 / step) last[1] = index + 1;
    else runs.push([index, index + 1]);
  }
  return runs.filter(([from, to]) => to - from >= 0.08 / step).map(([from, to]) => ({ start: from * step, end: to * step,
    level: Math.round(Math.max(...levels.slice(from, to)) * 10) / 10 }));
}

// A cut is a frame that differs from the one before it far more than its neighbours do.
function cutFrames(changes) {
  return changes.flatMap((change, index) => {
    const around = [...changes.slice(Math.max(0, index - 12), index), ...changes.slice(index + 1, index + 13)];
    return change > median(around) * 4 + 1.5 && change >= Math.max(...changes.slice(Math.max(0, index - 3), index + 4)) ? [index + 1] : [];
  });
}

async function findSpeech(asset, signal) {
  const levels = [];
  await read([...inputs, '-i', asset.file, '-vn', '-af', `highpass=f=250,lowpass=f=4000,aresample=${rate}`, '-ac', '1', '-f', 's16le'], rate * step * 2, (block) => {
    let sum = 0;
    for (let at = 0; at < block.length; at += 2) sum += block.readInt16LE(at) ** 2;
    levels.push(10 * Math.log10(sum / (block.length / 2) / 32768 ** 2 + 1e-12));
  }, signal);
  return speechRuns(levels);
}

async function analyzeFile(asset, signal) {
  const result = { speech: [], cuts: [], loudness: null };
  const work = [];
  if (asset.hasAudio) {
    work.push(findSpeech(asset, signal).then((runs) => { result.speech = runs; }));
    let report = '';
    work.push(run(ffmpeg, ['-hide_banner', '-nostdin', ...inputs, '-i', asset.file, '-vn', '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'],
      { signal, onDiagnostic: (data) => { report = (report + data).slice(-4000); } }).then(() => {
      const value = Number(/I:\s+(-?[\d.]+) LUFS/.exec(report.slice(report.lastIndexOf('Integrated loudness')))?.[1]);
      result.loudness = Number.isFinite(value) ? value : null;
    }));
  }
  if (asset.kind === 'video') {
    const fps = Math.min(30, asset.fps || 30);
    const changes = [];
    let previous;
    // The light preview copy has the same frames and opens much faster.
    const light = asset.proxy && existsSync(asset.proxy);
    work.push(read([...inputs, ...(asset.accelerated && !light ? ['-hwaccel', 'd3d11va'] : []), '-i', light ? asset.proxy : asset.file, '-an',
      '-vf', `fps=${fps},scale=${wide}:${high}:flags=fast_bilinear,format=gray`, '-f', 'rawvideo'], wide * high, (block) => {
      if (previous) {
        let sum = 0;
        for (let at = 0; at < block.length; at++) sum += Math.abs(block[at] - previous[at]);
        changes.push(sum / block.length);
      }
      previous = Buffer.from(block);
    }, signal).then(() => { result.cuts = cutFrames(changes).map((index) => index / fps); }));
  }
  await Promise.all(work);
  return result;
}

module.exports = { analyzeFile, findSpeech };
