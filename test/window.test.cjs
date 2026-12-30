// The timeline and the preview in the real window, off-screen and muted. Each check can also be run alone, see scripts/look.cjs.
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const checked = (name, ...options) => new Promise((resolve) => {
  const child = spawn(process.execPath, ['scripts/look.cjs', `scripts/${name}.cjs`, 'seconds=240', ...options], { cwd: root, windowsHide: true });
  let words = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (part) => { words += part; });
  child.on('exit', (code) => resolve({ code, words }));
});
const passes = async (...check) => { const { code, words } = await checked(...check); assert.equal(code, 0, words); };

test('the timeline works for clips that are out of view, and few of 480 are in the page', () => passes('check-timeline'));
test('every tool on the timeline works far from the start and is one step of undo', () => passes('check-timeline-tools'));
test('layouts and templates only add or move, are one step of undo, and look the same when saved', () => passes('check-layouts'));
test('the preview quality is full again after stopping, keeps the strength of looks and never changes an export', () => passes('check-quality'));
test('the voices of a clip have headings, search and stars, and a chosen one is one step of undo', () => passes('check-voices', 'size=1280x720'));
test('stickers and drawn marks go from their lists into a project, by click and by hand, and one undo takes them back', () => passes('check-library', 'size=1280x720'));
