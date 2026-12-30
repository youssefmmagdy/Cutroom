const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');
const { placeFor } = require('../src/main/second-screen.cjs');

const display = (id, x, width = 1920, height = 1080) => ({ id, bounds: { x, y: 0, width, height }, workArea: { x, y: 0, width, height: height - 40 } });
const [first, second, third] = [display(1, 0), display(2, 1920, 2560, 1440), display(3, 4480)];
const size = { width: 360, height: 640 };

test('the picture fills another display, the one from the last time first', () => {
  assert.deepEqual(placeFor({}, [first, second], first, size), { full: true, display: 2, bounds: second.bounds });
  assert.deepEqual(placeFor({ display: 3 }, [first, second, third], first, size), { full: true, display: 3, bounds: third.bounds });
  // The editor itself moved to that display.
  assert.equal(placeFor({ display: 2, full: true }, [first, second], second, size).display, 1);
});

test('with one display, or when it was chosen, the window is free and never out of reach', () => {
  assert.deepEqual(placeFor({}, [first], first, size), { full: false, display: 1, bounds: { x: 1540, y: 60, ...size } });
  const bounds = { x: 2000, y: 100, width: 500, height: 300 };
  assert.deepEqual(placeFor({ full: false, display: 2, bounds }, [first, second], first, size), { full: false, display: 2, bounds });
  // That display is gone.
  assert.deepEqual(placeFor({ full: false, display: 2, bounds }, [first], first, size).bounds, { x: 1540, y: 60, ...size });
  assert.deepEqual(placeFor({ full: false, bounds: 'broken' }, [first], first, { width: 9000, height: 9000 }).bounds, { x: 20, y: 60, width: 1880, height: 960 });
});

test('in the real window it shows the same picture, is not behind, and closes again', async () => {
  const { code, words } = await new Promise((resolve) => {
    const child = spawn(process.execPath, ['scripts/look.cjs', 'scripts/check-second-screen.cjs', 'seconds=90'], { cwd: path.join(__dirname, '..'), windowsHide: true });
    let words = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (piece) => { words += piece; });
    child.on('exit', (code) => resolve({ code, words }));
  });
  assert.equal(code, 0, words);
});
