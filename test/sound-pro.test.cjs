// The sound tools of the professional kind, measured in finished files.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { test } = require('node:test');
const { encode, ffmpeg, fixtures } = require('../scripts/test-fixtures.cjs');
const { measureSound, renderMovie } = require('../src/main/render.cjs');
const { run } = require('../src/main/media.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { isSoundVariant } = require('../src/renderer/voice-effects.js');
const { loudnessWish } = require('../src/renderer/loudness-goals.js');
const { audioGain, audioStems, clipLength, evaluate, splitClip } = require('../src/renderer/project-model.js');

const near = (value, wanted, room = 1e-6, what = '') => assert.ok(Math.abs(value - wanted) <= room, `${what} ${value} is not ${wanted}`);
const db = (value) => 20 * Math.log10(value);
// The sound of a file as numbers, one list for each ear.
async function ears(file) {
  const data = await encode(['-i', file, '-vn', '-ac', '2', '-ar', '48000', '-f', 'f32le', 'pipe:1']);
  const all = new Float32Array(data.buffer, data.byteOffset, data.length >> 2);
  return [0, 1].map((side) => all.filter((_, index) => index % 2 === side));
}
// Exports of the sound need no window, so they run here, a few at once.
async function exported(media, projects) {
  const waves = [];
  const work = [...projects.entries()];
  await Promise.all([1, 2, 3, 4].map(async () => { for (let next = work.shift(); next; next = work.shift()) {
    const [index, project] = next;
    const destination = path.join(path.dirname([...media.assets.values()][0].file), `${randomUUID()}.wav`);
    await renderMovie({ transitions: [], captions: [], fps: 30, ...project, assets: media.assets, format: 'wav', destination, advance() {} });
    waves[index] = await ears(destination);
  } }));
  return waves;
}
const rms = (wave, from, to) => { let sum = 0; const [a, b] = [from, to].map((time) => Math.round(time * 48000)); for (let index = a; index < b; index++) sum += wave[index] ** 2; return Math.sqrt(sum / (b - a)); };
// How loud one pitch is.
function pitch(wave, hertz, from, to) {
  let [real, other] = [0, 0];
  const [a, b] = [from, to].map((time) => Math.round(time * 48000));
  for (let index = a; index < b; index++) { real += wave[index] * Math.cos(2 * Math.PI * hertz * index / 48000); other += wave[index] * Math.sin(2 * Math.PI * hertz * index / 48000); }
  return Math.hypot(real, other) * 2 / (b - a);
}
const jump = (wave, from, to) => { let most = 0; for (let index = Math.round(from * 48000); index < to * 48000; index++) most = Math.max(most, Math.abs(wave[index + 1] - wave[index])); return most; };
const same = (a, b, from = 0, to = Math.min(a.length, b.length) / 48000) => { let most = 0; for (let index = Math.round(from * 48000); index < Math.round(to * 48000); index++) most = Math.max(most, Math.abs(a[index] - b[index])); return most; };
const clip = (id, assetId, start, from, to, more) => ({ id, assetId, start, in: from, out: to, volume: 1, muted: false, ...more });
const rows = (...lists) => [{ id: 'main', kind: 'video', name: 'Main video', clips: [] }, ...lists.map((clips, index) => ({ id: `a${index}`, kind: 'audio', name: `Row ${index}`, clips: [clips].flat() }))];
const noise = (seed, seconds = 10) => ['-f', 'lavfi', '-i', `anoisesrc=r=48000:d=${seconds}:c=white:a=0.3:seed=${seed}`, '-c:a', 'pcm_s16le'];

test('a crossfade keeps the level of two sounds, and a sound that goes on stays as it is', async (t) => {
  const media = await fixtures(t);
  await media.create('one', 'wav', noise(3));
  await media.create('two', 'wav', noise(8));
  await media.create('tone', 'wav', ['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=10', '-c:a', 'pcm_s16le']);
  const blend = (to, duration = 1) => ({ soundBlend: { to, duration } });
  const pair = (first, second) => rows([clip('a', 'one', 0, 2, 5, first), clip('b', 'two', 3, 3, 6, second)]);
  const goesOn = (more) => rows([clip('a', 'tone', 0, 1, 4, more), clip('b', 'tone', 3, 4, 7)]);
  const film = { tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [clip('a', 'one', undefined, 2, 5), clip('b', 'two', undefined, 3, 6)] }] };
  const edit = { from: 'a', to: 'b', kind: 'dissolve', duration: 1 };
  // Little material on both sides, and none.
  const little = rows([clip('a', 'one', 0, 6.9, 9.9, blend('b')), clip('b', 'two', 3, 0.1, 3.1)]);
  const none = rows([clip('a', 'one', 0, 7, 10, blend('b')), clip('b', 'two', 3, 0, 3)]);
  const waves = await exported(media, [{ tracks: pair() }, { tracks: pair(blend('b')) }, { tracks: goesOn() }, { tracks: goesOn(blend('b')) }, { ...film, transitions: [{ ...edit, sound: true }] }, { ...film, transitions: [edit] }, { tracks: little }, { tracks: none },
    { tracks: goesOn({ ...blend('b'), volume: 0.5 }) }]);
  const [hard, soft, on, onBlend, drawn, old, short, cut, louder] = waves.map(([left]) => left);
  const usual = db(rms(hard, 0.5, 2.4));
  for (const [name, wave] of [['blend', soft], ['transition', drawn]]) {
    for (let at = 2; at < 4; at += 0.1) near(db(rms(wave, at, at + 0.25)), usual, 1, `${name} at ${at.toFixed(1)}`);
    assert.ok(jump(wave, 2.4, 3.6) < jump(hard, 0.5, 2.4) * 1.42, 'no click');
    assert.equal(same(wave, hard, 0, 2.49), 0);
    assert.equal(same(wave, hard, 3.51), 0);
  }
  assert.equal(same(on, onBlend), 0, 'one sound that goes on');
  assert.equal(same(old, hard, 0, 2.99), 0, 'an old transition keeps its hard cut');
  assert.equal(on.length, 6 * 48000);
  near(db(rms(short, 2.92, 3.08)), usual, 1.2, 'a short blend');
  assert.equal(same(short, short), 0);
  near(rms(cut, 2.999, 3.001), 0, 0.01, 'without material the sound goes down for a moment');
  // The same tone at another volume rises evenly, without the hump of two different sounds.
  for (let at = 2.5; at < 3.5; at += 0.05) near(rms(louder, at, at + 0.05) / rms(on, 1, 2), 0.5 + 0.5 * (at + 0.025 - 2.5), 0.02, `at ${at}`);
});

