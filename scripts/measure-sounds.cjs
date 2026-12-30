// Measures the built-in sounds, since a program cannot listen: node scripts/measure-sounds.cjs [folder] [name ...]
// Length, peak, loudness of the loudest moment, attack, brightness, how loud it still is at its end, and which sounds are closest to each other.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const rate = 48000;
const ffmpeg = path.join(__dirname, '../vendor/ffmpeg/ffmpeg.exe');
const bands = 18;
const slices = 16;

// One run of FFmpeg for many files, because every start takes a moment.
function readAll(files) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-sounds-'));
  try {
    const result = [];
    for (let from = 0; from < files.length; from += 40) {
      const some = files.slice(from, from + 40);
      const outputs = some.map((_, index) => path.join(folder, `${from + index}.raw`));
      const { status, stderr } = spawnSync(ffmpeg, ['-v', 'error', ...some.flatMap((file) => ['-i', file]), ...outputs.flatMap((file, index) => ['-map', `${index}:a`, '-f', 'f32le', '-ac', '1', '-ar', String(rate), file])], { windowsHide: true });
      if (status !== 0) throw new Error(String(stderr));
      for (const file of outputs) { const { buffer, byteOffset, length } = fs.readFileSync(file); result.push(new Float32Array(buffer.slice(byteOffset, byteOffset + length - length % 4))); }
    }
    return result;
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}
// The strength in bands from 60 Hz to 11 kHz, by one resonator per band.
function spectrum(data, from, to) {
  return Array.from({ length: bands }, (_, band) => {
    const hertz = 60 * (11000 / 60) ** (band / (bands - 1));
    const w = 2 * Math.PI * hertz / rate;
    const r = 1 - Math.PI * hertz * 0.18 / rate;
    let [one, two, sum] = [0, 0, 0];
    for (let index = from; index < to; index++) { const next = data[index] * (1 - r) + 2 * r * Math.cos(w) * one - r * r * two; two = one; one = next; sum += next * next; }
    return Math.sqrt(sum / Math.max(1, to - from));
  });
}
function measure(data) {
  const seconds = data.length / rate;
  let peak = 0;
  let at = 0;
  for (let index = 0; index < data.length; index++) if (Math.abs(data[index]) > peak) { peak = Math.abs(data[index]); at = index; }
  const step = Math.round(rate * 0.05);
  let loudest = 0;
  for (let from = 0; from < data.length; from += step >> 1) { let sum = 0; for (let index = from; index < Math.min(data.length, from + step); index++) sum += data[index] ** 2; loudest = Math.max(loudest, Math.sqrt(sum / step)); }
  const start = data.findIndex((value) => Math.abs(value) > peak * 0.1);
  const edge = (from, to) => Math.max(0, ...Array.from(data.subarray(Math.max(0, from), to), Math.abs)) / peak;
  // Its shape: bands over time, in decibels under its own maximum, and its length.
  const size = data.length / slices;
  const grid = Array.from({ length: slices }, (_, slice) => spectrum(data, Math.floor(slice * size), Math.floor((slice + 1) * size))).flat();
  const top = Math.max(...grid);
  const total = grid.reduce((sum, value) => sum + value, 0);
  const bright = grid.reduce((sum, value, index) => sum + value / total * (index % bands), 0) / (bands - 1);
  // Its rhythm: how strongly the loudness itself goes up and down, from one to a hundred times a second.
  const slow = Math.round(rate / 400);
  const level = Array.from({ length: Math.floor(data.length / slow) }, (_, index) => { let sum = 0; for (let one = 0; one < slow; one++) sum += Math.abs(data[index * slow + one]); return sum / slow; });
  const mean = level.reduce((sum, value) => sum + value, 0) / level.length;
  const smooth = (hertz) => { const part = 1 - Math.exp(-2 * Math.PI * hertz / 400); let one = mean; let two = mean; return level.map((value) => { one += (value - one) * part; two += (one - two) * part; return two; }); };
  const speeds = [1, 2, 4, 8, 16, 32, 64].map(smooth);
  const beats = speeds.slice(1).map((fast, index) => Math.min(1.5, Math.sqrt(fast.reduce((sum, value, at) => sum + (value - speeds[index][at]) ** 2, 0) / level.length) / mean * 2));
  return { seconds, peak, loud: 20 * Math.log10(loudest), attack: (at - start) / rate, bright: 60 * (11000 / 60) ** bright, last: edge(data.length - 24, data.length),
    beats, shape: grid.map((value) => Math.max(-48, 20 * Math.log10(value / top + 1e-9)) / 48) };
}
// 0 is the same sound. Length counts too: half as long is as far apart as a sixth of the picture.
const apart = (a, b) => Math.sqrt(a.shape.reduce((sum, value, index) => sum + (value - b.shape[index]) ** 2, 0) / a.shape.length) + 0.25 * Math.sqrt(a.beats.reduce((sum, value, index) => sum + (value - b.beats[index]) ** 2, 0) / a.beats.length) + 0.16 * Math.abs(Math.log2(a.seconds / b.seconds));
const measureAll = (folder, files) => readAll(files.map((file) => path.join(folder, file))).map((data, index) => [path.parse(files[index]).name, measure(data)]);
module.exports = { apart, measureAll };

if (require.main === module) {
  const [folder = path.join(__dirname, '../assets/sounds'), ...names] = process.argv.slice(2);
  const files = fs.readdirSync(folder).filter((file) => /\.(ogg|flac)$/.test(file));
  const all = measureAll(folder, files);
  for (const [name, one] of all) if (!names.length || names.includes(name)) {
    const near = all.filter(([other]) => other !== name).map(([other, value]) => [other, apart(one, value)]).sort((a, b) => a[1] - b[1])[0] ?? ['', 1];
    console.log([name.padEnd(17), one.seconds.toFixed(2), one.peak.toFixed(2), one.loud.toFixed(0), one.attack.toFixed(3), `${Math.round(one.bright)}`.padStart(5), one.last.toFixed(3), `${near[0]} ${near[1].toFixed(3)}`].join(' '));
  }
}
