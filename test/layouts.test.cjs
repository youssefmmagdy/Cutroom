// Layouts: every picture gets its place, nothing is cut, and the rows and the sound stay in order.
const test = require('node:test');
const assert = require('node:assert/strict');
const { arrangePictures, boxesOf, LayoutProblem, layouts, nextPlaces, sortedLayouts } = require('../src/renderer/layouts.js');
const { menuFor } = require('../src/renderer/clip-menu.js');
const { clipLength, evaluate, legacyTracks, mainTrackId, maskShapes, pictureGeometry, placePicture, trackEntries, withClips } = require('../src/renderer/project-model.js');
const { validatedProject } = require('../src/main/project-check.cjs');

const near = (a, b, room = 0.01, text) => assert.ok(Math.abs(a - b) <= room, `${text ?? ''} ${a} is not ${b}`);
// Ids as the project file wants them.
const uuid = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const phone = { id: '1'.repeat(32), kind: 'video', width: 1080, height: 1920, duration: 60, fps: 30, hasAudio: true };
const wide = { id: '2'.repeat(32), kind: 'video', width: 1920, height: 1080, duration: 60, fps: 30, hasAudio: true };
const photo = { id: '3'.repeat(32), kind: 'image', width: 3000, height: 4000 };
const assets = new Map([phone, wide, photo].map((asset) => [asset.id, asset]));
const clip = (id, asset, length = 3, more) => ({ id, assetId: asset.id, in: 1, out: 1 + length, volume: 0.8, muted: false, ...more });
const project = (clips, [width, height] = [1920, 1080], more) => ({ ...withClips({ name: 'Layout', items: [...assets.keys()], tracks: legacyTracks(), canvas: { mode: 'custom', width, height, background: '#000000' }, captions: [], transitions: [], rippleOthers: true, ...more }, mainTrackId, clips) });
const all = (made) => new Map(made.tracks.flatMap(trackEntries).map((entry) => [entry.clip.id, entry]));
const geometry = (entry, size) => pictureGeometry(entry.clip.transform, assets.get(entry.clip.assetId).width, assets.get(entry.clip.assetId).height, ...size);
const sizes = [[1920, 1080], [1080, 1920], [1080, 1080], [1080, 1350]];
const mixed = [phone, wide, photo];
const several = (count, length) => Array.from({ length: count }, (_, index) => clip(`c${index}`, mixed[index % 3], length?.(index)));

test('there are at least 40 layouts for two to nine pictures, each different from the others', () => {
  const list = Object.entries(layouts);
  assert.ok(list.length >= 40);
  assert.equal(new Set(list.map(([, { name }]) => name)).size, list.length);
  assert.deepEqual([...new Set(list.map(([, { count }]) => count))].sort(), [2, 3, 4, 5, 6, 7, 8, 9]);
  const shapes = new Set();
  for (const [id, { count }] of list) for (const [width, height] of sizes) {
    for (const spacing of [{ gap: 0, round: 0 }, { gap: 0.4, round: 0.5 }, { gap: 1, round: 1 }]) {
      const boxes = boxesOf(id, width, height, spacing);
      assert.equal(boxes.length, count, id);
      for (const box of boxes) {
        assert.ok(box.w > 0.1 * Math.min(width, height) && box.h > 0.1 * Math.min(width, height), `${id} is large enough to see`);
        assert.ok(box.x > 0 && box.y > 0 && box.x < width && box.y < height, `${id} is on the canvas`);
        assert.ok(!box.mask || maskShapes[box.mask.shape], id);
      }
    }
    if (width === 1920) shapes.add(JSON.stringify(boxesOf(id, width, height, { gap: 0, round: 0 })));
  }
  assert.equal(shapes.size, list.length);
  assert.equal(sortedLayouts(1080, 1920)[0][1].fits, 'upright');
  assert.equal(sortedLayouts(1920, 1080)[0][1].fits, 'wide');
  assert.ok(sortedLayouts(1080, 1920, 4).every(([, { count }]) => count === 4));
});

