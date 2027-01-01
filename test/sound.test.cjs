const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { findSpeech, speechRuns } = require('../src/main/analyze.cjs');
const { voicePreview, voiceFile, waveform } = require('../src/main/media.cjs');
const { measureSound } = require('../src/main/render.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { valueAt } = require('../src/renderer/keyframes.js');
const { audioStems, evaluate } = require('../src/renderer/project-model.js');
const { cleanTone, heightOf, lowerUnder, speechOnTimeline, toneCode, volumeAt } = require('../src/renderer/sound-mix.js');
const { isSoundVariant, soundVariant } = require('../src/renderer/voice-effects.js');

const near = (value, wanted, room = 1e-6, what = '') => assert.ok(Math.abs(value - wanted) <= room, `${what} ${value} is not ${wanted}`);
const id = 'b'.repeat(32);
const sound = (more) => ({ id: 's1', assetId: id, start: 0, in: 0, out: 10, volume: 1, muted: false, ...more });
const tracks = (...rows) => [{ id: 'main', kind: 'video', name: 'Main video', clips: [] }, ...rows.map((clips, index) => ({ id: `a${index}`, kind: 'audio', name: `Row ${index}`, clips: [clips].flat() }))];
// The sound of a file as numbers, one channel.
async function samples(file) {
  const data = await encode(['-i', file, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'pipe:1']);
  return new Float32Array(data.buffer, data.byteOffset, data.length >> 2);
}
const rms = (wave, from, to) => { let sum = 0; const [a, b] = [from, to].map((time) => Math.round(time * 48000)); for (let index = a; index < b; index++) sum += wave[index] ** 2; return Math.sqrt(sum / (b - a)); };
const db = (value) => 20 * Math.log10(value);
// How loud one pitch is, by comparing with a sine of that pitch.
function pitch(wave, hertz, from, to) {
  let [real, other] = [0, 0];
  const [a, b] = [from, to].map((time) => Math.round(time * 48000));
  for (let index = a; index < b; index++) { real += wave[index] * Math.cos(2 * Math.PI * hertz * index / 48000); other += wave[index] * Math.sin(2 * Math.PI * hertz * index / 48000); }
  return Math.hypot(real, other) * 2 / (b - a);
}

test('music goes down before speech and comes back after it', () => {
  const speech = [{ start: 3, end: 4 }, { start: 4.5, end: 5 }, { start: 8, end: 8.5 }];
  const clip = sound({ in: 2, out: 14, volume: 0.8 });
  const points = lowerUnder(clip, 1, speech, { to: 0.25, fade: 0.3 });
  const at = (time) => valueAt(points, time - 1 + 2);
  for (const [time, wanted] of [[1, 0.8], [2.7, 0.8], [3, 0.2], [4.2, 0.2], [5.1, 0.2], [5.4, 0.8], [7, 0.8], [8.3, 0.2], [9, 0.8], [13, 0.8]]) near(at(time), wanted, 1e-6, `at ${time}`);
  assert.ok(at(2.85) > 0.2 && at(2.85) < 0.8);
  // Speech that is already going on when the music starts, and twice the speed.
  const early = lowerUnder(clip, 3.5, speech, {});
  near(valueAt(early, 2), 0.2);
  const fast = lowerUnder(sound({ out: 20, speed: 2 }), 1, speech, {});
  near(valueAt(fast, (3.5 - 1) * 2), 0.25);
  assert.equal(lowerUnder(clip, 20, speech, {}), undefined);
  const many = Array.from({ length: 2000 }, (_, index) => ({ start: index * 3, end: index * 3 + 1 }));
  assert.ok(lowerUnder(sound({ out: 6000 }), 0, many, {}).length <= 1000);
  const entries = [{ clip: { assetId: 'v', in: 10, out: 20, speed: 2 }, start: 4, end: 9 }];
  assert.deepEqual(speechOnTimeline(entries, new Map([['v', [{ start: 0, end: 5 }, { start: 9, end: 12 }, { start: 19, end: 30 }]]])), [{ start: 4, end: 5 }, { start: 8.5, end: 9 }]);
  for (const volume of [0, 0.3, 1, 1.7, 3]) near(volumeAt(heightOf(volume)), volume);
});

test('a tone has one short name, and only sensible names are played', () => {
  assert.deepEqual(cleanTone({ bass: 3.4, air: -40, even: 0.52, soften: 0, other: 4 }), { bass: 3, air: -12, even: 0.5 });
  assert.equal(cleanTone({ bass: 0 }), undefined);
  assert.equal(toneCode({ bass: 3, air: -12, even: 0.5 }), 't15121212000500');
  assert.equal(soundVariant({ voice: true, voiceEffect: 'echo', tone: { middle: -2 } }), 'clean-echo-t12121012120000');
  for (const good of ['clean', 'echo', 'clean-echo', 't15121212000500', 'clean-t15121212000500', 'clean-echo-t15121212000500']) assert.ok(isSoundVariant(good), good);
  for (const bad of ['', '-echo', 't1', '../clean', 'clean/x', 'clean-echo-echo-x', undefined]) assert.ok(!isSoundVariant(bad), String(bad));
  const project = { name: 'S', items: [id], captions: [], tracks: tracks(sound({ id: 'c1', tone: { bass: 4, even: 9 } })).map((track, index) => ({ ...track, ...(index && { id: 'b1' }), volume: index ? 7 : 1 })) };
  const saved = validatedProject(project, new Map([[id, { kind: 'audio', duration: 20, hasAudio: true }]]));
  assert.deepEqual([saved.tracks[0].volume, saved.tracks[1].volume, saved.tracks[1].clips[0].tone], [undefined, 3, { bass: 4, even: 1 }]);
});

test('Claude can set a tone, a track volume and music under speech', () => {
  const assets = new Map([[id, { id, name: 'm.mp3', kind: 'audio', duration: 20, hasAudio: true }]]);
  const start = { name: 'P', canvas: { mode: 'landscape' }, items: [id], captions: [], transitions: [], tracks: tracks(sound({ id: 'm' })) };
  const { project } = applyEdits(start, assets, [{ do: 'change', id: 'm', tone: { clarity: 3 } }, { do: 'change', id: 'm', tone: { even: 0.4 } }, { do: 'set_track', track: 'a0', volume: 0.5 }, { do: 'lower_under_speech', id: 'm', speech: [[2, 4, -20, 'x']], to: 0.2, fade: 0.5 }]);
  const [track] = describeProject(project, assets).tracks.slice(1);
  assert.deepEqual([track.volume, track.items[0].tone], [0.5, { clarity: 3, even: 0.4 }]);
  assert.deepEqual(track.items[0].animate.map(({ at, volume }) => [at, volume]), [[1.5, 1], [2, 0.2], [4.1, 0.2], [4.6, 1]]);
  assert.throws(() => applyEdits(start, assets, [{ do: 'change', id: 'm', tone: { bass: 30 } }]), /from -12 to 12/);
});

test('the export has the track volumes, the lowered music and no clicks at cuts', async (t) => {
  const media = await fixtures(t);
  await media.create('tone', 'wav', ['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=8', '-c:a', 'pcm_s16le']);
  const clip = (more) => ({ id: 's', assetId: 'tone', start: 0, in: 0, out: 6, volume: 1, muted: false, ...more });
  const plain = tracks(clip());
  const half = tracks(clip()).map((track) => ({ ...track, volume: 0.5 }));
  const lowered = tracks(clip({ keys: { volume: lowerUnder(clip(), 0, [{ start: 2, end: 3 }], { to: 0.25, fade: 0.3 }) } }));
  // Cut in the middle of a wave, and a cut where the sound goes straight on.
  const cut = tracks([clip({ id: 'x', out: 1.0006 }), clip({ id: 'y', start: 3, in: 2.0006, out: 4 }), clip({ id: 'z', start: 4.9994, in: 4, out: 5 })]);
  const files = await media.exports([plain, half, lowered, cut].map((rows) => ({ tracks: rows, format: 'wav' })));
  const [a, b, c, d] = await Promise.all(files.map(samples));
  near(db(rms(b, 1, 5) / rms(a, 1, 5)), db(0.5), 0.1);
  near(db(rms(c, 2.1, 3) / rms(a, 2.1, 3)), db(0.25), 0.1);
  for (const [from, to] of [[0.5, 1.6], [3.5, 5.5]]) near(db(rms(c, from, to) / rms(a, from, to)), 0, 0.1);
  const jump = (wave, at) => { let most = 0; for (let index = Math.round((at - 0.002) * 48000); index < (at + 0.002) * 48000; index++) most = Math.max(most, Math.abs(wave[index + 1] - wave[index])); return most; };
  const usual = jump(a, 2);
  for (const at of [1.0006, 3, 4.9994]) assert.ok(jump(d, at) < usual * 1.4, `a click at ${at}: ${jump(d, at)} against ${usual}`);
  assert.ok(rms(d, 4.995, 5.003) > rms(d, 3.5, 4.5) * 0.9, 'no gap where the sound goes on');
  const stems = audioStems(evaluate({ tracks: cut, transitions: [] }).entries, media.assets);
  assert.deepEqual(stems.map(({ smooth }) => [smooth.in, smooth.out]), [[true, true], [true, false], [false, true]]);
  // What the preview is told is what the export does.
  const { measured, gain } = await measureSound({ tracks: plain, captions: [], transitions: [], assets: media.assets, loudnessTarget: -14 });
  const [loud] = await media.exports([{ tracks: plain, format: 'wav', loudnessTarget: -14 }]);
  near(db(rms(await samples(loud), 1, 5) / rms(a, 1, 5)), gain, 0.6);
  near(measured + gain, -14, 0.7);
});

test('the equalizer changes its own band, S sounds get softer and the level more even', async (t) => {
  const media = await fixtures(t);
  await media.create('mix', 'wav', ['-f', 'lavfi', '-i', "aevalsrc='0.1*(sin(2*PI*100*t)+sin(2*PI*1000*t)+sin(2*PI*3500*t))':s=48000:d=3", '-c:a', 'pcm_s16le']);
  await media.create('voice', 'wav', ['-f', 'lavfi', '-i', "aevalsrc='0.2*sin(2*PI*300*t)+if(between(t,1,1.5),0.2*sin(2*PI*7000*t),0)':s=48000:d=3", '-c:a', 'pcm_s16le']);
  await media.create('steps', 'wav', ['-f', 'lavfi', '-i', "aevalsrc='if(lt(t,1.5),0.6,0.06)*sin(2*PI*500*t)':s=48000:d=3", '-c:a', 'pcm_s16le']);
  const heard = async (name, tone) => { const asset = media.assets.get(name); const code = toneCode(tone); await voicePreview(asset, code); return samples(voiceFile(asset, code)); };
  const [flat, shaped, soft, even] = await Promise.all([samples(media.assets.get('mix').file), heard('mix', { bass: 6, clarity: -6 }), heard('voice', { soften: 0.6 }), heard('steps', { even: 0.8 })]);
  const change = (hertz) => db(pitch(shaped, hertz, 1, 2) / pitch(flat, hertz, 1, 2));
  near(change(100), 6, 0.8);
  near(change(3500), -6, 0.8);
  near(change(1000), 0, 1);
  const voice = await samples(media.assets.get('voice').file);
  assert.ok(db(pitch(soft, 7000, 1.1, 1.4) / pitch(voice, 7000, 1.1, 1.4)) < -5);
  near(db(pitch(soft, 300, 1.1, 1.4) / pitch(voice, 300, 1.1, 1.4)), 0, 0.5);
  assert.ok(db(rms(even, 0.5, 1.4) / rms(even, 2, 2.9)) < 15, 'the steps were 20 dB apart');
});

test('waves have a hundred values a second, and speech is found', async (t) => {
  const media = await fixtures(t);
  await media.create('beeps', 'wav', ['-f', 'lavfi', '-i', "aevalsrc='if(between(t,1,1.5)+between(t,3,3.8),0.5*sin(2*PI*700*t),0.0005*sin(2*PI*700*t))':s=48000:d=5", '-c:a', 'pcm_s16le']);
  const asset = media.assets.get('beeps');
  const folder = path.dirname(asset.file);
  const peaks = await waveform(asset, folder);
  assert.equal(peaks.length, 500);
  near(peaks[120], 128, 6);
  assert.ok(peaks[98] > 0 && peaks[98] < 4 && peaks[151] > 0 && peaks[151] < 4 && peaks[101] > 100 && peaks[148] > 100);
  assert.deepEqual([...await waveform(asset, folder)], [...peaks], 'the stored copy is the same');
  assert.ok((await fs.stat(path.join(folder, `${asset.fingerprint}-peaks-v2.bin`))).size === 500);
  const runs = await findSpeech(asset);
  assert.equal(runs.length, 2);
  for (const [index, [from, to]] of [[1, 1.5], [3, 3.8]].entries()) { near(runs[index].start, from, 0.03); near(runs[index].end, to, 0.03); }
});

test('speech is found in recordings of hours', () => {
  // Two hours: every ten seconds somebody talks for four.
  const runs = speechRuns(Array.from({ length: 2 * 60 * 60 * 100 }, (_, index) => index % 1000 >= 300 && index % 1000 < 700 ? -20 : -70));
  assert.equal(runs.length, 720);
  assert.deepEqual(runs[719], { start: 7193, end: 7197, level: -20 });
  // One long speech without any pause.
  assert.deepEqual(speechRuns(Array.from({ length: 2 * 60 * 60 * 100 }, () => -20)), [{ start: 0, end: 7200, level: -20 }]);
});
