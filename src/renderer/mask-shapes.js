// The ready shapes of a mask. Each one is a closed line of points in a box from -1 to 1:
// [x, y, inX, inY, outX, outY], where the last four are the handles of the curve, measured from the point. So every shape can become
// a free mask and be changed point by point.
export const maskShapes = Object.freeze({ split: 'Split', strip: 'Strip', circle: 'Circle', box: 'Rectangle', heart: 'Heart', star: 'Star',
  triangle: 'Triangle', diamond: 'Diamond', pentagon: 'Pentagon', hexagon: 'Hexagon', octagon: 'Octagon', cross: 'Cross', arrow: 'Arrow',
  squircle: 'Squircle', pill: 'Pill', half: 'Half circle', ring: 'Ring', drop: 'Drop', leaf: 'Leaf', flower: 'Flower', cloud: 'Cloud', moon: 'Moon',
  shield: 'Shield', bubble: 'Bubble', ticket: 'Ticket', gear: 'Gear', puzzle: 'Puzzle', burst: 'Burst', splash: 'Splash', wave: 'Wave',
  brush: 'Brush', paper: 'Torn paper', film: 'Film frame' });
export const maskKinds = Object.freeze({ ...maskShapes, free: 'Your own shape', words: 'Words' });
export const mostPoints = 200;

const corner = (x, y) => [x, y, 0, 0, 0, 0];
const corners = (...list) => list.map(([x, y]) => corner(x, y));
const regular = (count, reach = () => 1, first = -Math.PI / 2) => Array.from({ length: count }, (_, index) => {
  const angle = first + index * 2 * Math.PI / count;
  return corner(Math.cos(angle) * reach(index), Math.sin(angle) * reach(index));
});
// Fills the box, whatever the size the points have.
function fitted(points) {
  // Curves reach out between their points.
  const along = points.flatMap((point, index) => { const next = points[(index + 1) % points.length]; return [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((part) => [0, 1].map((side) => (1 - part) ** 3 * point[side] + 3 * (1 - part) ** 2 * part * (point[side] + point[side + 4]) + 3 * (1 - part) * part ** 2 * (next[side] + next[side + 2]) + part ** 3 * next[side])); });
  const [xs, ys] = [0, 1].map((side) => along.map((point) => point[side]));
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [w, h] = [(right - left) / 2, (bottom - top) / 2];
  return points.map(([x, y, a, b, c, d]) => [(x - left) / w - 1, (y - top) / h - 1, a / w, b / h, c / w, d / h]);
}
// A point whose curve goes on without a corner, in the direction of its neighbours.
export function roundPoint(points, index, amount = 1 / 6) {
  const [before, here, after] = [points.at(index - 1), points[index], points[(index + 1) % points.length]];
  const [x, y] = [(after[0] - before[0]) * amount, (after[1] - before[1]) * amount];
  return [here[0], here[1], -x, -y, x, y];
}
const round = (points) => points.map((_, index) => roundPoint(points, index));
const chance = (index) => { const value = Math.sin(index * 127.1 + 11.7) * 43758.5453; return value - Math.floor(value); };

// From a line written as in SVG, in a box of 100 by 100, with only M, L and C.
function drawn(path) {
  const points = [];
  for (const [, letter, numbers] of path.matchAll(/([MLC])([^MLC]*)/g)) {
    const list = numbers.trim().split(/[ ,]+/).map((value) => Number(value) / 50 - 1);
    if (letter !== 'C') { points.push(corner(list[0], list[1])); continue; }
    const last = points.at(-1);
    Object.assign(last, { 4: list[0] - last[0], 5: list[1] - last[1] });
    points.push([list[4], list[5], list[2] - list[4], list[3] - list[5], 0, 0]);
  }
  const [first, last] = [points[0], points.at(-1)];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.001) { first[2] = last[2]; first[3] = last[3]; points.pop(); }
  return points;
}

