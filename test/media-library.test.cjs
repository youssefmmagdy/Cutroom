const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { detailsOf, differences } = require('../src/main/media-details.cjs');
const media = require('../src/main/media.cjs');
const { fixtures } = require('../scripts/test-fixtures.cjs');
const { legacyTracks } = require('../src/renderer/project-model.js');
const { addTimeline } = require('../src/renderer/timelines.js');
const { addFolder, cleanFolders, filesIn, folderCounts, markFiles, mediaList, moveFolder, plainText, removeFolder, renameFolder, unusedFiles, usesOf } = require('../src/renderer/media-library.js');

const file = (n, more) => ({ id: n.toString(16).padStart(32, '0'), name: `Take ${n}.mp4`, kind: 'video', duration: n + 1, fps: 30, width: 1080, height: 1920, hasAudio: true, ...more });
const files = [file(1), file(2, { name: 'مُقابلة أولى.mp4' }), file(3, { kind: 'audio', name: 'Song.mp3', width: 0, height: 0, fps: 0 }), file(4, { kind: 'image', name: 'Café.png', duration: 3600, missing: true }), file(10)];
const assets = new Map(files.map((one) => [one.id, one]));
const [a, b, c, d, e] = files.map(({ id }) => id);
const base = () => validatedProject({ name: 'Test', items: [a, b, c, d, e], captions: [], transitions: [], tracks: legacyTracks([{ id: 'a1', assetId: a, in: 0, out: 1, volume: 1, muted: false }]) }, assets);
const valid = (project) => validatedProject(project, assets);

test('Folders, stars, colors and notes are saved, and nothing of them is there before they are used', () => {
  const plain = base();
  assert.ok(!('folders' in plain) && !('itemInfo' in plain));
  const one = addFolder(plain, 'Good');
  const two = addFolder(one.next, 'Good', one.id);
  const three = addFolder(two.next, 'Deep', two.id);
  assert.deepEqual(three.next.folders.map(({ name, parent }) => [name, parent]), [['Good', undefined], ['Good 2', one.id], ['Deep', undefined]], 'one folder inside another at most');
  let next = markFiles(three.next, [a, b], { folder: two.id, stars: 4 });
  next = markFiles(next, [c], { folder: one.id, color: 'teal', note: ' Quiet part ' });
  assert.equal(JSON.stringify(valid(next)), JSON.stringify(next));
  assert.deepEqual([filesIn(next, one.id).length, folderCounts(next).get(one.id), folderCounts(next).get(two.id)], [3, 3, 2]);
  // Without its folder a file moves up, and without marks nothing is left.
  const gone = removeFolder(next, two.id);
  assert.equal(gone.itemInfo[a].folder, one.id);
  assert.deepEqual(gone.items, plain.items);
  const bare = [one.id, three.id].reduce(removeFolder, markFiles(markFiles(gone, [a, b, c], { stars: undefined, color: undefined }), [c], { note: '' }));
  assert.deepEqual(valid(bare), plain);
  assert.equal(renameFolder(next, one.id, ' Best ').folders[0].name, 'Best');
  assert.equal(moveFolder(next, one.id, three.id), next, 'a folder with folders stays outside');
  assert.equal(moveFolder(next, three.id, one.id).folders[2].parent, one.id);
  assert.deepEqual(valid({ ...plain, folders: [{ id: '?', name: 'x' }, { id: 'f1', name: '' }], itemInfo: { [a]: { stars: 9, color: 'mud', folder: 'f7', note: 5 } } }), plain);
  assert.equal(cleanFolders([{ id: 'f1', name: 'A', parent: 'f2' }, { id: 'f2', name: 'B', parent: 'f1' }]).filter(({ parent }) => parent).length, 0);
});

test('The search finds files by name and note, and the views and orders fit', () => {
  const folder = addFolder(base(), 'Good');
  const project = markFiles(markFiles(folder.next, [b], { folder: folder.id, stars: 5 }), [e], { note: 'the smile' });
  const list = (wish) => mediaList(project, assets, project.items, wish);
  assert.deepEqual(list(), [a, c, d, e]);
  assert.deepEqual(list({ folder: folder.id }), [b]);
  assert.deepEqual(list({ search: 'take 1' }), [a, e]);
  assert.deepEqual(list({ search: 'مقابلة اولى' }), [b], 'without the marks of Arabic, in every folder');
  assert.deepEqual([list({ search: 'cafe' }), list({ search: 'SMILE' })], [[d], [e]]);
  assert.deepEqual([list({ view: 'audio' }), list({ view: 'missing' }), list({ view: 'starred' }), list({ view: 'unused' })], [[c], [d], [b], [b, c, d, e]]);
  assert.deepEqual(list({ view: 'video', sort: 'name' }), [a, e, b]);
  assert.deepEqual(list({ view: 'video', sort: 'length' }), [e, b, a]);
  assert.deepEqual(list({ view: 'video', sort: 'size', facts: { [a]: [5, 1], [b]: [9, 3], [e]: [7, 2] } }), [b, e, a]);
  assert.equal(plainText('أُغنية'), 'اغنية');
});

test('A file of a closed timeline is used, and its place can be found', () => {
  const open = valid(addTimeline(base(), 'Empty').next);
  assert.deepEqual(unusedFiles(open, open.items), [b, c, d, e]);
  const [use] = usesOf(open).get(a);
  assert.deepEqual([use.name, use.clip, use.start, use.timeline], ['Timeline 1', 'a1', 0, open.timelines[0].id]);
});

test('500 files are searched in a moment', () => {
  const many = Array.from({ length: 500 }, (_, index) => file(index + 100, { name: `Interview number ${index}.mp4` }));
  const all = new Map(many.map((one) => [one.id, one]));
  const project = { ...base(), items: many.map(({ id }) => id) };
  const times = ['i', 'in', 'interview 4', 'number 49'].map((search) => { const start = performance.now(); assert.ok(mediaList(project, all, project.items, { search, sort: 'name' }).length); return performance.now() - start; });
  assert.ok(Math.min(...times) < 50, times.join());
});

test('The details of a file are read from it, and another file is never taken for it', async (t) => {
  const made = await fixtures(t);
  await made.create('a', 'mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30:d=3', '-f', 'lavfi', '-i', 'sine=d=3', '-c:v', 'libx264', '-c:a', 'aac', '-ac', '2']);
  // Every third picture is left out of the second half, as phones do in the dark.
  await made.create('b', 'mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30:d=4', '-vf', "select='lt(t,2)+not(mod(n,3))'", '-fps_mode', 'vfr', '-c:v', 'libx264']);
  const [first, second] = [...made.assets].map(([, asset]) => asset);
  const inspected = await Promise.all([first, second].map((asset) => media.inspect(asset.file, null, path.dirname(asset.file))));
  const [steady, changing] = await Promise.all(inspected.map(detailsOf));
  assert.deepEqual([steady.picture, steady.sound, steady.channels, steady.rates], ['H.264', 'AAC', 2, undefined]);
  assert.equal(steady.size, (await fs.stat(first.file)).size);
  assert.deepEqual(changing.rates, [10, 30]);
  assert.deepEqual(differences(inspected[0], { ...inspected[0], name: 'other' }), []);
  assert.match(differences(inspected[0], inspected[1])[0], /0:0[0-9.]+ long instead of 0:03/);
  assert.match(differences(inspected[0], { ...inspected[0], width: 640 })[0], /640 × 180 instead of 320 × 180/);
});
