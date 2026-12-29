const assert = require('node:assert/strict');
const { test } = require('node:test');
const { besideSecond, cleanSecondLook, drawnCaption, joinCaptions, keepSecond, shareSecond, splitSecond } = require('../src/renderer/caption-second.js');
const { stackLines } = require('../src/renderer/caption-lines.js');
const { applyCaptionLook } = require('../src/renderer/caption-looks.js');
const { inRhythm } = require('../src/renderer/caption-rhythm.js');
const { normalizeCaptionAppearance, textKey, textRuns, textState } = require('../src/renderer/caption-styles.js');
const { cutCaption } = require('../src/renderer/cuts.js');
const { moveTogether } = require('../src/renderer/arrange.js');
const { retimeCaption, splitCaption } = require('../src/renderer/project-model.js');
const { parse, srt } = require('../src/main/subtitles.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');

const id = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const spoken = (number, start, text, second) => { let at = -0.4; const words = [...text.matchAll(/\S+/g)].map((match) => ({ from: match.index, to: match.index + match[0].length, start: Number((at += 0.4).toFixed(3)), end: Number((at + 0.35).toFixed(3)) }));
  return { id: id(number), start, end: start + words.length * 0.4, text, words, ...(second && { second }) }; };
const project = (captions, more = {}) => validatedProject({ name: 'P', canvas: { mode: 'source' }, items: [], transitions: [], captions, ...more,
  tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [], locked: false, hidden: false, muted: false }] }, new Map());
const first = spoken(1, 0, 'We tried this camera for one month', 'جربنا الكاميرا دي لمدة شهر');
const next = spoken(2, 2.8, 'and it never let us down', 'وعمرها ما خذلتنا');
const plain = normalizeCaptionAppearance();

test('a translation belongs to its caption, and projects without one stay byte for byte the same', () => {
  const { second, ...alone } = first;
  assert.deepEqual(project([alone]), project([{ ...alone, second: '  ' }]), 'an empty translation is none');
  assert.ok(!/second|captionShow/.test(JSON.stringify(project([alone]))));
  const kept = project([{ ...first, second: ` ${first.second} ` }], { captionShow: 'second', captionSecond: 'ar' });
  assert.deepEqual([kept.captions[0].second, kept.captionShow, kept.captionSecond], [first.second, 'second', 'ar']);
  assert.deepEqual(project(kept.captions, kept), kept);
  const odd = project([{ ...first, second: 7 }], { captionShow: 'constructor', captionSecond: 'toString' });
  assert.deepEqual([odd.captions[0].second, odd.captionShow, odd.captionSecond], [undefined, undefined, undefined]);
  assert.equal(project([{ ...first, second: 'x'.repeat(5000) }]).captions[0].second.length, 1000);
  assert.deepEqual(cleanSecondLook({ place: 'below', size: 65, color: 'red' }), undefined);
  assert.deepEqual(cleanSecondLook({ place: 'above', size: 900, color: '#FFE03D', bold: false }), { place: 'above', size: 150, color: '#ffe03d', bold: false });
});

test('split, joined, moved and retimed, both languages stay together', () => {
  const [left, right] = splitCaption(first, 1.55, id(9));
  assert.deepEqual([left.text, right.text], ['We tried this camera', 'for one month']);
  assert.deepEqual([left.second, right.second], ['جربنا الكاميرا دي', 'لمدة شهر']);
  assert.equal(`${left.second} ${right.second}`, first.second);
  const whole = joinCaptions(left, right);
  assert.deepEqual({ ...whole, words: first.words }, { ...first, end: whole.end });
  assert.deepEqual(whole.words.map(({ from, to }) => [from, to]), first.words.map(({ from, to }) => [from, to]));
  whole.words.forEach((word, index) => assert.ok(Math.abs(word.start - first.words[index].start) < 0.001 && word.end <= whole.end - whole.start + 1e-6));
  // The order in which they are given does not matter, and one of them may have no translation or no times.
  const both = joinCaptions(next, first);
  assert.deepEqual([both.id, both.start, both.end, both.text, both.second], [first.id, 0, next.end, `${first.text} ${next.text}`, `${first.second} ${next.second}`]);
  const { words, second, ...bare } = next;
  assert.deepEqual([joinCaptions(first, bare).second, joinCaptions(first, bare).words], [first.second, undefined]);
  assert.deepEqual(splitSecond('واحد', 0.5), [{ second: 'واحد' }, { second: 'واحد' }]);
  assert.equal(joinCaptions(...['أهلا', 'أهلا'].map((word, index) => ({ id: id(index), start: index, end: index + 1, text: 'Hi', second: word }))).second, 'أهلا');
  assert.equal(retimeCaption(first, 'in', 1, 60).second, first.second);
  const moved = moveTogether(project([first, next]), new Set(), new Set([next.id]), next.id, { time: 5 });
  assert.deepEqual(moved.captions.map(({ start, second }) => [start, second]), [[0, first.second], [5, next.second]]);
});

test('when talking is cut out, the translation loses the same part, but not for a small word', () => {
  const cut = (from, to) => cutCaption(first, [{ start: from, end: to }], (time) => time <= from ? time : Math.max(from, time - (to - from)));
  assert.equal(cut(0.8, 1.15).second, first.second, 'one small word is gone');
  const half = cut(0, 1.55);
  assert.deepEqual([half.text, half.second], ['for one month', 'دي لمدة شهر']);
  assert.equal(keepSecond(undefined, []), undefined);
});

