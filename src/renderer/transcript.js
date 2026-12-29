// What people say, as words with a place on the timeline. The words are kept in seconds of their file, so they are still right
// after a clip was cut, moved or made faster.
import { joined } from './cuts.js';
import { elapsedAt, isFrozen, roundTime, sourceAt } from './project-model.js';
import { placesOf, plainWord, shareTime } from './words.js';

export { plainWord };

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// The words of a caption with their times on the timeline. A sign that stands alone belongs to the word before it.
export function wordsOfCue(cue) {
  const timed = [];
  for (const match of cue.text.matchAll(/\S+/g)) {
    if (!/[\p{L}\p{N}]/u.test(match[0]) && timed.length) { timed.at(-1).text += ` ${match[0]}`; continue; }
    const said = cue.words?.filter(({ from, to }) => from < match.index + match[0].length && to > match.index) ?? [];
    timed.push({ text: match[0], time: said.length ? [cue.start + said[0].start, cue.start + said.at(-1).end] : undefined });
  }
  // Words without a time share the room between their neighbours, longer ones more of it.
  for (let index = 0; index < timed.length; index++) {
    if (timed[index].time) continue;
    let last = index;
    while (last + 1 < timed.length && !timed[last + 1].time) last++;
    let at = timed[index - 1]?.time[1] ?? cue.start;
    const room = Math.max(0, (timed[last + 1]?.time[0] ?? cue.end) - at);
    const letters = timed.slice(index, last + 1).reduce((sum, { text }) => sum + text.length + 1, 0);
    for (let place = index; place <= last; place++) {
      const length = room * (timed[place].text.length + 1) / letters;
      timed[place].time = [at, at + length];
      at += length;
    }
    index = last;
  }
  return timed.map(({ text, time }) => ({ text, start: roundTime(time[0]), end: roundTime(time[1]) }));
}

// The same caption with another text. Words that stayed keep their time, a corrected word takes over the one it stands for,
// and new words share the time between their neighbours.
export function rewordCaption(cue, text) {
  const { words: old, ...rest } = cue;
  if (!old?.length) return { ...rest, text };
  const before = wordsOfCue(cue).map(({ text: word, start, end }) => ({ plain: plainWord(word), start: start - cue.start, end: end - cue.start }));
  const after = placesOf(text).map((place) => ({ ...place, plain: plainWord(text.slice(place.from, place.to)) }));
  // The longest row of words that both texts have in the same order.
  const length = Array.from({ length: before.length + 1 }, () => new Uint16Array(after.length + 1));
  for (let a = before.length - 1; a >= 0; a--) for (let b = after.length - 1; b >= 0; b--) length[a][b] = before[a].plain === after[b].plain ? length[a + 1][b + 1] + 1 : Math.max(length[a + 1][b], length[a][b + 1]);
  const pairs = [];
  for (let a = 0, b = 0; a < before.length && b < after.length;) {
    if (before[a].plain === after[b].plain) pairs.push([a++, b++]);
    else if (length[a + 1][b] >= length[a][b + 1]) a++;
    else b++;
  }
  const words = [];
  let [lastA, lastB] = [-1, -1];
  for (const [a, b] of [...pairs, [before.length, after.length]]) {
    const added = after.slice(lastB + 1, b);
    const gone = before.slice(lastA + 1, a);
    if (added.length && added.length === gone.length) words.push(...added.map((place, index) => ({ ...place, start: gone[index].start, end: gone[index].end })));
    else if (added.length) {
      let from = words.at(-1)?.end ?? 0;
      const until = before[a]?.start ?? cue.end - cue.start;
      // Without a gap, the word before gives some of its time.
      if (until - from < 0.08 * added.length && words.length) { const giver = words.pop(); added.unshift(giver); from = giver.start; }
      words.push(...shareTime(added, from, until));
    }
    if (b < after.length) words.push({ ...after[b], start: before[a].start, end: before[a].end });
    [lastA, lastB] = [a, b];
  }
  const timed = words.map(({ from, to, start, end }) => ({ from, to, start: roundTime(start), end: roundTime(end) })).filter(({ start, end }) => end > start);
  return { ...rest, text, ...(timed.length && { words: timed }) };
}