const k = 0.5523;
const circle = (reach = 1) => [[0, -1, -k, 0, k, 0], [1, 0, 0, -k, 0, k], [0, 1, k, 0, -k, 0], [-1, 0, 0, k, 0, -k]].map((point) => point.map((value) => value * reach));
// A second line inside the first one, reached by a bridge without any width, leaves a hole.
function holed(outside, inside) {
  const back = inside.map(([x, y, a, b, c, d]) => [x, y, c, d, a, b]);
  const [first, ...rest] = back;
  const [start] = outside;
  return [[start[0], start[1], 0, 0, start[4], start[5]], ...outside.slice(1), [start[0], start[1], start[2], start[3], 0, 0],
    [first[0], first[1], 0, 0, first[4], first[5]], ...rest.toReversed(), [first[0], first[1], first[2], first[3], 0, 0]];
}
// `wide` is how wide the box is for its height: its corners stay round in every box.
function boxed(round, wide = 1) {
  if (!round) return corners([-1, -1], [1, -1], [1, 1], [-1, 1]);
  const [rx, ry] = [round * Math.min(1, 1 / wide), round * Math.min(1, wide)];
  const [ox, oy] = [rx * k, ry * k];
  return [[-1 + rx, -1, -ox, 0, 0, 0], [1 - rx, -1, 0, 0, ox, 0], [1, -1 + ry, 0, -oy, 0, 0], [1, 1 - ry, 0, 0, 0, oy],
    [1 - rx, 1, ox, 0, 0, 0], [-1 + rx, 1, 0, 0, -ox, 0], [-1, 1 - ry, 0, oy, 0, 0], [-1, -1 + ry, 0, 0, 0, -oy]];
}
const toothed = (count, inner, wide) => Array.from({ length: count }, (_, index) => [[-wide, inner], [-wide * 0.72, 1], [wide * 0.72, 1], [wide, inner]].map(([side, reach]) => {
  const angle = (index + side) * 2 * Math.PI / count - Math.PI / 2;
  return corner(Math.cos(angle) * reach, Math.sin(angle) * reach);
})).flat();
function torn(count, depth, ends) {
  const top = Array.from({ length: count }, (_, index) => corner(-1 + 2 * index / (count - 1), -1 + depth * chance(index)));
  const bottom = Array.from({ length: count }, (_, index) => corner(1 - 2 * index / (count - 1), 1 - depth * chance(index + 50)));
  return ends ? [...top, ...bottom] : [...round(top), ...round(bottom)];
}
// Holes along both sides, as in a strip of film.
function perforated(count = 5) {
  const side = Array.from({ length: count }, (_, index) => { const middle = -1 + (2 * index + 1) / count; return [[1, middle - 0.45 / count], [0.86, middle - 0.45 / count], [0.86, middle + 0.45 / count], [1, middle + 0.45 / count]]; }).flat();
  return corners([-1, -1], [1, -1], ...side, [1, 1], [-1, 1], ...side.map(([x, y]) => [-x, -y]));
}
function brushed() {
  const count = 9;
  const right = Array.from({ length: count }, (_, index) => corner(1 - 0.34 * chance(index + 7) * (index % 2 ? 1 : 0.3), -0.8 + 1.6 * index / (count - 1)));
  const left = Array.from({ length: count }, (_, index) => corner(-1 + 0.3 * chance(index + 31) * (index % 2 ? 1 : 0.25), 0.86 - 1.6 * index / (count - 1)));
  return fitted([corner(-0.7, -0.94), roundPoint([corner(-0.7, -0.94), corner(0.1, -1), corner(0.8, -0.86)], 1), ...right, roundPoint([corner(0.7, 0.8), corner(-0.1, 1), corner(-0.8, 0.9)], 1), ...left]);
}
const waved = () => { const swing = 0.2; const row = (y, way) => [0, 1, 2, 3, 4].map((at) => [way * (-1 + at / 2), y + swing * (at % 2 ? 1 : -1) * way, -0.25 * way, 0, 0.25 * way, 0]); return fitted([...row(-0.7, 1), ...row(0.7, -1)].map((point, index) => index % 5 === 0 ? [point[0], point[1], 0, 0, point[4], point[5]] : index % 5 === 4 ? [point[0], point[1], point[2], point[3], 0, 0] : point)); };

