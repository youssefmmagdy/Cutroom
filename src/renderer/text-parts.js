// When each letter, word or line of a text comes, goes and repeats, and where it stands then. The preview moves its layers
// with this and the export moves its pictures with it, so both show the same.
import { loopTurn, settled, textMotion } from './caption-styles.js';
import { fitted, needsBox, partsIn, textMoves } from './text-moves.js';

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
function around({ x, y, angle: lean = 0, w = 0, h = 0 }, motion) {
  const { x: right, y: down, angle, scale, wide, high = 1, skew = 0 } = motion;
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  if (skew || high !== 1 || needsBox(motion)) {
    const { right: across, down: deep, pivot: [px, py] = [0, 0], clip } = fitted(motion, { x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 });
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const slanted = [c * scale * wide, s * scale * wide, (c * skew - s) * scale * high, (s * skew + c) * scale * high, 0, 0];
    const moved = multiply(multiply([1, 0, 0, 1, right + px, down + py], slanted), [1, 0, 0, 1, across - px, deep - py]);
    const matrix = multiply(multiply([cos, sin, -sin, cos, x, y], moved), multiply([cos, -sin, sin, cos, 0, 0], [1, 0, 0, 1, -x, -y]));
    return { matrix, clip: clip?.map(([left, top]) => [x + left * cos - top * sin, y + left * sin + top * cos]) };
  }
  const turned = [Math.cos(angle) * scale * wide, Math.sin(angle) * scale * wide, -Math.sin(angle) * scale, Math.cos(angle) * scale, right, down];
  return { matrix: multiply(multiply([cos, sin, -sin, cos, x, y], turned), multiply([cos, -sin, sin, cos, 0, 0], [1, 0, 0, 1, -x, -y])) };
}

// Where every piece is at this moment: { matrix, opacity, blur, fringe, light, clip, reveal }, in font sizes. A piece knows its number and its middle on
// each level; `letters` are the ones of a joined word, which is uncovered from one end to the other.
export function pieceStates(pieces, counts, look, { elapsed, length, in: entrance, out: exit }) {
  const { in: inParts, out: outParts, loop: loopParts } = partsIn(look);
  const [come, go] = [entrance && partTiming(counts[inParts.by], inParts, entrance), exit && partTiming(counts[outParts.by], outParts, exit)];
  const loop = look.loop && loopParts?.by && { ...partTiming(counts[loopParts.by], loopParts, 1), time: look.loop.duration };
  const partAt = (by, index) => ({ index, count: counts[by], side: counts[by] > 1 ? index / (counts[by] - 1) * 2 - 1 : 0 });
  const entered = (index) => come ? share((elapsed - come.ranks[index] * come.step) / come.each) : 1;
  // Joined letters are uncovered one after another without overlap, or there would be holes between them.
  const single = (timing, time, index) => share(time / (timing.step * timing.last + timing.each) * (timing.last + 1) - timing.ranks[index]);
  const left = (index) => go ? share((length - exit + go.ranks[index] * go.step + go.each - elapsed) / go.each) : 1;
  return pieces.map((piece) => {
    // What lies behind all letters is there as soon as the first of them comes.
    if (piece.back) return { matrix: [1, 0, 0, 1, 0, 0], blur: 0, opacity: Math.min(entrance ? share(elapsed / Math.min(0.2, entrance)) : 1, exit ? share((length - elapsed) / Math.min(0.2, exit)) : 1) };
    let matrix = [1, 0, 0, 1, 0, 0];
    let [opacity, blur, reveal, clip, fringe, light] = [1, 0];
    const move = (place, state, by) => {
      const motion = textMotion(state, partAt(by, place.index));
      const way = around(place, motion);
      matrix = multiply(way.matrix, matrix);
      clip ??= way.clip;
      fringe ??= motion.fringe;
      light ??= motion.light;
      opacity *= motion.opacity;
      blur = Math.max(blur, motion.blur);
    };
    if (loop) {
      const place = piece.levels[loopParts.by];
      const late = loop.ranks[place.index] * (1 - loopParts.overlap) * loop.time;
      const time = elapsed - late;
      move(place, { entering: 1, turn: loopTurn(look.loop, time < 0 ? time + Math.ceil(-time / loop.time) * loop.time : time) }, loopParts.by);
    }
    const [inAt, outAt] = [come && piece.levels[inParts.by], go && piece.levels[outParts.by]];
    const [here, gone] = [inAt ? entered(inAt.index) : 1, outAt ? left(outAt.index) : 1];
    const going = gone < here;
    const parts = going ? outParts : inParts;
    if (piece.letters && (going ? go : come) && parts.by === 'letter') {
      const seen = going ? (index) => 1 - single(go, elapsed - length + exit, index) : (index) => single(come, elapsed, index);
      const animation = going ? look.exit : look.animation;
      const own = textMoves[animation];
      // A joined word makes the newer movements too, as one part, while its letters are uncovered.
      if (own) {
        const progress = piece.letters.reduce((sum, { index }) => sum + (going ? left(index) : entered(index)), 0) / piece.letters.length;
        if (progress < 1) move(going ? outAt : inAt, { animation, entering: progress }, 'letter');
      }
      // It comes as a whole where uncovering would cut it twice or leave holes in it, and where all parts come together.
      if (!own || own.group === 'Uncovered' || !clip && parts.order !== 'mixed' && parts.overlap < 1) { clip = undefined; reveal = uncovered(piece, seen, (going ? go : come).ranks, going); }
    } else if (Math.min(here, gone) < 1) {
      const animation = going ? look.exit : look.animation;
      move(going ? outAt : inAt, { animation, entering: settled(animation, going ? gone : here) }, parts.by);
    }
    return { matrix, opacity, blur, reveal, clip, fringe, light };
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
