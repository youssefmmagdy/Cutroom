const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createReferences } = require('../src/main/references.cjs');

test('reference pictures are kept with a name, renamed and deleted, and a broken one does no harm', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-references-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const store = createReferences({ folder: path.join(folder, 'kept'), draw: (project, time, file) => fs.writeFile(file, `${project.name} ${time}`) });
  assert.deepEqual(await store.list(), []);
  const one = await store.save('  Golden \n hour ', { name: 'a' }, 2);
  await new Promise((done) => setTimeout(done, 5));
  const two = await store.save('Night', { name: 'b' }, 3);
  assert.deepEqual((await store.list()).map(({ id, name }) => [id, name]), [[two, 'Night'], [one, 'Golden hour']]);
  assert.equal(await fs.readFile(store.pictureOf(one), 'utf8'), 'a 2');
  await store.rename(one, 'Evening');
  await assert.rejects(store.save(' ', {}, 0), /name/);
  await assert.rejects(store.rename('zzzzzzzz-00000000', 'x'), /not there/);
  assert.throws(() => store.pictureOf('../../secret'), /not there/);
  await fs.writeFile(path.join(folder, 'kept', `${two}.json`), 'broken');
  assert.deepEqual((await store.list()).map(({ name }) => name), ['Evening']);
  await store.remove(one);
  assert.deepEqual(await store.list(), []);
  // A picture that could not be drawn leaves nothing behind.
  const failing = createReferences({ folder: path.join(folder, 'none'), draw: async () => { throw new Error('No picture.'); } });
  await assert.rejects(failing.save('x', {}, 0), /No picture/);
  assert.deepEqual(await fs.readdir(path.join(folder, 'none')), []);
});