const makers = {
  split: () => corners([-3, -3], [3, -3], [3, 0], [-3, 0]),
  strip: () => corners([-3, -1], [3, -1], [3, 1], [-3, 1]),
  circle: () => circle(),
  box: ({ round: amount = 0 } = {}, wide) => boxed(amount, wide),
  heart: () => [[0, 1, 0.35, -0.38, -0.35, -0.38], [-1, -0.38, 0, 0.58, 0, -0.77], [0, -0.55, -0.18, -0.65, 0.18, -0.65], [1, -0.38, 0, -0.77, 0, 0.58]],
  star: () => regular(10, (index) => index % 2 ? 0.42 : 1),
  triangle: () => corners([0, -1], [1, 1], [-1, 1]),
  diamond: () => corners([0, -1], [1, 0], [0, 1], [-1, 0]),
  pentagon: () => fitted(regular(5)),
  hexagon: () => fitted(regular(6)),
  octagon: () => fitted(regular(8, () => 1, -Math.PI / 8)),
  cross: () => corners([-0.36, -1], [0.36, -1], [0.36, -0.36], [1, -0.36], [1, 0.36], [0.36, 0.36], [0.36, 1], [-0.36, 1], [-0.36, 0.36], [-1, 0.36], [-1, -0.36], [-0.36, -0.36]),
  arrow: () => corners([-1, -0.42], [0.1, -0.42], [0.1, -1], [1, 0], [0.1, 1], [0.1, 0.42], [-1, 0.42]),
  squircle: () => [[0, -1, -0.86, 0, 0.86, 0], [1, 0, 0, -0.86, 0, 0.86], [0, 1, 0.86, 0, -0.86, 0], [-1, 0, 0, 0.86, 0, -0.86]],
  pill: (mask, wide) => boxed(1, wide),
  half: () => [[-1, 1, 0, 0, 0, -1.105], [0, -1, -k, 0, k, 0], [1, 1, 0, -1.105, 0, 0]],
  ring: () => holed(circle(), circle(0.62)),
  drop: () => drawn('M50 0C62 22 92 42 92 66C92 85 73 100 50 100C27 100 8 85 8 66C8 42 38 22 50 0'),
  leaf: () => drawn('M0 100C-6 40 30 0 100 0C104 66 66 106 0 100'),
  flower: () => fitted(Array.from({ length: 6 }, (_, index) => {
    // Each petal is one curve from valley to valley.
    const at = index * Math.PI / 3;
    const away = (angle) => [Math.cos(angle) * 0.75, Math.sin(angle) * 0.75];
    return [Math.cos(at) * 0.5, Math.sin(at) * 0.5, ...away(at - 0.35), ...away(at + 0.35)];
  })),
  cloud: () => fitted(drawn('M24 84C6 84 4 58 22 56C18 34 42 26 50 42C58 22 86 30 80 54C100 54 100 84 78 84')),
  moon: () => fitted(drawn('M64 0C20 6 4 44 20 72C36 100 74 106 96 78C66 84 44 66 42 44C40 24 50 10 64 0')),
  shield: () => drawn('M50 0C66 10 84 14 100 14C102 54 88 86 50 100C12 86 -2 54 0 14C16 14 34 10 50 0'),
  bubble: () => drawn('M14 0L86 0C94 0 100 6 100 14L100 62C100 70 94 76 86 76L46 76L22 100L26 76L14 76C6 76 0 70 0 62L0 14C0 6 6 0 14 0'),
  ticket: () => drawn('M0 0L100 0L100 34C88 34 88 66 100 66L100 100L0 100L0 66C12 66 12 34 0 34'),
  gear: () => toothed(10, 0.76, 0.3),
  puzzle: () => fitted(drawn('M0 26L34 26C40 26 38 20 36 16C32 4 58 4 54 16C52 20 50 26 56 26L80 26L80 50C80 56 86 54 90 52C102 48 102 74 90 70C86 68 80 66 80 72L80 100L0 100')),
  burst: () => regular(32, (index) => index % 2 ? 0.8 : 1),
  splash: () => fitted(round(regular(22, (index) => index % 2 ? 0.5 + 0.12 * chance(index) : 0.74 + 0.3 * chance(index + 3)))),
  wave: waved,
  brush: brushed,
  paper: () => torn(26, 0.13, true),
  film: () => perforated()
};

