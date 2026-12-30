// Transitions in which parts of the picture fly around: shards, tiles and photos.
import { smooth } from './picture-effects.js';
import { chance } from './project-model.js';

const { cos, max, min, PI, round, sin } = Math;
const part = (at, from, to) => smooth((at - from) / (to - from));
const whole = (context, picture) => context.drawImage(picture, 0, 0);

// The picture without its details and darker, as a table for the photos.
function table(context, picture, w, h, dark) {
  context.filter = `blur(${0.05 * min(w, h)}px)`;
  context.drawImage(picture, -0.18 * w, -0.18 * h, 1.36 * w, 1.36 * h);
  context.filter = 'none';
  context.fillStyle = `rgba(0,0,0,${dark})`;
  context.globalCompositeOperation = 'source-atop';
  context.fillRect(0, 0, w, h);
  context.globalCompositeOperation = 'source-over';
}

// A printed photo with a white edge. At `full` 1 it fills the picture and the edge is outside of it.
function photo(context, picture, w, h, { x = 0, y = 0, angle = 0, scale = 1, full = 0, foot = 1, alpha = 1, apart = false }) {
  const unit = min(w, h);
  const edge = 0.045 * unit * (1 - full);
  const [wide, tall] = [w + (min(w, 1.05 * h) - w) * (1 - full), h + (min(h, 1.25 * w) - h) * (1 - full)];
  const size = scale + (1 - scale) * full;
  context.save();
  context.globalAlpha = alpha;
  context.translate(w / 2 + x * w * (1 - full), h / 2 + y * h * (1 - full));
  context.rotate(angle * (1 - full));
  context.scale(size, size);
  if (edge > 0.01) {
    context.shadowColor = 'rgba(0,0,0,.45)';
    context.shadowBlur = 0.03 * unit;
    context.shadowOffsetY = 0.015 * unit;
    context.fillStyle = '#fbfaf6';
    // The paper goes away as well where the picture is see-through.
    if (apart) context.globalAlpha = alpha * (1 - full);
    context.fillRect(-wide / 2 - edge, -tall / 2 - edge, wide + 2 * edge, tall + edge * (2 + 2.2 * foot));
    context.globalAlpha = alpha;
    context.shadowColor = 'transparent';
  }
  context.drawImage(picture, (w - wide) / 2, (h - tall) / 2, wide, tall, -wide / 2, -tall / 2, wide, tall);
  context.restore();
}

// Uneven four-sided pieces that together fill the picture. Neighbors share their corners.
function shards(across, down) {
  const corner = (column, row) => [
    (column + (column % across ? (chance(column * 31 + row * 7) - 0.5) * 0.85 : 0)) / across,
    (row + (row % down ? (chance(column * 17 + row * 57 + 3) - 0.5) * 0.85 : 0)) / down];
  return Array.from({ length: across * down * 2 }, (_, index) => {
    const [column, row] = [(index >> 1) % across, Math.floor((index >> 1) / across)];
    const [a, b, c, d] = [corner(column, row), corner(column + 1, row), corner(column + 1, row + 1), corner(column, row + 1)];
    const points = (column + row) % 2 ? index % 2 ? [a, b, c] : [a, c, d] : index % 2 ? [a, b, d] : [b, c, d];
    return { points, middle: [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / 3), seed: index };
  });
}
const pieces = { wide: shards(8, 5), tall: shards(5, 8) };

function shatter(context, from, to, at, w, h, apart) {
  whole(context, to);
  const time = max(0, at - 0.1) / 0.9;
  if (!time) {
    whole(context, from);
    context.lineWidth = 0.0022 * h;
    context.strokeStyle = `rgba(255,255,255,${min(1, at * 14) * 0.8})`;
  }
  for (const { points, middle, seed } of pieces[w > h ? 'wide' : 'tall']) {
    const [x, y] = [middle[0] * w, middle[1] * h];
    const outline = () => {
      context.beginPath();
      for (const point of points) context.lineTo(point[0] * w - x, point[1] * h - y);
      context.closePath();
    };
    const reach = Math.hypot((middle[0] - 0.5) * w, (middle[1] - 0.45) * h) / Math.hypot(w, h);
    context.save();
    if (!time) {
      if (apart) context.globalCompositeOperation = 'source-atop';
      if (reach < at * 7) { context.translate(x, y); outline(); context.stroke(); }
      context.restore();
      continue;
    }
    const own = max(0, time - 0.16 * reach) / (1 - 0.16 * reach);
    const size = 1 + own * (0.5 + 1.3 * chance(seed + 0.3));
    context.translate(x + (middle[0] - 0.5) * w * own * 1.5, y + h * ((middle[1] - 0.45) * own * 0.9 + 1.9 * own * own * own));
    context.rotate((chance(seed + 0.1) - 0.5) * 5 * own);
    context.scale(size * max(0.05, cos(own * (1.5 + 2 * chance(seed + 0.7)))), size);
    context.globalAlpha = 1 - part(own, 0.6, 1);
    outline();
    context.clip();
    context.drawImage(from, -x, -y);
    const shine = 0.35 * chance(seed + 0.9) * min(1, own * 5);
    context.fillStyle = seed % 2 ? `rgba(255,255,255,${shine})` : `rgba(10,20,40,${shine})`;
    context.globalCompositeOperation = 'source-atop';
    context.fill();
    context.restore();
  }
}

