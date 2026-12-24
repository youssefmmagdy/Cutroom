const test = require('node:test');
const assert = require('node:assert/strict');
const { continues, mustJump, rollIn } = require('../src/renderer/project-model.js');

const half = (start, from, to, extra) => ({ start, end: start + (to - from) / (extra?.speed ?? 1), clip: { assetId: 'a', in: from, out: to, ...extra } });

test('one player goes on through both halves of a split, and only then', () => {
  const left = half(0, 0, 4);
  assert.ok(continues(left, half(4, 4, 9)));
  assert.ok(!continues(half(4, 4, 9), left), 'the wrong way round');
  assert.ok(!continues(left, half(4, 5, 9)), 'a piece was removed');
  assert.ok(!continues(left, half(5, 4, 9)), 'there is a gap');
  assert.ok(!continues(left, half(4, 4, 9, { speed: 2 })), 'the speed changes');
  assert.ok(!continues(left, half(4, 4, 9, { assetId: 'b' })), 'other footage');
  assert.ok(!continues(left, half(4, 4, 9, { freeze: 4 })), 'a still picture');
});

test('the next clip starts early only as far as its footage reaches', () => {
  assert.equal(rollIn(half(4, 5, 9)), 0.4);
  assert.equal(rollIn(half(4, 0, 9)), 0);
  assert.equal(rollIn(half(4, 0.4, 9, { speed: 2 })), 0.2);
  assert.equal(rollIn(half(4, 5, 9, { freeze: 5 })), 0);
});

test('a jump under way is not started over during playback', () => {
  assert.ok(mustJump({ currentTime: 1, seeking: false }, 1.3, 0.12, true));
  assert.ok(!mustJump({ currentTime: 1, seeking: true }, 1.3, 0.12, true));
  assert.ok(mustJump({ currentTime: 1, seeking: true }, 3, 0.12, true));
  assert.ok(mustJump({ currentTime: 1, seeking: true }, 1.3, 0.002, false));
});
