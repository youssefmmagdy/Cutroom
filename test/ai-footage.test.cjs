const assert = require('node:assert/strict');
const { test } = require('node:test');
const { applyEdits } = require('../src/renderer/claude-edits.js');
const { trackEntries, transitionWindows } = require('../src/renderer/project-model.js');

const assets = new Map([['film', { id: 'film', name: 'film.mp4', kind: 'video', width: 1080, height: 1920, fps: 30, duration: 20, hasAudio: true }],
  ['other', { id: 'other', name: 'other.mp4', kind: 'video', width: 1080, height: 1920, fps: 30, duration: 20, hasAudio: true }]]);
const clip = (id, from, to, start) => ({ id, assetId: 'film', in: from, out: to, volume: 1, muted: false, ...(start !== undefined && { start }) });
const project = () => ({ name: 'Test', items: ['film'], captions: [], transitions: [], itemInfo: { other: { in: 1, out: 2 } }, tracks: [
  { id: 'up', kind: 'video', name: 'Top', clips: [clip('t1', 0, 2, 1), clip('t2', 8, 10, 3)] },
  { id: 'main', kind: 'video', name: 'Main video', clips: [clip('a', 2, 6), clip('b', 8, 12), clip('c', 14, 18)] }] });
const row = (made, id) => trackEntries(made.project.tracks.find((track) => track.id === id)).sort((a, b) => a.start - b.start).map(({ clip: { id, in: from, out }, start, end }) => [id, from, out, start, end].map((value) => typeof value === 'number' ? Math.round(value * 1000) / 1000 : value));
const edit = (...edits) => applyEdits(project(), assets, edits);

test('the AI puts exactly a part of a file on the timeline, whatever the user marked', () => {
  const part = { do: 'insert_part', asset: 'other', source_in: 5, source_out: 7.5 };
  const inserted = edit({ ...part, at: 4 });
  const [[id]] = inserted.created;
  assert.deepEqual(row(inserted, 'main'), [['a', 2, 6, 0, 4], [id, 5, 7.5, 4, 6.5], ['b', 8, 12, 6.5, 10.5], ['c', 14, 18, 10.5, 14.5]]);
  assert.deepEqual(row(inserted, 'up'), [['t1', 0, 2, 1, 3], ['t2', 8, 10, 3, 5]], 'an item that runs over the place stays whole');
  assert.ok(inserted.project.items.includes('other'));
  const last = edit({ ...part, at: 13 }, { do: 'insert_part', asset: 'other', source_in: 0, source_out: 1, at: 1, way: 'top' });
  assert.deepEqual(row(last, 'main').at(-1).slice(1), [5, 7.5, 12, 14.5]);
  const late = project(); late.tracks[0].clips[1].start = 12.5;
  assert.deepEqual(row(applyEdits(late, assets, [{ ...part, at: 13 }]), 'up').at(-1), ['t2', 8, 10, 12.5, 14.5], 'behind the last main clip nothing else moves');
  const over = edit({ ...part, at: 5, way: 'overwrite' });
  assert.deepEqual(row(over, 'main').map((item) => item.slice(1)), [[2, 6, 0, 4], [8, 9, 4, 5], [5, 7.5, 5, 7.5], [11.5, 12, 7.5, 8], [14, 18, 8, 12]]);
  const top = edit({ ...part, at: 2, way: 'top', only: 'picture' });
  assert.deepEqual(row(top, 'main'), row({ project: project() }, 'main'));
  const made = top.project.tracks.flatMap(trackEntries).find(({ clip }) => clip.id === top.created[0][0]);
  assert.deepEqual([made.start, made.end, made.clip.muted, made.track.id === 'up'], [2, 4.5, true, false]);
  const sound = edit({ ...part, at: 2, only: 'sound' });
  assert.equal(sound.project.tracks.flatMap(trackEntries).find(({ clip }) => clip.id === sound.created[0][0]).track.kind, 'audio');
  assert.throws(() => edit({ ...part, at: 1, source_out: 40 }), /source_out/);
  assert.throws(() => edit({ ...part, at: 1, way: 'over' }), /way must be/);
  const locked = project(); locked.tracks[1].locked = true;
  assert.throws(() => applyEdits(locked, assets, [{ ...part, at: 1 }]), /locked by the user/);
});

test('the AI slides, stretches and joins', () => {
  assert.deepEqual(row(edit({ do: 'slide', id: 'b', by: 1 }), 'main'), [['a', 2, 7, 0, 5], ['b', 8, 12, 5, 9], ['c', 15, 18, 9, 12]]);
  const slow = edit({ do: 'stretch', id: 'b', end: 12 });
  assert.deepEqual(row(slow, 'main'), [['a', 2, 6, 0, 4], ['b', 8, 12, 4, 12], ['c', 14, 18, 12, 16]]);
  assert.equal(slow.project.tracks[1].clips[1].speed, 0.5);
  const cut = edit({ do: 'split', id: 'b', at: 6 });
  const joined = applyEdits(cut.project, assets, [{ do: 'join', ids: ['b', cut.created[0][0]] }]);
  assert.deepEqual(row(joined, 'main'), row({ project: project() }, 'main'));
  assert.throws(() => edit({ do: 'join', ids: ['a', 'b'] }), /can be joined/);
  assert.throws(() => edit({ do: 'stretch', id: 'b' }), /start or end/);
});

test('the AI sets, changes and removes a transition on an upper row', () => {
  const made = edit({ do: 'set_transition', after: 't1', kind: 'dissolve', duration: 1 });
  assert.deepEqual(transitionWindows(made.project, assets).map(({ start, end, right }) => [start, end, right.clip.id]), [[2.5, 3.5, 't2']]);
  assert.equal(applyEdits(made.project, assets, [{ do: 'set_transition', after: 't1', kind: 'slide' }]).project.transitions[0].kind, 'slide');
  assert.deepEqual(applyEdits(made.project, assets, [{ do: 'set_transition', after: 't1', kind: null }]).project.transitions, []);
  assert.throws(() => edit({ do: 'set_transition', after: 't2', kind: 'dissolve' }), /touches the next clip/);
});