// A caption that somebody typed gets the times of the words that are heard while it is shown. When it says something else, such
// as a translation, it stays without.
export function timedCaption(cue, heard) {
  const plain = placesOf(cue.text).map(({ from, to }) => plainWord(cue.text.slice(from, to)));
  for (const room of [0.05, 0.4]) {
    const near = heard.filter(({ start, end }) => { const middle = (start + end) / 2; return middle > cue.start - room && middle < cue.end + room; });
    const said = new Set(near.map(({ text }) => plainWord(text)));
    if (!plain.length || plain.filter((word) => said.has(word)).length < plain.length * 0.6) continue;
    let text = '';
    const words = near.map((word) => {
      if (text) text += ' ';
      const from = text.length;
      text += word.text;
      return { from, to: text.length, start: word.start - cue.start, end: word.end - cue.start };
    });
    const length = cue.end - cue.start;
    const timed = (rewordCaption({ ...cue, text, words }, cue.text).words ?? []).map(({ from, to, start, end }) => ({ from, to, start: roundTime(clamp(start, 0, length)), end: roundTime(clamp(end, 0, length)) })).filter(({ start, end }) => end > start);
    if (timed.length) return { ...cue, words: timed };
  }
  return cue;
}

// The words of captions that were made from one or more files. `parts` says which stretch of the sound came from which file.
export function wordsOfParts(captions, parts) {
  const words = new Map(parts.map(({ id }) => [id, []]));
  for (const cue of captions) {
    for (const { text, ...time } of wordsOfCue(cue)) {
      const middle = (time.start + time.end) / 2;
      const part = parts.find(({ start, length }) => middle >= start && middle < start + length);
      if (!part) continue;
      const [start, end] = [time.start, time.end].map((at) => roundTime(clamp(at - part.start, 0, part.length) + part.from));
      if (end > start) words.get(part.id).push({ text, start, end });
    }
  }
  for (const list of words.values()) list.sort((a, b) => a.start - b.start);
  return words;
}

// The items that people talk in, as far as anybody knows: heard on the timeline and with words or speech in their file.
// Voice-overs and spoken texts that were made in Cutroom.
export const spokenFile = /^(voice-over|speech|recording)\b/i;
export const audible = (entries, assets) => entries.filter(({ clip, track }) => !track.muted && !clip.muted && !clip.off && !isFrozen(clip) && (clip.volume > 0 || clip.keys?.volume) && assets.get(clip.assetId)?.hasAudio && !assets.get(clip.assetId).missing);

// Videos talk, and so does a voice that was recorded here. Other sound files are music, unless there is nothing else.
const speaker = ({ kind, name }) => kind === 'video' || spokenFile.test(name ?? '');
export const talks = (asset, list) => speaker(asset) || !list.some(speaker);
export function talkers(entries, assets) {
  const assetOf = ({ clip }) => assets.get(clip.assetId);
  const heard = audible(entries, assets).filter((entry) => !assetOf(entry).soundKey && !entry.clip.assetId.startsWith('sound-'));
  const list = heard.map(assetOf);
  return heard.filter((entry) => talks(assetOf(entry), list));
}

// The words that are heard on the timeline, in order. `clip` and `index` say which word of which item it is.
export function timelineWords(entries, transcripts) {
  const words = [];
  for (const { clip, start, end } of entries) {
    const said = transcripts.get(clip.assetId)?.words ?? [];
    let [low, high] = [0, said.length];
    while (low < high) { const middle = (low + high) >> 1; if (said[middle].end <= clip.in) low = middle + 1; else high = middle; }
    for (let index = low; index < said.length && said[index].start < clip.out; index++) {
      const word = said[index];
      const middle = (word.start + word.end) / 2;
      if (middle < clip.in || middle >= clip.out) continue;
      const [from, to] = [start + elapsedAt(clip, Math.max(clip.in, word.start)), start + elapsedAt(clip, Math.min(clip.out, word.end))];
      words.push({ text: word.text, start: roundTime(Math.max(start, from)), end: roundTime(Math.min(end, to)), clip: clip.id, index });
    }
  }
  return words.sort((a, b) => a.start - b.start || a.end - b.end);
}

