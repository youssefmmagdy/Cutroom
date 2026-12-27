const assert = require('node:assert/strict');
const { test } = require('node:test');
const { exactCue, tokenTimes, whisperDiagnostics } = require('../src/main/captions.cjs');
const { fillersIn, groupsOf, languageOf, loudnessOf, paragraphs, pieceAround, plainWord, repeatsIn, textOf, timelineWords, unheard, wordless, wordsOfParts } = require('../src/renderer/transcript.js');
const { evaluate } = require('../src/renderer/project-model.js');

// Words one after another, 0.3 s each. A number between them is a pause in seconds.
function said(...parts) {
  const words = [];
  let at = 0;
  for (const part of parts) {
    if (typeof part === 'number') { at += part; continue; }
    for (const text of part.split(' ')) { words.push({ text, start: Math.round(at * 1000) / 1000, end: Math.round((at + 0.28) * 1000) / 1000 }); at += 0.3; }
  }
  return words;
}
const found = (words, list) => list.map(({ first, last }) => textOf(words, first, last));

test('the exact mode of the speech engine gives every word its own time', () => {
  const diagnostics = whisperDiagnostics(() => {});
  diagnostics.read('whisper_vad: vad_segment_info: orig_start: 1.00, orig_end: 2.50, vad_start: 0.00, vad_end: 1.50\nwhisper_vad: vad_segment_info: orig_start: 6.00, orig_end: 7.00, vad_start: 1.70, vad_end: 2.70\n');
  const clock = diagnostics.timelineClock();
  const token = (text, from, to, at) => ({ text, offsets: { from, to }, t_dtw: at });
  // The rough times put the second word into the pause and give the third one no length at all.
  const tokens = [token(' One', 0, 300, 12), token(' two', 300, 1650, 61), token('.', 1650, 1660, 99), token(' Three', 1660, 1660, 181), token(' four', 1660, 2700, 224), token('[_TT_1]', 2700, 2700, -1)];
  const times = tokenTimes(tokens, clock, 0.1);
  const cue = exactCue({ start: 1, end: 7, text: 'One two. Three four' }, tokens, clock, times);
  assert.deepEqual(cue.words.map(({ from, to, start, end }) => [cue.text.slice(from, to), ...[start, end].map((time) => Math.round((cue.start + time) * 100) / 100)]),
    [['One', 1.02, 1.51], ['two', 1.51, 1.89], ['Three', 6.01, 6.44], ['four', 6.44, 7]]);
  assert.deepEqual([cue.start, cue.end], [0.98, 7]);
  // Without exact times the rough ones still count.
  assert.equal(tokenTimes(tokens.map(({ t_dtw, ...rest }) => ({ ...rest, t_dtw: -1 })), clock, 0.1).size, 0);
});

test('words keep the time of their file, also when one run heard several files', () => {
  const captions = [{ start: 1, end: 3, text: 'Hello there, friend', words: [{ from: 0, to: 5, start: 0, end: 0.5 }, { from: 13, to: 19, start: 1.5, end: 2 }] }, { start: 11, end: 12, text: 'second file' }];
  const words = wordsOfParts(captions, [{ id: 'a', from: 20, start: 0, length: 10 }, { id: 'b', from: 0, start: 10, length: 5 }]);
  assert.deepEqual(words.get('a'), [{ text: 'Hello', start: 21, end: 21.5 }, { text: 'there,', start: 21.5, end: 22.5 }, { text: 'friend', start: 22.5, end: 23 }]);
  assert.deepEqual(words.get('b').map(({ text, start }) => [text, Math.round(start * 100) / 100]), [['second', 1], ['file', 1.58]]);
});

