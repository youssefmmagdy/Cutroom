// Ready layouts for two to nine pictures at once. A layout is a list of places. All sizes are in short sides of the canvas: a wide
// picture of 16:9 is 1.78 wide and 1 high, an upright one 1 wide and 1.78 high. The first place is the largest one, and a later
// place lies above an earlier one.
// A place: { x, y, w, h } and, when wanted, `tilt` in degrees, `round` (the radius of its corners), `shape` (a mask), `free` (it
// stands on its own, not wall to wall), `whole` (nothing is cropped, for screens), and `line` for a slanted edge.

const box = (x, y, w, h, more) => ({ x, y, w, h, ...more });
const spot = (x, y, w, h, more) => box(x - w / 2, y - h / 2, w, h, { free: true, ...more });
const share = (weights, size) => { const all = weights.reduce((sum, one) => sum + one, 0); let at = 0; return weights.map((one) => { const from = at; at += one / all * size; return [from, at - from]; }); };
const largestFirst = (places) => places.toSorted((a, b) => Math.abs(b.w * b.h - a.w * a.h) < 1e-6 ? 0 : b.w * b.h - a.w * a.h);

// Rows from top to bottom, each with its columns. `tall` says how high the rows are to each other. `pillars` is the same from left to right.
const rows = (list, tall = list.map(() => 1)) => (w, h) => largestFirst(share(tall, h).flatMap(([y, high], row) => share(list[row], w).map(([x, wide]) => box(x, y, wide, high))));
const pillars = (list, wide = list.map(() => 1)) => (w, h) => largestFirst(share(wide, w).flatMap(([x, across], column) => share(list[column], h).map(([y, high]) => box(x, y, across, high))));
const even = (count) => Array(count).fill(1);
const grid = (columns, lines) => rows(Array.from({ length: lines }, () => even(columns)));

// Slanted edges. A line runs through a point at an angle, and the place is what lies above it before it is turned. With `thick`
// it is a band around that line.
const lean = Math.PI / 180;
const slantedColumns = (count, angle) => (w, h) => Array.from({ length: count }, (_, index) => {
  const [from, to, reach] = [w * index / count, w * (index + 1) / count, h / 2 * Math.tan(Math.abs(angle) * lean)];
  const [left, right] = [index ? from - reach : 0, index < count - 1 ? to + reach : w];
  const line = !index ? { x: to, y: h / 2, angle: angle - 90 } : index === count - 1 ? { x: from, y: h / 2, angle: angle + 90 } : { x: (from + to) / 2, y: h / 2, angle: angle + 90, thick: (to - from) * Math.cos(angle * lean) };
  return box(left, 0, right - left, h, { line });
});
const slantedRows = (count, angle) => (w, h) => Array.from({ length: count }, (_, index) => {
  const [from, to, reach] = [h * index / count, h * (index + 1) / count, w / 2 * Math.tan(Math.abs(angle) * lean)];
  const [top, bottom] = [index ? from - reach : 0, index < count - 1 ? to + reach : h];
  const line = !index ? { x: w / 2, y: to, angle } : index === count - 1 ? { x: w / 2, y: from, angle: angle + 180 } : { x: w / 2, y: (from + to) / 2, angle, thick: (to - from) * Math.cos(angle * lean) };
  return box(0, top, w, bottom - top, { line });
});
const upright = (w, h) => h > w * 1.1;
const wide = (w, h) => w > h * 1.1;
const square = (w, h) => !upright(w, h) && !wide(w, h);

// The speaker in a corner. An upright video keeps the lowest part free, where the apps put their buttons and words.
const inCorner = (right, low, circle) => (w, h) => {
  const side = circle ? 0.34 : 0.3;
  const high = circle ? side : side * 1.25;
  const edge = 0.05;
  const lift = upright(w, h) ? low ? 0.3 : 0.16 : edge;
  return [box(0, 0, w, h), box(right ? w - edge - side : edge, low ? h - lift - high : lift, side, high, circle ? { free: true, shape: 'circle' } : { free: true, round: 0.05 })];
};

