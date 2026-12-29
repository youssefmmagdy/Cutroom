// Room tone and music that fits, measured in finished files.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { encode } = require('../scripts/test-fixtures.cjs');
const media = require('../src/main/media.cjs');
const { renderMovie } = require('../src/main/render.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { fitMusic, measureSides, roomTone } = require('../src/main/sound-tools.cjs');
const { createActions } = require('../src/main/claude-actions.cjs');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { evaluate, splitClip } = require('../src/renderer/project-model.js');
const { fitNote, musicWish, withMusic } = require('../src/renderer/music-fit.js');
const { roomPlaces, withRoom } = require('../src/renderer/room-tone.js');

const rate = 48000;
const near = (value, wanted, room, what = '') => assert.ok(Math.abs(value - wanted) <= room, `${what} ${value} is not ${wanted}`);
const db = (value) => 20 * Math.log10(value + 1e-9);
const rms = (wave, from, to) => { let sum = 0; const [a, b] = [from, to].map((time) => Math.round(time * rate)); for (let index = a; index < b; index++) sum += wave[index] ** 2; return Math.sqrt(sum / (b - a)); };
let seed = 11;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

async function place(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-test-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}
async function save(folder, name, wave) {
  const raw = path.join(folder, `${name}.f32`);
  await fs.writeFile(raw, Buffer.from(wave.buffer));
  const file = path.join(folder, `${name}.wav`);
  await encode(['-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', raw, '-c:a', 'pcm_s24le', file]);
  return media.inspect(file, null, folder);
}
async function sound(folder, project, assets) {
  const destination = path.join(folder, `${randomUUID()}.wav`);
  // Without a goal for the loudness, so levels can be compared.
  await renderMovie({ transitions: [], captions: [], fps: 30, ...project, assets, format: 'wav', destination, loudnessTarget: null, advance() {} });
  const data = await encode(['-i', destination, '-ac', '1', '-ar', String(rate), '-f', 'f32le', 'pipe:1']);
  return new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length));
}
const make = (clips, items, main = []) => ({ name: 'P', items, tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: main, locked: false, hidden: false, muted: false }, { id: 'aa', kind: 'audio', name: 'Audio 1', clips, locked: false, hidden: false, muted: false }], captions: [], transitions: [] });
const checked = (project, assets) => validatedProject({ ...make([], []), canvas: { mode: 'portrait', width: 1080, height: 1920, background: '#000000' }, captionLanguage: 'auto', ...project }, assets);

// Words of 0.4 to 0.9 seconds with pauses, in a room that hisses and hums.
function voice(seconds, { hum = 0.0015, hiss = 0.003, pause = 0.8 } = {}) {
  const wave = new Float32Array(seconds * rate);
  for (let index = 0; index < wave.length; index++) wave[index] = hiss * (chance() * 2 - 1) + hum * Math.sin(2 * Math.PI * 100 * index / rate);
  for (let at = 0.4; at < seconds - 1.2;) {
    const length = 0.4 + chance() * 0.5;
    const pitch = 140 + chance() * 60;
    for (let index = 0; index < length * rate; index++) { const time = index / rate; const shape = Math.min(1, time * 30, (length - time) * 30); let value = 0; for (let part = 1; part < 14; part++) value += Math.sin(2 * Math.PI * pitch * part * time) / part; wave[Math.round(at * rate) + index] += 0.12 * shape * value * (0.7 + 0.3 * Math.sin(2 * Math.PI * 4 * time)); }
    at += length + pause * (0.6 + chance() * 0.8);
  }
  return wave;
}

