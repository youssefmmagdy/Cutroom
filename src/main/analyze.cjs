// Measures a media file: where people speak, where the picture cuts, and how loud it is.
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const { base, ffmpeg, inputs, run } = require('./media.cjs');

const rate = 16000;
const step = 0.01;
// Pictures are compared as small squares.
const side = 48;
const leastChange = 9;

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

// A long recording has more values than a function takes at once, so they are compared one by one.
const highest = (levels, from = 0, to = levels.length) => { let top = -120; for (let at = from; at < to; at++) top = Math.max(top, levels[at]); return top; };

// Speech runs from energy between 250 and 4000 Hz: 17 dB under the loudest sound nearby counts as quiet.
function speechRuns(levels) {
  const near = Math.round(1.5 / step);
  const top = highest(levels);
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
    level: Math.round(highest(levels, from, to) * 10) / 10 }));
}

// How different two small pictures are. A camera that moves only shifts the picture, so the best shift counts, together with
// the colors. Two frames of one shot stay under about 15 even when the camera shakes. Another shot is far above that.
function plain(one, other) {
  let sum = 0;
  for (let at = 0; at < side * side; at++) sum += Math.abs(one[at] - other[at]);
  return sum / side / side;
}
function shifted(one, other) {
  const apart = (right, down, step) => {
    let sum = 0;
    let count = 0;
    for (let y = Math.max(0, down); y < side + Math.min(0, down); y += step) for (let x = Math.max(0, right); x < side + Math.min(0, right); x += step) {
      sum += Math.abs(one[(y - down) * side + x - right] - other[y * side + x]);
      count++;
    }
    return sum / count;
  };
  let best = { value: Infinity };
  for (let down = -10; down <= 10; down += 2) for (let right = -10; right <= 10; right += 2) {
    const value = apart(right, down, 2);
    if (value < best.value) best = { value, right, down };
  }
  let least = Infinity;
  for (let down = best.down - 1; down <= best.down + 1; down++) for (let right = best.right - 1; right <= best.right + 1; right++) least = Math.min(least, apart(right, down, 1));
  return least;
}
function colorShares(picture) {
  const shares = new Int32Array(48);
  const size = side * side;
  for (let at = 0; at < size; at++) {
    shares[picture[at] >> 4]++;
    shares[16 + Math.max(0, Math.min(15, (picture[size + at] - 64) >> 3))]++;
    shares[32 + Math.max(0, Math.min(15, (picture[2 * size + at] - 64) >> 3))]++;
  }
  return shares;
}
// How far the brightness of a picture spreads around its middle. In a dark shot everything differs less.
function spread(picture) {
  let middle = 0;
  for (let at = 0; at < side * side; at++) middle += picture[at];
  middle /= side * side;
  let sum = 0;
  for (let at = 0; at < side * side; at++) sum += Math.abs(picture[at] - middle);
  return sum / side / side;
}
function difference(one, other) {
  const rough = plain(one, other);
  if (rough < 2.5) return rough;
  const [a, b] = [colorShares(one), colorShares(other)];
  let sum = 0;
  for (let at = 0; at < 48; at++) sum += Math.abs(a[at] - b[at]);
  const strength = Math.max(1, Math.min(3, 32 / Math.max(spread(one), spread(other), 1)));
  return Math.min(rough, shifted(one, other)) * strength + sum / (6 * side * side) * 100;
}

// Where the picture of a video cuts to another shot, in seconds of the file.
async function findShots(asset, { signal, from = 0, to = asset.duration, fps = asset.fps || 30, advance = () => {} } = {}) {
  // On a frame of the file, or every time would be a little off.
  const start = Math.max(0, Math.floor(from * fps) / fps);
  const changes = [];
  const flashes = new Set();
  const last = [];
  let waiting = [];
  // The light preview copy has the same frames and opens much faster.
  const light = asset.proxy && existsSync(asset.proxy);
  await read([...inputs, ...(asset.accelerated && !light ? ['-hwaccel', 'd3d11va'] : []), ...(start ? ['-ss', start.toFixed(6)] : []), '-t', (to - start).toFixed(6), '-i', light ? asset.proxy : asset.file, '-an',
    '-vf', `fps=${fps},scale=${side}:${side}:flags=area,format=yuv444p`, '-f', 'rawvideo'], side * side * 3, (block) => {
    const picture = Buffer.from(block);
    if (last.length) {
      const change = difference(last.at(-1), picture);
      const number = changes.push(change);
      // A flash has the same picture on both sides, so neither of its ends is a cut.
      waiting = waiting.filter(({ due, before, cut, size }) => {
        if (due === number && difference(before, picture) < size / 2) flashes.add(cut);
        return due > number;
      });
      if (change > leastChange) {
        if (last.length === 4 && difference(last[0], picture) < change / 2) flashes.add(number);
        waiting.push({ due: number + 3, before: last.at(-1), cut: number, size: change });
      }
    }
    last.push(picture);
    if (last.length > 4) last.shift();
    if (changes.length % 60 === 0) advance(Math.min(1, changes.length / fps / (to - start)));
  }, signal);
  // A cut stands out from what happens around it, so wild movement is not taken for one.
  return changes.flatMap((change, index) => {
    if (change <= leastChange || flashes.has(index + 1)) return [];
    const around = [...changes.slice(Math.max(0, index - 10), index), ...changes.slice(index + 1, index + 11)].sort((a, b) => a - b);
    if (change < 2 * (around[Math.floor(around.length * 0.8)] ?? 0) + 3 || change < Math.max(...changes.slice(Math.max(0, index - 2), index + 3))) return [];
    return [Math.round((start + (index + 1) / fps) * 1e6) / 1e6];
  }).filter((time) => time > from && time < to);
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
  if (asset.kind === 'video') work.push(findShots(asset, { signal, fps: Math.min(30, asset.fps || 30) }).then((cuts) => { result.cuts = cuts; }));
  await Promise.all(work);
  return result;
}

module.exports = { analyzeFile, findShots, findSpeech, speechRuns };