// Which parts of the items on the timeline nobody has listened to yet: the file and the stretch of it that is used.
export function unheard(entries, transcripts, assets) {
  const wanted = new Map();
  for (const { clip } of entries) {
    const known = transcripts.get(clip.assetId);
    if (known && known.from <= clip.in + 0.3 && known.to >= Math.min(clip.out, assets.get(clip.assetId)?.duration ?? Infinity) - 0.3) continue;
    const old = wanted.get(clip.assetId) ?? { id: clip.assetId, from: known?.from ?? Infinity, to: known?.to ?? -Infinity };
    wanted.set(clip.assetId, { ...old, from: Math.min(old.from, clip.in), to: Math.max(old.to, clip.out) });
  }
  return [...wanted.values()].map(({ id, from, to }) => {
    const { duration } = assets.get(id);
    // Little more than what is used is worth hearing at once: the clip can then get longer without another wait.
    const whole = duration <= 180 || to - from >= duration * 0.6;
    return { id, from: whole ? 0 : roundTime(Math.max(0, from - 5)), to: whole ? duration : roundTime(Math.min(duration, to + 5)) };
  });
}

// English and German share their letters, so a few common words decide.
export function languageOf(words) {
  const plain = words.slice(0, 600).map(({ text }) => plainWord(text));
  const count = (list) => { const set = new Set(list); return plain.filter((word) => set.has(word)).length; };
  if (plain.filter((word) => /[\u0600-\u06ff]/.test(word)).length > plain.length / 2) return 'ar';
  return count(['der', 'die', 'das', 'und', 'ist', 'nicht', 'ich', 'wir', 'ein', 'eine', 'auch', 'mit', 'auf', 'für', 'zu']) > count(['the', 'and', 'is', 'you', 'i', 'to', 'of', 'a', 'it', 'we', 'that', 'this', 'in', 'for']) ? 'de' : 'en';
}

// Sounds that are never a word, and words that are only sometimes empty.
const hesitations = {
  en: ['um', 'umm', 'ummm', 'uh', 'uhh', 'uhm', 'erm', 'er', 'hmm', 'hm', 'mm', 'mmm', 'mhm', 'ah', 'ahh', 'eh', 'uhhuh'],
  de: ['äh', 'ähh', 'ähm', 'ähmm', 'öh', 'öhm', 'ehm', 'em', 'hm', 'hmm', 'mhm', 'mm', 'uh', 'um', 'ah'],
  ar: ['اهه', 'اههه', 'ااه', 'امم', 'اممم', 'امممم', 'ممم', 'مم', 'مممم', 'همم', 'هممم', 'ااا', 'اااا', 'ايييه']
};
const emptyWords = {
  en: ['like', 'you know', 'i mean', 'basically', 'actually', 'literally', 'honestly', 'obviously', 'kind of', 'sort of', 'right', 'okay', 'so yeah'],
  de: ['halt', 'quasi', 'sozusagen', 'irgendwie', 'eigentlich', 'sag ich mal', 'ich mein', 'ich meine', 'genau', 'also', 'ne', 'tja', 'weißt du'],
  ar: ['يعني', 'اه', 'طيب', 'تمام', 'بصراحه', 'في الحقيقه', 'اساسا', 'زي ما تقول', 'نوعا ما', 'اوكي', 'مثلا', 'بقي']
};

const setApart = (words, first, last) => {
  const [before, after] = [words[first - 1], words[last + 1]];
  const early = !before || /[,.;:!?…،؛؟-]$/u.test(before.text) || words[first].start - before.end >= 0.2;
  const late = !after || /[,.;:!?…،؛؟-]$/u.test(words[last].text) || after.start - words[last].end >= 0.2;
  return early && late;
};