test('the words on the timeline follow cuts, moves and speed', () => {
  const track = (id, kind, clips) => ({ id, kind, clips, hidden: false, muted: false, locked: false });
  const project = { tracks: [track('main', 'video', [{ id: '1', assetId: 'a', in: 2, out: 4, speed: 2, volume: 1 }, { id: '2', assetId: 'a', in: 0, out: 1, volume: 1 }]), track('n', 'audio', [{ id: '3', assetId: 'b', in: 1, out: 3, start: 5, volume: 1 }])] };
  const transcripts = new Map([['a', { from: 0, to: 4, words: [{ text: 'one', start: 0.2, end: 0.6 }, { text: 'two', start: 1.5, end: 1.9 }, { text: 'three', start: 2.4, end: 3 }] }], ['b', { from: 0, to: 9, words: [{ text: 'voice', start: 1.5, end: 2 }] }]]);
  const { entries } = evaluate(project);
  assert.deepEqual(timelineWords(entries, transcripts).map(({ text, start, end, clip }) => [text, start, end, clip]), [['three', 0.2, 0.5, '1'], ['one', 1.2, 1.6, '2'], ['voice', 5.5, 6, '3']]);
  const assets = new Map([['a', { duration: 400 }], ['b', { duration: 9 }]]);
  assert.deepEqual(unheard(entries, transcripts, assets), []);
  assert.deepEqual(unheard(entries, new Map([['a', { from: 0, to: 2, words: [] }]]), assets), [{ id: 'a', from: 0, to: 9 }, { id: 'b', from: 0, to: 9 }]);
});

test('filler words are found, and words that mean something stay', () => {
  const english = said('Um, I like it. It was,', 'like,', 'really good, you know, and', 0.4, 'uh', 0.3, 'I know you know that.');
  assert.equal(languageOf(english), 'en');
  const fillers = fillersIn(english);
  assert.deepEqual(found(english, fillers), ['Um,', 'like,', 'you know,', 'uh']);
  assert.deepEqual(fillers.map(({ sure }) => sure), [true, false, false, true]);
  const german = said('Ähm, ich halt das nicht aus. Das ist,', 'halt,', 'so und', 'er sagt das auch.');
  assert.equal(languageOf(german), 'de');
  assert.deepEqual(found(german, fillersIn(german)), ['Ähm,', 'halt,']);
  const arabic = said('إممم', 0.3, 'أنا أحب هذا، يعني،', 'أم محمد هنا.');
  assert.equal(languageOf(arabic), 'ar');
  assert.deepEqual(found(arabic, fillersIn(arabic)), ['إممم', 'يعني،']);
  assert.equal(plainWord('السَّلامُ،'), 'السلام');
});

test('earlier tries of a sentence are found, and the last one stays', () => {
  const words = said('Hello. The second trick is to', 0.9, 'The second trick is to speak slowly. You can', 0.2, 'you can also smile. The the end.');
  assert.deepEqual(found(words, repeatsIn(words)), ['The second trick is to', 'You can', 'The']);
  const thrice = said('We went to the', 0.5, 'We went to the big', 0.5, 'We went to the big house yesterday.');
  assert.deepEqual(found(thrice, repeatsIn(thrice)), ['We went to the', 'We went to the big']);
  // Said twice on purpose, or only alike at the start.
  for (const text of ['It was very very good and and so on', 'The first trick is water. The second trick is bread. The third trick is time.', 'نمشي شوية شوية ونوصل', 'no no no'])
    assert.deepEqual(found(said(text), repeatsIn(said(text))), text.includes('and and') ? ['and'] : [], text);
  const arabic = said('النهارده هنتكلم عن', 0.8, 'النهاردة هنتكلم عن التصوير بالموبايل');
  assert.deepEqual(found(arabic, repeatsIn(arabic)), ['النهارده هنتكلم عن']);
});

test('sounds without a word are listed, talking is not', () => {
  const words = said('one two', 2, 'three');
  assert.deepEqual(wordless([{ start: 0, end: 0.6 }, { start: 1.2, end: 1.5 }, { start: 1.9, end: 1.95 }, { start: 2.6, end: 2.9 }], words, [{ start: 0, end: 5 }]), [{ start: 1.2, end: 1.5 }]);
});

test('a cut lies in the quiet between the words and leaves a breath', () => {
  // Loud where a word is, quiet between them.
  const words = [{ text: 'keep', start: 1, end: 1.5 }, { text: 'um', start: 2, end: 2.3 }, { text: 'this.', start: 3, end: 3.5 }, { text: 'Next', start: 3.52, end: 3.9 }, { text: 'one', start: 3.9, end: 4.3 }];
  const loud = (time) => words.some(({ start, end }) => time >= start - 0.03 && time < end) ? time > 3.49 && time < 3.53 ? 90 : 180 : 1;
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.02, `${actual} is not ${expected}`);
  const first = pieceAround(words, 1, 1, { loud });
  near(first.start, 1.62);
  near(first.end, 2.87);
  // No quiet between "this." and "Next": the cut is at the softest moment.
  const tight = pieceAround(words, 3, 3, { loud });
  near(tight.start, 3.51);
  assert.ok(tight.end > 3.85 && tight.end < 3.95);
  // The first and the last words take the rest of their clip along.
  assert.equal(pieceAround(words, 0, 0, { loud, regions: [{ start: 0.2, end: 5 }] }).start, 0.2);
  assert.equal(pieceAround(words, 4, 4, { loud, regions: [{ start: 0.2, end: 5 }] }).end, 5);
  assert.deepEqual(groupsOf(new Set([4, 1, 2, 7])), [{ first: 1, last: 2 }, { first: 4, last: 4 }, { first: 7, last: 7 }]);
});

