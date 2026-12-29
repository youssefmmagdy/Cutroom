// Measures what every voice effect does to a spoken sentence: node scripts/measure-voices.cjs <speech.wav> [name ...]
// Change of length and delay of the words in milliseconds, highest sample, loudness against the plain voice, and the closest other effect.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { voiceEffects } = require('../src/renderer/voice-effects.js');

const ffmpeg = path.join(__dirname, '../vendor/ffmpeg/ffmpeg.exe');
const run = (args) => new Promise((resolve, reject) => {
  const parts = [];
  let words = '';
  const child = spawn(ffmpeg, ['-v', 'error', ...args], { windowsHide: true });
  child.stdout.on('data', (part) => parts.push(part));
  child.stderr.on('data', (part) => { words += part; });
  child.on('exit', (code) => code ? reject(new Error(words)) : resolve(Buffer.concat(parts)));
});
// The same steps as in the app, encoder included, on the first six seconds. Both sides one after the other.
async function voiced(file, filters, folder, name) {
  const made = path.join(folder, `${name}.m4a`);
  await run(['-y', '-t', '6', '-i', file, '-vn', '-ac', '2', '-af', `aresample=48000:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,${filters}`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', made]);
  const { buffer, byteOffset, length } = await run(['-i', made, '-f', 'f32le', '-ac', '2', '-ar', '48000', 'pipe:1']);
  const both = new Float32Array(buffer.slice(byteOffset, byteOffset + length - length % 8));
  const side = (one) => Float32Array.from({ length: both.length / 2 }, (_, index) => both[index * 2 + one]);
  const [left, right] = [side(0), side(1)];
  return { left, right, middle: left.map((value, index) => (value + right[index]) / 2), peak: both.reduce((high, value) => Math.max(high, Math.abs(value)), 0) };
}
// The loudness in steps of 2 ms, without the slow part: what matters are the beginnings.
function starts(data) {
  const steps = Array.from({ length: Math.floor(data.length / 96) }, (_, index) => { let sum = 0; for (let at = index * 96; at < index * 96 + 96; at++) sum += data[at] ** 2; return Math.sqrt(sum / 96); });
  return steps.map((value, index) => { let [now, before] = [0, 0]; for (let one = 0; one < 6; one++) { now += steps[index + one] ?? 0; before += steps[index - 1 - one] ?? 0; } return Math.max(0, now - before); });
}
function delayOf(plain, other) {
  const [a, b] = [starts(plain), starts(other)];
  let best = [0, -1];
  for (let shift = -60; shift <= 60; shift++) { let sum = 0; for (let index = 60; index < Math.min(a.length, b.length) - 60; index++) sum += a[index] * b[index + shift]; if (sum > best[1]) best = [shift * 2, sum]; }
  return best[0];
}
// What an ear gets: how loud each of 40 pitches is in every 43 milliseconds, down to 45 decibels under the loudest.
const size = 2048;
const angles = Array.from({ length: size / 2 }, (_, index) => [Math.cos(2 * Math.PI * index / size), -Math.sin(2 * Math.PI * index / size)]);
function transform(real, imaginary) {
  for (let index = 1, other = 0; index < size; index++) { let bit = size >> 1; for (; other & bit; bit >>= 1) other ^= bit; other ^= bit; if (index < other) { [real[index], real[other]] = [real[other], real[index]]; } }
  for (let length = 2; length <= size; length <<= 1) for (let from = 0; from < size; from += length) for (let index = 0; index < length / 2; index++) {
    const [cos, sin] = angles[index * size / length];
    const [a, b] = [from + index, from + index + length / 2];
    const [x, y] = [real[b] * cos - imaginary[b] * sin, real[b] * sin + imaginary[b] * cos];
    real[b] = real[a] - x; imaginary[b] = imaginary[a] - y; real[a] += x; imaginary[a] += y;
  }
}
const edges = Array.from({ length: 41 }, (_, index) => Math.round(100 * 120 ** (index / 40) * size / 48000));
function picture(data) {
  const cells = [];
  for (let from = 0; from + size <= data.length; from += size) {
    const real = Float64Array.from({ length: size }, (_, index) => data[from + index] * (0.5 - 0.5 * Math.cos(2 * Math.PI * index / size)));
    const imaginary = new Float64Array(size);
    transform(real, imaginary);
    for (let band = 0; band < 40; band++) { let sum = 1e-12; for (let bin = edges[band]; bin < Math.max(edges[band] + 1, edges[band + 1]); bin++) sum += real[bin] ** 2 + imaginary[bin] ** 2; cells.push(10 * Math.log10(sum)); }
  }
  const top = [...cells].sort((a, b) => b - a)[Math.floor(cells.length / 200)];
  return cells.map((value) => Math.max(-45, value - top));
}
// Mean difference in decibels where at least one of them can be heard. Two sides that differ count too.
function apart(a, b) {
  let [sum, count] = [0, 0];
  for (let index = 0; index < Math.min(a.sound.length, b.sound.length); index++) if (a.sound[index] > -45 || b.sound[index] > -45) { sum += Math.abs(a.sound[index] - b.sound[index]); count++; }
  return sum / count + Math.abs(Math.max(-30, a.sides) - Math.max(-30, b.sides)) / 5;
}
const loudness = (data) => 10 * Math.log10(data.reduce((sum, value) => sum + value * value, 0) / data.length + 1e-12);

async function measureVoices(file, names = Object.keys(voiceEffects)) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-voices-'));
  try {
    const plain = await voiced(file, 'anull', folder, 'plain');
    const result = [];
    const waiting = [...names];
    await Promise.all([0, 1, 2].map(async () => {
      for (let name = waiting.shift(); name; name = waiting.shift()) {
        const made = await voiced(file, voiceEffects[name][1], folder, name);
        result.push([name, { longer: (made.left.length - plain.left.length) / 48, delay: delayOf(plain.middle, made.middle), peak: made.peak, loud: loudness(made.middle) - loudness(plain.middle),
          sides: loudness(made.left.map((value, index) => value - made.right[index])) - loudness(made.middle), first: Math.max(...made.left.subarray(0, 240).map(Math.abs)), sound: picture(made.middle) }]);
      }
    }));
    const order = result.sort((a, b) => names.indexOf(a[0]) - names.indexOf(b[0]));
    for (const [name, one] of order) one.near = order.filter(([other]) => other !== name).map(([other, two]) => [other, apart(one, two)]).sort((a, b) => a[1] - b[1])[0];
    return order;
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}
module.exports = { measureVoices };

if (require.main === module) measureVoices(process.argv[2], process.argv.length > 3 ? process.argv.slice(3) : undefined).then((all) => {
  for (const [name, { longer, delay, peak, loud, sides, first, near }] of all) console.log(name.padEnd(11), `${longer.toFixed(1)}`.padStart(7), `${delay}`.padStart(4), peak.toFixed(2), loud.toFixed(1).padStart(6), sides.toFixed(0).padStart(5), first.toFixed(3), near?.[0], near?.[1].toFixed(1));
});
