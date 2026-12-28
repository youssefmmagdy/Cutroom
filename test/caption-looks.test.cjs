const assert = require('node:assert/strict');
const { test } = require('node:test');
const { applyCaptionLook, captionLook, captionLooks } = require('../src/renderer/caption-looks.js');
const { inRhythm, rhythmOf, rhythms } = require('../src/renderer/caption-rhythm.js');
const { captionHighlight, inkOn, normalizeCaptionAppearance, projectCaptionAppearance, styleEveryCaption, textKey, textRuns, textState } = require('../src/renderer/caption-styles.js');
const { findKeyWords, keyRanges } = require('../src/renderer/words.js');
const { validatedProject } = require('../src/main/project-check.cjs');

const id = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const project = (captions, more = {}) => validatedProject({ name: 'P', canvas: { mode: 'source' }, items: [], transitions: [], captions, ...more,
  tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [], locked: false, hidden: false, muted: false }] }, new Map());
const text = 'one two three';
const cue = { id: id(1), start: 0, end: 3, text, words: [{ from: 0, to: 3, start: 0.1, end: 0.5 }, { from: 4, to: 7, start: 0.6, end: 1 }, { from: 8, to: 13, start: 2, end: 2.5 }] };
const lit = (look, at) => { const { lit: word } = textState(cue, look, at); return word && text.slice(word.from, word.to); };

test('the spoken word stands out in four ways, and nothing flickers between two words', () => {
  const plain = normalizeCaptionAppearance({ highlight: true });
  assert.deepEqual([0, 0.2, 0.55, 0.7, 1.5, 2.2, 2.7].map((at) => lit(plain, at)), [undefined, 'one', 'one', 'two', undefined, 'three', undefined]);
  const karaoke = normalizeCaptionAppearance({ highlight: true, highlightKind: 'karaoke' });
  assert.deepEqual([0, 0.2, 0.7, 1.5, 2.9].map((at) => lit(karaoke, at)), [undefined, 'one', 'one two', 'one two', 'one two three']);
  const grow = normalizeCaptionAppearance({ highlight: true, highlightKind: 'grow' });
  assert.deepEqual([0.1, 0.2].map((at) => textState(cue, grow, at).swell), [0.5, 1]);
  // The export draws one picture for each key, so different pictures need different keys.
  assert.equal(new Set([0, 0.1, 0.2, 0.7].map((at) => textKey(textState(cue, grow, at)))).size, 4);
  assert.equal(new Set([0.2, 0.7, 2.2].map((at) => textKey(textState(cue, karaoke, at)))).size, 3);
  assert.equal(textKey(textState(cue, karaoke, 0.2)), textKey(textState(cue, karaoke, 0.4)));
  // A look from before keeps its meaning, and an unknown kind is the plain one.
  assert.deepEqual(normalizeCaptionAppearance({ highlight: true, highlightKind: 'color' }), plain);
  assert.deepEqual(normalizeCaptionAppearance({ highlight: true, highlightKind: 'constructor' }), plain);
  assert.equal(normalizeCaptionAppearance({ highlightKind: 'box' }).highlightKind, undefined);
});

test('a highlight is always seen beside the letters', () => {
  assert.deepEqual(['#ffffff', '#ffd866', '#ffe94a', '#17131f'].map(captionHighlight), ['#ffd866', '#ffffff', '#ffffff', '#e8364f']);
  assert.deepEqual(['#ffe03d', '#7c4dff', '#ffffff', '#000000'].map(inkOn), ['#15171a', '#ffffff', '#15171a', '#ffffff']);
});

test('key words are found in every spelling, and stay through a change of look', () => {
  const at = (line, ...keys) => keyRanges(line, keys).map(({ from, to }) => line.slice(from, to));
  assert.deepEqual(at('Three TRICKS, one trick and a trickster.', 'trick'), ['TRICKS,', 'trick']);
  assert.deepEqual(at('السر ده مجاني، والمجاني احلى من غيره', 'مجاني'), ['مجاني،', 'والمجاني']);
  assert.deepEqual(at('save 50% now', '50%', 'now!'), ['50%', 'now']);
  assert.deepEqual(at('nothing', ''), []);
  const look = normalizeCaptionAppearance({ keywords: ['free, new', 'NEW', 'مجاني؛ سر', 7, '!!'] });
  assert.deepEqual(look.keywords, ['free', 'new', 'مجاني', 'سر']);
  assert.deepEqual(textRuns('a new day', textState({ start: 0, end: 1, text: 'a new day' }, look, 0.5), look.keywords).map(({ from, to, key }) => [from, to, key]), [[0, 2, false], [2, 5, true], [5, 9, false]]);
  // With "apply to all", another font leaves the key words of the others alone.
  const own = { ...cue, appearance: normalizeCaptionAppearance({ keywords: ['two'] }) };
  const before = normalizeCaptionAppearance({ keywords: ['one'] });
  const next = styleEveryCaption(project([own], { captionAppearance: before }), before, { ...normalizeCaptionAppearance({ keywords: ['one'] }), font: 'Arial' }, 1);
  assert.deepEqual([next.captions[0].appearance.keywords, next.captions[0].appearance.font], [['two'], 'Arial']);
});

test('words that carry the meaning are suggested', () => {
  assert.deepEqual(findKeyWords(['Save 50% on your first camera', 'You never need an expensive camera', 'and that is the thing']), ['50%', 'expensive']);
  assert.deepEqual(findKeyWords(['النهاردة هقولك على سر مهم', 'الموضوع مجاني تماما']), ['مجاني']);
  assert.deepEqual(findKeyWords(['so it is', 'and then we go']), []);
  assert.ok(findKeyWords(Array.from({ length: 400 }, (_, index) => `Take number ${index} of the amazing camera`)).length <= 12);
});

