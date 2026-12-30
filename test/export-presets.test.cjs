const assert = require('node:assert/strict');
const { test } = require('node:test');
const { about, cleanSettings, createPresetStore, fileNames, readyPresets } = require('../src/renderer/export-presets.js');
const { captionWays, endingOf, exportKinds, flavorOf } = require('../src/renderer/export-kinds.js');
const { tools } = require('../src/main/claude-protocol.cjs');

const storage = () => { const kept = new Map(); return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), kept }; };

test('own presets are saved, changed, renamed and removed', () => {
  const place = storage();
  const store = createPresetStore(place);
  assert.deepEqual([store.list(), store.last], [[], undefined]);
  const id = store.save('  My   clips ', { format: 'mp4', size: '1080', quality: 'high', limit: 20, captions: 'track', review: ' ' });
  assert.deepEqual(store.find(id), { id, name: 'My clips', format: 'mp4', size: '1080', quality: 'high', limit: 20, captions: 'track', loudness: true });
  for (const name of ['', 'my CLIPS', 'TikTok']) assert.throws(() => store.save(name, {}), /name|already/);
  store.change(id, { format: 'prores', flavor: 'hq', limit: 20 });
  assert.deepEqual([store.find(id).flavor, store.find(id).limit, store.find(id).name], ['hq', undefined, 'My clips']);
  store.rename(id, 'Masters');
  // Another window of the same computer sees them.
  assert.equal(createPresetStore(place).find(id).name, 'Masters');
  store.last = { ...cleanSettings({ format: 'wav' }), preset: id };
  assert.deepEqual([createPresetStore(place).last.format, createPresetStore(place).last.preset], ['wav', id]);
  store.remove(id);
  assert.equal(store.find(id), undefined);
  place.setItem('export-presets', '{broken');
  assert.deepEqual(store.list(), []);
});

test('names, words and formats fit together', () => {
  assert.deepEqual(fileNames('Film', [{ name: 'TikTok' }, { name: 'tiktok' }]), ['Film - TikTok', 'Film - tiktok 2']);
  assert.equal(about(cleanSettings(readyPresets.send)), 'MP4, 1080p, up to 25 MB');
  assert.deepEqual(cleanSettings({ format: 'nothing', flavor: 'x', size: '9', limit: -1 }), { format: 'mp4', size: 'source', quality: 'standard', captions: 'burn', loudness: true });
  for (const format of Object.keys(exportKinds)) { const { ending, folder } = endingOf(format, flavorOf(format)); assert.ok(Boolean(ending) !== Boolean(folder), format); }
  assert.deepEqual(endingOf('clear', 'png'), { folder: 'pictures' });
  assert.equal(captionWays('clear', 'webm').includes('track'), false);
  // The AI chooses from the same list.
  const { kind } = tools.find(({ name }) => name === 'export_video').inputSchema.properties;
  for (const name of kind.enum) assert.ok(Object.hasOwn(exportKinds, name), name);
});

test('the AI exports the new kinds through its one tool', async () => {
  const { createActions } = require('../src/main/claude-actions.cjs');
  const os = require('node:os');
  const path = require('node:path');
  const asked = [];
  const project = { tracks: [{ id: 'main', kind: 'video', name: 'Main', clips: [] }], captions: [] };
  const call = createActions({ project: async () => ({ project, assets: new Map() }), media: () => new Map(), announce() {}, async exportMovie(_, file, options) { asked.push([path.basename(file), options]); } });
  const run = (options) => call('export_video', { file: path.join(os.tmpdir(), `cutroom-none-${options.name}`), ...options, name: undefined });
  await run({ name: 'a.mov', kind: 'prores', flavor: 'hq' });
  await run({ name: 'a.mp4', max_mb: 16, captions: 'track' });
  await run({ name: 'folder', kind: 'parts' });
  assert.deepEqual(asked.map(([, { format, flavor, limit, captions }]) => [format, flavor, limit, captions]), [['prores', 'hq', undefined, undefined], ['mp4', undefined, 16, 'track'], ['parts', undefined, undefined, undefined]]);
  for (const wrong of [{ name: 'a.mp4', kind: 'prores' }, { name: 'a.wav', max_mb: 5 }, { name: 'a.mov', kind: 'film' }]) await assert.rejects(run(wrong));
});
