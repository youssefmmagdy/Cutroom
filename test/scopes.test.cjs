const assert = require('node:assert/strict');
const { test } = require('node:test');
const { colorPlace, skinBand, skinLean, skinLine } = require('../src/renderer/scopes.js');

const picture = (...parts) => Uint8ClampedArray.from(parts.flatMap(([color, count]) => Array.from({ length: count }, () => [...color, 255]).flat()));

test('skin of every shade lies on the skin line of the color scope', () => {
  // The two skin patches of the usual color chart, and skin from light to very dark as cameras see it.
  for (const color of [[115, 82, 68], [194, 150, 130], [240, 200, 176], [232, 184, 154], [212, 164, 132], [176, 112, 80], [106, 68, 50], [92, 58, 40], [74, 44, 32]]) {
    const { x, y } = colorPlace(...color);
    const off = Math.atan2(y, -x) * 180 / Math.PI - skinLine;
    assert.ok(off >= skinBand[0] && off <= skinBand[1], `${color}: ${off}`);
  }
});

test('the color scope says which way skin leans and leaves everything else out', () => {
  const green = [[60, 160, 60], 50];
  const gray = [[128, 128, 128], 30];
  const well = skinLean(picture([[194, 150, 130], 20], green, gray), 100, 1);
  assert.ok(Math.abs(well.share - 0.2) < 0.001 && Math.abs(well.lean) < 2);
  assert.ok(skinLean(picture([[200, 145, 145], 20], green, gray), 100, 1).lean > skinBand[1]);
  assert.ok(skinLean(picture([[200, 165, 115], 20], green, gray), 100, 1).lean < skinBand[0]);
  assert.equal(skinLean(picture(green, gray, [[220, 20, 20], 20]), 100, 1).share, 0);
});
