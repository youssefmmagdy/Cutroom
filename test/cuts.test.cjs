const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { keepTogether } = require('../src/renderer/arrange.js');
const { cleanTimes, cutTimes, pausesIn, rest, timeAfter } = require('../src/renderer/cuts.js');
const { evaluate, trackEntries, transitionWindows } = require('../src/renderer/project-model.js');

const [v, w, m, p] = ['a', 'b', 'c', 'd'].map((letter) => letter.repeat(32));
const assets = new Map([[v, { id: v, kind: 'video', duration: 60, fps: 30, width: 1080, height: 1920, hasAudio: true }], [w, { id: w, kind: 'video', duration: 60, fps: 30, width: 1080, height: 1920, hasAudio: true }],
  [m, { id: m, kind: 'audio', duration: 90, hasAudio: true }], [p, { id: p, kind: 'image', width: 1080, height: 1920 }]]);
const clip = (id, assetId, from, to, start, more) => ({ id, assetId, in: from, out: to, volume: 1, muted: false, ...(start !== undefined && { start }), ...more });
const title = (id, start, length, more) => ({ id, start, in: 0, out: length, text: id, preset: 'hook', ...more });
const row = (id, kind, clips, more) => ({ id, kind, name: id, clips, locked: false, hidden: false, muted: false, ...more });
const make = (main, ...rows) => ({ name: 'P', canvas: { mode: 'source' }, items: [v, w, m, p], captions: [], transitions: [], tracks: [...rows, row('main', 'video', main)] });
const list = (project, id) => trackEntries(project.tracks.find((track) => track.id === id)).map(({ clip: item, start, end }) => [item.in, item.out, start, end].map((time) => Math.round(time * 1000) / 1000));
const get = (project, id) => project.tracks.flatMap(trackEntries).find((entry) => entry.clip.id === id);
const hex = (text) => /^[a-f0-9-]+$/.test(text) ? text : Buffer.from(text).toString('hex').slice(0, 40);
// The finished project opens again, and nothing in it runs over something else.
const ok = (project) => { validatedProject({ ...project, transitions: project.transitions.map((edit) => ({ ...edit, from: hex(edit.from), to: hex(edit.to) })), captions: project.captions.map((cue) => ({ ...cue, id: hex(cue.id) })), tracks: project.tracks.map((track) => ({ ...track, id: track.id === 'main' ? 'main' : hex(track.id),
  clips: track.clips.map((item) => ({ ...item, id: hex(item.id), ...(item.group && { group: hex(item.group) }) })) })) }, assets); return project; };
const cut = (project, times, more) => { const result = cutTimes(project, assets, times.map(([start, end]) => ({ start, end })), { rate: 30, ...more }); ok(result.next); return result; };

test('pieces are put in order, on whole frames, and what is left between them is long enough to see', () => {
  assert.deepEqual(cleanTimes([{ start: 5, end: 6 }, { start: 1.004, end: 2 }, { start: 5.5, end: 7 }, { start: 3, end: 3 }, { start: NaN, end: 4 }], 10, 30), [{ start: 1, end: 2 }, { start: 5, end: 7 }]);
  assert.deepEqual(cleanTimes([{ start: 1, end: 2 }, { start: 2.05, end: 3 }], 10, 30), [{ start: 1, end: 3 }]);
  assert.deepEqual(cleanTimes([{ start: -4, end: 0.5 }, { start: 9, end: 99 }], 10.013, 30), [{ start: 0, end: 0.5 }, { start: 9, end: 10.013 }]);
  const after = timeAfter([{ start: 1, end: 2 }, { start: 5, end: 7 }]);
  assert.deepEqual([0, 1, 1.5, 2, 4, 5, 6, 7, 10].map(after), [0, 1, 1, 1, 3, 4, 4, 4, 7]);
  assert.deepEqual(rest([{ start: 5, end: 7 }, { start: 0, end: 1 }], 9), [{ start: 1, end: 5 }, { start: 7, end: 9 }]);
});

