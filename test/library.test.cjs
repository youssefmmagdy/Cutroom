// The lists of effects, filters and backgrounds: what they promise in words, and what they draw, measured in the hidden app.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { cleanGrade } = require('../src/renderer/color-grade.js');
const { backgrounds, blurredBackgrounds } = require('../src/renderer/background-library.js');
const { drawnBackgrounds, movingBackgrounds } = require('../src/renderer/background-painter.js');
const { applyEdits, catalog } = require('../src/renderer/claude-edits.js');
const { findLooks, lookKinds } = require('../src/renderer/look-search.js');
const { effectPresets, filterPresets } = require('../src/renderer/preset-library.js');
const { layerLook, validBackground } = require('../src/renderer/project-model.js');
const { validatedProject } = require('../src/main/project-check.cjs');
const { tools } = require('../src/main/claude-protocol.cjs');

const { encode, fixtures } = require('../scripts/test-fixtures.cjs');

const root = path.resolve(__dirname, '..');
const project = (canvas) => ({ name: 'P', items: [], captions: [], transitions: [], canvas: { mode: 'square', width: 1080, height: 1080, background: '#000000', ...canvas }, tracks: [{ id: 'main', kind: 'video', name: 'Main', clips: [] }] });

test('the lists are long, every item has its own name and every grade is valid', () => {
  assert.ok(Object.keys(effectPresets).length >= 200 && Object.keys(filterPresets).length >= 150);
  for (const table of [effectPresets, filterPresets, backgrounds]) {
    const names = Object.values(table).map(({ name }) => name);
    assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), []);
    for (const [id, { name, detail, group }] of Object.entries(table)) assert.ok(name.length <= 26 && detail.length <= 80 && group, id);
  }
  const grades = Object.entries(filterPresets).filter(([, { grade }]) => grade);
  assert.ok(grades.length > 50);
  for (const [id, { grade }] of grades) assert.deepEqual(cleanGrade(grade), grade, id);
});

test('a filter with a grade of its own follows its strength', () => {
  const at = (intensity) => layerLook({ track: { kind: 'filter' }, clip: { preset: 'streetLamps', in: 0, out: 2, intensity }, start: 0, end: 2 }, 1);
  assert.equal(at(0.5).amount, 0.5);
  assert.deepEqual(at(1).grade, filterPresets.streetLamps.grade);
  assert.equal(at(0), null);
});

test('backgrounds are stored by a short name, and a project keeps them', () => {
  const count = (name) => Object.values(backgrounds).filter(({ group }) => group === name).length;
  assert.ok(count('Gradients') >= 24 && count('Patterns') >= 24 && movingBackgrounds.length >= 10 && Object.keys(blurredBackgrounds).length === 3);
  assert.deepEqual([...drawnBackgrounds, ...Object.keys(blurredBackgrounds)].sort(), Object.keys(backgrounds).sort());
  for (const id of Object.keys(backgrounds)) assert.equal(validatedProject(project({ background: id })).canvas.background, id);
  assert.equal(validatedProject(project({ background: '#FFCC00' })).canvas.background, '#ffcc00');
  for (const wrong of ['toString', 'nothing', 3, null, '#fff']) { assert.equal(validBackground(wrong), false); assert.equal(validatedProject(project({ background: wrong })).canvas.background, '#000000'); }
  assert.equal(applyEdits(project(), new Map(), [{ do: 'set_canvas', background: 'starTiles' }]).project.canvas.background, 'starTiles');
  assert.throws(() => applyEdits(project(), new Map(), [{ do: 'set_canvas', background: 'tiles' }]), /find_looks/);
});

