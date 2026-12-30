const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { inStep, keepTogether, splitTogether } = require('../src/renderer/arrange.js');
const { clipLength, sourceAt, trackEntries } = require('../src/renderer/project-model.js');
const { edgeTo, footageAround, joinClips, nearestEdge, rippleTrim, slideClip, stretchClip } = require('../src/renderer/trim-tools.js');

const [v, w, m] = ['a', 'b', 'c'].map((letter) => letter.repeat(32));
const assets = new Map([[v, { id: v, kind: 'video', duration: 20, fps: 60, width: 1080, height: 1920, hasAudio: true }], [w, { id: w, kind: 'video', duration: 20, fps: 60, width: 1080, height: 1920, hasAudio: true }],
  [m, { id: m, kind: 'audio', duration: 60, hasAudio: true }]]);
const clip = (id, assetId, from, to, start, more) => ({ id, assetId, in: from, out: to, volume: 1, muted: false, ...(start !== undefined && { start }), ...more });
const title = (id, start, length, more) => ({ id, start, in: 0, out: length, text: id, preset: 'hook', ...more });
const row = (id, kind, clips) => ({ id, kind, name: id, clips, locked: false, hidden: false, muted: false });
const make = (main, ...rows) => ({ name: 'P', canvas: { mode: 'source' }, items: [v, w, m], captions: [], transitions: [], tracks: [...rows, row('main', 'video', main)] });
const all = (project) => project.tracks.flatMap(trackEntries);
const get = (project, id) => all(project).find((entry) => entry.clip.id === id);
const places = (project) => Object.fromEntries(all(project).map(({ clip: { id }, start, end }) => [id, [start, end].map((time) => Math.round(time * 1000) / 1000)]));
const source = (project, id) => { const { clip: { in: from, out } } = get(project, id); return [from, out].map((time) => Math.round(time * 1000) / 1000); };
const stepped = (project, a, b) => { const [one, two] = [get(project, a), get(project, b)]; assert.ok(inStep(one, two), `${a} and ${b}`); assert.ok(Math.abs(one.start - two.start) < 1 / 60 && Math.abs(one.end - two.end) < 1 / 60); };
const linked = () => make([clip('c1', v, 2, 6, undefined, { group: 'a1', muted: true }), clip('c2', w, 5, 8, undefined, { group: 'a2', muted: true }), clip('c3', v, 10, 14, undefined, { group: 'a3', muted: true })],
  row('s', 'audio', [clip('s1', v, 2, 6, 0, { group: 'a1' }), clip('s2', w, 5, 8, 4, { group: 'a2' }), clip('s3', v, 10, 14, 7, { group: 'a3' })]));

test('slide moves a clip between its neighbours and the whole stays as long as it is', () => {
  const next = slideClip(linked(), assets, 'c2', 1);
  assert.deepEqual(places(next), { c1: [0, 5], c2: [5, 8], c3: [8, 11], s1: [0, 5], s2: [5, 8], s3: [8, 11] });
  assert.deepEqual([source(next, 'c1'), source(next, 'c2'), source(next, 'c3')], [[2, 7], [5, 8], [11, 14]]);
  for (const n of [1, 2, 3]) stepped(next, `c${n}`, `s${n}`);
  // It stops where a neighbour would vanish.
  const far = slideClip(linked(), assets, 'c2', -50);
  assert.ok(places(far).c1[1] < 0.02 && places(far).c3[1] === 11);
  assert.equal(slideClip(linked(), assets, 'c1', 1), null);
  const upper = make([clip('m1', v, 0, 12)], row('o', 'video', [clip('o1', v, 0, 2, 1), clip('o2', w, 0, 2, 3), clip('o3', v, 0, 2, 7)]));
  assert.deepEqual(places(slideClip(upper, assets, 'o2', 5)), { m1: [0, 12], o1: [1, 5], o2: [5, 7], o3: [7, 9] });
});

