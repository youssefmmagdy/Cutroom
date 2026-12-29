// Lines of different sizes, stacked as a block. Spaces become line breaks, so every word keeps its place in the text and its time.
export const stackKinds = Object.freeze({ block: 'Block', last: 'Last word big', key: 'Key word big', steps: 'Small and big' });
export const keySizes = Object.freeze([60, 220]);
const bounded = (value, low, high) => Math.max(low, Math.min(high, value));

export const cleanLines = (look) => ({ ...(Object.hasOwn(stackKinds, look?.stack ?? '') && { stack: look.stack }),
  ...(Number.isFinite(look?.keyScale) && Math.round(look.keyScale) !== 100 && { keyScale: Math.round(bounded(look.keyScale, ...keySizes)) }) });

// Roughly how wide letters are, in font sizes. It only has to be the same everywhere.
const widthOf = (text) => [...text].reduce((sum, letter) => sum + (/\p{M}|\u0640|\u200c|\u200f/u.test(letter) ? 0 : /[\u0600-\u06ff]/.test(letter) ? /[اأإآلدذرزو]/.test(letter) ? 0.36 : 0.58
  : /[ilj.,:;!|'’I ]/.test(letter) ? 0.32 : /[mwMW@%]/.test(letter) ? 0.92 : /[\p{Lu}\d]/u.test(letter) ? 0.7 : /[\u2e80-\uffff]/.test(letter) ? 1 : 0.58), 0);

// The words in this many lines that are as even as possible.
function even(words, count) {
  const wide = (from, to) => words.slice(from, to).reduce((sum, { width }) => sum + width + 0.3, -0.3);
  const mean = wide(0, words.length) / count;
  const best = Array.from({ length: count + 1 }, () => []);
  best[0][0] = { cost: 0 };
  for (let line = 1; line <= count; line++) for (let to = line; to <= words.length; to++) for (let from = line - 1; from < to; from++) {
    const before = best[line - 1][from];
    if (!before) continue;
    const cost = before.cost + (wide(from, to) - mean) ** 2;
    if (!best[line][to] || cost < best[line][to].cost) best[line][to] = { cost, from };
  }
  const lines = [];
  for (let [line, to] = [count, words.length]; line > 0; to = best[line--][to].from) lines.unshift([best[line][to].from, to]);
  return lines;
}
const small = (words, from, to) => { let letters = 0; for (let index = from; index < to; index++) letters += words[index].width + 0.3; return even(words.slice(from, to), Math.min(to - from, Math.max(1, Math.round(letters / 9)))).map(([a, b]) => [a + from, b + from]); };

// Where the lines go and how big each is. `isKey` finds the word that matters, and `room` is how wide a line may get, in font sizes.
export function stackLines(text, kind, { isKey = () => false, room = 12, letters } = {}) {
  const said = letters === 'upper' ? text.toUpperCase() : text;
  const words = [...text.matchAll(/\S+/g)].map((match) => ({ from: match.index, to: match.index + match[0].length, text: match[0], width: widthOf(said.length === text.length ? said.slice(match.index, match.index + match[0].length) : match[0]) }));
  if (words.length < 2) return { text, lines: [] };
  let lines;
  if (text.includes('\n')) {
    // Whoever broke the lines by hand knows why.
    lines = [[0, 0]];
    words.forEach((word, index) => { if (index && text.slice(words[index - 1].to, word.from).includes('\n')) lines.push([index, index]); lines.at(-1)[1] = index + 1; });
  } else if (kind === 'last') {
    const cut = words.length > 3 && words.at(-1).width < 1.6 ? words.length - 2 : words.length - 1;
    lines = [...small(words, 0, cut), [cut, words.length]];
  } else if (kind === 'key') {
    let at = words.findIndex((word) => isKey(word));
    if (at < 0) at = words.reduce((most, word, index) => word.width > words[most].width ? index : most, 0);
    lines = [...at ? small(words, 0, at) : [], [at, at + 1], ...at + 1 < words.length ? small(words, at + 1, words.length) : []];
  } else lines = even(words, words.length < 5 ? 2 : words.length < 8 ? 3 : 4);
  const widths = lines.map(([from, to]) => words.slice(from, to).reduce((sum, { width }) => sum + width + 0.3, -0.3));
  const widest = Math.max(...widths);
  const big = kind === 'last' ? lines.length - 1 : kind === 'key' ? lines.findIndex(([from, to]) => to - from === 1 && (words.slice(from, to).some(isKey) || widths.length && words[from].width === Math.max(...words.map(({ width }) => width)))) : -1;
  const sizes = widths.map((width, index) => {
    const wanted = kind === 'block' ? bounded(Math.max(widest, 4) / width, 0.8, 2) : kind === 'steps' ? index % 2 ? 1.5 : 0.85 : index === big ? 1.75 : 0.8;
    return Math.round(Math.min(wanted, Math.max(0.5, room / width)) * 100) / 100;
  });
  let result = text;
  for (const [from] of lines.slice(1)) { const at = words[from].from; result = `${result.slice(0, at - 1)}\n${result.slice(at)}`; }
  return { text: result, lines: lines.map(([from, to], index) => ({ from: index ? words[from].from : 0, to: words[to]?.from ?? text.length, size: sizes[index], ...(kind === 'block' ? index % 2 && { big: true } : (kind === 'steps' ? index % 2 : index === big) && { big: true }) })) };
}

// The size of the letters at this place.
export const lineAt = (lines, index) => lines?.find(({ from, to }) => index >= from && index < to);
