// Draws the backgrounds of background-library.js, all but the blurred pictures. Every size is a part of the shorter side of the
// frame, so that upright, wide, small and large pictures show the same.
import { chance } from './project-model.js';

const { PI, sin, cos, max, min, abs, ceil, floor, round, hypot } = Math;
const circle = (c, x, y, r) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, 2 * PI); };
function fill(c, color, path) { c.fillStyle = color; c.beginPath(); path(); c.fill(); }
function shape(c, points) { points.forEach(([x, y], index) => index ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); }
// Calls `draw` for a net of places around the middle, one more than fits on each side. `lean` moves every second row.
function net(w, h, wide, tall, draw, lean = 0) {
  const [across, down] = [ceil(w / 2 / wide) + 1, ceil(h / 2 / tall) + 1];
  for (let row = -down; row <= down; row++) for (let column = -across; column <= across; column++) {
    draw(w / 2 + (column + (row % 2 ? lean : 0)) * wide, h / 2 + row * tall, column, row);
  }
}
const pick = (colors, column, row, seed = 0) => colors[floor(chance(column * 12.7 + row * 311.3 + seed) * colors.length)];
const rest = (value, by) => ((value % by) + by) % by;

function star(c, x, y, r, points = 5, inner = 0.42, angle = -PI / 2) {
  shape(c, Array.from({ length: points * 2 }, (_, index) => {
    const [reach, way] = [index % 2 ? r * inner : r, angle + index * PI / points];
    return [x + cos(way) * reach, y + sin(way) * reach];
  }));
}
function heart(c, x, y, r) {
  c.moveTo(x, y + r * 0.9);
  c.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.75, y - r * 1.15, x, y - r * 0.35);
  c.bezierCurveTo(x + r * 0.75, y - r * 1.15, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
}

// Colors along a line, as in CSS: 180 runs down, 90 to the right.
const line = (degrees, ...colors) => (c, w, h) => {
  const angle = degrees * PI / 180;
  const reach = (abs(w * sin(angle)) + abs(h * cos(angle))) / 2;
  const [x, y] = [sin(angle) * reach, -cos(angle) * reach];
  const run = c.createLinearGradient(w / 2 - x, h / 2 - y, w / 2 + x, h / 2 + y);
  colors.forEach((color, index) => run.addColorStop(index / (colors.length - 1), color));
  c.fillStyle = run;
  c.fillRect(0, 0, w, h);
};
// A light without a visible edge. `color` is red, green and blue.
function light(c, w, h, x, y, reach, color, strength = 1) {
  const r = reach * hypot(w, h);
  const glow = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, r);
  for (let step = 0; step <= 8; step++) glow.addColorStop(step / 8, `rgba(${color},${(strength * (0.5 + 0.5 * cos(step / 8 * PI))).toFixed(3)})`);
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
}
const lights = (base, ...list) => (c, w, h) => {
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  for (const one of list) light(c, w, h, ...one);
};
const plain = (c, w, h, color) => { c.fillStyle = color; c.fillRect(0, 0, w, h); };
function stripes(c, w, h, wide, angle, colors, shift = 0) {
  const reach = hypot(w, h) / 2 + wide * colors.length;
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(angle);
  const count = ceil(reach / wide / colors.length) * colors.length;
  // Half a point more on the right, so that no line shows between two stripes.
  for (let index = -count; index < count; index++) { c.fillStyle = colors[rest(index, colors.length)]; c.fillRect(index * wide + shift, -reach, wide + 0.5, reach * 2); }
  c.restore();
}
function rays(c, w, h, count, colors, turn = 0) {
  const reach = hypot(w, h);
  for (let index = 0; index < count; index++) {
    const [from, to] = [turn + index * 2 * PI / count, turn + (index + 1.01) * 2 * PI / count];
    fill(c, colors[index % colors.length], () => shape(c, [[w / 2, h / 2], [w / 2 + cos(from) * reach, h / 2 + sin(from) * reach], [w / 2 + cos(to) * reach, h / 2 + sin(to) * reach]]));
  }
}
function grid(c, w, h, step, color, wide) {
  c.fillStyle = color;
  for (let x = rest(w / 2, step); x < w; x += step) c.fillRect(x - wide / 2, 0, wide, h);
  for (let y = rest(h / 2, step); y < h; y += step) c.fillRect(0, y - wide / 2, w, wide);
}

