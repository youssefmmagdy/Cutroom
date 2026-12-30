// The finished sound in three files: voice, music and effects. They are equally long, start at the same moment, and together
// they are the sound of the video, down to the work of the limiter.
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { base, ffmpeg, run, silentAudio } = require('./media.cjs');
const { freeFolder, moveInto } = require('./export-formats.cjs');
const { evaluate } = require('../renderer/project-model.js');
const { partNames, soundPartOf } = require('../renderer/sound-rows.js');

const piece = 1 << 20;
async function reader(file) {
  const handle = await fs.open(file);
  return { close: () => handle.close(), async at(position, length) { const data = Buffer.alloc(length); await handle.read(data, 0, length, position); return new Float32Array(data.buffer, data.byteOffset, length / 4); } };
}

// The limiter turns the whole mix up and down from moment to moment. The same turns are applied to every part:
// `before` is the mix, `after` the finished sound, both as plain numbers for two sides.
async function applyTurns({ before, after, parts, signal }) {
  const [mix, done] = [await reader(before), await reader(after)];
  const { size } = await fs.stat(after);
  let turn = 1;
  const open = [];
  try {
    for (const { raw, out } of parts) open.push([await reader(raw), await fs.open(out, 'w')]);
    for (let position = 0; position < size; position += piece) {
      if (signal?.aborted) throw new Error('Operation cancelled.');
      const length = Math.min(piece, size - position);
      const [a, b] = [await mix.at(position, length), await done.at(position, length)];
      const turns = new Float32Array(length / 8);
      for (let index = 0; index < turns.length; index++) {
        const [left, right] = [a[index * 2], a[index * 2 + 1]];
        const power = left * left + right * right;
        // Where the mix is nearly silent, the last turn goes on.
        if (power > 1e-9) turn = (left * b[index * 2] + right * b[index * 2 + 1]) / power;
        turns[index] = turn;
      }
      for (const [source, out] of open) {
        const values = await source.at(position, length);
        for (let index = 0; index < turns.length; index++) { values[index * 2] *= turns[index]; values[index * 2 + 1] *= turns[index]; }
        await out.write(Buffer.from(values.buffer, values.byteOffset, length));
      }
    }
  } finally { await Promise.allSettled([mix.close(), done.close(), ...open.flatMap((pair) => pair.map((one) => one.close()))]); }
}

async function renderParts({ project, assets, fps, range, loudnessTarget, peakLimit, destination, signal, advance }, { frameRange, soundOf }) {
  await freeFolder(destination);
  const { duration } = evaluate(project);
  const { first, last } = frameRange(range, Math.max(1, Math.round(duration * fps)), fps);
  const [from, length] = [first / fps, (last - first) / fps];
  const samples = Math.round(length * 48000);
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-export-'));
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}`);
  const whole = Math.max(duration, last / fps);
  const plain = async (file, target, filters = []) => run(ffmpeg, [...base, ...(file ? ['-i', file] : silentAudio(length)), '-af', [...filters, 'aresample=48000', 'aformat=sample_fmts=flt:channel_layouts=stereo', 'apad', `atrim=end_sample=${samples}`].join(','),
    '-f', 'f32le', '-c:a', 'pcm_f32le', target], { signal });
  try {
    const { mixed, filters } = await soundOf({ project, assets, staging, duration: whole, from, length, loudnessTarget, peakLimit, signal, advance: (part) => advance(part * 0.3) });
    if (!mixed) throw new Error('There is no sound in this part of the timeline.');
    const [before, after] = ['before.raw', 'after.raw'].map((name) => path.join(staging, name));
    await plain(mixed, before);
    await plain(mixed, after, filters);
    const parts = [];
    for (const [index, part] of Object.keys(partNames).entries()) {
      const own = path.join(staging, part);
      await fs.mkdir(own);
      const tracks = project.tracks.map((track) => ['video', 'audio'].includes(track.kind) && soundPartOf(track, assets) !== part ? { ...track, muted: true } : track);
      const { mixed: sound } = await soundOf({ project: { ...project, tracks }, assets, staging: own, duration: whole, from, length, signal });
      const raw = path.join(staging, `${part}.raw`);
      await plain(sound, raw);
      parts.push({ part, raw, out: path.join(staging, `${part}.done`) });
      advance(0.3 + (index + 1) * 0.18);
    }
    await applyTurns({ before, after, parts, signal });
    await fs.mkdir(output);
    for (const { part, out } of parts) await run(ffmpeg, [...base, '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', out, '-c:a', 'pcm_s24le', '-rf64', 'auto', path.join(output, `${partNames[part]}.wav`)], { signal });
    if (signal?.aborted) throw new Error('Operation cancelled.');
    await moveInto(output, destination);
    advance(1);
  } finally { await Promise.allSettled([staging, output].map((folder) => fs.rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }))); }
}

module.exports = { renderParts };
