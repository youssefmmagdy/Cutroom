// Effects around the picture: frames, openings and endings, and bars that show how much of the video is over. They work like the
// painters in picture-effects.js.
import { chance } from './project-model.js';
import { softCopy } from './effect-drawings.js';
import { black, clamp, pixelate, progressInk, sheet, smooth } from './picture-effects.js';

const { sin, cos, PI, min, max, abs, floor, ceil, hypot } = Math;

// Fills a place with the middle of the picture.
function fill(context, source, w, h, x, y, iw, ih) {
  const fit = max(iw / w, ih / h);
  context.drawImage(source, (w - iw / fit) / 2, (h - ih / fit) / 2, iw / fit, ih / fit, x, y, iw, ih);
}
function box(context, x, y, w, h, round, color) {
  context.beginPath();
  context.roundRect(x, y, w, h, round);
  context.fillStyle = color;
  context.fill();
}
function inside(context, x, y, w, h, round, draw) {
  context.save();
  context.beginPath();
  context.roundRect(x, y, w, h, round);
  context.clip();
  draw();
  context.restore();
}
function dropShadow(context, size, down = 0.3, color = 'rgba(0,0,0,.45)') {
  context.shadowColor = color;
  context.shadowBlur = size;
  context.shadowOffsetY = size * down;
}
function noShadow(context) { context.shadowColor = 'transparent'; context.shadowBlur = context.shadowOffsetY = 0; }
function ramp(context, x1, y1, x2, y2, colors) {
  const run = context.createLinearGradient(x1, y1, x2, y2);
  colors.forEach((color, index) => run.addColorStop(index / (colors.length - 1), color));
  return run;
}
// Black everywhere except where `cut(cover)` takes it away.
function cover(context, w, h, cut, color = '#000') {
  const sheetOf = sheet(5, w, h);
  sheetOf.fillStyle = color;
  sheetOf.fillRect(0, 0, w, h);
  sheetOf.globalCompositeOperation = 'destination-out';
  cut(sheetOf);
  context.drawImage(sheetOf.canvas, 0, 0);
}

// The six blades of a camera shutter, `open` from 0 to 1.
function shutterBlades(context, w, h, open) {
  if (open >= 1) return;
  const reach = hypot(w, h) * 0.6;
  const size = reach * open;
  const turn = open * 1.1;
  const at = (index, radius, more = 0) => [w / 2 + cos(index * PI / 3 + turn + more) * radius, h / 2 + sin(index * PI / 3 + turn + more) * radius];
  for (let blade = 0; blade < 6; blade++) {
    const points = [at(blade, size), at(blade + 1, size), at(blade + 1, reach * 2.2, 0.75), at(blade, reach * 2.2, 0.75)];
    context.beginPath();
    for (const point of points) context.lineTo(...point);
    context.closePath();
    context.fillStyle = ramp(context, ...points[0], ...points[3], ['#26282d', '#0c0d0f']);
    context.fill();
    context.strokeStyle = '#43474e';
    context.lineWidth = min(w, h) * 0.004;
    context.stroke();
  }
}
// Two dark lids, `open` from 0 to 1.
function lids(context, source, w, h, open) {
  if (open >= 1) return;
  context.save();
  context.filter = `blur(${min(w, h) * 0.03 * (1 - open)}px)`;
  context.drawImage(source, 0, 0);
  context.restore();
  cover(context, w, h, (cut) => {
    cut.filter = `blur(${min(w, h) * 0.025}px)`;
    const tall = h * 1.25 * open ** 1.3;
    cut.beginPath();
    cut.moveTo(-w * 0.2, h / 2);
    cut.quadraticCurveTo(w / 2, h / 2 - tall * 1.25, w * 1.2, h / 2);
    cut.quadraticCurveTo(w / 2, h / 2 + tall * 1.25, -w * 0.2, h / 2);
    if (open > 0.01) cut.fill();
  });
}
// How far eyes are open while they wake up: two short looks, then all the way.
const waking = (at) => at < 0.25 ? 0.35 * sin(at / 0.25 * PI) : at < 0.55 ? 0.6 * sin((at - 0.25) / 0.3 * PI) : smooth((at - 0.55) / 0.45);

// An old tube goes on or off: a line, then a dot. `on` from 0 to 1.
function tube(context, source, w, h, on) {
  if (on >= 1) return;
  context.fillStyle = '#000';
  context.fillRect(0, 0, w, h);
  if (on <= 0) return;
  const wide = w * clamp(on / 0.35) ** 0.7;
  const tall = max(h * 0.006, h * clamp((on - 0.35) / 0.65) ** 2);
  const white = clamp(1.25 - on);
  context.filter = `brightness(${1 + 2.5 * white})`;
  context.drawImage(source, (w - wide) / 2, (h - tall) / 2, wide, tall);
  context.filter = 'none';
  context.shadowColor = '#cfe6ff';
  context.shadowBlur = min(w, h) * 0.08;
  context.fillStyle = `rgba(235,245,255,${white})`;
  context.fillRect((w - wide) / 2, (h - tall) / 2, wide, tall);
}

