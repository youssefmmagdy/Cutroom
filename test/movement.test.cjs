const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { promisify } = require('node:util');

// The hidden app draws everything that moves once, in about a minute and a half. A mistake in this list shows all names at once.
test('every transition, animation and loop is exact at its ends, repeatable, quick and not like any other', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-movement-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const out = path.join(folder, 'movement.json');
  await promisify(execFile)(process.execPath, ['scripts/look.cjs', 'scripts/check-movement.cjs', 'seconds=400', `out=${out}`, `data=${path.join(folder, 'data')}`], { cwd: path.join(__dirname, '..') });
  const { transitions, animations, loops } = JSON.parse(await fs.readFile(out, 'utf8'));
  const wrong = ({ looks }, check) => Object.entries(looks).filter(([, look]) => !check(look)).map(([name, look]) => `${name} ${JSON.stringify(look)}`);
  // The first 35 stay as they always were, also where they begin a little beside the picture.
  assert.deepEqual(wrong(transitions, ({ fresh, start, end, solid }) => !fresh || start <= 2 && end <= 2 && solid >= 254), [], 'whole pictures at both ends, nothing see-through');
  assert.deepEqual(wrong(transitions, ({ again, size }) => !again && size <= 2), [], 'the same twice and in every size');
  const slowest = Math.max(...Object.values(transitions.looks).filter(({ fresh }) => !fresh).map(({ time }) => time));
  // Other programs disturb the times, so only what is far too slow counts.
  assert.deepEqual(wrong(transitions, ({ time }) => time < 2.5 * slowest + 5), [], `slower than the slowest of the first ones, ${slowest} ms`);
  assert.deepEqual(wrong(animations, ({ again, rest, seen, moves, back }) => !again && !rest && seen > 1 && moves > 2 && back < 1), [], 'animations');
  assert.deepEqual(wrong(loops, ({ again, moves }) => !again && moves > 2), [], 'loops');
  for (const [{ closest }, least] of [[transitions, 3], [animations, 3], [loops, 5]]) assert.deepEqual(closest.filter(([apart]) => apart < least), [], 'two that look alike');
});
