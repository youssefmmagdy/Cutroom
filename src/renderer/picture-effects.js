// Draws the effects that need more than a color, a blur or a zoom. The preview, the library cards and the export share it.
// Each painter gets a canvas that already shows the picture, the same picture as `source`, and:
//   w, h      the size of the canvas            force     the intensity, 0 to 1
//   elapsed   seconds since the effect began     length    how long the effect runs
import { channelOnly, duotoneFilter, posterFilter } from './canvas-filters.js';
import { chance } from './project-model.js';

const { sin, cos, PI, min, max, abs, floor, round, hypot } = Math;
export const progressInk = '#ffd83d';
export const clamp = (value) => min(1, max(0, value));
export const smooth = (value) => { const at = clamp(value); return at * at * (3 - 2 * at); };

const sheets = [];
// Spare canvases for pictures that are put together in more than one step.
export function sheet(index, w, h) {
  const context = sheets[index] ??= document.createElement('canvas').getContext('2d');
  if (context.canvas.width !== w || context.canvas.height !== h) Object.assign(context.canvas, { width: w, height: h });
  else { context.reset(); }
  return context;
}

// The picture moved, turned or scaled. Mirrored copies all around it keep the edges out of sight.
export function tiled(context, source, w, h, { zoom = 1, zoomX = zoom, zoomY = zoom, angle = 0, x = 0, y = 0, alpha = 1 } = {}) {
  context.save();
  context.globalAlpha *= alpha;
  // The mirrored copies repeat every second picture, so a longer way ends at the same place.
  context.translate(w / 2 + (x - 2 * Math.round(x / 2)) * w, h / 2 + (y - 2 * Math.round(y / 2)) * h);
  context.rotate(angle);
  context.scale(zoomX, zoomY);
  const reach = angle || abs(x) > 0.02 || abs(y) > 0.02 || zoomX < 1 || zoomY < 1 ? [-1, 1, 0] : [0];
  for (const row of reach) for (const column of reach) {
    if (abs(column) + abs(row) === 2 && !angle && !(x && y) && zoomX >= 1) continue;
    context.save();
    context.translate(column * w, row * h);
    context.scale(column ? -1 : 1, row ? -1 : 1);
    context.drawImage(source, -w / 2 - 0.5, -h / 2 - 0.5, w + 1, h + 1);
    context.restore();
  }
  context.restore();
}

// The average of several copies: `step(portion)` says where each one lies, from 0 to 1.
export function streak(context, source, w, h, count, step) {
  for (let index = 0; index < count; index++) tiled(context, source, w, h, { ...step(index / (count - 1)), alpha: 1 / (index + 1) });
}

export function heartPath(context, x, y, size) {
  context.beginPath();
  context.moveTo(x, y + size);
  context.bezierCurveTo(x - size * 0.35, y + size * 0.62, x - size, y + size * 0.2, x - size, y - size * 0.38);
  context.bezierCurveTo(x - size, y - size * 1.15, x - size * 0.18, y - size * 1.2, x, y - size * 0.55);
  context.bezierCurveTo(x + size * 0.18, y - size * 1.2, x + size, y - size * 1.15, x + size, y - size * 0.38);
  context.bezierCurveTo(x + size, y + size * 0.2, x + size * 0.35, y + size * 0.62, x, y + size);
}

export function starPath(context, x, y, size, points = 5, inner = 0.42) {
  context.beginPath();
  for (let point = 0; point < points * 2; point++) {
    const reach = size * (point % 2 ? inner : 1);
    context.lineTo(x + sin(point * PI / points) * reach, y - cos(point * PI / points) * reach);
  }
  context.closePath();
}

export function shade(context, w, h, color, strength, inner = 0.35, x = 0.5, y = 0.5, outer = 0.5) {
  const fall = context.createRadialGradient(w * x, h * y, min(w, h) * inner, w * x, h * y, hypot(w, h) * outer);
  fall.addColorStop(0, `rgba(${color},0)`);
  fall.addColorStop(1, `rgba(${color},${strength})`);
  context.fillStyle = fall;
  context.fillRect(0, 0, w, h);
}

export function glow(context, x, y, radius, color, alpha) {
  const light = context.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, `rgba(${color},${alpha})`);
  light.addColorStop(1, `rgba(${color},0)`);
  context.fillStyle = light;
  context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

export function black(context, w, h, amount) {
  context.fillStyle = `rgba(0,0,0,${clamp(amount)})`;
  context.fillRect(0, 0, w, h);
}

// Red to one side, blue to the other. The picture is a little wider, so no edge shows.
export function splitChannels(context, source, w, h, shift) {
  context.save();
  context.fillStyle = '#000';
  context.fillRect(0, 0, w, h);
  context.globalCompositeOperation = 'lighter';
  for (const [row, x] of [[0, shift], [1, 0], [2, -shift]]) {
    context.filter = channelOnly(row);
    context.drawImage(source, x - abs(shift), 0, w + 2 * abs(shift), h);
  }
  context.restore();
}

