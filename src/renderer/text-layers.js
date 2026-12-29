// Texts with a shadow, glow or gradient of their own, bent texts, and texts whose parts move alone. The line is always laid out as a
// whole by the page; what moves or bends are copies of it that show only a part. So Arabic stays joined and every line keeps its order.
import { captionPlacement, captionStyles, textBubbles, textRuns } from './caption-styles.js';
import { gradientFill, shadeFilter, shadesOf } from './text-looks.js';
import { motionFilter } from './text-moves.js';
import { pieceStates, unitsOf } from './text-parts.js';

export const cutTo = (points) => `polygon(${points.map(([x, y]) => `${x.toFixed(4)}em ${y.toFixed(4)}em`).join(', ')})`;
const make = (name) => Object.assign(document.createElement('span'), { className: name });
// Room around a part for outlines, slanted letters and marks that reach outside it, in font sizes.
const slack = 0.4;
// So many letters can move alone. In a longer text the words do.
const mostLetters = 160;

export function createLayers({ element, motion, ink, drawRuns }) {
  let pieces;
  let counts;
  let look;
  let shades;

  function clear() {
    pieces = undefined;
    for (const extra of [...motion.children]) if (extra !== ink) extra.remove();
    ink.classList.remove('caption-base');
    motion.classList.remove('caption-straight');
    motion.style.height = motion.style.top = '';
  }

  // Lays the text out and draws what it needs. False when the page has not laid it out yet, so it has to be drawn again.
  function build(item, words, appearance, state, bubble) {
    clear();
    look = appearance;
    const style = captionStyles[appearance.style];
    shades = shadesOf(style, appearance);
    const filled = Boolean(appearance.gradient || style.gradient && appearance.color === style.color);
    const pattern = filled && !appearance.gradient;
    const stroked = filled && (appearance.gradient || style.rich ? (appearance.stroke ?? style.stroke) > 0 : appearance.stroke > 0);
    element.style.setProperty('--caption-fill', filled ? gradientFill(appearance, style) : 'none');
    element.style.setProperty('--caption-fill-size', pattern && style.pattern || 'auto');
    element.style.setProperty('--caption-fill-place', pattern && style.place || '0 0');
    const runs = textRuns(words, state, appearance.keywords);
    // The runs, with everything outside of these places hidden.
    const only = (places) => runs.flatMap((run) => {
      const cuts = [run.from, ...places.flatMap(({ from, to }) => [from, to]).filter((cut) => cut > run.from && cut < run.to), run.to];
      return cuts.slice(0, -1).map((cut, index) => ({ ...run, from: cut, to: cuts[index + 1], hidden: run.hidden || !places.some(({ from, to }) => cut >= from && cut < to) }));
    });
    const lettersOf = (list, name = '') => { const letters = make(`caption-letters ${name}`); letters.append(...drawRuns(words, list, state)); return letters; };
    // A gradient lies in the letters, so an outline needs a copy of its own under it.
    const under = pattern && style.open ? 'caption-under caption-open' : 'caption-under';
    const front = (list) => [...(style.behind ?? []).map((copy) => behind(copy, lettersOf(list))),
      ...stroked ? [lettersOf(list, under), lettersOf(list, 'caption-tint caption-over')] : [lettersOf(list, filled ? 'caption-tint' : '')]];
    const sheet = (letters, name = 'caption-bare') => {
      const holder = make('caption-sheet');
      const copy = make(`caption-ink ${name}`);
      copy.style.padding = ink.style.padding;
      copy.append(letters);
      holder.append(copy);
      return holder;
    };
    // Copies under the letters are drawn like letters that move alone: over the page's own text, with the shadows under all of them.
    const copied = Boolean(style.behind);
    const [first, ...over] = copied ? [lettersOf(runs)] : front(runs);
    first.style.filter = shadeFilter(shades);
    ink.replaceChildren(...(bubble ? [bubble] : []), first);
    if (!appearance.curve && !state.split && !copied) { motion.append(...over.map((letters) => sheet(letters))); return true; }

    // From here on the text in the page is only a measure for the copies.
    first.style.filter = '';
    first.className = 'caption-letters';
    const plain = plainPlace(element, motion);
    if (bubble && appearance.curve) { bubble.remove(); ink.style.padding = '0'; }
    const size = parseFloat(getComputedStyle(motion).fontSize);
    const wide = parseFloat(getComputedStyle(motion).width) / size;
    const stage = element.closest('.text-stage')?.clientHeight / size || 0;
    // A bent text is one long line, unless that would make its letters much smaller or it has a width of its own.
    if (appearance.curve && !appearance.layout.width) {
      const lineWide = () => ink.getBoundingClientRect().width / motion.getBoundingClientRect().width * wide;
      motion.classList.add('caption-straight');
      const straight = { x0: 0, x1: lineWide(), y0: 0, y1: motion.getBoundingClientRect().height / motion.getBoundingClientRect().width * wide };
      const { box } = createBend(appearance.curve, [straight], straight);
      if (wide / (box.x1 - box.x0) < 0.6 || stage && stage * 0.94 / (box.y1 - box.y0) < 0.6) motion.classList.remove('caption-straight');
    }
    const page = motion.getBoundingClientRect();
    if (!page.width || !size) { plain(); return false; }
    const unit = wide / page.width;
    const local = ({ left, right, top, bottom }) => ({ x0: (left - page.left) * unit, x1: (right - page.left) * unit, y0: (top - page.top) * unit, y1: (bottom - page.top) * unit });
    const solid = ({ x0, x1, y0, y1 }) => x1 - x0 > 0.001 && y1 - y0 > 0.001;
    const lines = [...ink.getClientRects()].map(local).filter(solid);
    const high = page.height * unit;
    const measured = measure(words, first, local, solid, state.other);
    plain();
    if (!lines.length) return false;
    const whole = around(lines);
    const bend = appearance.curve && createBend(appearance.curve, lines, whole);
    const [roomHigh, roomWide] = bubble ? textBubbles[appearance.bubble.shape].room : [0, 0];
    const box = bend ? place(bend, wide, high, stage, roomHigh, roomWide) : whole;
    ink.classList.add('caption-base');
    if (bend) {
      const bounds = make('caption-bounds');
      setBox(bounds, box);
      if (bubble) bounds.append(bubble);
      motion.prepend(bounds);
    }
    const holder = make('caption-pieces');
    holder.style.filter = shadeFilter(shades);
    const boxed = style.box && !bubble;
    // Every strip of a bent text has only the letters near it, because drawing the whole line in each of them would take long.
    const near = (from, to, { from: first, to: last }) => {
      const places = [];
      for (const { letters } of measured.words) for (const [at, { area }] of letters.entries()) {
        if (area.x1 < from - slack || area.x0 > to + slack) continue;
        const place = { from: Math.max(first, (letters[at - 1] ?? letters[at]).from), to: Math.min(last, (letters[at + 1] ?? letters[at]).to) };
        if (place.from >= place.to) continue;
        const before = places.at(-1);
        // The space between two words belongs to an underline.
        if (before && !words.slice(before.to, place.from).trim()) before.to = Math.max(before.to, place.to);
        else places.push(place);
      }
      return places;
    };
    const sheetsOf = (places) => front(only(places)).map((letters) => sheet(letters));
    const drawn = (place, x0, x1) => bend ? strips(bend, (from, to) => sheetsOf(near(from, to, place)), x0, x1) : sheetsOf([place]);
    const everything = [whole.x0 - slack, whole.x1 + slack];
    const everyRun = runs.map((run) => ({ ...run, hidden: true }));
    // The background of the style, or the bubble of a straight text, moves with none of the letters.
    const back = boxed || bubble && !bend ? sheet(lettersOf(everyRun), '') : undefined;
    if (back) {
      if (bubble) back.firstChild.prepend(bubble);
      const layer = make('caption-piece');
      // The strips of a bent background touch, which would show through it.
      if (bend && style.box && !style.box.image) { layer.style.opacity = style.box.opacity; layer.classList.add('caption-solid'); }
      layer.append(...bend ? strips(bend, () => [back.cloneNode(true)], ...everything) : [back]);
      motion.insertBefore(layer, null);
      // Some bubbles reach out to the left by a share of the width of the text.
      const reach = bubble && !bend ? (textBubbles[appearance.bubble.shape].reach ?? 0) * (box.x1 - box.x0) : 0;
      pieces = [{ back: true, element: layer, box: reach ? { ...box, x0: box.x0 - reach } : box, opacity: Number(layer.style.opacity || 1) }];
    } else pieces = [];
    if (state.split) {
      counts = measured.counts;
      for (const unitPiece of measured.pieces) {
        const { from, to, area } = unitPiece;
        const layer = make('caption-piece');
        layer.append(...drawn({ from, to }, area.x0 - slack, area.x1 + slack));
        holder.append(layer);
        const levels = Object.fromEntries(Object.entries(unitPiece.levels).map(([level, { index, area: part }]) => {
          const middle = [(part.x0 + part.x1) / 2, (part.y0 + part.y1) / 2];
          const [x, y] = bend ? bend.point(...middle) : middle;
          return [level, { index, x, y, angle: bend ? bend.angle(middle[0]) : 0, w: part.x1 - part.x0, h: part.y1 - part.y0 }];
        }));
        const outline = bend ? around(bentCorners(bend, area)) : area;
        pieces.push({ ...unitPiece, element: layer, levels, box: outline, bend });
      }
    } else {
      const layer = make('caption-piece');
      layer.append(...drawn({ from: 0, to: words.length }, ...everything));
      holder.append(layer);
    }
    motion.append(holder);
    move(state);
    return true;
  }

  // A copy of the letters under them, in one color.
  function behind({ x = 0, y = 0, color, stroke = 0, line, alpha = 1, blur, drop }, letters) {
    const { style } = letters;
    letters.classList.add('caption-behind');
    if (line) letters.classList.add('caption-line');
    Object.assign(style, { left: `${x}em`, top: `${y}em`, opacity: alpha, filter: [blur && `blur(${blur}em)`, drop && 'drop-shadow(0 .03em .03em #00000059)'].filter(Boolean).join(' ') });
    style.setProperty('--behind', { outline: 'var(--caption-outline)', color: 'var(--caption-color)' }[color] ?? color);
    style.setProperty('--behind-stroke', `${stroke * 2}em`);
    return letters;
  }

  function place(bend, wide, high, stage, roomHigh, roomWide) {
    const { horizontal, vertical } = captionPlacement(look.layout);
    const free = bend.box;
    // A bent line can be a little wider than the straight one. Then it gets smaller, never cut off.
    const fit = Math.min(1, (wide - 2 * roomWide) / (free.x1 - free.x0), stage ? (stage * 0.94 - 2 * roomHigh) / (free.y1 - free.y0) : 1);
    const across = (free.x1 - free.x0) * fit + 2 * roomWide;
    const down = (free.y1 - free.y0) * fit + 2 * roomHigh;
    const left = { left: 0, center: (wide - across) / 2, right: wide - across }[horizontal];
    bend.settle(fit, left + roomWide - free.x0 * fit, roomHigh - free.y0 * fit);
    motion.style.height = `${down}em`;
    // A straight text that was inside the picture stays inside it when it is bent.
    const part = { top: 0, middle: 0.5, bottom: 1 }[vertical];
    if (stage) {
      const [before, after] = [high, down].map((tall) => { const top = stage * look.layout.y / 100 - part * tall; return [top, top + tall]; });
      const shift = after[0] < Math.min(0, before[0]) ? Math.min(0, before[0]) - after[0] : after[1] > Math.max(stage, before[1]) ? Math.max(stage, before[1]) - after[1] : 0;
      motion.style.top = shift ? `${shift}em` : '';
    }
    return { x0: left, x1: left + across, y0: 0, y1: down };
  }

  // Puts the parts where they are at this moment.
  function move(state) {
    if (!pieces || !state.split) return;
    const moved = pieceStates(pieces, counts, look, state.split);
    for (const [index, { matrix: [a, b, c, d, e, f], opacity, blur, reveal, clip, fringe, light }] of moved.entries()) {
      const piece = pieces[index];
      const { style } = piece.element;
      style.transform = `translate(${e.toFixed(5)}em, ${f.toFixed(5)}em) matrix(${[a, b, c, d].map((value) => value.toFixed(6)).join(', ')}, 0, 0)`;
      style.opacity = opacity * (piece.opacity ?? 1);
      style.visibility = opacity > 0 ? '' : 'hidden';
      style.filter = motionFilter({ blur, fringe, light });
      style.clipPath = reveal ? cutTo(corners(piece, reveal)) : clip ? cutTo(clip) : '';
    }
  }

  return { build, move, clear,
    get pieces() { return pieces; }, get counts() { return counts; }, get shades() { return shades; } };
}