test('talking is cut through and everything else keeps its moment', () => {
  const project = make([clip('one', v, 2, 12, undefined, { fadeIn: 0.5, fadeOut: 0.5, motionIn: { kind: 'fade', duration: 0.3 } }), clip('two', w, 0, 10)],
    row('t', 'title', [title('early', 1, 2), title('across', 4, 4), title('gone', 5.2, 0.5), title('late', 12, 2)].filter(({ id }) => id !== 'gone')), row('x', 'title', [title('gone', 5.2, 0.5)]),
    row('n', 'audio', [clip('song', m, 10, 30, 0)]), row('s', 'audio', [clip('whoosh', m, 0, 0.6, 4.8), clip('hit', m, 5, 5.5, 15)]));
  const { next, removed, after } = cut(project, [[5, 6.5], [14, 15]]);
  assert.equal(removed, 2.5);
  assert.deepEqual(list(next, 'main'), [[2, 7, 0, 5], [8.5, 12, 5, 8.5], [0, 4, 8.5, 12.5], [5, 10, 12.5, 17.5]]);
  const [first, second, third] = next.tracks.find(({ id }) => id === 'main').clips;
  assert.deepEqual([first.id, first.fadeIn, first.fadeOut, Boolean(first.motionIn)], ['one', 0.5, 0, true]);
  assert.deepEqual([second.fadeIn, second.fadeOut, Boolean(second.motionIn), third.id], [0, 0.5, false, 'two']);
  assert.notEqual(second.id, 'one');
  // The title that was over the piece is shorter, the one inside it is gone with its row, and later ones moved up.
  assert.deepEqual(list(next, 't'), [[0, 2, 1, 3], [0, 2.5, 4, 6.5], [0, 2, 10.5, 12.5]]);
  assert.ok(!next.tracks.some(({ id }) => id === 'x'));
  // Music plays on without a jump and ends with the picture. A short sound stays whole.
  assert.deepEqual(list(next, 'n'), [[10, 27.5, 0, 17.5]]);
  assert.deepEqual(list(next, 's'), [[0, 0.6, 4.8, 5.4], [5, 5.5, 12.5, 13]]);
  assert.equal(after(20), 17.5);
  assert.equal(evaluate(next).duration, 17.5);
});

test('linked sound is cut with its picture, and every piece is a pair of its own', () => {
  const project = make([clip('c1', v, 0, 4), clip('c2', w, 2, 12, undefined, { muted: true, group: 'aa' }), clip('c3', v, 6, 9)],
    row('s', 'audio', [clip('s2', w, 1.5, 12, 3.5, { group: 'aa' })]), row('n', 'audio', [clip('voice', m, 0, 17, 0)]));
  const { next } = cut(project, [[6, 7], [9, 9.5]]);
  assert.deepEqual(list(next, 'main'), [[0, 4, 0, 4], [2, 4, 4, 6], [5, 7, 6, 8], [7.5, 12, 8, 12.5], [6, 9, 12.5, 15.5]]);
  assert.deepEqual(list(next, 's'), [[1.5, 4, 3.5, 6], [5, 7, 6, 8], [7.5, 12, 8, 12.5]]);
  const groups = (id) => next.tracks.find((track) => track.id === id).clips.map(({ group }) => group).filter(Boolean);
  assert.deepEqual(groups('main'), groups('s'));
  assert.equal(new Set(groups('s')).size, 3);
  // Nothing moves again when the edit is put on the timeline.
  assert.deepEqual(list(keepTogether(project, next), 's'), list(next, 's'));
  // A voice on its own row is only cut through when it is known to talk.
  assert.deepEqual(list(next, 'n'), [[0, 15.5, 0, 15.5]]);
  const told = cut(project, [[6, 7]], { through: new Set(['voice']) }).next;
  assert.deepEqual(list(told, 'n'), [[0, 6, 0, 6], [7, 17, 6, 16]]);
});

