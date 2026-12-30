// The video templates made of shots: they only add, they differ from each other, and the AI finds and uses them like the layouts.
const test = require('node:test');
const assert = require('node:assert/strict');
const { applyEdits } = require('../src/renderer/claude-edits.js');
const { layouts } = require('../src/renderer/layouts.js');
const { findLooks } = require('../src/renderer/look-search.js');
const { clipLength, clipSpeed, evaluate, legacyTracks, mainTrackId, trackEntries, withClips } = require('../src/renderer/project-model.js');
const { shapes } = require('../src/renderer/shape-library.js');
const { addVideoTemplate, shapesInVideo, videoTemplates } = require('../src/renderer/templates.js');
const { validatedProject } = require('../src/main/project-check.cjs');

const uuid = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const drawn = Object.entries(shapes).map(([key, { width, height }]) => ({ id: `shape-${key}`, kind: 'image', width, height }));
const media = Array.from({ length: 5 }, (_, index) => ({ id: String(index + 1).repeat(32), kind: index === 2 ? 'image' : 'video', width: index % 2 ? 1920 : 1080, height: index % 2 ? 1080 : 1920, ...(index !== 2 && { duration: 3 + index * 4, fps: 30, hasAudio: true }) }));
const assets = new Map([...media, ...drawn].map((asset) => [asset.id, asset]));
const shapeAsset = (key) => assets.get(`shape-${key}`);
const clip = (id, asset, length) => ({ id, assetId: asset.id, in: 0.5, out: 0.5 + length, volume: 0.8, muted: false });
const project = (clips = [], [width, height] = [1920, 1080]) => ({ ...withClips({ name: 'Templates', items: media.map(({ id }) => id), tracks: legacyTracks(), canvas: { mode: 'custom', width, height, background: '#000000' }, captions: [], transitions: [] }, mainTrackId, clips) });
const all = (made) => new Map(made.tracks.flatMap(trackEntries).map((entry) => [entry.clip.id, entry]));
// What a saved project keeps. A color gets all of its parts written out.
const saved = ({ tracks }) => JSON.parse(JSON.stringify(tracks, (key, value) => key === 'color' && value ? { brightness: value.brightness } : value));
const added = Object.entries(videoTemplates).filter(([, template]) => template.loop);

test('templates leave what is there as it is, start after it, bring no sound of their own and can be saved', () => {
  const before = project([clip(uuid(1), media[0], 2), clip(uuid(2), media[1], 3)]);
  const kept = structuredClone(before);
  for (const [id] of added) for (const count of [1, 2, 5]) {
    const { project: after, start, end } = addVideoTemplate(before, id, { media: media.slice(0, count), assets, shapeAsset });
    assert.deepEqual(before, kept, id);
    const [then, now] = [all(before), all(after)];
    for (const [key, { clip: old, start: at }] of then) { assert.deepEqual(now.get(key).clip, old, id); assert.equal(now.get(key).start, at, id); }
    assert.equal(start, 5, id);
    for (const [key, entry] of now) if (!then.has(key)) {
      assert.ok(entry.start >= 5 - 0.001 && entry.end <= end + 0.001 && entry.end - entry.start >= 0.2, `${id} stays inside its own time`);
      assert.notEqual(entry.track.kind, 'audio', id);
      const asset = assets.get(entry.clip.assetId);
      if (asset?.hasAudio) assert.ok(entry.clip.muted && entry.clip.in >= 0 && entry.clip.out <= asset.duration + 0.001 && clipSpeed(entry.clip) >= 0.3, `${id} uses only what the file has, without its sound`);
    }
    if (count === 5) assert.deepEqual(saved(validatedProject(after, assets)), saved(after), `${id} is saved as it is`);
  }
});

