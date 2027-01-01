const assert = require('node:assert/strict');
const test = require('node:test');
const { libraryMenuFor, menuFor, hindrance } = require('../src/renderer/clip-menu.js');
const { onlyChosen, pickOut, rangeWith, spanOf, switchOff } = require('../src/renderer/clip-extras.js');
const { audioStems, drawnTransitions, evaluate, legacyTracks, mainTrackId } = require('../src/renderer/project-model.js');

const film = { id: 'a'.repeat(32), kind: 'video', duration: 60, fps: 30, width: 1920, height: 1080, hasAudio: true };
const song = { id: 'b'.repeat(32), kind: 'audio', duration: 60, hasAudio: true };
const assets = new Map([film, song].map((asset) => [asset.id, asset]));
const clip = (id, from, to, more = {}) => ({ id, assetId: film.id, in: from, out: to, volume: 1, muted: false, ...more });
const main = [clip('a1', 0, 4), clip('a2', 10, 14), clip('a3', 20, 24)];
const base = () => ({ name: 'Test', items: [film.id, song.id], captions: [{ id: 'c1', start: 5, end: 7, text: 'Hello' }, { id: 'c2', start: 9, end: 10, text: 'Bye' }], transitions: [{ from: 'a1', to: 'a2', kind: 'dissolve', duration: 0.5 }],
  tracks: [{ id: 'f1', kind: 'title', name: 'Titles', clips: [{ id: 't1', start: 3, in: 0, out: 3, text: 'Title', preset: 'hook' }] }, ...legacyTracks(main), { id: 'e1', kind: 'audio', name: 'Music', clips: [{ id: 'e2', assetId: song.id, start: 0, in: 0, out: 12, volume: 1, muted: false }] }] });
const video = { kind: 'video', count: 1, media: true, video: true, runs: true, sound: true, talks: true, file: true, shots: true, recordings: 1, pictures: 1, look: undefined };
const names = (facts, more) => menuFor(facts, more).flat().map(({ id }) => id);
const entry = (facts, id, more) => menuFor(facts, more).flat().find((item) => item.id === id);

test('The right-click menus hold what their kind of item needs', () => {
  const wanted = { video: ['copy', 'cut', 'copy-look', 'paste-look', 'delete', 'edit', 'ai-edit', 'ai-tools', 'shots', 'transcript', 'make-sound', 'separate', 'extract', 'align', 'compound', 'cameras', 'save-preset', 'group', 'ungroup', 'export-chosen', 'off', 'trim', 'swap', 'restore', 'relink', 'reveal', 'range', 'speed-lines'],
    item: ['copy', 'cut', 'copy-look', 'paste-look', 'delete', 'align', 'compound', 'cameras', 'save-preset', 'group', 'ungroup', 'off', 'speed-lines', 'range'],
    audio: ['copy', 'cut', 'copy-look', 'paste-look', 'delete', 'transcript', 'make-sound', 'separate', 'align', 'compound', 'cameras', 'save-preset', 'group', 'ungroup', 'off', 'relink', 'reveal', 'range'] };
  for (const [kind, ids] of Object.entries(wanted)) {
    const found = names({ ...video, kind });
    assert.deepEqual(ids.filter((id) => !found.includes(id)), [], kind);
    assert.equal(new Set(found).size, found.length, `${kind} has nothing twice`);
  }
  assert.ok(names({ kind: 'gap' }).includes('close-gap'));
  assert.ok(names({ kind: 'caption', count: 1 }).includes('off'));
  const edit = entry(video, 'edit');
  assert.ok(edit.items.flat().some(({ id }) => id === 'freeze'), 'Freeze stays in the video Edit menu');
  assert.ok(edit.items.flat().some(({ id }) => id === 'crop'), 'Crop is available in the video Edit menu');
});

