const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { changeTogether, closeAllGaps, closeGap, freezeTogether, groupItems, inStep, keepTogether, moveTogether, rollCut, slipClip, splitTogether, tidyRows, ungroupItems, withGroups } = require('../src/renderer/arrange.js');
const { evaluate, frameEdge, onFrame, projectRate, sourceAt, trackEntries } = require('../src/renderer/project-model.js');

const [v, w, m] = ['a', 'b', 'c'].map((letter) => letter.repeat(32));
const assets = new Map([[v, { id: v, kind: 'video', duration: 20, fps: 60, width: 1080, height: 1920, hasAudio: true }], [w, { id: w, kind: 'video', duration: 20, fps: 30, width: 1080, height: 1920, hasAudio: true }],
  [m, { id: m, kind: 'audio', duration: 60, hasAudio: true }]]);
const clip = (id, assetId, from, to, start, more) => ({ id, assetId, in: from, out: to, volume: 1, muted: false, ...(start !== undefined && { start }), ...more });
const title = (id, start, length, more) => ({ id, start, in: 0, out: length, text: id, preset: 'hook', ...more });
const row = (id, kind, clips) => ({ id, kind, name: id, clips, locked: false, hidden: false, muted: false });
const make = (main, ...rows) => ({ name: 'P', canvas: { mode: 'source' }, items: [v, w, m], captions: [], transitions: [], tracks: [...rows, row('main', 'video', main)] });
// A new line of rows with fewer clips on them.
const lose = (project, ...ids) => ({ ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.filter(({ id }) => !ids.includes(id)) })) });
const rowsOf = ({ tracks }) => tracks.map(({ id }) => id).join(' ');
// Where everything is: id → [start, end], and the source part it shows.
const places = (project) => Object.fromEntries(project.tracks.flatMap(trackEntries).map(({ clip: { id }, start, end }) => [id, [start, end].map((time) => Math.round(time * 1000) / 1000)]));
const get = (project, id) => project.tracks.flatMap(trackEntries).find((entry) => entry.clip.id === id);
const hex = (text) => /^[a-f0-9-]+$/.test(text) ? text : Buffer.from(text).toString('hex').slice(0, 40);
const ok = (project) => { validatedProject({ ...project, captions: project.captions.map((cue) => ({ ...cue, id: hex(cue.id) })), tracks: project.tracks.map((track) => ({ ...track, id: track.id === 'main' ? 'main' : hex(track.id),
  clips: track.clips.map((item) => ({ ...item, id: hex(item.id), ...(item.group && { group: hex(item.group) }) })) })) }, assets); return project; };

// A main video with the sound of its second clip on a row of its own, a title over it, and music.
const linked = () => make([clip('c1', v, 0, 4), clip('c2', w, 2, 8, undefined, { muted: true, group: 'g' }), clip('c3', v, 6, 9)],
  row('t', 'title', [title('hello', 4, 2), title('later', 11, 1)]), row('s', 'audio', [clip('s2', w, 2, 8, 4, { group: 'g' })]), row('n', 'audio', [clip('song', m, 0, 13, 0)]));

test('several items move together and keep their spacing', () => {
  const project = make([clip('c1', v, 0, 10)], row('t', 'title', [title('one', 1, 1), title('two', 3, 1), title('three', 6, 1)]), row('a', 'audio', [clip('x', m, 0, 2, 3)]));
  project.captions = [{ id: 'q', start: 2, end: 3, text: 'cue' }, { id: 'r', start: 8, end: 9, text: 'cue' }];
  const chosen = new Set(['one', 'two', 'x']);
  const next = ok(moveTogether(project, chosen, new Set(['q']), 'two', { time: 3.5, track: 't' }));
  assert.deepEqual(places(next), { ...places(project), one: [1.5, 2.5], two: [3.5, 4.5], x: [3.5, 5.5] });
  assert.deepEqual(next.captions.map(({ id, start, end }) => [id, start, end]), [['q', 2.5, 3.5], ['r', 8, 9]]);
  // Not further left than the start, and with the same spaces.
  assert.deepEqual(places(moveTogether(project, chosen, new Set(), 'two', { time: 0, track: 't' })), { ...places(project), one: [0, 1], two: [2, 3], x: [2, 4] });
  // Something in the way: that item finds another row, at the right time.
  const crowded = moveTogether(project, new Set(['one', 'x']), new Set(), 'x', { time: 8, track: 'a' });
  assert.deepEqual([places(crowded).one, places(crowded).x, places(crowded).three], [[6, 7], [8, 10], [6, 7]]);
  assert.notEqual(get(crowded, 'one').track.id, 't');
  const locked = { ...project, tracks: project.tracks.map((track) => track.id === 'a' ? { ...track, locked: true } : track) };
  assert.equal(moveTogether(locked, chosen, new Set(), 'two', { time: 5 }), null);
});

