// Listens to files for the sound tools: which side has the sound, how the room sounds when nobody speaks, and where music can be cut.
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { speechRuns } = require('./analyze.cjs');
const { findBeats } = require('./clip-tools.cjs');
const { base, ffmpeg, inputs, run, soundFile } = require('./media.cjs');

const db = (power) => 10 * Math.log10(power + 1e-12);

// The sound of a file as numbers. More than one channel comes in turns.
async function samplesOf(source, { rate, channels = 1, from = 0, length, filters = [] }) {
  const parts = [];
  await run(ffmpeg, [...base, ...inputs, ...(from ? ['-ss', from.toFixed(6)] : []), ...(length ? ['-t', length.toFixed(6)] : []), '-i', source.file, '-map', `0:${source.index}`, '-vn', ...(filters.length ? ['-af', filters.join(',')] : []),
    '-ac', String(channels), '-ar', String(rate), '-f', 'f32le', 'pipe:1'], { quiet: true, onOutput: (chunk) => parts.push(chunk) });
  const data = Buffer.concat(parts);
  const wave = new Float32Array(data.length >> 2);
  Buffer.from(wave.buffer).set(data.subarray(0, wave.length * 4));
  return wave;
}

// How loud the left and the right side of a file are, in dB.
async function measureSides(asset) {
  const sums = [0, 0];
  let count = 0;
  let rest = Buffer.alloc(0);
  await run(ffmpeg, [...base, ...inputs, '-i', asset.file, '-map', `0:${asset.audioIndex}`, '-vn', '-ac', '2', '-ar', '8000', '-f', 's16le', 'pipe:1'], { quiet: true, onOutput(chunk) {
    const data = rest.length ? Buffer.concat([rest, chunk]) : chunk;
    const length = data.length - data.length % 4;
    for (let at = 0; at < length; at += 4) { sums[0] += (data.readInt16LE(at) / 32768) ** 2; sums[1] += (data.readInt16LE(at + 2) / 32768) ** 2; count++; }
    rest = data.subarray(length);
  } });
  const [left, right] = sums.map((sum) => Math.round(db(sum / Math.max(1, count)) * 10) / 10);
  return { left, right };
}

const step = 0.01;
const powers = (wave, size) => Array.from({ length: Math.floor(wave.length / size) }, (_, slot) => { let sum = 0; for (let index = slot * size; index < (slot + 1) * size; index++) sum += wave[index] ** 2; return sum / size; });
const longestPiece = 4;
const leastPiece = 0.35;

// The calmest place between the words, as { from, length }, or nothing.
function quietPlace(speechBand, whole) {
  const count = Math.min(speechBand.length, whole.length);
  const runs = speechRuns(speechBand.slice(0, count).map(db));
  if (!runs.length) return undefined;
  const edges = [0, ...runs.flatMap(({ start, end }) => [Math.round(start / step) - 12, Math.round(end / step) + 18]), count];
  const places = [];
  for (let index = 0; index < edges.length; index += 2) {
    const [from, to] = [Math.max(0, edges[index]), Math.min(count, edges[index + 1])];
    const most = longestPiece / step;
    // Long pauses are searched in steps for their calmest part.
    for (let at = from; at + leastPiece / step <= to; at += most / 4) {
      const part = whole.slice(at, Math.min(to, at + most));
      const levels = Array.from({ length: Math.floor(part.length / 5) }, (_, slot) => db(part.slice(slot * 5, slot * 5 + 5).reduce((sum, value) => sum + value, 0) / 5));
      if (levels.length < 6) continue;
      const mean = db(part.reduce((sum, value) => sum + value, 0) / part.length);
      const spread = Math.sqrt(levels.reduce((sum, value) => sum + (value - mean) ** 2, 0) / levels.length);
      places.push({ from: at * step, length: part.length * step, level: mean, spread });
      if (at + most >= to) break;
    }
  }
  const loud = db(whole.reduce((sum, value) => Math.max(sum, value), 0));
  // Complete silence is no room, and what comes near the voice is no pause.
  const fitting = places.filter(({ level, spread }) => level > -85 && level < loud - 15 && spread < 3.5);
  if (!fitting.length) return undefined;
  const lowest = Math.min(...fitting.map(({ level }) => level));
  return fitting.filter(({ level }) => level < lowest + 4).sort((a, b) => b.length - b.spread * 0.3 - (a.length - a.spread * 0.3))[0];
}

