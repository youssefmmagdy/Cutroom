const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { bestMoment, busyPart, createOwnPresets } = require('../src/main/own-presets.cjs');
const { legacyTracks, placePicture } = require('../src/renderer/project-model.js');

const title = (id, start, length, text = 'Hello') => ({ id, start, in: 0, out: length, text, preset: 'hook' });
const project = (titles, more = {}) => ({ name: 'Preset', items: [], captions: [], transitions: [], tracks: [{ id: 'f1', kind: 'title', name: 'Titles', clips: titles }, ...legacyTracks([])], ...more });

test('Own presets are saved, listed, renamed, opened and deleted', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-presets-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const drawn = [];
  const store = createOwnPresets({ folder: path.join(folder, 'own'),
    write: (wanted, file) => fs.writeFile(file, JSON.stringify({ app: 'cutroom', project: wanted, sources: [] })),
    read: async (file) => ({ project: JSON.parse(await fs.readFile(file, 'utf8')).project, registry: new Map() }),
    draw: async (wanted, time, file) => { drawn.push(time); await fs.writeFile(file, 'picture'); } });
  assert.deepEqual(await store.list(), []);
  const first = await store.save('  My   title ', project([title('a1', 0, 4)]));
  await new Promise((resolve) => { setTimeout(resolve, 5); });
  const second = await store.save('Words', project([], { captions: [{ id: 'c1', start: 0, end: 2, text: 'مرحبا' }] }));
  assert.equal(drawn.length, 1, 'captions alone have no length of their own to draw');
  const [words, own] = await store.list();
  assert.deepEqual([words.id, words.kind, words.text, words.picture, words.length, words.count], [second, 'caption', 'مرحبا', null, 2, 1]);
  assert.deepEqual([own.id, own.name, own.kind, own.picture, own.length], [first, 'My title', 'picture', `cutroom://presets/${first}`, 4]);
  await store.rename(first, 'Other');
  assert.equal((await store.open(first)).project.name, 'Other');
  await assert.rejects(store.rename(first, '   '), /name/);
  await assert.rejects(store.save('x'.repeat(61), project([title('a1', 0, 4)])), /60/);
  for (const bad of ['../../secret', '', undefined, 'abc']) await assert.rejects(async () => store.open(bad), /not there/);
  await store.remove(first);
  await assert.rejects(store.open(first), /not there/);
  assert.deepEqual((await store.list()).map(({ id }) => id), [second]);
  // A damaged file does not hide the others.
  await fs.writeFile(path.join(folder, 'own', `${second.slice(0, 8)}-00000000.json`), '{');
  assert.equal((await store.list()).length, 1);
});

test('The picture of a preset shows the moment and the part with the most in it', () => {
  assert.ok(Math.abs(bestMoment(project([title('a1', 0, 4)])) - 2) < 0.01);
  const time = bestMoment(project([title('a1', 0, 3), title('a2', 6, 4), title('a3', 6, 4)]));
  assert.ok(time > 6 && time < 10);
  assert.equal(bestMoment({ ...project([]), tracks: [...legacyTracks([])] }), undefined);
  const picture = (width, height, box) => {
    const pixels = new Uint8Array(width * height * 4);
    if (box) for (let y = box.y; y < box.y + box.height; y++) for (let x = box.x; x < box.x + box.width; x++) pixels.fill(255, (y * width + x) * 4, (y * width + x) * 4 + 4);
    return busyPart(pixels, { width, height });
  };
  const part = picture(200, 400, { x: 60, y: 300, width: 80, height: 20 });
  assert.ok(part.x <= 60 && part.x + part.width >= 140 && part.y <= 300 && part.y + part.height >= 320 && part.height < 120, JSON.stringify(part));
  // At an edge it stays inside the picture.
  const low = picture(200, 400, { x: 0, y: 380, width: 40, height: 20 });
  assert.ok(low.x === 0 && low.y + low.height === 400);
  assert.equal(picture(200, 400, { x: 10, y: 10, width: 180, height: 380 }), undefined);
  assert.equal(picture(200, 400), undefined);
});

test('A turned picture still fills its place', () => {
  const film = { width: 1920, height: 1080 };
  // How much of the frame the turned and cropped picture covers, in both directions.
  const covers = (place, [width, height], angle) => {
    const made = placePicture(place, film, width, height, undefined, angle);
    const [w, h] = [film.width * (1 - made.left - made.right), film.height * (1 - made.top - made.bottom)];
    const factor = Math.min(width / w, height / h) * made.scale;
    const [cos, sin] = [Math.abs(Math.cos(angle * Math.PI / 180)), Math.abs(Math.sin(angle * Math.PI / 180))];
    // The frame as the picture sees it.
    return [w * factor / (width * cos + height * sin), h * factor / (width * sin + height * cos)].map((value) => Math.round(value * 1000) / 1000);
  };
  for (const size of [[1920, 1080], [1080, 1920], [1080, 1080]]) for (const angle of [0, 90, -90, 180, 270, 3, -12]) assert.deepEqual(covers('full', size, angle), [1, 1], `${size} ${angle}`);
  assert.deepEqual(placePicture('full', film, 1080, 1920, undefined, 0), placePicture('full', film, 1080, 1920));
});
