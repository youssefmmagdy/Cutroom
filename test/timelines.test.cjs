const assert = require('node:assert/strict');
const test = require('node:test');
const { repairedProject, validatedProject } = require('../src/main/project-check.cjs');
const { carried, compoundOf, nextStale, redrawn, withoutFiles } = require('../src/renderer/compounds.js');
const { canvasSize, defaultTransform, evaluate, followShift, legacyTracks, pictureGeometry } = require('../src/renderer/project-model.js');
const { captionStyles, normalizeCaptionAppearance, projectCaptionAppearance, textArea } = require('../src/renderer/caption-styles.js');
const { addTimeline, copyTimeline, everyTimeline, facesToFind, inFormat, moveTimeline, openedTimeline, openTimelineId, removeTimeline, renameTimeline, timelinesOf } = require('../src/renderer/timelines.js');

const file = (letter, more) => ({ id: letter.repeat(32), name: `${letter}.mp4`, kind: 'video', duration: 60, fps: 30, width: 1080, height: 1920, hasAudio: true, ...more });
const [phone, wide, song, drawn] = [file('a'), file('b', { width: 1920, height: 1080 }), file('c', { kind: 'audio', width: 0, height: 0, fps: 0 }), file('d', { duration: 8 })];
const assets = new Map([phone, wide, song, drawn].map((asset) => [asset.id, asset]));
const clip = (id, assetId, from, to, more = {}) => ({ id, assetId, in: from, out: to, volume: 1, muted: false, ...more });
const base = (more = {}) => ({ name: 'Test', items: [phone.id, wide.id, song.id], captions: [{ id: 'c1', start: 1, end: 3, text: 'Hello there' }], transitions: [{ from: 'a1', to: 'a2', kind: 'dissolve', duration: 0.5 }],
  tracks: legacyTracks([clip('a1', phone.id, 0, 4), clip('a2', phone.id, 10, 14)]), canvas: { mode: 'portrait', width: 1080, height: 1920, background: '#000000' }, markers: [{ time: 2, name: 'Start' }], range: { start: 1, end: 5 }, fps: 30, ...more });
const valid = (project) => validatedProject(project, assets);

test('A project with one timeline is saved as before, and three survive saving and opening exactly', () => {
  const one = valid(base());
  assert.ok(!('timelines' in one));
  assert.equal(JSON.stringify(valid({ ...one, timelines: [{ id: 'f1', name: 'Only', open: true }] })), JSON.stringify(one), 'a list of one is no list');
  const second = addTimeline(one, 'Short', { time: 3.5, zoom: 40 }).next;
  const third = valid(copyTimeline(second, { time: 0, zoom: 34 }, { name: 'Third' }).next);
  assert.deepEqual(third.timelines.map(({ name, open }) => [name, Boolean(open)]), [['Timeline 1', false], ['Short', false], ['Third', true]]);
  assert.deepEqual([third.timelines[0].time, third.timelines[0].zoom], [3.5, 40]);
  assert.equal(JSON.stringify(valid(JSON.parse(JSON.stringify(third)))), JSON.stringify(third));
  // Back to the first one: all of its fields are the ones from before.
  const { timelines, ...back } = openedTimeline(third, third.timelines[0].id, { time: 1 });
  assert.deepEqual(back, one);
  let left = third;
  for (const { id } of third.timelines.slice(1).reverse()) left = removeTimeline(left, id);
  assert.equal(JSON.stringify(valid(left)), JSON.stringify(one), 'with one left the project is an ordinary one again');
  assert.deepEqual(moveTimeline(third, third.timelines[0].id, 2).timelines.map(({ name }) => name), ['Short', 'Third', 'Timeline 1']);
  assert.equal(renameTimeline(third, third.timelines[1].id, '  New   name ').timelines[1].name, 'New name');
});

test('Wrong lists of timelines are refused, and a damaged closed one is saved as far as possible', () => {
  const two = valid(addTimeline(valid(base()), 'Other').next);
  for (const timelines of [[...two.timelines, two.timelines[0]], two.timelines.map(({ open, ...entry }) => entry), two.timelines.map((entry) => ({ ...entry, id: '?' })), 'x']) assert.throws(() => valid({ ...two, timelines }), /timelines/);
  const damaged = structuredClone(two);
  damaged.timelines[0].tracks[0].clips[0].volume = 'loud';
  damaged.timelines[0].tracks[0].clips[1].in = -5;
  const { project, left } = repairedProject(damaged, assets);
  assert.deepEqual(project.timelines[0].tracks.find(({ id }) => id === 'main').clips.map(({ id, volume }) => [id, volume]), [['a1', 1]]);
  assert.equal(left.length, 2);
  assert.match(left[0], /\(Timeline 1\)/);
});

