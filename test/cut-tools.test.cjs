const assert = require('node:assert/strict');
const { test } = require('node:test');
const { fixtures } = require('../scripts/test-fixtures.cjs');
const { analyzeFile, findShots } = require('../src/main/analyze.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { cutsToBeats, lineUp, soundShift, splitAtShots, swapHindrance, swapMedia, ToolProblem } = require('../src/renderer/cut-tools.js');
const { evaluate, trackEntries } = require('../src/renderer/project-model.js');

const [v, w, m, p, s] = ['a', 'b', 'c', 'd', 'e'].map((letter) => letter.repeat(32));
const assets = new Map([[v, { id: v, kind: 'video', duration: 60, fps: 30, width: 1080, height: 1920, hasAudio: true }], [w, { id: w, kind: 'video', duration: 20, fps: 30, width: 1080, height: 1920, hasAudio: true }],
  [m, { id: m, kind: 'audio', duration: 90, hasAudio: true }], [p, { id: p, kind: 'image', width: 1080, height: 1920 }], [s, { id: s, kind: 'video', duration: 2, fps: 30, width: 1080, height: 1920, hasAudio: false }]]);
const clip = (id, assetId, from, to, start, more) => ({ id, assetId, in: from, out: to, volume: 1, muted: false, ...(start !== undefined && { start }), ...more });
const row = (id, kind, clips, more) => ({ id, kind, name: id, clips, locked: false, hidden: false, muted: false, ...more });
const make = (main, ...rows) => ({ name: 'P', canvas: { mode: 'source' }, items: [v, w, m], captions: [], transitions: [], tracks: [...rows, row('main', 'video', main)] });
const hex = (text) => /^[a-f0-9-]+$/.test(text) ? text : Buffer.from(text).toString('hex').slice(0, 40);
const round = (value) => Math.round(value * 1000) / 1000;
const list = (project, id) => trackEntries(project.tracks.find((track) => track.id === id)).map(({ clip: item, start, end }) => [item.in, item.out, start, end].map(round));
const get = (project, id) => project.tracks.flatMap(trackEntries).find((entry) => entry.clip.id === id);
// The finished project opens again.
const ok = (project) => { validatedProject({ ...project, tracks: project.tracks.map((track) => ({ ...track, id: track.id === 'main' ? 'main' : hex(track.id), clips: track.clips.map((item) => ({ ...item, id: hex(item.id), ...(item.group && { group: hex(item.group) }) })) })) }, assets); return project; };

test('a finished video is split where its picture changes', () => {
  const project = make([clip('aa', v, 2, 12), clip('bb', w, 0, 5)], row('s', 'audio', [clip('cc', m, 0, 15, 0)]));
  const shots = new Map([[v, [1, 2.05, 4, 7.5, 11.95, 30]], [w, [3]]]);
  const { next, count, added } = splitAtShots(project, assets, ['aa'], shots, 30);
  assert.equal(count, 2);
  assert.equal(added.length, 2);
  // Nothing moves and nothing is lost. Shots at the very edge and outside the clip are left out.
  assert.deepEqual(list(ok(next), 'main'), [[2, 4, 0, 2], [4, 7.5, 2, 5.5], [7.5, 12, 5.5, 10], [0, 5, 10, 15]]);
  assert.deepEqual(list(next, 's'), [[0, 15, 0, 15]]);
  assert.equal(next.tracks[1].clips[0].id, 'aa');
  assert.equal(splitAtShots(project, assets, ['aa', 'bb'], shots, 30).count, 3);
  // A faster clip is split at the same pictures, on the nearest whole frame of the project.
  const fast = splitAtShots(make([clip('aa', v, 2, 12, undefined, { speed: 2 })]), assets, ['aa'], shots, 30);
  assert.deepEqual(list(ok(fast.next), 'main').map(([from, to]) => [from, to]), [[2, 4], [4, 7.533], [7.533, 12]]);
  assert.deepEqual(splitAtShots(project, assets, ['aa'], new Map(), 30), { next: null, count: 0, added: [], full: false });
  assert.equal(splitAtShots(make([clip('ff', v, 0, 3, undefined, { freeze: 2 })]), assets, ['ff'], new Map([[v, [1]]]), 30).count, 0);
  // Its own sound is cut at the same moments and stays with its picture.
  const linked = make([clip('aa', v, 2, 12, undefined, { group: 'ab', muted: true })], row('s', 'audio', [clip('cc', v, 2, 12, 0, { group: 'ab' })]));
  const both = splitAtShots(linked, assets, ['aa'], shots, 30).next;
  assert.deepEqual(list(ok(both), 's'), list(both, 'main'));
  // A locked track stays as it is.
  const locked = make([clip('aa', v, 2, 12)]);
  locked.tracks[0].locked = true;
  assert.equal(splitAtShots(locked, assets, ['aa'], shots, 30).count, 0);
});

test('cuts go to the nearest beat and the video stays as long as it is', () => {
  const beats = Array.from({ length: 40 }, (_, index) => index * 0.5);
  const project = make([clip('aa', v, 5, 6.1), clip('bb', w, 5, 6.3), clip('cc', v, 20, 21.2), clip('dd', w, 10, 12)], row('t', 'title', [{ id: 'ee', start: 1, in: 0, out: 1, text: 'x', preset: 'hook' }]));
  const { next, moved, there, stuck, cuts } = cutsToBeats(project, assets, beats, { rate: 30 });
  assert.deepEqual([cuts, moved, there, stuck], [3, 3, 0, 0]);
  const ends = list(ok(next), 'main').map(([, , , end]) => end);
  assert.deepEqual(ends.slice(0, 3), [1, 2.5, 3.5]);
  assert.equal(ends.at(-1), round(evaluate(project).duration));
  assert.deepEqual(list(next, 't'), list(project, 't'));
  // A second time there is nothing left to do.
  const again = cutsToBeats(next, assets, beats, { rate: 30 });
  assert.deepEqual([again.next, again.moved, again.there], [null, 0, 3]);
  // Two cuts close together do not land on one beat. The second one has no beat of its own nearby, so it stays.
  const close = cutsToBeats(make([clip('aa', v, 5, 5.95), clip('bb', w, 5, 5.2), clip('cc', v, 20, 25)]), assets, beats, { rate: 30 });
  assert.deepEqual(list(ok(close.next), 'main').map(([, , , end]) => end), [1, 1.15, 6.15]);
  // The clip before has no more footage, so its cut cannot come later.
  const short = make([clip('aa', s, 0, 1.9), clip('bb', w, 0, 5)]);
  const late = cutsToBeats(short, assets, [0, 2.2, 4.4], { rate: 30 });
  assert.deepEqual([late.next, late.moved, late.stuck], [null, 0, 1]);
  // Beats far away are left alone.
  assert.equal(cutsToBeats(make([clip('aa', v, 0, 3), clip('bb', w, 1, 5)]), assets, [0, 1, 2, 9, 10, 11], { rate: 30 }).moved, 0);
  assert.deepEqual(cutsToBeats(make([clip('aa', v, 0, 3)]), assets, beats).next, null);
  // Moving a cut inside one running shot would change nothing, so only the other cut moves.
  const pieces = cutsToBeats(make([clip('aa', v, 0, 2.1), clip('bb', v, 2.1, 4.1), clip('cc', w, 3, 8)]), assets, beats, { rate: 30 });
  assert.deepEqual([pieces.cuts, pieces.joined, pieces.moved], [1, 1, 1]);
  assert.deepEqual(list(ok(pieces.next), 'main'), [[0, 2.1, 0, 2.1], [2.1, 4, 2.1, 4], [2.9, 8, 4, 9.1]]);
});

test('another file takes the place of a clip and keeps its work', () => {
  const look = { brightness: 0.1 };
  const project = make([clip('aa', v, 10, 14, undefined, { speed: 2, adjustments: look, fadeIn: 0.5, transform: { x: 0.1, y: 0, scale: 1.4, opacity: 1, fit: 'fill' } }), clip('bb', w, 0, 5)],
    row('n', 'audio', [clip('cc', m, 10, 20, 1)]));
  const next = ok(swapMedia(project, assets, 'aa', assets.get(w), 3));
  assert.deepEqual(list(next, 'main'), [[3, 7, 0, 2], [0, 5, 2, 7]]);
  const swapped = get(next, 'aa').clip;
  assert.deepEqual([swapped.assetId, swapped.speed, swapped.fadeIn, swapped.adjustments, swapped.transform.scale], [w, 2, 0.5, look, 1.4]);
  // Near the end of the new file it starts as late as it can.
  assert.deepEqual(list(swapMedia(project, assets, 'aa', assets.get(w), 19), 'main')[0], [16, 20, 0, 2]);
  // A photo has no speed. It stays on screen just as long, and joins the project.
  const photo = ok(swapMedia(project, assets, 'aa', assets.get(p)));
  assert.deepEqual(list(photo, 'main')[0], [0, 2, 0, 2]);
  assert.equal(get(photo, 'aa').clip.speed, undefined);
  assert.ok(photo.items.includes(p));
  // And a photo gives way to a video.
  assert.deepEqual(list(ok(swapMedia(photo, assets, 'aa', assets.get(v), 30)), 'main')[0], [30, 32, 0, 2]);
  // Keyframes move with the start of the new file.
  const keyed = make([clip('aa', v, 10, 14, undefined, { keys: { opacity: [{ time: 10, value: 0 }, { time: 12, value: 1 }] } })]);
  assert.deepEqual(get(ok(swapMedia(keyed, assets, 'aa', assets.get(w), 3)), 'aa').clip.keys.opacity.map(({ time }) => time), [3, 5]);
  assert.throws(() => swapMedia(project, assets, 'aa', assets.get(s)), (error) => error instanceof ToolProblem && /Too short: it has 2 s, the clip needs 4 s\./.test(error.message));
  assert.throws(() => swapMedia(project, assets, 'cc', assets.get(p)), /no sound/);
  assert.throws(() => swapMedia(project, assets, 'aa', assets.get(m)), /no picture/);
  assert.throws(() => swapMedia(project, assets, 'nothing', assets.get(v)), ToolProblem);
  assert.equal(swapHindrance(get(project, 'cc'), assets.get(v)), '');
  assert.match(swapHindrance(get(project, 'aa'), { ...assets.get(w), missing: true }), /missing/);
});

const randomness = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let mix = Math.imul(seed ^ seed >>> 15, 1 | seed); mix = mix + Math.imul(mix ^ mix >>> 7, 61 | mix) ^ mix; return ((mix ^ mix >>> 14) >>> 0) / 4294967296; };
// Four moving shots of different length, and a white flash inside the third one.
const film = (rate) => ['-f', 'lavfi', '-i', `testsrc=size=320x180:rate=${rate}:duration=1.5`, '-f', 'lavfi', '-i', `mandelbrot=size=320x180:rate=${rate}`, '-f', 'lavfi', '-i', `testsrc2=size=320x180:rate=${rate}:duration=3`,
  '-f', 'lavfi', '-i', `cellauto=size=320x180:rate=${rate}:rule=110`, '-filter_complex', "[0:v]setsar=1[a];[1:v]trim=duration=1.2,setpts=PTS-STARTPTS,setsar=1[b];[2:v]drawbox=c=white:t=fill:enable='between(t,1.5,1.53)',setsar=1[c];[3:v]trim=duration=1,setpts=PTS-STARTPTS,setsar=1,format=yuv420p[d];[a][b][c][d]concat=n=4,format=yuv420p",
  '-c:v', 'libx264', '-preset', 'ultrafast'];