test('a cut inside the start of a pair leaves both parts in step', () => {
  const project = make([clip('c1', v, 0, 4), clip('c2', w, 2, 12, undefined, { muted: true, group: 'aa' })],
    row('s', 'audio', [clip('s2', w, 1, 12, 3, { group: 'aa' })]), row('t', 'title', [title('name', 3.2, 4, { group: 'bb' }), title('other', 9, 1, { group: 'bb' })]));
  const { next } = cut(project, [[3.5, 5]]);
  const done = keepTogether(project, next);
  assert.deepEqual(list(done, 'main'), [[0, 3.5, 0, 3.5], [3, 12, 3.5, 12.5]]);
  assert.deepEqual(list(done, 's'), [[1, 1.5, 3, 3.5], [3, 12, 3.5, 12.5]]);
  assert.deepEqual(list(done, 't'), [[0, 2.5, 3.2, 5.7], [0, 1, 7.5, 8.5]]);
  // An item grouped by hand with the clip whose start goes stays where it is too.
  const byHand = make([clip('c1', v, 0, 4), clip('c2', w, 2, 12, undefined, { group: 'cc' })], row('t', 'title', [title('name', 3, 4, { group: 'cc' })]));
  assert.deepEqual(list(keepTogether(byHand, cut(byHand, [[3.5, 5]]).next), 't'), [[0, 2.5, 3, 5.5]]);
});

test('photos, held frames and speed are respected', () => {
  const project = make([clip('fast', v, 0, 20, undefined, { speed: 2 }), clip('photo', p, 0, 4, undefined, { keys: { scale: [{ time: 0, value: 1 }, { time: 4, value: 1.4 }] } }),
    clip('held', w, 0, 3, undefined, { freeze: 5, muted: true })]);
  const { next } = cut(project, [[2, 3], [11, 12], [15, 16]]);
  assert.deepEqual(list(next, 'main'), [[0, 4, 0, 2], [6, 20, 2, 9], [0, 3, 9, 12], [0, 2, 12, 14]]);
  // The slow zoom over the photo still ends with the photo.
  assert.deepEqual(next.tracks.at(-1).clips[2].keys.scale, [{ time: 0, value: 1 }, { time: 3, value: 1.4 }]);
});

test('music that steps back for speech still does so at the right words', () => {
  const volume = [[0, 1], [4, 1], [4.3, 0.2], [8, 0.2], [8.3, 1]].map(([time, value]) => ({ time, value }));
  const project = make([clip('one', v, 0, 20)], row('n', 'audio', [clip('song', m, 0, 20, 0, { keys: { volume } })]));
  const { next } = cut(project, [[1, 3], [5, 6]]);
  assert.deepEqual(next.tracks[0].clips[0].keys.volume.map(({ time }) => time), [0, 2, 2.3, 5, 5.3]);
  assert.deepEqual(list(next, 'n'), [[0, 17, 0, 17]]);
});

test('a long second camera is cut like the first one, a short picture over it is not', () => {
  const project = make([clip('one', v, 0, 40)], row('b', 'video', [clip('broll', w, 0, 6, 8)]), row('c', 'video', [clip('screen', w, 0, 40, 0, { muted: true })]));
  const { next } = cut(project, [[10, 12]]);
  assert.deepEqual(list(next, 'b'), [[0, 4, 8, 12]]);
  assert.deepEqual(list(next, 'c'), [[0, 10, 0, 10], [12, 40, 10, 38]]);
});

test('captions lose the words that are gone', () => {
  const words = (text, times) => { let at = 0; return text.split(' ').map((word, index) => { const from = text.indexOf(word, at); at = from + word.length; return { from, to: at, start: times[index][0], end: times[index][1] }; }); };
  const text = 'so um the first trick';
  const project = make([clip('one', v, 0, 20)]);
  project.captions = [{ id: 'a', start: 1, end: 4, text, words: words(text, [[0, 0.4], [0.5, 1], [1.4, 1.6], [1.7, 2.2], [2.3, 2.9]]) }, { id: 'b', start: 5, end: 6, text: 'all of it' }, { id: 'c', start: 8, end: 10, text: 'one\ntwo', reveal: 1.5 }, { id: 'd', start: 12, end: 13, text: 'later' }];
  const { next } = cut(project, [[1.5, 2.3], [4.9, 6.1], [8, 9]]);
  assert.deepEqual(next.captions.map(({ start, end, text: said }) => [start, end, said]), [[1, 3.2, 'so the first trick'], [6, 7, 'one\ntwo'], [9, 10, 'later']]);
  const [first, second] = next.captions;
  assert.deepEqual(first.words.map(({ from, to, start }) => [first.text.slice(from, to), start]), [['so', 0], ['the', 0.6], ['first', 0.9], ['trick', 1.5]]);
  assert.equal(second.reveal, 0.5);
  // A word without a time of its own goes with its neighbours.
  const loose = { ...project, captions: [{ ...project.captions[0], words: project.captions[0].words.filter((_, index) => index !== 1) }] };
  assert.equal(cut(loose, [[1.5, 2.3]]).next.captions[0].text, 'so the first trick');
});