test('every picture lies exactly in its place, whatever its own shape is, and the project can be saved', () => {
  for (const [id, { count }] of Object.entries(layouts)) for (const size of sizes) {
    const spacing = { gap: 0.3, round: 0.2 };
    const clips = several(count).map((one, index) => ({ ...one, id: uuid(10 + index) }));
    const { project: made, ids } = arrangePictures(project(clips, size), id, { assets, ids: new Set(clips.map((one) => one.id)), ...spacing });
    const there = all(made);
    boxesOf(id, ...size, spacing).forEach((box, index) => {
      const entry = there.get(ids[index]);
      const g = geometry(entry, size);
      const source = assets.get(entry.clip.assetId);
      const [w, h] = box.whole ? [Math.min(box.w, box.h * source.width / source.height), Math.min(box.h, box.w * source.height / source.width)] : [box.w, box.h];
      for (const [value, wanted] of [[g.x, box.x], [g.y, box.y], [g.w, w], [g.h, h]]) near(value, wanted, 1.5 + Math.max(g.w, g.h) / Math.min(g.cw, g.ch), `${id} ${size}`);
      assert.ok(g.w >= w - 1 && g.h >= h - 1, `${id} fills its place`);
      near(g.w / g.cw, g.h / g.ch, 0.02, `${id} keeps the shape of the picture`);
    });
    assert.deepEqual(JSON.parse(JSON.stringify(validatedProject(made, assets).tracks)), JSON.parse(JSON.stringify(made.tracks)), `${id} is saved as it is`);
  }
});

test('the gap and the roundness are the same in every layout with walls', () => {
  const boxes = boxesOf('four', 1920, 1080, { gap: 0.5, round: 0 });
  const [first, second, third] = boxes;
  near(second.x - second.w / 2 - (first.x + first.w / 2), 0.5 * 0.08 * 1080, 0.01);
  near(third.y - third.h / 2 - (first.y + first.h / 2), 0.5 * 0.08 * 1080, 0.01);
  assert.ok(first.x - first.w / 2 <= 0, 'without round corners the pictures reach the edge');
  const round = boxesOf('leftAndThree', 1920, 1080, { gap: 0.5, round: 0.5 });
  assert.ok(round[0].x - round[0].w / 2 > 0, 'round corners stay inside of the canvas');
  const radii = round.map(({ mask }) => mask.round * Math.min(mask.w, mask.h) / 2);
  for (const radius of radii) near(radius, radii[0], 0.01, 'all corners are alike');
  // Without a gap the pictures lie over each other by a hair, so no line of background is left.
  const [left, right] = boxesOf('sides', 1920, 1080, { gap: 0, round: 0 });
  assert.ok(left.x + left.w / 2 > right.x - right.w / 2 + 2);
});

test('clips that follow each other start together on rows of their own, and nothing is cut', () => {
  const before = project([...several(3, (index) => 3 + index), clip('after', wide)], [1080, 1920]);
  before.tracks[1].clips = [clip('song', wide, 4, { start: 13 })];
  const { project: made, ids, ends } = arrangePictures(before, 'threeRows', { assets, ids: new Set(['c0', 'c1', 'c2']) });
  const [was, now] = [all(before), all(made)];
  assert.deepEqual(ids, ['c0', 'c1', 'c2']);
  for (const id of ids) {
    near(now.get(id).start, 0);
    near(clipLength(now.get(id).clip), clipLength(was.get(id).clip), 1e-6);
    for (const key of ['in', 'out', 'volume', 'muted', 'assetId']) assert.equal(now.get(id).clip[key], was.get(id).clip[key], `${id} ${key}`);
  }
  assert.equal(now.get('c0').track.id, mainTrackId);
  const rows = ids.map((id) => made.tracks.findIndex((track) => track.id === now.get(id).track.id));
  assert.ok(rows[0] > rows[1] && rows[1] > rows[2], 'each one lies above the one before it');
  assert.equal(ends, 3, 'the shortest one ends first');
  near(now.get('after').start, 3, 1e-6);
  near(now.get('song').start, 13 - 9, 1e-6);
  assert.deepEqual(before, project([...several(3, (index) => 3 + index), clip('after', wide)], [1080, 1920], { tracks: before.tracks }), 'the old project is as it was, so undo brings it back');
});