test('a template never leaves a moment without a picture, and every picture of a layout is seen for a while', () => {
  for (const [id] of added) for (const size of [[1920, 1080], [1080, 1920], [1080, 1080]]) {
    const { project: made, end } = addVideoTemplate(project([], size), id, { media, assets, shapeAsset });
    const main = trackEntries(made.tracks.find((track) => track.id === mainTrackId));
    assert.ok(Math.abs(main.reduce((sum, { clip: one }) => sum + clipLength(one), 0) - end) < 0.01, id);
    for (const { start, end: until, track, clip: one } of evaluate(made).pictures) if (track.id !== mainTrackId && !one.assetId.startsWith('shape-')) assert.ok(until - start > 0.8, `${id} shows a picture for ${until - start} s`);
    for (const { text, appearance } of evaluate(made).titles) {
      assert.ok(!text.includes('{'), `${id} fills in its numbers`);
      assert.ok(appearance.layout.y > 0 && appearance.layout.y < 100, `${id} keeps its texts in the picture`);
    }
  }
});

test('at least 40 templates, and none is another one with a different filter', () => {
  assert.ok(Object.keys(videoTemplates).length >= 40);
  assert.equal(new Set(Object.values(videoTemplates).map(({ name }) => name)).size, Object.keys(videoTemplates).length);
  const shots = ({ start = [], loop, end = [] }) => [...start, ...loop, ...end];
  const parts = (template) => new Set([...template.cuts, template.effect?.[0], ...shots(template).flatMap(({ layout, enter, move, say }) => [[layout].flat()[0], [enter].flat().join(), move, say && JSON.stringify([say].flat()[0].use ?? [say].flat()[0].lines[0][0])])].filter(Boolean));
  for (const [index, [id, one]] of added.entries()) for (const [other, two] of added.slice(index + 1)) {
    const [a, b] = [parts(one), parts(two)];
    const same = [...a].filter((part) => b.has(part)).length;
    assert.ok(same < new Set([...a, ...b]).size / 2, `${id} and ${other} share ${same} of ${a.size} and ${b.size}`);
  }
  for (const [id] of added) assert.ok(shapesInVideo(id).every((key) => shapes[key]), id);
});

test('the AI arranges clips in a layout, whole and with all of their sound, and gets plain answers', () => {
  const start = project([clip('a', media[0], 2), clip('b', media[1], 3), clip('c', media[3], 2.5)]);
  const { project: made } = applyEdits(start, assets, [{ do: 'arrange_layout', layout: 'threeColumns', ids: ['a', 'b', 'c'], gap: 0, round: 0 }]);
  const [then, now] = [all(start), all(made)];
  assert.equal(new Set([...now.values()].map(({ track }) => track.id)).size, 3);
  for (const id of ['a', 'b', 'c']) {
    assert.equal(now.get(id).start, 0);
    for (const name of ['in', 'out', 'volume', 'muted', 'assetId']) assert.equal(now.get(id).clip[name], then.get(id).clip[name]);
  }
  const x = (one, id) => all(one).get(id).clip.transform.x;
  assert.ok(x(made, 'a') < x(made, 'b') && x(made, 'b') < x(made, 'c'));
  const { project: turned } = applyEdits(made, assets, [{ do: 'arrange_layout', ids: ['a', 'b', 'c'], next: true }]);
  assert.ok(Math.abs(x(turned, 'b') - x(made, 'a')) > 0.1 || Math.abs(x(turned, 'c') - x(made, 'a')) > 0.1);
  const refuse = (edit, said) => assert.throws(() => applyEdits(start, assets, [{ do: 'arrange_layout', ...edit }]), said);
  refuse({ layout: 'threeColumns', ids: ['a', 'b'] }, /3 pictures.*has 2/);
  refuse({ layout: 'circels', ids: ['a', 'b'] }, /Unknown layout.*find_looks/);
  refuse({ layout: 'threeColumns', ids: ['a'] }, /two to nine/);
  refuse({ layout: 'threeColumns', next: true, ids: ['a', 'b', 'c'] }, /Give layout, or next/);
  const found = findLooks({ kind: 'layouts', words: 'speaker screen' }).looks.layouts;
  assert.ok(Object.keys(found).every((id) => layouts[id]) && Object.values(found).every((words) => /\d pictures/.test(words)));
  assert.ok(findLooks({ kind: 'video_templates', words: 'ramadan' }).looks.video_templates.ramadanNights);
});