// A few strips of the picture jump sideways.
export function jumpStrips(context, source, w, h, beat, force, strength = force) {
  for (let strip = 0; strip < 7; strip++) {
    const seed = beat * 11 + strip;
    if (chance(seed + 0.5) > 0.35 + 0.5 * force) continue;
    const top = floor(chance(seed) * h);
    const tall = max(2, min(h - top, round(h * (0.01 + 0.06 * chance(seed + 0.2)))));
    context.drawImage(source, 0, top, w, tall, round((chance(seed + 0.7) - 0.5) * w * 0.16 * strength), top, w, tall);
  }
}

export function pixelate(context, source, w, h, size) {
  const [columns, rows] = [max(2, round(w / size)), max(2, round(h / size))];
  const small = sheet(0, columns, rows);
  small.imageSmoothingQuality = 'high';
  small.drawImage(source, 0, 0, columns, rows);
  context.save();
  context.imageSmoothingEnabled = false;
  context.drawImage(small.canvas, 0, 0, w, h);
  context.restore();
}

export function ripple(context, source, w, h, elapsed, reach) {
  const rows = min(180, h);
  const tall = h / rows;
  for (let row = 0; row < rows; row++) {
    const move = reach * (sin(row * 0.11 + elapsed * 4) + 0.5 * sin(row * 0.047 - elapsed * 2.7));
    context.drawImage(source, 0, row * tall, w, tall, move - 1.6 * reach, row * tall, w + 3.2 * reach, tall + 1);
  }
}