test('blends are kept, cleaned and lost at the right moments', () => {
  const asset = (name) => [name, { id: name, kind: 'audio', duration: 10, hasAudio: true }];
  const ids = ['a', 'b'].map((letter) => letter.repeat(32));
  const assets = new Map(ids.map(asset));
  const project = { name: 'B', items: ids, captions: [], tracks: rows([clip('a', ids[0], 0, 2, 5, { soundBlend: { to: 'b', duration: 9 } }), clip('b', ids[1], 3, 3, 6, { soundBlend: { to: 'c', duration: 1 } })]).map((track, index) => index ? { ...track, id: 'f1' } : track) };
  const saved = validatedProject(project, assets);
  assert.deepEqual(saved.tracks[1].clips.map(({ soundBlend }) => soundBlend), [{ to: 'b', duration: 2 }, undefined]);
  const stems = audioStems(evaluate(saved).entries, assets, []);
  assert.deepEqual(stems.map(({ start, in: from, out }) => [start, from, out]), [[0, 2, 6], [2, 2, 6]]);
  // Halfway both are at the same level, and their power adds up to one.
  near(audioGain(stems[0], 3) ** 2 + audioGain(stems[1], 1) ** 2, 1);
  near(audioGain(stems[0], 2.3) ** 2 + audioGain(stems[1], 0.3) ** 2, 1);
  const { next, right } = splitClip(saved, evaluate(saved).entries[0], assets.get(ids[0]), 1.5, 30);
  assert.deepEqual(next.tracks[1].clips.map(({ id, soundBlend }) => [id, soundBlend?.to]).slice(0, 2), [['a', undefined], [right.id, 'b']]);
  // A sound on its own row follows the transition of its picture.
  const film = [clip('v', ids[0], undefined, 2, 5, { group: 'g1', muted: true }), clip('w', ids[1], undefined, 3, 6, { group: 'g2', muted: true })];
  const linked = { tracks: [{ id: 'main', kind: 'video', clips: film }, { id: 'f1', kind: 'audio', clips: [clip('x', ids[0], 0, 2, 5, { group: 'g1' }), clip('y', ids[1], 3, 3, 6, { group: 'g2' })] }] };
  const transition = { from: 'v', to: 'w', kind: 'dissolve', duration: 0.6, sound: true };
  assert.deepEqual(audioStems(evaluate(linked).entries, assets, [transition]).map((stem) => [stem.start, clipLength(stem)].map((value) => Math.round(value * 1000))), [[0, 3300], [2700, 3300]]);
  assert.deepEqual(audioStems(evaluate(linked).entries, assets, [{ ...transition, sound: undefined }]).map((stem) => clipLength(stem)), [3, 3]);
});