// The uncovered stretches of a word as one outline. Lines without a width lead from one stretch to the next.
export function corners({ area: { x0, x1, y0, y1 }, bend }, reveal) {
  if (!reveal.length) return [[0, 0], [0, 0], [0, 0]];
  const points = reveal.flatMap(([from, to]) => {
    // At the ends of the word there is room for what reaches outside of it.
    const [left, right] = [from <= x0 + 0.01 ? from - slack : from, to >= x1 - 0.01 ? to + slack : to];
    const steps = bend ? Math.max(1, Math.ceil((right - left) / bend.step)) : 1;
    const row = Array.from({ length: steps + 1 }, (_, index) => left + (right - left) * index / steps);
    const [top, bottom] = [y0 - slack, y1 + slack];
    return [...row.map((x) => [x, top]), ...row.reverse().map((x) => [x, bottom]), [left, top]];
  });
  const list = [...points, ...points[0] ? [points[0]] : []];
  return bend ? list.map(([x, y]) => bend.point(x, y)) : list;
}

const around = (boxes) => ({ x0: Math.min(...boxes.map(({ x0 }) => x0)), x1: Math.max(...boxes.map(({ x1 }) => x1)), y0: Math.min(...boxes.map(({ y0 }) => y0)), y1: Math.max(...boxes.map(({ y1 }) => y1)) });
const setBox = ({ style }, { x0, x1, y0, y1 }) => Object.assign(style, { left: `${x0}em`, top: `${y0}em`, width: `${x1 - x0}em`, height: `${y1 - y0}em` });