test('An entry of the menu says why it cannot be used', () => {
  assert.equal(hindrance('extract', video), '');
  assert.match(hindrance('extract', { ...video, sound: false }), /no sound/);
  assert.match(hindrance('extract', { ...video, muted: true }), /off already/);
  assert.match(hindrance('group', video), /two or more/);
  assert.equal(hindrance('group', { ...video, count: 2 }), '');
  assert.match(hindrance('delete', { ...video, locked: true }), /locked/);
  assert.equal(hindrance('copy', { ...video, locked: true }), '');
  assert.match(hindrance('relink', video), /belongs/);
  assert.equal(hindrance('relink', { ...video, missing: true }), '');
  assert.match(hindrance('reveal', { ...video, file: false }), /comes with Cutroom/);
  assert.match(hindrance('split', video), /playhead/);
  assert.equal(hindrance('split', { ...video, inside: true }), '');
  const look = { fits: true, parts: ['color'] };
  assert.equal(hindrance('paste-look', { ...video, look }), '');
  assert.equal(hindrance('paste-look:color', { ...video, look }), '');
  assert.match(hindrance('paste-look:mask', { ...video, look }), /has none/);
  assert.match(hindrance('paste-look', { ...video, look: { fits: false, parts: [] } }), /another kind/);
});

test('The menu follows the state of the clip', () => {
  assert.equal(entry(video, 'off').name, 'Deactivate clip');
  assert.equal(entry({ ...video, off: true }, 'off').name, 'Activate clip');
  assert.equal(entry({ ...video, speedLines: true }, 'speed-lines').checked, true);
  assert.ok(entry({ ...video, compound: true }, 'open-compound') && !entry({ ...video, compound: true }, 'compound'));
  assert.ok(entry({ ...video, compound: true, count: 2 }, 'compound'), 'a selection of multiple clips can itself be compounded');
  assert.ok(entry({ ...video, cameras: true }, 'switch-cameras') && !entry({ ...video, cameras: true }, 'cameras'));
  const restore = entry(video, 'restore', { restore: [[{ id: 'none', name: 'None', checked: false }], [{ id: 'slog3', name: 'Sony S-Log3', checked: true }]] });
  assert.deepEqual(restore.items.flat().map(({ id, checked }) => [id, checked]), [['restore:none', false], ['restore:slog3', true]]);
  // A menu without anything to use inside is grey itself.
  assert.match(entry({ ...video, kind: 'item', inside: false, locked: true }, 'edit').why, /locked/);
  assert.match(entry(video, 'edit').items.flat().find(({ id }) => id === 'join').why, /same shot/);
});

test('What is switched off keeps its place and is neither seen nor heard', () => {
  const { next, off, count } = switchOff(base(), new Set(['a2', 'e2']), new Set(['c1']));
  assert.deepEqual([off, count], [true, 3]);
  const { entries, visuals, duration } = evaluate(next);
  assert.equal(duration, 12);
  assert.equal(entries.find((item) => item.clip.id === 'a3').start, 8);
  assert.ok(!visuals.some((item) => item.clip.id === 'a2'));
  assert.deepEqual(audioStems(entries, assets).map(({ id }) => id).sort(), ['a1', 'a3']);
  assert.deepEqual(drawnTransitions(next, assets), []);
  assert.equal(next.transitions.length, 1);
  const back = switchOff(next, new Set(['a2', 'e2']), new Set(['c1']));
  assert.equal(back.off, false);
  assert.deepEqual(back.next, base());
  const locked = base();
  locked.tracks.find(({ id }) => id === mainTrackId).locked = true;
  assert.equal(switchOff(locked, new Set(['a2']), new Set()).count, 0);
});

test('A range keeps its other side as long as that makes sense', () => {
  assert.deepEqual(rangeWith(undefined, { start: 3 }, 12), { start: 3, end: 12 });
  assert.deepEqual(rangeWith({ start: 1, end: 6 }, { start: 3 }, 12), { start: 3, end: 6 });
  assert.deepEqual(rangeWith({ start: 1, end: 6 }, { start: 8 }, 12), { start: 8, end: 12 });
  assert.deepEqual(rangeWith({ start: 4, end: 6 }, { end: 2 }, 12), { start: 0, end: 2 });
  assert.equal(rangeWith(undefined, { start: 12 }, 12), undefined);
  assert.deepEqual(spanOf(base(), new Set(['a2']), new Set(['c2'])), { start: 4, end: 10 });
  assert.equal(spanOf(base(), new Set(), new Set()), undefined);
});

