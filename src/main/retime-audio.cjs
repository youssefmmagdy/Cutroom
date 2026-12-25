// Plays a sound along a speed curve. FFmpeg can only change the speed of a whole file, so the samples are placed here.
const fs = require('node:fs/promises');
const { clipLength, speedPieces } = require('../renderer/project-model.js');

const rate = 48000;
const frameBytes = 8;

// Reads stereo samples from a raw file, a large block at a time. Moments outside the file are silent.
function createReader(file, total) {
  const size = 1 << 20;
  let from = -1;
  let block = new Float32Array(0);
  return {
    async cover(start, end) {
      if (start >= from && end <= from + block.length / 2 && from >= 0) return;
      from = Math.max(0, start - 8192);
      const frames = Math.max(0, Math.min(size, total - from));
      const data = Buffer.alloc(frames * frameBytes);
      const { bytesRead } = frames ? await file.read(data, 0, data.length, from * frameBytes) : { bytesRead: 0 };
      block = new Float32Array(data.buffer, data.byteOffset, Math.floor(bytesRead / 4));
    },
    at: (frame, side) => block[(frame - from) * 2 + side] ?? 0
  };
}

// The source frame for each moment of the clip. Moments only go forward, so the pieces are walked once.
function createMap(clip) {
  const pieces = speedPieces(clip, clip.in, clip.out);
  let index = 0;
  let before = 0;
  return (time) => {
    while (index < pieces.length - 1 && time > before + pieces[index].length) before += pieces[index++].length;
    const { from, speed, change } = pieces[index];
    const local = time - before;
    return (from - clip.in + (Math.abs(change) < 0.000001 ? local * speed : speed * Math.expm1(change * local) / change)) * rate;
  };
}

// `source` and `target` are raw 48 kHz stereo files. With `pitch` the voice keeps its height: short windows of sound are
// laid over each other, each moved a little to where it fits the one before.
async function retimeAudio(clip, source, target, pitch, signal) {
  const [input, output] = [await fs.open(source, 'r'), await fs.open(target, 'w')];
  try {
    const total = Math.floor((await input.stat()).size / frameBytes);
    const reader = createReader(input, total);
    const place = createMap(clip);
    const frames = Math.round(clipLength(clip) * rate);
    const hop = 1024;
    const reach = 480;
    const shape = Float32Array.from({ length: hop }, (_, index) => 0.5 - 0.5 * Math.cos(Math.PI * (index + 0.5) / hop));
    let tail = new Float32Array(hop * 2);
    let last = 0;
    for (let start = 0; start < frames; start += hop) {
      signal?.throwIfAborted();
      const result = new Float32Array(hop * 2);
      if (!pitch) {
        const positions = Array.from({ length: hop }, (_, index) => place((start + index) / rate));
        await reader.cover(Math.max(0, Math.floor(positions[0])), Math.ceil(positions.at(-1)) + 2);
        for (let index = 0; index < hop; index++) {
          const [frame, part] = [Math.floor(positions[index]), positions[index] % 1];
          // A faster stretch skips samples, so the ones in between are averaged to keep it clean.
          const width = Math.max(1, Math.round((positions[index + 1] ?? positions[index] + (positions[index] - positions[index - 1])) - positions[index]));
          for (const side of [0, 1]) {
            let sum = 0;
            for (let extra = 0; extra < width; extra++) sum += reader.at(frame + extra, side) * (1 - part) + reader.at(frame + extra + 1, side) * part;
            result[index * 2 + side] = sum / width;
          }
        }
      } else {
        const wanted = Math.round(place(start / rate));
        await reader.cover(Math.max(0, Math.min(wanted, last) - reach), Math.max(wanted, last) + reach + hop * 2);
        let best = wanted;
        if (start && Math.abs(wanted - last) > 2) {
          let score = -Infinity;
          const compare = (shift, step) => {
            let same = 0;
            let energy = 1e-6;
            for (let index = 0; index < hop; index += step) {
              const here = reader.at(wanted + shift + index, 0) + reader.at(wanted + shift + index, 1);
              same += here * (reader.at(last + index, 0) + reader.at(last + index, 1));
              energy += here * here;
            }
            return same / Math.sqrt(energy);
          };
          const look = (from, to, step, detail) => {
            for (let shift = from; shift <= to; shift += step) {
              if (wanted + shift < 0) continue;
              const found = compare(shift, detail);
              if (found > score) { score = found; best = wanted + shift; }
            }
          };
          look(-reach, reach, 8, 6);
          const near = best - wanted;
          score = -Infinity;
          look(near - 8, near + 8, 1, 3);
        } else if (start) best = last;
        const next = new Float32Array(hop * 2);
        for (let index = 0; index < hop; index++) for (const side of [0, 1]) {
          const rise = start ? shape[index] : 1;
          result[index * 2 + side] = tail[index * 2 + side] + reader.at(best + index, side) * rise;
          next[index * 2 + side] = reader.at(best + hop + index, side) * (1 - shape[index]);
        }
        tail = next;
        last = best + hop;
      }
      const count = Math.min(hop, frames - start);
      await output.write(Buffer.from(result.buffer, 0, count * frameBytes));
    }
  } finally { await Promise.all([input.close(), output.close()]); }
}

module.exports = { retimeAudio };