test('ripple trim moves everything after it on its own row only', () => {
  const upper = () => make([clip('m1', v, 0, 14)], row('o', 'video', [clip('o1', v, 4, 7, 1, { group: 'b1', muted: true }), clip('o2', w, 0, 2, 4, { group: 'b2', muted: true }), clip('o3', v, 0, 2, 8)]),
    row('s', 'audio', [clip('s1', v, 4, 7, 1, { group: 'b1' }), clip('s2', w, 0, 2, 4, { group: 'b2' }), clip('song', m, 0, 14, 20)]));
  for (const [edge, value, by] of [['out', 9, 2], ['out', 5, -2], ['in', 5, -1], ['in', 3, 1]]) {
    const next = rippleTrim(upper(), assets, 'o1', edge, value);
    assert.deepEqual(places(next), { m1: [0, 14], o1: [1, 4 + by], o2: [4 + by, 6 + by], o3: [8 + by, 10 + by], s1: [1, 4 + by], s2: [4 + by, 6 + by], song: [20, 34] });
    stepped(next, 'o1', 's1'); stepped(next, 'o2', 's2');
  }
  const words = make([clip('m1', v, 0, 14)], row('t', 'title', [title('one', 1, 2), title('two', 3, 2)]));
  assert.deepEqual(places(rippleTrim(words, assets, 'one', 'in', -1)), { m1: [0, 14], one: [1, 4], two: [4, 6] });
});

test('stretch keeps the content and changes its speed, also with a curve, keyframes and linked sound', () => {
  const fast = keepTogether(linked(), stretchClip(linked(), assets, 'c2', 'out', 5.5, 60));
  assert.deepEqual(places(fast), { c1: [0, 4], c2: [4, 5.5], c3: [5.5, 9.5], s1: [0, 4], s2: [4, 5.5], s3: [5.5, 9.5] });
  assert.deepEqual([get(fast, 'c2').clip.speed, get(fast, 's2').clip.speed, source(fast, 'c2')], [2, 2, [5, 8]]);
  const keys = { scale: [{ time: 5, value: 1 }, { time: 7, value: 2 }] };
  const curve = [{ time: 5, speed: 1 }, { time: 7, speed: 3 }];
  const project = make([clip('m1', v, 0, 14)], row('o', 'video', [clip('o1', w, 5, 8, 2, { curve, keys })]));
  const before = get(project, 'o1');
  for (const [edge, time] of [['out', 5], ['in', 1], ['out', 3]]) {
    const { clip: made, start, end } = get(stretchClip(project, assets, 'o1', edge, time, 60), 'o1');
    assert.ok(Math.abs((edge === 'in' ? start : end) - time) < 0.0001, `${edge} ${end}`);
    assert.ok(Math.abs((edge === 'in' ? end : start) - (edge === 'in' ? before.end : before.start)) < 0.0001);
    assert.ok(Math.abs(made.out - 8) < 0.01);
    assert.deepEqual(made.keys, keys);
    // The same content at the same part of the clip.
    assert.ok(Math.abs(sourceAt({ clip: made, start }, (start + end) / 2) - sourceAt(before, (before.start + before.end) / 2)) < 0.01);
  }
  // Not beyond the limits of the speed, and still on a whole picture.
  const { end } = get(stretchClip(make([clip('c1', v, 0, 10)]), assets, 'c1', 'out', 0.2, 60), 'c1');
  assert.ok(end >= 1 && end < 1.02 && Math.abs(end * 60 - Math.round(end * 60)) < 0.001);
  const words = make([clip('m1', v, 0, 14)], row('t', 'title', [title('one', 1, 2, { keys: { x: [{ time: 0, value: 1 }, { time: 2, value: 5 }] } })]));
  assert.deepEqual(get(stretchClip(words, assets, 'one', 'out', 5, 60), 'one').clip.keys.x.map(({ time }) => time), [0, 4]);
});