let noise;
function noiseTile() {
  if (noise) return noise;
  noise = document.createElement('canvas');
  noise.width = noise.height = 256;
  const context = noise.getContext('2d');
  const image = context.createImageData(256, 256);
  let seed = 11;
  for (let at = 0; at < image.data.length; at += 4) {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    image.data[at] = image.data[at + 1] = image.data[at + 2] = seed >>> 24;
    image.data[at + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return noise;
}

// A preview that is drawn smaller for a while, `part` of its size, has no room for the finest grains. Fewer and larger ones would look
// stronger, so they get weaker by what was measured in scripts/check-quality.cjs.
export function speckle(context, w, h, beat, alpha, mode = 'overlay', coarse = 540, part = 1) {
  const size = min(w, h) / coarse;
  if (part < 1) alpha *= min(1, 1.2 * size) / min(1, 1.2 * size / part);
  context.save();
  context.globalCompositeOperation = mode;
  context.globalAlpha = alpha;
  context.scale(size, size);
  context.translate(-256 * chance(beat), -256 * chance(beat + 0.4));
  context.fillStyle = context.createPattern(noiseTile(), 'repeat');
  context.fillRect(0, 0, w / size + 256, h / size + 256);
  context.restore();
}

export function lines(context, w, h, gap, alpha) {
  context.fillStyle = `rgba(0,0,0,${alpha})`;
  for (let y = 0; y < h; y += gap) context.fillRect(0, y, w, gap / 2);
}

// The middle of the picture in every cell of a grid.
export function cells(context, source, w, h, columns, rows, mirror = false) {
  const [cw, ch] = [w / columns, h / rows];
  const fit = min(w / cw, h / ch);
  const [sw, sh] = [cw * fit, ch * fit];
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    context.save();
    context.translate((column + 0.5) * cw, (row + 0.5) * ch);
    if (mirror) context.scale(column % 2 ? -1 : 1, row % 2 ? -1 : 1);
    context.drawImage(source, (w - sw) / 2, (h - sh) / 2, sw, sh, -cw / 2, -ch / 2, cw + 0.5, ch + 0.5);
    context.restore();
  }
}

// Small things that keep falling or rising. `draw(x, y, size, item, turn)` gets a place in pixels.
export function drift(w, h, elapsed, count, { seed = 0, speed = 0.12, up = false, swing = 0.02, small = 0.006, large = 0.014 }, draw) {
  for (let item = 0; item < count; item++) {
    const [a, b, c, d] = [0, 0.21, 0.43, 0.67].map((part) => chance(seed + item * 1.37 + part));
    const pace = speed * (0.6 + 0.8 * c);
    const way = (b + elapsed * pace) % 1;
    const y = (up ? 1 - way : way) * 1.2 - 0.1;
    const x = a + swing * sin(elapsed * (0.8 + c) + d * 6.28);
    draw(x * w, y * h, (small + (large - small) * d) * min(w, h), item, elapsed * (1 + 2 * c) + a * 6.28);
  }
}

export const quick = (elapsed) => floor(elapsed * 14 + 0.0001);
export const coverFor = (angle, w, h) => cos(angle) + max(w / h, h / w) * abs(sin(angle));

// Effects that move the whole picture, so what lies under a picture in a row above has to move along with it.
export const movingEffects = new Set(['beat', 'handheld', 'sway', 'hop', 'jelly', 'turn', 'zoomBlur', 'motionBlur', 'pixels', 'two', 'three', 'four', 'nine', 'halves', 'kaleidoscope', 'slices', 'fisheye', 'waves', 'edgeBlur', 'blurIn']);

export const effectPainters = {
  beat(context, source, { w, h, force, elapsed }) {
    tiled(context, source, w, h, { zoom: 1 + 0.12 * force * (1 - elapsed * 2 % 1) ** 3 });
  },
  handheld(context, source, { w, h, force, elapsed: t }) {
    const reach = 0.014 * force;
    const angle = 0.009 * force * sin(t * 1.3);
    tiled(context, source, w, h, { zoom: 1 + 0.06 * force, angle, x: reach * (sin(t * 1.7) + 0.5 * sin(t * 3.1 + 1)), y: reach * (sin(t * 2.1 + 2) + 0.5 * sin(t * 3.7)) });
  },
  sway(context, source, { w, h, force, elapsed }) {
    const angle = 0.05 * force * sin(elapsed * 2.2);
    tiled(context, source, w, h, { angle, zoom: coverFor(0.05 * force, w, h) });
  },
  hop(context, source, { w, h, force, elapsed }) {
    const up = abs(sin(elapsed * PI * 1.8));
    tiled(context, source, w, h, { zoomY: 1 + 0.13 * force, zoomX: 1 + 0.13 * force * (1 - 0.35 * up), y: 0.06 * force * (0.5 - up) });
  },
  jelly(context, source, { w, h, force, elapsed }) {
    const pull = 0.07 * force * sin(elapsed * 7);
    tiled(context, source, w, h, { zoomX: 1 + 0.08 * force + pull, zoomY: 1 + 0.08 * force - pull });
  },
  turn(context, source, { w, h, elapsed, length }) {
    const at = smooth(elapsed / length);
    tiled(context, source, w, h, { angle: at * 2 * PI, zoom: 1 + 0.25 * sin(at * PI) });
  },
  edgeBlur(context, source, { w, h, force }) {
    context.filter = `blur(${h * 0.02 * force}px)`;
    context.drawImage(source, 0, 0);
    context.filter = 'none';
    const sharp = sheet(0, w, h);
    sharp.drawImage(source, 0, 0);
    sharp.globalCompositeOperation = 'destination-in';
    sharp.translate(w / 2, h / 2);
    sharp.scale(w / 2, h / 2);
    const round = sharp.createRadialGradient(0, 0, 0.35, 0, 0, 0.95);
    round.addColorStop(0, '#000');
    round.addColorStop(1, 'rgba(0,0,0,0)');
    sharp.fillStyle = round;
    sharp.fillRect(-1, -1, 2, 2);
    context.drawImage(sharp.canvas, 0, 0);
  },
  zoomBlur(context, source, { w, h, force }) {
    streak(context, source, w, h, 12, (at) => ({ zoom: 1 + 0.2 * force * at }));
  },
  motionBlur(context, source, { w, h, force }) {
    streak(context, source, w, h, 14, (at) => ({ x: 0.07 * force * (at - 0.5), zoom: 1.0001 }));
  },
  pixels(context, source, { w, h, force }) { pixelate(context, source, w, h, min(w, h) * (0.006 + 0.034 * force)); },
  glowing(context, source, { h, force }) {
    context.globalCompositeOperation = 'screen';
    context.globalAlpha = 0.62 * force;
    context.filter = `blur(${h * 0.028}px) brightness(0.92) saturate(1.35)`;
    context.drawImage(source, 0, 0);
  },
  leak(context, source, { w, h, force, elapsed: t }) {
    context.globalCompositeOperation = 'screen';
    const reach = hypot(w, h);
    glow(context, w * (0.02 + 0.12 * sin(t * 0.7)), h * (0.3 + 0.25 * sin(t * 0.5)), reach * 0.5, '255,120,40', 0.75 * force);
    glow(context, w * (1 + 0.1 * sin(t * 0.6 + 2)), h * (0.75 + 0.2 * cos(t * 0.4)), reach * 0.42, '255,60,90', 0.55 * force);
    glow(context, w * (0.6 + 0.3 * sin(t * 0.35)), 0, reach * 0.3, '255,200,90', 0.45 * force);
  },
  prism(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'screen';
    context.globalAlpha = 0.5 * force;
    context.filter = `blur(${h * 0.03}px)`;
    const middle = w * (0.5 + 0.28 * sin(elapsed * 0.7));
    const band = context.createLinearGradient(middle - w * 0.22, 0, middle + w * 0.22, h * 0.3);
    ['0,0,0', '255,0,60', '255,150,0', '230,230,0', '0,220,90', '0,140,255', '150,40,255', '0,0,0'].forEach((color, index, all) => band.addColorStop(index / (all.length - 1), `rgb(${color})`));
    context.fillStyle = band;
    context.fillRect(0, 0, w, h);
  },
  rays(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'screen';
    context.filter = `blur(${h * 0.012}px)`;
    const reach = hypot(w, h);
    const light = context.createRadialGradient(0, -h * 0.1, 0, 0, -h * 0.1, reach);
    light.addColorStop(0, `rgba(255,236,190,${0.75 * force})`);
    light.addColorStop(1, 'rgba(255,220,150,0)');
    context.fillStyle = light;
    for (let ray = 0; ray < 7; ray++) {
      const at = 0.12 + ray * 0.2 + 0.03 * sin(elapsed * 0.8 + ray * 1.7);
      const wide = 0.03 + 0.05 * chance(ray + 0.3);
      context.beginPath();
      context.moveTo(0, -h * 0.1);
      context.lineTo(cos(at) * reach, sin(at) * reach);
      context.lineTo(cos(at + wide) * reach, sin(at + wide) * reach);
      context.fill();
    }
  },
  spotlight(context, source, { w, h, force }) { shade(context, w, h, '0,0,0', 0.94 * force, 0.2, 0.5, 0.45, 0.36); },
  disco(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'overlay';
    const beat = elapsed * 2;
    const colors = ['255,40,120', '40,120,255', '255,210,30', '60,255,150', '170,60,255'];
    for (let lamp = 0; lamp < 4; lamp++) {
      const turn = floor(beat) + lamp;
      const on = 1 - 0.6 * (beat % 1);
      glow(context, w * chance(turn * 3.1 + lamp), h * chance(turn * 1.7 + lamp + 0.4), hypot(w, h) * 0.4, colors[(turn * 2 + lamp) % 5], 0.95 * force * on);
    }
  },
  strobe(context, source, { w, h, force, elapsed }) {
    context.globalAlpha = 0.8 * force * max(0, 1 - (elapsed * 2.5 % 1) * 2.4);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, w, h);
  },
  vhs(context, source, { w, h, force, elapsed, part }) {
    const beat = quick(elapsed);
    splitChannels(context, source, w, h, w * 0.004 * force);
    const band = (elapsed * 0.23 % 1.2 - 0.1) * h;
    const tall = h * 0.07;
    for (let line = 0; line < 14; line++) {
      const y = band + line * tall / 14;
      if (y >= 0 && y < h - tall / 14) context.drawImage(source, 0, y, w, tall / 14, w * 0.03 * force * (chance(beat + line * 0.7) - 0.3), y, w, tall / 14 + 1);
    }
    context.fillStyle = `rgba(255,255,255,${0.1 * force})`;
    context.fillRect(0, band, w, tall);
    context.globalAlpha = 0.16 * force;
    context.fillStyle = '#5a68a8';
    context.fillRect(0, 0, w, h);
    context.globalAlpha = 1;
    lines(context, w, h, max(2, h / 240), 0.16 * force);
    speckle(context, w, h, beat, 0.2 * force, 'overlay', 540, part);
  },
  projector(context, source, { w, h, force, elapsed }) {
    const beat = floor(elapsed * 16 + 0.0001);
    context.filter = `sepia(${0.85 * force}) contrast(${1 + 0.1 * force}) brightness(${1 - 0.12 * force * chance(beat + 0.8)})`;
    tiled(context, source, w, h, { zoom: 1 + 0.03 * force, y: 0.008 * force * (chance(beat) - 0.5) + (chance(beat + 0.33) < 0.04 ? 0.03 * force : 0) });
    context.filter = 'none';
    marks(context, w, h, force, beat);
    shade(context, w, h, '25,12,0', 0.85 * force, 0.4);
    const edge = min(w, h) * 0.035 * force;
    context.beginPath();
    context.rect(0, 0, w, h);
    context.roundRect(edge, edge, w - 2 * edge, h - 2 * edge, edge * 1.6);
    context.fillStyle = '#080503';
    context.fill('evenodd');
  },
  dust(context, source, { w, h, force, elapsed }) { marks(context, w, h, force, floor(elapsed * 10 + 0.0001)); },
  polaroid(context, source, { w, h }) {
    const unit = min(w, h);
    const [side, foot] = [unit * 0.055, unit * 0.17];
    const [iw, ih] = [w - 2 * side, h - side - foot];
    const fit = min(w / iw, h / ih);
    context.fillStyle = '#f6f3ec';
    context.fillRect(0, 0, w, h);
    context.drawImage(source, (w - iw * fit) / 2, (h - ih * fit) / 2, iw * fit, ih * fit, side, side, iw, ih);
    context.strokeStyle = 'rgba(0,0,0,.16)';
    context.lineWidth = unit * 0.003;
    context.strokeRect(side, side, iw, ih);
  },
  colorSplit(context, source, { w, h, force, elapsed }) { splitChannels(context, source, w, h, w * 0.013 * force * (0.7 + 0.3 * sin(elapsed * 3.4))); },
  blocks(context, source, { w, h, force, elapsed }) {
    const beat = floor(elapsed * 10 + 0.0001);
    for (let block = 0; block < 16; block++) {
      const seed = beat * 17 + block;
      if (chance(seed + 0.9) > 0.25 + 0.6 * force) continue;
      const [bw, bh] = [w * (0.05 + 0.2 * chance(seed)), h * (0.03 + 0.12 * chance(seed + 0.1))];
      const [x, y] = [chance(seed + 0.2) * (w - bw), chance(seed + 0.3) * (h - bh)];
      context.filter = block % 5 === 0 ? `hue-rotate(${round(chance(seed + 0.5) * 3) * 90}deg)` : 'none';
      context.drawImage(source, x, y, bw, bh, x + (chance(seed + 0.4) - 0.5) * w * 0.25 * force, y, bw, bh);
    }
  },
  noSignal(context, source, { w, h, force, elapsed }) {
    const beat = floor(elapsed * 18 + 0.0001);
    const strength = force * (0.45 + 0.55 * chance(beat + 0.6));
    context.filter = 'grayscale(1)';
    context.globalAlpha = strength;
    context.drawImage(source, 0, 0);
    context.filter = 'none';
    context.globalAlpha = 1;
    speckle(context, w, h, beat, 0.75 * strength, 'source-over', 300);
    jumpStrips(context, source, w, h, beat, force);
    lines(context, w, h, max(2, h / 200), 0.25 * force);
  },
  negative(context, source, { force }) {
    context.globalAlpha = force;
    context.filter = 'invert(1)';
    context.drawImage(source, 0, 0);
  },
  oldTv(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'screen';
    context.globalAlpha = 0.3 * force;
    context.filter = `blur(${h * 0.008}px)`;
    context.drawImage(source, 0, 0);
    context.filter = 'none';
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1;
    lines(context, w, h, max(2, h / 180), 0.34 * force);
    context.fillStyle = `rgba(255,255,255,${0.06 * force})`;
    context.fillRect(0, (elapsed * 0.35 % 1.3 - 0.3) * h, w, h * 0.3);
    shade(context, w, h, '0,0,0', 0.8 * force, 0.42);
    const edge = min(w, h) * 0.02 * force;
    context.beginPath();
    context.rect(0, 0, w, h);
    context.roundRect(edge, edge, w - 2 * edge, h - 2 * edge, edge * 5);
    context.fillStyle = '#050505';
    context.fill('evenodd');
  },
  security(context, source, { w, h, elapsed, part }) {
    context.filter = 'grayscale(1) contrast(1.1) brightness(1.35)';
    context.drawImage(source, 0, 0);
    context.filter = 'none';
    context.globalCompositeOperation = 'multiply';
    context.fillStyle = '#b9e3c0';
    context.fillRect(0, 0, w, h);
    context.globalCompositeOperation = 'source-over';
    lines(context, w, h, max(2, h / 220), 0.2);
    speckle(context, w, h, floor(elapsed * 8), 0.22, 'overlay', 540, part);
    shade(context, w, h, '0,0,0', 0.7);
    const unit = min(w, h) / 100;
    context.fillStyle = '#eafff0';
    context.font = `600 ${unit * 4}px Consolas, monospace`;
    context.textBaseline = 'middle';
    context.fillText('CAM 01', unit * 6, unit * 8);
    const two = (value) => String(floor(value)).padStart(2, '0');
    context.textAlign = 'right';
    context.fillText(`${two(elapsed / 3600)}:${two(elapsed / 60 % 60)}:${two(elapsed % 60)}:${two(elapsed % 1 * 25)}`, w - unit * 6, h - unit * 8);
  },
  grid(context, source, { w, h, elapsed }) {
    const unit = min(w, h) / 100;
    context.strokeStyle = 'rgba(255,255,255,.55)';
    context.lineWidth = unit * 0.25;
    context.beginPath();
    for (const third of [1 / 3, 2 / 3]) {
      context.moveTo(w * third, 0); context.lineTo(w * third, h);
      context.moveTo(0, h * third); context.lineTo(w, h * third);
    }
    context.stroke();
    const focus = unit * (12 + 2.5 * max(0, 1 - elapsed * 2.5));
    corners(context, w / 2 - focus, h / 2 - focus, 2 * focus, 2 * focus, unit * 5, '#ffd84a', unit * 0.6);
  },
  tracking(context, source, { w, h, force, elapsed }) {
    const beat = floor(elapsed * 3 + 0.0001);
    const unit = min(w, h) / 100;
    context.font = `500 ${unit * 2.6}px Consolas, monospace`;
    context.textBaseline = 'bottom';
    context.globalAlpha = 0.35 + 0.65 * force;
    for (let box = 0; box < 5; box++) {
      const seed = floor(beat / (1 + box % 3)) * 7 + box;
      const [bw, bh] = [w * (0.06 + 0.13 * chance(seed)), h * (0.06 + 0.13 * chance(seed + 0.2))];
      const [x, y] = [chance(seed + 0.4) * (w - bw), h * 0.06 + chance(seed + 0.6) * (h * 0.94 - bh)];
      context.strokeStyle = context.fillStyle = '#fff';
      context.lineWidth = unit * 0.35;
      context.strokeRect(x, y, bw, bh);
      context.fillText((chance(seed + 0.8) * 0.4 + 0.6).toFixed(3), x, y - unit * 0.6);
    }
  },
  two(context, source, { w, h }) { w >= h ? cells(context, source, w, h, 2, 1) : cells(context, source, w, h, 1, 2); },
  three(context, source, { w, h }) { cells(context, source, w, h, 1, 3); },
  four(context, source, { w, h }) { cells(context, source, w, h, 2, 2); },
  nine(context, source, { w, h }) { cells(context, source, w, h, 3, 3); },
  halves(context, source, { w, h }) {
    context.save();
    context.translate(w, 0);
    context.scale(-1, 1);
    context.drawImage(source, 0, 0, w / 2, h, 0, 0, w / 2 + 0.5, h);
    context.restore();
  },
  kaleidoscope(context, source, { w, h }) {
    for (const [right, down] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      context.save();
      context.translate(right * w, down * h);
      context.scale(right ? -1 : 1, down ? -1 : 1);
      context.drawImage(source, w / 4, h / 4, w / 2, h / 2, 0, 0, w / 2 + 0.5, h / 2 + 0.5);
      context.restore();
    }
  },
  slices(context, source, { w, h, force, elapsed }) {
    const count = 6;
    const wide = w / count;
    for (let strip = 0; strip < count; strip++) {
      const move = 0.07 * force * h * sin(elapsed * 2.6 + strip * 0.9);
      const grow = 1 + 0.15 * force;
      context.drawImage(source, strip * wide, 0, wide, h, strip * wide, move - h * (grow - 1) / 2, wide + 0.5, h * grow);
    }
  },
  sparkles(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'lighter';
    for (let item = 0; item < 34 * force; item++) {
      const round = elapsed * (0.7 + 0.6 * chance(item + 0.1)) + chance(item + 0.2) * 5;
      const shine = sin(PI * (round % 1)) ** 2;
      const seed = item * 3.7 + floor(round);
      const size = min(w, h) * (0.012 + 0.03 * chance(seed + 0.3)) * shine;
      if (size < 0.5) continue;
      const [x, y] = [w * chance(seed), h * chance(seed + 0.5)];
      glow(context, x, y, size * 1.6, '255,226,150', 0.5 * shine);
      context.fillStyle = '#fffbe8';
      starPath(context, x, y, size, 4, 0.12);
      context.fill();
    }
  },
  snowfall(context, source, { w, h, force, elapsed }) {
    drift(w, h, elapsed, round(110 * force), { small: 0.003, large: 0.013, speed: 0.13 }, (x, y, size, item) => {
      context.fillStyle = `rgba(255,255,255,${0.5 + 0.45 * chance(item)})`;
      context.beginPath();
      context.arc(x, y, size, 0, 2 * PI);
      context.fill();
    });
  },
  confetti(context, source, { w, h, force, elapsed }) {
    const colors = ['#ff4d6d', '#ffd43b', '#4dabf7', '#69db7c', '#da77f2', '#ff922b'];
    drift(w, h, elapsed, round(90 * force), { small: 0.008, large: 0.016, speed: 0.32, swing: 0.03, seed: 5 }, (x, y, size, item, turn) => {
      context.save();
      context.translate(x, y);
      context.rotate(turn);
      context.scale(1, 0.25 + 0.75 * abs(cos(turn * 2.3)));
      context.fillStyle = colors[item % 6];
      context.fillRect(-size, -size * 0.6, 2 * size, 1.2 * size);
      context.restore();
    });
  },
  hearts(context, source, { w, h, force, elapsed }) {
    const colors = ['#ff4d7a', '#ff87a8', '#ffffff', '#ff2e5f'];
    drift(w, h, elapsed, round(26 * force), { small: 0.014, large: 0.036, speed: 0.17, up: true, swing: 0.03, seed: 9 }, (x, y, size, item) => {
      context.globalAlpha = 0.9 * clamp(y / (h * 0.25));
      context.fillStyle = colors[item % 4];
      heartPath(context, x, y, size);
      context.fill();
    });
  },
  bokeh(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'screen';
    const colors = ['255,214,150', '255,170,190', '170,205,255', '255,240,205'];
    drift(w, h, elapsed, 20, { small: 0.04, large: 0.12, speed: 0.03, up: true, swing: 0.03, seed: 13 }, (x, y, size, item) => {
      const light = context.createRadialGradient(x, y, 0, x, y, size);
      const alpha = force * (0.18 + 0.22 * abs(sin(elapsed * 0.9 + item)));
      light.addColorStop(0, `rgba(${colors[item % 4]},${alpha * 0.7})`);
      light.addColorStop(0.85, `rgba(${colors[item % 4]},${alpha})`);
      light.addColorStop(1, `rgba(${colors[item % 4]},0)`);
      context.fillStyle = light;
      context.fillRect(x - size, y - size, 2 * size, 2 * size);
    });
  },
  rain(context, source, { w, h, force, elapsed }) {
    context.fillStyle = `rgba(30,45,70,${0.22 * force})`;
    context.fillRect(0, 0, w, h);
    context.lineWidth = max(0.7, min(w, h) * 0.0018);
    context.strokeStyle = 'rgba(215,230,255,.5)';
    context.beginPath();
    drift(w, h, elapsed, round(190 * force), { small: 0.03, large: 0.085, speed: 1.5, swing: 0, seed: 21 }, (x, y, size) => {
      context.moveTo(x, y);
      context.lineTo(x - size * 0.12, y + size);
    });
    context.stroke();
  },
  embers(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'lighter';
    drift(w, h, elapsed, round(60 * force), { small: 0.002, large: 0.006, speed: 0.25, up: true, swing: 0.05, seed: 31 }, (x, y, size, item) => {
      const shine = 0.5 + 0.5 * sin(elapsed * 6 + item * 2);
      glow(context, x, y, size * 4, '255,120,30', 0.5 * shine);
      context.fillStyle = `rgba(255,205,120,${0.5 + 0.5 * shine})`;
      context.beginPath();
      context.arc(x, y, size, 0, 2 * PI);
      context.fill();
    });
  },
  petals(context, source, { w, h, force, elapsed }) {
    drift(w, h, elapsed, round(38 * force), { small: 0.015, large: 0.034, speed: 0.12, swing: 0.07, seed: 41 }, (x, y, size, item, turn) => {
      context.save();
      context.translate(x, y);
      context.rotate(turn * 0.7);
      context.scale(1, 0.35 + 0.4 * abs(sin(turn)));
      context.fillStyle = ['#ffc1d6', '#ff9fbf', '#ffe0ea'][item % 3];
      context.beginPath();
      context.ellipse(0, 0, size, size * 0.62, 0, 0, 2 * PI);
      context.fill();
      context.restore();
    });
  },
  fireworks(context, source, { w, h, force, elapsed }) {
    context.globalCompositeOperation = 'lighter';
    const colors = ['255,90,110', '255,210,90', '110,190,255', '140,255,170', '230,130,255'];
    for (let burst = floor(elapsed / 0.45); burst >= 0 && burst > elapsed / 0.45 - 5; burst--) {
      const age = (elapsed - burst * 0.45) / 1.5;
      if (age > 1) continue;
      const [x, y] = [w * (0.12 + 0.76 * chance(burst + 0.1)), h * (0.1 + 0.42 * chance(burst + 0.5))];
      const reach = min(w, h) * (0.22 + 0.16 * chance(burst + 0.7)) * (1 - (1 - age) ** 3);
      const color = colors[floor(chance(burst + 0.3) * 5)];
      glow(context, x, y, reach * 1.2, color, 0.45 * (1 - age) ** 2 * force);
      context.fillStyle = `rgba(${color},${(1 - age ** 3) * force})`;
      for (let spark = 0; spark < 66; spark++) {
        const angle = spark * 2.39996;
        const far = reach * (0.3 + 0.7 * Math.sqrt(chance(burst * 7 + spark)));
        context.beginPath();
        context.arc(x + cos(angle) * far, y + sin(angle) * far + min(w, h) * 0.08 * age * age, min(w, h) * 0.0065 * (1.2 - age), 0, 2 * PI);
        context.fill();
      }
    }
  },
  comic(context, source, { w, h, force }) {
    context.globalAlpha = force;
    context.filter = `brightness(1.25) saturate(1.45) contrast(1.05) ${posterFilter(6)}`;
    context.drawImage(source, 0, 0);
    context.filter = 'none';
    const gap = max(3, round(min(w, h) / 90));
    const dots = sheet(0, gap, gap);
    dots.fillStyle = '#000';
    dots.beginPath();
    dots.arc(gap / 2, gap / 2, gap * 0.27, 0, 2 * PI);
    dots.fill();
    context.globalAlpha = 0.12 * force;
    context.fillStyle = context.createPattern(dots.canvas, 'repeat');
    context.fillRect(0, 0, w, h);
  },
  pencil(context, source, { w, h, force }) {
    const soft = sheet(0, w, h);
    soft.filter = 'grayscale(1) invert(1)';
    soft.drawImage(source, 0, 0);
    soft.filter = `grayscale(1) invert(1) blur(${max(1.2, h * 0.014)}px)`;
    soft.drawImage(source, 0, 0);
    const drawing = sheet(1, w, h);
    drawing.filter = 'grayscale(1)';
    drawing.drawImage(source, 0, 0);
    drawing.filter = 'none';
    drawing.globalCompositeOperation = 'color-dodge';
    drawing.drawImage(soft.canvas, 0, 0);
    context.globalAlpha = force;
    context.filter = 'brightness(0.94) contrast(1.35)';
    context.drawImage(drawing.canvas, 0, 0);
  },
  neonLines(context, source, { w, h, force }) {
    const drawing = sheet(1, w, h);
    drawing.drawImage(source, 0, 0);
    drawing.globalCompositeOperation = 'difference';
    drawing.filter = `blur(${max(1, h * 0.003)}px)`;
    drawing.drawImage(source, 0, 0);
    context.globalAlpha = force;
    context.filter = 'brightness(5) saturate(2.5) contrast(1.25)';
    context.drawImage(drawing.canvas, 0, 0);
    context.globalCompositeOperation = 'lighter';
    context.filter = `brightness(5) saturate(3) blur(${h * 0.008}px)`;
    context.drawImage(drawing.canvas, 0, 0);
  },
  duotone(context, source, { force }) {
    context.globalAlpha = force;
    context.filter = duotoneFilter([[0.2, 0.05, 0.42], [0.93, 0.22, 0.5], [1, 0.9, 0.45]]);
    context.drawImage(source, 0, 0);
  },
  fisheye(context, source, { w, h, force }) {
    const reach = hypot(w, h) / 2;
    const rings = 40;
    const pattern = context.createPattern(source, 'no-repeat');
    context.fillStyle = pattern;
    for (let ring = 0; ring < rings; ring++) {
      const at = 1 - ring / rings;
      const zoom = 1 + 0.75 * force * (1 - at * at);
      pattern.setTransform(new DOMMatrix([zoom, 0, 0, zoom, w / 2 * (1 - zoom), h / 2 * (1 - zoom)]));
      context.beginPath();
      context.arc(w / 2, h / 2, reach * at, 0, 2 * PI);
      context.fill();
    }
  },
  waves(context, source, { w, h, force, elapsed }) { ripple(context, source, w, h, elapsed, w * 0.011 * force); },
  fadeIn(context, source, { w, h, elapsed, length }) { black(context, w, h, 1 - elapsed / length); },
  fadeOut(context, source, { w, h, elapsed, length }) { black(context, w, h, (elapsed + 1 / 60) / length); },
  blurIn(context, source, { h, force, elapsed, length }) {
    const left = (1 - clamp(elapsed / length)) ** 2;
    if (left < 0.002) return;
    context.filter = `blur(${h * 0.06 * force * left}px)`;
    context.drawImage(source, 0, 0);
  },
  blackout(context, source, { w, h }) { black(context, w, h, 1); },
  progress(context, source, { w, h, force, elapsed, length, ink = progressInk, edge }) {
    const tall = max(2, round(min(w, h) * (0.004 + 0.02 * force)));
    const y = edge === 'bottom' ? h - tall : 0;
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.fillRect(0, y, w, tall);
    context.fillStyle = ink;
    context.fillRect(0, y, w * clamp((elapsed + 1 / 60) / length), tall);
  },
  bars(context, source, { w, h, force, elapsed }) {
    const tall = h * 0.125 * force * smooth(elapsed / 0.5);
    context.fillStyle = '#000';
    context.fillRect(0, 0, w, tall);
    context.fillRect(0, h - tall, w, tall);
  },
  open(context, source, { w, h, elapsed, length }) { curtain(context, w, h, 1 - smooth(elapsed / length)); },
  close(context, source, { w, h, elapsed, length }) { curtain(context, w, h, smooth((elapsed + 1 / 60) / length)); },
  irisIn(context, source, { w, h, elapsed, length }) { iris(context, w, h, smooth(elapsed / length)); },
  irisOut(context, source, { w, h, elapsed, length }) { iris(context, w, h, 1 - smooth((elapsed + 1 / 60) / length)); }
};