test('shot changes are found to the frame, and a flash is not one', { timeout: 60000 }, async (t) => {
  const files = await fixtures(t);
  await Promise.all([files.create(v, 'mp4', film(30)), files.create(w, 'mp4', film(25))]);
  const [thirty, twentyFive] = [v, w].map((id) => files.assets.get(id));
  const near = (found, wanted, slack) => { assert.equal(found.length, wanted.length, JSON.stringify(found)); found.forEach((time, index) => assert.ok(Math.abs(time - wanted[index]) < slack, `${time} ${wanted[index]}`)); };
  const steps = [];
  near(await findShots(thirty, { advance: (part) => steps.push(part) }), [1.5, 2.7, 5.7], 0.002);
  assert.ok(steps.length && steps.every((part) => part >= 0 && part <= 1));
  near((await analyzeFile(thirty)).cuts, [1.5, 2.7, 5.7], 0.002);
  // Only a part of the file, at another frame rate. The times are still those of the file.
  near(await findShots(twentyFive, { from: 2.01, to: 6 }), [2.72, 5.72], 0.021);
  const controller = new AbortController();
  const work = findShots(thirty, { signal: controller.signal });
  controller.abort();
  await assert.rejects(work);
});

// A made-up conversation: bursts of sound with pauses, a hundred values a second.
function talk(length, seed) {
  const random = randomness(seed);
  const wave = new Uint8Array(length * 100).fill(2);
  for (let at = 30; at < wave.length;) {
    const burst = 8 + Math.floor(random() * 40);
    const loud = 40 + random() * 160;
    for (let step = 0; step < burst && at + step < wave.length; step++) wave[at + step] = Math.max(2, Math.min(255, loud * Math.sin(Math.PI * (step + 1) / (burst + 1)) * (0.7 + random() * 0.6)));
    at += burst + 5 + Math.floor(random() * 60);
  }
  return wave;
}
// The same talk heard by another microphone: later, quieter and with a hum.
function heard(wave, shift, { gain = 0.3, hum = 10, length = wave.length } = {}) {
  const random = randomness(9);
  return Uint8Array.from({ length }, (_, index) => Math.min(255, (wave[index + shift] ?? 0) * gain + hum * (0.5 + random())));
}