test('An export of the selection holds nothing else', () => {
  const next = onlyChosen(base(), assets, new Set(['a1', 'a3']), new Set(), 30);
  const { entries, duration } = evaluate(next);
  assert.equal(duration, 8);
  assert.deepEqual(entries.filter((item) => !item.clip.off).map((item) => [item.clip.id, item.start]), [['a1', 0], ['a3', 4]]);
  assert.deepEqual(next.captions, []);
  const text = onlyChosen(base(), assets, new Set(['t1']), new Set(['c1']), 30);
  assert.equal(evaluate(text).duration, 4);
  assert.deepEqual(text.captions.map(({ start, end }) => [start, end]), [[2, 4]]);
  assert.deepEqual(evaluate(text).entries.filter((item) => !item.clip.off).map((item) => item.clip.id), ['t1']);
});

test('Chosen items can be taken out as a project of their own', () => {
  const pair = pickOut(base(), assets, new Set(['a1', 'a2', 't1']), new Set(['c1']));
  assert.equal(pair.together, true);
  assert.deepEqual(pair.project.items, [film.id]);
  assert.equal(pair.project.transitions.length, 1);
  assert.deepEqual(evaluate(pair.project).entries.map((item) => [item.clip.id, item.start, item.end]).sort(), [['a1', 0, 4], ['a2', 4, 8], ['t1', 3, 6]]);
  // From the second clip on: what began earlier starts with it.
  const late = pickOut(base(), assets, new Set(['a2', 't1', 'e2']), new Set(['c1', 'c2']), { exact: true });
  assert.deepEqual([late.start, late.end, late.shorter], [4, 8, 3]);
  const items = Object.fromEntries(evaluate(late.project).entries.map((item) => [item.clip.id, item]));
  assert.deepEqual([items.a2.start, items.a2.end, items.t1.start, items.t1.end, items.e2.start, items.e2.end], [0, 4, 0, 2, 0, 4]);
  assert.equal(items.e2.clip.in, 4);
  assert.deepEqual(late.project.captions.map(({ start, end }) => [start, end]), [[1, 3]]);
  // Main clips with others between them keep their times on a row of their own.
  const apart = pickOut(base(), assets, new Set(['a1', 'a3']), new Set());
  assert.equal(apart.together, false);
  assert.deepEqual(evaluate(apart.project).entries.map((item) => [item.start, item.end]), [[0, 4], [8, 12]]);
  assert.deepEqual(pickOut(base(), assets, new Set(['a1', 'a3']), new Set(), { exact: true }), { apart: true });
  assert.deepEqual(pickOut(base(), assets, new Set(), new Set(['c2'])).project.captions.map(({ start, end }) => [start, end]), [[0, 1]]);
  assert.equal(pickOut(base(), assets, new Set(), new Set()), undefined);
});

test('the menu of the library says why something is not possible', () => {
  const why = (facts) => Object.fromEntries(libraryMenuFor({ count: 1, missing: false, file: true, inside: false, free: true, ...facts }).flat().map((entry) => [entry.id, entry.why]));
  assert.deepEqual(why({}), { 'media-watch': '', 'media-add': '', 'media-relink': 'Its file is where it belongs.', 'media-reveal': '', 'media-remove': '' });
  assert.match(why({ free: false })['media-remove'], /timeline shows it/);
  assert.match(why({ inside: true })['media-remove'], /whole video/);
  assert.match(why({ count: 2 })['media-reveal'], /only one/);
  assert.match(why({ missing: true })['media-add'], /missing/);
  assert.equal(why({ missing: true })['media-relink'], '');
  assert.match(why({ file: false })['media-reveal'], /comes with Cutroom/);
});

test('Separate audio offers the whole sound only where it was changed', () => {
  const inside = (facts) => entry({ ...video, ...facts }, 'separate').items.flat().map(({ id }) => id);
  assert.deepEqual(inside({}), ['separate:voice', 'separate:music', 'separate:both']);
  assert.equal(inside({ kind: 'audio', separated: true }).at(-1), 'separate:all');
  assert.match(hindrance('separate', { ...video, muted: true }), /its own row/);
  assert.match(hindrance('separate:voice', { ...video, sound: false }), /no sound/);
});
