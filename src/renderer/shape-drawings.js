// More drawn stickers. What looks hand-drawn is one pen line with a changing width; the clean ones are plain shapes.
// Openings are left out of the shape, not painted, so every mark works in every color on every picture.
const round = (value) => Math.round(value * 10) / 10;
const line = (points) => `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}`;

// A soft curve through all points, in small steps. A point that is there twice is a corner.
function curve(points, steps = 10) {
  const at = (index) => points[Math.max(0, Math.min(points.length - 1, index))];
  const result = [];
  for (let index = 0; index < points.length - 1; index++) for (let step = 0; step < steps; step++) {
    const [a, b, c, d] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    const t = step / steps;
    result.push([0, 1].map((side) => 0.5 * (2 * b[side] + (c[side] - a[side]) * t + (2 * a[side] - 5 * b[side] + 4 * c[side] - d[side]) * t * t + (3 * b[side] - a[side] - 3 * c[side] + d[side]) * t ** 3)));
  }
  return [...result, points.at(-1)].filter(([x, y], index, all) => !index || Math.hypot(x - all[index - 1][0], y - all[index - 1][1]) > 0.5);
}

// One line of the pen: it lands softly, presses a little more here and there, and lifts at the end. It stays down at a corner.
function stroke(points, width) {
  const pieces = [[]];
  points.forEach((point, index) => { pieces.at(-1).push(point); if (points[index + 1]?.join() === point.join()) pieces.push([]); });
  const ways = pieces.map((piece) => curve(piece));
  const count = ways.reduce((sum, way) => sum + way.length, 0) - 1;
  let before = 0;
  return ways.map((way) => {
    const [left, right] = [[], []];
    way.forEach(([x, y], index) => {
      const [from, to] = [way[Math.max(0, index - 1)], way[Math.min(way.length - 1, index + 1)]];
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      const part = (before + index) / count;
      const half = width / 2 * Math.min(1, 0.62 + part * 5, 0.5 + (1 - part) * 3.5) * (1 + 0.1 * Math.sin(part * 9 + points.length));
      const [over, down] = [-(to[1] - from[1]) / long * half, (to[0] - from[0]) / long * half];
      left.push([x + over, y + down, half]);
      right.push([x - over, y - down]);
    });
    before += way.length;
    const [first, last] = [left[0][2], left.at(-1)[2]].map(round);
    // The ends are round, like the tip of the pen.
    return `<path d="${line(left)}A${last} ${last} 0 0 0 ${right.at(-1).map(round).join(' ')}L${line(right.reverse()).slice(1)}A${first} ${first} 0 0 0 ${left[0].slice(0, 2).map(round).join(' ')}Z"/>`;
  }).join('');
}
const pairs = (numbers) => Array.from({ length: numbers.length / 2 }, (_, index) => numbers.slice(index * 2, index * 2 + 2));
const pen = (width, ...lines) => (color) => `<g fill="${color}">${lines.map((numbers) => stroke(pairs(numbers), width)).join('')}</g>`;
const dotted = (draw, ...dots) => (color) => `${draw(color)}<g fill="${color}">${dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`;
const solid = (path) => (color) => `<path fill="${color}" fill-rule="evenodd" d="${path}"/>`;
const outlined = (path) => (color) => `<path fill="${color}" fill-rule="evenodd" stroke="#17131f" stroke-width="14" stroke-linejoin="round" d="${path}"/>`;