const exact = (value) => Math.round(value * 10000) / 10000 + 0;
const known = new Map();
// These start out wider than high.
const wideShapes = { pill: 2, half: 2, brush: 2, ticket: 1.7, cloud: 1.6, wave: 1.6, film: 1.5 };
export const shapeWide = (shape) => wideShapes[shape] ?? 1;
// The points of a shape. `free` masks bring their own. `wide` keeps the ends of a box round.
export function shapePoints(mask, wide = 1) {
  if (mask.shape === 'free') return mask.points;
  if (!makers[mask.shape]) return undefined;
  const make = () => makers[mask.shape](mask, wide).map((point) => point.map(exact));
  if (['box', 'pill'].includes(mask.shape)) return make();
  if (!known.has(mask.shape)) known.set(mask.shape, make());
  return known.get(mask.shape);
}

export function tracePoints(context, points, rx = 1, ry = 1) {
  context.beginPath();
  for (let index = 0; index <= points.length; index++) {
    const [x, y, inX, inY] = points[index % points.length];
    if (!index) { context.moveTo(x * rx, y * ry); continue; }
    const [fromX, fromY, , , outX, outY] = points[index - 1];
    if (!outX && !outY && !inX && !inY) context.lineTo(x * rx, y * ry);
    else context.bezierCurveTo((fromX + outX) * rx, (fromY + outY) * ry, (x + inX) * rx, (y + inY) * ry, x * rx, y * ry);
  }
  context.closePath();
}

// The same line for a small picture, in a box of `size` with some room around it.
export function shapeSvg(shape, size = 24, room = 3) {
  const [half, wide] = [size / 2 - room, shapeWide(shape)];
  const points = shape === 'split' ? corners([-1, -0.9], [1, -0.9], [1, 0], [-1, 0]) : shape === 'strip' ? corners([-1, -0.4], [1, -0.4], [1, 0.4], [-1, 0.4])
    : shape === 'box' ? corners([-1, -0.72], [1, -0.72], [1, 0.72], [-1, 0.72])
    : shapePoints({ shape }, wide).map(([x, y, a, b, c, d]) => [x, y / wide, a, b / wide, c, d / wide]);
  const place = (x, y) => `${(size / 2 + x * half).toFixed(2)} ${(size / 2 + y * half).toFixed(2)}`;
  return `${points.map(([x, y], index) => index ? segment(points[index - 1], points[index]) : `M${place(x, y)}`).join('')}${segment(points.at(-1), points[0])}Z`;
  function segment([x, y, , , a, b], [nx, ny, c, d]) { return `C${place(x + a, y + b)} ${place(nx + c, ny + d)} ${place(nx, ny)}`; }
}

export function cleanPoints(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > mostPoints) return undefined;
  const clean = points.map((point) => Array.isArray(point) && [2, 6].includes(point.length) && point.every(Number.isFinite)
    ? [0, 1, 2, 3, 4, 5].map((at) => exact(Math.max(-6, Math.min(6, point[at] ?? 0)))) : undefined);
  return clean.every(Boolean) ? clean : undefined;
}

// Where a curve between two points is at a part of its way, with the handles that both halves get.
export function splitCurve(a, b, part) {
  const mix = (one, two) => [one[0] + (two[0] - one[0]) * part, one[1] + (two[1] - one[1]) * part];
  const line = [a, [a[0] + a[4], a[1] + a[5]], [b[0] + b[2], b[1] + b[3]], b];
  const [p, q, r] = [mix(line[0], line[1]), mix(line[1], line[2]), mix(line[2], line[3])];
  const [s, t] = [mix(p, q), mix(q, r)];
  const middle = mix(s, t);
  const straight = !a[4] && !a[5] && !b[2] && !b[3];
  if (straight) return { before: a, middle: corner(...middle), after: b };
  return { before: [a[0], a[1], a[2], a[3], p[0] - a[0], p[1] - a[1]], middle: [middle[0], middle[1], s[0] - middle[0], s[1] - middle[1], t[0] - middle[0], t[1] - middle[1]],
    after: [b[0], b[1], r[0] - b[0], r[1] - b[1], b[4], b[5]] };
}