test('clips of the main video move as one block, and what belongs to them goes along', () => {
  const project = linked();
  // The second clip goes to the front with its sound.
  const front = ok(keepTogether(project, moveTogether(project, withGroups(project, new Set(['c2'])), new Set(), 'c2', { time: 0, index: 0, track: 'main' })));
  assert.deepEqual([places(front).c2, places(front).s2, places(front).c1, places(front).song], [[0, 6], [0, 6], [6, 10], [0, 13]]);
  // Dragging the sound does the same, because the main video has no gaps.
  const bySound = moveTogether(project, new Set(['c2', 's2']), new Set(), 's2', { time: 0.4, track: 's' });
  assert.deepEqual([places(bySound).c2, places(bySound).s2], [[0, 6], [0, 6]]);
  const little = moveTogether(project, new Set(['c2', 's2']), new Set(), 's2', { time: 4.3, track: 's' });
  assert.deepEqual(places(little), places(project));
  // Clips that were apart come together, and each keeps its own sound.
  const apart = moveTogether(project, new Set(['c1', 'c3']), new Set(), 'c3', { time: 13, index: 3, track: 'main' });
  assert.deepEqual(places(apart).c2, [0, 6]);
  assert.deepEqual([places(apart).c1, places(apart).c3], [[6, 10], [10, 13]]);
  // Out of the main video, onto a new row on top.
  const up = ok(moveTogether(project, new Set(['c2', 's2']), new Set(), 'c2', { time: 5, row: 0 }));
  assert.deepEqual([places(up).c2, places(up).s2, places(up).c3], [[5, 11], [5, 11], [4, 7]]);
  assert.equal(up.tracks[0].clips[0].id, 'c2');
  const down = ok(moveTogether(up, new Set(['c2', 's2']), new Set(), 'c2', { time: 4, index: 1, track: 'main' }));
  assert.deepEqual([places(down).c2, places(down).s2, places(down).c3], [[4, 10], [4, 10], [10, 13]]);
});

test('linked sound follows when something before it changes', () => {
  const project = linked();
  const removed = { ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.filter(({ id }) => id !== 'c1') })) };
  const next = ok(keepTogether(project, removed));
  assert.deepEqual([places(next).c2, places(next).s2, places(next).song, places(next).hello], [[0, 6], [0, 6], [0, 13], [4, 6]]);
  // With its partner gone, the sound is an item of its own.
  const alone = keepTogether(project, { ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.filter(({ id }) => id !== 'c2') })) });
  assert.equal(get(alone, 's2').clip.group, undefined);
  const unlinked = ungroupItems(project, new Set(['s2']));
  assert.ok(!get(unlinked, 'c2').clip.group && !get(unlinked, 's2').clip.group);
  assert.deepEqual([...withGroups(groupItems(project, new Set(['hello', 'song']), 'h'), new Set(['song']))].sort(), ['hello', 'song']);
});

