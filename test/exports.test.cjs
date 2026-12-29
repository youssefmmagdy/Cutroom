const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createExports } = require('../src/main/exports.cjs');

const later = () => { let end; const promise = new Promise((resolve, reject) => { end = { resolve, reject }; }); return { promise, ...end }; };
const tick = () => new Promise((resolve) => setImmediate(resolve));

test('exports run one after another and keep the project they started with', async () => {
  const runs = [];
  const queue = createExports({ write: (job) => { const work = later(); runs.push({ job, ...work }); return work.promise; } });
  const first = queue.add('C:\\out\\one.mp4', { project: 'a' });
  const second = queue.add('C:\\out\\two.mp4', { project: 'b' });
  assert.throws(() => queue.add('c:\\OUT\\one.mp4', {}), /on the list already/);
  await tick();
  assert.deepEqual([runs.length, runs[0].job.project, queue.busy], [1, 'a', true]);
  runs[0].job.advance(0.5);
  runs[0].job.advance(0.4); // It never goes back.
  assert.deepEqual(queue.list().map(({ name, state, fraction }) => [name, state, fraction]), [['one.mp4', 'running', 0.5], ['two.mp4', 'waiting', 0]]);
  runs[0].resolve();
  await first.work;
  await tick();
  assert.equal(runs[1].job.project, 'b');
  runs[1].reject(new Error('The disk is full.\nmore'));
  await assert.rejects(second.work, /disk is full/);
  assert.deepEqual(queue.list().map(({ state, error }) => [state, error]), [['done', undefined], ['failed', 'The disk is full.']]);
  assert.equal(queue.busy, false);
  queue.clear();
  assert.deepEqual(queue.list(), []);
});

test('a stopped export leaves the list, and the next one goes on', async () => {
  const names = [];
  let open;
  const queue = createExports({ ready: () => new Promise((resolve) => { open = resolve; }), write: ({ file, signal }) => new Promise((resolve, reject) => {
    names.push(file);
    if (file.includes('three')) resolve(); else signal.addEventListener('abort', () => reject(new Error('Operation cancelled.')), { once: true });
  }) });
  const jobs = ['one', 'two', 'three'].map((name) => queue.add(`C:\\${name}.mp4`, {}));
  const ends = Promise.allSettled(jobs.map(({ work }) => work));
  queue.cancel(jobs[1].id);
  assert.deepEqual(queue.list().map(({ name }) => name), ['one.mp4', 'three.mp4']);
  await tick();
  assert.equal(names.length, 0); // Captions are still being made.
  open();
  await tick();
  queue.cancel(jobs[0].id);
  for (let turn = 0; turn < 5; turn++) { await tick(); open(); }
  assert.deepEqual((await ends).map(({ status }) => status), ['rejected', 'rejected', 'fulfilled']);
  assert.deepEqual(names, ['C:\\one.mp4', 'C:\\three.mp4']);
  assert.deepEqual(queue.list().map(({ name, state }) => [name, state]), [['three.mp4', 'done']]);
});

test('trouble with the file is told in plain words', async () => {
  const problem = (code, message) => Object.assign(new Error(message), code && { code });
  const told = async (error) => { const queue = createExports({ write: async () => { throw error; } }); await queue.add('C:\\out\\one.mp4', {}).work.catch(() => {}); return queue.list()[0].error; };
  assert.match(await told(problem('EBUSY', "EBUSY: resource busy or locked, rename 'a' -> 'b'")), /did not let Cutroom write “one\.mp4”/);
  assert.match(await told(problem(undefined, 'av_interleaved_write_frame(): No space left on device')), /^The disk is full/);
  assert.equal(await told(problem(undefined, 'There is no sound in this part of the timeline.')), 'There is no sound in this part of the timeline.');
});

test('stopping everything ends after the unfinished files are tidied away', async () => {
  let tidied = false;
  const queue = createExports({ write: ({ signal }) => new Promise((resolve, reject) => { signal.addEventListener('abort', () => setTimeout(() => { tidied = true; reject(new Error('stopped')); }, 30)); }) });
  for (const name of ['one', 'two']) queue.add('C:\\out\\' + name + '.mp4', {}).work.catch(() => {});
  await tick();
  await queue.stop();
  assert.deepEqual([tidied, queue.list(), queue.busy], [true, [], false]);
});