// Filler words as { first, last, sure }. An empty word only counts where it stands apart, so "I like it" stays.
export function fillersIn(words, language = languageOf(words)) {
  const plain = words.map(({ text }) => plainWord(text));
  const sure = new Set(hesitations[language] ?? hesitations.en);
  const phrases = (emptyWords[language] ?? emptyWords.en).map((phrase) => phrase.split(' ')).sort((a, b) => b.length - a.length);
  const found = [];
  for (let index = 0; index < words.length; index++) {
    if (sure.has(plain[index])) { found.push({ first: index, last: index, sure: true }); continue; }
    const phrase = phrases.find((list) => list.every((word, offset) => plain[index + offset] === word) && setApart(words, index, index + list.length - 1));
    if (!phrase) continue;
    found.push({ first: index, last: index + phrase.length - 1, sure: false });
    index += phrase.length - 1;
  }
  return found;
}

// Little words that people say twice while they think. Other words are said twice on purpose: "very very", "شوية شوية".
const stuttered = new Set(('the a an i we you he she it they to of in on at and but or so is was are my your this that for with if when because can will do der die das ein eine ich wir du er sie es und oder aber ist war ' +
  'mein dein dass wenn weil mit von zu im am kann في من علي الي عن انا احنا نحن هو هي انت ان ده دي هذا هذه و او بس لو عشان لان مع ما كان').split(' '));
const longestTake = 45;

function sharedWords(a, b) {
  // The longest run of words that both have in the same order.
  let row = new Array(b.length + 1).fill(0);
  for (const word of a) {
    const next = [0];
    for (let index = 0; index < b.length; index++) next.push(word === b[index] ? row[index] + 1 : Math.max(row[index + 1], next[index]));
    row = next;
  }
  return row[b.length];
}

// Earlier tries of something that is said again, as { first, last, again }: the last try is the one that stays.
export function repeatsIn(words) {
  const plain = words.map(({ text }) => plainWord(text));
  const found = [];
  const breakBefore = (index) => !index || /[.!?…؟]$/u.test(words[index - 1].text) || words[index].start - words[index - 1].end >= 0.25;
  for (let first = 0; first < words.length; first++) {
    let again;
    // A few words said twice in a row.
    for (const length of [4, 3, 2, 1]) {
      const other = first + length;
      if (other + length > words.length || !plain.slice(first, other).every((word, offset) => word && word === plain[other + offset])) continue;
      if (words[other].start - words[other - 1].end > 3) continue;
      if (length === 1 && !stuttered.has(plain[first])) continue;
      if (length > 1 && new Set(plain.slice(first, other)).size === 1) continue;
      again = other;
      break;
    }
    // A sentence that was started, dropped and started again.
    for (let other = first + 3; !again && other + 3 <= words.length && other - first <= longestTake && words[other].start - words[first].start < 45; other++) {
      if (![0, 1, 2].every((offset) => plain[first + offset] && plain[first + offset] === plain[other + offset]) || !breakBefore(other)) continue;
      const earlier = plain.slice(first, other);
      const later = plain.slice(other, other + earlier.length + 4);
      // What comes after the start has to be the same too, or the first try stopped early.
      const alike = sharedWords(earlier, later) / earlier.length;
      if (alike >= (earlier.length <= 6 ? 0.75 : 0.6)) again = other;
    }
    if (again === undefined) continue;
    found.push({ first, last: again - 1, again });
    first = again - 1;
  }
  return found;
}

// Short sounds in the speech that belong to no word: an "um" that the speech engine left out, a cough, a breath.
export function wordless(speech, words, regions) {
  return joined(speech, 0.05).filter(({ start, end }) => end - start >= 0.12 && end - start <= 2 && regions.some((region) => start >= region.start - 0.01 && end <= region.end + 0.01) &&
    !words.some((word) => word.start < end + 0.12 && word.end > start - 0.12)).map(({ start, end }) => ({ start: roundTime(start), end: roundTime(end) }));
}

