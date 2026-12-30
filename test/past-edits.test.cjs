const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');
const { nameEdit, editName } = require('../src/renderer/edit-names.js');

const fs = require('node:fs');
const os = require('node:os');
const { createVersions } = require('../src/main/versions.cjs');

const root = path.join(__dirname, '..');
const file = (id, name, kind = 'video') => [id, { id, name, kind, duration: 60, hasAudio: true }];
const assets = new Map([file('beach', 'Beach.mp4'), file('city', 'City.mov'), file('sun', 'Sun.jpg', 'image'), file('song', 'Song.mp3', 'audio')]);
const clip = (id, assetId = 'beach', from = 0, more = {}) => ({ id, assetId, in: from, out: from + 4, volume: 1, muted: false, ...more });
const caption = (id, start, more = {}) => ({ id, start, end: start + 1, text: `Words ${id}`, ...more });
const base = { name: 'Film', items: ['beach', 'city', 'song'], rippleOthers: false, transitions: [], captions: [caption('k1', 0), caption('k2', 1), caption('k3', 2)],
  canvas: { mode: 'source', width: 1920, height: 1080, background: '#000000' }, tracks: [
    { id: 't', kind: 'title', name: 'Titles', clips: [{ id: 't1', start: 0, in: 0, out: 3, text: 'Hello there', appearance: { style: 'classic' } }] },
    { id: 'fx', kind: 'effect', name: 'Effects', clips: [{ id: 'e1', start: 1, in: 0, out: 2, preset: 'glitch', intensity: 1 }] },
    { id: 'main', kind: 'video', name: 'Main video', clips: [clip('a'), clip('b', 'city'), clip('c', 'sun', 0), clip('d', 'beach', 10)] },
    { id: 's', kind: 'audio', name: 'Music', clips: [clip('m', 'song', 0, { start: 0 })] }] };
const rows = (project, id, change) => ({ ...project, tracks: project.tracks.map((track) => track.id === id ? { ...track, ...change(track) } : track) });
const clips = (id, change, project = base) => rows(project, id, (track) => ({ clips: change(track.clips) }));
const set = (row, id, changes) => clips(row, (list) => list.map((item) => item.id === id ? { ...item, ...(typeof changes === 'function' ? changes(item) : changes) } : item));
const every = (changes) => clips('main', (list) => list.map((item) => ({ ...item, ...changes })));
const linked = clips('s', (list) => [...list, clip('as', 'beach', 0, { start: 10, group: 'g' })], set('main', 'a', { group: 'g' }));