test('the AI finds looks by words, and its guide stays short', () => {
  assert.ok(findLooks({ words: 'rainy', kind: 'effects' }).looks.effects.rain);
  assert.match(findLooks({ words: 'hearts' }).looks.backgrounds.risingHearts, /^Rising hearts: .*\(Moving\)$/);
  assert.deepEqual(Object.keys(findLooks({ group: 'Sea' }).looks), ['filters']);
  assert.equal(Object.values(findLooks({ words: 'light', limit: 5 }).looks).flatMap(Object.keys).length, 5);
  assert.equal(findLooks({ words: 'xyzzy' }).found, 0);
  assert.deepEqual(Object.keys(findLooks({}).groups), [...lookKinds]);
  assert.throws(() => findLooks({ kind: 'songs' }), /kind must be one of/);
  assert.throws(() => findLooks({ kind: 'filters', group: 'Songs' }), /It has: Yours, Bright/);
  // Any search answers with less than a page.
  for (const kind of lookKinds) assert.ok(JSON.stringify(findLooks({ kind, words: 'light color' })).length < 4000, kind);
  const list = catalog();
  for (const kind of ['effects', 'filters', 'backgrounds']) assert.ok(JSON.stringify(list[kind]).length < 2200, kind);
  assert.ok(tools.some(({ name }) => name === 'find_looks'));
  const layer = (preset) => applyEdits(project(), new Map(), [{ do: 'add_filter', preset, start: 0, end: 1 }]);
  assert.throws(() => layer('deepSea'), (error) => /deepBlue/.test(error.message) && error.message.length < 300);
});

test('the AI finds stickers, marks, sounds and voices by words and puts them in', () => {
  const first = (kind, words) => Object.keys(findLooks({ kind, words }).looks[kind] ?? {}).slice(0, 4);
  assert.ok(first('stickers', 'fire').includes('moving-🔥'));
  assert.ok(first('stickers', 'countdown').includes('moving-count-three'));
  assert.ok(first('drawn_stickers', 'price tag').includes('priceTag'));
  assert.ok(first('sounds', 'door creak').includes('door-creak'));
  assert.deepEqual([first('voice_effects', 'church')[0], first('voice_effects', 'octave')[0]], ['church', 'below']);
  assert.match(findLooks({ kind: 'stickers', words: 'ramadan' }).looks.stickers['moving-🏮'], /Ramadan and Eid/);
  // The text that the AI reads every time had 22,945 letters of lists in version 1.33.0.
  assert.ok(JSON.stringify(catalog(), null, 1).length < 22945 + 1000);
  const added = (edit) => applyEdits(project(), new Map(), [{ do: 'add_text', start: 1, ...edit }]).project.tracks.flatMap(({ clips }) => clips)[0];
  const count = added({ sticker: 'moving-count-five', look: { x: 20 } });
  assert.deepEqual([count.text, count.out, count.count.from, count.appearance.layout.x, count.appearance.loop.kind], ['0', 5, 5, 20, 'beatZoom']);
  const fire = added({ sticker: 'moving-🔥', end: 2 });
  assert.deepEqual([fire.text, fire.out], ['🔥', 1]);
  assert.ok(fire.appearance.loop && !fire.count);
  assert.throws(() => added({ sticker: 'moving-fires' }), /find_looks with kind "stickers"/);
  assert.throws(() => applyEdits(project(), new Map(), [{ do: 'add_sound', sound: 'creaky-door', start: 0 }]), (error) => /door-creak/.test(error.message) && error.message.length < 300);
});

// Runs the hidden app twice at the same time, each with its share of the groups.
async function measured(...jobs) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const answers = await Promise.all(jobs.map(async (words) => {
    const { stdout } = await promisify(execFile)(process.execPath, ['scripts/look.cjs', 'scripts/check-looks.cjs', ...words, 'seconds=280', 'size=1280x720'], { cwd: root, env, windowsHide: true, maxBuffer: 1e8 });
    return JSON.parse(stdout.split('\n').find((line) => line.startsWith('LOOKS ')).slice(6));
  }));
  return { results: Object.entries(Object.assign({}, ...answers.map(({ results }) => results))), close: answers.flatMap(({ close }) => close) };
}