// A whole screen of 16:9 with one or two speakers beside it. Where the canvas is not wide they stand below it.
const besideScreen = (speakers) => (w, h) => {
  const edge = 0.05;
  const card = (x, y, across, down, more) => box(x, y, across, down, { free: true, round: 0.03, ...more });
  if (!wide(w, h)) {
    const [across, below] = [w - 2 * edge, (w - 2 * edge) * 9 / 16];
    const [one, down] = [(across - (speakers - 1) * edge) / speakers, h - below - 3 * edge];
    return [card(edge, edge, across, below, { whole: true }), ...Array.from({ length: speakers }, (_, index) => card(edge + index * (one + edge), below + 2 * edge, one, down))];
  }
  const side = w * 0.245;
  const across = w - side - 3 * edge;
  const down = Math.min(h - 2 * edge, across * 9 / 16);
  const [top, one] = [(h - down) / 2, (down - (speakers - 1) * edge) / speakers];
  return [card(edge, top, across, down, { whole: true }), ...Array.from({ length: speakers }, (_, index) => card(w - edge - side, top + index * (one + edge), side, one))];
};

const middleOf = (w, h, parts) => parts.map(([x, y, size, ratio, tilt]) => spot(x * w, y * h, size * ratio, size, { tilt, round: 0.02 }));

const layout = (name, group, fits, count, detail, places) => ({ name, group, fits, count, detail, places });

