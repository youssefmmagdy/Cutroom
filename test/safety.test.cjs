const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createLog } = require('../src/main/log.cjs');
const { findFiles, packProject } = require('../src/main/pack.cjs');
const { repairedProject, validatedProject } = require('../src/main/project-check.cjs');
const { createVersions } = require('../src/main/versions.cjs');

async function temporary(t) {
  const folder = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'cutroom-safety-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}
const id = 'a'.repeat(32);
const registry = new Map([[id, { id, name: 'beach.mp4', kind: 'video', duration: 20, hasAudio: true, width: 1920, height: 1080 }]]);
const clip = (name, inPoint, out, more) => ({ id: name, assetId: id, in: inPoint, out, volume: 1, muted: false, ...more });
const whole = () => ({ name: 'Holiday', items: [id], captions: [{ id: 'c1', start: 0, end: 1, text: 'Hello' }, { id: 'c2', start: 2, end: 3, text: 'Bye' }],
  transitions: [{ from: 'a1', to: 'a2', kind: 'dissolve', duration: 0.5 }],
  tracks: [{ id: 'b1', kind: 'title', name: 'Text', clips: [{ id: 'd1', start: 0, in: 0, out: 2, text: 'Title', preset: 'hook' }, { id: 'd2', start: 4, in: 0, out: 2, text: 'Second', preset: 'hook' }] },
    { id: 'main', kind: 'video', name: 'Main video', clips: [clip('a1', 0, 4), clip('a2', 6, 9), clip('a3', 10, 12)] }] });

test('a whole project passes unchanged, and a damaged one loses only its bad items', () => {
  const good = repairedProject(whole(), registry);
  assert.deepEqual(good.left, []);
  assert.deepEqual(good.project, validatedProject(whole(), registry));

  const project = whole();
  project.tracks[1].clips[1] = clip('a2', 9, 6);
  project.tracks[1].clips[2].keyframes = [{ time: 'soon' }];
  project.tracks[0].clips[1].start = null;
  project.tracks.push({ id: 'f1', kind: 'unknown', name: 'Odd row', clips: [{}, {}] });
  project.captions[1].end = -5;
  project.captions.push(null);
  project.canvas = { mode: 'custom', width: 9e9, height: 2 };
  assert.throws(() => validatedProject(project, registry));
  const { project: saved, left } = repairedProject(project, registry);
  assert.deepEqual(saved.tracks.map(({ clips }) => clips.map((item) => item.id)), [['d1'], ['a1', 'a3']]);
  assert.equal(saved.tracks[1].clips[1].keyframes, undefined);
  assert.deepEqual(saved.captions.map(({ text }) => text), ['Hello']);
  const said = left.join('; ');
  for (const words of ['the canvas size', '“beach.mp4” number 2 in “Main video”', 'the keyframes of “beach.mp4” number 3', '“Second”', 'the row “Odd row” with 2 items', 'the caption “Bye”']) assert.ok(said.includes(words), `${words} in ${said}`);
});

test('strange content never breaks the repair', () => {
  assert.throws(() => repairedProject(null, registry));
  for (const project of [{}, { tracks: 'x' }, { tracks: [null, 3, { id: 'main' }] }, { name: 4, items: 'no', captions: {}, transitions: 7, tracks: [] }]) {
    const { project: saved } = repairedProject(project, registry);
    assert.ok(saved.tracks.some(({ id: name }) => name === 'main'));
  }
  const twice = whole();
  twice.tracks[1].clips.push(clip('a1', 0, 1));
  assert.equal(repairedProject(twice, registry).project.tracks[1].clips.length, 3);
  const overlap = whole();
  overlap.tracks[0].clips[1].start = 1;
  assert.deepEqual(repairedProject(overlap, registry).project.tracks[0].clips.map((item) => item.id), ['d1']);
});

test('versions keep the last 20 copies and one for each day of two weeks', async (t) => {
  let time = new Date(2026, 5, 30, 12).getTime();
  const day = 86_400_000;
  const versions = createVersions(await temporary(t), { now: () => time });
  const file = 'C:\\Videos\\Holiday.cutroom';
  const key = versions.keyOf(file);
  const start = time;
  let count = 0;
  const save = (always) => versions.keep(file, { version: 10, project: { count: ++count } }, always);
  for (let before = 20; before >= 1; before--) for (const hour of [0, 1, 2]) { time = start - before * day + hour * 3_600_000; await save(); }
  time = start;
  for (let step = 0; step < 25; step++) { time += 4 * 60_000; await save(); }
  const list = await versions.list(key);
  assert.ok(list.every(({ time: at }, index) => !index || at < list[index - 1].time));
  assert.equal(list.filter(({ time: at }) => at > start).length, 20);
  const older = list.filter(({ time: at }) => at < start).map(({ time: at }) => new Date(at).toDateString());
  assert.equal(older.length, 14);
  assert.equal(new Set(older).size, 14);
  // Saves in quick succession, and saves without a change, make no copies.
  time += 1000;
  assert.equal(await save(), false);
  time += 10 * 60_000;
  assert.equal(await save(), true);
  assert.equal(await versions.keep(file, { version: 10, project: { count } }, true), false);
  time += 1000;
  assert.equal(await save(true), true);
  const [newest] = await versions.list(key);
  const read = await versions.read(key, newest.id);
  assert.deepEqual([read.file, read.data.project.count], [file, count]);
  assert.deepEqual(await versions.list(versions.keyOf('C:\\other.cutroom')), []);
  await assert.rejects(versions.list('../..'));
  await assert.rejects(versions.read(key, 'nothing'));
});

test('a packed project has every file once, and says what is missing', async (t) => {
  const folder = await temporary(t);
  const files = {};
  for (const [name, place] of [['one', 'a/clip.mp4'], ['two', 'b/clip.mp4'], ['song', 'song.mp3']]) {
    files[name] = path.join(folder, place);
    await fs.mkdir(path.dirname(files[name]), { recursive: true });
    await fs.writeFile(files[name], name);
  }
  const assets = new Map([['1', { name: 'clip.mp4', file: files.one }], ['2', { name: 'clip.mp4', file: files.two }], ['3', { name: 'song.mp3', file: files.song }],
    ['4', { name: 'song.mp3', file: files.song }], ['5', { name: 'gone.mov', file: 'C:\\gone.mov', missing: true }], ['6', { name: 'Beat', file: 'C:\\app\\beat.m4a', soundKey: 'beat' }]]);
  let moved;
  const steps = [];
  const pack = () => packProject({ name: 'Holiday', parent: folder, assets, write: async (file, next) => { moved = next; await fs.writeFile(file, '{}'); }, advance: (part) => steps.push(part) });
  const result = await pack();
  assert.deepEqual((await fs.readdir(path.join(folder, 'Holiday', 'media'))).sort(), ['clip (2).mp4', 'clip.mp4', 'song.mp3']);
  assert.equal(await fs.readFile(moved.get('2').file, 'utf8'), 'two');
  assert.equal(moved.get('3').file, moved.get('4').file);
  assert.equal(moved.get('6').file, 'C:\\app\\beat.m4a');
  assert.deepEqual(result.missing, ['gone.mov']);
  assert.equal(steps.at(-1), 1);
  assert.equal(path.basename((await pack()).folder), 'Holiday (2)');
  assert.equal(await fs.readFile(files.one, 'utf8'), 'one');
  await assert.rejects(packProject({ name: 'Broken', parent: folder, assets, write: () => { throw new Error('no'); } }), /no/);
  assert.equal(await fs.access(path.join(folder, 'Broken')).then(() => true, () => false), false);

  const found = await findFiles(folder, ['SONG.mp3', 'none.mp4']);
  assert.deepEqual([found.get('SONG.mp3').length, found.get('none.mp4')], [3, []]);
});

test('the log keeps each error once', async (t) => {
  const file = path.join(await temporary(t), 'logs', 'cutroom.log');
  const log = createLog(file);
  for (let turn = 0; turn < 3; turn++) log.write('window', 'The same problem');
  log.write('main', new Error('Another problem'));
  const lines = (await fs.readFile(file, 'utf8')).split('\n');
  assert.equal(lines.filter((line) => line.includes('problem')).length, 2);
});

test('a setting out of range is named', () => {
  const id = 'a'.repeat(32);
  const film = { id, kind: 'video', duration: 60, fps: 30, width: 1920, height: 1080, hasAudio: true };
  const project = { name: 'T', items: [id], captions: [], transitions: [], tracks: [{ id: 'main', kind: 'video', name: 'Main', clips: [{ id: 'a1', assetId: id, in: 0, out: 4, volume: 1, muted: false, transform: { x: 0, y: 9, scale: 1 } }] }] };
  assert.throws(() => require('../src/main/project-check.cjs').validatedProject(project, new Map([[id, film]])), /transform y must be a number from -2 to 2/);
});