const edits = [
  ['Added “Beach”', clips('main', (list) => [...list, clip('n', 'beach', 40)])],
  ['Added 2 clips and a text', clips('t', (list) => [...list, { ...list[0], id: 't2', start: 5, text: 'New' }], clips('main', (list) => [...list, clip('n', 'city', 20), clip('o', 'city', 30)]))],
  ['Added “Glitch”', clips('fx', (list) => [...list, { ...list[0], id: 'e2', start: 8 }])],
  ['Added a sticker', clips('t', (list) => [...list, { ...list[0], id: 't2', start: 5, text: '😀' }]), /^Added “😀”$/],
  ['Deleted “City”', clips('main', (list) => list.filter(({ id }) => id !== 'b'))],
  ['Deleted 2 clips and a photo', clips('main', (list) => list.slice(0, 1))],
  ['Split “Beach”', clips('main', (list) => [{ ...list[0], out: 2 }, { ...list[0], id: 'a2', in: 2 }, ...list.slice(1)])],
  ['Split “Hello there”', clips('t', (list) => [{ ...list[0], out: 1 }, { ...list[0], id: 't2', start: 1, out: 2 }])],
  ['Cut a part out of “Beach”', clips('main', (list) => [{ ...list[0], out: 1 }, { ...list[0], id: 'a2', in: 2 }, ...list.slice(1)])],
  ['Froze a picture', clips('main', (list) => [{ ...list[0], out: 2 }, { ...list[0], id: 'f', in: 0, out: 3, freeze: 2 }, { ...list[0], id: 'a2', in: 2 }, ...list.slice(1)])],
  ['Trimmed “Beach”', set('main', 'a', { out: 3 })],
  ['Made longer: “Beach”', set('main', 'a', { out: 5 })],
  ['Slipped “Beach”', set('main', 'd', { in: 11, out: 15 })],
  ['Moved a cut', clips('main', (list) => [{ ...list[0], out: 3 }, { ...list[1], in: -1 }, ...list.slice(2)])],
  ['Moved “City”', clips('main', ([a, b, c, d]) => [a, c, d, b])],
  ['Moved “Song”', set('s', 'm', { start: 3 })],
  ['Moved “Hello there”', set('t', 't1', { start: 3 })],
  ['Changed the color of “Beach”', set('main', 'a', { color: { brightness: 0.2 } })],
  ['Changed the color of 3 clips and a photo', every({ color: { brightness: 0.2 } })],
  ['Changed the speed of “Beach”', set('main', 'a', { speed: 2, out: 6 })],
  ['Changed the volume of “Song”', set('s', 'm', { volume: 0.4 })],
  ['Changed the fades of “Song”', set('s', 'm', { fadeIn: 1 })],
  ['Muted “Beach”', set('main', 'a', { muted: true })],
  ['Turned off “City”', set('main', 'b', { off: true })],
  ['Turned “Beach”', set('main', 'a', { transform: { angle: 20 } })],
  ['Cropped “Beach”', set('main', 'a', { transform: { left: 0.1, right: 0.1 } })],
  ['Changed the mask of “Beach”', set('main', 'a', { mask: { shape: 'circle' } })],
  ['Changed the animation of “Beach”', set('main', 'a', { motionIn: { kind: 'zoom', duration: 1 } })],
  ['Set a keyframe for “Beach”', set('main', 'a', { keys: { x: [{ time: 1, value: 0 }] } })],
  ['Reversed “Beach”', set('main', 'a', { assetId: 'made', source: { assetId: 'beach', in: 0, out: 4 }, work: { reverse: true } }), /^Reversed /],
  ['Changed the words of “Bye”', set('t', 't1', { text: 'Bye' })],
  ['Changed the look of “Hello there”', set('t', 't1', { appearance: { style: 'neon' } })],
  ['Changed the strength of “Glitch”', set('fx', 'e1', { intensity: 0.5 })],
  ['Changed the color and mask of “Beach”', set('main', 'a', { color: { brightness: 1 }, mask: { shape: 'circle' } })],
  ['Changed several settings of “Beach”', set('main', 'a', { color: { brightness: 1 }, mask: { shape: 'circle' }, volume: 0.2, blend: 'screen' })],
  ['Grouped 2 items', clips('main', (list) => list.map((item, index) => index < 2 ? { ...item, group: 'g' } : item))],
  ['Added 12 captions', { ...base, captions: [...base.captions, ...Array.from({ length: 12 }, (_, i) => caption(`n${i}`, 5 + i))] }],
  ['Translated 3 captions', { ...base, captions: base.captions.map((cue) => ({ ...cue, second: 'كلام' })) }],
  ['Changed the words of “New words”', { ...base, captions: [{ ...base.captions[0], text: 'New words' }, ...base.captions.slice(1)] }],
  ['Changed the look of the captions', { ...base, captionStyle: 'neon' }],
  ['Added the transition “Dissolve”', { ...base, transitions: [{ from: 'a', to: 'b', type: 'dissolve', duration: 1 }] }],
  ['Added 2 transitions', { ...base, transitions: [{ from: 'a', to: 'b', type: 'dissolve' }, { from: 'b', to: 'c', type: 'dissolve' }] }],
  ['Set a marker', { ...base, markers: [{ time: 2 }] }],
  ['Marked the part to export', { ...base, range: { start: 1, end: 3 } }],
  ['Set the canvas to 1080 × 1920', { ...base, canvas: { ...base.canvas, mode: 'custom', width: 1080, height: 1920 } }],
  ['Changed the background', { ...base, canvas: { ...base.canvas, background: '#ffffff' } }],
  ['Imported “Sun.jpg”', { ...base, items: [...base.items, 'sun'] }],
  ['Renamed the project to “Holiday”', { ...base, name: 'Holiday' }],
  ['Muted the row “Music”', rows(base, 's', () => ({ muted: true }))],
  ['Added the row “More”', { ...base, tracks: [...base.tracks, { id: 'x', kind: 'title', name: 'More', clips: [] }] }],
  ['Added the timeline “Short”', { ...base, timelines: [{ id: 'f1', name: 'Timeline 1', open: true }, { id: 'f2', name: 'Short' }] }],
  ['Added the timeline “9:16”', { ...base, canvas: { ...base.canvas, width: 1080, height: 1920 }, tracks: base.tracks.slice(1), timelines: [{ id: 'f1', name: 'Timeline 1' }, { id: 'f2', name: '9:16', open: true }] }],
  ['Added a folder to the library', { ...base, folders: [{ id: 'd1', name: 'Phone' }] }],
  ['Sorted “Beach.mp4” into a folder', { ...base, itemInfo: { beach: { folder: 'd1' } } }],
  ['Marked 2 files in the library', { ...base, itemInfo: { beach: { stars: 5 }, city: { stars: 4 } } }],
  ['Wrote a note on “Beach.mp4”', { ...base, itemInfo: { beach: { note: 'the good one' } } }],
  ['Marked a part of a file', { ...base, itemInfo: { beach: { in: 1, out: 3 } } }],
  ['Chose the markers that become chapters', { ...base, chapterColor: 'blue' }]
];