function squares(context, w, h, gone) {
  const size = min(w, h) / 7;
  const [columns, rows] = [ceil(w / size), ceil(h / size)];
  context.fillStyle = '#000';
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const part = 1 - clamp(gone * 2.2 - (column / columns + row / rows) * 0.45 - 0.3 * chance(row * 31 + column));
    if (part > 0) context.fillRect(column * w / columns + (1 - part) * w / columns / 2, row * h / rows + (1 - part) * h / rows / 2, w / columns * part + 0.6, h / rows * part + 0.6);
  }
}
const grey = (context, source, amount) => {
  if (amount <= 0) return;
  context.filter = `grayscale(${min(1, amount)})`;
  context.drawImage(source, 0, 0);
};
const white = (context, w, h, amount) => { context.fillStyle = `rgba(255,255,255,${clamp(amount)})`; context.fillRect(0, 0, w, h); };
// An ending is all the way over in its last picture.
const done = ({ elapsed, length }) => clamp((elapsed + 1 / 60) / length);
const mono = (context, size, weight = 700) => { context.font = `${weight} ${size}px Consolas, monospace`; };

let bouquet;
export const framePainters = {
  roundedCard(context, source, { w, h, force }) {
    context.fillStyle = ramp(context, 0, 0, w, h, ['#ff7a59', '#ff4f9a', '#7a5cff']);
    context.fillRect(0, 0, w, h);
    const unit = min(w, h) / 100;
    const edge = unit * (3 + 7 * force);
    dropShadow(context, unit * 5);
    box(context, edge, edge, w - 2 * edge, h - 2 * edge, unit * 6, '#000');
    noShadow(context);
    inside(context, edge, edge, w - 2 * edge, h - 2 * edge, unit * 6, () => fill(context, source, w, h, edge, edge, w - 2 * edge, h - 2 * edge));
  },
  neonFrame(context, source, { w, h, force, elapsed }) {
    const unit = min(w, h) / 100;
    const on = (chance(floor(elapsed * 12)) < 0.06 ? 0.45 : 1) * (0.4 + 0.6 * force);
    black(context, w, h, 0.22 * force);
    context.globalCompositeOperation = 'screen';
    for (const [edge, color, core] of [[5, '#ff2fa8', '#ffd3ee'], [8.5, '#22d3ff', '#dcf8ff']]) {
      context.globalAlpha = on;
      context.beginPath();
      context.roundRect(unit * edge, unit * edge, w - 2 * unit * edge, h - 2 * unit * edge, unit * 4);
      context.strokeStyle = color;
      // Many see-through lines look like a glow and are much faster than a blur.
      for (let wide = 9; wide > 0.8; wide *= 0.76) { context.globalAlpha = on * (0.05 + 0.32 / wide ** 1.3); context.lineWidth = unit * wide; context.stroke(); }
      context.globalAlpha = on;
      context.strokeStyle = core;
      context.lineWidth = unit * 0.55;
      context.stroke();
    }
  },
  tapedPhoto(context, source, { w, h }) {
    const unit = min(w, h) / 100;
    context.fillStyle = ramp(context, 0, 0, w, h, ['#d9b98c', '#c9a270']);
    context.fillRect(0, 0, w, h);
    for (let grain = 0; grain < 420; grain++) { context.fillStyle = grain % 2 ? 'rgba(90,55,20,.16)' : 'rgba(255,235,200,.2)'; context.fillRect(w * chance(grain), h * chance(grain + 0.5), unit * (0.3 + 0.7 * chance(grain + 0.2)), unit * 0.35); }
    context.translate(w / 2, h / 2);
    context.rotate(-0.028);
    const [iw, ih] = [w * 0.84, h * 0.82];
    dropShadow(context, unit * 4);
    context.fillStyle = '#fffdf7';
    context.fillRect(-iw / 2, -ih / 2, iw, ih);
    noShadow(context);
    const edge = unit * 2.6;
    fill(context, source, w, h, -iw / 2 + edge, -ih / 2 + edge, iw - 2 * edge, ih - 2 * edge);
    for (const [x, y, angle] of [[-iw / 2, -ih / 2, -0.75], [iw / 2, -ih / 2, 0.78], [-iw / 2, ih / 2, 0.72], [iw / 2, ih / 2, -0.8]]) {
      context.save();
      context.translate(x, y);
      context.rotate(angle);
      context.fillStyle = 'rgba(255,240,175,.82)';
      context.fillRect(-unit * 9, -unit * 2.8, unit * 18, unit * 5.6);
      context.fillStyle = 'rgba(255,255,255,.28)';
      context.fillRect(-unit * 9, -unit * 1.9, unit * 18, unit * 1.2);
      context.restore();
    }
  },
  phone(context, source, { w, h }) {
    softCopy(context, source, w, h, 1.3, 0.75);
    const ih = min(h * 0.92, w * 0.84 * 2.05);
    const iw = ih / 2.05;
    const unit = ih / 100;
    const [x, y] = [(w - iw) / 2, (h - ih) / 2];
    dropShadow(context, unit * 6);
    box(context, x, y, iw, ih, unit * 7, '#0b0c0f');
    noShadow(context);
    context.strokeStyle = '#6d727c';
    context.lineWidth = unit * 0.45;
    context.stroke();
    const edge = unit * 1.6;
    inside(context, x + edge, y + edge, iw - 2 * edge, ih - 2 * edge, unit * 5.6, () => fill(context, source, w, h, x + edge, y + edge, iw - 2 * edge, ih - 2 * edge));
    box(context, x + iw / 2 - unit * 5.5, y + unit * 3, unit * 11, unit * 2.8, unit * 1.4, '#0b0c0f');
    box(context, x + iw / 2 - unit * 7, y + ih - unit * 3.6, unit * 14, unit * 0.7, unit * 0.35, 'rgba(255,255,255,.9)');
  },
  browser(context, source, { w, h }) {
    const unit = min(w, h) / 100;
    context.fillStyle = ramp(context, 0, 0, w, h, ['#5ee7df', '#4b8bff']);
    context.fillRect(0, 0, w, h);
    const edge = unit * 5;
    const [iw, ih, bar] = [w - 2 * edge, h - 2 * edge, unit * 9];
    dropShadow(context, unit * 5);
    box(context, edge, edge, iw, ih, unit * 2.6, '#f1f3f6');
    noShadow(context);
    inside(context, edge, edge, iw, ih, unit * 2.6, () => fill(context, source, w, h, edge, edge + bar, iw, ih - bar));
    ['#ff5f57', '#febc2e', '#28c840'].forEach((color, index) => box(context, edge + unit * (3 + index * 4.2), edge + bar / 2 - unit * 1.3, unit * 2.6, unit * 2.6, unit * 1.3, color));
    box(context, edge + unit * 18, edge + unit * 1.9, iw - unit * 23, bar - unit * 3.8, unit * 2.6, '#ffffff');
    context.strokeStyle = '#8a93a3';
    context.lineWidth = unit * 0.45;
    context.beginPath();
    context.arc(edge + unit * 21.5, edge + bar / 2 - unit * 0.2, unit * 1.1, 0, 2 * PI);
    context.moveTo(edge + unit * 22.3, edge + bar / 2 + unit * 0.6);
    context.lineTo(edge + unit * 23.3, edge + bar / 2 + unit * 1.6);
    context.stroke();
  },
  tornPaper(context, source, { w, h, force }) {
    const unit = min(w, h) / 100;
    const deep = unit * (3 + 6 * force);
    const outline = (more, seed) => {
      const points = [];
      const walk = (count, place) => { for (let index = 0; index < count; index++) points.push(place((index + 0.5) / count, deep * (0.75 + 0.3 * sin(index * 0.4 + seed) * sin(index * 0.17 + points.length) + 0.4 * (chance(index * 1.7 + seed + count) - 0.5)) + more)); };
      const [nx, ny] = [Math.round(w / unit / 2), Math.round(h / unit / 2)];
      walk(nx, (at, d) => [deep + at * (w - 2 * deep), d]);
      walk(ny, (at, d) => [w - d, deep + at * (h - 2 * deep)]);
      walk(nx, (at, d) => [w - deep - at * (w - 2 * deep), h - d]);
      walk(ny, (at, d) => [d, h - deep - at * (h - 2 * deep)]);
      return points;
    };
    const paper = (more, color) => {
      cover(context, w, h, (cut) => { cut.beginPath(); for (const point of outline(more, 3)) cut.lineTo(...point); cut.fill(); }, color);
    };
    paper(unit * 1.5, '#d9d3c6');
    paper(unit * 0.9, '#fffdf8');
    paper(0, '#f3efe6');
  },
  goldFrame(context, source, { w, h, force }) {
    const unit = min(w, h) / 100;
    const wide = unit * (5 + 6 * force);
    context.fillStyle = '#f7f3ea';
    context.fillRect(0, 0, w, h);
    const inner = wide + unit * 3.2;
    fill(context, source, w, h, inner, inner, w - 2 * inner, h - 2 * inner);
    const sides = [[[0, 0], [w, 0], [w - wide, wide], [wide, wide]], [[w, 0], [w, h], [w - wide, h - wide], [w - wide, wide]], [[w, h], [0, h], [wide, h - wide], [w - wide, h - wide]], [[0, h], [0, 0], [wide, wide], [wide, h - wide]]];
    sides.forEach((points, side) => {
      const from = [[0, 0, 0, wide], [w, 0, w - wide, 0], [0, h, 0, h - wide], [0, 0, wide, 0]][side];
      context.fillStyle = ramp(context, ...from, side % 3 ? ['#7a4e12', '#c88a26', '#ffe9a0', '#b5761b', '#f0c75c', '#8a5a14'] : ['#f9dd86', '#b97a1d', '#fff1b8', '#d39a35', '#ffe08a', '#99661a']);
      context.beginPath();
      for (const point of points) context.lineTo(...point);
      context.fill();
    });
    context.strokeStyle = 'rgba(70,40,5,.6)';
    context.lineWidth = unit * 0.4;
    context.strokeRect(wide, wide, w - 2 * wide, h - 2 * wide);
    context.strokeStyle = 'rgba(0,0,0,.28)';
    context.strokeRect(inner, inner, w - 2 * inner, h - 2 * inner);
    for (let at = wide * 0.5; at < 2 * (w + h); at += unit * 2.6) {
      const [x, y] = at < w ? [at, wide * 0.5] : at < w + h ? [w - wide * 0.5, at - w] : at < 2 * w + h ? [at - w - h, h - wide * 0.5] : [wide * 0.5, at - 2 * w - h];
      box(context, x - unit * 0.6, y - unit * 0.6, unit * 1.2, unit * 1.2, unit * 0.6, 'rgba(255,246,205,.75)');
    }
  },
  stamp(context, source, { w, h }) {
    const unit = min(w, h) / 100;
    context.fillStyle = ramp(context, 0, 0, w, h, ['#2f6f8f', '#1c4a66']);
    context.fillRect(0, 0, w, h);
    const edge = unit * 5;
    const [iw, ih] = [w - 2 * edge, h - 2 * edge];
    const [nx, ny] = [Math.round(iw / unit / 5), Math.round(ih / unit / 5)];
    const paper = sheet(5, w, h);
    paper.fillStyle = '#fbf8ef';
    paper.fillRect(edge, edge, iw, ih);
    paper.globalCompositeOperation = 'destination-out';
    const hole = (x, y) => { paper.beginPath(); paper.arc(x, y, unit * 1.45, 0, 2 * PI); paper.fill(); };
    for (let index = 0; index <= nx; index++) for (const y of [edge, h - edge]) hole(edge + iw * index / nx, y);
    for (let index = 0; index <= ny; index++) for (const x of [edge, w - edge]) hole(x, edge + ih * index / ny);
    dropShadow(context, unit * 2.5);
    context.drawImage(paper.canvas, 0, 0);
    noShadow(context);
    const inner = edge + unit * 5;
    fill(context, source, w, h, inner, inner, w - 2 * inner, h - 2 * inner);
    context.strokeStyle = 'rgba(20,30,50,.78)';
    context.lineWidth = unit * 0.7;
    const [cx, cy] = [w - unit * 20, h - unit * 19];
    for (const size of [13, 10]) { context.beginPath(); context.arc(cx, cy, unit * size, 0, 2 * PI); context.stroke(); }
    for (let wave = 0; wave < 4; wave++) {
      context.beginPath();
      for (let step = 0; step <= 30; step++) context.lineTo(cx - unit * (14 + step * 1.1), cy + unit * ((wave - 1.5) * 4 + 1.1 * sin(step * 0.8)));
      context.stroke();
    }
  },
  thinLine(context, source, { w, h, force }) {
    const unit = min(w, h) / 100;
    context.strokeStyle = 'rgba(255,255,255,.95)';
    context.lineWidth = unit * (0.35 + 0.9 * force);
    const edge = unit * 5.5;
    context.shadowColor = 'rgba(0,0,0,.35)';
    context.shadowBlur = unit * 1.2;
    context.strokeRect(edge, edge, w - 2 * edge, h - 2 * edge);
  },
  // Hundreds of petals are drawn once and kept.
  flowers(target, source, { w, h, force }) {
    const key = `${w} ${h} ${force}`;
    if (bouquet?.key === key) { target.drawImage(bouquet.context.canvas, 0, 0); return; }
    const context = document.createElement('canvas').getContext('2d');
    Object.assign(context.canvas, { width: w, height: h });
    bouquet = { key, context };
    const unit = min(w, h) / 100;
    const colors = [['#ff7fae', '#ffe27a'], ['#ffffff', '#ffc933'], ['#ffb347', '#a8431a'], ['#c79bff', '#ffe27a'], ['#ff5b6e', '#ffd9a0']];
    const spots = [];
    const arm = 5 + 4 * force;
    for (const [corner, [cx, cy, right, down]] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]].entries()) for (let one = 0; one < 11; one++) {
      const side = one % 2;
      const way = one * arm * 0.55;
      const off = 2 + 5 * chance(one * 3 + corner * 41) + (one < 3 ? 3 : 0);
      spots.push([cx + right * unit * (side ? way : off), cy + down * unit * (side ? off : way), unit * (7.5 - one * 0.42), one + (cx ? 5 : 0) + (cy ? 9 : 0)]);
    }
    for (const [x, y, size, item] of spots) for (let part = 0; part < 3; part++) {
      context.save();
      context.translate(x, y);
      context.rotate(item * 1.7 + part * 2.1);
      box(context, size * 0.35, -size * 0.24, size * 1.15, size * 0.48, [size * 0.1, size * 0.5, size * 0.1, size * 0.5], part % 2 ? '#4f9d4a' : '#2f7a3e');
      context.restore();
    }
    for (const [x, y, size, item] of spots.reverse()) {
      const [petal, heart] = colors[item % 5];
      context.save();
      context.translate(x, y);
      context.rotate(item);
      context.strokeStyle = 'rgba(80,20,40,.22)';
      context.lineWidth = size * 0.04;
      context.beginPath();
      for (let part = 0; part < 6; part++) {
        const angle = part * PI / 3;
        context.moveTo(cos(angle) * size * 0.98, sin(angle) * size * 0.98);
        context.ellipse(cos(angle) * size * 0.52, sin(angle) * size * 0.52, size * 0.46, size * 0.31, angle, 0, 2 * PI);
      }
      context.fillStyle = petal;
      context.fill();
      context.stroke();
      box(context, -size * 0.25, -size * 0.25, size * 0.5, size * 0.5, size * 0.25, heart);
      context.restore();
    }
    target.drawImage(context.canvas, 0, 0);
  },
  tvSet(context, source, { w, h, elapsed }) {
    const unit = min(w, h) / 100;
    context.fillStyle = ramp(context, 0, 0, 0, h, ['#e9c46a', '#d59f46']);
    context.fillRect(0, 0, w, h);
    const upright = h > w;
    const [x, y, bw, bh] = [w * 0.05, h * 0.12, w * 0.9, h * 0.8];
    context.strokeStyle = '#3a2a1e';
    context.lineCap = 'round';
    context.lineWidth = unit * 0.9;
    context.beginPath();
    context.moveTo(w * 0.36, unit * 1.5);
    context.lineTo(w * 0.5, y);
    context.lineTo(w * 0.66, unit * 1);
    context.stroke();
    dropShadow(context, unit * 4);
    box(context, x, y, bw, bh, unit * 5, ramp(context, x, y, x, y + bh, ['#8a4b2a', '#5d2f18']));
    noShadow(context);
    const panel = upright ? unit * 24 : bw * 0.18;
    const [ix, iy, iw, ih] = [x + unit * 4, y + unit * 4, bw - unit * 8 - (upright ? 0 : panel), bh - unit * 8 - (upright ? panel : 0)];
    box(context, ix, iy, iw, ih, unit * 9, '#120c08');
    const edge = unit * 1.8;
    inside(context, ix + edge, iy + edge, iw - 2 * edge, ih - 2 * edge, unit * 8, () => {
      fill(context, source, w, h, ix + edge, iy + edge, iw - 2 * edge, ih - 2 * edge);
      context.fillStyle = 'rgba(0,0,0,.16)';
      context.beginPath();
      for (let row = iy; row < iy + ih; row += unit * 0.9) context.rect(ix, row, iw, unit * 0.4);
      context.fill();
      context.fillStyle = 'rgba(255,255,255,.07)';
      context.fillRect(ix, iy + (elapsed * 0.3 % 1.3 - 0.3) * ih, iw, ih * 0.25);
      context.fillStyle = ramp(context, ix, iy, ix + iw * 0.6, iy + ih, ['rgba(255,255,255,.26)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0)']);
      context.fillRect(ix, iy, iw, ih);
    });
    const [px, py] = upright ? [x + bw * 0.27, y + bh - panel * 0.55] : [x + bw - panel * 0.58, y + bh * 0.22];
    for (let knob = 0; knob < 2; knob++) {
      const [kx, ky] = upright ? [px + knob * unit * 16, py] : [px, py + knob * unit * 17];
      box(context, kx - unit * 5.5, ky - unit * 5.5, unit * 11, unit * 11, unit * 5.5, '#e8d5ab');
      context.strokeStyle = '#4a2a16';
      context.lineWidth = unit * 1.4;
      context.beginPath();
      context.moveTo(kx, ky);
      context.lineTo(kx + cos(knob * 2 - 1.2) * unit * 4.4, ky + sin(knob * 2 - 1.2) * unit * 4.4);
      context.stroke();
    }
    context.fillStyle = 'rgba(20,8,2,.65)';
    for (let slot = 0; slot < 6; slot++) upright ? context.fillRect(x + bw * 0.6, py - unit * 6 + slot * unit * 2.4, bw * 0.3, unit * 1) : context.fillRect(px - unit * 6, y + bh * 0.62 + slot * unit * 3.2, unit * 12, unit * 1.2);
  },
  notebook(context, source, { w, h }) {
    const unit = min(w, h) / 100;
    context.fillStyle = '#fdfcf5';
    context.fillRect(0, 0, w, h);
    context.fillStyle = 'rgba(70,130,210,.38)';
    for (let y = unit * 7; y < h; y += unit * 5) context.fillRect(0, y, w, unit * 0.35);
    context.fillStyle = 'rgba(230,60,80,.6)';
    context.fillRect(unit * 11, 0, unit * 0.45, h);
    for (let y = unit * 5; y < h; y += unit * 9) { box(context, unit * 3.2, y, unit * 3.6, unit * 3.6, unit * 1.8, '#c9ccd2'); box(context, -unit * 2, y + unit * 1.2, unit * 7, unit * 1.3, unit * 0.6, '#7d828b'); }
    context.translate(w / 2 + unit * 5, h / 2);
    context.rotate(0.018);
    const [iw, ih] = [w - unit * 28, h - unit * 20];
    dropShadow(context, unit * 2.4);
    context.fillStyle = '#fff';
    context.fillRect(-iw / 2 - unit * 1.6, -ih / 2 - unit * 1.6, iw + unit * 3.2, ih + unit * 3.2);
    noShadow(context);
    fill(context, source, w, h, -iw / 2, -ih / 2, iw, ih);
    context.strokeStyle = '#6b7480';
    context.lineWidth = unit * 0.75;
    context.lineCap = 'round';
    const [cx, cy] = [iw * 0.32, -ih / 2 - unit * 4.5];
    context.beginPath();
    context.roundRect(cx, cy, unit * 3.6, unit * 11, unit * 1.8);
    context.moveTo(cx + unit * 1, cy + unit * 8.6);
    context.lineTo(cx + unit * 1, cy + unit * 2.6);
    context.stroke();
  },
  darkroom(context, source, { w, h }) {
    const unit = min(w, h) / 100;
    const edge = unit * 8;
    context.fillStyle = '#0d0c0b';
    context.fillRect(0, 0, w, h);
    fill(context, source, w, h, edge, edge, w - 2 * edge, h - 2 * edge);
    // The edge of a negative that was filed out by hand.
    context.strokeStyle = '#0d0c0b';
    context.lineWidth = unit * 1.1;
    context.beginPath();
    for (let step = 0; step <= 240; step++) {
      const at = step / 60;
      const side = floor(at) % 4;
      const part = at % 1;
      const off = edge + unit * (0.2 + 0.7 * chance(step * 1.3));
      const point = [[edge + part * (w - 2 * edge), off], [w - off, edge + part * (h - 2 * edge)], [w - edge - part * (w - 2 * edge), h - off], [off, h - edge - part * (h - 2 * edge)]][side];
      context.lineTo(...point);
    }
    context.stroke();
    context.fillStyle = '#ff9d2e';
    mono(context, unit * 3.4);
    context.textBaseline = 'middle';
    context.fillText('24', unit * 14, unit * 3.9);
    context.fillText('24A ▸', w - unit * 28, unit * 3.9);
    context.fillText('SAFETY FILM', unit * 14, h - unit * 3.9);
    for (let bar = 0; bar < 22; bar++) if (chance(bar * 7) > 0.35) context.fillRect(w - unit * (14 + 26) + bar * unit * 1.15, h - unit * 5.4, unit * (chance(bar) > 0.5 ? 0.9 : 0.5), unit * 3);
  },

  // Openings and endings
  shutterIn(context, source, { w, h, elapsed, length }) { shutterBlades(context, w, h, smooth(elapsed / length)); },
  shutterOut(context, source, look) { shutterBlades(context, look.w, look.h, 1 - smooth(done(look))); },
  wakeUp(context, source, { w, h, elapsed, length }) { lids(context, source, w, h, waking(clamp(elapsed / length))); },
  fallAsleep(context, source, look) { lids(context, source, look.w, look.h, waking(1 - done(look))); },
  tubeOn(context, source, { w, h, elapsed, length }) { tube(context, source, w, h, clamp(elapsed / length)); },
  tubeOff(context, source, look) { tube(context, source, look.w, look.h, 1 - done(look)); },
  countdown(context, source, { w, h, elapsed, length }) {
    const at = min(2.9999, elapsed / length * 3);
    const part = at % 1;
    const unit = min(w, h) / 100;
    const beat = floor(elapsed * 16);
    context.fillStyle = '#c9c2b2';
    context.fillRect(0, 0, w, h);
    context.beginPath();
    context.moveTo(w / 2, h / 2);
    context.arc(w / 2, h / 2, hypot(w, h), -PI / 2, -PI / 2 + part * 2 * PI);
    context.fillStyle = 'rgba(60,54,46,.5)';
    context.fill();
    context.strokeStyle = '#2b2722';
    context.lineWidth = unit * 0.7;
    context.beginPath();
    context.moveTo(0, h / 2);
    context.lineTo(w, h / 2);
    context.moveTo(w / 2, 0);
    context.lineTo(w / 2, h);
    context.stroke();
    context.strokeStyle = '#f6f2e8';
    context.lineWidth = unit * 1.5;
    for (const size of [34, 39]) { context.beginPath(); context.arc(w / 2, h / 2, unit * size, 0, 2 * PI); context.stroke(); }
    context.fillStyle = '#201d19';
    context.font = `800 ${unit * 52}px Arial, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(3 - floor(at)), w / 2 + unit * 0.6 * (chance(beat) - 0.5), h / 2 + unit * 3);
    for (let spot = 0; spot < 14; spot++) box(context, w * chance(beat + spot * 1.3), h * chance(beat + spot * 1.3 + 0.4), unit * (0.3 + 0.8 * chance(spot + beat)), unit * 0.5, unit * 0.2, 'rgba(20,15,10,.7)');
  },
  searchlight(context, source, { w, h, elapsed, length }) {
    const at = clamp(elapsed / length);
    if (at >= 1) return;
    const open = smooth((at - 0.62) / 0.38);
    const calm = 1 - smooth(at / 0.62);
    const size = min(w, h) * 0.2 + hypot(w, h) * 0.55 * open;
    cover(context, w, h, (cut) => {
      cut.filter = `blur(${min(w, h) * 0.012}px)`;
      cut.beginPath();
      cut.arc(w / 2 + w * 0.34 * calm * cos(at * 9), h / 2 + h * 0.3 * calm * sin(at * 11), size, 0, 2 * PI);
      cut.fill();
    });
  },
  pixelsIn(context, source, { w, h, elapsed, length }) {
    const left = 1 - clamp(elapsed / length);
    if (left > 0.001) { pixelate(context, source, w, h, min(w, h) * 0.22 * left ** 1.6 + min(w, h) * 0.003); black(context, w, h, (left - 0.75) * 4); }
  },
  pixelsOut(context, source, look) {
    const at = done(look);
    pixelate(context, source, look.w, look.h, min(look.w, look.h) * (0.003 + 0.22 * at ** 1.6));
    black(context, look.w, look.h, (at - 0.75) * 4);
  },
  whiteIn(context, source, { w, h, elapsed, length }) { white(context, w, h, 1 - elapsed / length); },
  whiteOut(context, source, look) { white(context, look.w, look.h, done(look)); },
  colorIn(context, source, { elapsed, length }) { grey(context, source, 1 - smooth(elapsed / length)); },
  colorOut(context, source, look) { grey(context, source, smooth(done(look))); },
  tilesIn(context, source, { w, h, elapsed, length }) { squares(context, w, h, clamp(elapsed / length)); },
  tilesOut(context, source, look) { squares(context, look.w, look.h, 1 - done(look)); },
  barsOpen(context, source, { w, h, elapsed, length }) {
    const tall = h / 2 * (1 - smooth(elapsed / length));
    context.fillStyle = '#000';
    context.fillRect(0, 0, w, tall);
    context.fillRect(0, h - tall, w, tall + 1);
  },

  // How much of the video is over
  progressRing(context, source, { w, h, force, elapsed, length, ink = progressInk }) {
    const unit = min(w, h) / 100;
    const size = unit * (4 + 5 * force);
    const [x, y] = [w - size - unit * 5, size + unit * 5];
    context.lineWidth = size * 0.3;
    context.strokeStyle = 'rgba(0,0,0,.45)';
    context.beginPath();
    context.arc(x, y, size, 0, 2 * PI);
    context.stroke();
    context.strokeStyle = ink;
    context.lineCap = 'round';
    context.beginPath();
    context.arc(x, y, size, -PI / 2, -PI / 2 + 2 * PI * done({ elapsed, length }));
    context.stroke();
  },
  progressParts(context, source, { w, h, force, elapsed, length, ink = progressInk }) {
    const unit = min(w, h) / 100;
    const tall = unit * (0.8 + 1.2 * force);
    const many = 8;
    const gap = unit * 1.1;
    const wide = (w - unit * 8 - gap * (many - 1)) / many;
    const at = done({ elapsed, length }) * many;
    for (let part = 0; part < many; part++) {
      const x = unit * 4 + part * (wide + gap);
      box(context, x, unit * 4, wide, tall, tall / 2, 'rgba(255,255,255,.38)');
      if (at > part) inside(context, x, unit * 4, wide, tall, tall / 2, () => { context.fillStyle = ink; context.fillRect(x, unit * 4, wide * min(1, at - part), tall); });
    }
  },
  progressFrame(context, source, { w, h, force, elapsed, length, ink = progressInk }) {
    const wide = min(w, h) * (0.008 + 0.018 * force);
    context.lineWidth = wide;
    context.strokeStyle = 'rgba(0,0,0,.35)';
    context.strokeRect(wide / 2, wide / 2, w - wide, h - wide);
    context.strokeStyle = ink;
    context.setLineDash([2 * (w + h - 2 * wide) * done({ elapsed, length }), 1e6]);
    context.strokeRect(wide / 2, wide / 2, w - wide, h - wide);
    context.setLineDash([]);
  },
  progressNumber(context, source, { w, h, force, elapsed, length, ink = progressInk }) {
    const unit = min(w, h) / 100;
    const size = unit * (5 + 6 * force);
    mono(context, size, 700);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const [bw, bh] = [size * 2.9, size * 1.5];
    box(context, w - bw - unit * 4, unit * 4, bw, bh, bh / 2, 'rgba(0,0,0,.55)');
    context.fillStyle = ink;
    context.fillText(`${floor(done({ elapsed, length }) * 100)}%`, w - unit * 4 - bw / 2, unit * 4 + bh * 0.54);
  },
  progressSide(context, source, { w, h, force, elapsed, length, ink = progressInk }) {
    const unit = min(w, h) / 100;
    const wide = unit * (1 + 2 * force);
    const [y, tall] = [h * 0.2, h * 0.6];
    box(context, w - wide - unit * 4, y, wide, tall, wide / 2, 'rgba(0,0,0,.42)');
    const full = tall * done({ elapsed, length });
    box(context, w - wide - unit * 4, y + tall - full, wide, full, wide / 2, ink);
  },
  progressPlayer(context, source, { w, h, force, elapsed, length, ink = progressInk }) {
    const unit = min(w, h) / 100;
    const at = done({ elapsed, length });
    const y = h - unit * 9;
    context.fillStyle = ramp(context, 0, h - unit * 28, 0, h, ['rgba(0,0,0,0)', 'rgba(0,0,0,.6)']);
    context.fillRect(0, h - unit * 28, w, unit * 28);
    const tall = unit * (0.6 + 0.8 * force);
    const wide = w - unit * 12;
    box(context, unit * 6, y, wide, tall, tall / 2, 'rgba(255,255,255,.4)');
    box(context, unit * 6, y, max(tall, wide * at), tall, tall / 2, ink);
    box(context, unit * 6 + wide * at - tall * 1.5, y - tall, tall * 3, tall * 3, tall * 1.5, ink);
    const words = (time) => `${floor(time / 60)}:${String(floor(time % 60)).padStart(2, '0')}`;
    context.fillStyle = '#fff';
    context.font = `600 ${unit * 3.6}px "Segoe UI", Arial, sans-serif`;
    context.textBaseline = 'bottom';
    context.fillText(words(elapsed), unit * 6, y - unit * 1.8);
    context.textAlign = 'right';
    context.fillText(words(length), w - unit * 6, y - unit * 1.8);
  },
  progressRunner(context, source, { w, h, force, elapsed, length, ink = progressInk }) {
    const unit = min(w, h) / 100;
    const at = done({ elapsed, length });
    const y = h - unit * 5;
    context.lineCap = 'round';
    context.lineWidth = unit * 0.7;
    context.setLineDash([unit * 0.1, unit * 2.4]);
    context.strokeStyle = 'rgba(255,255,255,.9)';
    context.shadowColor = 'rgba(0,0,0,.5)';
    context.shadowBlur = unit;
    context.beginPath();
    context.moveTo(unit * 5, y);
    context.lineTo(w - unit * 5, y);
    context.stroke();
    context.setLineDash([]);
    const size = unit * (2.6 + 2.6 * force);
    const x = unit * 5 + (w - unit * 10) * at;
    // A small rocket that flies to the end of the video.
    context.save();
    context.translate(x, y + unit * 0.4 * sin(elapsed * 6));
    context.fillStyle = '#ff7a1a';
    context.beginPath();
    context.moveTo(-size * 0.9, -size * 0.28);
    context.lineTo(-size * (1.5 + 0.3 * abs(sin(elapsed * 22))), 0);
    context.lineTo(-size * 0.9, size * 0.28);
    context.fill();
    context.fillStyle = ink;
    context.beginPath();
    context.moveTo(-size * 0.4, 0);
    context.lineTo(-size * 1.1, -size * 0.75);
    context.lineTo(size * 0.2, -size * 0.35);
    context.lineTo(size * 0.2, size * 0.35);
    context.lineTo(-size * 1.1, size * 0.75);
    context.fill();
    context.fillStyle = '#fff';
    context.beginPath();
    context.moveTo(size * 1.25, 0);
    context.quadraticCurveTo(size * 0.6, -size * 0.55, -size * 0.9, -size * 0.36);
    context.lineTo(-size * 0.9, size * 0.36);
    context.quadraticCurveTo(size * 0.6, size * 0.55, size * 1.25, 0);
    context.fill();
    noShadow(context);
    box(context, size * 0.18, -size * 0.17, size * 0.34, size * 0.34, size * 0.17, '#2b3a67');
    context.restore();
  }
};
