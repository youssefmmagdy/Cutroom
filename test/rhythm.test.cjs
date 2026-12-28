const assert = require('node:assert/strict');
const { test } = require('node:test');
const { cuesOf, inRhythm, rhythms } = require('../src/renderer/caption-rhythm.js');
const { normalizeCaptionAppearance, textState } = require('../src/renderer/caption-styles.js');
const { validatedProject } = require('../src/main/project-check.cjs');

function said(...parts) {
  const words = [];
  let at = 0;
  for (const part of parts) {
    if (typeof part === 'number') { at += part; continue; }
    for (const text of part.split(' ')) { words.push({ text, start: Math.round(at * 1000) / 1000, end: Math.round((at + 0.25) * 1000) / 1000 }); at += 0.3; }
  }
  return words;
}
const texts = (cues) => cues.map(({ text }) => text);
const check = (captions) => validatedProject({ name: 'P', canvas: { mode: 'source' }, items: [], tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [], locked: false, hidden: false, muted: false }], transitions: [], captions }, new Map());

test('lines stop where the sentence breathes', () => {
  const words = said('Today I want to show you three small tricks.', 0.2, 'The first one is easy, because you only need a phone and a window with some light.', 1, 'Okay.', 'Ready?');
  assert.deepEqual(texts(cuesOf(words, 'lines')), ['Today I want to show you three small tricks.', 'The first one is easy,', 'because you only need a phone and a window with some light.', 'Okay. Ready?']);
  for (const cue of cuesOf(words, 'short')) assert.ok(cue.text.length <= rhythms.short.letters, cue.text);
  // No line ends with a word that belongs to the next one.
  assert.ok(texts(cuesOf(words, 'short')).every((text) => !/ (and|because|with)$/.test(text)), texts(cuesOf(words, 'short')).join(' | '));
});

test('a few words or one word at a time follow the voice', () => {
  const words = said('Never film against the light, please. Turn around', 0.8, 'now');
  const few = texts(cuesOf(words, 'few'));
  assert.ok(few.every((text) => text.split(' ').length <= 3) && few.length <= 5, few.join(' | '));
  assert.ok(few.some((text) => text.endsWith('please.')) && few.includes('Turn around') && few.at(-1) === 'now', few.join(' | '));
  const single = cuesOf(words, 'one');
  assert.deepEqual(texts(single), words.map(({ text }) => text));
  // Without a gap while somebody talks, and away soon after.
  assert.equal(single[0].end, single[1].start);
  const around = single.find(({ text }) => text === 'around');
  assert.ok(around.end < words.at(-1).start - 0.3 && around.end >= words.at(-2).end);
  assert.equal(cuesOf(words, 'one', words.at(-1).end).at(-1).end, words.at(-1).end);
});

test('captions change their rhythm with their look and the times of their words', () => {
  const look = normalizeCaptionAppearance({ style: 'gold' });
  const captions = [{ id: 'a', start: 1, end: 3, text: '"Hello there," she said', words: [[1, 6, 0, 0.4], [7, 12, 0.4, 0.9], [15, 18, 1, 1.4], [19, 23, 1.4, 1.9]].map(([from, to, start, end]) => ({ from, to, start, end })) },
    { id: 'b', start: 4, end: 6, text: 'يعني كل حاجة تمام', appearance: look, by: 'claude' }];
  const cues = inRhythm(captions, 'few', 8);
  check(cues);
  assert.deepEqual(texts(cues), ['"Hello there,"', 'she said', 'يعني كل', 'حاجة تمام']);
  assert.deepEqual(cues[0].words, [{ from: 1, to: 6, start: 0, end: 0.4 }, { from: 7, to: 12, start: 0.4, end: 0.9 }]);
  assert.deepEqual([cues[1].start, cues[1].appearance, cues[2].appearance.style, cues[3].by], [2, undefined, 'gold', 'claude']);
  // Back to whole lines nothing is lost.
  assert.deepEqual(texts(inRhythm(cues, 'lines', 8)), ['"Hello there," she said', 'يعني كل حاجة تمام']);
  const lit = normalizeCaptionAppearance({ highlight: true });
  assert.ok(textState({ ...cues[0] }, lit, 0.1));
  assert.deepEqual(inRhythm([], 'one', 4), []);
});

test('very long talks are fast to divide', () => {
  const words = said(...Array.from({ length: 1500 }, () => 'this is a sentence without any end'));
  const from = performance.now();
  const cues = cuesOf(words, 'lines');
  assert.ok(performance.now() - from < 4000, `${Math.round(performance.now() - from)} ms`);
  assert.equal(cues.map(({ text }) => text).join(' '), words.map(({ text }) => text).join(' '));
});