// `fits` is the canvas a layout is made for, `long` for wide and upright ones. It can be used on every other one too.
export const layouts = Object.freeze({
  sides: layout('Side by side', 'Halves and thirds', 'wide', 2, 'Two equal halves, left and right', pillars([[1], [1]])),
  stack: layout('One above the other', 'Halves and thirds', 'upright', 2, 'Two equal halves, top and bottom', rows([[1], [1]])),
  wideLeft: layout('Two thirds left', 'Halves and thirds', 'wide', 2, 'A wide picture and a narrow one beside it', pillars([[1], [1]], [2, 1])),
  wideRight: layout('Two thirds right', 'Halves and thirds', 'wide', 2, 'A narrow picture and a wide one beside it', pillars([[1], [1]], [1, 2])),
  highTop: layout('Two thirds on top', 'Halves and thirds', 'upright', 2, 'A high picture with a lower one below it', rows([[1], [1]], [2, 1])),
  highBottom: layout('Two thirds below', 'Halves and thirds', 'upright', 2, 'A low picture with a higher one below it', rows([[1], [1]], [1, 2])),
  threeColumns: layout('Three columns', 'Halves and thirds', 'wide', 3, 'Three upright pictures side by side', pillars([[1], [1], [1]])),
  threeRows: layout('Three rows', 'Halves and thirds', 'upright', 3, 'Three wide pictures, one above the other', rows([[1], [1], [1]])),
  fourColumns: layout('Four columns', 'Halves and thirds', 'wide', 4, 'Four narrow pictures side by side', pillars([[1], [1], [1], [1]])),
  fourRows: layout('Four rows', 'Halves and thirds', 'upright', 4, 'Four wide pictures, one above the other', rows([[1], [1], [1], [1]])),

  leftAndTwo: layout('Large left, two right', 'One large', 'wide', 3, 'A large picture and two small ones beside it', pillars([[1], even(2)], [2, 1])),
  rightAndTwo: layout('Large right, two left', 'One large', 'wide', 3, 'Two small pictures and a large one beside them', pillars([even(2), [1]], [1, 2])),
  topAndTwo: layout('Large top, two below', 'One large', 'upright', 3, 'A large picture above two small ones', rows([[1], even(2)], [3, 2])),
  bottomAndTwo: layout('Large bottom, two above', 'One large', 'upright', 3, 'Two small pictures above a large one', rows([even(2), [1]], [2, 3])),
  leftAndThree: layout('Large left, three right', 'One large', 'wide', 4, 'A large picture with a column of three', pillars([[1], even(3)], [2.6, 1])),
  topAndThree: layout('Large top, three below', 'One large', 'upright', 4, 'A large picture with a row of three', rows([[1], even(3)], [2.4, 1])),
  middleColumn: layout('Large in the middle', 'One large', 'wide', 5, 'A large picture with two small ones on each side', pillars([even(2), [1], even(2)], [1, 1.7, 1])),
  middleRow: layout('Large between two rows', 'One large', 'upright', 5, 'A large picture with two small ones above and below', rows([even(2), [1], even(2)], [1, 1.7, 1])),
  cornerAndFive: layout('Large corner, five around', 'One large', 'any', 6, 'A large picture with five small ones along two sides', (w, h) => [box(0, 0, 2 * w / 3, 2 * h / 3), ...[0, 1, 2].map((row) => box(2 * w / 3, row * h / 3, w / 3, h / 3)), ...[0, 1].map((column) => box(column * w / 3, 2 * h / 3, w / 3, h / 3))]),

  four: layout('Four', 'Grids', 'any', 4, 'Two rows of two', grid(2, 2)),
  twoAndThree: layout('Two and three', 'Grids', 'any', 5, 'Two pictures above three', rows([even(2), even(3)], [1.15, 1])),
  sixWide: layout('Six, wide', 'Grids', 'wide', 6, 'Two rows of three', grid(3, 2)),
  sixHigh: layout('Six, upright', 'Grids', 'upright', 6, 'Three rows of two', grid(2, 3)),
  seven: layout('Seven', 'Grids', 'any', 7, 'Two, three and two', rows([even(2), even(3), even(2)], [1.15, 1, 1.15])),
  eightWide: layout('Eight, wide', 'Grids', 'wide', 8, 'Two rows of four', grid(4, 2)),
  eightHigh: layout('Eight, upright', 'Grids', 'upright', 8, 'Four rows of two', grid(2, 4)),
  nine: layout('Nine', 'Grids', 'any', 9, 'Three rows of three', grid(3, 3)),

  steps: layout('Shifted columns', 'Magazine', 'any', 4, 'Two columns that break at different heights', pillars([[1.6, 1], [1, 1.6]])),
  bricks: layout('Bricks', 'Magazine', 'any', 4, 'Two rows that break at different places', rows([[1.7, 1], [1, 1.7]])),
  pinboard: layout('Pinboard', 'Magazine', 'wide', 6, 'Three columns that break at different heights', pillars([[1.5, 1], [1, 1.5], [1.5, 1]])),
  pinboardHigh: layout('Pinboard, upright', 'Magazine', 'upright', 6, 'Three rows that break at different places', rows([[1.5, 1], [1, 1.5], [1.5, 1]])),
  page: layout('Magazine page', 'Magazine', 'any', 5, 'One tall picture and four of different sizes', (w, h) => {
    if (wide(w, h)) return [box(0, 0, w * 0.34, h), box(w * 0.34, 0, w * 0.4, h * 0.56), box(w * 0.6, h * 0.56, w * 0.4, h * 0.44), box(w * 0.74, 0, w * 0.26, h * 0.56), box(w * 0.34, h * 0.56, w * 0.26, h * 0.44)];
    const x = w * 0.42;
    return [box(0, 0, x, h * 0.68), box(x, 0, w - x, h * 0.42), box(x, h * 0.42, w - x, h * 0.26), box(0, h * 0.68, w * 0.62, h * 0.32), box(w * 0.62, h * 0.68, w * 0.38, h * 0.32)];
  }),
  gallery: layout('Gallery wall', 'Magazine', 'any', 3, 'Three framed pictures with room around them', (w, h) => wide(w, h)
    ? [spot(w * 0.29, h * 0.5, w * 0.4, h * 0.76), spot(w * 0.735, h * 0.3, w * 0.37, h * 0.36), spot(w * 0.735, h * 0.7, w * 0.37, h * 0.36)]
    : [spot(w * 0.5, h * 0.34, w * 0.84, h * 0.44), spot(w * 0.28, h * 0.72, w * 0.4, h * 0.27), spot(w * 0.72, h * 0.72, w * 0.4, h * 0.27)]),
  offset: layout('Two framed', 'Magazine', 'any', 2, 'Two framed pictures, one a little higher than the other', (w, h) => wide(w, h)
    ? [spot(w * 0.29, h * 0.46, w * 0.38, h * 0.74), spot(w * 0.71, h * 0.54, w * 0.38, h * 0.74)] : [spot(w * 0.45, h * 0.28, w * 0.74, h * 0.4), spot(w * 0.55, h * 0.72, w * 0.74, h * 0.4)]),

  roundLowRight: layout('Speaker round, bottom right', 'Speaker and screen', 'any', 2, 'The screen fills the picture, the speaker is in a circle', inCorner(true, true, true)),
  roundLowLeft: layout('Speaker round, bottom left', 'Speaker and screen', 'any', 2, 'The screen fills the picture, the speaker is in a circle', inCorner(false, true, true)),
  roundTopRight: layout('Speaker round, top right', 'Speaker and screen', 'any', 2, 'The screen fills the picture, the speaker is in a circle', inCorner(true, false, true)),
  roundTopLeft: layout('Speaker round, top left', 'Speaker and screen', 'any', 2, 'The screen fills the picture, the speaker is in a circle', inCorner(false, false, true)),
  cardLowRight: layout('Speaker card, bottom right', 'Speaker and screen', 'any', 2, 'The screen fills the picture, the speaker is on a card with round corners', inCorner(true, true)),
  cardLowLeft: layout('Speaker card, bottom left', 'Speaker and screen', 'any', 2, 'The screen fills the picture, the speaker is on a card with round corners', inCorner(false, true)),
  cardTopRight: layout('Speaker card, top right', 'Speaker and screen', 'any', 2, 'The screen fills the picture, the speaker is on a card with round corners', inCorner(true, false)),
  cardTopLeft: layout('Speaker card, top left', 'Speaker and screen', 'any', 2, 'The screen fills the picture, the speaker is on a card with round corners', inCorner(false, false)),
  screenAbove: layout('Speaker below the screen', 'Speaker and screen', 'upright', 2, 'The whole screen on top, the speaker below it', (w, h) => {
    const screen = Math.min(w * 9 / 16, h * 0.62);
    return [box(0, 0, w, screen), box(0, screen, w, h - screen)];
  }),
  screenBelow: layout('Speaker above the screen', 'Speaker and screen', 'upright', 2, 'The speaker on top, the whole screen below', (w, h) => {
    const screen = Math.min(w * 9 / 16, h * 0.62);
    return [box(0, h - screen, w, screen), box(0, 0, w, h - screen)];
  }),
  screenBeside: layout('Speaker beside the screen', 'Speaker and screen', 'wide', 2, 'The whole screen left, the speaker right, with room around both', besideScreen(1)),
  screenAndTwo: layout('Screen and two speakers', 'Speaker and screen', 'wide', 3, 'The whole screen left, two speakers right', besideScreen(2)),

  slanted: layout('Slanted halves', 'Slanted', 'wide', 2, 'Left and right with a slanted line between them', slantedColumns(2, 12)),
  slantedRow: layout('Slanted, top and bottom', 'Slanted', 'upright', 2, 'Top and bottom with a slanted line between them', slantedRows(2, -12)),
  slantedThree: layout('Three slanted columns', 'Slanted', 'wide', 3, 'Three columns that all lean the same way', slantedColumns(3, 10)),
  slantedThreeRows: layout('Three slanted rows', 'Slanted', 'upright', 3, 'Three rows that all lean the same way', slantedRows(3, -9)),
  slantedFour: layout('Four slanted columns', 'Slanted', 'wide', 4, 'Four columns that all lean the same way', slantedColumns(4, 9)),

  twoCircles: layout('Two circles', 'Circles', 'any', 2, 'Two round pictures', (w, h) => square(w, h) ? [0.29, 0.71].map((at) => spot(w * at, h * at, 0.56, 0.56, { shape: 'circle' })) : wide(w, h) ? [0.27, 0.73].map((x) => spot(x * w, h / 2, 0.76, 0.76, { shape: 'circle' })) : [0.28, 0.72].map((y) => spot(w / 2, y * h, Math.min(0.78, h * 0.42), Math.min(0.78, h * 0.42), { shape: 'circle' }))),
  threeCircles: layout('Three circles', 'Circles', 'any', 3, 'Three round pictures', (w, h) => {
    if (square(w, h)) return [[0.5, 0.27], [0.27, 0.72], [0.73, 0.72]].map(([x, y]) => spot(w * x, h * y, 0.47, 0.47, { shape: 'circle' }));
    const size = Math.min(0.92, Math.max(w, h) * 0.3);
    return [1 / 6, 1 / 2, 5 / 6].map((at) => wide(w, h) ? spot(0.03 * w + at * w * 0.94, h / 2, size, size, { shape: 'circle' }) : spot(w / 2, 0.03 * h + at * h * 0.94, size, size, { shape: 'circle' }));
  }),
  circleBetween: layout('Circle between halves', 'Circles', 'any', 3, 'Two halves with a round picture over the middle', (w, h) => [...(wide(w, h) ? pillars([[1], [1]]) : rows([[1], [1]]))(w, h), spot(wide(w, h) ? w / 2 : w * 0.74, h / 2, 0.44, 0.44, { shape: 'circle' })]),
  circleInFour: layout('Circle over four', 'Circles', 'any', 5, 'Four pictures with a round one over the middle', (w, h) => [...grid(2, 2)(w, h), spot(w / 2, h / 2, 0.46, 0.46, { shape: 'circle' })]),
  hearts: layout('Two hearts', 'Circles', 'any', 2, 'Two pictures in the shape of a heart', (w, h) => square(w, h) ? [0.29, 0.71].map((at) => spot(w * at, h * at, 0.58, 0.55, { shape: 'heart' })) : wide(w, h) ? [spot(w * 0.27, h * 0.52, 0.8, 0.76, { shape: 'heart' }), spot(w * 0.73, h * 0.52, 0.8, 0.76, { shape: 'heart' })] : [spot(w / 2, h * 0.27, Math.min(0.86, h * 0.46), Math.min(0.8, h * 0.43), { shape: 'heart' }), spot(w / 2, h * 0.73, Math.min(0.86, h * 0.46), Math.min(0.8, h * 0.43), { shape: 'heart' })]),

  fan: layout('Fan of three', 'Cards and photos', 'any', 3, 'Three cards that lie over each other', (w, h) => {
    // On an upright canvas the cards lie like steps, because side by side they would cover each other's faces.
    if (upright(w, h)) return [-1, 0, 1].map((at) => spot(w / 2 + at * 0.17, h / 2 + at * 0.46, 0.56, 0.74, { tilt: at * 7 - 3, round: 0.04 }));
    return [[-1, 0.05], [1, 0.05], [0, 0]].map(([side, low]) => spot(w / 2 + side * Math.min(0.42, w * 0.3), h / 2 + low, 0.5, 0.74, { tilt: side * 11, round: 0.04 }));
  }),
  fanFive: layout('Fan of five', 'Cards and photos', 'wide', 5, 'Five cards spread like a hand of cards', (w, h) => [-2, 2, -1, 1, 0].map((at) => spot(w / 2 + at * w * 0.17, h / 2 + 0.035 * at * at, 0.42, 0.62, { tilt: at * 7, round: 0.04 }))),
  loose: layout('Loose photos', 'Cards and photos', 'any', 3, 'Three photos as if they lay on a table', (w, h) => square(w, h) ? middleOf(w, h, [[0.29, 0.29, 0.52, 0.95, -7], [0.71, 0.4, 0.52, 0.95, 6], [0.39, 0.74, 0.48, 1.05, 2]]) : wide(w, h) ? middleOf(w, h, [[0.21, 0.53, 0.7, 0.8, -7], [0.79, 0.52, 0.7, 0.8, 6], [0.5, 0.47, 0.74, 0.8, 2]])
    : middleOf(w, h, [[0.36, 0.22, 0.36 * h, 0.95, -6], [0.63, 0.5, 0.36 * h, 0.95, 5], [0.38, 0.78, 0.36 * h, 0.95, -3]])),
  looseFive: layout('Many loose photos', 'Cards and photos', 'any', 5, 'Five photos as if they lay on a table', (w, h) => square(w, h) ? middleOf(w, h, [[0.24, 0.24, 0.42, 0.95, -7], [0.76, 0.24, 0.42, 0.95, 6], [0.24, 0.76, 0.42, 0.95, 5], [0.76, 0.76, 0.42, 0.95, -6], [0.5, 0.5, 0.42, 0.95, 2]]) : wide(w, h) ? middleOf(w, h, [[0.17, 0.32, 0.5, 0.95, -8], [0.83, 0.33, 0.5, 0.95, 7], [0.25, 0.73, 0.48, 1.05, 5], [0.76, 0.74, 0.48, 1.05, -6], [0.5, 0.5, 0.62, 0.85, 2]])
    : middleOf(w, h, [[0.29, 0.18, 0.28 * h, 1, -7], [0.71, 0.22, 0.28 * h, 1, 6], [0.29, 0.82, 0.28 * h, 1, 5], [0.71, 0.78, 0.28 * h, 1, -6], [0.5, 0.5, 0.32 * h, 1, 2]])),
  filmStrip: layout('Film strip', 'Cards and photos', 'any', 3, 'Three pictures of the same size in a strip with room around it', (w, h) => wide(w, h) || square(w, h) ? [1, 3, 5].map((at) => spot(w * at / 6, h / 2, w * 0.318, h * 0.6)) : [1, 3, 5].map((at) => spot(w / 2, h * at / 6, w * 0.72, h * 0.318))),
  filmStripFour: layout('Slanted film strip', 'Cards and photos', 'long', 4, 'Four pictures in a strip that runs through the frame', (w, h) => {
    const [long, tilt] = [Math.max(w, h), wide(w, h) ? -6 : 6];
    const step = long * 0.272;
    return [-1.5, -0.5, 0.5, 1.5].map((at) => wide(w, h) ? spot(w / 2 + at * step * Math.cos(tilt * lean), h / 2 + at * step * Math.sin(tilt * lean), step * 0.95, h * 0.62, { tilt })
      : spot(w / 2 - at * step * Math.sin(tilt * lean), h / 2 + at * step * Math.cos(tilt * lean), w * 0.72, step * 0.95, { tilt }));
  })
});

// The layouts in the order for a canvas: made for its shape first, those for every shape next.
export function sortedLayouts(width, height, count) {
  const shape = upright(width, height) ? 'upright' : wide(width, height) ? 'wide' : 'any';
  const rank = ({ fits }) => fits === shape ? 0 : fits === 'any' || fits === 'long' && shape !== 'any' ? 1 : 2;
  return Object.entries(layouts).filter(([, one]) => !count || one.count === count).sort(([, a], [, b]) => rank(a) - rank(b));
}