test('two recordings of the same moment are found to belong together', () => {
  const wave = talk(120, 7);
  for (const shift of [0, 250, -400, 3000, -3000]) {
    const found = soundShift(wave, heard(wave, shift));
    assert.ok(Math.abs(found.shift - shift / 100) <= 0.011, `${shift}: ${found.shift}`);
    assert.ok(found.sure > 0.5, `${shift}: ${found.sure}`);
  }
  // A short piece out of a long recording.
  const piece = soundShift(wave, heard(wave, 7000, { length: 1000 }));
  assert.ok(Math.abs(piece.shift - 70) <= 0.011 && piece.sure > 0.5, JSON.stringify(piece));
  // Two different talks do not belong together, and neither does silence.
  for (const seed of [21, 22, 23]) assert.ok(soundShift(wave, talk(120, seed)).sure < 0.5, `${seed}: ${JSON.stringify(soundShift(wave, talk(120, seed)))}`);
  assert.equal(soundShift(wave, new Uint8Array(3000)).sure, 0);
  assert.equal(soundShift(wave, new Uint8Array(20)).sure, 0);
});

test('a separate microphone takes over from the camera, and a second camera goes above the first', () => {
  // The camera started 12 s after the microphone, so the same moment comes 12 s earlier in it.
  const project = make([clip('zz', w, 0, 5), clip('aa', v, 3, 13)], row('n', 'audio', [clip('cc', m, 0, 90, 30)]));
  const sound = lineUp(project, assets, 'aa', 'cc', -12);
  assert.deepEqual([sound.sound, sound.covers, sound.start], [true, true, 5]);
  assert.deepEqual(list(ok(sound.next), 'n'), [[15, 25, 5, 15]]);
  assert.equal(get(sound.next, 'aa').clip.muted, true);
  assert.equal(get(sound.next, 'aa').clip.group, get(sound.next, 'cc').clip.group);
  assert.ok(get(sound.next, 'cc').clip.group);
  // The microphone started later than the picture, so the camera keeps its own sound for the part before.
  const later = lineUp(project, assets, 'aa', 'cc', 9);
  assert.deepEqual(list(ok(later.next), 'n'), [[0, 4, 11, 15]]);
  assert.deepEqual([later.covers, get(later.next, 'aa').clip.muted], [false, false]);
  // While the microphone runs, the camera is silent.
  assert.deepEqual(get(later.next, 'aa').clip.keys.volume.map(({ time, value }) => [round(time), value]), [[8.95, 1], [9, 0], [13, 0]]);
  // The camera's sound on its own row makes room as well.
  const taken = make([clip('aa', v, 3, 13, undefined, { muted: true, group: 'ab' })], row('s', 'audio', [clip('dd', v, 3, 13, 0, { group: 'ab' })]), row('n', 'audio', [clip('cc', m, 0, 90, 30)]));
  const both = lineUp(taken, assets, 'aa', 'cc', -12).next;
  assert.deepEqual(['aa', 'dd', 'cc'].map((name) => [get(both, name).clip.muted, get(both, name).clip.group]), [[true, 'ab'], [true, 'ab'], [false, 'ab']]);
  const tied = make([clip('aa', v, 3, 13)], row('n', 'audio', [clip('cc', m, 0, 90, 30, { group: 'ac' })]), row('k', 'audio', [clip('ee', w, 0, 9, 30, { group: 'ac' })]));
  assert.throws(() => lineUp(tied, assets, 'aa', 'cc', -12), /linked to other items/);
  assert.throws(() => lineUp(project, assets, 'aa', 'cc', 40), /do not overlap/);
  // A second camera from the main row gets a row of its own above it, without its sound.
  const cameras = make([clip('aa', v, 3, 13), clip('bb', w, 0, 8)]);
  const camera = lineUp(cameras, assets, 'aa', 'bb', 5);
  assert.equal(camera.sound, false);
  assert.deepEqual(list(ok(camera.next), 'main'), [[3, 13, 0, 10]]);
  assert.equal(camera.next.tracks.length, 2);
  assert.equal(camera.next.tracks[0].kind, 'video');
  assert.deepEqual(trackEntries(camera.next.tracks[0]).map(({ clip: item, start }) => [item.id, item.in, item.out, round(start), item.muted]), [['bb', 0, 8, 2, true]]);
  // What would lie before the start of the video is cut off.
  const early = lineUp(cameras, assets, 'aa', 'bb', 1);
  assert.deepEqual(trackEntries(early.next.tracks[0]).map(({ clip: item, start }) => [item.in, item.out, round(start)]), [[2, 8, 0]]);
  assert.throws(() => lineUp(make([clip('aa', v, 3, 13, undefined, { speed: 2 }), clip('bb', w, 0, 8)]), assets, 'aa', 'bb', 1), /normal speed/);
});
