// Takes a sound apart into the voice and everything else. A small model finds the voice (Spleeter, run by sherpa-onnx). What is
// left when the voice is taken out of the sound is the music, so nothing gets lost: both together are the sound as it was.
const fs = require('node:fs/promises');
const path = require('node:path');
const { base, ffmpeg, inputs, run } = require('./media.cjs');

const rate = 44100;
const program = 'separate/sherpa-onnx-offline-source-separation.exe';
const models = { vocals: 'separate/vocals.fp16.onnx', accompaniment: 'separate/accompaniment.fp16.onnx' };
let find = () => undefined;
let need = () => {};
// `place(name)` says where a downloaded file is, and `ask()` complains when the download is not there.
function useSeparator(place, ask) { find = place; need = ask; }

// Long sounds go through in pieces, which keeps the memory small. Each piece hears a bit of its neighbours.
const piece = 45 * rate;
const around = Math.round(1.5 * rate);
const blend = Math.round(0.05 * rate);
const tail = rate / 2;

function wav(samples) {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + samples.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(samples.length, 40);
  return Buffer.concat([head, samples]);
}
function samplesOf(file) {
  let at = 12;
  while (at + 8 <= file.length && file.toString('latin1', at, at + 4) !== 'data') at += 8 + file.readUInt32LE(at + 4) + file.readUInt32LE(at + 4) % 2;
  if (at + 8 > file.length) throw new Error('The voice could not be separated.');
  return numbers(file.subarray(at + 8, Math.min(file.length, at + 8 + file.readUInt32LE(at + 4))));
}
const numbers = (buffer) => { const list = new Float32Array(buffer.length >> 1); for (let index = 0; index < list.length; index++) list[index] = buffer.readInt16LE(index * 2); return list; };

// One channel through a filter of the second order, as often as asked.
function filtered(data, channel, kind, frequency, times) {
  const angle = 2 * Math.PI * frequency / rate;
  const [cos, alpha] = [Math.cos(angle), Math.sin(angle) / Math.SQRT2];
  const a0 = 1 + alpha;
  const side = kind === 'high' ? (1 + cos) / 2 / a0 : (1 - cos) / 2 / a0;
  const [b0, b1, b2, a1, a2] = [side, kind === 'high' ? -2 * side : 2 * side, side, -2 * cos / a0, (1 - alpha) / a0];
  const step = channel === undefined ? 1 : 2;
  const list = new Float32Array(data.length / step);
  for (let index = 0; index < list.length; index++) list[index] = data[index * step + (channel ?? 0)];
  for (let turn = 0; turn < times; turn++) {
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let index = 0; index < list.length; index++) {
      const x = list[index];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      list[index] = y;
    }
  }
  return list;
}

// The model knows nothing above 11 kHz. There the voice gets the share that it has just below, moment by moment.
function withTreble(sound, voice) {
  const next = Float32Array.from(sound, (_, index) => voice[index] ?? 0);
  const rest = sound.map((value, index) => value - next[index]);
  for (const channel of [0, 1]) {
    const high = filtered(sound, channel, 'high', 11000, 2);
    const [own, other] = [next, rest].map((data) => filtered(filtered(data, channel, 'high', 5000, 2), undefined, 'low', 10500, 1));
    const slow = 1 - Math.exp(-1 / (0.008 * rate));
    let [a, b] = [0, 0];
    for (let index = 0; index < high.length; index++) {
      a += (own[index] ** 2 - a) * slow;
      b += (other[index] ** 2 - b) * slow;
      next[index * 2 + channel] += high[index] * a / (a + b + 1);
    }
  }
  return next;
}

// `voiceOf(samples)` gives the voice of a piece. Reads and writes 16-bit stereo samples without a header.
async function splitSound(source, targets, voiceOf, advance = () => {}) {
  const files = await Promise.all([fs.open(source, 'r'), fs.open(targets.voice, 'w'), fs.open(targets.music, 'w')]);
  try {
    const [input, voiceFile, musicFile] = files;
    const total = Math.floor((await input.stat()).size / 4);
    let before;
    for (let from = 0; from < total; from += piece) {
      const [to, first] = [Math.min(total, from + piece), Math.max(0, from - around)];
      const last = Math.min(total, to + around);
      const bytes = Buffer.alloc((last - first + tail) * 4);
      await input.read(bytes, 0, (last - first) * 4, first * 4);
      const sound = numbers(bytes);
      const voice = withTreble(sound, await voiceOf(bytes));
      const [own, rest] = [Buffer.alloc((to - from) * 4), Buffer.alloc((to - from) * 4)];
      const offset = (from - first) * 2;
      for (let index = 0; index < (to - from) * 2; index++) {
        let value = voice[offset + index];
        if (before && index < blend * 2) value = before[index] + (value - before[index]) * (index >> 1) / blend;
        value = Math.max(-32768, Math.min(32767, Math.round(value)));
        own.writeInt16LE(value, index * 2);
        rest.writeInt16LE(Math.max(-32768, Math.min(32767, sound[offset + index] - value)), index * 2);
      }
      before = voice.slice(offset + (to - from) * 2, offset + (to - from + blend) * 2);
      await voiceFile.write(own);
      await musicFile.write(rest);
      advance(to / total);
    }
  } finally { await Promise.all(files.map((file) => file.close())); }
}

// Writes the voice and the music of a part of `asset` as M4A files into `folder`.
async function separate(asset, from, to, folder, { signal, advance = () => {}, reverse = false } = {}) {
  need();
  const [engine, vocals, accompaniment] = [program, models.vocals, models.accompaniment].map(find);
  const place = (name) => path.join(folder, name);
  // Only names without a folder and paths from here: the program cannot read every letter that a folder's name can have.
  const near = (file) => path.relative(folder, file);
  await run(ffmpeg, [...base, '-ss', from.toFixed(6), '-t', (to - from).toFixed(6), ...inputs, '-i', asset.file, '-map', `0:${asset.audioIndex}`, '-vn', '-ac', '2', '-ar', String(rate),
    '-af', `asetpts=PTS-STARTPTS,apad,atrim=end=${(to - from).toFixed(6)}`, '-f', 's16le', place('all.raw')], { quiet: true, signal });
  await splitSound(place('all.raw'), { voice: place('voice.raw'), music: place('music.raw') }, async (samples) => {
    await fs.writeFile(place('piece.wav'), wav(samples));
    await run(engine, ['--num-threads=4', `--spleeter-vocals=${near(vocals)}`, `--spleeter-accompaniment=${near(accompaniment)}`, '--input-wav=piece.wav', '--output-vocals-wav=own.wav', '--output-accompaniment-wav=rest.wav'],
      { quiet: true, signal, cwd: folder });
    return samplesOf(await fs.readFile(place('own.wav')));
  }, (part) => advance(part * 0.95));
  const made = {};
  for (const name of ['voice', 'music']) {
    made[name] = place(`${name}.m4a`);
    await run(ffmpeg, [...base, '-f', 's16le', '-ar', String(rate), '-ac', '2', '-i', place(`${name}.raw`), ...(reverse ? ['-af', 'areverse'] : []), '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', made[name]], { quiet: true, signal });
  }
  advance(1);
  return made;
}

module.exports = { separate, splitSound, useSeparator };