test('one click changes the look of all captions and how much they show', () => {
  const start = project([cue, { ...cue, id: id(2), start: 3, end: 6, text: 'And this is a longer line that somebody says', words: undefined, appearance: normalizeCaptionAppearance({ style: 'gold' }) }]);
  for (const name of Object.keys(captionLooks)) {
    const next = applyCaptionLook(start, name, { aspect: 9 / 16, duration: 6 });
    assert.deepEqual(validatedProject(next, new Map()), next, name);
    assert.ok(next.captions.every(({ appearance }) => !appearance), name);
    assert.equal(next.captions.map((item) => item.text).join(' '), 'one two three And this is a longer line that somebody says', name);
    assert.ok(rhythms[captionLooks[name].rhythm]);
  }
  // Tall videos keep the captions above the buttons of the apps. A place that the user chose stays, and so do the key words.
  assert.deepEqual([captionLook('punch', 9 / 16).layout.y, captionLook('punch', 16 / 9).layout.y, captionLook('film', 16 / 9).layout.y], [70, 88, 93]);
  const moved = normalizeCaptionAppearance({ keywords: ['two'], layout: { scale: 100, x: 40, y: 20, alignment: 5 } });
  const kept = captionLook('box', 9 / 16, moved);
  assert.deepEqual([kept.layout, kept.keywords, kept.highlightKind], [{ scale: 108, x: 40, y: 20, alignment: 5 }, ['two'], 'box']);
  assert.equal(captionLook('box', 16 / 9).layout.scale, 96);
  // From one look to the next the place follows the shape of the video again.
  assert.equal(captionLook('punch', 9 / 16, captionLook('film', 9 / 16)).layout.y, 70);
  const bare = applyCaptionLook(project([]), 'neon', { aspect: 1, duration: 4 });
  assert.equal(projectCaptionAppearance(bare).style, 'neonBlue');
});

test('translations, staged lines and two speakers at once stay apart in another rhythm', () => {
  const both = { id: id(1), start: 0, end: 2, text: 'Good morning everybody\nصباح الخير يا جماعة' };
  const staged = { id: id(2), start: 2, end: 4, text: 'First this\nthen that', reveal: 1 };
  const wrapped = { id: id(3), start: 4, end: 6, text: 'Two lines of\nthe same text' };
  const other = { id: id(4), start: 4.2, end: 5.8, text: 'Somebody else speaks', appearance: normalizeCaptionAppearance({ layout: { y: 20 } }) };
  const cues = inRhythm([both, staged, wrapped, other], 'few', 6);
  assert.deepEqual(cues.slice(0, 2), [both, staged]);
  const texts = (high) => cues.slice(2).filter(({ appearance }) => Boolean(appearance) === high).map((item) => item.text).join(' ');
  assert.equal(texts(false), 'Two lines of the same text');
  assert.equal(texts(true), 'Somebody else speaks');
  assert.equal(rhythmOf(cues), 'few');
  assert.equal(rhythmOf(inRhythm([wrapped], 'one', 6)), 'one');
  assert.equal(rhythmOf([{ text: 'A line that is a good deal longer than twenty-eight letters' }]), 'lines');
  assert.equal(rhythmOf([both]), undefined);
});

test('a corrected caption keeps the times of its words', () => {
  const { rewordCaption } = require('../src/renderer/transcript.js');
  const times = (next) => next.words?.map(({ from, to, start, end }) => [next.text.slice(from, to), start, end]);
  // A typo, another ending mark and a changed word.
  assert.deepEqual(times(rewordCaption(cue, 'One tow, three!')), [['One', 0.1, 0.5], ['tow', 0.6, 1], ['three', 2, 2.5]]);
  // A word that is gone takes its time with it.
  assert.deepEqual(times(rewordCaption(cue, 'one three')), [['one', 0.1, 0.5], ['three', 2, 2.5]]);
  // New words share the gap. Where there is none, the word before gives some of its time.
  assert.deepEqual(times(rewordCaption(cue, 'one two and three')), [['one', 0.1, 0.5], ['two', 0.6, 1], ['and', 1, 2], ['three', 2, 2.5]]);
  const tight = { ...cue, words: [{ from: 0, to: 3, start: 0, end: 1 }, { from: 4, to: 7, start: 1, end: 2 }, { from: 8, to: 13, start: 2, end: 3 }] };
  assert.deepEqual(times(rewordCaption(tight, 'one big two three')), [['one', 0, 0.5], ['big', 0.5, 1], ['two', 1, 2], ['three', 2, 3]]);
  assert.deepEqual(times(rewordCaption(cue, 'something completely different here')).map(([word]) => word), ['something', 'completely', 'different', 'here']);
  assert.equal(rewordCaption({ ...cue, words: undefined }, 'x').words, undefined);
  for (const line of ['One tow, three!', '- one … two', 'واحد two ثلاثة', '…']) {
    const next = rewordCaption(cue, line);
    assert.deepEqual(project([next]).captions[0].words, next.words, line);
  }
  // Typed captions have no times, so their words take turns.
  const typed = { id: id(5), start: 2, end: 4, text: 'Hello, big world!' };
  const look = normalizeCaptionAppearance({ highlight: true });
  assert.deepEqual([0, 0.9, 1.9].map((at) => { const { lit: word } = textState(typed, look, at); return typed.text.slice(word.from, word.to); }), ['Hello', 'big', 'world']);
});