test('balance turns down one ear, and one side can be used for both', async (t) => {
  const media = await fixtures(t);
  await media.create('sides', 'wav', ['-f', 'lavfi', '-i', "aevalsrc='0.4*sin(2*PI*500*t)|0.1*sin(2*PI*500*t)':s=48000:d=3", '-c:a', 'pcm_s16le']);
  const one = (more, row = {}) => ({ tracks: rows(clip('a', 'sides', 0, 0, 3, more)).map((track, index) => index ? { ...track, ...row } : track) });
  const cases = [[one(), 0.4, 0.1], [one({ balance: 0.5 }), 0.2, 0.1], [one({ balance: -0.5 }), 0.4, 0.05], [one({ balance: -1 }), 0.4, 0], [one({}, { balance: 0.25 }), 0.3, 0.1], [one({ balance: 0.5 }, { balance: 0.5 }), 0.1, 0.1],
    [one({ sides: 'left' }), 0.4, 0.4], [one({ sides: 'right' }), 0.1, 0.1], [one({ sides: 'both' }), 0.25, 0.25], [one({ sides: 'swap' }), 0.1, 0.4], [one({ sides: 'left', balance: 0.5 }), 0.2, 0.4]];
  const waves = await exported(media, cases.map(([project]) => project));
  const root = Math.SQRT1_2;
  for (const [index, [, left, right]] of cases.entries()) for (const [side, wanted] of [left, right].entries()) near(rms(waves[index][side], 0.5, 2.5), wanted * root, 0.001, `case ${index}, side ${side}`);
});