// Each is called with the canvas, its width and height and a hundredth of its shorter side.
const still = {
  sunriseSky: line(170, '#ffe27a', '#ffb07c', '#ff7fa0'),
  peachSky: line(150, '#ffe3cf', '#ffc3ad', '#ffa6b8'),
  clearSky: line(180, '#3fa2f2', '#9bd4fb', '#f4fbff'),
  mintLeaf: line(135, '#d8fbe6', '#8fe8cf', '#45c4c0'),
  lemonLime: line(135, '#fff35c', '#c6ec4a', '#5ec93f'),
  candyFloss: lights('#f6d5f5', [0.1, 0.1, 0.62, '255,140,200'], [0.95, 0.9, 0.66, '120,205,255'], [0.9, 0.05, 0.4, '255,236,190']),
  lilacHaze: line(160, '#c5b0f5', '#e4d6fc', '#fbf8ff'),
  shallowSea: line(180, '#7ff0dc', '#22b8d6', '#1667c4'),
  creamPaper: lights('#f3e9d8', [0.5, 0.4, 0.6, '255,252,244']),
  silverGrey: line(135, '#f3f5f7', '#c4cad1', '#eceff2', '#aeb6bf'),
  whiteStudio: lights('#dfe3e8', [0.5, 0.45, 0.62, '255,255,255']),
  greyStudio: lights('#4a4f55', [0.5, 0.42, 0.55, '176,182,188']),
  blackStudio: lights('#050506', [0.5, 0.4, 0.5, '62,64,72']),
  blueStudio: lights('#0c2a5c', [0.5, 0.42, 0.55, '70,150,240']),
  rosePetal: line(145, '#ffd3e0', '#f986ae', '#cf2f6e'),
  sunsetSky: line(180, '#48277f', '#c13b78', '#ff7a4a', '#ffcb66'),
  fireGlow: lights('#4d0a05', [0.5, 1.05, 0.85, '225,50,10'], [0.5, 1.1, 0.6, '255,140,20'], [0.5, 1.12, 0.36, '255,236,120']),
  goldShine: line(115, '#8a5f17', '#f7dc8b', '#b98423', '#fff0b3', '#a87418', '#e9c25f'),
  deepForest: line(160, '#2f6b45', '#17452f', '#08211a'),
  wineRed: lights('#1c0309', [0.3, 0.25, 0.75, '150,20,52']),
  midnight: line(155, '#0a1238', '#1f2a6e', '#4b2a86'),
  electric: line(120, '#1546ff', '#8a2bff', '#ff2fa8'),
  rainbowMix: line(90, '#ff5a5a', '#ffb13d', '#ffee4f', '#58d86a', '#3fb4ff', '#8a64ff', '#ff6ad0'),
  tropicMix: lights('#ff7f8f', [0.05, 0.1, 0.6, '255,222,70'], [0.95, 0.95, 0.65, '10,190,190'], [0.95, 0.1, 0.45, '255,80,170']),
  berryMix: lights('#5a1a8c', [0.1, 0.9, 0.6, '225,30,80'], [0.95, 0.1, 0.6, '40,70,230'], [0.5, 0.4, 0.3, '190,70,220']),
  northMix: lights('#07122e', [0.2, 0.3, 0.45, '40,220,150', 0.85], [0.75, 0.25, 0.42, '130,70,230', 0.85], [0.55, 0.5, 0.35, '30,160,190', 0.7]),

  polkaDots(c, w, h, u) { plain(c, w, h, '#e23b45'); fill(c, '#fff', () => net(w, h, 14 * u, 7 * u, (x, y) => circle(c, x, y, 2.5 * u), 0.5)); },
  fineDots(c, w, h, u) { plain(c, w, h, '#fbfbfa'); fill(c, '#a9b0b8', () => net(w, h, 4 * u, 4 * u, (x, y) => circle(c, x, y, 0.45 * u))); },
  sizedDots(c, w, h, u) { plain(c, w, h, '#ffe14d'); fill(c, '#ff5a7a', () => net(w, h, 6 * u, 3 * u, (x, y) => circle(c, x, y, max(0, y / h) * 3.1 * u), 0.5)); },
  slantStripes(c, w, h, u) { stripes(c, w, h, 9 * u, PI / 4, ['#ffcf1f', '#1d1d1f']); },
  candyStripes(c, w, h, u) { stripes(c, w, h, 7 * u, 0, ['#ff9cc0', '#fff6f9']); },
  beachStripes(c, w, h, u) { plain(c, w, h, '#fbf4e4'); stripes(c, w, h, 3 * u, PI / 2, ['#fbf4e4', '#fbf4e4', '#fbf4e4', '#2f6fb5']); },
  checkerboard(c, w, h, u) { plain(c, w, h, '#f7f7f7'); c.fillStyle = '#19191b'; net(w, h, 12 * u, 12 * u, (x, y, column, row) => { if (rest(column + row, 2)) c.fillRect(x, y, 12 * u, 12 * u); }); },
  tablecloth(c, w, h, u) { plain(c, w, h, '#fff'); c.fillStyle = 'rgba(214,40,48,.5)'; const s = 7 * u; for (let x = rest(w / 2, 2 * s) - 2 * s; x < w; x += 2 * s) c.fillRect(x, 0, s, h); for (let y = rest(h / 2, 2 * s) - 2 * s; y < h; y += 2 * s) c.fillRect(0, y, w, s); },
  graphPaper(c, w, h, u) { plain(c, w, h, '#fdfefe'); grid(c, w, h, 3 * u, '#cfe2f3', 0.16 * u); grid(c, w, h, 15 * u, '#8fb9de', 0.3 * u); },
  blueprintGrid(c, w, h, u) { plain(c, w, h, '#17539e'); grid(c, w, h, 5 * u, 'rgba(255,255,255,.18)', 0.18 * u); grid(c, w, h, 25 * u, 'rgba(255,255,255,.5)', 0.3 * u); },
  linedPaper(c, w, h, u) { plain(c, w, h, '#fffdf4'); c.fillStyle = '#a9c6e6'; for (let y = 14 * u; y < h; y += 6 * u) c.fillRect(0, y, w, 0.3 * u); c.fillStyle = '#ef8b8b'; c.fillRect(12 * u, 0, 0.4 * u, h); },
  zigzag(c, w, h, u) {
    const colors = ['#ff8a3c', '#fff', '#6a4bc4', '#fff'];
    const [wide, tall] = [8 * u, 6 * u];
    for (let row = -2; row * tall < h + 2 * wide; row++) fill(c, colors[rest(row, 4)], () => {
      const points = [];
      for (let index = -1; index * wide < w + 2 * wide; index++) points.push([index * wide, row * tall + (index % 2 ? wide : 0) - wide]);
      shape(c, [...points, [w + 2 * wide, h + wide], [-wide, h + wide]]);
    });
  },
  seaWaves(c, w, h, u) {
    const colors = ['#1d5fa8', '#2f7fcb', '#5aa6e4', '#9ccff5'];
    plain(c, w, h, colors[0]);
    for (let row = 0; row * 7 * u < h + 14 * u; row++) fill(c, colors[row % 4], () => {
      const points = [];
      for (let x = -u; x <= w + 2 * u; x += u) points.push([x, (row * 7 - 1) * u + sin(x / u / 4.2 + row * 1.6) * 2.6 * u]);
      shape(c, [...points, [w + 2 * u, h + u], [-u, h + u]]);
    });
  },
  fishScales(c, w, h, u) {
    const r = 8 * u;
    // From the top down, so that each row covers the lower half of the one before.
    const rows = ceil(2 * h / r) + 4;
    for (let row = 0; row < rows; row++) for (let x = (row % 2 ? 0 : -r); x < w + 2 * r; x += 2 * r) {
      for (const [part, color] of [[1, '#eafaf6'], [0.92, pick(['#17988f', '#1fb0a2', '#128079', '#3cc4b2'], round(x / r), row)], [0.5, '#0d6f6a']]) fill(c, color, () => circle(c, x, h + r - (rows - row) * r * 0.5, r * part));
    }
  },
  triangleMix(c, w, h, u) {
    const [s, colors] = [13 * u, ['#0e4b6e', '#14708f', '#1e9aa8', '#46bfae', '#8fdcb4', '#c9f0c6']];
    net(w, h, s, s, (x, y, column, row) => {
      const [a, b, d, e] = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
      const halves = rest(column + row, 2) ? [[a, b, d], [a, d, e]] : [[a, b, e], [b, d, e]];
      halves.forEach((points, half) => { const color = pick(colors, column, row, half * 57); fill(c, color, () => shape(c, points)); c.strokeStyle = color; c.lineWidth = 0.1 * u; c.stroke(); });
    });
  },
  honeycombGold(c, w, h, u) {
    const r = 8 * u;
    plain(c, w, h, '#8a5200');
    net(w, h, r * Math.sqrt(3), r * 1.5, (x, y, column, row) => fill(c, pick(['#ffbe2e', '#ffaa14', '#ffcf57', '#f79a08'], column, row),
      () => shape(c, Array.from({ length: 6 }, (_, side) => [x + cos(PI / 6 + side * PI / 3) * r * 0.92, y + sin(PI / 6 + side * PI / 3) * r * 0.92]))), 0.5);
  },
  brickWall(c, w, h, u) { plain(c, w, h, '#d9cbbd'); net(w, h, 18 * u, 8 * u, (x, y, column, row) => { c.fillStyle = pick(['#a8432f', '#b54e36', '#9a3a2a', '#c05a40'], column, row); c.fillRect(x, y, 17 * u, 7 * u); }, 0.5); },
  plusSigns(c, w, h, u) { plain(c, w, h, '#5fd0b3'); c.fillStyle = '#fff'; net(w, h, 11 * u, 5.5 * u, (x, y) => { c.fillRect(x - 2 * u, y - 0.6 * u, 4 * u, 1.2 * u); c.fillRect(x - 0.6 * u, y - 2 * u, 1.2 * u, 4 * u); }, 0.5); },
  starryPaper(c, w, h, u) { plain(c, w, h, '#17224f'); net(w, h, 15 * u, 7.5 * u, (x, y, column, row) => fill(c, '#ffd052', () => star(c, x, y, (rest(row, 4) < 2 ? 3 : 1.6) * u, 5, 0.42, -PI / 2 + chance(column + row * 91) * 1.2)), 0.5); },
  heartPaper(c, w, h, u) { plain(c, w, h, '#ffd0dc'); net(w, h, 15 * u, 7.5 * u, (x, y, column, row) => fill(c, rest(row, 4) < 2 ? '#e8354f' : '#fff', () => heart(c, x, y, 2.8 * u)), 0.5); },
  flowerPaper(c, w, h, u) {
    plain(c, w, h, '#4b86d8');
    net(w, h, 18 * u, 9 * u, (x, y, column, row) => {
      const from = chance(column * 7 + row * 53) * PI;
      fill(c, '#fff', () => { for (let part = 0; part < 6; part++) circle(c, x + cos(from + part * PI / 3) * 2.2 * u, y + sin(from + part * PI / 3) * 2.2 * u, 1.45 * u); });
      fill(c, '#ffcc33', () => circle(c, x, y, 1.3 * u));
    }, 0.5);
  },
  leafPaper(c, w, h, u) {
    plain(c, w, h, '#f7f1df');
    net(w, h, 13 * u, 9 * u, (x, y, column, row) => {
      c.save();
      c.translate(x, y);
      c.rotate(chance(column * 31 + row * 17) * 2 * PI);
      fill(c, pick(['#3f8f4f', '#6fb35a', '#2b6b45', '#a5c86a'], column, row), () => { c.moveTo(-5 * u, 0); c.quadraticCurveTo(0, -4 * u, 5 * u, 0); c.quadraticCurveTo(0, 4 * u, -5 * u, 0); });
      c.fillStyle = 'rgba(255,255,255,.7)';
      c.fillRect(-5 * u, -0.15 * u, 9 * u, 0.3 * u);
      c.restore();
    }, 0.5);
  },
  ringPattern(c, w, h, u) { plain(c, w, h, '#fff4e2'); const r = 10 * u; net(w, h, 2 * r, 2 * r, (x, y, column, row) => { const colors = rest(column + row, 2) ? ['#f2603c', '#fff4e2', '#f7a531', '#fff4e2'] : ['#1f8a86', '#fff4e2', '#f2603c', '#fff4e2']; colors.forEach((color, index) => fill(c, color, () => circle(c, x, y, r * (0.94 - index * 0.23)))); }); },
  sunRays(c, w, h) { rays(c, w, h, 24, ['#ff9a2e', '#ffc04d']); light(c, w, h, 0.5, 0.5, 0.35, '255,244,190', 0.9); },
  starTiles(c, w, h, u) {
    const s = 20 * u;
    plain(c, w, h, '#f4ead2');
    net(w, h, s, s, (x, y) => {
      fill(c, '#14607a', () => star(c, x, y, s * 0.54, 8, 0.765, 0));
      fill(c, '#f4ead2', () => star(c, x, y, s * 0.4, 8, 0.765, 0));
      fill(c, '#c8662c', () => star(c, x, y, s * 0.31, 8, 0.6, 0));
      fill(c, '#1d9a8c', () => star(c, x + s / 2, y + s / 2, s * 0.2, 4, 0.5, 0));
    });
  },
  diamondKnit(c, w, h, u) {
    const [wide, tall] = [16 * u, 24 * u];
    plain(c, w, h, '#2b4a6f');
    net(w, h, wide, tall / 2, (x, y, column, row) => { if (rest(row, 2)) fill(c, rest(column, 2) ? '#c8503f' : '#e9ddc2', () => shape(c, [[x, y - tall / 2], [x + wide / 2, y], [x, y + tall / 2], [x - wide / 2, y]])); }, 0.5);
    c.strokeStyle = 'rgba(255,255,255,.65)';
    c.lineWidth = 0.3 * u;
    c.setLineDash([1.2 * u, 0.9 * u]);
    c.beginPath();
    net(w, h, wide, tall, (x, y) => { shape(c, [[x, y - tall / 2], [x + wide / 2, y], [x, y + tall / 2], [x - wide / 2, y]]); });
    c.stroke();
    c.setLineDash([]);
  },
  terrazzo(c, w, h, u) {
    plain(c, w, h, '#f2eee7');
    net(w, h, 7 * u, 7 * u, (x, y, column, row) => {
      const roll = (at) => chance(column * 19.1 + row * 143.7 + at * 7.3);
      const r = (1 + roll(1) * 2.3) * u;
      fill(c, pick(['#e58f7b', '#3f6f73', '#e4b84f', '#a9b7b0', '#6b4a3f'], column, row), () => shape(c, Array.from({ length: 5 }, (_, side) => {
        const [way, reach] = [side * 2 * PI / 5 + roll(side + 2), r * (0.6 + 0.6 * roll(side + 8))];
        return [x + (roll(14) - 0.5) * 5 * u + cos(way) * reach, y + (roll(15) - 0.5) * 5 * u + sin(way) * reach];
      })));
    });
  },
  partyShapes(c, w, h, u) {
    plain(c, w, h, '#fff7ea');
    net(w, h, 13 * u, 13 * u, (x, y, column, row) => {
      const color = pick(['#ff5a6e', '#ffb400', '#1fb3a6', '#5a6cf0', '#111'], column, row, 5);
      c.save();
      c.translate(x + (chance(column * 3 + row * 71) - 0.5) * 5 * u, y + (chance(column * 5 + row * 37) - 0.5) * 5 * u);
      c.rotate(chance(column * 11 + row * 23) * PI);
      [c.fillStyle, c.strokeStyle, c.lineWidth] = [color, color, 0.9 * u];
      c.beginPath();
      const kind = floor(chance(column * 29 + row * 13) * 4);
      if (kind === 0) { circle(c, 0, 0, 2.2 * u); c.stroke(); }
      else if (kind === 1) c.fillRect(-3.4 * u, -0.6 * u, 6.8 * u, 1.2 * u);
      else if (kind === 2) { shape(c, [[0, -2.8 * u], [2.6 * u, 1.8 * u], [-2.6 * u, 1.8 * u]]); c.fill(); }
      else { for (let x = -4; x <= 4; x += 0.4) c.lineTo(x * u, sin(x * 2.2) * 1.1 * u); c.stroke(); }
      c.restore();
    });
  }
};

