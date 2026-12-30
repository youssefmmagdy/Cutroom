const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { inStep } = require('../src/renderer/arrange.js');
const { clipLength, trackEntries } = require('../src/renderer/project-model.js');
const { insertPart, isMarked, markedPart, partClip, withItemInfo } = require('../src/renderer/source-edits.js');

const [v, w, m, p] = ['a', 'b', 'c', 'd'].map((letter) => letter.repeat(32));
const assets = new Map([[v, { id: v, kind: 'video', duration: 20, fps: 60, width: 1080, height: 1920, hasAudio: true }], [w, { id: w, kind: 'video', duration: 20, fps: 30, width: 1080, height: 1920, hasAudio: true }],
  [m, { id: m, kind: 'audio', duration: 60, hasAudio: true }], [p, { id: p, kind: 'image', duration: 1, width: 100, height: 100 }]]);
const clip = (id, assetId, from, to, start, more) => ({ id, assetId, in: from, out: to, volume: 1, muted: false, ...(start !== undefined && { start }), ...more });
const title = (id, start, length) => ({ id, start, in: 0, out: length, text: id, preset: 'hook' });
const row = (id, kind, clips, more) => ({ id, kind, name: id, clips, locked: false, hidden: false, muted: false, ...more });
const make = (main, ...rows) => ({ name: 'P', canvas: { mode: 'source' }, items: [v, w, m, p], captions: [], transitions: [], rippleOthers: false, tracks: [...rows, row('main', 'video', main)] });
const all = (project) => project.tracks.flatMap(trackEntries);
const places = (project) => Object.fromEntries(all(project).map(({ clip: { id }, start, end }) => [id, [start, end].map((time) => Math.round(time * 1000) / 1000)]));
const file = (project, id) => all(project).filter(({ clip: { assetId } }) => assetId === id).map(({ start, end, track, clip: { in: from, out } }) => [track.id, start, end, from, out].map((value) => typeof value === 'number' ? Math.round(value * 1000) / 1000 : value));
const talk = () => ({ ...make([clip('c1', v, 0, 10)], row('t', 'title', [title('early', 1, 1), title('late', 6, 1)]), row('s', 'audio', [clip('song', m, 0, 10, 0)])), captions: [{ id: 'q', start: 7, end: 8, text: 'cue' }] });
const shot = (id = 'new', from = 3, to = 5, more) => clip(id, w, from, to, undefined, more);
const put = (project, way, more) => insertPart(project, assets, more?.clip ?? shot(), { way, kind: 'video', time: 4, target: 'main', ...more });

test('marks are kept with the file and leave nothing behind when they go', () => {
  const plain = make([clip('a1', v, 0, 4)]);
  const marked = withItemInfo(withItemInfo(plain, w, { in: 2 }), w, { out: 5.01 });
  assert.deepEqual(marked.itemInfo, { [w]: { in: 2, out: 5.01 } });
  assert.ok(isMarked(marked, w) && !isMarked(marked, v));
  assert.deepEqual(markedPart(marked, assets, assets.get(w)), { in: 2, out: 5 });
  assert.deepEqual(withItemInfo(marked, w, { in: undefined, out: undefined }), plain);
  assert.equal(partClip(marked, assets, shot(), assets.get(w), 'picture').muted, true);
  const ready = { ...plain, tracks: plain.tracks };
  assert.deepEqual(validatedProject({ ...ready, itemInfo: { [w]: { in: 2, out: 5, odd: 1 }, [v]: { in: 5, out: 3 }, nobody: { in: 1 } } }, assets).itemInfo, { [w]: { in: 2, out: 5 }, [v]: { in: 5 } });
  assert.equal('itemInfo' in validatedProject(ready, assets), false);
});

test('insert splits the clip under the playhead and everything after it moves along', () => {
  const { next, at } = put(talk(), 'insert');
  assert.equal(at, 4);
  assert.deepEqual(file(next, v), [['main', 0, 4, 0, 4], ['main', 6, 12, 4, 10]]);
  assert.deepEqual(file(next, w), [['main', 4, 6, 3, 5]]);
  const { early, late, song } = places(next);
  assert.deepEqual([early, late, song], [[1, 2], [8, 9], [0, 10]]);
  assert.deepEqual([next.captions[0].start, next.captions[0].end, next.rippleOthers], [9, 10, false]);
  // At a cut nothing is split, and behind the end it goes to the end.
  assert.equal(put(make([clip('c1', v, 0, 4), clip('c2', v, 6, 9)]), 'insert').next.tracks[0].clips.map(({ id }) => id).join(), 'c1,new,c2');
  assert.deepEqual(places(put(make([clip('c1', v, 0, 3)]), 'insert').next).new, [3, 5]);
});