// How loud the timeline is at a moment, from the waves of the files: a hundred values from 0 to 255 for each second.
export function loudnessOf(entries, peaksOf) {
  return (time) => {
    let loud = 0;
    for (const entry of entries) {
      if (time < entry.start || time >= entry.end) continue;
      loud = Math.max(loud, peaksOf(entry.clip.assetId)?.[Math.floor(sourceAt(entry, time) * 100)] ?? 0);
    }
    return loud;
  };
}

// The quiet stretch between two moments, or the quietest moment when the talking goes straight on.
function quietBetween(from, to, wanted, loud) {
  const step = 0.01;
  const values = Array.from({ length: Math.max(1, Math.round((to - from) / step)) }, (_, index) => loud(from + (index + 0.5) * step));
  const limit = Math.max(3, values.reduce((most, value) => Math.max(most, value), 0) * 0.12);
  const spans = [];
  for (const [index, value] of values.entries()) {
    if (value > limit) continue;
    const last = spans.at(-1);
    if (last && index - last[1] <= 1) last[1] = index + 1;
    else spans.push([index, index + 1]);
  }
  const longest = spans.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
  if (longest && longest[1] - longest[0] >= 4) return [from + longest[0] * step, from + longest[1] * step];
  const smooth = values.map((value, index) => (values[index - 1] ?? value) + value + (values[index + 1] ?? value) + Math.abs(from + index * step - wanted) * 60);
  const at = from + (smooth.indexOf(smooth.reduce((least, value) => Math.min(least, value), Infinity)) + 0.5) * step;
  return [at, at];
}

// The piece of time to cut so that some words go and the ones beside them stay whole. The cut lies in the quiet between words,
// and a breath of `keep` seconds stays between what is left: a little longer after the end of a sentence.
export function pieceAround(words, first, last, { loud = () => 0, regions = [], duration = Infinity, keep = 0.22 } = {}) {
  const middle = ({ start, end }) => (start + end) / 2;
  const [head, tail] = [words[first], words[last]];
  const [before, after] = [words[first - 1], words[last + 1]];
  const region = regions.find(({ start, end }) => middle(head) >= start && middle(head) <= end) ?? { start: 0, end: duration };
  const home = regions.find(({ start, end }) => middle(tail) >= start && middle(tail) <= end) ?? region;
  const [follows, goesOn] = [before && before.end > region.start - 0.01, after && after.start < home.end + 0.01];
  const left = follows ? quietBetween(middle(before), middle(head), head.start, loud) : [];
  const right = goesOn ? quietBetween(middle(tail), middle(after), after.start, loud) : [];
  const close = keep * 0.55 + (!before || /[.!?…؟]$/u.test(before.text) ? 0.08 : 0);
  // At the ends of a clip the rest goes along, unless it is so long that something else may be shown there.
  const start = follows ? Math.min(left[1], left[0] + close) : Math.max(region.start, head.start - 1);
  const end = goesOn ? Math.max(right[0], right[1] - keep * 0.45) : Math.min(home.end, tail.end + 1);
  return end - start > 0.02 ? { start: roundTime(start), end: roundTime(end) } : { start: roundTime(head.start), end: roundTime(tail.end) };
}

// Words that are cut together: neighbours in one list become one piece.
export function groupsOf(chosen) {
  const groups = [];
  for (const index of [...chosen].sort((a, b) => a - b)) {
    const last = groups.at(-1);
    if (last && index === last.last + 1) last.last = index;
    else groups.push({ first: index, last: index });
  }
  return groups;
}

// Paragraphs for reading: a new one after a long pause, and after a full stop once there are enough words.
export function paragraphs(words, pause = 1.2) {
  const list = [];
  let from = 0;
  for (let index = 1; index <= words.length; index++) {
    const before = words[index - 1];
    const gap = words[index] ? words[index].start - before.end : Infinity;
    if (gap >= pause || index - from >= 24 && /[.!?…؟]$/u.test(before.text) || index - from >= 90) { list.push({ first: from, last: index - 1 }); from = index; }
  }
  return list;
}
export const textOf = (words, first, last) => words.slice(first, last + 1).map(({ text }) => text).join(' ');
