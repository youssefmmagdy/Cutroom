// A caption in two languages. The translation is a part of its caption (`second`), so both go everywhere together. For the picture
// they become one text of two parts: the first line is lit and moved as always, the second one stays calm.
const letterOf = { right: /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/gu, left: /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]/gu };
const count = (text, pattern) => text.match(pattern)?.length ?? 0;
const share = (text) => { const right = count(text, letterOf.right); return right / Math.max(1, right + count(text, letterOf.left)); };

export const captionShows = Object.freeze({ both: 'Both languages', first: 'Only the first', second: 'Only the second' });
export const cleanShow = (show) => ['first', 'second'].includes(show) ? show : undefined;
export const secondLimit = 1000;
export const cleanSecond = (text) => typeof text === 'string' ? text.replace(/\r\n?/g, '\n').trim().slice(0, secondLimit) || undefined : undefined;

// The languages that Cutroom can translate into.
export const languageNames = Object.freeze({ en: 'English', ar: 'Arabic', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', pt: 'Portuguese', tr: 'Turkish', ru: 'Russian', hi: 'Hindi',
  zh: 'Chinese', ja: 'Japanese', ko: 'Korean', nl: 'Dutch', pl: 'Polish', id: 'Indonesian' });

// How the second line looks: `place` above or below, `size` in percent of the first line, and a color, font and weight of its own.
export const secondSizes = Object.freeze([30, 150]);
export const usualSecond = Object.freeze({ place: 'below', size: 65 });
export function cleanSecondLook(look, validFont = () => true) {
  if (!look || typeof look !== 'object') return undefined;
  const size = Number.isFinite(look.size) ? Math.round(Math.max(secondSizes[0], Math.min(secondSizes[1], look.size))) : usualSecond.size;
  const result = { ...(look.place === 'above' && { place: 'above' }), ...(size !== usualSecond.size && { size }),
    ...(typeof look.color === 'string' && /^#[a-f\d]{6}$/i.test(look.color) && { color: look.color.toLowerCase() }),
    ...(validFont(look.font) && look.font && { font: look.font }), ...(typeof look.bold === 'boolean' && { bold: look.bold }) };
  return Object.keys(result).length ? result : undefined;
}

// Which parts of the translation belong to these pieces of the caption: every word goes to the piece that stands at the same share.
export function shareSecond(second, lengths) {
  const parts = lengths.map(() => []);
  const words = second?.match(/\S+/g) ?? [];
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  const letters = words.reduce((sum, word) => sum + word.length + 1, 0);
  let [piece, until, at] = [0, lengths[0] / total, 0];
  for (const word of words) {
    const middle = (at + (word.length + 1) / 2) / letters;
    while (piece < parts.length - 1 && middle > until) until += lengths[++piece] / total;
    parts[piece].push(word);
    at += word.length + 1;
  }
  return parts.map((list) => list.join(' '));
}

// The translation for both halves of a caption that is split after this share of its text. A single word stays on both.
export function splitSecond(second, part) {
  if (!second) return [{}, {}];
  let gap;
  const target = second.length * part;
  for (const match of second.matchAll(/\s+/g)) if (!gap || Math.abs(match.index + match[0].length / 2 - target) < Math.abs(gap.index + gap[0].length / 2 - target)) gap = match;
  return gap ? [{ second: second.slice(0, gap.index) }, { second: second.slice(gap.index + gap[0].length) }] : [{ second }, { second }];
}

// What is left of the translation when words of the caption are cut out. Without a few small words it still says the same.
export function keepSecond(second, words) {
  if (!second) return undefined;
  const lengths = words.map(({ length }) => length + 1);
  const sum = (list) => list.reduce((total, value) => total + value, 0);
  if (sum(lengths.filter((_, index) => words[index].kept)) >= sum(lengths) * 0.7) return second;
  return shareSecond(second, lengths).filter((_, index) => words[index].kept).filter(Boolean).join(' ') || undefined;
}

const rounded = (value) => Math.round(value * 1e6) / 1e6;
// Two captions as one. The words keep their moments, and the translations are joined as well.
export function joinCaptions(first, next) {
  const [a, b] = first.start <= next.start ? [first, next] : [next, first];
  const { reveal, words, second, ...rest } = a;
  const offset = a.text.length + 1;
  const [end, shift] = [Math.max(a.end, b.end), b.start - a.start];
  const spoken = (words ?? []).map((word) => ({ ...word, end: Math.min(word.end, Math.max(word.start, b.words?.length ? shift + b.words[0].start : Infinity)) })).filter((word) => word.end > word.start);
  // Words of only one half would leave the other one without light, so both need them.
  const timed = words?.length && b.words?.length ? [...spoken, ...b.words.map((word) => ({ from: word.from + offset, to: word.to + offset, start: rounded(word.start + shift), end: rounded(word.end + shift) }))] : [];
  const both = second === b.second && !/\s/.test(second ?? ' ') ? second : [second, b.second].filter(Boolean).join(' ');
  return { ...rest, end, text: `${a.text} ${b.text}`, ...(timed.length && { words: timed }), ...(both && { second: both }) };
}

// The direction of both lines, when they are in different scripts. Without an answer the usual rule counts.
function directions(first, second) {
  const [a, b] = [share(first), share(second)];
  if (Math.abs(a - b) < 0.2) return [];
  const [high, low] = [Math.max(a, b), Math.min(a, b)];
  const way = (value) => value === high ? 'right' : low < 0.5 ? 'left' : undefined;
  return [way(a), way(b)];
}

const drawn = new WeakMap();
// The caption as it is drawn: with both languages, or with one of them. A caption without a translation shows what it has.
export function drawnCaption(cue, look, show = 'both') {
  if (!cue.second) return cue;
  const above = look?.second?.place === 'above';
  const key = `${show} ${above}`;
  if (!drawn.has(cue)) drawn.set(cue, new Map());
  const made = drawn.get(cue);
  if (made.has(key)) return made.get(key);
  const { second, ...own } = cue;
  let item = own;
  if (show === 'second') { const { words, reveal, ...rest } = own; item = { ...rest, text: second, calm: true }; }
  else if (show !== 'first') {
    const [way, other] = directions(own.text, second);
    item = { ...own, own, text: above ? `${second}\n${own.text}` : `${own.text}\n${second}`, other: { text: second, above, ...(other && { way: other }) }, ...(way && { way }) };
  }
  made.set(key, item);
  return item;
}

// The state of the whole, from the state of the first line.
export function besideSecond(state, { own, other: { text: second, above, way }, way: first }) {
  const text = state.text ?? own.text;
  const by = above ? second.length + 1 : 0;
  const from = above ? 0 : text.length + 1;
  return { ...state, text: above ? `${second}\n${text}` : `${text}\n${second}`, shown: state.shown + by, accentFrom: state.accentFrom + by,
    ...(state.lit && { lit: { ...state.lit, from: state.lit.from + by, to: state.lit.to + by } }), ...(state.lines && { lines: state.lines.map((line) => ({ ...line, from: line.from + by, to: line.to + by })) }),
    ...(first && { way: first }), other: { from, to: from + second.length, ...(way && { way }) } };
}

// Both texts of a caption for a subtitle file.
export function subtitleText({ text, second }, show = 'both', above = false) {
  if (!second || show === 'first') return text;
  if (show === 'second') return second;
  return above ? `${second}\n${text}` : `${text}\n${second}`;
}

// How much of a text is written in Arabic letters, from 0 to 1.
export function arabicShare(text) {
  const letters = text.match(/\p{L}/gu) ?? [];
  return letters.length ? letters.filter((letter) => /\p{Script=Arabic}/u.test(letter)).length / letters.length : 0;
}