test(`${edits.length} kinds of edits get a plain name`, () => {
  const wrong = edits.map(([name, after, pattern]) => [name, nameEdit(base, after, { assets }), pattern]).filter(([name, got, pattern]) => !(pattern ? pattern.test(got.text) : got.text === name));
  assert.deepEqual(wrong.map(([name, got]) => `${name} <- ${got.text}`), []);
  for (const [, after] of edits) for (const [a, b] of [[base, after], [after, base]]) { const { text, sort } = nameEdit(a, b, { assets }); assert.match(text, /^[A-Z][^{}]*[^ :]$/); assert.ok(sort); assert.notEqual(text, 'Changed the project'); }
});

test('a clip and its own sound count as one, and the AI says itself what it did', () => {
  const moved = clips('s', (list) => list.map((item) => item.id === 'as' ? { ...item, volume: 0.5 } : item), rows(linked, 'main', ({ clips: list }) => ({ clips: list.map((item) => item.id === 'a' ? { ...item, volume: 0.5 } : item) })));
  assert.equal(nameEdit(linked, moved, { assets }).text, 'Changed the volume of “Beach”');
  assert.deepEqual(nameEdit(base, linked, { assets, summary: 'Added 3 titles.' }), { text: 'AI: added 3 titles', sort: 'ai' });
  assert.equal(nameEdit(base, linked, { assets, summary: 'CTA at the end' }).text, 'AI: CTA at the end');
});

test('a name is worked out once for each step', () => {
  const after = edits[0][1];
  assert.equal(editName(base, after, { assets }), editName(base, after, { assets }));
  assert.notEqual(editName(base, edits[4][1], { assets }).text, 'Added “Beach”');
});

test('a state with a name survives the automatic cleaning and does not push out other copies', async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-kept-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  let time = Date.UTC(2026, 0, 1);
  const versions = createVersions(folder, { now: () => time });
  const project = (number) => ({ project: { name: 'Film', number } });
  await versions.keep('a.cutroom', project(0), true);
  // The same content again, now with a name, and twice.
  assert.equal(await versions.keep('a.cutroom', project(0), true, 'First cut'), true);
  assert.equal(await versions.keep('a.cutroom', project(0), true, 'For the client'), true);
  assert.equal(await versions.keep('a.cutroom', project(0), true), false);
  for (let number = 1; number <= 60; number++) { time += 86_400_000; await versions.keep('a.cutroom', project(number), true); }
  const key = versions.keyOf('a.cutroom');
  const all = await Promise.all((await versions.list(key)).map(({ id }) => versions.read(key, id)));
  assert.deepEqual(all.filter(({ title }) => title).map(({ title, data }) => [title, data.project.number]), [['For the client', 0], ['First cut', 0]]);
  assert.equal(all.filter(({ title }) => !title).length, 20);
});

for (const part of ['steps', 'memory']) test(`in the real window: ${part === 'steps' ? 'back and forward give exactly the same project, and a kept state opens' : '200 steps stay small'}`, async () => {
  const { code, words } = await new Promise((resolve) => {
    const child = spawn(process.execPath, ['scripts/look.cjs', 'scripts/check-past-edits.cjs', 'seconds=100', `part=${part}`], { cwd: root, windowsHide: true });
    let words = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (piece) => { words += piece; });
    child.on('exit', (code) => resolve({ code, words }));
  });
  assert.equal(code, 0, words);
});
