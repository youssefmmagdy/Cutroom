const assert = require('node:assert/strict');
const test = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { evaluate, workClip, freezeClip } = require('../src/renderer/project-model.js');
const marks = require('../src/renderer/markers.js');
const { changeRows, duplicateRow } = require('../src/renderer/rows.js');
const { applyEdits, changesBetween, describeProject, editNames } = require('../src/renderer/claude-edits.js');
const { addTimeline } = require('../src/renderer/timelines.js');

const phone = { id: 'a'.repeat(32), name: 'phone.mp4', kind: 'video', duration: 60, fps: 30, width: 1080, height: 1920, hasAudio: true };
const assets = new Map([[phone.id, phone]]);
const clip = (id, from, to, more = {}) => ({ id, assetId: phone.id, in: from, out: to, volume: 1, muted: false, ...more });
const track = (id, clips, more = {}) => ({ id, kind: 'video', name: id === 'main' ? 'Main video' : 'Overlay', locked: false, hidden: false, muted: false, clips, ...more });
const make = (more = {}) => validatedProject({ name: 'Test', captions: [], canvas: { mode: 'landscape', width: 1920, height: 1080, background: '#000000' }, items: [phone.id], tracks: [track('b1', [clip('d1', 0, 2, { start: 1 })]), track('main', [clip('c1', 0, 4), clip('c2', 10, 14, { speed: 2 })])],
  transitions: [{ from: 'c1', to: 'c2', kind: 'dissolve', duration: 0.5 }], ...more }, assets);
const saved = (project) => validatedProject(JSON.parse(JSON.stringify(project)), assets);

test('A row keeps its name, color and height, and one of the usual height is saved as before', () => {
  const plain = make();
  assert.ok(plain.tracks.every((row) => !('color' in row) && !('size' in row)));
  const one = changeRows(plain, 'b1', { name: '  B  roll ', color: 'teal', size: 'small' });
  assert.deepEqual((({ name, color, size }) => ({ name, color, size }))(saved(one).tracks[0]), { name: 'B roll', color: 'teal', size: 'small' });
  assert.equal(one.tracks[1], plain.tracks[1]);
  assert.ok(changeRows(one, undefined, { size: 'large' }).tracks.every(({ size }) => size === 'large'));
  assert.equal(JSON.stringify(saved(changeRows(changeRows(one, undefined, { size: 'usual' }), 'b1', { name: 'Overlay', color: undefined }))), JSON.stringify(plain));
  assert.equal(changeRows(plain, 'b1', { name: '  ' }).tracks[0].name, 'Overlay');
  assert.ok(!('color' in saved({ ...plain, tracks: plain.tracks.map((row) => ({ ...row, color: 'url(x)', size: 'huge' })) }).tracks[0]));
});

test('A copy of a row has the same clips at the same places, with a life of their own', () => {
  const project = make();
  const { next, id } = duplicateRow(project, 'main');
  const places = (from, row) => evaluate(from).entries.filter(({ track: { id: of } }) => of === row).map(({ clip: { assetId, in: at, out, speed }, start, end }) => ({ assetId, at, out, speed, start, end }));
  const ready = saved(next);
  assert.deepEqual(ready.tracks.map((row) => row.id), ['b1', id, 'main']);
  assert.deepEqual(places(ready, id), places(project, 'main'));
  assert.equal(evaluate(ready).duration, evaluate(project).duration);
  assert.equal(new Set(ready.tracks.flatMap(({ clips }) => clips.map((one) => one.id))).size, 5);
  assert.equal(ready.transitions.length, 2);
  assert.equal(JSON.stringify(ready.tracks[2]), JSON.stringify(project.tracks[1]));
  const grouped = make({ tracks: [track('main', [clip('c1', 0, 4, { group: 'e1' }), clip('c2', 10, 14, { group: 'e1' })])], transitions: [] });
  const copy = duplicateRow(grouped, 'main').next.tracks[0].clips;
  assert.ok(copy[0].group && copy[0].group === copy[1].group && copy[0].group !== 'e1');
});