test('linked sound stays in step when something is inserted', () => {
  const project = make([clip('c1', v, 0, 10, undefined, { group: 'g', muted: true })], row('s', 'audio', [clip('s1', v, 0, 10, 0, { group: 'g' })]));
  for (const way of ['insert', 'overwrite']) {
    const { next } = put(project, way);
    const [pictures, sounds] = ['main', 's'].map((id) => trackEntries(next.tracks.find((track) => track.id === id)).filter(({ clip: { assetId } }) => assetId === v));
    assert.equal(pictures.length, 2);
    assert.equal(sounds.length, 2);
    for (const [index, picture] of pictures.entries()) { assert.ok(Math.abs(picture.start - sounds[index].start) < 1 / 60); assert.ok(inStep(picture, sounds[index])); }
  }
  // Without a sound of its own the new picture leaves the old sound alone.
  const { next } = put(project, 'overwrite', { clip: shot('new', 3, 5, { muted: true }) });
  assert.deepEqual(file(next, v).filter(([id]) => id === 's').reduce((sum, [, start, end]) => sum + end - start, 0), 10);
});

test('overwrite keeps the length of the row', () => {
  const project = make([clip('c1', v, 0, 5), clip('c2', v, 8, 9), clip('c3', v, 10, 14)]);
  const { next } = put(project, 'overwrite', { clip: shot('new', 3, 6) });
  assert.deepEqual(file(next, v), [['main', 0, 4, 0, 4], ['main', 7, 10, 11, 14]]);
  assert.deepEqual(places(next).new, [4, 7]);
  const upper = make([clip('c1', v, 0, 12)], row('o', 'video', [clip('o1', v, 0, 6, 2), clip('o2', v, 0, 2, 9)]));
  assert.deepEqual(file(put(upper, 'overwrite', { target: 'o' }).next, v).filter(([id]) => id === 'o').sort((a, b) => a[1] - b[1]), [['o', 2, 4, 0, 2], ['o', 6, 8, 4, 6], ['o', 9, 11, 0, 2]]);
});

test('insert on another row moves only what comes after on it', () => {
  const upper = make([clip('c1', v, 0, 12)], row('o', 'video', [clip('o1', v, 0, 6, 2), clip('o2', v, 0, 2, 9)]));
  const { next } = put(upper, 'insert', { target: 'o' });
  assert.deepEqual(places(next).c1, [0, 12]);
  assert.deepEqual(places(next).o2, [11, 13]);
  assert.deepEqual(file(next, v).filter(([id]) => id === 'o').map(([, start, end]) => [start, end]).sort((a, b) => a[0] - b[0]), [[2, 4], [6, 10], [11, 13]]);
});

test('on top finds a free row above every picture of that time', () => {
  const project = make([clip('c1', v, 0, 12)], row('high', 'video', [clip('o1', v, 0, 6, 2)]), row('low', 'video', []));
  const { next } = put(project, 'top');
  const at = next.tracks.findIndex(({ clips }) => clips.some(({ id }) => id === 'new'));
  assert.ok(at < next.tracks.findIndex(({ id }) => id === 'high'));
  const free = put(make([clip('c1', v, 0, 12)], row('o', 'video', [clip('o1', v, 0, 2, 8)])), 'top').next;
  assert.equal(free.tracks.length, 2);
  // Only the sound goes to a row for sound.
  const sound = insertPart(make([clip('c1', v, 0, 12)], row('s', 'audio', [])), assets, shot(), { way: 'top', kind: 'audio', time: 4 }).next;
  assert.deepEqual(file(sound, w), [['s', 4, 6, 3, 5]]);
});

test('fit changes the speed to fill a gap or the range exactly, or says why not', () => {
  const project = make([clip('c1', v, 0, 12)], row('o', 'video', [clip('o1', v, 0, 2, 1), clip('o2', v, 0, 2, 7)]));
  const { next, note } = put(project, 'fit');
  assert.deepEqual(places(next).new, [3, 7]);
  assert.equal(all(next).find(({ clip: { id } }) => id === 'new').clip.speed, 0.5);
  assert.match(note, /0\.50 times/);
  const ranged = put({ ...project, range: { start: 9, end: 10 } }, 'fit').next;
  assert.deepEqual(places(ranged).new, [9, 10]);
  assert.match(put({ ...project, range: { start: 9, end: 9.1 } }, 'fit').problem, /too long/);
  assert.match(put(make([clip('c1', v, 0, 12)]), 'fit').problem, /no gap/);
  const still = put(project, 'fit', { clip: clip('new', p, 0, 3) }).next;
  assert.deepEqual(places(still).new, [3, 7]);
  assert.equal(clipLength(all(still).find(({ clip: { id } }) => id === 'new').clip), 4);
});

test('a locked track says so', () => {
  const project = make([clip('c1', v, 0, 12)]);
  project.tracks[0].locked = true;
  assert.match(put(project, 'insert').problem, /locked/);
  assert.ok(put(project, 'top').next);
});