// A long sound out of a short one. Grains from changing places are laid over each other, so no rhythm can be heard, and the end
// runs into the beginning. Each new grain is the one of many that goes on best, which keeps a hum in step.
function roomLoop(piece, rate, seconds) {
  const total = piece.length >> 1;
  const grain = Math.min(total, Math.round(rate * Math.max(0.3, Math.min(1.2, total / rate * 0.6))));
  const over = Math.min(Math.round(rate * 0.15), grain >> 2);
  const hop = grain - over;
  const turns = Math.max(2, Math.round(seconds * rate / hop));
  const length = turns * hop;
  const loop = new Float32Array(length * 2);
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const likeness = (a, b) => { let [both, one, other] = [0, 0, 0]; for (let index = 0; index < over; index += 3) { const [x, y] = [piece[(a + index) * 2], piece[(b + index) * 2]]; both += x * y; one += x * x; other += y * y; } return both / Math.sqrt(one * other + 1e-20); };
  const starts = [0];
  const likes = [0];
  for (let turn = 1; turn < turns; turn++) {
    const tail = starts[turn - 1] + hop;
    let best;
    for (let trial = 0; trial < 60; trial++) {
      const at = Math.floor(chance() * (total - grain + 1));
      if (Math.abs(at - tail) < over && total - grain > over * 4) continue;
      // The last grain also has to lead back into the first one.
      const like = turn === turns - 1 ? Math.min(likeness(tail, at), likeness(at + hop, starts[0])) : likeness(tail, at);
      if (!best || like > best.like) best = { at, like };
    }
    starts.push(best?.at ?? 0);
    likes.push(likeness(tail, starts[turn]));
  }
  likes[0] = likeness(starts.at(-1) + hop, starts[0]);
  for (const [turn, from] of starts.entries()) for (let index = 0; index < grain; index++) {
    // The level stays even, also where both grains are alike.
    const curve = (part, like) => { const [a, b] = [Math.sin(part * Math.PI / 2), Math.cos(part * Math.PI / 2)]; return a / Math.sqrt(1 + 2 * a * b * Math.max(-0.5, like)); };
    const weight = index < over ? curve(index / over, likes[turn]) : index >= hop ? curve((grain - index) / over, likes[(turn + 1) % turns]) : 1;
    const to = (turn * hop + index) % length;
    for (const side of [0, 1]) loop[to * 2 + side] += piece[(from + index) * 2 + side] * weight;
  }
  return loop;
}

// The room of a recording as a file that can be repeated without a seam. Nothing when nobody pauses in it.
// The name begins with the recording, so a newer room can take the place of an older one.
const short = (text, length) => createHash('sha256').update(String(text)).digest('hex').slice(0, length);
const roomSeconds = 30;
async function roomTone(asset, variant, folder) {
  const file = path.join(folder, `Room tone ${short(asset.fingerprint, 8)}${short(variant, 4)}.wav`);
  try { await fs.access(file); return file; } catch {}
  const source = await soundFile(asset, variant);
  const rate = 16000;
  const [speech, whole] = await Promise.all([['highpass=f=250', 'lowpass=f=4000'], []].map(async (filters) => powers(await samplesOf(source, { rate, filters }), rate * step)));
  const place = quietPlace(speech, whole);
  if (!place) return undefined;
  const loop = roomLoop(await samplesOf(source, { rate: 48000, channels: 2, from: place.from, length: place.length }), 48000, roomSeconds);
  await fs.mkdir(folder, { recursive: true });
  const [raw, temp] = ['f32', 'wav'].map((extension) => path.join(folder, `.${randomUUID()}.${extension}`));
  try {
    await fs.writeFile(raw, Buffer.from(loop.buffer));
    await run(ffmpeg, [...base, '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', raw, '-c:a', 'pcm_s24le', temp], { quiet: true });
    await fs.rename(temp, file);
  } finally { await Promise.all([raw, temp].map((name) => fs.rm(name, { force: true }).catch(() => {}))); }
  return file;
}

