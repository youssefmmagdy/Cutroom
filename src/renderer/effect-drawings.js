// Effects drawn with lines and shapes: movement, light, weather, party and old films. They work like the painters in
// picture-effects.js. Every size is a part of the picture and every chance comes from a number, so each export looks the same.
import { chance } from './project-model.js';
import { black, clamp, cells, corners, coverFor, drift, glow, lines, marks, sheet, shade, smooth, speckle, splitChannels, starPath, streak, tiled } from './picture-effects.js';

const { sin, cos, PI, min, max, abs, floor, hypot, exp } = Math;
const party = ['#ff3d71', '#ffd23f', '#2ec4ff', '#5ee05e', '#b067ff', '#ff8a2a'];
const bump = (at, middle, wide) => exp(-(((at - middle) / wide) ** 2));

function line(context, points, color, width) {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  for (const [x, y] of points) context.lineTo(x, y);
  context.stroke();
}
function disc(context, x, y, size, color) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, size, 0, 2 * PI);
  context.fill();
}
// Draws something small around its own middle, turned, and narrower while it flips over.
function placed(context, x, y, angle, flip, draw) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.scale(flip, 1);
  draw();
  context.restore();
}
function leaf(context, size, color, vein) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, -size);
  context.bezierCurveTo(size * 0.75, -size * 0.55, size * 0.6, size * 0.45, 0, size);
  context.bezierCurveTo(-size * 0.6, size * 0.45, -size * 0.75, -size * 0.55, 0, -size);
  context.fill();
  line(context, [[0, -size * 0.8], [0, size * 1.45]], vein, size * 0.08);
}
export function crescent(context, size, color) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(0, 0, size, 0.62, 2 * PI - 0.62);
  context.arc(size * 0.42, 0, size * 0.72, 2 * PI - 0.95, 0.95, true);
  context.fill();
}
const digits = (context, size, weight = 600) => { context.font = `${weight} ${size}px Consolas, monospace`; };