test('every word of a translation finds a place, in order', () => {
  for (const lengths of [[1], [5, 5], [1, 1, 30], [30, 1, 1], [4, 4, 4, 4, 4, 4, 4, 4]]) {
    const parts = shareSecond(first.second, lengths);
    assert.equal(parts.length, lengths.length);
    assert.equal(parts.filter(Boolean).join(' '), first.second);
  }
  // In another rhythm nothing of it is lost, and two languages are never cut into single words.
  const captions = [first, next];
  const lines = inRhythm(captions, 'short', 60);
  assert.ok(lines.length > 2);
  assert.equal(lines.map(({ second }) => second).filter(Boolean).join(' '), `${first.second} ${next.second}`);
  assert.ok(lines.every(({ second }) => second));
  assert.deepEqual(inRhythm(captions, 'one', 60).map(({ text }) => text), lines.map(({ text }) => text));
  assert.equal(inRhythm(captions, 'one', 60, 'first').length, 13);
  assert.equal(inRhythm(lines, 'lines', 60).map(({ second }) => second).join(' '), `${first.second} ${next.second}`);
  const alone = { ...next }; delete alone.second;
  assert.deepEqual(inRhythm([first, alone], 'one', 60).filter(({ second }) => !second).map(({ text }) => text), alone.text.split(' '), 'a caption without a translation goes its own way');
  const looked = applyCaptionLook(project(captions, { captionAppearance: normalizeCaptionAppearance({ second: { place: 'above' } }) }), 'punch', { aspect: 9 / 16, duration: 60 });
  assert.equal(looked.captionAppearance.second.place, 'above', 'another look leaves the second language where it is');
  assert.equal(looked.captions.map(({ second }) => second).join(' '), `${first.second} ${next.second}`);
});

test('the first line lights up its words, the second one stays calm', () => {
  for (const place of ['below', 'above']) {
    const look = normalizeCaptionAppearance({ highlight: true, animation: 'words', keywords: ['month', 'شهر'], second: { place } });
    const item = drawnCaption(first, look);
    assert.equal(drawnCaption(first, look), item, 'the same caption is the same drawing');
    assert.equal(item.text, place === 'above' ? `${first.second}\n${first.text}` : `${first.text}\n${first.second}`);
    const state = textState(item, look, 0.5);
    assert.equal(state.text.slice(state.lit.from, state.lit.to), 'tried');
    const runs = textRuns(state.text, state, look.keywords).map((run) => ({ ...run, said: state.text.slice(run.from, run.to) }));
    const other = runs.filter((run) => run.other);
    assert.equal(other.map(({ said }) => said).join(''), first.second);
    assert.ok(other.every(({ hidden, lit, key, accent }) => !hidden && !lit && !key && !accent));
    assert.ok(runs.some(({ said, hidden }) => hidden && said.includes('camera')), 'words that are not said yet are hidden');
    assert.deepEqual([state.way, state.other.way], ['left', 'right']);
    assert.notEqual(textKey(state), textKey(textState(item, look, 0.9)));
  }
  const look = normalizeCaptionAppearance({ highlight: true });
  assert.equal(drawnCaption(first, look, 'first').text, first.text);
  assert.deepEqual([drawnCaption(first, look, 'second').text, textState(drawnCaption(first, look, 'second'), look, 0.5).lit], [first.second, undefined]);
  const { second, ...alone } = first;
  assert.equal(drawnCaption(alone, look, 'second'), alone, 'without a translation it shows what it has');
  // German and English are written in the same direction, so nothing is decided for them.
  assert.equal(drawnCaption({ ...first, second: 'Einen Monat lang' }, look).way, undefined);
  assert.equal(besideSecond({ shown: 0, accentFrom: 2 }, { own: { text: 'ab' }, other: { text: 'cd', above: true } }).shown, 3);
});

test('a subtitle file holds the first, the second or both languages', () => {
  const { second, ...alone } = next;
  const captions = [first, alone];
  const read = (...how) => parse(srt(captions, 60, ...how)).map(({ text }) => text);
  assert.deepEqual(read(), [`${first.text}\n${first.second}`, next.text]);
  assert.deepEqual(read('both', { second: { place: 'above' } }), [`${first.second}\n${first.text}`, next.text]);
  assert.deepEqual(read('first'), [first.text, next.text]);
  assert.deepEqual(read('second'), [first.second, next.text]);
});

test('stacked lines keep every word at its place and fit into the picture', () => {
  for (const text of ['STOP doing THIS now', 'you will never believe this', 'واحد اتنين تلاتة أربعة خمسة ستة', 'one', 'save 50% of all your money today my friend', 'first line\nsecond big line']) {
    for (const stack of ['block', 'last', 'key', 'steps']) {
      const { text: stacked, lines } = stackLines(text, stack, { room: 8 });
      assert.equal(stacked.replace(/\n/g, ' '), text.replace(/\n/g, ' '), 'only spaces become breaks');
      if (lines.length) assert.deepEqual([lines[0].from, lines.at(-1).to, lines.slice(1).every(({ from }, index) => from === lines[index].to)], [0, text.length, true]);
      assert.ok(lines.every(({ size }) => size >= 0.4 && size <= 2));
    }
  }
  const { text, lines } = stackLines('this is the secret of it', 'key', { isKey: ({ text: word }) => word === 'secret' });
  assert.equal(text, 'this is the\nsecret\nof it');
  assert.deepEqual(lines.map(({ big }) => Boolean(big)), [false, true, false]);
  const look = normalizeCaptionAppearance({ stack: 'key', keywords: ['tried'], highlight: true });
  const state = textState({ ...first, second: undefined }, look, 0.5);
  assert.equal(state.text.slice(state.lit.from, state.lit.to), 'tried');
  assert.deepEqual(textRuns(state.text, state, look.keywords).filter(({ accent }) => accent).map(({ from, to }) => state.text.slice(from, to).trim()).filter(Boolean), ['tried']);
  assert.deepEqual(normalizeCaptionAppearance({ stack: 'constructor', keyScale: 100 }), plain);
});
