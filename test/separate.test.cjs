const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createActions } = require('../src/main/claude-actions.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { splitSound } = require('../src/main/separate.cjs');
const { applyEdits } = require('../src/renderer/claude-edits.js');
const { cutTimes } = require('../src/renderer/cuts.js');
const { cleanWork, evaluate, mainTrackId } = require('../src/renderer/project-model.js');
const { separateWork, withSeparated } = require('../src/renderer/separate.js');

const [film, song, voice, music] = ['a', 'b', 'c', 'd'].map((letter) => letter.repeat(32));
const assets = new Map([[film, { id: film, kind: 'video', duration: 60, fps: 30, width: 1920, height: 1080, hasAudio: true }], ...[song, voice, music].map((id) => [id, { id, kind: 'audio', duration: id === song ? 60 : 10, hasAudio: true }])]);
const row = (id, kind, clips) => ({ id, kind, name: id, clips, locked: false, hidden: false, muted: false });
const make = () => ({ name: 'P', canvas: { mode: 'source' }, items: [film, song], captions: [], transitions: [],
  tracks: [row(mainTrackId, 'video', [{ id: 'c1', assetId: film, in: 0, out: 5, volume: 1, muted: false }, { id: 'c2', assetId: film, in: 20, out: 30, volume: 0.8, muted: false, transform: { x: 0, y: 0, scale: 2 } }]), row('e1', 'audio', [{ id: 'e2', assetId: song, start: 1, in: 5, out: 15, volume: 1, muted: false }])] });
const partsOf = (clip, keep) => separateWork(clip, keep).map((work) => ({ work, ...(work && { copy: assets.get(work.only === 'voice' ? voice : music) }) }));
const find = (project, id) => evaluate(project).entries.find(({ clip }) => clip.id === id);
const ok = (project) => validatedProject(project, assets);

test('a video keeps its picture, and its voice is a linked sound', () => {
  const project = make();
  const { next, ids: [id] } = withSeparated(project, 'c2', partsOf(project.tracks[0].clips[1], 'voice'));
  const [picture, sound] = [find(next, 'c2'), find(next, id)];
  assert.deepEqual([picture.clip.assetId, picture.clip.muted, sound.track.kind, sound.clip.assetId, sound.clip.muted], [film, true, 'audio', voice, false]);
  assert.deepEqual([sound.start, sound.end, sound.clip.volume, sound.clip.transform], [5, 15, 0.8, undefined]);
  assert.equal(picture.clip.group, sound.clip.group);
  assert.deepEqual(sound.clip.source, { assetId: film, in: 20, out: 30 });
  assert.equal(ok(next).tracks.flatMap(({ clips }) => clips).find((clip) => clip.id === id).work.only, 'voice');
  // A cut through the picture goes through its voice too.
  const cut = cutTimes(next, assets, [{ start: 8, end: 10 }], { rate: 30 }).next;
  assert.deepEqual(evaluate(cut).entries.filter(({ clip }) => clip.assetId === voice).map(({ clip, start }) => [clip.in, clip.out, start]), [[0, 3, 5], [5, 10, 8]]);
});

test('a sound changes in its place, can be on two rows, and comes back whole', () => {
  const project = make();
  const one = withSeparated(project, 'e2', partsOf(find(project, 'e2').clip, 'music'));
  assert.deepEqual([one.ids, find(one.next, 'e2').clip.assetId, find(one.next, 'e2').start], [['e2'], music, 1]);
  const whole = withSeparated(one.next, 'e2', partsOf(find(one.next, 'e2').clip, 'all')).next;
  assert.deepEqual(find(whole, 'e2').clip, { ...find(project, 'e2').clip });
  const both = withSeparated(project, 'e2', partsOf(find(project, 'e2').clip, 'both'));
  ok(both.next);
  const [first, second] = both.ids.map((id) => find(both.next, id));
  assert.deepEqual([first.clip.assetId, second.clip.assetId, second.start], [voice, music, 1]);
  assert.ok(first.track.id !== second.track.id && first.clip.group && first.clip.group === second.clip.group);
  // Choosing again never leaves a second voice behind, also when both rows are chosen.
  const again = both.ids.reduce((now, id) => { const there = find(now, id); return there ? withSeparated(now, id, partsOf(there.clip, 'voice')).next : now; }, both.next);
  assert.deepEqual(evaluate(again).entries.filter(({ track }) => track.kind === 'audio').map(({ clip }) => clip.work.only), ['voice']);
  assert.equal(again.tracks.length, 2);
  assert.equal(evaluate(withSeparated(both.next, first.clip.id, partsOf(first.clip, 'both')).next).entries.length, evaluate(both.next).entries.length);
  assert.deepEqual(withSeparated(again, 'gone', []).ids, []);
  // Playing backwards stays, and what was done to a picture does not matter for its sound.
  assert.deepEqual(separateWork({ work: { reverse: true, steady: 2 } }, 'both'), [{ reverse: true, only: 'voice' }, { reverse: true, only: 'music' }]);
  assert.equal(cleanWork({ only: 'drums' }), undefined);
});

test('voice and music together are the sound as it was, also where two pieces meet', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'separate-test-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const frames = 44100 * 46;
  const sound = Buffer.alloc(frames * 4);
  for (let index = 0; index < frames * 2; index++) sound.writeInt16LE(Math.round(9000 * Math.sin(index * 0.031) + 5000 * Math.sin(index * 1.9)), index * 2);
  const places = Object.fromEntries(['all', 'voice', 'music'].map((name) => [name, path.join(folder, name)]));
  await fs.writeFile(places.all, sound);
  const shares = [];
  let turns = 0;
  // Each piece finds a different part of it, and the last one answers too little.
  await splitSound(places.all, places, async (bytes) => { const factor = turns++ ? 0.3 : 0.6; return Float32Array.from({ length: bytes.length / 2 - 4000 }, (_, index) => bytes.readInt16LE(index * 2) * factor); }, (part) => shares.push(part));
  const [own, rest] = await Promise.all([fs.readFile(places.voice), fs.readFile(places.music)]);
  assert.deepEqual([turns, shares.length, shares.at(-1), own.length, rest.length], [2, 2, 1, sound.length, sound.length]);
  let worst = 0;
  for (let index = 0; index < frames * 2; index++) worst = Math.max(worst, Math.abs(own.readInt16LE(index * 2) + rest.readInt16LE(index * 2) - sound.readInt16LE(index * 2)));
  assert.ok(worst <= 1, `${worst}`);
});

test('the AI takes voice and music apart with one edit', async () => {
  const project = make();
  const asked = [];
  const actions = createActions({ project: async () => ({ project, assets }), media: () => assets, announce() {},
    workMedia: async (id, from, to, work) => { asked.push([id, from, to, work.only]); return { imported: [assets.get(work.only === 'voice' ? voice : music)], errors: [] }; },
    ask: async (_, { edits }) => ({ next: applyEdits(project, assets, edits) }) });
  const run = (args) => actions('separate_audio', args);
  const answer = await run({ id: 'c2', revision: 1, keep: 'both' });
  assert.deepEqual(asked, [[film, 20, 30, 'voice'], [film, 20, 30, 'music']]);
  assert.deepEqual(evaluate(answer.next.project).entries.filter(({ track }) => track.kind === 'audio').map(({ clip }) => clip.work?.only), [undefined, 'voice', 'music']);
  await assert.rejects(async () => run({ id: 'zz', revision: 1, keep: 'voice' }), /no clip with sound/);
});