export const drawnPainters = {
  // Movement
  quake(context, source, { w, h, force, elapsed: t }) {
    const at = (time) => ({ zoom: 1 + 0.12 * force, x: 0.032 * force * (sin(time * 41) + 0.6 * sin(time * 67 + 1)), y: 0.036 * force * (sin(time * 47 + 2) + 0.6 * sin(time * 73)), angle: 0.022 * force * sin(time * 37) });
    streak(context, source, w, h, 5, (part) => at(t - 0.022 * part));
  },
  dizzy(context, source, { w, h, force, elapsed: t }) {
    const angle = 0.05 * force * sin(t * 0.9);
    const zoom = coverFor(0.05 * force, w, h) + 0.06 * force;
    for (const [index, side] of [0, 1, -1].entries()) tiled(context, source, w, h, { zoom, angle, x: side * 0.05 * force * cos(t * 1.7), y: side * 0.035 * force * sin(t * 1.3), alpha: 1 / (index + 1) });
  },
  heartbeat(context, source, { w, h, force, elapsed }) {
    const at = elapsed / 0.95 % 1;
    const push = bump(at, 0.1, 0.06) + 0.65 * bump(at, 0.32, 0.07);
    tiled(context, source, w, h, { zoom: 1 + 0.15 * force * push });
    shade(context, w, h, '190,0,20', 0.7 * force * push, 0.25);
  },
  punches(context, source, { w, h, force, elapsed }) {
    const step = floor(elapsed * 2 + 0.0001) % 4;
    tiled(context, source, w, h, { zoom: 1 + force * (0.24 * step + 0.09 * exp(-(elapsed * 2 % 1) * 9)) });
  },
  swipePast(context, source, { w, h, force, elapsed }) {
    const at = (time) => { const part = max(0, time) / 1.1 % 1; return 2 * floor(max(0, time) / 1.1) + 2 * smooth(part / 0.42); };
    streak(context, source, w, h, 12, (part) => ({ x: -at(elapsed - 0.055 * force * part) }));
  },
  rollPast(context, source, { w, h, force, elapsed }) {
    const at = (time) => { const part = max(0, time) / 1.2 % 1; return 2 * floor(max(0, time) / 1.2) + 2 * smooth(part / 0.45); };
    streak(context, source, w, h, 9, (part) => ({ y: at(elapsed - 0.04 * force * part) }));
  },
  echo(context, source, { w, h, force, elapsed }) {
    for (let copy = 1; copy < 6; copy++) tiled(context, source, w, h, { zoom: 1 + copy * 0.11 * (1 + 0.5 * sin(elapsed * 2.6)), alpha: 0.5 * force * 0.78 ** copy });
  },
  slam(context, source, { w, h, force, elapsed, length }) {
    const at = clamp(elapsed / length);
    const fall = clamp(at / 0.3);
    const left = max(0, at - 0.3) / 0.7;
    const hit = at < 0.3 ? 0 : exp(-left * 5) * (1 - left);
    streak(context, source, w, h, at < 0.3 ? 8 : 1, (part) => ({ zoom: 1 + 1.8 * force * (1 - fall ** 3) * (1 - 0.12 * (part || 0)) + 0.05 * force * hit, x: 0.03 * force * hit * sin(elapsed * 80), y: 0.04 * force * hit * cos(elapsed * 66) }));
  },
  stopMotion(context, source, { w, h, force, elapsed }) {
    const beat = floor(elapsed * 7 + 0.0001);
    tiled(context, source, w, h, { zoom: 1 + 0.05 * force, x: 0.02 * force * (chance(beat) - 0.5), y: 0.02 * force * (chance(beat + 0.3) - 0.5), angle: 0.022 * force * (chance(beat + 0.6) - 0.5) });
    context.fillStyle = chance(beat + 0.8) > 0.5 ? `rgba(255,240,210,${0.09 * force})` : `rgba(0,0,20,${0.11 * force})`;
    context.fillRect(0, 0, w, h);
  },
  bumpyRide(context, source, { w, h, force, elapsed: t }) {
    tiled(context, source, w, h, { zoom: 1 + 0.13 * force, y: 0.05 * force * (abs(sin(t * 6.3)) ** 0.6 - 0.6) + 0.012 * force * sin(t * 29), angle: 0.018 * force * sin(t * 6.3 / 2) });
  },
  slowTwist(context, source, { w, h, force, elapsed, length }) {
    const at = clamp(elapsed / length);
    const angle = 0.3 * force * at;
    tiled(context, source, w, h, { angle, zoom: coverFor(angle, w, h) + 0.3 * force * at });
  },
  // Blur
  focusHunt(context, source, { h, force, elapsed }) {
    const at = elapsed / 2.4 % 1;
    const far = max(0, bump(at, 0.2, 0.13) + 0.45 * bump(at, 0.5, 0.08) + 0.15 * bump(at, 0.7, 0.06));
    if (far * force < 0.01) return;
    context.filter = `blur(${h * 0.035 * far * force}px)`;
    context.drawImage(source, 0, 0);
  },
  fallBlur(context, source, { w, h, force }) { streak(context, source, w, h, 16, (at) => ({ y: 0.11 * force * (at - 0.5), zoom: 1.0001 })); },
  // Lenses
  binoculars(context, source, { w, h, elapsed: t }) {
    const size = min(h * 0.47, w * 0.3);
    context.beginPath();
    context.rect(0, 0, w, h);
    const [x, y] = [w / 2 + w * 0.008 * sin(t * 1.1), h / 2 + h * 0.01 * sin(t * 1.6)];
    const view = new Path2D();
    for (const side of [-1, 1]) { view.moveTo(x + side * size * 0.66 + size, y); view.arc(x + side * size * 0.66, y, size, 0, 2 * PI); }
    const cover = sheet(5, w, h);
    cover.fillStyle = '#000';
    cover.fillRect(0, 0, w, h);
    cover.globalCompositeOperation = 'destination-out';
    cover.filter = `blur(${size * 0.022}px)`;
    cover.fill(view);
    context.drawImage(cover.canvas, 0, 0);
  },
  photoCamera(context, source, { w, h, elapsed }) {
    const unit = min(w, h) / 100;
    shade(context, w, h, '0,0,0', 0.55, 0.45);
    corners(context, unit * 5, unit * 5, w - unit * 10, h - unit * 19, unit * 8, 'rgba(255,255,255,.92)', unit * 0.5);
    const [x, y] = [w / 2, (h - unit * 9) / 2];
    const sharp = elapsed % 2 > 0.7;
    corners(context, x - unit * 12, y - unit * 9, unit * 24, unit * 18, unit * 4, sharp ? '#57f287' : '#ffffff', unit * 0.6);
    disc(context, x, y, unit * 0.6, sharp ? '#57f287' : '#ffffff');
    context.fillStyle = 'rgba(8,10,12,.86)';
    context.fillRect(0, h - unit * 11, w, unit * 11);
    digits(context, unit * 4.4);
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    context.fillStyle = '#c9f7c5';
    ['1/250', 'F2.8', '±0', 'ISO 200'].forEach((word, index) => context.fillText(word, w * (0.14 + index * 0.24), h - unit * 5.3));
  },
  keyhole(context, source, { w, h, force, elapsed }) {
    const size = min(w, h) * (0.44 - 0.14 * force) * (1 + 0.02 * sin(elapsed * 1.5));
    const [x, y] = [w / 2, h * 0.38];
    const cover = sheet(5, w, h);
    cover.fillStyle = '#000';
    cover.fillRect(0, 0, w, h);
    cover.globalCompositeOperation = 'destination-out';
    cover.filter = `blur(${size * 0.02}px)`;
    cover.beginPath();
    cover.arc(x, y, size * 0.74, 0, 2 * PI);
    cover.fill();
    cover.beginPath();
    cover.moveTo(x - size * 0.38, y + size * 0.4);
    cover.lineTo(x + size * 0.38, y + size * 0.4);
    cover.lineTo(x + size * 0.74, y + size * 1.72);
    cover.lineTo(x - size * 0.74, y + size * 1.72);
    cover.fill();
    context.drawImage(cover.canvas, 0, 0);
  },
  // Light
  coolLeak(context, source, { w, h, force, elapsed: t }) {
    context.globalCompositeOperation = 'screen';
    const reach = hypot(w, h);
    glow(context, w * (1 + 0.08 * sin(t * 0.6)), h * (0.2 + 0.2 * sin(t * 0.5)), reach * 0.52, '40,120,255', 0.85 * force);
    glow(context, w * (0.02 + 0.1 * sin(t * 0.7 + 1)), h * (0.85 + 0.15 * cos(t * 0.4)), reach * 0.46, '150,50,255', 0.75 * force);
    glow(context, w * (0.5 + 0.3 * sin(t * 0.33)), h, reach * 0.3, '0,230,210', 0.5 * force);
  },
  police(context, source, { w, h, force, elapsed }) {
    const beat = elapsed * 2.2 % 1;
    const on = (from) => (beat >= from && beat < from + 0.5 ? 0.45 + 0.55 * abs(sin((beat - from) * 6 * PI)) : 0.08);
    context.fillStyle = `rgba(0,4,20,${0.55 * force})`;
    context.fillRect(0, 0, w, h);
    context.globalCompositeOperation = 'screen';
    glow(context, 0, h * 0.35, hypot(w, h) * 0.62, '255,10,30', force * on(0));
    glow(context, w, h * 0.35, hypot(w, h) * 0.62, '20,60,255', force * on(0.5));
  },
  fairyLights(context, source, { w, h, force, elapsed }) {
    const unit = min(w, h) / 100;
    for (let row = 0; row < 2; row++) {
      const spans = max(1, Math.round(w / h * 1.6)) + row;
      const top = unit * (3 + row * 9);
      const sag = unit * (11 + 3 * row);
      const at = (part) => { const u = part * spans % 1; return [part * w, top + sag * 4 * u * (1 - u)]; };
      context.globalCompositeOperation = 'source-over';
      line(context, Array.from({ length: spans * 24 + 1 }, (_, index) => at(min(0.99999, index / (spans * 24)))), 'rgba(20,24,20,.75)', unit * 0.35);
      const many = spans * 7;
      for (let lamp = 0; lamp < many; lamp++) {
        const [x, y] = at((lamp + 0.5) / many);
        const on = 0.45 + 0.55 * (0.5 + 0.5 * sin(elapsed * (2 + 2 * chance(lamp + row * 50)) + lamp * 2.1));
        const color = ['255,190,70', '255,90,90', '90,200,255', '130,240,120', '255,120,220'][(lamp + row) % 5];
        context.globalCompositeOperation = 'screen';
        glow(context, x, y + unit * 1.6, unit * 8, color, 0.8 * on * force);
        disc(context, x, y + unit * 1.6, unit * 1.15, `rgba(255,250,225,${on})`);
      }
    }
  },
  lasers(context, source, { w, h, force, elapsed: t }) {
    black(context, w, h, 0.35 * force);
    context.globalCompositeOperation = 'lighter';
    context.lineCap = 'round';
    const reach = hypot(w, h) * 1.2;
    const unit = min(w, h) / 100;
    for (let beam = 0; beam < 10; beam++) {
      const left = beam % 2;
      const angle = PI / 2 + (left ? -1 : 1) * (0.25 + 0.75 * (0.5 + 0.5 * sin(t * (0.8 + 0.13 * beam) + beam * 1.3)));
      const [x, y] = [left ? w * 0.12 : w * 0.88, -unit * 2];
      const color = ['60,255,90', '255,40,120', '50,160,255'][floor(beam / 2) % 3];
      for (const [wide, alpha] of [[3.4, 0.14], [1.5, 0.3], [0.45, 0.95]]) line(context, [[x, y], [x + cos(angle) * reach, y + sin(angle) * reach]], `rgba(${color},${alpha * force})`, unit * wide);
    }
  },
  candle(context, source, { w, h, force, elapsed: t }) {
    const on = 0.86 + 0.09 * sin(t * 9.1) + 0.06 * sin(t * 23) + 0.05 * sin(t * 3.7);
    context.globalCompositeOperation = 'multiply';
    const light = context.createRadialGradient(w * (0.5 + 0.01 * sin(t * 7)), h * 0.62, 0, w * 0.5, h * 0.6, hypot(w, h) * 0.72 * on);
    const mix = (color) => `rgb(${color.map((value) => 255 - (255 - value) * force)})`;
    [[0, [255, 236, 190]], [0.35, [255, 200, 128]], [0.7, [186, 98, 44]], [1, [58, 22, 10]]].forEach(([at, color]) => light.addColorStop(at, mix(color)));
    context.fillStyle = light;
    context.fillRect(0, 0, w, h);
    context.globalCompositeOperation = 'screen';
    glow(context, w * 0.5, h * 0.66, hypot(w, h) * 0.4 * on, '255,150,50', 0.38 * force * on);
  },
  photographers(context, source, { w, h, force, elapsed }) {
    black(context, w, h, 0.25 * force);
    context.globalCompositeOperation = 'screen';
    for (let lamp = 0; lamp < 7; lamp++) {
      const turn = elapsed * 1.5 + lamp * 0.37;
      const on = max(0, 1 - (turn % 1) * 4.5) * force;
      if (!on) continue;
      const seed = floor(turn) * 9 + lamp;
      const [x, y] = [w * chance(seed), h * (0.12 + 0.62 * chance(seed + 0.4))];
      const size = min(w, h) * (0.12 + 0.1 * chance(seed + 0.7));
      glow(context, x, y, size * 3, '215,230,255', 0.85 * on);
      context.fillStyle = `rgba(255,255,255,${on})`;
      starPath(context, x, y, size, 4, 0.08);
      context.fill();
      disc(context, x, y, size * 0.2, '#fff');
    }
  },
  passingLights(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'screen';
    for (let lamp = 0; lamp < 4; lamp++) {
      const at = (elapsed * 0.75 + lamp * 0.27) % 1;
      const x = w * (1.45 - 1.9 * at);
      const wide = w * (0.13 + 0.09 * chance(lamp));
      const color = ['255,170,60', '255,236,205', '255,120,50', '190,215,255'][lamp];
      const light = context.createLinearGradient(x - wide, 0, x + wide, h * 0.12);
      light.addColorStop(0, `rgba(${color},0)`);
      light.addColorStop(0.5, `rgba(${color},${0.75 * force})`);
      light.addColorStop(1, `rgba(${color},0)`);
      context.fillStyle = light;
      context.fillRect(0, 0, w, h);
    }
  },
  mirrorBall(context, source, { w, h, force, elapsed: t }) {
    black(context, w, h, 0.32 * force);
    context.globalCompositeOperation = 'screen';
    const unit = min(w, h) / 100;
    for (let row = 0; row < 9; row++) for (let spot = 0; spot < 13; spot++) {
      const [a, b] = [chance(row * 13 + spot), chance(row * 13 + spot + 0.5)];
      const angle = (spot + 0.8 * a) / 13 * 2 * PI + t * 0.7;
      const depth = cos(angle);
      if (depth < -0.2) continue;
      const x = w * (0.5 + 0.62 * sin(angle));
      const y = h * (0.02 + (row + 0.9 * b - 0.4) * 0.12);
      const color = ['255,255,255', '255,150,220', '150,205,255', '255,225,140'][(row + spot) % 4];
      placed(context, x, y, 0.3 * sin(angle), 1, () => {
        const size = unit * (2.2 + 2.2 * (1 - depth) + 1.6 * b);
        const light = context.createRadialGradient(0, 0, 0, 0, 0, size);
        light.addColorStop(0, `rgba(${color},${0.95 * force})`);
        light.addColorStop(0.55, `rgba(${color},${0.75 * force})`);
        light.addColorStop(1, `rgba(${color},0)`);
        context.fillStyle = light;
        context.scale(1.35, 0.85);
        context.fillRect(-size, -size, 2 * size, 2 * size);
      });
    }
  },
  rainbow(context, source, { w, h, force }) {
    context.globalCompositeOperation = 'screen';
    const reach = min(w * 0.62, h * 1.05);
    const [x, y] = [w * 0.5, h * 0.62 + reach * 0.42];
    const band = context.createRadialGradient(x, y, reach * 0.74, x, y, reach);
    ['0,0,0', '130,40,220', '40,90,255', '20,200,120', '235,220,20', '255,140,0', '255,30,40', '0,0,0'].forEach((color, index) => band.addColorStop(index / 7, `rgba(${color},${0.72 * force})`));
    context.filter = `blur(${reach * 0.008}px)`;
    context.fillStyle = band;
    context.fillRect(0, 0, w, h);
  },
  // Weather
  blizzard(context, source, { w, h, force, elapsed }) {
    context.fillStyle = `rgba(214,228,240,${0.34 * force})`;
    context.fillRect(0, 0, w, h);
    const unit = min(w, h) / 100;
    context.lineCap = 'round';
    for (let flake = 0; flake < 260 * (0.3 + 0.7 * force); flake++) {
      const [a, b, c] = [chance(flake), chance(flake + 0.31), chance(flake + 0.67)];
      const pace = 0.9 + 1.1 * c;
      const x = w * (1.2 - (a + elapsed * pace) % 1 * 1.4);
      const y = h * ((b + elapsed * pace * 0.42) % 1.1 - 0.05);
      const size = unit * (0.3 + 1.1 * c * c);
      line(context, [[x, y], [x + size * 3.4, y - size * 1.5]], `rgba(255,255,255,${0.45 + 0.5 * c})`, size);
    }
  },
  lightning(context, source, { w, h, force, elapsed }) {
    context.fillStyle = `rgba(8,14,44,${0.5 * force})`;
    context.fillRect(0, 0, w, h);
    const turn = floor(elapsed / 1.4);
    const at = elapsed % 1.4;
    const on = at < 0.5 ? max(exp(-at * 9), at > 0.16 ? 0.8 * exp(-(at - 0.16) * 8) : 0) : 0;
    if (on < 0.02) return;
    context.globalCompositeOperation = 'screen';
    context.fillStyle = `rgba(150,175,255,${0.5 * on * force})`;
    context.fillRect(0, 0, w, h);
    const unit = min(w, h) / 100;
    const bolt = (x, y, end, wide, seed, lean) => {
      const points = [[x, y]];
      for (let step = 0; y < end && step < 40; step++) {
        x += unit * (12 * (chance(seed + step * 0.7) - 0.5) + lean);
        y += unit * (3 + 6 * chance(seed + step * 0.3));
        points.push([x, y]);
        if (wide > 0.6 && step % 4 === 2) bolt(x, y, y + unit * 26, wide * 0.4, seed + step * 3, chance(seed + step) > 0.5 ? 4 : -4);
      }
      for (const [grow, alpha, color] of [[7, 0.12, '120,150,255'], [3, 0.35, '170,190,255'], [1, 1, '255,255,255']]) line(context, points, `rgba(${color},${alpha * min(1, on * 1.5) * force})`, unit * wide * grow);
    };
    context.lineJoin = 'round';
    bolt(w * (0.25 + 0.5 * chance(turn + 0.2)), -unit, h * 0.86, 0.9, turn * 31 + 5, 0);
  },
  // Nature
  bubbles(context, source, { w, h, force, elapsed }) {
    drift(w, h, elapsed, floor(12 + 30 * force), { seed: 400, speed: 0.13, up: true, swing: 0.03, small: 0.012, large: 0.065 }, (x, y, size) => {
      const skin = context.createRadialGradient(x - size * 0.25, y - size * 0.3, size * 0.1, x, y, size);
      [[0, 'rgba(255,255,255,.05)'], [0.72, 'rgba(180,225,255,.12)'], [0.86, 'rgba(255,170,235,.42)'], [0.95, 'rgba(150,240,255,.75)'], [1, 'rgba(255,255,255,.2)']].forEach(([at, color]) => skin.addColorStop(at, color));
      disc(context, x, y, size, skin);
      context.fillStyle = 'rgba(255,255,255,.9)';
      context.beginPath();
      context.ellipse(x - size * 0.42, y - size * 0.45, size * 0.2, size * 0.11, -0.8, 0, 2 * PI);
      context.fill();
    });
  },
  autumn(context, source, { w, h, force, elapsed }) {
    const colors = [['#d9480f', '#7a2606'], ['#f59f00', '#8a5a00'], ['#c92a2a', '#6b1212'], ['#e8890c', '#7c4200'], ['#a8641e', '#54300c']];
    drift(w, h, elapsed, floor(10 + 34 * force), { seed: 500, speed: 0.15, swing: 0.06, small: 0.016, large: 0.042 }, (x, y, size, item, turn) => {
      placed(context, x, y, turn * 0.8, 0.35 + 0.65 * abs(cos(turn * 1.3)), () => leaf(context, size, ...colors[item % 5]));
    });
  },
  starSky(context, source, { w, h, force, elapsed }) {
    const night = context.createLinearGradient(0, 0, 0, h);
    night.addColorStop(0, `rgba(4,8,40,${0.82 * force})`);
    night.addColorStop(0.75, `rgba(10,14,60,${0.3 * force})`);
    night.addColorStop(1, 'rgba(10,14,60,0)');
    context.fillStyle = night;
    context.fillRect(0, 0, w, h);
    context.globalCompositeOperation = 'screen';
    const unit = min(w, h) / 100;
    for (let star = 0; star < 190; star++) {
      const y = chance(star + 0.4) ** 1.6 * 0.85;
      const on = (0.35 + 0.65 * abs(sin(elapsed * (0.5 + chance(star)) + star))) * (1 - y) * force;
      const size = unit * (0.12 + 0.34 * chance(star + 0.8) ** 3);
      disc(context, w * chance(star), h * y, size, `rgba(255,250,235,${on})`);
      if (star % 14 === 0) { context.fillStyle = `rgba(225,235,255,${on})`; starPath(context, w * chance(star), h * y, unit * 2.4, 4, 0.07); context.fill(); }
    }
  },
  meteors(context, source, { w, h, force, elapsed }) {
    context.fillStyle = `rgba(4,8,38,${0.45 * force})`;
    context.fillRect(0, 0, w, h);
    context.globalCompositeOperation = 'screen';
    context.lineCap = 'round';
    const unit = min(w, h) / 100;
    for (let one = 0; one < 9; one++) {
      const turn = elapsed * (0.42 + 0.2 * chance(one)) + chance(one + 0.5);
      const at = turn % 1;
      if (at > 0.62) continue;
      const seed = floor(turn) * 7 + one;
      const way = at / 0.62;
      const reach = max(w, h) * 0.75;
      const [x, y] = [w * (0.3 + 0.95 * chance(seed)) - way * reach, h * (0.75 * chance(seed + 0.3) - 0.25) + way * reach * 0.55];
      const tail = unit * (16 + 22 * chance(seed + 0.6));
      const on = sin(way * PI) * force;
      const light = context.createLinearGradient(x, y, x + tail, y - tail * 0.55);
      light.addColorStop(0, `rgba(255,255,255,${on})`);
      light.addColorStop(0.25, `rgba(170,205,255,${0.6 * on})`);
      light.addColorStop(1, 'rgba(110,150,255,0)');
      line(context, [[x, y], [x + tail, y - tail * 0.55]], light, unit * 0.65);
      glow(context, x, y, unit * 3, '210,230,255', on);
    }
  },
  fireflies(context, source, { w, h, force, elapsed: t }) {
    context.fillStyle = `rgba(4,12,24,${0.4 * force})`;
    context.fillRect(0, 0, w, h);
    context.globalCompositeOperation = 'screen';
    const unit = min(w, h) / 100;
    for (let one = 0; one < 42; one++) {
      const [a, b, c] = [chance(one), chance(one + 0.3), chance(one + 0.6)];
      const x = w * (a + 0.07 * sin(t * (0.4 + b) + one) + 0.03 * sin(t * 1.7 + c * 9));
      const y = h * (0.2 + 0.8 * b + 0.06 * cos(t * (0.5 + c) + one * 2));
      const on = max(0, sin(t * (0.9 + a) + one * 1.9)) ** 1.5 * force;
      glow(context, x, y, unit * (3 + 3.5 * c), '215,255,70', 0.75 * on);
      disc(context, x, y, unit * (0.35 + 0.35 * c), `rgba(255,255,200,${on})`);
    }
  },
  dandelion(context, source, { w, h, force, elapsed }) {
    drift(h, w, elapsed, floor(8 + 26 * force), { seed: 640, speed: 0.09, swing: 0.05, small: 0.016, large: 0.04 }, (y, x, size, item, turn) => {
      placed(context, x, y, 0.5 + 0.35 * sin(turn), 1, () => {
        context.lineCap = 'round';
        line(context, [[0, 0], [0, size * 1.6]], 'rgba(255,255,255,.85)', size * 0.06);
        for (let hair = -5; hair <= 5; hair++) line(context, [[0, 0], [sin(hair * 0.27) * size, -cos(hair * 0.27) * size]], 'rgba(255,255,255,.8)', size * 0.045);
        context.fillStyle = 'rgba(120,82,45,.95)';
        context.beginPath();
        context.ellipse(0, size * 1.75, size * 0.09, size * 0.26, 0, 0, 2 * PI);
        context.fill();
      });
    });
  },
  butterflies(context, source, { w, h, force, elapsed: t }) {
    const colors = [['#ff8c1a', '#3b1a05'], ['#3fa9ff', '#0b2350'], ['#ffd23f', '#5a3d00'], ['#ff6fae', '#4d0f2c'], ['#b388ff', '#2a1256']];
    const unit = min(w, h) / 100;
    for (let one = 0; one < 4 + 10 * force; one++) {
      const [a, b, c] = [chance(one + 700), chance(one + 700.3), chance(one + 700.6)];
      const x = w * (((a + t * (0.04 + 0.05 * c)) % 1.2) - 0.1);
      const y = h * (0.1 + 0.8 * b + 0.05 * sin(t * (1.2 + c) + one) + 0.02 * sin(t * 5 + one));
      const size = unit * (3.6 + 4 * c);
      const flap = 0.25 + 0.75 * abs(sin(t * 8 + one * 1.3));
      placed(context, x, y, 0.35 + 0.3 * sin(t + one), 1, () => {
        const [fill, edge] = colors[one % 5];
        context.lineWidth = size * 0.09;
        context.strokeStyle = edge;
        context.fillStyle = fill;
        for (const side of [-1, 1]) {
          context.save();
          context.scale(side * flap, 1);
          for (const [cx, cy, rx, ry, angle] of [[0.55, 0.42, 0.42, 0.55, 0.6], [0.62, -0.35, 0.55, 0.72, 0.75]]) {
            context.beginPath();
            context.ellipse(cx * size, cy * size, rx * size, ry * size, angle, 0, 2 * PI);
            context.fill();
            context.stroke();
          }
          disc(context, size * 0.78, -size * 0.5, size * 0.13, 'rgba(255,255,255,.85)');
          context.restore();
        }
        context.fillStyle = edge;
        context.beginPath();
        context.ellipse(0, 0, size * 0.09, size * 0.62, 0, 0, 2 * PI);
        context.fill();
      });
    }
  },
  feathers(context, source, { w, h, force, elapsed }) {
    drift(w, h, elapsed, floor(6 + 20 * force), { seed: 760, speed: 0.08, swing: 0.09, small: 0.035, large: 0.075 }, (x, y, size, item, turn) => {
      placed(context, x, y, 1.1 + 0.8 * sin(turn * 0.9), 1, () => {
        const down = context.createLinearGradient(-size * 0.3, 0, size * 0.3, 0);
        down.addColorStop(0, 'rgba(214,222,235,.95)');
        down.addColorStop(0.5, 'rgba(255,255,255,.98)');
        down.addColorStop(1, 'rgba(228,234,244,.95)');
        context.fillStyle = down;
        context.beginPath();
        context.moveTo(0, -size);
        context.bezierCurveTo(size * 0.42, -size * 0.6, size * 0.34, size * 0.4, 0, size * 0.72);
        context.bezierCurveTo(-size * 0.36, size * 0.35, -size * 0.38, -size * 0.55, 0, -size);
        context.fill();
        for (let hair = 0; hair < 7; hair++) line(context, [[0, size * (0.5 - hair * 0.19)], [(hair % 2 ? 1 : -1) * size * 0.24, size * (0.3 - hair * 0.19)]], 'rgba(150,165,190,.5)', size * 0.018);
        line(context, [[0, -size * 0.9], [0, size * 1.02]], 'rgba(150,160,180,.9)', size * 0.035);
      });
    });
  },
  // Party
  streamers(context, source, { w, h, force, elapsed }) {
    context.lineCap = context.lineJoin = 'round';
    drift(w, h, elapsed, floor(8 + 20 * force), { seed: 820, speed: 0.2, swing: 0.03, small: 0.012, large: 0.02 }, (x, y, size, item, turn) => {
      const points = Array.from({ length: 34 }, (_, index) => [x + sin(index * 0.75 + turn * 2) * size * 1.5 + size * index * 0.12 * sin(item), y - index * size * 0.42]);
      line(context, points, party[item % 6], size * 0.72);
      line(context, points.map(([px, py]) => [px - size * 0.14, py - size * 0.1]), 'rgba(255,255,255,.35)', size * 0.16);
    });
  },
  balloons(context, source, { w, h, force, elapsed }) {
    drift(w, h, elapsed, floor(6 + 14 * force), { seed: 865, speed: 0.13, up: true, swing: 0.025, small: 0.05, large: 0.085 }, (x, y, size, item, turn) => {
      placed(context, x, y, 0.09 * sin(turn), 1, () => {
        const color = party[item % 6];
        context.strokeStyle = 'rgba(255,255,255,.7)';
        context.lineWidth = size * 0.03;
        context.beginPath();
        context.moveTo(0, size * 1.2);
        context.bezierCurveTo(size * 0.25, size * 1.7, -size * 0.25, size * 2.1, 0, size * 2.7);
        context.stroke();
        context.fillStyle = color;
        context.beginPath();
        context.moveTo(-size * 0.12, size * 1.3);
        context.lineTo(size * 0.12, size * 1.3);
        context.lineTo(0, size * 1.1);
        context.fill();
        context.beginPath();
        context.ellipse(0, 0, size * 0.92, size * 1.15, 0, 0, 2 * PI);
        context.fill();
        const light = context.createRadialGradient(-size * 0.32, -size * 0.45, 0, 0, 0, size * 1.2);
        light.addColorStop(0, 'rgba(255,255,255,.75)');
        light.addColorStop(0.3, 'rgba(255,255,255,.12)');
        light.addColorStop(1, 'rgba(0,0,30,.28)');
        context.fillStyle = light;
        context.fill();
      });
    });
  },
  money(context, source, { w, h, force, elapsed }) {
    drift(w, h, elapsed, floor(8 + 26 * force), { seed: 910, speed: 0.2, swing: 0.05, small: 0.045, large: 0.075 }, (x, y, size, item, turn) => {
      placed(context, x, y, turn * 0.6, 0.25 + 0.75 * abs(cos(turn * 1.4)), () => {
        context.fillStyle = '#4fa565';
        context.fillRect(-size, -size * 0.46, 2 * size, size * 0.92);
        context.strokeStyle = '#d9f2d6';
        context.lineWidth = size * 0.05;
        context.strokeRect(-size * 0.9, -size * 0.36, 1.8 * size, size * 0.72);
        disc(context, 0, 0, size * 0.27, '#d9f2d6');
        disc(context, 0, 0, size * 0.19, '#2f7d46');
        for (const side of [-1, 1]) disc(context, side * size * 0.63, 0, size * 0.09, '#d9f2d6');
      });
    });
  },
  notes(context, source, { w, h, force, elapsed }) {
    drift(w, h, elapsed, floor(8 + 20 * force), { seed: 955, speed: 0.14, up: true, swing: 0.05, small: 0.02, large: 0.036 }, (x, y, size, item, turn) => {
      placed(context, x, y, 0.35 * sin(turn), 1, () => {
        const color = item % 3 ? party[item % 6] : '#ffffff';
        context.shadowColor = 'rgba(0,0,0,.35)';
        context.shadowBlur = size * 0.4;
        context.fillStyle = color;
        const pair = item % 2;
        for (const side of pair ? [0, 1] : [0]) {
          context.beginPath();
          context.ellipse(side * size * 1.35, size, size * 0.46, size * 0.33, -0.4, 0, 2 * PI);
          context.fill();
          line(context, [[side * size * 1.35 + size * 0.4, size * 0.9], [side * size * 1.35 + size * 0.4, -size * 1.2]], color, size * 0.16);
        }
        if (pair) line(context, [[size * 0.33, -size * 1.1], [size * 1.82, -size * 1.1]], color, size * 0.42);
        else { context.lineCap = 'round'; line(context, [[size * 0.4, -size * 1.15], [size * 0.95, -size * 0.6], [size * 0.9, -size * 0.1]], color, size * 0.22); }
      });
    });
  },
  goldRain(context, source, { w, h, force, elapsed: t }) {
    context.globalCompositeOperation = 'screen';
    const unit = min(w, h) / 100;
    for (let bit = 0; bit < 330 * (0.25 + 0.75 * force); bit++) {
      const [a, b, c] = [chance(bit + 0.1), chance(bit + 0.45), chance(bit + 0.77)];
      const y = (b + t * (0.1 + 0.16 * c)) % 1.05;
      const on = abs(sin(t * (3 + 4 * a) + bit * 2.3)) ** 2;
      const [x, size] = [w * (a + 0.012 * sin(t * 2 + bit)), unit * (0.25 + 0.6 * c)];
      context.fillStyle = `rgba(${on > 0.8 ? '255,250,210' : '255,190,60'},${0.35 + 0.65 * on})`;
      context.fillRect(x - size / 2, y * h - size / 2, size, size);
      if (on > 0.9 && bit % 4 === 0) { starPath(context, x, y * h, size * 4.5, 4, 0.08); context.fill(); }
    }
  },
  sparkler(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'screen';
    context.lineCap = 'round';
    const unit = min(w, h) / 100;
    const [x, y] = [w / 2, h * 0.9];
    glow(context, x, y, unit * 34, '255,170,60', 0.8 * force);
    for (let spark = 0; spark < 190; spark++) {
      const turn = elapsed * (1.1 + chance(spark)) + chance(spark + 0.5);
      const at = turn % 1;
      const seed = floor(turn) * 3.1 + spark;
      const angle = -PI / 2 + (chance(seed) - 0.5) * 2.1;
      const speed = unit * (45 + 65 * chance(seed + 0.4)) * (0.5 + 0.5 * force);
      const place = (time) => [x + cos(angle) * speed * time, y + sin(angle) * speed * time + unit * 42 * time * time];
      line(context, [place(at), place(max(0, at - 0.05))], `rgba(255,${floor(240 - 120 * at)},${floor(190 - 150 * at)},${(1 - at) * min(1, force * 1.5)})`, unit * (0.7 - 0.4 * at));
    }
    glow(context, x, y, unit * 8, '255,255,240', force);
  },
  smileys(context, source, { w, h, force, elapsed }) {
    drift(w, h, elapsed, floor(6 + 16 * force), { seed: 1010, speed: 0.17, swing: 0.04, small: 0.035, large: 0.07 }, (x, y, size, item, turn) => {
      placed(context, x, y, 0.5 * sin(turn), 1, () => {
        const skin = context.createRadialGradient(-size * 0.3, -size * 0.35, 0, 0, 0, size);
        skin.addColorStop(0, '#fff3a0');
        skin.addColorStop(0.6, '#ffd02e');
        skin.addColorStop(1, '#f29a0a');
        disc(context, 0, 0, size, skin);
        context.lineCap = 'round';
        const ink = '#5a3200';
        if (item % 3 === 1) for (const side of [-1, 1]) line(context, [[side * size * 0.5, -size * 0.12], [side * size * 0.34, -size * 0.28], [side * size * 0.18, -size * 0.12]], ink, size * 0.1);
        else for (const side of [-1, 1]) { context.fillStyle = ink; context.beginPath(); context.ellipse(side * size * 0.33, -size * 0.2, size * 0.1, size * 0.17, 0, 0, 2 * PI); context.fill(); }
        context.fillStyle = ink;
        context.beginPath();
        context.arc(0, size * 0.12, size * 0.56, 0.1, PI - 0.1);
        context.closePath();
        context.fill();
      });
    });
  },
  lanterns(context, source, { w, h, force, elapsed: t }) {
    const unit = min(w, h) / 100;
    const many = max(3, Math.round(w / h * 4));
    for (let one = 0; one < many; one++) {
      const x = w * (one + 0.5) / many;
      const size = unit * (6 + 2.5 * chance(one + 3));
      const y = unit * (10 + 22 * chance(one + 0.2)) + size;
      const on = 0.8 + 0.2 * sin(t * 5 + one * 2);
      context.save();
      context.translate(x, 0);
      context.rotate(0.07 * sin(t * 1.2 + one * 1.4));
      line(context, [[0, -unit], [0, y - size * 1.5]], 'rgba(214,170,80,.95)', unit * 0.35);
      context.globalCompositeOperation = 'screen';
      glow(context, 0, y, size * 4.4, '255,176,70', 0.7 * on * force);
      context.globalCompositeOperation = 'source-over';
      const metal = '#c9962f';
      context.fillStyle = metal;
      context.beginPath();
      context.moveTo(-size * 0.62, -size * 0.75 + y);
      context.quadraticCurveTo(-size * 0.45, -size * 1.25 + y, 0, -size * 1.55 + y);
      context.quadraticCurveTo(size * 0.45, -size * 1.25 + y, size * 0.62, -size * 0.75 + y);
      context.fill();
      const glass = context.createLinearGradient(0, y - size * 0.7, 0, y + size * 0.8);
      const color = [['#fff2b8', '#ff9a2e'], ['#c9fff4', '#1fb8a6'], ['#ffd6ea', '#e83e8c'], ['#d9e8ff', '#3b7cff']][one % 4];
      glass.addColorStop(0, color[1]);
      glass.addColorStop(0.5, color[0]);
      glass.addColorStop(1, color[1]);
      context.fillStyle = glass;
      context.beginPath();
      context.moveTo(-size * 0.55, y - size * 0.75);
      context.quadraticCurveTo(-size * 1.02, y, -size * 0.42, y + size * 0.85);
      context.lineTo(size * 0.42, y + size * 0.85);
      context.quadraticCurveTo(size * 1.02, y, size * 0.55, y - size * 0.75);
      context.fill();
      context.strokeStyle = metal;
      context.lineWidth = size * 0.1;
      context.stroke();
      for (const bend of [-0.42, 0, 0.42]) { context.beginPath(); context.moveTo(bend * size * 0.7, y - size * 0.75); context.quadraticCurveTo(bend * size * 1.5, y, bend * size * 0.6, y + size * 0.85); context.stroke(); }
      context.fillStyle = metal;
      context.fillRect(-size * 0.52, y + size * 0.82, size * 1.04, size * 0.2);
      context.fillRect(-size * 0.68, y - size * 0.86, size * 1.36, size * 0.16);
      context.restore();
    }
  },
  crescents(context, source, { w, h, force, elapsed }) {
    drift(w, h, elapsed, floor(10 + 26 * force), { seed: 1105, speed: 0.1, swing: 0.03, small: 0.016, large: 0.04 }, (x, y, size, item, turn) => {
      context.save();
      context.globalCompositeOperation = 'screen';
      glow(context, x, y, size * 2.4, '255,200,80', 0.45);
      context.restore();
      const gold = context.createLinearGradient(-size, -size, size, size);
      gold.addColorStop(0, '#fff3b8');
      gold.addColorStop(0.5, '#f4bd3a');
      gold.addColorStop(1, '#b8791a');
      placed(context, x, y, (item % 2 ? -0.6 : 0.2) + 0.35 * sin(turn), 1, () => {
        if (item % 2) crescent(context, size, gold);
        else { context.fillStyle = gold; starPath(context, 0, 0, size * 0.8, 5, 0.45); context.fill(); }
      });
    });
  },
  flyingStars(context, source, { w, h, force, elapsed }) {
    for (let star = 0; star < 16 + 44 * force; star++) {
      const turn = elapsed * (0.45 + 0.35 * chance(star + 60)) + chance(star + 60.4);
      const at = turn % 1;
      const seed = floor(turn) + star * 5;
      const angle = chance(seed + 0.2) * 2 * PI;
      const reach = hypot(w, h) * 0.58 * at ** 1.7;
      context.fillStyle = party[star % 6];
      context.strokeStyle = 'rgba(255,255,255,.9)';
      const size = min(w, h) * (0.012 + 0.07 * at);
      placed(context, w / 2 + cos(angle) * reach, h / 2 + sin(angle) * reach, turn * 5, 1, () => { starPath(context, 0, 0, size, 5, 0.48); context.lineWidth = size * 0.12; context.lineJoin = 'round'; context.fill(); context.stroke(); });
    }
  },
  // Old films and screens
  smallFilm(context, source, { w, h, force, elapsed }) {
    const beat = floor(elapsed * 16 + 0.0001);
    const unit = min(w, h) / 100;
    const jump = unit * 0.7 * force * (chance(beat) - 0.5);
    context.fillStyle = '#070504';
    context.fillRect(0, 0, w, h);
    const [x, y, iw, ih] = [w * 0.13, unit * 4 + jump, w * 0.82, h - unit * 8];
    context.save();
    context.beginPath();
    context.roundRect(x, y, iw, ih, unit * 5);
    context.clip();
    context.filter = `sepia(${0.45 * force}) saturate(${1 + 0.35 * force}) contrast(${1 + 0.06 * force}) brightness(${1 + 0.05 * force - 0.08 * force * chance(beat + 0.4)})`;
    const fit = max(iw / w, ih / h);
    context.drawImage(source, x + (iw - w * fit) / 2, y + (ih - h * fit) / 2, w * fit, h * fit);
    context.filter = 'none';
    context.globalCompositeOperation = 'screen';
    glow(context, x + iw, y + ih * 0.3, unit * 60, '255,110,40', 0.35 * force);
    context.globalCompositeOperation = 'source-over';
    marks(context, w, h, 0.7 * force, beat);
    speckle(context, w, h, beat, 0.28 * force);
    context.restore();
    context.fillStyle = '#e9e2d2';
    const hole = h * 0.15;
    context.beginPath();
    context.roundRect(w * 0.032, (h - hole) / 2 + jump, w * 0.066, hole, unit * 1.6);
    context.fill();
  },
  filmStrip(context, source, { w, h, elapsed }) {
    const band = h * 0.13;
    context.fillStyle = '#0a0908';
    context.fillRect(0, 0, w, h);
    const [ih, side] = [h - 2 * band, h * 0.012];
    const fit = max((w - 2 * side) / w, ih / h);
    context.save();
    context.beginPath();
    context.rect(side, band, w - 2 * side, ih);
    context.clip();
    context.drawImage(source, (w - w * fit) / 2, (h - h * fit) / 2, w * fit, h * fit);
    context.restore();
    const step = band * 0.72;
    const move = elapsed * step * 2.5 % step;
    context.fillStyle = '#f2ead8';
    for (let x = -step - move; x < w + step; x += step) for (const y of [band * 0.27, h - band * 0.73]) { context.beginPath(); context.roundRect(x, y, step * 0.5, band * 0.46, band * 0.09); context.fill(); }
  },
  pausedTape(context, source, { w, h, force, elapsed }) {
    const beat = floor(elapsed * 14 + 0.0001);
    splitChannels(context, source, w, h, w * 0.004 * force);
    for (const [index, place] of [0.18, 0.79].entries()) {
      const tall = h * 0.07;
      const top = h * (place + 0.012 * sin(elapsed * 6 + index));
      for (let row = 0; row < 12; row++) {
        const y = top + row * tall / 12;
        context.drawImage(source, 0, y, w, tall / 12, w * 0.06 * force * (chance(beat + row * 0.7 + index) - 0.5), y, w, tall / 12 + 1);
        if (chance(beat * 3 + row + index * 40) > 0.35) { context.fillStyle = `rgba(255,255,255,${0.65 * force * chance(beat + row * 1.3)})`; context.fillRect(w * chance(beat + row * 0.31) - w * 0.2, y, w * (0.2 + 0.6 * chance(row + beat * 0.7)), tall / 30); }
      }
    }
    speckle(context, w, h, beat, 0.25 * force);
    lines(context, w, h, max(2, h / 220), 0.18 * force);
    const unit = min(w, h) / 100;
    digits(context, unit * 9, 700);
    context.textBaseline = 'top';
    context.fillStyle = '#fff';
    context.shadowColor = 'rgba(0,0,0,.7)';
    context.shadowOffsetX = context.shadowOffsetY = unit * 0.5;
    context.fillRect(unit * 7, unit * 8, unit * 2, unit * 7);
    context.fillRect(unit * 11, unit * 8, unit * 2, unit * 7);
    context.fillText('PAUSE', unit * 16, unit * 7.4);
  },
  dateStamp(context, source, { w, h, force }) {
    context.globalAlpha = 0.6 * force;
    context.filter = 'contrast(1.12) saturate(1.15) sepia(.16)';
    context.drawImage(source, 0, 0);
    context.filter = 'none';
    context.globalAlpha = 1;
    shade(context, w, h, '30,12,0', 0.35 * force, 0.45);
    const unit = min(w, h) / 100;
    digits(context, unit * 6.4, 700);
    context.textAlign = 'right';
    context.textBaseline = 'alphabetic';
    context.shadowColor = 'rgba(255,90,0,.95)';
    context.shadowBlur = unit * 1.8;
    context.fillStyle = '#ffb03b';
    context.fillText("'98  7 24", w - unit * 7, h - unit * 7);
  },
  silentFilm(context, source, { w, h, force, elapsed }) {
    const beat = floor(elapsed * 14 + 0.0001);
    context.filter = `grayscale(${force}) contrast(${1 + 0.35 * force}) brightness(${1 + 0.1 * force - 0.16 * force * chance(beat + 0.4)})`;
    context.drawImage(source, 0, h * 0.006 * force * (chance(beat) - 0.5));
    context.filter = 'none';
    marks(context, w, h, 1.1 * force, beat);
    const rim = context.createRadialGradient(0, 0, 0.72, 0, 0, 1.08);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(1, `rgba(0,0,0,${min(1, 1.3 * force)})`);
    context.translate(w / 2, h / 2);
    context.scale(w / 1.85, h / 1.7);
    context.fillStyle = rim;
    context.fillRect(-1, -1, 2, 2);
  },
  oldPhoto(context, source, { w, h, force }) {
    const unit = min(w, h) / 100;
    context.fillStyle = '#e8dcc0';
    context.fillRect(0, 0, w, h);
    const edge = unit * 4.5;
    const fit = max((w - 2 * edge) / w, (h - 2 * edge) / h);
    context.save();
    context.beginPath();
    context.rect(edge, edge, w - 2 * edge, h - 2 * edge);
    context.clip();
    context.filter = `sepia(${force}) contrast(${1 - 0.12 * force}) brightness(${1 + 0.06 * force})`;
    context.drawImage(source, (w - w * fit) / 2, (h - h * fit) / 2, w * fit, h * fit);
    context.restore();
    context.filter = 'none';
    // Stains, folds and a worn corner.
    context.globalCompositeOperation = 'multiply';
    for (let stain = 0; stain < 5; stain++) glow(context, w * chance(stain + 0.3), h * chance(stain + 0.71), unit * (12 + 16 * chance(stain)), '150,96,40', 0.4 * force);
    context.globalCompositeOperation = 'source-over';
    for (const [x1, y1, x2, y2] of [[0.68, 0, 0.61, 1], [0, 0.36, 1, 0.41]]) {
      const points = Array.from({ length: 40 }, (_, index) => { const at = index / 39; return [w * (x1 + (x2 - x1) * at) + unit * 0.5 * (chance(index + x1) - 0.5), h * (y1 + (y2 - y1) * at) + unit * 0.5 * (chance(index + y1 + 0.5) - 0.5)]; });
      line(context, points.map(([x, y]) => [x + unit * 0.35, y + unit * 0.35]), `rgba(70,45,20,${0.4 * force})`, unit * 0.6);
      line(context, points, `rgba(250,242,222,${0.85 * force})`, unit * 0.4);
    }
    context.fillStyle = '#f3ead3';
    context.beginPath();
    context.moveTo(w, h - unit * 15);
    for (let step = 1; step < 10; step++) context.lineTo(w - unit * (15 * step / 10 + 1.6 * chance(step)), h - unit * (15 - 15 * step / 10 + 1.6 * chance(step + 0.4)));
    context.lineTo(w - unit * 15, h);
    context.lineTo(w, h);
    context.fill();
    speckle(context, w, h, 3, 0.14 * force);
  },
  // Split
  diagonal(context, source, { w, h }) {
    context.drawImage(source, 0, 0);
    context.save();
    context.beginPath();
    context.moveTo(w, 0);
    context.lineTo(w, h);
    context.lineTo(0, h);
    context.clip();
    context.translate(w / 2, h / 2);
    context.scale(-1.9, 1.9);
    context.drawImage(source, -w * 0.5, -h * 0.5);
    context.restore();
    line(context, [[0, h], [w, 0]], '#fff', min(w, h) * 0.012);
  },
  closeUps(context, source, { w, h, elapsed }) {
    const upright = h > w;
    [1, 1.75, 2.9].forEach((zoom, index) => {
      const [x, y, cw, ch] = upright ? [0, h * index / 3, w, h / 3] : [w * index / 3, 0, w / 3, h];
      const near = zoom + 0.08 * sin(elapsed * 1.1 + index);
      context.save();
      context.beginPath();
      context.rect(x, y, cw, ch);
      context.clip();
      context.translate(x + cw / 2, y + ch / 2);
      context.scale(near, near);
      context.drawImage(source, -w / 2, -h * 0.46);
      context.restore();
      if (index) { context.fillStyle = '#fff'; const thin = min(w, h) * 0.01; context.fillRect(upright ? 0 : x - thin / 2, upright ? y - thin / 2 : 0, upright ? w : thin, upright ? thin : h); }
    });
  },
  onBlur(context, source, { w, h, force, elapsed }) {
    softCopy(context, source, w, h, 1.25, 0.8);
    const size = 0.86 - 0.3 * force + 0.01 * sin(elapsed);
    const [iw, ih] = [w * size, h * size];
    context.shadowColor = 'rgba(0,0,0,.6)';
    context.shadowBlur = min(w, h) * 0.05;
    context.drawImage(source, (w - iw) / 2, (h - ih) / 2, iw, ih);
  },
  roundOnBlur(context, source, { w, h, force, elapsed }) {
    softCopy(context, source, w, h, 1.4, 0.72);
    const size = min(w, h) * (0.48 - 0.12 * force) * (1 + 0.012 * sin(elapsed * 2));
    context.save();
    context.beginPath();
    context.arc(w / 2, h / 2, size, 0, 2 * PI);
    context.clip();
    const zoom = max(2 * size / min(w, h), 0.6) * 1.1;
    context.drawImage(source, w / 2 - w * zoom / 2, h / 2 - h * zoom / 2, w * zoom, h * zoom);
    context.restore();
    context.strokeStyle = '#fff';
    context.lineWidth = min(w, h) * 0.014;
    context.beginPath();
    context.arc(w / 2, h / 2, size, 0, 2 * PI);
    context.stroke();
  },
  columns(context, source, { w, h }) { cells(context, source, w, h, w > h ? 5 : 3, 1, true); },
  colorTiles(context, source, { w, h, force, elapsed }) {
    const [columns, rows] = w > h ? [3, 2] : [2, 3];
    cells(context, source, w, h, columns, rows);
    context.globalCompositeOperation = 'multiply';
    for (let tile = 0; tile < 6; tile++) {
      const color = ['#ff4d6d', '#ffd60a', '#21d4a7', '#4cc9ff', '#b36bff', '#ff9f1c'][(tile + floor(elapsed * 1.5 + 0.0001)) % 6];
      context.globalAlpha = 0.85 * force;
      context.fillStyle = color;
      context.fillRect(tile % columns * w / columns, floor(tile / columns) * h / rows, w / columns, h / rows);
    }
  }
};

// The picture itself, large, soft and a little darker, as a background for a small one.
export function softCopy(context, source, w, h, zoom, bright) {
  context.save();
  context.filter = `blur(${min(w, h) * 0.035}px) brightness(${bright})`;
  context.drawImage(source, w / 2 * (1 - zoom), h / 2 * (1 - zoom), w * zoom, h * zoom);
  context.restore();
}