// Music. Cuts lie on beats, and only whole bars are taken out or repeated.
const listenRate = 11025;
const windowSize = 4096;
function spectrum(wave, from) {
  const [real, other] = [new Float64Array(windowSize), new Float64Array(windowSize)];
  for (let index = 0; index < windowSize; index++) real[index] = (wave[from + index] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * index / windowSize));
  for (let index = 1, back = 0; index < windowSize; index++) {
    let bit = windowSize >> 1;
    for (; back & bit; bit >>= 1) back ^= bit;
    back ^= bit;
    if (index < back) [real[index], real[back]] = [real[back], real[index]];
  }
  for (let size = 2; size <= windowSize; size <<= 1) for (let start = 0; start < windowSize; start += size) for (let index = 0; index < size >> 1; index++) {
    const angle = -2 * Math.PI * index / size;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [a, b] = [start + index, start + index + (size >> 1)];
    const [x, y] = [real[b] * cos - other[b] * sin, real[b] * sin + other[b] * cos];
    real[b] = real[a] - x; other[b] = other[a] - y; real[a] += x; other[a] += y;
  }
  return real.subarray(0, windowSize >> 1).map((value, index) => Math.hypot(value, other[index]));
}
// What a beat sounds like: its twelve notes, and how strong low, middle and high sounds are.
function soundOfBeat(wave, time) {
  const levels = spectrum(wave, Math.round(time * listenRate));
  const notes = new Float64Array(12);
  const bands = [0, 0, 0, 0];
  for (let index = 8; index < levels.length; index++) {
    const hertz = index * listenRate / windowSize;
    if (hertz < 1800 && hertz > 60) notes[((Math.round(12 * Math.log2(hertz / 440)) % 12) + 12) % 12] += levels[index];
    bands[hertz < 150 ? 0 : hertz < 600 ? 1 : hertz < 2200 ? 2 : 3] += levels[index] ** 2;
  }
  const size = Math.hypot(...notes) || 1;
  return [...notes.map((value) => value / size), ...bands.map((value) => Math.log10(value + 1e-3) * 0.35)];
}
const apart = (one, other) => Math.sqrt(one.reduce((sum, value, index) => sum + (value - other[index]) ** 2, 0));
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];

// Beats that lie on an even grid are put onto it, which makes them more exact than a single one can be heard.
function steadyBeats(beats, from, end) {
  const list = beats.filter((time) => time >= from - 0.02 && time <= end);
  if (list.length < 12) return undefined;
  const usual = median(list.slice(1).map((time, index) => time - list[index]));
  const even = list.slice(1).filter((time, index) => Math.abs(time - list[index] - usual) <= Math.max(0.021, usual * 0.05)).length / (list.length - 1);
  if (even < 0.85) return undefined;
  const numbers = [0];
  for (let index = 1; index < list.length; index++) numbers.push(numbers.at(-1) + Math.max(1, Math.round((list[index] - list[index - 1]) / usual)));
  const [x, y] = [numbers, list].map((values) => values.reduce((sum, value) => sum + value, 0) / values.length);
  const period = numbers.reduce((sum, number, index) => sum + (number - x) * (list[index] - y), 0) / numbers.reduce((sum, number) => sum + (number - x) ** 2, 0);
  const first = y - x * period;
  const off = numbers.map((number, index) => Math.abs(list[index] - first - number * period)).sort((a, b) => a - b);
  if (off[Math.floor(off.length * 0.9)] > 0.03) return { times: list, period: usual };
  const start = first - Math.floor((first - Math.max(0, from)) / period) * period;
  return { times: Array.from({ length: Math.max(0, Math.floor((end - start) / period + 0.01) + 1) }, (_, index) => start + index * period), period, grid: true };
}