const ring = (x, y, wide, high, count, from = 0, to = 2 * Math.PI, wobble = 0) => Array.from({ length: count + 1 }, (_, index) => {
  const angle = from + (to - from) * index / count;
  const reach = 1 + wobble * Math.sin(index * 2.4);
  return [x + Math.cos(angle) * wide * reach, y + Math.sin(angle) * high * reach];
}).flat();
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const box = (x, y, w, h, r = 0) => `M${x + r} ${y}h${w - 2 * r}${r ? `a${r} ${r} 0 0 1 ${r} ${r}` : ''}v${h - 2 * r}${r ? `a${r} ${r} 0 0 1 ${-r} ${r}` : ''}h${2 * r - w}${r ? `a${r} ${r} 0 0 1 ${-r} ${-r}` : ''}v${2 * r - h}${r ? `a${r} ${r} 0 0 1 ${r} ${-r}` : ''}Z`;
const spark = (x, y, r) => `M${x} ${y - r}Q${x + r * 0.14} ${y - r * 0.14} ${x + r} ${y}Q${x + r * 0.14} ${y + r * 0.14} ${x} ${y + r}Q${x - r * 0.14} ${y + r * 0.14} ${x - r} ${y}Q${x - r * 0.14} ${y - r * 0.14} ${x} ${y - r}Z`;
// The same uneven edge every time.
const uneven = (index) => ((Math.sin(index * 127.1) * 43758.5453) % 1 + 1) % 1;
const edge = (count, from, to, rough) => Array.from({ length: count + 1 }, (_, index) => [from[0] + (to[0] - from[0]) * index / count + (from[0] === to[0] ? (uneven(index + from[0]) - 0.5) * rough : 0), from[1] + (to[1] - from[1]) * index / count + (from[1] === to[1] ? (uneven(index * 3 + from[1]) - 0.5) * rough : 0)]);
const polygon = (count, x, y, reach, start = 0) => Array.from({ length: count }, (_, index) => { const angle = start + index * 2 * Math.PI / count; const r = typeof reach === 'function' ? reach(index) : reach; return [x + Math.cos(angle) * r, y + Math.sin(angle) * r]; });

// A postage stamp: half circles bitten out of all four sides.
const bites = (count, right, down) => Array.from({ length: count }, () => `${right || down ? `l${right * 7} ${down * 7}` : ''}a13 13 0 0 0 ${right * 26} ${down * 26}l${right * 7} ${down * 7}`).join('');
const stamp = `M20 20${bites(12, 1, 0)}${bites(14, 0, 1)}${bites(12, -1, 0)}${bites(14, 0, -1)}Z`;
const holes = (y) => Array.from({ length: 7 }, (_, index) => box(34 + index * 102, y, 56, 40, 10)).join('');

const arrows = 'Arrows';
const lines = 'Circles and lines';
const signs = 'Signs and sparks';
const labels = 'Bubbles and labels';
const things = 'Things';
const plain = 'Plain shapes';