test('a trim takes the linked sound and items with the same edge along', () => {
  const project = linked();
  const all = new Set(['c2', 's2', 'hello']);
  const start = changeTogether(project, assets, 'c2', { ...get(project, 'c2').clip, in: 3 }, all);
  assert.deepEqual([places(start).c2, places(start).s2, places(start).hello, places(start).c3], [[4, 9], [4, 9], [4, 5], [9, 12]]);
  assert.equal(get(start, 's2').clip.in, 3);
  // From the side of the sound the result is the same.
  const sound = get(project, 's2').clip;
  assert.deepEqual(places(changeTogether(project, assets, 's2', { ...sound, in: 3, start: 5 }, new Set(['c2', 's2']))), { ...places(start), hello: [4, 6] });
  // Alone, only the sound gets shorter.
  const alone = changeTogether(project, assets, 's2', { ...sound, in: 3, start: 5 }, new Set(['s2']));
  assert.deepEqual([places(alone).c2, places(alone).s2], [[4, 10], [5, 10]]);
  assert.ok(inStep(get(alone, 'c2'), get(alone, 's2')));
  // Such a sound keeps its own start, and stays in step at another speed.
  const fast = ok(changeTogether(alone, assets, 'c2', { ...get(alone, 'c2').clip, speed: 2 }, new Set(['c2', 's2'])));
  assert.deepEqual([places(fast).c2, places(fast).s2], [[4, 7], [4.5, 7]]);
  assert.equal(sourceAt(get(fast, 'c2'), 5), sourceAt(get(fast, 's2'), 5));
  // Other changes touch nothing else.
  const louder = changeTogether(project, assets, 'c2', { ...get(project, 'c2').clip, volume: 0.5 }, all);
  assert.equal(get(louder, 's2').clip, sound);
});

test('splitting and freezing keep linked sound in step', () => {
  const project = linked();
  const { next, right } = splitTogether(project, assets, get(project, 'c2'), 6.01, 60);
  ok(next);
  assert.equal(next.tracks.find(({ id }) => id === 's').clips.length, 2);
  const [a, b] = [get(next, 'c2').clip.group, right.id].map((value, index) => index ? get(next, value).clip.group : value);
  assert.ok(a && b && a !== b);
  assert.equal(withGroups(next, new Set([right.id])).size, 2);
  const frozen = freezeTogether(project, assets, get(project, 'c2'), 6, 1.5, 60);
  ok(frozen.next);
  const sounds = frozen.next.tracks.find(({ id }) => id === 's').clips;
  assert.deepEqual(sounds.map(({ start, in: from, out }) => [start, from, out]), [[4, 2, 4], [7.5, 4, 8]]);
  assert.deepEqual(freezeTogether({ ...project, rippleOthers: true, tracks: project.tracks.filter(({ id }) => id !== 'n') }, assets, get(project, 'c2'), 6, 1.5, 60).next.tracks.find(({ id }) => id === 's').clips.map(({ start }) => start), [4, 7.5]);
});

test('slip, roll and closing a gap change only what they should', () => {
  const project = linked();
  project.tracks.at(-1).clips[1].keys = { x: [{ time: 3, value: 0 }, { time: 5, value: 1 }] };
  const slipped = ok(slipClip(project, assets, 'c2', 1.5));
  assert.deepEqual(places(slipped), places(project));
  assert.deepEqual([get(slipped, 'c2').clip.in, get(slipped, 's2').clip.in, get(slipped, 'c2').clip.keys.x[0].time], [3.5, 3.5, 4.5]);
  assert.equal(get(slipClip(project, assets, 'c2', -9), 'c2').clip.in, 0);
  assert.equal(get(slipClip(project, assets, 'c2', 99), 'c2').clip.out, 20);
  assert.equal(slipClip(project, assets, 'hello', 1), null);
  const rolled = ok(rollCut(project, assets, 'c2', 'in', 5));
  assert.deepEqual(places(rolled), { ...places(project), c1: [0, 5], c2: [5, 10], s2: [5, 10] });
  assert.deepEqual([get(rolled, 'c1').clip.out, get(rolled, 'c2').clip.in], [5, 3]);
  // The source of the second clip has only two seconds before its start.
  assert.deepEqual(places(rollCut(project, assets, 'c1', 'out', 0)).c2, [2, 10]);
  assert.equal(rollCut(project, assets, 'hello', 'in', 1), null);
  const gaps = make([clip('c1', v, 0, 10)], row('t', 'title', [title('one', 1, 1), title('two', 5, 1), title('three', 7, 1, { group: 'z' })]), row('a', 'audio', [clip('x', m, 0, 2, 7.5, { group: 'z' })]));
  assert.deepEqual(places(ok(closeGap(gaps, 't', 3))), { c1: [0, 10], one: [1, 2], two: [2, 3], three: [4, 5], x: [4.5, 6.5] });
  assert.equal(closeGap(gaps, 't', 1.5), null);
  assert.equal(closeGap(gaps, 't', 9), null);
});

