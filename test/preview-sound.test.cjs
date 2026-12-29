// The same project played in the hidden app and exported: both have to sound the same. Nothing is seen or heard while it runs.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { promisify } = require('node:util');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { renderMovie } = require('../src/main/render.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { loudnessWish } = require('../src/renderer/loudness-goals.js');

const db = (value) => 20 * Math.log10(Math.max(value, 1e-6));
const slot = 0.01;
// The power of each hundredth of a second, for both ears.
function slots(data, rate) {
  const wave = new Float32Array(data.buffer, data.byteOffset, data.length >> 2);
  const size = Math.round(rate * slot);
  const list = [];
  for (let from = 0; (from + size) * 2 <= wave.length; from += size) {
    const sum = [0, 0];
    for (let index = from * 2; index < (from + size) * 2; index++) sum[index % 2] += wave[index] ** 2;
    list.push(sum.map((value) => value / size));
  }
  return list;
}
const level = (list, from, side) => db(Math.sqrt(list.slice(from, from + 25).reduce((sum, value) => sum + value[side], 0) / 25));

test('the preview and the export sound the same, with every sound tool', async (t) => {
  const media = await fixtures(t);
  const noise = (seed, color) => ['-f', 'lavfi', '-i', `anoisesrc=r=48000:d=8:c=${color}:a=0.12:seed=${seed}`, '-ac', '2', '-c:a', 'pcm_s16le'];
  await Promise.all([media.create('one', 'wav', noise(3, 'pink')), media.create('two', 'wav', noise(9, 'white')),
    media.create('left', 'wav', ['-f', 'lavfi', '-i', "aevalsrc='0.12*sin(2*PI*700*t)*(0.4+0.6*lt(mod(t,1),0.5))|0':s=48000:d=8", '-c:a', 'pcm_s16le'])]);
  const found = [...media.assets.values()];
  const assets = new Map(found.map((asset) => [asset.id, asset]));
  const [one, two, left] = found.map(({ id }) => id);
  const clip = (id, assetId, start, from, to, more) => ({ id, assetId, start, in: from, out: to, volume: 1, muted: false, ...more });
  const project = validatedProject({ name: 'Same sound', items: [one, two, left], captions: [], loudness: { goal: 'podcast' }, tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [] },
    { id: 'a1', kind: 'audio', name: 'Noise', balance: 0.4, volume: 0.8, tone: { bass: 6, clarity: -5, even: 0.3 }, clips: [clip('c1', one, 0, 1, 3.5, { soundBlend: { to: 'c2', duration: 1.2 } }), clip('c2', two, 2.5, 2, 5, { volume: 0.6, fadeOut: 1 })] },
    { id: 'a2', kind: 'audio', name: 'One side', clips: [clip('c3', left, 0.3, 0, 4.5, { sides: 'left', balance: -0.5, volume: 0.9 })] }] }, assets);
  const folder = path.dirname(found[0].file);
  const file = path.join(folder, 'same.cutroom');
  await fs.writeFile(file, JSON.stringify({ version: 11, position: 0, project, sources: found.map(({ id, name, file: source, kind, duration, width, height, fps, sampleRate, hasAudio }) => ({ id, name, relative: path.basename(source), path: source, kind, duration, width, height, fps, sampleRate, hasAudio })) }));
  const [recorded, exported] = [path.join(folder, 'heard.f32'), path.join(folder, `${randomUUID()}.wav`)];
  // Electron takes only one word with a drive letter, so these paths are relative.
  const root = path.resolve(__dirname, '..');
  const near = (place) => path.relative(root, place);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const played = promisify(execFile)(process.execPath, ['scripts/look.cjs', 'scripts/check-sound.cjs', `project=${near(file)}`, `out=${near(recorded)}`, 'until=5.5', 'loud=on', 'ready=5000'], { cwd: root, env, windowsHide: true });
  const [{ stdout }] = await Promise.all([played, renderMovie({ ...project, assets, fps: 30, format: 'wav', destination: exported, ...loudnessWish(project), advance() {} })]);
  const rate = Number(/at (\d+)/.exec(stdout)?.[1]);
  const wanted = slots(await encode(['-i', exported, '-ac', '2', '-ar', '48000', '-f', 'f32le', 'pipe:1']), 48000);
  const heard = slots(await fs.readFile(recorded), rate);
  // Playing starts a moment after the button, so the place where both fit best is looked for.
  let best = { apart: Infinity };
  for (let shift = 0; shift + wanted.length <= heard.length; shift++) {
    let apart = 0;
    for (let index = 0; index < wanted.length; index += 2) for (const side of [0, 1]) apart += Math.abs(Math.sqrt(heard[shift + index][side]) - Math.sqrt(wanted[index][side]));
    if (apart < best.apart) best = { shift, apart };
  }
  const off = [];
  for (let at = 35; at < 440; at += 25) for (const side of [0, 1]) off.push([(at * slot).toFixed(2), side, level(heard, best.shift + at, side) - level(wanted, at, side)]);
  t.diagnostic(`preview against export: ${off.map(([at, side, value]) => `${at}${side ? 'R' : 'L'} ${value.toFixed(1)}`).join(', ')} dB`);
  for (const [at, side, value] of off) assert.ok(Math.abs(value) <= 1, `at ${at} on side ${side}: ${value.toFixed(2)} dB apart`);
});