// Takes every movement away while the text is measured. The answer puts it back.
function plainPlace(element, motion) {
  const before = [element, motion].map(({ style }) => [style, style.rotate, style.scale, style.transform]);
  for (const [style] of before) { style.rotate = '0deg'; style.scale = '1'; style.transform = 'none'; }
  return () => { for (const [style, rotate, scale, transform] of before) Object.assign(style, { rotate, scale, transform }); };
}

// Where every letter, word and line of the laid out text is.
// The second language is one part, so it stays calm while the letters or words of the first line move.
function partsOf(words, other) {
  const units = unitsOf(words);
  if (!other) return units;
  const list = units.filter(({ from }) => from < other.from || from >= other.to);
  list.splice(other.from ? list.length : 0, 0, { from: other.from, to: other.to, letters: [{ from: other.from, to: other.to }], joined: false });
  let count = 0;
  return list.map((word) => ({ ...word, letters: word.letters.map((letter) => ({ ...letter, index: count++ })) }));
}

function measure(words, holder, local, solid, other) {
  const runs = [...holder.children].map((span) => ({ ...span.place, node: document.createTreeWalker(span, NodeFilter.SHOW_TEXT).nextNode() }));
  const range = document.createRange();
  // A mark for the direction stands in the page before some letters, so places are counted with it.
  const spot = (index, end) => {
    const run = runs.find(({ from, to }) => end ? index > from && index <= to : index >= from && index < to);
    return [run.node, index - run.from + run.marks.filter((mark) => end ? mark < index : mark <= index).length];
  };
  const areaOf = ({ from, to }) => {
    range.setStart(...spot(from));
    range.setEnd(...spot(to, true));
    const boxes = [...range.getClientRects()].map(local).filter(solid);
    return boxes.length ? around(boxes) : undefined;
  };
  const units = partsOf(words, other).map((word) => ({ ...word, area: areaOf(word), letters: word.letters.map((letter) => ({ ...letter, area: areaOf(letter) })).filter(({ area }) => area) }))
    .filter(({ area, letters: found }) => area && found.length);
  const lines = [];
  for (const word of units) {
    const middle = (word.area.y0 + word.area.y1) / 2;
    const last = lines.at(-1);
    if (last && middle > last.area.y0 && middle < last.area.y1) last.area = around([last.area, word.area]);
    else lines.push({ index: lines.length, area: word.area });
    word.line = lines.at(-1);
  }
  const letters = units.reduce((sum, word) => sum + word.letters.length, 0);
  const pieces = units.flatMap((word, index) => {
    const levels = { word: { index, area: word.area }, line: word.line };
    const own = () => ({ from: word.from, to: word.to, area: word.area, levels: { ...levels, letter: { index: word.letters[0].index, area: word.area } } });
    if (!word.joined && letters > mostLetters) return [own()];
    if (word.joined) return [{ ...own(), letters: word.letters.map(({ index: number, area }) => ({ index: number, x0: area.x0, x1: area.x1 })) }];
    return word.letters.map(({ index: number, from, to, area }) => ({ from, to, area, levels: { ...levels, letter: { index: number, area } } }));
  });
  return { pieces, words: units, counts: { letter: units.length ? units.at(-1).letters.at(-1).index + 1 : 0, word: units.length, line: lines.length } };
}