export const drawingGroups = { arrows, lines, signs, labels, things, plain };
export const moreDrawings = {
  loopArrow: ['Loop arrow', 640, 400, pen(22, [30, 300, 150, 318, 290, 280, 372, 190, 366, 88, 288, 62, 240, 134, 282, 236, 408, 290, 590, 262], [502, 178, 552, 220, 598, 260, 548, 300, 506, 356]), arrows],
  zigzagArrow: ['Zigzag arrow', 660, 320, pen(24, [30, 240, 170, 70, 170, 70, 262, 236, 262, 236, 386, 66, 386, 66, 470, 180, 620, 176], [534, 98, 582, 140, 628, 176, 580, 212, 540, 264]), arrows],
  twoHeads: ['Arrow with two heads', 700, 240, pen(24, [44, 126, 200, 108, 420, 110, 656, 122], [140, 34, 92, 82, 40, 126, 96, 164, 146, 208], [560, 30, 608, 78, 660, 122, 606, 162, 556, 206]), arrows],
  dashedArrow: ['Dashed arrow', 660, 400, pen(22, [34, 346, 62, 296, 92, 256], [136, 206, 178, 172, 226, 144], [290, 118, 344, 106, 402, 106], [466, 116, 518, 140, 562, 172], [596, 82, 602, 142, 612, 214, 556, 206, 484, 208]), arrows],
  swirlArrow: ['Swirl arrow', 560, 540, pen(22, [276, 260, 306, 222, 268, 182, 206, 208, 188, 284, 238, 352, 334, 352, 408, 272, 392, 152, 284, 76, 142, 98, 58, 216, 78, 372, 190, 470, 340, 484, 506, 450], [424, 376, 468, 412, 514, 448, 474, 486, 440, 526]), arrows],
  backArrow: ['Turn back', 520, 440, pen(24, [60, 134, 240, 120, 400, 134, 476, 222, 420, 332, 270, 372, 110, 366], [162, 32, 108, 84, 52, 134, 110, 180, 164, 238]), arrows],
  blockArrow: ['Big arrow', 640, 420, outlined('M20 142h330V24l270 186-270 186V278H20Z'), arrows],
  chevrons: ['Three arrowheads', 620, 380, solid('M20 20h90l110 170-110 170H20l110-170ZM210 20h90l110 170-110 170h-90l110-170ZM400 20h90l110 170-110 170h-90l110-170Z'), arrows],

  scribbleRing: ['Scribbled circle', 640, 440, pen(13, ring(320, 220, 280, 182, 37, 3.6, 3.6 + 5.5 * Math.PI, 0.08)), lines],
  doubleUnderline: ['Double underline, curved', 700, 160, pen(24, [24, 36, 230, 78, 460, 78, 676, 30], [110, 98, 270, 132, 430, 132, 590, 92]), lines],
  flourish: ['Swinging underline', 700, 170, pen(19, [24, 62, 240, 38, 480, 32, 672, 46, 672, 46, 460, 64, 250, 88, 176, 116, 300, 116, 470, 112, 560, 128]), lines],
  brush: ['Brush stroke', 760, 210, solid(`${line([...edge(16, [44, 34], [716, 34], 20), ...edge(9, [730, 34], [730, 172], 62), ...edge(16, [700, 176], [52, 176], 22), ...edge(9, [34, 172], [34, 40], 48)])}Z${box(600, 74, 118, 5, 2)}${box(560, 116, 150, 6, 3)}${box(640, 146, 80, 4, 2)}${box(70, 96, 74, 4, 2)}`), lines],
  highlighter: ['Highlighter', 760, 150, (color) => `<path fill="${color}" fill-opacity=".5" d="M26 34 742 14l-10 54 14 50L22 138l12-52Z"/>`, lines],
  scribble: ['Scratched out', 700, 240, pen(20, [30, 150, 130, 40, 100, 196, 226, 44, 196, 204, 324, 40, 294, 208, 420, 42, 392, 204, 516, 46, 490, 198, 610, 52, 586, 190, 672, 92]), lines],
  zigzagLine: ['Zigzag line', 700, 120, pen(17, [22, 88, 82, 30, 82, 30, 140, 90, 140, 90, 200, 28, 200, 28, 262, 92, 262, 92, 320, 30, 320, 30, 382, 90, 382, 90, 442, 28, 442, 28, 502, 92, 502, 92, 562, 30, 562, 30, 620, 88, 620, 88, 678, 32]), lines],
  brackets: ['Square brackets', 640, 420, pen(22, [120, 36, 40, 40, 40, 40, 36, 210, 42, 382, 42, 382, 124, 380], [518, 36, 600, 38, 600, 38, 604, 210, 598, 384, 598, 384, 516, 380]), lines],
  braces: ['Curly brackets', 640, 460, pen(20, [128, 32, 80, 52, 78, 134, 78, 196, 28, 230, 28, 230, 78, 266, 78, 330, 82, 408, 130, 430], [512, 32, 560, 52, 562, 134, 562, 196, 612, 230, 612, 230, 562, 266, 562, 330, 558, 408, 510, 430]), lines],
  dashedRing: ['Dashed circle', 600, 600, pen(22, ...Array.from({ length: 12 }, (_, index) => ring(300, 300, 268, 268, 4, index * Math.PI / 6, index * Math.PI / 6 + 0.33))), lines],

  clickRays: ['Click rays', 460, 360, pen(26, [40, 214, 116, 246], [104, 88, 158, 166], [230, 34, 230, 132], [356, 88, 302, 166], [420, 214, 344, 246]), signs],
  sparkles: ['Sparkles', 560, 560, solid(spark(220, 310, 210) + spark(448, 124, 104) + spark(462, 446, 74)), signs],
  lightning: ['Lightning', 420, 600, outlined('M250 16 40 336h132L118 584l262-344H236L330 16Z'), signs],
  splash: ['Splash', 640, 600, solid(`M318 92c40-6 46 62 86 70s74-52 104-24-24 72-10 106 88 28 88 68-68 28-92 60 26 84-8 108-68-34-104-22-28 92-70 90-28-70-62-92-88 26-112-6 34-64 22-102-96-32-94-72 76-14 98-44-22-82 12-104 66 32 98 16 14-48 44-52Z${circle(528, 62, 24)}${circle(66, 470, 28)}${circle(560, 500, 18)}${circle(116, 92, 16)}`), signs],
  crown: ['Crown', 600, 440, pen(24, [92, 372, 60, 130, 60, 130, 190, 250, 190, 250, 300, 60, 300, 60, 412, 248, 412, 248, 540, 126, 540, 126, 508, 374, 508, 374, 300, 384, 88, 372]), signs],
  question: ['Question mark', 380, 580, dotted(pen(46, [66, 162, 100, 66, 206, 40, 310, 100, 296, 208, 212, 286, 190, 392]), [186, 512, 34]), signs],
  exclamation: ['Exclamation mark', 220, 580, dotted(pen(54, [122, 48, 114, 210, 106, 384]), [106, 512, 36]), signs],
  drawnHeart: ['Hand-drawn heart', 600, 540, pen(24, [306, 158, 256, 60, 144, 38, 48, 116, 60, 250, 168, 384, 304, 500, 304, 500, 452, 372, 548, 236, 540, 104, 438, 40, 338, 80, 290, 176]), signs],
  drawnStar: ['Hand-drawn star', 600, 580, pen(22, [120, 540, 296, 40, 296, 40, 462, 546, 462, 546, 40, 226, 40, 226, 562, 214, 562, 214, 108, 548]), signs],
  smile: ['Smiling face', 560, 560, pen(24, [330, 42, ...ring(280, 282, 240, 236, 16, -1.4, 5.1, 0.012)], [196, 206, 198, 252], [358, 200, 360, 248], [156, 334, 206, 402, 288, 424, 368, 394, 412, 326]), signs],
  checkBox: ['Checked box', 600, 540, pen(24, [442, 108, 250, 102, 60, 112, 60, 112, 54, 300, 62, 500, 62, 500, 260, 506, 450, 498, 450, 498, 456, 370], [152, 280, 212, 330, 262, 400, 262, 400, 390, 200, 566, 44]), signs],
  spiral: ['Spiral', 560, 560, pen(20, Array.from({ length: 40 }, (_, index) => { const reach = 12 + index * 6.2; return [280 + Math.cos(index * 0.5) * reach, 280 + Math.sin(index * 0.5) * reach]; }).flat()), signs],

  roundBubble: ['Round speech bubble', 640, 520, outlined('M320 22c166 0 298 88 298 200s-132 200-298 200c-30 0-58-3-85-8L108 496l24-116C62 344 22 286 22 222 22 110 154 22 320 22Z'), labels],
  shoutBubble: ['Shouting bubble', 680, 560, outlined(`${line([...polygon(28, 340, 250, (index) => index % 2 ? 176 : 236).map(([x, y]) => [340 + (x - 340) * 1.36, y]).slice(0, 9), [150, 540], ...polygon(28, 340, 250, (index) => index % 2 ? 176 : 236).map(([x, y]) => [340 + (x - 340) * 1.36, y]).slice(11)])}Z`), labels],
  typingBubble: ['Someone is typing', 560, 380, outlined(`M150 24h260c72 0 130 54 130 122s-58 122-130 122H196L92 350l12-92C54 240 20 196 20 146 20 78 78 24 150 24Z${circle(168, 146, 30)}${circle(280, 146, 30)}${circle(392, 146, 30)}`), labels],
  drawnBubble: ['Hand-drawn bubble', 640, 540, pen(20, [214, 402, 100, 372, 34, 280, 52, 140, 180, 52, 344, 34, 510, 66, 604, 170, 590, 300, 480, 386, 320, 408, 320, 408, 250, 460, 170, 506, 170, 506, 200, 450, 216, 396]), labels],
  priceTag: ['Price tag', 640, 380, outlined(`M206 24h390a24 24 0 0 1 24 24v284a24 24 0 0 1-24 24H206L22 190Z${circle(176, 190, 30)}`), labels],
  ribbon: ['Ribbon', 760, 230, outlined('M130 20h500v52h112l-52 66 52 66H590v-42H170v42H18l52-66-52-66h112Z'), labels],
  stamp: ['Postage stamp', 520, 600, solid(`${stamp}${box(62, 62, 396, 476)}${box(78, 78, 364, 444)}`), labels],
  ticket: ['Ticket', 700, 320, outlined(`M44 22h612a24 24 0 0 1 24 24v72a44 44 0 0 0 0 84v72a24 24 0 0 1-24 24H44a24 24 0 0 1-24-24v-72a44 44 0 0 0 0-84V46a24 24 0 0 1 24-24Z${[52, 112, 172, 232].map((y) => box(494, y, 10, 36, 5)).join('')}`), labels],
  tornPaper: ['Torn paper', 720, 320, solid(`${line([...edge(4, [24, 22], [696, 22], 4), ...edge(5, [698, 30], [698, 262], 5), ...edge(34, [698, 278], [22, 278], 42), ...edge(5, [22, 262], [22, 30], 5)])}Z`), labels],
  note: ['Sticky note', 540, 540, outlined('M24 24h492v340L364 516H24ZM364 516V364h152Z'), labels],

  play: ['Play button', 560, 560, solid(`${circle(280, 280, 264)}M218 158c0-16 16-26 30-18l190 122c14 8 14 28 0 36L248 420c-14 8-30-2-30-18Z`), things],
  pointer: ['Mouse pointer', 400, 580, outlined('M30 26v420l98-92 66 180 84-32-68-176h144Z'), things],
  pin: ['Map pin', 440, 600, outlined(`M220 20c112 0 200 86 200 194 0 142-140 262-200 366C160 476 20 356 20 214 20 106 108 20 220 20Z${circle(220, 212, 74)}`), things],
  bell: ['Bell', 520, 580, outlined('M260 20c22 0 38 16 38 38v10c82 18 136 86 136 172 0 116 28 160 66 198v26H20v-26c38-38 66-82 66-198 0-86 54-154 136-172V58c0-22 16-38 38-38ZM190 492h140c-6 42-34 66-70 66s-64-24-70-66Z'), things],
  cart: ['Shopping cart', 620, 540, dotted(pen(28, [26, 60, 104, 62, 104, 62, 142, 210, 186, 390, 186, 390, 350, 394, 514, 386], [122, 130, 340, 134, 586, 132, 586, 132, 562, 220, 530, 304, 530, 304, 350, 316, 170, 318]), [234, 470, 38], [470, 470, 38]), things],
  phone: ['Phone frame', 400, 760, solid(`${box(16, 16, 368, 728, 62)}${box(40, 40, 320, 680, 42)}${box(150, 56, 100, 26, 13)}`), things],
  film: ['Film frame', 760, 480, solid(`${box(16, 16, 728, 448, 16)}${holes(32)}${holes(408)}${box(34, 96, 692, 288, 10)}`), things],
  photo: ['Instant photo', 560, 660, outlined(`${box(20, 20, 520, 620, 10)}${box(62, 62, 436, 436)}`), things],
  browser: ['Browser window', 760, 540, solid(`${box(16, 16, 728, 508, 30)}${box(38, 100, 684, 402, 14)}${circle(68, 58, 14)}${circle(112, 58, 14)}${circle(156, 58, 14)}${box(204, 42, 500, 32, 16)}`), things],
  magnifier: ['Magnifier', 580, 580, solid(`${circle(230, 230, 210)}${circle(230, 230, 158)}M374 414l40-40 138 138a28 28 0 0 1-40 40Z`), things],
  clock: ['Clock', 560, 560, pen(24, [302, 40, ...ring(280, 282, 238, 238, 16, -1.45, 5, 0.01)], [280, 134, 282, 286, 282, 286, 388, 346]), things],
  camera: ['Camera', 660, 520, outlined(`M206 92l34-66h180l34 66h138a46 46 0 0 1 46 46v316a46 46 0 0 1-46 46H68a46 46 0 0 1-46-46V138a46 46 0 0 1 46-46Z${circle(330, 292, 128)}${circle(330, 292, 74)}`), things],

  circleLine: ['Circle line', 560, 560, solid(`${circle(280, 280, 264)}${circle(280, 280, 232)}`), plain],
  diamond: ['Diamond', 520, 520, solid('M260 10 510 260 260 510 10 260Z'), plain],
  hexagon: ['Hexagon', 580, 520, solid(`${line(polygon(6, 290, 260, 276))}Z`), plain]
};
