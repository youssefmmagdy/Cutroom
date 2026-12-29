const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { execFile, spawn, stopHelpers, tidyTemporary } = require('../src/main/helpers.cjs');

test('only the old left-overs of Cutroom go', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'helpers-test-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const names = ['cutroom-export-aB3dE6', 'cutroom-sound-123456', 'cutroom-export-new123', 'cutroom-export-my-video', 'other-export-aB3dE6'];
  for (const name of names) { await fs.mkdir(path.join(folder, name)); await fs.writeFile(path.join(folder, name, 'part.mp4'), 'x'); }
  await fs.writeFile(path.join(folder, 'cutroom-export-aFile1'), 'x');
  const old = new Date(Date.now() - 48 * 3600e3);
  for (const name of [...names.filter((name) => !name.includes('new123')), 'cutroom-export-aFile1']) await fs.utimes(path.join(folder, name), old, old);
  await tidyTemporary(folder);
  assert.deepEqual((await fs.readdir(folder)).sort(), ['cutroom-export-aFile1', 'cutroom-export-my-video', 'cutroom-export-new123', 'other-export-aB3dE6']);
  await tidyTemporary(path.join(folder, 'not there'));
});

test('closing stops every helper and starts no new one', async () => {
  const wait = ['-e', 'setInterval(() => {}, 1000)'];
  const first = spawn(process.execPath, wait);
  const second = execFile(process.execPath, wait, () => {});
  const missing = spawn(path.join(os.tmpdir(), 'no such program'));
  missing.on('error', () => {});
  await stopHelpers();
  for (const child of [first, second]) assert.ok(child.exitCode !== null || child.signalCode !== null);
  assert.throws(() => spawn(process.execPath, wait), /closing/);
});