test('half an hour of silence between two words is no problem', () => {
  const words = said('The end', 1800, 'Hello again');
  const { start, end } = pieceAround(words, 2, 2, { loud: (time) => time < 0.6 || time > 1800.55 ? 90 : 0 });
  assert.ok(start > 0.58 && start < 1.2, `cut from ${start}`);
  assert.ok(end > 1800.8 && end < 1800.95, `cut to ${end}`);
});

test('waves give the loudness of the timeline, and long talks become paragraphs', () => {
  const entries = [{ clip: { id: '1', assetId: 'a', in: 1, out: 3, speed: 2 }, start: 0, end: 1 }];
  const peaks = new Uint8Array(400).map((_, index) => index >= 200 && index < 210 ? 200 : 2);
  const loud = loudnessOf(entries, () => peaks);
  assert.deepEqual([loud(0.2), loud(0.52), loud(2)], [2, 200, 0]);
  const words = said('one two three.', 2, 'four five');
  assert.deepEqual(paragraphs(words), [{ first: 0, last: 2 }, { first: 3, last: 4 }]);
});

test('a file is heard once for each language and speech model', async (t) => {
  const fs = require('node:fs/promises');
  const path = require('node:path');
  const { createTranscripts } = require('../src/main/transcripts.cjs');
  const folder = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'cutroom-words-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const assets = new Map(['a', 'b'].map((id) => [id, { id, fingerprint: `${id}${id}`, duration: 60 }]));
  const store = createTranscripts(folder);
  assert.equal(await store.read(assets.get('a'), 'auto', 'best'), null);
  let asked;
  const heard = await store.hear([{ id: 'a', from: 10, to: 20 }, { id: 'b', from: 0, to: 5 }], assets, { language: 'en', model: 'best' }, async (project) => {
    asked = evaluate(project).entries.map(({ clip, start, end }) => [clip.assetId, clip.in, clip.out, start, end]);
    return { captions: [{ start: 2, end: 3, text: 'first' }, { start: 11, end: 12, text: 'second' }] };
  });
  assert.deepEqual(asked, [['a', 10, 20, 0, 10], ['b', 0, 5, 10, 15]]);
  assert.deepEqual(heard.get('a'), { from: 10, to: 20, words: [{ text: 'first', start: 12, end: 13 }] });
  // Another start of the app reads the same words, also when no language is chosen, but not those of another model.
  const later = createTranscripts(folder);
  assert.deepEqual(await later.read(assets.get('b'), 'auto', 'best'), { from: 0, to: 5, words: [{ text: 'second', start: 1, end: 2 }] });
  assert.equal(await later.read(assets.get('b'), 'ar', 'best'), null);
  assert.equal(await later.read(assets.get('b'), 'en', 'light'), null);
  assert.equal((await fs.readdir(folder)).length, 2);
  // A language that was recognized is kept with the words, so choosing it later needs no second wait.
  await store.hear([{ id: 'a', from: 0, to: 60 }], assets, { language: 'auto', model: 'light' }, async () => ({ captions: [{ start: 2, end: 3, text: 'مرحبا' }], language: 'ar' }));
  assert.equal((await later.read(assets.get('a'), 'ar', 'light')).words.length, 1);
  assert.equal((await later.read(assets.get('a'), 'auto', 'light')).words.length, 1);
  assert.equal(await later.read(assets.get('a'), 'de', 'light'), null);
  await fs.writeFile(path.join(folder, 'aa-en-best.json'), '{');
  assert.equal(await createTranscripts(folder).read(assets.get('a'), 'en', 'best'), null);
});