function judge({ results, close }, { apart, changes }) {
  const wrong = [];
  const slowest = Math.max(...results.filter(([, { fresh }]) => !fresh).map(([, { time }]) => time));
  for (const [id, { error, again, off = 0, around = 0, sizes, time, moves, fresh, changes: change }] of results) {
    if (error) wrong.push(`${id} failed: ${error}`);
    if (again !== 0) wrong.push(`${id} is another picture the second time: ${again}`);
    if (off !== 0) wrong.push(`${id} still shows at strength 0: ${off}`);
    // Zoom moves the camera, and that may fill the frame.
    if (around > 3 && !moves && id !== 'zoom') wrong.push(`${id} draws beside a small picture: ${around}`);
    if (!(sizes < 1.5)) wrong.push(`${id} looks different in 4K: ${sizes}`);
    if (fresh && !(change > changes)) wrong.push(`${id} hardly shows: ${change}`);
    // Generous, because the computer may be busy with something else.
    if (fresh && time > slowest * 3 + 30) wrong.push(`${id} is slow: ${time} ms, and the slowest older one takes ${slowest}`);
  }
  for (const [difference, one, other] of close) if (difference < apart) wrong.push(`${one} and ${other} look alike: ${difference}`);
  assert.deepEqual(wrong, []);
}

test('every effect draws what it should: exact, the same in every size, and unlike the others in its group', { timeout: 300000 }, async () => {
  const measures = await measured(['part=0,2'], ['part=1,2']);
  assert.equal(measures.results.length, Object.keys(effectPresets).length);
  judge(measures, { apart: 18, changes: 15 });
});

test('every filter and background draws what it should', { timeout: 300000 }, async () => {
  const filters = await measured(['type=filters', 'part=0,2'], ['type=filters', 'part=1,2']);
  const others = await measured(['type=backgrounds']);
  assert.equal(filters.results.length + others.results.length, Object.keys(filterPresets).length - 1 + Object.keys(backgrounds).length);
  judge(filters, { apart: 18, changes: 25 });
  judge(others, { apart: 18, changes: 25 });
});

test('a background and a filter with its own grade arrive in the finished file', async (t) => {
  const f = await fixtures(t);
  await f.create('grey', 'png', ['-f', 'lavfi', '-i', 'color=0x505050:s=80x48', '-frames:v', '1']);
  const [wide, high] = [160, 96];
  const clip = { id: 'c1', assetId: 'grey', in: 0, out: 1, volume: 1, transform: { x: 0, y: 0, scale: 0.5, tall: 1, angle: 0, opacity: 1, fit: 'fit', left: 0, top: 0, right: 0, bottom: 0 } };
  const tracks = [{ id: 'main', kind: 'video', clips: [clip] }];
  const filter = { id: 'l', kind: 'filter', clips: [{ id: 'f1', start: 0, in: 0, out: 1, preset: 'club', intensity: 1 }] };
  const canvas = { mode: 'custom', width: wide, height: high };
  const files = await f.exports([{ canvas: { ...canvas, background: 'blueStudio' }, tracks }, { canvas: { ...canvas, background: 'slidingStripes' }, tracks }, { canvas: { ...canvas, background: 'blueStudio' }, tracks: [filter, ...tracks] }]);
  const [still, moving, graded] = await Promise.all(files.map((file) => encode(['-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'])));
  const size = wide * high * 3;
  const apart = (data, one, other) => { let sum = 0; for (let at = 0; at < size; at++) sum += Math.abs(data[one * size + at] - data[other * size + at]); return sum / size; };
  const corner = [...still.subarray(6 * wide * 3 + 18, 6 * wide * 3 + 21)];
  assert.ok(corner[2] > corner[0] + 30, `blue in the corner: ${corner}`);
  assert.ok(apart(still, 0, 20) < 1.5 && apart(moving, 0, 20) > 5, `${apart(still, 0, 20)} ${apart(moving, 0, 20)}`);
  // Violet dark: the grey picture in the middle gets more red and blue than green.
  const at = (high / 2 * wide + wide / 2) * 3;
  assert.ok(Math.min(graded[at], graded[at + 2]) > graded[at + 1] + 12, `${[...graded.subarray(at, at + 3)]}`);
});