test('A file or a compound clip that only a closed timeline shows is in use', () => {
  const inside = { name: 'Part', items: [wide.id], tracks: legacyTracks([clip('e1', wide.id, 0, 8)]), captions: [], transitions: [] };
  const first = valid({ ...base(), items: [phone.id, wide.id, song.id, drawn.id], tracks: legacyTracks([clip('a1', phone.id, 0, 4), clip('a3', drawn.id, 0, 8)]), transitions: [], compounds: [{ id: 'f9', name: 'Part', assetId: drawn.id, length: 8, project: inside }] });
  const open = valid(addTimeline(first, 'Empty').next);
  assert.equal(evaluate(open).entries.length, 0);
  assert.equal(open.compounds.length, 1, 'saving keeps the compound clip');
  assert.deepEqual([...carried(open).items].sort(), [phone.id, wide.id, drawn.id].sort());
  const { next, gone } = withoutFiles(open, [phone.id, wide.id, song.id, drawn.id]);
  assert.deepEqual([...gone], [song.id]);
  assert.equal(next.compounds.length, 1);
  // Drawn again, it is replaced in the closed timeline too.
  const fresh = file('e', { duration: 8 });
  const stale = { ...open, compounds: open.compounds.map((entry) => ({ ...entry, stale: true })) };
  assert.equal(nextStale(stale, assets).id, 'f9');
  const after = redrawn(stale, 'f9', stale.compounds[0].project, fresh);
  assert.ok(everyTimeline(after)[0].project.tracks.some(({ clips }) => clips.some(({ assetId }) => assetId === fresh.id)));
  assert.ok(compoundOf(after, fresh.id));
});

// Where a point of the file lies on the canvas, as parts of it.
function placeOf({ transform }, asset, [x, y], [width, height]) {
  const g = pictureGeometry(transform, asset.width, asset.height, width, height);
  return { x: (g.x + ((x * asset.width - g.sx) / g.cw - 0.5) * g.w) / width, y: (g.y + ((y * asset.height - g.sy) / g.ch - 0.5) * g.h) / height, g };
}
const covers = ({ g }, [width, height]) => g.x - g.w / 2 <= 1.5 && g.y - g.h / 2 <= 1.5 && g.x + g.w / 2 >= width - 1.5 && g.y + g.h / 2 >= height - 1.5;

test('A copy in another format fills the canvas and shows the face', () => {
  const project = valid(base({ tracks: legacyTracks([clip('a1', phone.id, 0, 4), clip('a2', wide.id, 10, 14, { transform: { fit: 'fill', x: 0.6 } }), clip('a3', phone.id, 20, 24, { keys: { scale: [{ time: 20, value: 1 }, { time: 24, value: 1.4 }], y: [{ time: 20, value: 0 }, { time: 24, value: 0.15 }] } })]), transitions: [] }));
  const before = JSON.stringify(project);
  const heads = new Map([['a1', { x: 0.48, y: 0.3 }]]);
  for (const mode of ['landscape', 'square', 'social', 'portrait']) {
    const next = valid(inFormat(project, assets, mode, heads));
    const size = canvasSize(next, assets);
    const [first, second, third] = next.tracks.find(({ id }) => id === 'main').clips;
    const face = placeOf(first, phone, [0.48, 0.3], size);
    assert.ok(covers(face, size), `${mode}: the picture covers the canvas`);
    assert.ok(face.x > 0.3 && face.x < 0.7 && face.y > 0.15 && face.y < 0.6, `${mode}: the face is seen at ${face.x} ${face.y}`);
    assert.ok(covers(placeOf(second, wide, [0.5, 0.5], size), size));
    for (const [at, from] of [[0, 1], [1, 1.4]]) {
      const now = { transform: { ...third.transform, scale: third.keys.scale[at].value, y: third.keys.y?.[at].value ?? 0 } };
      const moved = placeOf(now, phone, [0.5, 0.35], size);
      assert.ok(covers(moved, size), `${mode}: a zoom of ${from} covers the canvas`);
    }
  }
  assert.equal(JSON.stringify(project), before);
  // The wide picture showed its left part in the upright video, so that part stays the middle.
  const kept = inFormat(project, assets, 'square').tracks.find(({ id }) => id === 'main').clips[1].transform;
  assert.ok(Math.abs(kept.left + (1 - kept.left - kept.right) / 2 - 0.3102) < 0.03, `middle at ${kept.left + (1 - kept.left - kept.right) / 2}`);
  assert.deepEqual(facesToFind(project, assets, 2).map(({ id, from }) => [id, from]), [['a1', 1.6], ['a2', 11.6]]);
});

