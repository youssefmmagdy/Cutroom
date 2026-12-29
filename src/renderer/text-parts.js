// When each letter, word or line of a text comes, goes and repeats, and where it stands then. The preview moves its layers
// with this and the export moves its pictures with it, so both show the same.
import { settled, textMotion } from './caption-styles.js';
import { clipMotion } from './project-model.js';

export const partLevels = ['letter', 'word', 'line'];
// Letters of these scripts hang together, so none of them ever moves alone.
export const joinedScript = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Mongolian}\p{Script=Nko}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}]/u;
const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// The letters and words of a text by their places in it. Spaces belong to no part.
export function unitsOf(text) {
  let count = 0;
  return [...text.matchAll(/\S+/g)].map((match) => {
    const from = match.index;
    const parts = [...letters.segment(match[0])].map(({ index, segment }) => ({ index: count++, from: from + index, to: from + index + segment.length }));
    return { from, to: from + match[0].length, letters: parts, joined: joinedScript.test(match[0]) };
  });
}

// The turn of each part. Parts with the same number move together.
const known = new Map();
export function ranksOf(count, order = 'start') {
  const key = `${count} ${order}`;
  if (!known.has(key)) {
    let list = Array.from({ length: count }, (_, index) => index);
    if (order === 'end') list.reverse();
    if (order === 'middle') list = list.map((index) => Math.floor(Math.abs(index - (count - 1) / 2)));
    if (order === 'mixed') {
      // Always the same mix for the same number of parts, so every picture of it agrees.
      let seed = 7 + count;
      for (let index = count - 1; index > 0; index--) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        const other = Math.floor(seed / 2147483648 * (index + 1));
        [list[index], list[other]] = [list[other], list[index]];
      }
    }
    known.set(key, list);
  }
  return known.get(key);
}

// All parts together need `time`. Each one starts when the one before it has done the part of its way that does not overlap.
export function partTiming(count, { order, overlap = 0 }, time) {
  const ranks = ranksOf(count, order);
  const last = ranks.reduce((most, rank) => Math.max(most, rank), 0);
  const each = time / (1 + last * (1 - overlap));
  return { ranks, last, each, step: each * (1 - overlap) };
}
const share = (value) => Math.max(0, Math.min(1, value));

const multiply = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
// A movement around the middle of a part. On a bent line the part stands at an angle, and up is away from the line there.
function around({ x, y, angle: lean = 0 }, { x: right, y: down, angle, scale, wide }) {
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  const turned = [Math.cos(angle) * scale * wide, Math.sin(angle) * scale * wide, -Math.sin(angle) * scale, Math.cos(angle) * scale, right, down];
  return multiply(multiply([cos, sin, -sin, cos, x, y], turned), multiply([cos, -sin, sin, cos, 0, 0], [1, 0, 0, 1, -x, -y]));
}

// Where every piece is at this moment: { matrix, opacity, blur, reveal }, in font sizes. A piece knows its number and its middle on
// each level; `letters` are the ones of a joined word, which is uncovered from one end to the other.
export function pieceStates(pieces, counts, look, { elapsed, length, in: entrance, out: exit }) {
  const [come, go] = [entrance && partTiming(counts[look.inParts.by], look.inParts, entrance), exit && partTiming(counts[look.outParts.by], look.outParts, exit)];
  const loop = look.loop && look.loopParts?.by && { ...partTiming(counts[look.loopParts.by], look.loopParts, 1), time: look.loop.duration };
  const entered = (index) => come ? share((elapsed - come.ranks[index] * come.step) / come.each) : 1;
  // Joined letters are uncovered one after another without overlap, or there would be holes between them.
  const single = (timing, time, index) => share(time / (timing.step * timing.last + timing.each) * (timing.last + 1) - timing.ranks[index]);
  const left = (index) => go ? share((length - exit + go.ranks[index] * go.step + go.each - elapsed) / go.each) : 1;
  return pieces.map((piece) => {
    // What lies behind all letters is there as soon as the first of them comes.
    if (piece.back) return { matrix: [1, 0, 0, 1, 0, 0], blur: 0, opacity: Math.min(entrance ? share(elapsed / Math.min(0.2, entrance)) : 1, exit ? share((length - elapsed) / Math.min(0.2, exit)) : 1) };
    let matrix = [1, 0, 0, 1, 0, 0];
    let [opacity, blur, reveal] = [1, 0];
    const move = (place, state) => {
      const motion = textMotion(state);
      matrix = multiply(around(place, motion), matrix);
      opacity *= motion.opacity;
      blur = Math.max(blur, motion.blur);
    };
    if (loop) {
      const place = piece.levels[look.loopParts.by];
      const late = loop.ranks[place.index] * (1 - look.loopParts.overlap) * loop.time;
      const time = elapsed - late;
      move(place, { entering: 1, turn: clipMotion({ motionLoop: look.loop }, time < 0 ? time + Math.ceil(-time / loop.time) * loop.time : time, 0) });
    }
    const [inAt, outAt] = [come && piece.levels[look.inParts.by], go && piece.levels[look.outParts.by]];
    const [here, gone] = [inAt ? entered(inAt.index) : 1, outAt ? left(outAt.index) : 1];
    const going = gone < here;
    const parts = going ? look.outParts : look.inParts;
    if (piece.letters && (going ? go : come) && parts.by === 'letter') reveal = uncovered(piece, going ? (index) => 1 - single(go, elapsed - length + exit, index) : (index) => single(come, elapsed, index), (going ? go : come).ranks, going);
    else if (Math.min(here, gone) < 1) {
      const animation = going ? look.exit : look.animation;
      move(going ? outAt : inAt, { animation, entering: settled(animation, going ? gone : here) });
    }
    return { matrix, opacity, blur, reveal };
  });
}

// The stretches of a joined word that can be seen, as [from, to] across. Letters that touch make one stretch, so no seam shows between them.
function uncovered({ letters: list }, seen, ranks, going) {
  const stretches = [];
  for (const [at, { index, x0, x1 }] of list.entries()) {
    const part = seen(index);
    if (!part) continue;
    // It grows from the side of the letter that came before it, and shrinks to the side of the one that goes after it.
    const [before, after] = [list[at - 1], list[at + 1]].map((other) => other && ranks[other.index]);
    const fromStart = going ? !(after > ranks[index]) && before > ranks[index] : !(after < ranks[index]);
    // Letter by letter to the left in these scripts, to the right in others.
    const next = list[at + 1] ?? list[at - 1];
    const leftward = !next || (list[at + 1] ? next.x0 < x0 : next.x0 > x0);
    const size = (x1 - x0) * part;
    const [from, to] = fromStart === leftward ? [x1 - size, x1] : [x0, x0 + size];
    stretches.push([from, to]);
  }
  stretches.sort((a, b) => a[0] - b[0]);
  const joined = [];
  for (const [from, to] of stretches) {
    const last = joined.at(-1);
    if (last && from - last[1] < 0.01) last[1] = Math.max(last[1], to);
    else joined.push([from, to]);
  }
  return joined;
}