test('all gaps close on editable rows', () => {
  const project = make([clip('c1', v, 0, 10)],
    row('a', 'audio', [clip('a1', m, 0, 2, 2), clip('a2', m, 5, 7, 7)]),
    { ...row('b', 'audio', [clip('b1', m, 0, 1, 3), clip('b2', m, 4, 6, 8)]), locked: true });
  const closed = closeAllGaps(project);
  assert.deepEqual(places(closed).a1, [2, 4]);
  assert.deepEqual(places(closed).a2, [4, 6]);
  assert.deepEqual(places(closed).b1, [3, 4]);
  assert.deepEqual(places(closed).b2, [8, 10]);
});

test('the project has one frame rate, and cuts land on whole frames', () => {
  const project = linked();
  assert.equal(projectRate(project, assets), 60);
  assert.equal(projectRate({ ...project, fps: 25 }, assets), 25);
  assert.equal(projectRate(make([]), assets), 30);
  assert.equal(projectRate(make([]), assets, { kind: 'video', fps: 29.97 }), 30);
  assert.equal(projectRate(make([]), assets, { kind: 'video', fps: 240 }), 60);
  const whole = (time, rate) => assert.ok(Math.abs(time * rate - Math.round(time * rate)) < 0.0005, `${time} at ${rate}`);
  for (const rate of [24, 25, 30, 50, 60]) {
    let next = make([clip('c1', v, 0.013, 12.019, undefined, { speed: 1.3 }), clip('c2', w, 1, 7)]);
    next.tracks[0].clips[0].out = 0.013 + onFrame(9, rate) * 1.3;
    for (const time of [0.7, 1.234, 2.999, 4.45678, 8.1, 10.77]) {
      const entry = evaluate(next).entries.find(({ start, end }) => time > start && time < end);
      const cut = splitTogether(next, assets, entry, time, rate);
      whole(cut.cutTime, rate);
      assert.ok(Math.abs(cut.cutTime - time) <= 0.5 / rate + 1e-6);
      next = cut.next;
    }
    for (const { start } of evaluate(next).entries) whole(start, rate);
    const entry = evaluate(next).entries[2];
    for (const edge of ['in', 'out']) {
      const trimmed = { ...entry.clip, [edge]: frameEdge(entry, edge, (entry.start + entry.end) / 2 + 0.0037, rate) };
      const after = changeTogether(next, assets, entry.clip.id, trimmed, new Set());
      for (const { start } of evaluate(after).entries) whole(start, rate);
    }
  }
  const saved = validatedProject({ ...make([]), fps: 50 }, assets);
  assert.equal(saved.fps, 50);
  assert.ok(!('fps' in validatedProject({ ...make([]), fps: 31 }, assets)));
});

test('a row goes away with its last clip, a new row waits for its first one', () => {
  const project = linked();
  const waiting = { ...project, tracks: [row('new', 'audio', []), ...project.tracks] };
  assert.equal(rowsOf(tidyRows(waiting, lose(waiting, 'hello'))), 'new t s n main', 'another title is still there');
  assert.equal(rowsOf(tidyRows(waiting, lose(waiting, 'hello', 'later'))), 'new s n main');
  assert.equal(rowsOf(tidyRows(waiting, lose(waiting, 's2', 'song'))), 'new t main');
  assert.equal(rowsOf(tidyRows(project, lose(project, 's2', 'song'))), 't main', 'the last row for sound goes too');
  assert.equal(rowsOf(tidyRows(project, lose(project, 'c1', 'c2', 'c3'))), 't s n main', 'the main row always stays');
  const same = { ...project, name: 'Other' };
  assert.equal(tidyRows(project, same), same);
  ok(tidyRows(project, lose(project, 'hello', 'later', 's2', 'song')));
});
