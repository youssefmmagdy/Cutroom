const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { normalizeCaptionAppearance, textKey, textRuns, textState } = require('../src/renderer/caption-styles.js');
const { cleanCount, countedText, numbersIn, usualCount } = require('../src/renderer/counting.js');
const { evaluate, splitClip } = require('../src/renderer/project-model.js');

const at = (text, count, times, length = 4, more) => times.map((time) => countedText({ text, count, start: 10, end: 10 + length, ...more }, time));
const values = (text) => numbersIn(text).map(({ value }) => value);

test('numbers are found the way people write them', () => {
  assert.deepEqual(values('10,000 followers in 30 days'), [10000, 30]);
  assert.deepEqual(values('1.000.000 € or 12,5 % or 3.75 or 1,250.50'), [1000000, 12.5, 3.75, 1250.5]);
  assert.deepEqual(values('Ends in 01:30, or 1:02:03'), [90, 3723]);
  assert.deepEqual(values('from -5° to −12, 5-10, #7 and 007.'), [-5, -12, 5, 10, 7, 7]);
  assert.deepEqual(values('١٬٠٠٠ متابع، ٢٫٥ مليون، ۱۲'), [1000, 2.5, 12]);
  // A digit inside a name is not a number.
  assert.deepEqual(values('mp3 H2O B2B no digits'), []);
  assert.deepEqual(numbersIn('We are 25%.')[0], { from: 7, to: 9, value: 25, clock: 0, minus: '', pad: 1, decimals: 0, point: '', group: '', script: 0x30 });
});

test('a number counts to its value and keeps its way of writing', () => {
  const up = { from: 0, time: 2 };
  assert.deepEqual(at('10,000 fans', up, [0, 0.5, 1, 2, 3.9]), ['0 fans', '5,781 fans', '8,750 fans', '10,000 fans', '10,000 fans']);
  assert.deepEqual(at('2.50 €', { ...up, even: true }, [0, 1, 2]), ['0.00 €', '1.25 €', '2.50 €']);
  assert.deepEqual(at('No. 007', { from: 0, time: 7, even: true }, [0, 3.2, 7]), ['No. 000', 'No. 003', 'No. 007']);
  assert.deepEqual(at('$29 now', { from: 49, time: 2 }, [0, 0.1, 2]), ['$49 now', '$47 now', '$29 now']);
  assert.deepEqual(at('١٬٠٠٠ متابع', { from: 0, time: 2 }, [0, 1, 2]), ['٠ متابع', '٨٧٥ متابع', '١٬٠٠٠ متابع']);
  assert.deepEqual(at('-5°', { from: 3, time: 8, even: true }, [0, 2, 3, 5, 8]), ['3°', '1°', '0°', '-2°', '-5°']);
  assert.deepEqual(at('3 tips in 60 s', { from: 0, time: 6, even: true, which: 2 }, [0, 3, 6]), ['3 tips in 0 s', '3 tips in 30 s', '3 tips in 60 s']);
  // Without a number there is nothing to count.
  assert.deepEqual(at('Hello', up, [0, 1]), ['Hello', 'Hello']);
});

test('a countdown shows every second in full, and a clock keeps its pace when it is cut', () => {
  const down = { from: 3, time: 3, even: true };
  assert.deepEqual(at('0', down, [0, 0.99, 1, 1.99, 2, 2.99, 3], 3.5), ['3', '3', '2', '2', '1', '1', '0']);
  assert.deepEqual(at('00:00', { from: 90, time: 90, even: true }, [0, 1, 30, 89.5, 90], 95), ['01:30', '01:29', '01:00', '00:01', '00:00']);
  assert.deepEqual(at('1:02:03', { from: 0, time: 3723, even: true }, [0, 61, 3723], 4000), ['0:00:00', '0:01:01', '1:02:03']);
  assert.deepEqual(at('0', down, [0, 0.5, 1], 1.5, { in: 1.5 }), ['2', '1', '1']);
  // A shorter text still arrives at its number, and leaves a moment to read it.
  assert.deepEqual(at('100', { from: 0, time: 5 }, [0, 0.85, 0.99], 1), ['0', '100', '100']);
  assert.deepEqual([usualCount('100 clients', 4), usualCount('0', 5), usualCount('0:30', 30), usualCount('0:00', 10), usualCount('hello', 4)],
    [{ from: 0, time: 2 }, { from: 5, time: 5, even: true }, { from: 0, time: 30, even: true }, { from: 10, time: 10, even: true }, undefined]);
  const project = { tracks: [{ id: 'main', kind: 'video', clips: [] }, { id: 'aa', kind: 'title', clips: [{ id: 'bb', start: 1, in: 0, out: 6, text: '0', count: { from: 6, time: 6, even: true } }] }], transitions: [] };
  const split = splitClip(project, evaluate(project).entries[0], undefined, 3, 30).next;
  const [left, right] = evaluate(split).titles.sort((a, b) => a.start - b.start);
  assert.deepEqual([countedText(left, 1.5), countedText(right, 0), countedText(right, 1.5)], ['5', '4', '3']);
  project.tracks[1].clips[0] = { ...project.tracks[1].clips[0], text: '500', count: { from: 0, time: 3 } };
  const other = evaluate(splitClip(project, evaluate(project).entries[0], undefined, 2, 30).next).titles.sort((a, b) => a.start - b.start);
  assert.deepEqual([countedText(other[0], 0.99), other[1].count, other[1].text], ['500', undefined, '500']);
});

test('a counting text is drawn from its state, and is kept in the project', () => {
  const item = { id: 'a', start: 0, end: 4, text: '100 days', count: { from: 0, time: 2, even: true } };
  const look = normalizeCaptionAppearance({ animation: 'none' });
  const state = textState(item, look, 1);
  assert.equal(state.text, '50 days');
  assert.equal(textRuns(state.text, state, look.keywords).map(({ from, to }) => state.text.slice(from, to)).join(''), '50 days');
  assert.equal(textState(item, look, 2.5).text, undefined);
  assert.notEqual(textKey(state), textKey(textState(item, look, 1.1)));
  assert.equal(textKey(textState(item, look, 2.5)), textKey(textState({ ...item, count: undefined }, look, 2.5)));
  const typed = textState(item, normalizeCaptionAppearance({ animation: 'type' }), 0.1);
  assert.ok(typed.shown <= typed.text.length);
  assert.deepEqual([cleanCount({ from: 'x' }), cleanCount(null), cleanCount({ from: 1.23456, time: 0, even: 1, which: 1 }), cleanCount({ from: 5, time: 1e9, which: 3 })],
    [undefined, undefined, { from: 1.235, time: 0.1, even: true }, { from: 5, time: 36000, which: 3 }]);
  const project = (count) => ({ name: 'P', canvas: { mode: 'source' }, items: [], captions: [], transitions: [], tracks: [{ id: 'main', kind: 'video', name: 'Main', clips: [] },
    { id: 'aa', kind: 'title', name: 'T', clips: [{ id: 'bb', start: 0, in: 0, out: 4, text: '100', preset: 'hook', count }] }] });
  assert.deepEqual(validatedProject(project({ from: 0, time: 2, junk: 1 }), new Map()).tracks[1].clips[0].count, { from: 0, time: 2 });
  assert.equal('count' in validatedProject(project('many'), new Map()).tracks[1].clips[0], false);
});