test('a sound of its own row goes along with its picture', () => {
  const before = project([clip('c0', phone, 4), clip('c1', wide, 5, { group: 'pair', muted: true })]);
  before.tracks[1].clips = [clip('voice', wide, 5, { start: 4, group: 'pair' }), clip('other', phone, 2, { start: 0 })];
  const { project: made } = arrangePictures(before, 'sides', { assets, ids: new Set(['c0', 'c1', 'voice']) });
  const now = all(made);
  near(now.get('c1').start, 0);
  near(now.get('voice').start, 0);
  near(now.get('other').start, 0);
  assert.equal(now.get('voice').clip.volume, 0.8);
  assert.notEqual(now.get('voice').track.id, now.get('other').track.id, 'both sounds can be heard');
});

test('pictures that are seen together keep their times and rows', () => {
  const before = project([clip('screen', wide, 10)]);
  before.tracks = [{ id: 'aa', kind: 'video', name: 'Video 1', locked: false, hidden: false, muted: false, clips: [clip('speaker', phone, 6, { start: 2 })] }, ...before.tracks];
  // Nothing is selected: the pictures at the playhead are arranged.
  const { project: made, ids } = arrangePictures(before, 'roundLowRight', { assets, ids: new Set(), time: 4 });
  assert.deepEqual(ids, ['screen', 'speaker']);
  const speaker = all(made).get('speaker');
  assert.equal(speaker.start, 2);
  assert.equal(speaker.track.id, 'aa');
  assert.equal(speaker.clip.mask.shape, 'circle');
  assert.throws(() => arrangePictures(before, 'roundLowRight', { assets, ids: new Set(), time: 9 }), LayoutProblem);
  // The speaker comes to the front of the screen, so the two change rows when they change places.
  const late = arrangePictures(project([clip('a', wide, 5), clip('b', phone, 5)]), 'roundLowRight', { assets, ids: new Set(['a', 'b']) }).project;
  const turned = nextPlaces(late, { assets, ids: new Set(['a', 'b']) });
  const now = all(turned.project);
  assert.equal(now.get('b').track.id, mainTrackId);
  assert.equal(now.get('a').clip.mask.shape, 'circle');
  assert.equal(now.get('b').clip.mask, undefined);
  near(geometry(now.get('b'), [1920, 1080]).w, 1920, 12);
  assert.throws(() => nextPlaces(made, { assets, ids: new Set(['screen', 'speaker']) }), /another moment/);
});

test('every picture gets the next place, and after a whole round all are back', () => {
  for (const id of ['four', 'leftAndTwo', 'slantedThree', 'circleBetween', 'loose', 'screenAndTwo']) {
    const { count } = layouts[id];
    const chosen = new Set(several(count).map((one) => one.id));
    const begin = arrangePictures(project(several(count)), id, { assets, ids: chosen, gap: 0.2, round: 0.3 });
    let made = begin.project;
    const places = new Map([...chosen].map((one) => [one, new Set()]));
    for (let turn = 0; turn < count; turn++) {
      made = nextPlaces(made, { assets, ids: chosen }).project;
      for (const [one, entry] of all(made)) { const g = geometry(entry, [1920, 1080]); places.get(one).add(`${Math.round(g.x / 20)} ${Math.round(g.y / 20)}`); }
    }
    for (const seen of places.values()) assert.equal(seen.size, count, `${id}: everyone was everywhere`);
    const [first, last] = [all(begin.project), all(made)];
    for (const one of chosen) {
      const [a, b] = [geometry(first.get(one), [1920, 1080]), geometry(last.get(one), [1920, 1080])];
      near(a.x, b.x, 1); near(a.y, b.y, 1);
      if (id !== 'screenAndTwo') near(a.w, b.w, 6, id);
      near(clipLength(last.get(one).clip), 3, 1e-6);
      assert.equal(last.get(one).clip.mask?.shape, first.get(one).clip.mask?.shape);
    }
  }
});

test('a wrong number of pictures and a locked row are explained in words', () => {
  const two = project(several(2));
  const ids = new Set(['c0', 'c1']);
  assert.throws(() => arrangePictures(two, 'nine', { assets, ids }), { message: 'Nine needs 9 pictures. You selected 2. Hold Ctrl and click the 9 clips you want on the timeline.' });
  assert.throws(() => arrangePictures(two, 'sides', { assets, ids: new Set() }), /At the playhead is one/);
  const locked = { ...two, tracks: two.tracks.map((track) => ({ ...track, locked: true })) };
  assert.throws(() => arrangePictures(locked, 'sides', { assets, ids }), /locked/);
  // Drawn stickers and texts are not pictures of a layout.
  const sticker = { id: 'shape-star-red', kind: 'image', width: 100, height: 100 };
  const known = new Map([...assets, [sticker.id, sticker]]);
  const marked = { ...two, tracks: [{ id: 'aa', kind: 'video', name: 'Video 1', locked: false, hidden: false, muted: false, clips: [clip('star', sticker, 2, { start: 0 })] }, ...two.tracks] };
  assert.deepEqual(arrangePictures(marked, 'sides', { assets: known, ids: new Set(['c0', 'c1', 'star']) }).ids, ['c0', 'c1']);
});