test('Small pictures, halves, texts, captions and what follows a face find their places in the new format', () => {
  const look = (layout, style = 'classic') => normalizeCaptionAppearance({ style, layout });
  const long = 'An unbelievably long headline about everything';
  const path = [[0, 0.68, 0.3, 1], [60, 0.68, 0.3, 1]];
  const from = base({ canvas: { mode: 'landscape', width: 1920, height: 1080, background: '#000000' }, captions: [{ id: 'c1', start: 1, end: 3, text: 'extraordinarily internationalization' }], captionStyle: 'classic', captionLayout: { scale: 260, x: 50, y: 93, alignment: 2 }, transitions: [],
    tracks: [{ id: 'b1', kind: 'title', name: 'Text', clips: [{ id: 'b2', start: 0, in: 0, out: 4, text: long, preset: 'hook', appearance: look({ scale: 300, x: 50, y: 10, alignment: 5 }) }, { id: 'b5', start: 5, in: 0, out: 3, text: 'Me', preset: 'hook', appearance: look({ scale: 100, x: 78, y: 30, alignment: 5 }), follow: { assetId: wide.id, resize: false, base: { x: 0.68, y: 0.3, size: 1 }, path } }] },
      { id: 'b3', kind: 'video', name: 'Logo', clips: [{ ...clip('b4', wide.id, 0, 4, { transform: { ...defaultTransform, scale: 0.25, x: 0.35, y: -0.35 } }), start: 0 }] },
      ...legacyTracks([clip('a1', wide.id, 0, 4, { transform: { ...defaultTransform, fit: 'fit', left: 0.25, right: 0.25, x: -0.25 } }), clip('a2', wide.id, 4, 10)])] });
  const project = valid(from);
  const next = valid(inFormat(project, assets, 'portrait', new Map([['a2', { x: 0.7, y: 0.4 }]])));
  const size = canvasSize(next, assets);
  const [logo] = next.tracks.find(({ id }) => id === 'b3').clips;
  const { g } = placeOf(logo, wide, [0.5, 0.5], size);
  assert.ok(g.x + g.w / 2 <= size[0] + 1 && g.y - g.h / 2 >= -1, 'the logo stays inside');
  assert.ok(Math.abs(g.w - 480) < 3, `the logo is as large as before: ${g.w}`);
  const [half, whole] = next.tracks.find(({ id }) => id === 'main').clips;
  const top = placeOf(half, wide, [0.5, 0.5], size).g;
  assert.deepEqual([Math.round(top.w / 10), Math.round(top.h / 10), Math.round(top.y / 10)], [108, 96, 48], 'the left half becomes the upper half');
  const texts = next.tracks.find(({ id }) => id === 'b1').clips;
  const area = textArea(texts[0].text, texts[0].appearance, size[0] / size[1]);
  assert.ok(area.top >= 2.9 && area.bottom <= 97.1 && area.left >= 0 && area.right <= 100, JSON.stringify(area));
  const { style, layout } = projectCaptionAppearance(next);
  assert.ok('internationalization'.length * captionStyles[style].size * layout.scale * 0.58 <= 92.1, 'the longest word of the captions has room');
  // The text keeps its place beside the face: ten percent of the width to the right of it.
  const evaluated = evaluate(next);
  const shift = followShift(texts[1].follow, 6, { width: size[0], height: size[1], assets }, evaluated.visuals.filter((entry) => entry.start <= 6 && entry.end > 6));
  const face = placeOf(whole, wide, [0.68, 0.3], size);
  assert.ok(Math.abs(texts[1].appearance.layout.x / 100 + shift.x - (face.x + 0.1)) < 0.02, `${texts[1].appearance.layout.x} ${shift.x} ${face.x}`);
});

test('The step back of a change is seen in its timeline', () => {
  const one = valid(base());
  const two = addTimeline(one, 'Two', { time: 2 }).next;
  assert.equal(timelinesOf(two).length, 2);
  assert.equal(openTimelineId(openedTimeline(two, two.timelines[0].id)), two.timelines[0].id);
  assert.equal(openedTimeline(two, 'nowhere'), two);
  assert.equal(openedTimeline(two, openTimelineId(two)), two);
});