// These also get the time in seconds.
const moving = {
  driftingColors(c, w, h, u, t) {
    plain(c, w, h, '#ffd9e6');
    [['255,214,92', 0, 0.31], ['255,110,170', 2.1, 0.23], ['90,190,255', 4.2, 0.27], ['180,140,255', 5.3, 0.19]].forEach(([color, from, pace]) => light(c, w, h, 0.5 + 0.48 * sin(t * pace + from), 0.5 + 0.48 * cos(t * pace * 1.3 + from * 1.7), 0.5, color, 0.95));
  },
  darkLights(c, w, h, u, t) {
    plain(c, w, h, '#05060f');
    [['30,90,255', 0, 0.3], ['150,40,230', 2.4, 0.24], ['0,190,200', 4.4, 0.2]].forEach(([color, from, pace]) => light(c, w, h, 0.5 + 0.45 * cos(t * pace + from), 0.5 + 0.45 * sin(t * pace * 1.4 + from * 2.2), 0.42, color, 0.85));
  },
  slidingStripes(c, w, h, u, t) { stripes(c, w, h, 11 * u, PI / 5, ['#19b7a6', '#22cdb9'], rest(t * 6 * u, 22 * u)); },
  slidingDots(c, w, h, u, t) {
    plain(c, w, h, '#6b4be0');
    const shift = rest(t * 5 * u, 14 * u);
    fill(c, '#a591ff', () => net(w + 28 * u, h + 28 * u, 14 * u, 7 * u, (x, y) => circle(c, x - 14 * u + shift, y - 14 * u - shift, 2.7 * u), 0.5));
  },
  turningRays(c, w, h, u, t) { rays(c, w, h, 20, ['#ff5f8a', '#ff86a8'], t * 0.18); light(c, w, h, 0.5, 0.5, 0.3, '255,235,240', 0.75); },
  rollingWaves(c, w, h, u, t) {
    line(180, '#e6f7ff', '#a5dcf7')(c, w, h);
    ['#7cc7ee', '#4ba7de', '#2784c6', '#1562a3', '#0c467c'].forEach((color, row) => fill(c, color, () => {
      const points = [];
      for (let x = -u; x <= w + 2 * u; x += u) points.push([x, h * (0.3 + row * 0.145) + sin(x / u / (13 - row) + t * (0.6 + row * 0.16) * (row % 2 ? -1 : 1) + row * 2) * (3 + row * 0.5) * u]);
      shape(c, [...points, [w + 2 * u, h + u], [-u, h + u]]);
    }));
  },
  risingBubbles(c, w, h, u, t) {
    line(180, '#8be4f7', '#1f8fd0', '#0c4f94')(c, w, h);
    for (let one = 0; one < 46; one++) {
      const r = (1 + chance(one * 3.1) ** 2 * 5) * u;
      const y = h + r - rest(chance(one * 7.7) * (h + 2 * r) + t * (5 + chance(one * 5.3) * 9) * u, h + 2 * r);
      const x = chance(one * 13.9) * w + sin(t * 1.1 + one) * 1.6 * u;
      fill(c, 'rgba(255,255,255,.16)', () => circle(c, x, y, r));
      [c.strokeStyle, c.lineWidth] = ['rgba(255,255,255,.6)', max(0.2 * u, r * 0.07)];
      c.stroke();
      fill(c, 'rgba(255,255,255,.8)', () => circle(c, x - r * 0.35, y - r * 0.38, r * 0.17));
    }
  },
  starFlight(c, w, h, u, t) {
    plain(c, w, h, '#04050e');
    light(c, w, h, 0.5, 0.5, 0.5, '44,40,110', 0.8);
    const reach = hypot(w, h) / 2;
    for (let one = 0; one < 170; one++) {
      const part = rest(chance(one * 3.7) + t * 0.11, 1);
      const [way, far] = [chance(one * 9.1) * 2 * PI, reach * (0.05 + 1.05 * part ** 2.4)];
      fill(c, `rgba(255,255,255,${min(1, part * 1.8).toFixed(3)})`, () => circle(c, w / 2 + cos(way) * far, h / 2 + sin(way) * far, (0.15 + part * part * 0.75) * u));
    }
  },
  growingRings(c, w, h, u, t) {
    const colors = ['#ffb300', '#ff8a00', '#ffd45c', '#ff6a3d'];
    const [step, beat] = [12 * u, rest(t * 0.5, 4)];
    for (let index = ceil(hypot(w, h) / 2 / step) + 1; index >= -4; index--) {
      const r = (index + beat) * step;
      if (r > 0) fill(c, colors[rest(index, 4)], () => circle(c, w / 2, h / 2, r));
    }
  },
  risingHearts(c, w, h, u, t) {
    line(180, '#ffe3ec', '#ffb3c8')(c, w, h);
    for (let one = 0; one < 34; one++) {
      const r = (1.6 + chance(one * 2.3) * 4.4) * u;
      const y = h + 2 * r - rest(chance(one * 7.7) * (h + 4 * r) + t * (4 + chance(one * 4.9) * 6) * u, h + 4 * r);
      fill(c, ['rgba(232,53,79,.85)', 'rgba(255,255,255,.85)', 'rgba(255,110,150,.8)'][one % 3], () => heart(c, chance(one * 17.3) * w + sin(t * 0.9 + one * 2) * 2 * u, y, r));
    }
  },
  lightLines(c, w, h, u, t) {
    plain(c, w, h, '#0b0720');
    c.globalCompositeOperation = 'lighter';
    ['255,60,160', '90,90,255', '0,210,230', '180,70,255'].forEach((color, one) => {
      const points = [];
      for (let x = -2 * u; x <= w + 2 * u; x += 2 * u) points.push([x, h * (0.5 + 0.3 * sin(x / w * (3 + one) + t * (0.5 + one * 0.13) + one * 1.7) * cos(x / w * 2 - t * 0.33 + one))]);
      for (const [wide, strength] of [[9, 0.06], [5, 0.1], [2.4, 0.2], [0.7, 0.9]]) {
        [c.strokeStyle, c.lineWidth] = [`rgba(${color},${strength})`, wide * u];
        c.beginPath();
        points.forEach(([x, y]) => c.lineTo(x, y));
        c.stroke();
      }
    });
    c.globalCompositeOperation = 'source-over';
  },
  passingClouds(c, w, h, u, t) {
    line(180, '#4aa8f0', '#bfe5fb')(c, w, h);
    const rows = ceil(h / u / 24);
    for (let one = 0; one < rows * 3; one++) {
      const size = (5 + chance(one * 5.7) * 6) * u;
      const span = w + size * 10;
      const x = rest(chance(one * 3.9) * span + t * (1.2 + size / u * 0.22) * u, span) - size * 5;
      const y = (one + 0.5) / (rows * 3) * h;
      // One path, so that the parts of a cloud do not show through each other.
      fill(c, `rgba(255,255,255,${(0.6 + 0.35 * chance(one * 8.3)).toFixed(3)})`, () => { for (const [right, up, r] of [[-1.9, 0.1, 0.7], [-0.9, -0.35, 1], [0.35, -0.6, 1.25], [1.5, -0.1, 0.9], [2.3, 0.2, 0.6]]) circle(c, x + right * size, y + up * size, r * size); c.rect(x - 1.9 * size, y + 0.1 * size, 4.2 * size, 0.7 * size); });
    }
  },
  blinkingTiles(c, w, h, u, t) {
    const s = 12 * u;
    plain(c, w, h, '#12162b');
    net(w, h, s, s, (x, y, column, row) => {
      const turn = chance(column * 7.7 + row * 41.3) * 8 + t * 0.7;
      const kind = floor(turn);
      c.globalAlpha = 0.15 + 0.85 * sin((turn - kind) * PI) ** 2;
      c.fillStyle = pick(['#2f6bff', '#ff4d8d', '#ffc23d', '#20c7a8', '#8a5bff'], column, row, kind * 17);
      c.fillRect(x + 0.4 * u, y + 0.4 * u, s - 0.8 * u, s - 0.8 * u);
    });
    c.globalAlpha = 1;
  }
};
const kept = new Map();
// Fills the canvas. What does not move is drawn once for each size and kept, the last few of them.
export function paintBackground(context, id, w, h, time = 0) {
  const u = min(w, h) / 100;
  if (moving[id]) {
    context.save();
    moving[id](context, w, h, u, time);
    context.restore();
    return;
  }
  const key = `${id} ${w} ${h}`;
  if (!kept.has(key)) {
    const sheet = document.createElement('canvas');
    Object.assign(sheet, { width: w, height: h });
    still[id](sheet.getContext('2d', { alpha: false }), w, h, u);
    kept.set(key, sheet);
    if (kept.size > 4) kept.delete(kept.keys().next().value);
  }
  context.drawImage(kept.get(key), 0, 0);
}
export const drawnBackgrounds = Object.freeze([...Object.keys(still), ...Object.keys(moving)]);
export const movingBackgrounds = Object.freeze(Object.keys(moving));
