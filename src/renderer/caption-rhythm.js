// How much a caption shows at once, and where it may stop. The same words can be whole lines, a few words or one at a time.
import { captionRows, roundTime } from './project-model.js';
import { wordsOfCue } from './transcript.js';
import { plainWord } from './words.js';
import { shareSecond } from './caption-second.js';

export const rhythms = Object.freeze({
  lines: { name: 'Whole lines', detail: 'Easy to read, for longer videos', letters: 66, longest: 6.5, least: 0.8 },
  short: { name: 'Short lines', detail: 'One line at a time', letters: 28, longest: 3.5, least: 0.6 },
  few: { name: 'Two or three words', detail: 'Fast, for short videos', letters: 20, words: 3, longest: 2.5, least: 0.35 },
  one: { name: 'One word', detail: 'Every word as it is said', letters: 1, words: 1, longest: 2, least: 0.15 }
});

const ends = /[.!?…؟]["'”»)]*$/u;
const pauses = /[,;:،؛–—-]["'”»)]*$/u;
// A new line sounds natural before these words.
const joins = new Set('and but or because that which who when where while if so then with for und aber oder weil dass wenn wo als damit denn mit für ولكن لكن لان عشان بس لو علشان حتي ثم الي اللي التي الذي'.split(' '));
// And it never ends well after these.
const loose = new Set('the a an to of in on at by my your his her its our their from into der die das den dem ein eine einen zu im am في من علي عن'.split(' '));
const startsPart = (text) => { const word = plainWord(text); return joins.has(word) || /^و\p{L}{3,}/u.test(word); };
const lettersOf = (words, from, to) => { let sum = to - from - 1; for (let index = from; index < to; index++) sum += words[index].text.length; return sum; };

// The best places to break one sentence: parts of about the same length that stop where the voice does.
function split(words, { letters, words: most = Infinity, longest }) {
  const fits = (from, to) => to - from === 1 || to - from <= most && lettersOf(words, from, to) <= letters && words[to - 1].end - words[from].start <= longest;
  if (fits(0, words.length)) return [words];
  const ideal = lettersOf(words, 0, words.length) / Math.ceil(Math.max(lettersOf(words, 0, words.length) / letters, words.length / most));
  const best = [{ cost: 0, from: 0 }];
  for (let to = 1; to <= words.length; to++) {
    best[to] = { cost: Infinity, from: to - 1 };
    for (let from = to - 1; from >= 0 && fits(from, to); from--) {
      const last = to === words.length;
      const gap = last ? 0 : words[to].start - words[to - 1].end;
      const stop = last ? 0 : pauses.test(words[to - 1].text) || gap >= 0.3 ? 0 : startsPart(words[to].text) ? 0.5 : startsPart(words[to - 1].text) || loose.has(plainWord(words[to - 1].text)) ? 3 : 1.5;
      const uneven = ((lettersOf(words, from, to) - ideal) / Math.max(ideal, 1)) ** 2;
      const alone = to - from === 1 && most > 1 && words[from].text.length < 9 ? 1.5 : 0;
      const cost = best[from].cost + stop + 2 * uneven + alone;
      if (cost < best[to].cost) best[to] = { cost, from };
    }
  }
  const parts = [];
  for (let to = words.length; to > 0; to = best[to].from) parts.unshift(words.slice(best[to].from, to));
  return parts;
}

// `words` are { text, start, end } in seconds of the timeline. What else a word carries in `look` goes to its caption.
export function cuesOf(words, rhythm = 'lines', duration = Infinity) {
  const rule = rhythms[rhythm] ?? rhythms.lines;
  const sentences = [];
  for (const [index, word] of words.entries()) {
    const before = words[index - 1];
    const apart = !before || ends.test(before.text) || word.start - before.end >= (rule.words ? 0.45 : 0.7) || JSON.stringify(word.look) !== JSON.stringify(before.look);
    if (apart) sentences.push([word]);
    else sentences.at(-1).push(word);
  }
  // A single small word does not stand alone when another sentence follows at once.
  for (let index = 0; !rule.words && index < sentences.length - 1; index++) {
    const [now, next] = [sentences[index], sentences[index + 1]];
    if (now.length > 1 || now[0].text.length > 9 || next[0].start - now[0].end > 0.45 || JSON.stringify(now[0].look) !== JSON.stringify(next[0].look) || lettersOf([...now, ...next], 0, now.length + next.length) > rule.letters) continue;
    sentences.splice(index, 2, [...now, ...next]);
  }
  const parts = sentences.flatMap((sentence) => split(sentence, rule));
  return parts.flatMap((part, index) => {
    const start = Math.max(0, roundTime(part[0].start));
    const next = parts[index + 1]?.[0].start ?? duration;
    const said = part.at(-1).end;
    // Captions that nearly touch do touch, so nothing flickers. Before a pause the last one stays a moment longer.
    const end = roundTime(Math.min(duration, next, next - said < 0.4 ? next : Math.max(said + 0.25, start + rule.least)));
    if (end - start < 0.05) return [];
    let text = '';
    const timed = part.map((word) => {
      if (text) text += ' ';
      const from = text.length + (/^[^\p{L}\p{N}]+/u.exec(word.text)?.[0].length ?? 0);
      text += word.text;
      const to = text.length - (/[^\p{L}\p{N}]+$/u.exec(word.text)?.[0].length ?? 0);
      return { from, to, start: roundTime(Math.max(0, word.start - start)), end: roundTime(Math.min(end, word.end) - start) };
    }).filter(({ from, to, start: first, end: last }) => to > from && last > first);
    const second = part.flatMap((word) => word.second || []).join(' ');
    return [{ id: crypto.randomUUID(), start, end, text, ...(timed.length && { words: timed }), ...(second && { second }), ...part[0].look }];
  });
}

// A caption with a translation below it, or with a second line that comes later, was put together by hand and stays whole.
const arabic = /[\u0600-\u06ff]/;
const latin = /\p{Script=Latin}{2,}/u;
function madeByHand({ text, reveal }) {
  const lines = text.split('\n');
  return Boolean(reveal) || lines.length > 1 && lines.some((line) => arabic.test(line)) && lines.some((line) => latin.test(line) && !arabic.test(line));
}

// The same captions in another rhythm. Every new caption looks like the one that its first word comes from.
// Captions that are shown together, such as those of two speakers, are divided each on their own.
// A translation goes along word by word. Nobody can read two languages in pieces of one or two words, so those stay short lines.
export function inRhythm(captions, rhythm, duration, show) {
  const sorted = [...captions].sort((a, b) => a.start - b.start);
  const rows = new Map();
  captionRows(sorted).forEach((row, index) => rows.set(row, [...(rows.get(row) ?? []), sorted[index]]));
  return [...rows.values()].flatMap((row) => {
    const result = [];
    let words = [];
    let paired = false;
    const divide = (until) => { result.push(...cuesOf(words, paired && show !== 'first' && rhythms[rhythm]?.words ? 'short' : rhythm, until)); words = []; };
    for (const cue of row) {
      if (madeByHand(cue)) { divide(cue.start); result.push(cue); continue; }
      if (words.length && paired !== Boolean(cue.second)) divide(cue.start);
      paired = Boolean(cue.second);
      const { appearance, by } = cue;
      const look = { ...(appearance && { appearance }), ...(by && { by }) };
      const own = wordsOfCue(cue);
      const seconds = cue.second ? shareSecond(cue.second, own.map(({ text }) => text.length + 1)) : [];
      words.push(...own.map((word, index) => ({ ...word, ...(seconds[index] && { second: seconds[index] }), ...(Object.keys(look).length && { look }) })));
    }
    divide(duration);
    return result;
  }).sort((a, b) => a.start - b.start);
}

// The rhythm that captions have now, as somebody would name it.
export function rhythmOf(captions) {
  const plain = captions.filter((cue) => !madeByHand(cue)).map(({ text }) => text.trim());
  if (!plain.length) return undefined;
  const share = (fits) => plain.filter(fits).length / plain.length;
  const words = (text) => text.split(/\s+/).length;
  if (share((text) => words(text) === 1) > 0.9) return 'one';
  if (share((text) => words(text) <= rhythms.few.words) > 0.9) return 'few';
  return share((text) => text.length <= rhythms.short.letters) > 0.9 ? 'short' : 'lines';
}
