// How well something fits to what was typed. It knows English and Arabic, and forgives one wrong letter in a word.
const marks = /[\u0300-\u036f\u0610-\u061a\u0640\u064b-\u065f\u0670]/g;
const letters = { ى: 'ي', ة: 'ه', ء: '', ß: 'ss', ı: 'i' };

// The same word however it is written: without capitals, accents, vowel signs, hamza and the Arabic article.
export function plain(text) {
  const words = String(text ?? '');
  // Nearly everything is plain English, which needs only this.
  if (!/[^\0-\x7f·›…“”]/.test(words)) return words.toLowerCase().replaceAll("'", '').split(/[^a-z\d]+/).filter(Boolean).join(' ');
  return words.normalize('NFKD').replace(marks, '').toLowerCase().replace(/[ىةءßı]/g, (letter) => letters[letter])
    .replace(/[\u0660-\u0669]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0x630)).replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((word) => word.length > 3 && word.startsWith('ال') ? word.slice(2) : word).join(' ');
}

// Whether a word starts with what was typed when one letter is wrong, missing, too much, or changed places with the next one.
export function almost(typed, word) {
  if (typed.length < 4 || word.length < typed.length - 1) return false;
  let at = 0;
  while (at < typed.length && typed[at] === word[at]) at++;
  return word.startsWith(typed.slice(at + 1), at + 1) && word.length >= typed.length || word.startsWith(typed.slice(at), at + 1) || word.startsWith(typed.slice(at + 1), at) ||
    typed[at] === word[at + 1] && typed[at + 1] === word[at] && word.startsWith(typed.slice(at + 2), at + 2);
}

// Gets something ready for the search once. `others` are more names for the same thing, `more` are words that only help: its group, where it is.
export function prepared(entry, others = []) {
  const names = [entry.name, ...others].map(plain).filter((name, index, all) => name && all.indexOf(name) === index);
  return Object.assign(entry, { others, names, own: plain(entry.name), more: plain(`${entry.where ?? ''} ${entry.more ?? ''}`) });
}

const wordStart = (text, typed) => text.startsWith(typed) || text.includes(` ${typed}`);
const longer = (name, typed) => Math.min(24, (name.length - typed.length) * 0.6);

// A whole name against everything that was typed.
function nameScore(name, typed) {
  if (name === typed) return 1000;
  if (name.startsWith(typed)) return (name[typed.length] === ' ' ? 912 : 900) - longer(name, typed);
  if (name.includes(` ${typed}`)) return 800 - longer(name, typed);
  if (typed.length < 3) return 0;
  // "greenscreen" and "time lapse" are often written in the other way.
  if (typed.length > 4 && (name.includes(' ') || typed.includes(' ')) && name.replaceAll(' ', '').startsWith(typed.replaceAll(' ', ''))) return 780;
  return name.includes(typed) ? 600 - longer(name, typed) : 0;
}

// 0 when it does not fit. More is better: the start of a name, then the start of a word, then inside, then one wrong letter.
export function score(entry, typed, words = typed.split(' ')) {
  let best = 0;
  for (const name of entry.names) {
    const found = nameScore(name, typed);
    if (found) best = Math.max(best, name === entry.own ? found : found - 25);
  }
  // What was said is searched as it is: guessing among thousands of captions finds too much.
  if (best >= 600 || entry.exact) return best || (words.length > 1 && words.every((word) => entry.own.includes(word)) ? 620 : 0);
  // Several words may be anywhere, also in the group of the thing: "red title", "transition glitch".
  let sum = 0;
  for (const word of words) {
    let one = 0;
    for (const name of entry.names) {
      if (wordStart(name, word)) one = Math.max(one, name === entry.own ? 1 : 0.94);
      else if (word.length > 2 && name.includes(word)) one = Math.max(one, 0.7);
    }
    if (one < 0.6 && wordStart(entry.more, word)) one = 0.6;
    if (!one && word.length > 3) for (const name of entry.names) if (name.split(' ').some((part) => almost(word, part))) one = name === entry.own ? 0.4 : 0.36;
    if (!one) return best;
    sum += one;
  }
  return Math.max(best, 700 * sum / words.length - longer(entry.own, typed) / 4);
}

// The best ones first. What fits equally well stays in the order of its kind.
export function ranked(entries, text, { weight = () => 0, limit = 60, blocked = () => false } = {}) {
  const typed = plain(text);
  if (!typed) return { found: 0, list: [] };
  const words = typed.split(' ');
  const list = [];
  for (const entry of entries) {
    const points = score(entry, typed, words);
    if (points) list.push({ entry, points: points + weight(entry) });
  }
  list.sort((a, b) => b.points - a.points);
  // Of two things that fit alike, the one that can be used now comes first. A tool for every day whose whole name was typed stays first and says what it needs.
  const best = list.slice(0, limit);
  for (const item of best) if (item.points < 1050 && blocked(item.entry)) item.points -= 130;
  best.sort((a, b) => b.points - a.points);
  return { found: list.length, list: best.map(({ entry }) => entry) };
}

// The other name that made something fit, when its own name does not explain it.
export function because(entry, text) {
  const typed = plain(text);
  if (!typed || !entry.others.length || typed.split(' ').every((word) => entry.own.includes(word))) return '';
  let [best, name] = [0, ''];
  for (const other of entry.others) {
    const points = score({ names: [plain(other)], own: '', more: '' }, typed);
    if (points > best) [best, name] = [points, other];
  }
  return name;
}