test('every loudness goal is met, and no peak goes over the limit', async (t) => {
  const media = await fixtures(t);
  // Bursts over quiet noise, so the limiter has something to do.
  await media.create('talk', 'wav', ['-f', 'lavfi', '-i', "aevalsrc='0.9*sin(2*PI*900*t)*exp(-14*mod(t,0.45))+0.02*(random(0)-0.5)':s=48000:d=14", '-c:a', 'pcm_s16le']);
  const wishes = [undefined, { goal: 'podcast' }, { goal: 'tv' }, { goal: 'social', peak: -3 }, { goal: 'none', peak: -6 }, { goal: 'none' }];
  const projects = wishes.map((loudness) => ({ tracks: rows(clip('a', 'talk', 0, 0, 14)), ...(loudness && { loudness }) }));
  const reports = await Promise.all(projects.map(async (project) => {
    const { after, measured } = await measureSound({ transitions: [], captions: [], ...project, assets: media.assets, ...loudnessWish(project) });
    return { ...after, measured };
  }));
  for (const [index, target] of [-14, -16, -23, -14].entries()) near(reports[index].loudness, target, 0.5, `goal ${index}`);
  for (const [index, limit] of [-1, -1, -1, -3, -6, -1].entries()) assert.ok(reports[index].peak <= limit + 0.05, `peak ${reports[index].peak} over ${limit}`);
  near(reports[5].loudness, reports[5].measured, 1, 'as it is');
  assert.ok(reports[0].range > 0);
  // The finished file says the same.
  const file = path.join(path.dirname(media.assets.get('talk').file), 'finished.wav');
  await renderMovie({ transitions: [], captions: [], fps: 30, ...projects[1], assets: media.assets, format: 'wav', destination: file, ...loudnessWish(projects[1]), advance() {} });
  let text = '';
  await run(ffmpeg, ['-hide_banner', '-nostdin', '-i', file, '-af', 'ebur128=framelog=quiet:peak=true', '-f', 'null', '-'], { onDiagnostic: (data) => { text += data; } });
  near(Number(/I:\s+(-?[\d.]+) LUFS/.exec(text.slice(text.lastIndexOf('Integrated loudness')))[1]), -16, 0.5);
  t.diagnostic(reports.map(({ loudness, range, peak }) => `${loudness} LUFS, ${range} LU, ${peak} dB`).join(' | '));
  assert.deepEqual([loudnessWish({}), loudnessWish({}, false), loudnessWish({ loudness: { goal: 'social', peak: -1 } }), loudnessWish({ loudness: { peak: -2 } }, false)], [{ loudnessTarget: -14 }, {}, { loudnessTarget: -14 }, { peakLimit: -2 }]);
});

test('the tone and the even volume of a row reach every clip in it', async (t) => {
  const media = await fixtures(t);
  for (const [name, level] of [['quiet', 0.02], ['loud', 0.3]]) await media.create(name, 'wav', ['-f', 'lavfi', '-i', `aevalsrc='${level}*(sin(2*PI*100*t)+sin(2*PI*1000*t))':s=48000:d=6`, '-c:a', 'pcm_s16le']);
  const row = (more) => ({ tracks: rows([clip('a', 'quiet', 0, 0, 5), clip('b', 'loud', 5, 0, 5, { tone: { middle: -6 } })]).map((track, index) => index ? { ...track, ...more } : track) });
  const [[flat], [bass], [even]] = await exported(media, [row({}), row({ tone: { bass: 6 } }), row({ even: true })]);
  for (const at of [1, 6]) near(db(pitch(bass, 100, at, at + 2) / pitch(flat, 100, at, at + 2)), 6, 0.8);
  near(db(pitch(bass, 1000, 6, 8) / pitch(flat, 1000, 6, 8)), 0, 0.8);
  assert.ok(db(rms(flat, 6, 9) / rms(flat, 1, 4)) > 18 && Math.abs(db(rms(even, 6, 9) / rms(even, 1, 4))) < 2, 'both recordings are equally loud');
  const names = ['r15121212000500', 'clean-t15121212000500-level-roweven-r15121212000500'];
  for (const good of names) assert.ok(isSoundVariant(good), good);
  for (const bad of ['r15121212000500-clean', 'roweven-roweven', 'r1']) assert.ok(!isSoundVariant(bad), bad);
  const ids = 'a'.repeat(32);
  const saved = validatedProject({ name: 'R', items: [ids], captions: [], loudness: { goal: 'tv', peak: -99 }, tracks: rows([clip('a', ids, 0, 0, 5, { balance: 7, sides: 'nowhere' })]).map((track, index) => index ? { ...track, id: 'f1', balance: -0.123, tone: { bass: 99 }, even: 'yes' } : { ...track, balance: 0 }) },
    new Map([[ids, { kind: 'audio', duration: 9, hasAudio: true }]]));
  assert.deepEqual([saved.loudness, saved.tracks[0].balance, saved.tracks[1].balance, saved.tracks[1].tone, saved.tracks[1].even, saved.tracks[1].clips[0].balance, 'sides' in saved.tracks[1].clips[0]], [{ goal: 'tv', peak: -9 }, undefined, -0.12, { bass: 12 }, undefined, 1, false]);
});