// How clearly the sound pulses at that distance, from 0 to 1. Speech and calm sounds have hardly any pulse.
function pulse(wave, period) {
  const size = Math.round(listenRate * step);
  const levels = powers(wave, size).map((value) => Math.log(1e-6 + value));
  const rise = levels.map((value, index) => index < 2 ? 0 : Math.max(0, value - levels[index - 2]));
  const mean = rise.reduce((sum, value) => sum + value, 0) / rise.length;
  const all = rise.reduce((sum, value) => sum + (value - mean) ** 2, 0) || 1;
  let best = 0;
  for (const times of [1, 2, 4]) for (let lag = Math.round(period * times / step) - 1; lag <= Math.round(period * times / step) + 1; lag++) {
    let sum = 0;
    for (let index = lag; index < rise.length; index++) sum += (rise[index] - mean) * (rise[index - lag] - mean);
    best = Math.max(best, sum / all * rise.length / Math.max(1, rise.length - lag));
  }
  return best;
}

const tempoRoom = 0.04;
// A cut lies a moment before its beat, so the stroke itself is whole.
const beforeBeat = 0.02;
const joinLength = 0.05;

// Which parts of the music make a length: { pieces: [{ in, out, same }], speed, steady, faded }. `same` says that a piece goes over into
// the same sound. All in seconds of the file; `length` is what is wanted there.
function planMusic(wave, beats, { from, length }) {
  const slots = powers(wave, Math.round(listenRate * 0.05)).map(db);
  const top = slots.reduce((most, level) => Math.max(most, level), -120);
  const end = (slots.findLastIndex((level) => level > top - 50) + 1) * 0.05;
  const whole = end - from;
  const cut = (more) => ({ pieces: [{ in: from, out: from + length }], speed: 1, faded: true, steady: false, ...more });
  if (Math.abs(whole - length) < 0.02) return { pieces: [{ in: from, out: from + length }], speed: 1, steady: true, faded: false };
  const found = steadyBeats(beats, from, end);
  const clear = found && pulse(wave, found.period) > 0.2;
  if (!clear) return whole > length ? cut() : { pieces: [], steady: false, short: whole };
  const { times, period } = found;
  const sounds = times.map((time) => soundOfBeat(wave, time));
  const change = (one, other) => { let sum = 0; for (const [shift, weight] of [[-2, 0.5], [-1, 1], [0, 1.5], [1, 1], [2, 0.5]]) sum += weight * apart(sounds[Math.max(0, Math.min(sounds.length - 1, one + shift))], sounds[Math.max(0, Math.min(sounds.length - 1, other + shift))]); return sum; };
  // Three or four beats in a bar: the one whose bars resemble each other more.
  const alike = (beatsApart) => { let sum = 0; for (let index = beatsApart; index < sounds.length; index++) sum += apart(sounds[index], sounds[index - beatsApart]); return sum / (sounds.length - beatsApart); };
  const meter = alike(3) + alike(6) < (alike(4) + alike(8)) * 0.92 ? 3 : 4;
  const bar = meter * period;
  const head = Math.max(meter, Math.min(4 * meter, Math.floor(times.length / 5)));
  // The best place to go over from beat `one` to a beat that many bars later (or earlier). `least` and `most` bound both.
  const place = (bars, least = head, most = times.length - head) => {
    let best;
    const shift = bars * meter;
    for (let one = least; one <= most; one++) {
      const other = one + shift;
      if (other < least || other > most) continue;
      const centre = Math.abs((one + other) / 2 / times.length - 0.5);
      const cost = change(one, other) + centre * 0.4;
      if (!best || cost < best.cost) best = { one, other, cost };
    }
    return best;
  };
  const at = (beat) => Math.max(from, times[beat] - beforeBeat);
  const pieces = (jumps) => {
    const list = [];
    let start = from;
    for (const { one, other } of jumps) { list.push({ in: start, out: at(one), same: soundsSame(wave, at(one), at(other)) }); start = at(other); }
    return [...list, { in: start, out: end }];
  };
  const joinsFor = (bars) => {
    if (!bars) return [];
    if (bars < 0) { const jump = place(-bars); return jump && [jump]; }
    // Longer parts are repeated rather than short ones, because one bar over and over is tiring.
    let best;
    const room = Math.floor((times.length - 2 * head) / meter);
    for (let part = 1; part <= Math.min(room, bars); part++) {
      const [turns, left] = [Math.floor(bars / part), bars % part];
      const back = place(-part);
      if (!back || turns > 120) continue;
      const rest = left ? place(-left, back.other + meter) ?? place(-left) : undefined;
      if (left && (!rest || rest.one <= back.other)) continue;
      const cost = back.cost + (rest?.cost ?? 0) + 2.5 * Math.log2(turns + 1) + 2 / part;
      if (!best || cost < best.cost) best = { jumps: [...Array(turns).fill(back), ...(rest ? [rest] : [])], cost };
    }
    return best?.jumps;
  };
  const lengthOf = (list) => list.reduce((sum, piece) => sum + piece.out - piece.in, 0);
  const bars = Math.round((length - whole) / bar);
  let jumps = joinsFor(bars);
  if (jumps) {
    const list = pieces(jumps);
    const speed = lengthOf(list) / length;
    if (Math.abs(speed - 1) <= tempoRoom) return { pieces: list, speed, steady: true, faded: false, bars, period, grid: Boolean(found.grid) };
  }
  // A short video has no room for the last part of a bar, so the music ends early with a fade.
  jumps = joinsFor(Math.ceil((length - whole) / bar)) ?? jumps;
  if (!jumps) return whole > length ? cut({ steady: true }) : { pieces: [], steady: true, short: whole };
  const list = pieces(jumps);
  let extra = lengthOf(list) - length;
  while (extra > 0 && list.length) { const last = list.at(-1); if (last.out - last.in > extra + 0.3) { last.out -= extra; extra = 0; } else if (list.length > 1) { extra -= last.out - last.in; list.pop(); list.at(-1).out += Math.max(0, -extra); extra = Math.max(0, extra); } else break; }
  return Math.abs(lengthOf(list) - length) < 0.001 ? { pieces: list, speed: 1, steady: true, faded: true, bars, period, grid: Boolean(found.grid) } : cut({ steady: true });
}

// Whether two places hold the very same sound, as in music that was made of loops.
function soundsSame(wave, one, other) {
  const [a, b, size] = [Math.round((one - joinLength / 2) * listenRate), Math.round((other - joinLength / 2) * listenRate), Math.round(joinLength * listenRate)];
  let best = -1;
  for (let shift = -2; shift <= 2; shift++) {
    let [both, first, second] = [0, 0, 0];
    for (let index = 0; index < size; index++) { const [x, y] = [wave[a + index] ?? 0, wave[b + index + shift] ?? 0]; both += x * y; first += x * x; second += y * y; }
    best = Math.max(best, both / Math.sqrt(first * second + 1e-20));
  }
  return best > 0.5;
}

async function fitMusic(asset, wish) {
  const [wave, beats] = await Promise.all([samplesOf({ file: asset.file, index: asset.audioIndex }, { rate: listenRate }), findBeats(asset)]);
  return { ...planMusic(wave, beats, wish), join: joinLength };
}

module.exports = { fitMusic, measureSides, planMusic, quietPlace, roomLoop, roomTone, samplesOf };