test('color, mirroring and a mask that hides a face stay, and the crop somebody chose counts', () => {
  const hiding = { shape: 'circle', x: 0, y: -0.2, width: 0.3, height: 0.2, angle: 0, feather: 0.2, round: 0, invert: false, effect: 'blur', strength: 0.5 };
  const clips = [clip('c0', phone, 3, { mask: hiding, color: { saturation: 1.4 }, transform: { flipX: true, opacity: 0.9 } }), clip('c1', wide, 3, { transform: placePicture('left', wide, 1920, 1080, { x: 0.8, y: 0.5 }), keys: { x: [{ time: 1, value: 0 }, { time: 3, value: 0.4 }], opacity: [{ time: 1, value: 0 }, { time: 2, value: 1 }] } })];
  const { project: made } = arrangePictures(project(clips), 'sides', { assets, ids: new Set(['c0', 'c1']), gap: 0, round: 0.5 });
  const [a, b] = ['c0', 'c1'].map((id) => all(made).get(id).clip);
  assert.equal(a.mask.effect, 'blur');
  assert.deepEqual([a.color, a.transform.flipX, a.transform.opacity], [{ saturation: 1.4 }, true, 0.9]);
  // The middle of the mask in the whole picture is where it was.
  near(a.transform.top + (0.5 + a.mask.y) * (1 - a.transform.top - a.transform.bottom), 0.3, 0.001);
  near(a.mask.height * (1 - a.transform.top - a.transform.bottom), 0.2, 0.001);
  assert.deepEqual(Object.keys(b.keys), ['opacity'], 'a movement of the place would take it out of its place again');
  near(b.transform.left + (1 - b.transform.left - b.transform.right) / 2, 0.75, 0.06, 'the right side of the picture is seen as before');
  // Pictures that were turned by a quarter stay upright.
  const turned = arrangePictures(project([clip('c0', wide, 3, { transform: { angle: 90 } }), clip('c1', wide)]), 'stack', { assets, ids: new Set(['c0', 'c1']), gap: 0, round: 0 }).project;
  const g = geometry(all(turned).get('c0'), [1920, 1080]);
  near(g.w, 540, 12); near(g.h, 1920, 12);
});

test('the right-click menu offers the layouts for the selected pictures', () => {
  const layoutsNow = [[{ id: 'sides', name: 'Side by side' }], [{ id: 'all', name: 'All layouts…' }]];
  const entry = (facts) => menuFor({ kind: 'video', count: 2, ...facts }, { layouts: layoutsNow }).flat().find(({ id }) => id === 'layout');
  assert.deepEqual(entry({}).items.flat().map(({ id, why }) => [id, why]), [['layout:sides', ''], ['layout:all', '']]);
  assert.ok(entry({ locked: true }).items.flat()[0].why);
});

test('the six places from before keep their results', () => {
  const values = Object.fromEntries(['full', 'top', 'bottom', 'left', 'right', 'corner'].map((place) => { const { x, y, scale, left, top, right, bottom } = placePicture(place, phone, 1920, 1080); return [place, [x, y, scale, left, top, right, bottom]]; }));
  assert.deepEqual(values, { full: [0, 0, 1, 0, 0.191797, 0, 0.491797], top: [0, -0.251778, 1, 0, 0.271461, 0, 0.571461], bottom: [0, 0.251778, 1, 0, 0.271461, 0, 0.571461],
    left: [-0.251, 0, 1, 0, 0.032323, 0, 0.332323], right: [0.251, 0, 1, 0, 0.032323, 0, 0.332323], corner: [0.285, -0.285, 0.33, 0, 0.191797, 0, 0.491797] });
  assert.ok(evaluate(project(several(2))).duration > 0);
});
