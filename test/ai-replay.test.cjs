const assert = require('node:assert/strict');
const { test } = require('node:test');
const { applyEdits } = require('../src/renderer/claude-edits.js');
const { editSteps, replayStops, stopTime } = require('../src/renderer/ai-replay.js');

const assets = new Map([['film', { id: 'film', name: 'film.mp4', kind: 'video', width: 1080, height: 1920, fps: 30, duration: 10, hasAudio: true }]]);
const project = () => ({
  name: 'Test', items: ['film'], captions: [], captionLanguage: 'ar', transitions: [], rippleOthers: false, canvas: { mode: 'source', width: 1920, height: 1080, background: '#000000' },
  tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [{ id: 'one', assetId: 'film', in: 0, out: 5, volume: 1, muted: false }, { id: 'two', assetId: 'film', in: 5, out: 10, volume: 1, muted: false }] }]
});
const stepsOf = (before, edits) => {
  const { project: after, created } = applyEdits(before, assets, edits);
  return { after, steps: editSteps(before, after, assets, created.flat()) };
};

test('a replay finishes one row before the next, from left to right', () => {
  const { steps } = stepsOf(project(), [
    { do: 'add_text', text: 'Title', start: 0, end: 2 },
    { do: 'add_captions', captions: [{ start: 6, end: 7, text: 'Later' }, { start: 1, end: 3, text: 'سطر أول\nوتاني' }] },
    { do: 'add_effect', preset: 'zoom', start: 1, end: 2, zoom: { to: 1.3 } }
  ]);
  assert.deepEqual(steps.map(({ label }) => label).slice(0, 3), ['Adds text “Title”', 'Adds caption “سطر أول”', 'Adds caption “Later”']);
  assert.match(steps[3].label, /^Adds effect /);
  assert.ok(steps.every(({ action, ids, selector }) => action === 'add' && ids.length === 1 && selector.includes(ids[0])));
});

test('a replay names what was changed, cut and taken out', () => {
  const first = stepsOf(project(), [{ do: 'add_captions', captions: [{ start: 1, end: 3, text: 'Old' }] }]);
  const id = first.steps[0].ids[0];
  assert.deepEqual(stepsOf(first.after, [{ do: 'change', id, text: 'New' }]).steps.map(({ label }) => label), ['Changes the words of caption “New”']);
  assert.deepEqual(stepsOf(first.after, [{ do: 'remove', ids: [id] }]).steps.map(({ action, label }) => [action, label]), [['remove', 'Takes out caption “Old”']]);
  const cut = stepsOf(project(), [{ do: 'split', id: 'one', at: 2 }]).steps;
  assert.deepEqual(cut.map(({ action }) => action), ['change', 'cut']);
  const joined = stepsOf(project(), [{ do: 'set_transition', after: 'one', kind: 'dissolve' }]).steps;
  assert.deepEqual([joined.at(-1).label, joined.at(-1).start], ['Sets a transition', 5]);
});

test('clips that only made room are not shown, and the canvas is', () => {
  const { steps } = stepsOf(project(), [{ do: 'remove', ids: ['one'] }, { do: 'set_canvas', width: 1080, height: 1920 }]);
  assert.deepEqual(steps.map(({ action }) => action), ['remove', 'project']);
  assert.deepEqual(editSteps(project(), project(), assets), []);
});

test('a long edit is shown in groups and stays short', () => {
  const captions = Array.from({ length: 95 }, (_, index) => ({ start: index / 10, end: index / 10 + 0.1, text: `Line ${index}` }));
  const { steps } = stepsOf(project(), [{ do: 'add_captions', captions }, { do: 'add_text', text: 'End', start: 0, end: 2 }]);
  const stops = replayStops(steps);
  assert.ok(stops.length <= 41);
  assert.equal(stops.flatMap((stop) => stop.steps).length, 96);
  assert.ok(stops.every(({ row, steps: list }) => list.every((step) => step.row === row)));
  assert.ok(stops.length * stopTime(stops.length) < 17000);
  assert.equal(stopTime(1), 1300);
});
