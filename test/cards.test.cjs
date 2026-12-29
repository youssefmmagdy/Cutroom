// The cards of the library: the sea under them, and what they do under the pointer in the hidden app.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { ffmpeg, run } = require('../src/main/media.cjs');
const { loop, seaPicture } = require('../src/main/sea-pictures.cjs');
const { closerEffects, effectMoments, transitionMoments } = require('../src/renderer/card-moments.js');
const { effectPresets, transitionKinds } = require('../src/renderer/preset-library.js');

const root = path.resolve(__dirname, '..');
const sample = path.join(root, 'assets/sample');

test('the sea of the cards is one of the files that come with Cutroom, and its loop has no jump', async (t) => {
  const cache = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-sea-'));
  t.after(() => fs.rm(cache, { recursive: true, force: true }));
  for (const wrong of ['', 'other.jpg', '../surf.jpg', 'surf.mp4', 'constructor.jpg', 'surf-loop.jpg/..']) assert.equal(await seaPicture(wrong, sample, cache), null, wrong);
  assert.equal(await seaPicture('surf.jpg', sample, cache), path.join(sample, 'surf.jpg'));
  await Promise.all(['headland', 'surf'].map(async (name) => {
    // Two cards may ask at the same time.
    const [file, same] = await Promise.all([seaPicture(`${name}-loop.jpg`, sample, cache), seaPicture(`${name}-loop.jpg`, sample, cache)]);
    assert.equal(file, same);
    const [w, h, count] = [84, 52, loop.across * loop.down];
    const bytes = await run(ffmpeg, ['-v', 'error', '-i', file, '-vf', `untile=${loop.across}x${loop.down},scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
    assert.equal(bytes.length, w * h * count);
    const step = (one, other) => { let sum = 0; for (let at = 0; at < w * h; at++) sum += Math.abs(bytes[one * w * h + at] - bytes[other * w * h + at]); return sum / (w * h); };
    const steps = Array.from({ length: count }, (_, index) => step(index, (index + 1) % count));
    assert.ok(Math.min(...steps) > 0.3, `the sea of ${name} stands still: ${Math.min(...steps)}`);
    assert.ok(steps.at(-1) < 1.6 * Math.max(...steps.slice(0, -1)), `${name} jumps at its end: ${steps.at(-1)}`);
  }));
  assert.deepEqual((await fs.readdir(cache)).sort(), ['sea-headland-1.jpg', 'sea-surf-1.jpg']);
});

test('the special moments of resting cards belong to looks that exist', () => {
  for (const id of Object.keys(transitionMoments)) assert.ok(transitionKinds[id], id);
  for (const id of Object.keys({ ...effectMoments, ...closerEffects })) assert.ok(effectPresets[id], id);
  for (const moment of Object.values({ ...transitionMoments, ...effectMoments })) assert.ok(moment > 0 && moment < 1);
});

test('cards show their look, play under the pointer and with the keyboard, rest afterwards, and keep the chosen picture', { timeout: 200000 }, async () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const { stdout } = await promisify(execFile)(process.execPath, ['scripts/look.cjs', 'scripts/check-cards.cjs', 'only=results', 'seconds=180', 'size=1280x720'], { cwd: root, env, windowsHide: true, maxBuffer: 1e8 });
  const { choice, ...tabs } = JSON.parse(stdout.split('\n').find((line) => line.startsWith('CARDS results ')).slice(14));
  assert.ok(tabs.filters.plain > 3, `the filter hardly changes the photo: ${tabs.filters.plain}`);
  assert.equal(tabs.filters.over, 0, 'a filter comes over the picture once');
  for (const [type, { cards, drawn, far, moves, back, still, keyboard, comesAndGoes }] of Object.entries(tabs)) {
    assert.ok(cards >= 150 && drawn < 40 && far === 0, `${type}: ${drawn} of ${cards} cards are drawn`);
    assert.ok(moves.filter((change) => change > 0.3).length >= 3, `${type} hardly moves: ${moves}`);
    assert.deepEqual([back, still], [0, 0], `${type} does not come to rest`);
    assert.ok(keyboard > 0.3, `${type} does not play with the keyboard`);
    assert.ok(comesAndGoes, type);
  }
  assert.ok(choice.changes > 3, 'the own video looks like the sea');
  assert.deepEqual(choice.kept, ['true', 'false', 'mine']);
});