test('Markers keep color, note and length, and those on a clip go where it goes', () => {
  const project = make({ markers: [{ time: 2, name: 'Start', color: 'red', note: ' Two\nlines ', length: 1.5 }, { time: 3, color: 'none', length: -2 }] });
  assert.deepEqual(project.markers, [{ time: 2, name: 'Start', color: 'red', note: 'Two\nlines', length: 1.5 }, { time: 3 }]);
  const second = evaluate(project).entries.find(({ clip: { id } }) => id === 'c2');
  const on = saved(marks.markOnClip(project, second, second.start + 1, { name: 'Jump', color: 'blue' }));
  const jump = (from) => marks.allMarks(from).filter(({ name }) => name === 'Jump').map(({ time }) => time);
  assert.deepEqual(jump(on), [second.start + 1]);
  // Double speed: one second on the timeline is two of the file.
  assert.deepEqual(on.tracks[1].clips[1].marks, [{ time: 12, name: 'Jump', color: 'blue' }]);
  const change = (from, id, more) => ({ ...from, transitions: [], tracks: from.tracks.map((row) => ({ ...row, clips: row.clips.map((one) => one.id === id ? { ...one, ...more } : one) })) });
  assert.deepEqual(jump(change(on, 'c1', { out: 3 })), [second.start + 1 - 1 + (jump(change(on, 'c1', {}))[0] - jump(on)[0])]);
  assert.deepEqual(jump(change(on, 'c2', { in: 13 })), [], 'trimmed away');
  const [mark] = marks.allMarks(on).filter(({ clip: id }) => id);
  assert.equal(marks.findMarks(on, 'jump').length, 1);
  assert.equal(marks.findMarks(on, 'two LINES').length, 1);
  const loose = saved(marks.toggleOnClip(on, mark));
  assert.ok(!('marks' in loose.tracks[1].clips[1]));
  assert.deepEqual(jump(loose), [second.start + 1]);
  assert.deepEqual(marks.allMarks(marks.changeMark(on, mark, { name: undefined, note: 'x' })).find(({ clip: id }) => id).note, 'x');
  assert.ok(!('marks' in marks.removeMark(on, mark).tracks[1].clips[1]));
  // Played backwards, the moment is as far from the end as it was from the start. The held frame of a freeze has no marker of its own.
  const back = workClip(on.tracks[1].clips[1], { reverse: true }, { id: 'b'.repeat(32), duration: 4 });
  assert.deepEqual([back.in, back.out, back.marks[0].time], [0, 4, 2]);
  assert.equal(workClip(back).marks[0].time, 12);
  const held = freezeClip(on, evaluate(on).entries.find(({ clip: { id } }) => id === 'c2'), phone, second.start + 0.5, 1, 30).next;
  assert.equal(marks.allMarks(held).filter(({ clip: id }) => id).length, 1);
  // Chapters: all of them, or one color.
  assert.equal(marks.chapterMarks(on).length, 3);
  assert.deepEqual(marks.chapterMarks(saved({ ...on, chapterColor: 'blue' })).map(({ name }) => name), ['Jump']);
  assert.ok(!('chapterColor' in saved({ ...on, chapterColor: 'black' })));
});

test('The AI reads and sets markers with all they have, sorts files, and takes nothing away', () => {
  const start = make({ markers: [{ time: 2, name: 'Start', color: 'red', note: 'Mine', length: 1 }, { time: 3 }] });
  const second = evaluate(start).entries.find(({ clip: { id } }) => id === 'c2').start;
  const edit = (project, ...edits) => saved(applyEdits(project, assets, edits).project);
  // A plain list of times keeps what the marks there had, as it kept the names before.
  assert.deepEqual(edit(start, { do: 'set_markers', times: [2, 5] }).markers, [start.markers[0], { time: 5 }]);
  const marked = edit(start, { do: 'set_markers', times: [2, { time: second + 1, on: 'c2', name: 'Jump', color: 'pink', length: 0.5 }] });
  assert.deepEqual(marked.tracks[1].clips[1].marks, [{ time: 12, name: 'Jump', color: 'pink', length: 0.5 }]);
  assert.deepEqual(describeProject(marked, assets).markers, [start.markers[0], { time: second + 1, name: 'Jump', color: 'pink', length: 0.5, on: 'c2' }]);
  assert.deepEqual(edit(marked, { do: 'set_markers', times: [] }).tracks[1].clips[1].marks, marked.tracks[1].clips[1].marks, 'marks on clips stay');
  assert.throws(() => edit(start, { do: 'set_markers', times: [{ time: 1, color: 'black' }] }), /color must be one of/);
  assert.throws(() => edit(start, { do: 'set_markers', times: [{ time: 1, on: 'c2' }] }), /not inside/);
  const sorted = edit(start, { do: 'mark_files', assets: [phone.id], folder: 'Day 1/Good', stars: 4, note: 'Calm light' }, { do: 'mark_files', assets: [phone.id], folder: 'Day 1/Good', color: 'green' });
  assert.deepEqual(sorted.folders.map(({ name, parent }) => [name, Boolean(parent)]), [['Day 1', false], ['Good', true]]);
  const [file] = describeProject(sorted, assets).media;
  assert.deepEqual([file.folder, file.stars, file.color, file.note], ['Day 1/Good', 4, 'green', 'Calm light']);
  assert.equal(describeProject(edit(sorted, { do: 'mark_files', assets: [phone.id], folder: '' }), assets).media[0].folder, undefined);
  assert.throws(() => edit(start, { do: 'mark_files', assets: ['b'.repeat(32)], stars: 2 }), /no file/);
  const two = addTimeline(start, 'Short', { time: 0, zoom: 34 }).next;
  assert.deepEqual(describeProject(two, assets).timelines.map(({ name, open }) => [name, open]), [['Timeline 1', undefined], ['Short', true]]);
  assert.match(changesBetween(start, two).join(), /opened the timeline "Short"/);
  assert.ok(!('timelines' in describeProject(start, assets)));
  assert.throws(() => edit(two, { do: 'open_timeline', timeline: 'Timeline 1' }), /only edit of its call/);
  assert.ok(!editNames.some((name) => /remove_(timeline|file)|delete/.test(name)));
});