test('room tone fills gaps, muted places and fades at the level of the recording, without a seam', async (t) => {
  const folder = await place(t);
  const asset = await save(folder, 'talk', voice(30));
  const file = await roomTone(asset, '', folder);
  assert.ok(file);
  assert.equal(await roomTone(asset, '', folder), file, 'it is made once');
  const room = await media.inspect(file, null, folder);
  const assets = new Map([asset, room].map((item) => [item.id, item]));
  // The bare room without a word in it.
  const quiet = Math.hypot(0.003 / Math.sqrt(3), 0.0015 / Math.SQRT2);
  const loop = await encode(['-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', 'pipe:1']);
  const wave = new Float32Array(loop.buffer.slice(loop.byteOffset, loop.byteOffset + loop.length));
  const twice = Float32Array.from([...wave, ...wave.subarray(0, 3 * rate)]);
  for (let at = 0; at < twice.length / rate - 0.2; at += 0.1) near(db(rms(twice, at, at + 0.2)), db(quiet), 1.5, `the loop at ${at.toFixed(1)}`);
  const jumps = (from, to) => { let most = 0; for (let index = from; index < to; index++) most = Math.max(most, Math.abs(twice[index + 1] - twice[index])); return most; };
  assert.ok(jumps(wave.length - 50, wave.length + 50) <= jumps(rate, 10 * rate), 'no jump where it starts again');

  // A gap, a muted clip, a fade at a cut and a long hole of 40 seconds.
  const piece = (id, start, from, to, more) => ({ id, assetId: asset.id, start, in: from, out: to, volume: 0.8, muted: false, ...more });
  const project = make([piece('a', 0, 0, 5), piece('b', 7, 5, 9), piece('c', 11, 9, 12, { muted: true }), piece('d', 14, 12, 17, { fadeOut: 0.4 }), piece('e', 19, 17, 20, { fadeIn: 0.4 }), piece('f', 62, 20, 24)], [asset.id]);
  const plan = roomPlaces(project, assets, 'a');
  assert.deepEqual(plan.places.map(({ start, end }) => [start, end].map((time) => Number(time.toFixed(2)))), [[4.98, 7.02], [10.98, 14.02], [18.6, 19.4], [21.98, 62.02]]);
  near(plan.volume, 0.8, 0.001);
  const next = checked(withRoom(project, assets, plan, room), assets);
  const row = next.tracks.at(-1);
  assert.equal(row.name, 'Room tone');
  assert.deepEqual(next.tracks.slice(0, -1).map(({ clips }) => clips.map(({ id }) => id)), [[], ['a', 'b', 'c', 'd', 'e', 'f']]);
  const made = await sound(folder, next, assets);
  const level = db(quiet * 0.8);
  for (const [from, to] of [[5.05, 6.95], [11.05, 13.95], [22.1, 61.9]]) for (let at = from; at + 0.3 < to; at += 0.15) near(db(rms(made, at, at + 0.3)), level, 1.5, `room at ${at.toFixed(2)}`);
  const silent = await sound(folder, project, assets);
  assert.ok(db(rms(silent, 5.05, 6.95)) < -100);
  for (let index = 0; index < 4.9 * rate; index++) assert.equal(made[index], silent[index]);
  // A second time it takes the place of the first.
  const again = withRoom(next, assets, roomPlaces(next, assets, 'a'), room);
  assert.equal(again.tracks.length, next.tracks.length);
  assert.equal(again.tracks.at(-1).clips.length, row.clips.length);
});

test('without a quiet piece there is no room tone', async (t) => {
  const folder = await place(t);
  const wave = new Float32Array(12 * rate);
  for (let index = 0; index < wave.length; index++) wave[index] = 0.2 * Math.sin(2 * Math.PI * 300 * index / rate) * (0.8 + 0.2 * Math.sin(2 * Math.PI * 3 * index / rate));
  assert.equal(await roomTone(await save(folder, 'full', wave), '', folder), undefined);
  // Complete silence between the words is no room either.
  assert.equal(await roomTone(await save(folder, 'gated', voice(12, { hum: 0, hiss: 0 })), '', folder), undefined);
});

// A click on every beat, a higher one on the first of a bar, over chords that come back after four bars.
function song({ bpm, bars, meter = 4, start = 0.25 }) {
  const beat = 60 / bpm;
  const wave = new Float32Array(Math.round((start + bars * meter * beat + 2.5) * rate));
  const add = (time, length, shape) => { const from = Math.round(time * rate); for (let index = 0; index < length * rate && from + index < wave.length; index++) wave[from + index] += shape(index / rate); };
  const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]];
  for (let number = 0; number < bars * meter; number++) {
    const at = start + number * beat;
    add(at, 0.03, (time) => 0.4 * Math.exp(-time * 150) * Math.sin(2 * Math.PI * (number % meter ? 2500 : 4200) * time));
    add(at, 0.12, (time) => 0.35 * Math.exp(-time * 30) * Math.sin(2 * Math.PI * 70 * time));
    for (const hertz of chords[Math.floor(number / meter) % 4]) add(at, beat * 0.9, (time) => 0.05 * Math.min(1, time * 80, (beat * 0.9 - time) * 80) * Math.sin(2 * Math.PI * hertz * (1 + Math.floor(number / meter / 8) % 2) * time));
  }
  add(start + bars * meter * beat, 2.2, (time) => 0.3 * Math.exp(-time * 2) * Math.sin(2 * Math.PI * 110 * time));
  return wave;
}
// Where the clicks are, and which of them begin a bar.
function clicks(wave) {
  const found = [];
  const high = (index) => wave[index] - 2 * wave[index - 2] + wave[index - 4];
  for (let index = 4; index < wave.length; index++) if (Math.abs(high(index)) > 0.03) {
    let turns = 0;
    for (let next = index; next < index + 480; next++) if (high(next) * high(next + 1) < 0) turns++;
    found.push({ time: index / rate, turns });
    index += 0.15 * rate;
  }
  return found;
}