test('splitting and joining again gives the same project', () => {
  const look = { fadeIn: 0.5, fadeOut: 0.4, speed: 1.5, motionIn: { kind: 'fade', duration: 0.4 }, motionOut: { kind: 'zoom', duration: 0.3 }, keys: { scale: [{ time: 3, value: 1 }, { time: 7, value: 2 }] } };
  const project = validatedProject(make([clip('c1', v, 2, 9, undefined, { group: 'a1', ...look }), clip('c2', w, 0, 4)], row('b2', 'title', [title('c4', 1, 5)]), row('d1', 'audio', [clip('e1', v, 2, 9, 0, { group: 'a1', speed: 1.5 })])), assets);
  project.transitions = [{ from: 'c1', to: 'c2', kind: 'dissolve', duration: 0.5 }];
  const original = JSON.stringify(validatedProject(project, assets));
  let cut = project;
  for (const time of [2, 3.5]) { const entry = trackEntries(cut.tracks.find(({ id }) => id === 'main')).find(({ start, end }) => time > start && time < end); cut = splitTogether(cut, assets, entry, time, 60).next; }
  assert.equal(all(cut).length, all(project).length + 4);
  const { next, count, lost } = joinClips(cut, 'main');
  assert.deepEqual([count, lost], [2, []]);
  assert.equal(JSON.stringify(validatedProject(next, assets)), original);
  const text = splitTogether(project, assets, get(project, 'c4'), 3, 60).next;
  assert.equal(JSON.stringify(validatedProject(joinClips(text, 'b2').next, assets)), original);
});

test('join leaves real cuts alone and says what it gives up', () => {
  const project = make([clip('a1', v, 0, 3), clip('a2', v, 3, 5, undefined, { color: { brightness: 1.2 } }), clip('a3', v, 6, 8), clip('a4', v, 8, 9), clip('a5', v, 9, 10)]);
  const one = joinClips(project, 'main', new Set(['a1']));
  assert.deepEqual([places(one.next), one.count, one.lost], [{ a1: [0, 5], a3: [5, 7], a4: [7, 8], a5: [8, 9] }, 1, ['look']]);
  assert.deepEqual(places(joinClips(project, 'main').next), { a1: [0, 5], a3: [5, 9] });
  assert.deepEqual(places(joinClips(project, 'main', new Set(['a3', 'a4'])).next), { a1: [0, 3], a2: [3, 5], a3: [5, 8], a5: [8, 9] });
  assert.deepEqual(places(joinClips(project, 'main', new Set(['a3', 'a4', 'a5'])).next), { a1: [0, 3], a2: [3, 5], a3: [5, 9] });
});

test('the nearest cut or free edge goes to the playhead', () => {
  const project = linked();
  const found = nearestEdge(project, 'main', 4.75);
  assert.equal(found.at, 4);
  const { next, reached } = edgeTo(project, assets, found, 4.75, 60);
  assert.ok(reached);
  assert.deepEqual([places(next).c1, places(next).s1, places(next).c2, places(next).c3], [[0, 4.75], [0, 4.75], [4.75, 7], [7, 11]]);
  const upper = make([clip('m1', v, 0, 14)], row('o', 'video', [clip('o1', v, 1, 3, 4)]));
  assert.deepEqual(places(edgeTo(upper, assets, nearestEdge(upper, 'o', 5.5), 5.5, 60).next).o1, [4, 5.5]);
  const early = edgeTo(upper, assets, nearestEdge(upper, 'o', 2), 2, 60);
  assert.deepEqual([places(early.next).o1, early.reached], [[3, 6], false]);
  const { left, right } = footageAround(assets, get(project, 'c1'), get(project, 'c2'));
  assert.deepEqual([left, right].map((value) => Math.round(value * 1000) / 1000), [14, 5]);
  assert.equal(clipLength(get(project, 'c1').clip), 4);
});