function fallingTiles(context, from, to, at, w, h) {
  const [across, down] = w > h ? [8, round(8 * h / w) || 1] : [5, round(5 * h / w)];
  const spots = (count, length) => Array.from({ length: count + 1 }, (_, index) => round(index / count * length));
  const [columns, rows] = [spots(across, w), spots(down, h)];
  whole(context, to);
  for (let row = 0; row < down; row++) for (let column = 0; column < across; column++) {
    const seed = row * across + column;
    const wait = 0.5 * (0.65 * (1 - (row + 1) / down) + 0.35 * chance(seed + 5));
    const time = max(0, (at - wait) / 0.5);
    const [x, y, wide, tall] = [columns[column], rows[row], columns[column + 1] - columns[column], rows[row + 1] - rows[row]];
    const way = 1.7 * time * time * h;
    if (y + way > h + tall) continue;
    context.save();
    context.translate(x + wide / 2, y + tall / 2 + way);
    context.rotate((chance(seed + 9) - 0.5) * 2.4 * time);
    if (time) {
      context.shadowColor = 'rgba(0,0,0,.4)';
      context.shadowBlur = 0.02 * h;
    }
    context.drawImage(from, x, y, wide, tall, -wide / 2, -tall / 2, wide, tall);
    context.restore();
  }
}

// Above the main video a picture can be see-through. There what lies below goes away before a photo fills the whole place.
function clearAway(context, amount) {
  context.save();
  context.globalAlpha = amount;
  context.fillStyle = '#000';
  context.globalCompositeOperation = 'destination-out';
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  context.restore();
}

const throws = [[-0.13, -0.1, -0.2], [0.16, 0.08, 0.16], [-0.08, 0.14, -0.09], [0.1, -0.12, 0.24], [0, 0, -0.06]];
function photoStack(context, from, to, at, w, h, apart) {
  whole(context, from);
  context.fillStyle = `rgba(0,0,0,${0.55 * part(at, 0, 0.4)})`;
  context.globalCompositeOperation = 'source-atop';
  context.fillRect(0, 0, w, h);
  context.globalCompositeOperation = 'source-over';
  throws.forEach(([x, y, angle], index) => {
    const landed = part(at, index * 0.11, index * 0.11 + 0.2);
    if (!landed) return;
    const full = index === 4 ? part(at, 0.7, 1) : 0;
    const side = index % 2 ? 1 : -1;
    if (apart && full) clearAway(context, full);
    photo(context, index % 2 ? from : to, w, h, { x: x + side * (1 - landed) * 0.9, y: y - (1 - landed) * 0.7, angle: angle + side * (1 - landed) * 1.6, scale: 0.55 + 0.5 * (1 - landed), full, apart });
  });
}

function instantPhotos(context, from, to, at, w, h, apart) {
  table(context, at < 0.5 ? from : to, w, h, 0.35);
  if (at < 0.5) {
    context.globalAlpha = part(at, 0.3, 0.5);
    table(context, to, w, h, 0.35);
    context.globalAlpha = 1;
  }
  const small = part(at, 0, 0.3);
  const away = part(at, 0.32, 0.68);
  if (apart) clearAway(context, max(1 - small, part(at, 0.7, 1)));
  photo(context, from, w, h, { x: -1.25 * away, y: 0.1 * away, angle: -0.07 - 0.5 * away, scale: 0.6, full: 1 - small, apart });
  const come = part(at, 0.32, 0.62);
  if (come) photo(context, to, w, h, { x: 1.25 * (1 - come), y: 0.1 * (1 - come), angle: 0.06 + 0.5 * (1 - come), scale: 0.6, full: part(at, 0.7, 1), apart });
}

// Both pictures on a strip that a finger throws upward: it passes a few times and comes to rest.
function slotMachine(context, from, to, at, w, h) {
  const reels = w > h ? 5 : 3;
  for (let reel = 0; reel < reels; reel++) {
    const [left, right] = [round(reel / reels * w), round((reel + 1) / reels * w)];
    const stop = 0.62 + 0.38 * reel / (reels - 1);
    const time = min(1, at / stop);
    const way = (1 - (1 - time * smooth(time * 4)) ** 2.4) * (3 + 2 * reel) + 0.05 * sin(PI * part(time, 0.8, 1)) * (time < 1);
    const speed = (1 - time) ** 1.4 * min(1, at * 9);
    const copies = 1 + round(5 * speed);
    for (let copy = 0; copy < copies; copy++) {
      const now = way - copy * 0.045 * speed;
      const first = Math.floor(now);
      context.globalAlpha = 1 / (copy + 1);
      for (const place of [first, first + 1]) context.drawImage(place % 2 ? to : from, left, 0, right - left, h, left, (now - place) * h, right - left, h);
    }
  }
  context.globalAlpha = 1;
}

const steady = (paint) => (context, from, to, at, w, h, apart) => at <= 0 || at >= 1 ? whole(context, at <= 0 ? from : to) : paint(context, from, to, at, w, h, apart);
export const pieceTransitions = Object.fromEntries(Object.entries({ shatter, fallingTiles, photoStack, instantPhotos, slotMachine }).map(([name, paint]) => [name, steady(paint)]));