test('music becomes as long as the video, in whole bars and with an even beat', async (t) => {
  const folder = await place(t);
  const [asset, film] = await Promise.all([save(folder, 'song', song({ bpm: 96, bars: 28 })), save(folder, 'film', new Float32Array(200 * rate))]);
  const assets = new Map([asset, film].map((item) => [item.id, item]));
  const beat = 60 / 96;
  const measure = async (length, more, range) => {
    const project = make([{ id: 'ab', assetId: asset.id, start: 1, in: 0, out: asset.duration, volume: 1, muted: false, ...more }], [asset.id, film.id]);
    project.tracks.push({ id: 'bb', kind: 'audio', name: 'Audio 2', locked: false, hidden: false, muted: false, clips: [{ id: 'fa', assetId: film.id, start: 0, in: 0, out: length, volume: 1, muted: false }] });
    const wanted = musicWish(project, assets, 'ab', range);
    const plan = await fitMusic(asset, wanted.wish);
    const next = checked(withMusic(project, assets, wanted, plan), assets);
    const row = evaluate(next).entries.filter(({ track }) => track.id === 'aa');
    return { plan, wanted, next, row, wave: await sound(folder, next, assets) };
  };
  await Promise.all([36.6, 40.5, 58.2, 118.4].map(async (length) => {
    const { plan, row, wave } = await measure(length);
    assert.ok(plan.steady && !plan.faded, `${length}: ${fitNote(plan)}`);
    assert.ok(row.length > 1);
    near(row[0].start, 1, 1e-6);
    near(row.at(-1).end, length, 0.001, 'the end');
    assert.equal(row[0].clip.in, 0);
    near(row.at(-1).clip.out, asset.duration, 0.35, 'the ending of the music');
    const list = clicks(wave);
    const even = beat / plan.speed;
    assert.ok(list.length > length / even - 10);
    for (let index = 1; index < list.length; index++) near(list[index].time - list[index - 1].time, even, Math.abs(plan.speed - 1) > 0.015 ? 0.02 : 0.004, `${length}: beat ${index}`);
    const strong = list.map(({ turns }) => turns > 65);
    for (let index = 0; index < list.length; index++) assert.equal(strong[index], index % 4 === 0, `${length}: beat ${index} of the bar`);
    // Nothing gets louder or quieter where the pieces meet.
    for (const { start } of row.slice(1)) near(db(rms(wave, start - 0.03, start + 0.03)), db(rms(wave, start - 0.03 + even, start + 0.03 + even)), 6, `${length}: join`);
  }));

  // The range, a volume that changes, and fitting again what was fitted.
  const { next, wanted } = await measure(90, { fadeIn: 0.5, keys: { volume: [{ time: 0, value: 1 }, { time: 10, value: 1 }, { time: 11, value: 0.3 }] } }, { start: 5, end: 45 });
  assert.deepEqual([wanted.start, wanted.end], [5, 45]);
  const pieces = evaluate(next).entries.filter(({ track }) => track.id === 'aa');
  near(pieces.at(-1).end, 45, 0.001);
  assert.equal(pieces[0].clip.fadeIn, 0.5);
  assert.deepEqual(pieces[0].clip.keys.volume.slice(0, 3).map(({ time, value }) => [Math.round(time), value]), [[0, 1], [10, 1], [11, 0.3]]);
  assert.ok(pieces.slice(1).every(({ clip }) => clip.keys.volume.every(({ value }) => value === 0.3)));
  const whole = musicWish(next, assets, pieces[1].clip.id);
  assert.equal(whole.chain.length, pieces.length);
  const refit = withMusic(next, assets, whole, await fitMusic(asset, whole.wish));
  const last = evaluate(checked(refit, assets)).entries.filter(({ track }) => track.id === 'aa').at(-1);
  near(last.end, 90, 0.001);
});

test('sound without a steady beat fades out, and is not made longer', async (t) => {
  const folder = await place(t);
  const asset = await save(folder, 'talk', voice(40));
  const short = await fitMusic(asset, { from: 0, length: 20 });
  assert.deepEqual([short.steady, short.faded, short.pieces.length], [false, true, 1]);
  assert.match(fitNote(short), /No steady beat/);
  assert.deepEqual((await fitMusic(asset, { from: 0, length: 80 })).pieces, []);
  const { left, right } = await measureSides(asset);
  near(left, right, 0.1);
});

