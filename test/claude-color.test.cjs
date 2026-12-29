const assert = require('node:assert/strict');
const { test } = require('node:test');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { aroundSpot } = require('../src/renderer/color-eye.js');
const { skinPick } = require('../src/renderer/color-tools.js');
const { defaultCanvas } = require('../src/renderer/project-model.js');
const { validatedProject } = require('../src/main/project-check.cjs');

const asset = { id: 'a'.repeat(32), name: 'walk.mp4', kind: 'video', width: 1920, height: 1080, duration: 20, fps: 30, hasAudio: false };
const assets = new Map([[asset.id, asset]]);
const id = '11111111-1111-4111-8111-111111111111';
const project = { name: 'Test', items: [asset.id], canvas: { ...defaultCanvas }, captions: [], transitions: [], captionLanguage: 'auto', tracks: [{ id: 'main', kind: 'video', name: 'Main video', locked: false, hidden: false, muted: false, clips: [{ id, assetId: asset.id, start: 0, in: 0, out: 10, volume: 1, muted: false }] }] };
const write = (edits, from = project) => { const { project: next } = applyEdits(from, assets, edits); assert.doesNotThrow(() => validatedProject(next, assets)); return next; };
const gradeOf = (next) => next.tracks.find(({ id: track }) => track === 'main').clips[0].grade;

test('the AI changes one color, bends colors and raises vibrance, and a later edit keeps them', () => {
  const picks = [{ color: '#c02424', hue: 0.4 }, { color: 'skin', light: 0.1 }];
  const next = write([{ do: 'change', id, grade: { picks, byColor: { saturation: [[0.3, 0.5], [0.4, 0.7]] }, vibrance: 0.3 } }]);
  const grade = gradeOf(next);
  assert.equal(grade.picks.length, 2);
  assert.ok(Math.abs(grade.picks[0].at[0]) < 1 && grade.picks[0].hue === 0.4 && grade.picks[0].reach[0] === 12);
  assert.deepEqual([grade.picks[1].at, grade.picks[1].light, grade.vibrance], [skinPick.at, 0.1, 0.3]);
  // Another part of the grade leaves these alone, and null takes one away.
  const later = gradeOf(write([{ do: 'change', id, grade: { log: 'slog3' } }], next));
  assert.deepEqual([later.picks, later.byColor, later.vibrance], [grade.picks, grade.byColor, 0.3]);
  const less = gradeOf(write([{ do: 'change', id, grade: { picks: null, vibrance: null } }], next));
  assert.deepEqual([less.picks, less.vibrance, less.byColor], [undefined, undefined, grade.byColor]);
  // What get_project shows can be sent back.
  const shown = describeProject(next, assets);
  const again = JSON.parse(JSON.stringify(shown)).tracks.flatMap(({ items }) => items).find((item) => item.id === id).grade;
  assert.deepEqual(gradeOf(write([{ do: 'change', id, grade: again }], next)), grade);
  for (const wrong of [{ picks: [{ color: 'red' }] }, { picks: [{ hue: 1 }] }, { picks: Array(5).fill({ color: 'skin' }) }, { picks: [{ color: 'skin', hue: 3 }] }, { vibrance: 4 }, { byColor: { hue: [[0, 2], [1, 1]] } }, { byColor: { other: [] } }])
    assert.throws(() => write([{ do: 'change', id, grade: wrong }]), JSON.stringify(wrong));
});

test('the AI gives layers a mask, sees that it follows and can move it', () => {
  const next = write([{ do: 'add_filter', preset: 'adjust', start: 1, end: 5, color: { light: 1.2 }, mask: { shape: 'circle', x: 0.1, feather: 0.4 } }, { do: 'add_effect', preset: 'blur', start: 1, end: 5, mask: { shape: 'box' } }]);
  const layer = next.tracks.find(({ kind }) => kind === 'filter').clips[0];
  // A circle is as wide as it is high on the canvas.
  assert.ok(layer.mask.x === 0.1 && Math.abs(layer.mask.width * 1920 - layer.mask.height * 1080) < 2);
  assert.throws(() => write([{ do: 'add_filter', preset: 'mono', start: 1, end: 5, mask: { shape: 'circle', effect: 'blur' } }]));
  const follow = { assetId: asset.id, base: { x: 0.6, y: 0.5, size: 1 }, resize: false, path: [[0, 0.6, 0.5, 1], [5, 0.7, 0.5, 1]] };
  const following = { ...next, tracks: next.tracks.map((track) => track.kind === 'filter' ? { ...track, clips: [{ ...layer, mask: { ...layer.mask, follow } }] } : track) };
  const shown = JSON.stringify(describeProject(following, assets));
  assert.ok(shown.includes('"follows_something":true') && !shown.includes('"path"'));
  const maskAfter = (edit) => write([{ do: 'change', id: layer.id, ...edit }], following).tracks.find(({ kind }) => kind === 'filter').clips[0].mask;
  assert.deepEqual(maskAfter({ mask: { feather: 0.8 } }).follow, follow);
  assert.equal(maskAfter({ mask: { x: 0 } }).follow, undefined);
  assert.equal(maskAfter({ mask: null }), undefined);
  assert.deepEqual(maskAfter({ intensity: 0.5 }).follow, follow);
});

test('a place is read out of a small picture', () => {
  const small = Uint8Array.from({ length: 96 * 96 * 3 }, (_, index) => { const x = Math.floor(index / 3) % 96; return x >= 45 && x <= 47 ? 120 : 10; });
  assert.deepEqual([...aroundSpot(small, { x: 46.5 / 96, y: 0.5 })].filter((_, index) => index % 4 < 3), Array(27).fill(120));
  assert.equal(aroundSpot(small, { x: 1, y: 0 }).length, 36);
  assert.equal(aroundSpot(small, { x: 0.99, y: 0 }, 'slog3').length, 36);
});