// Bends a straight text around a circle: up in the middle above zero, down below it. At the ends it is nearly closed.
function createBend(amount, lines, { x0, x1, y0, y1 }) {
  const [wide, high, middle, center] = [x1 - x0, y1 - y0, (y0 + y1) / 2, (x0 + x1) / 2];
  // The inner edge needs a circle of its own, so few letters or many lines bend less.
  const sweep = Math.min(Math.abs(amount) / 100 * Math.PI * 1.92, wide / (high * 0.62));
  const radius = wide / sweep;
  // The pieces are so narrow that the edge between two of them is off by less than a hundredth of a letter.
  const step = Math.max(0.02, wide / 260, radius * Math.min(0.05, 0.04 / high));
  const plain = { middle, center, radius, way: Math.sign(amount), high, step, fit: 1, left: 0, top: 0 };
  plain.box = around(lines.flatMap((line) => bentCorners(bendFrom(plain), line)));
  return bendFrom(plain);
}
// The same bend again from its numbers, which also travel to the export.
export function bendFrom(plain) {
  const { middle, center, radius, way } = plain;
  const angle = (x) => way * (x - center) / radius;
  const point = (x, y) => {
    const turned = (x - center) / radius;
    const reach = Math.max(0, radius + way * (middle - y));
    return [plain.left + plain.fit * (center + reach * Math.sin(turned)), plain.top + plain.fit * (middle + way * (radius - reach * Math.cos(turned)))];
  };
  return { ...plain, plain, angle, point, settle(fit, left, top) { Object.assign(plain, { fit, left, top }); } };
}
function bentCorners({ point }, { x0, x1, y0, y1 }) {
  return Array.from({ length: 33 }, (_, index) => x0 + (x1 - x0) * index / 32).flatMap((x) => [y0, y1].map((y) => { const [left, top] = point(x, y); return { x0: left, x1: left, y0: top, y1: top }; }));
}