test('the AI sets the sound the same way, and a blend mode of a picture is no crossfade', async () => {
  const [film, song, room] = ['a', 'b', 'c'].map((letter) => letter.repeat(32));
  const assets = new Map([[film, { id: film, name: 'talk.mp4', kind: 'video', fps: 30, width: 1080, height: 1920, duration: 60, hasAudio: true }], [song, { id: song, name: 'song.mp3', kind: 'audio', duration: 73, hasAudio: true }],
    [room, { id: room, name: 'Room tone 0123456789ab.wav', kind: 'audio', duration: 30, hasAudio: true }]]);
  const part = (id, from, to, more) => ({ id, assetId: film, in: from, out: to, volume: 1, muted: false, ...more });
  const project = checked(make([{ id: 'd1', assetId: song, start: 0, in: 0, out: 73, volume: 0.3, muted: false }], [film, song], [part('a1', 0, 8), part('a2', 10, 16, { muted: true }), part('a3', 20, 30)]), assets);
  const edit = (...edits) => { const { project: next } = applyEdits(project, assets, edits); return checked(next, assets); };
  const next = edit({ do: 'change', id: 'a1', balance: -0.5, sides: 'left' }, { do: 'set_track', track: 'main', balance: 0.2, tone: { bass: 3 }, even_volume: true }, { do: 'set_loudness', goal: 'podcast', peak: -2 }, { do: 'change', id: 'a2', muted: false }, { do: 'crossfade', id: 'a1' },
    { do: 'set_transition', after: 'a1', kind: 'dissolve' }, { do: 'set_transition', after: 'a2', kind: 'dissolve', sound: false });
  assert.deepEqual([next.tracks[0].clips[0].balance, next.tracks[0].clips[0].sides], [-0.5, 'left']);
  assert.deepEqual([next.tracks[0].balance, next.tracks[0].even], [0.2, true]);
  assert.deepEqual(next.loudness, { goal: 'podcast', peak: -2 });
  assert.deepEqual(next.transitions.map(({ sound: blends }) => blends), [true, undefined]);
  const told = describeProject(next, assets);
  assert.deepEqual(told.loudness, { goal: 'podcast', peak: -2 });
  assert.deepEqual([told.tracks[0].balance, told.tracks[0].even_volume, told.tracks[0].items[0].sides], [0.2, true, 'left']);
  assert.throws(() => edit({ do: 'crossfade', id: 'a3' }), /touches the next clip/);
  assert.throws(() => edit({ do: 'set_loudness', goal: 'radio' }), /goal must be/);

  const asked = [];
  const wish = [];
  const actions = createActions({ project: async () => ({ project, assets }), media: () => assets, announce() {}, roomSound: async (asset, variant) => { asked.push([asset.id, variant]); return assets.get(room); },
    fitMusic: async (_, value) => { wish.push(value); return { pieces: [{ in: 0, out: 10 }, { in: 59, out: 73 }], speed: 1, steady: true, faded: false, bars: -20, join: 0.05 }; }, ask: async (_, { edits }) => ({ next: applyEdits(project, assets, edits) }) });
  const filled = (await actions('fill_room_tone', { id: 'a1', revision: 1 })).next.project;
  assert.deepEqual(asked, [[film, '']]);
  assert.deepEqual(filled.tracks.at(-1).clips.map(({ assetId, start }) => [assetId, start]), [[room, 7.98]]);
  const fitted = (await actions('fit_music', { id: 'd1', revision: 1 })).next.project;
  assert.deepEqual(wish, [{ from: 0, length: 24 }]);
  assert.equal(evaluate(fitted).entries.filter(({ track }) => track.kind === 'audio').at(-1).end, 24);
  await assert.rejects(async () => actions('fit_music', { id: 'a1', revision: 1 }), /sound row/);

  // Projects from before: the blend mode of an overlay stays, also when it is split.
  const overlay = { id: 'ee', kind: 'video', name: 'Video 1', locked: false, hidden: false, muted: false, clips: [part('f1', 0, 6, { start: 0, blend: 'screen' })] };
  const old = checked({ ...project, tracks: [overlay, ...project.tracks] }, assets);
  assert.equal(old.tracks[0].clips[0].blend, 'screen');
  const { next: split } = splitClip(old, evaluate(old).entries.find(({ clip }) => clip.id === 'f1'), assets.get(film), 3, 30);
  assert.deepEqual(split.tracks[0].clips.map(({ blend }) => blend), ['screen', 'screen']);
});