function curtain(context, w, h, closed) {
  context.fillStyle = '#000';
  context.fillRect(0, 0, w / 2 * closed, h);
  context.fillRect(w - w / 2 * closed, 0, w / 2 * closed + 1, h);
}

function iris(context, w, h, open) {
  context.beginPath();
  context.rect(0, 0, w, h);
  context.arc(w / 2, h / 2, hypot(w, h) / 2 * open, 0, 2 * PI);
  context.fillStyle = '#000';
  context.fill('evenodd');
}

export function corners(context, x, y, w, h, arm, color, wide) {
  context.strokeStyle = color;
  context.lineWidth = wide;
  context.beginPath();
  for (const [cx, cy, right, down] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    context.moveTo(cx + arm * right, cy);
    context.lineTo(cx, cy);
    context.lineTo(cx, cy + arm * down);
  }
  context.stroke();
}

// Hairs, spots and thin vertical scratches.
export function marks(context, w, h, force, beat) {
  const unit = min(w, h) / 100;
  context.save();
  for (let spot = 0; spot < 9 * force; spot++) {
    const seed = beat * 5 + spot;
    const [x, y] = [w * chance(seed), h * chance(seed + 0.3)];
    context.fillStyle = context.strokeStyle = spot % 3 ? 'rgba(12,8,4,.75)' : 'rgba(255,250,235,.75)';
    if (spot % 4) {
      context.beginPath();
      context.ellipse(x, y, unit * (0.15 + 0.5 * chance(seed + 0.6)), unit * 0.25, chance(seed) * PI, 0, 2 * PI);
      context.fill();
    } else {
      context.lineWidth = unit * 0.14;
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + unit * 6 * (chance(seed + 0.1) - 0.5), y + unit * 4, x + unit * 8 * (chance(seed + 0.2) - 0.5), y + unit * 7);
      context.stroke();
    }
  }
  for (let line = 0; line < 3; line++) {
    if (chance(beat + line * 0.7) > 0.4 * force) continue;
    context.fillStyle = 'rgba(255,248,230,.35)';
    context.fillRect(w * chance(floor(beat / 6) + line * 0.27), 0, max(1, unit * 0.15), h);
  }
  context.restore();
}