test('transitions stay on the cuts that are left, and marks move with their moment', () => {
  const project = make([clip('one', v, 0, 6), clip('two', w, 0, 6), clip('three', v, 10, 14)], row('n', 'audio', [clip('song', m, 0, 8, 8)]));
  project.transitions = [{ from: 'one', to: 'two', kind: 'dissolve', duration: 0.5 }, { from: 'two', to: 'three', kind: 'whip', duration: 0.4 }];
  project.markers = [{ time: 1 }, { time: 5.5 }, { time: 9, beat: true }, { time: 10, beat: true }, { time: 13 }];
  const { next } = cut(project, [[5, 7], [9, 10]]);
  assert.deepEqual(transitionWindows(next, assets).map(({ kind, cut: at }) => [kind, at]), [['dissolve', 5], ['whip', 9]]);
  assert.deepEqual(next.markers, [{ time: 1 }, { time: 5 }, { time: 7, beat: true }, { time: 8, beat: true }, { time: 10 }]);
});

test('locked rows stay, and a locked main row stops the edit', () => {
  const project = make([clip('one', v, 0, 10)], row('t', 'title', [title('fixed', 6, 1)], { locked: true }));
  const { next, locked } = cut(project, [[1, 3]]);
  assert.deepEqual(list(next, 't'), [[0, 1, 6, 7]]);
  assert.deepEqual(locked, ['t']);
  project.tracks.at(-1).locked = true;
  assert.equal(cutTimes(project, assets, [{ start: 1, end: 3 }]), null);
  assert.equal(cutTimes(project, assets, []).next, project);
});

test('pauses are found only where somebody talks', () => {
  const speech = [{ start: 1, end: 2 }, { start: 2.4, end: 4 }, { start: 6, end: 8 }, { start: 20, end: 21 }];
  const pauses = pausesIn(speech, [{ start: 0, end: 10 }, { start: 19.8, end: 21.2 }], { least: 0.7, keep: 0.4 });
  assert.deepEqual(pauses.map(({ start, end, quiet }) => [start, end, quiet]), [[0, 0.82, 1], [4.22, 5.82, 2], [8.22, 10, 2]]);
  assert.deepEqual(pausesIn(speech, [{ start: 0, end: 10 }], { least: 2.5 }), []);
  // The clips meet exactly at the cut, so many cuts add up to nothing lost.
  const project = make([clip('one', v, 0, 60)]);
  const many = Array.from({ length: 200 }, (_, index) => [index * 0.29 + 0.1, index * 0.29 + 0.2]);
  const { next, removed } = cut(project, many);
  assert.ok(Math.abs(evaluate(next).duration + removed - 60) < 0.001);
  assert.equal(new Set(next.tracks[0].clips.map(({ id }) => id)).size, next.tracks[0].clips.length);
  assert.ok(get(next, 'one'));
});

test('sound that is linked to a steadied picture is cut with it', () => {
  const copy = 'f'.repeat(32);
  const files = new Map([...assets, [copy, { ...assets.get(v), id: copy, duration: 12 }]]);
  // The copy starts 5 s into the file, and the sound still comes from the file itself.
  const project = { ...make([clip('c1', copy, 0, 12, undefined, { muted: true, group: 'aa', source: { assetId: v, in: 5, out: 17 }, work: { steady: 50 } })], row('s', 'audio', [clip('s1', v, 5, 17, 0, { group: 'aa' })])), items: [v, copy] };
  const { next } = cutTimes(project, files, [{ start: 4, end: 6 }], { rate: 30 });
  assert.deepEqual(list(next, 'main'), [[0, 4, 0, 4], [6, 12, 4, 10]]);
  assert.deepEqual(list(next, 's'), [[5, 9, 0, 4], [11, 17, 4, 10]]);
});