// The drawn text in narrow upright pieces. Each one keeps its wedge of the whole picture and stands where the circle puts it.
function strips(bend, sheetsAt, from, to) {
  const { middle, center, radius, way, high, step, point, angle, plain: { fit } } = bend;
  const [low, top] = [middle + high / 2 + slack, middle - high / 2 - slack];
  const [first, last] = [Math.floor((from - center) / step), Math.ceil((to - center) / step)];
  return Array.from({ length: last - first }, (_, index) => {
    const x = center + (first + index + 0.5) * step;
    const strip = make('caption-strip');
    // A little wider than its place, so nothing shines through between two of them.
    const half = (y) => Math.max(0, step / 2 * (radius + way * (middle - y)) / radius) + 0.02;
    const [above, below] = [half(top), half(low)];
    strip.style.clipPath = `polygon(${[[x - above, top], [x + above, top], [x + below, low], [x - below, low]].map(([across, down]) => `${across.toFixed(4)}em ${down.toFixed(4)}em`).join(', ')})`;
    const [right, down] = point(x, middle);
    strip.style.transformOrigin = `${x.toFixed(4)}em ${middle.toFixed(4)}em`;
    strip.style.transform = `translate(${(right - x).toFixed(4)}em, ${(down - middle).toFixed(4)}em) rotate(${angle(x).toFixed(5)}rad) scale(${fit})`;
    const cut = make('caption-cut');
    cut.append(...sheetsAt(x - step / 2, x + step / 2));
    strip.append(cut);
    return strip;
  });
}
