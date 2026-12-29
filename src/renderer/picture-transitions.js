// Draws the moments between two shots. `from` and `to` are finished pictures of the whole frame, `at` runs from 0 to 1.
// The preview, the library cards and the export share it.
import { heartPath, jumpStrips, pixelate, ripple, smooth, splitChannels, starPath, streak, tiled } from './picture-effects.js';
import { chance } from './project-model.js';
import { pieceTransitions } from './transition-pieces.js';
import { shaderTransitions } from './transition-shaders.js';

const { sin, cos, PI, min, max, abs, floor, hypot } = Math;

function push(context, from, to, at, w, h, right, down) {
  const e = smooth(at);
  context.drawImage(from, right * e * w, down * e * h);
  context.drawImage(to, right * (e - 1) * w, down * (e - 1) * h);
}

function uncover(context, from, to, shape) {
  context.drawImage(from, 0, 0);
  context.save();
  shape();
  context.clip();
  context.drawImage(to, 0, 0);
  context.restore();
}

const wipe = (context, from, to, x, y, w, h) => uncover(context, from, to, () => { context.beginPath(); context.rect(x, y, w, h); });

// A fast swing: the first shot speeds up, the second one slows down, both with streaks along the way.
function swing(context, from, to, at, w, h, place) {
  const first = at < 0.5;
  const speed = first ? at * 2 : 2 - at * 2;
  const reach = 1.5 * speed * speed * (first ? 1 : -1);
  const wide = 0.3 * speed;
  streak(context, first ? from : to, w, h, 30, (portion) => place(reach + wide * (portion - 0.5)));
}

function rush(context, from, to, at, w, h, inward) {
  const first = at < 0.5;
  const speed = first ? at * 2 : 2 - at * 2;
  const grow = inward === first ? 1 + 1.3 * speed * speed : 1 - 0.5 * speed * speed;
  streak(context, first ? from : to, w, h, 14, (portion) => ({ zoom: grow * (1 + 0.22 * speed * portion), x: 0.00001 }));
}

const shapes = {
  circle: (context, x, y, size) => { context.beginPath(); context.arc(x, y, size, 0, 2 * PI); },
  diamond: (context, x, y, size) => {
    context.beginPath();
    for (const [right, down] of [[0, -1.45], [1.45, 0], [0, 1.45], [-1.45, 0]]) context.lineTo(x + right * size, y + down * size);
    context.closePath();
  },
  heart: (context, x, y, size) => heartPath(context, x, y + size * 0.15, size * 2.3),
  star: (context, x, y, size) => starPath(context, x, y, size * 2.5)
};
const grow = (shape) => (context, from, to, at, w, h) =>
  uncover(context, from, to, () => shapes[shape](context, w / 2, h / 2, hypot(w, h) / 2 * smooth(at) * 1.02));

export const transitionPainters = {
  ...shaderTransitions, ...pieceTransitions,
  slideRight: (context, from, to, at, w, h) => push(context, from, to, at, w, h, 1, 0),
  slideUp: (context, from, to, at, w, h) => push(context, from, to, at, w, h, 0, -1),
  slideDown: (context, from, to, at, w, h) => push(context, from, to, at, w, h, 0, 1),
  wipeRight: (context, from, to, at, w, h) => wipe(context, from, to, 0, 0, w * smooth(at), h),
  wipeUp: (context, from, to, at, w, h) => wipe(context, from, to, 0, h * (1 - smooth(at)), w, h),
  wipeDown: (context, from, to, at, w, h) => wipe(context, from, to, 0, 0, w, h * smooth(at)),
  pullIn: (context, from, to, at, w, h) => rush(context, from, to, at, w, h, true),
  pullOut: (context, from, to, at, w, h) => rush(context, from, to, at, w, h, false),
  whip: (context, from, to, at, w, h) => swing(context, from, to, at, w, h, (x) => ({ x: -x })),
  whipUp: (context, from, to, at, w, h) => swing(context, from, to, at, w, h, (y) => ({ y })),
  spinOver(context, from, to, at, w, h) {
    const first = at < 0.5;
    const speed = first ? at * 2 : 2 - at * 2;
    const angle = speed * speed * PI / 2 * (first ? 1 : -1);
    streak(context, first ? from : to, w, h, 12, (portion) => ({ angle: angle + 0.22 * speed * (portion - 0.5) + 0.00001, zoom: 1 + 0.5 * speed }));
  },
  shakeOver(context, from, to, at, w, h) {
    const force = (1 - abs(at * 2 - 1)) ** 1.5;
    tiled(context, at < 0.5 ? from : to, w, h, { zoom: 1 + 0.12 * force, x: 0.05 * force * sin(at * 71), y: 0.05 * force * sin(at * 53 + 1), angle: 0.03 * force * sin(at * 61) });
  },
  flip(context, from, to, at, w, h) {
    const wide = max(0.002, abs(cos(at * PI)));
    const tall = 1 - 0.12 * sin(at * PI);
    context.translate(w / 2, h / 2);
    context.scale(wide, tall);
    context.drawImage(at < 0.5 ? from : to, -w / 2, -h / 2);
    context.globalAlpha = 0.45 * sin(at * PI);
    context.fillStyle = '#000';
    context.fillRect(-w / 2, -h / 2, w, h);
  },
  squeeze(context, from, to, at, w, h) {
    const edge = w * (1 - smooth(at));
    for (const [picture, x, wide, dark] of [[from, 0, edge, smooth(at)], [to, edge, w - edge, 1 - smooth(at)]]) {
      if (wide < 1) continue;
      context.drawImage(picture, x, 0, wide, h);
      context.fillStyle = `rgba(0,0,0,${0.55 * dark})`;
      context.fillRect(x, 0, wide, h);
    }
  },
  blurOver(context, from, to, at, w, h) {
    context.drawImage(from, 0, 0);
    context.filter = `blur(${h * 0.045 * sin(PI * at)}px)`;
    context.drawImage(from, 0, 0);
    context.globalAlpha = smooth((at - 0.25) * 2);
    context.drawImage(to, 0, 0);
  },
  pixelOver(context, from, to, at, w, h) {
    const size = min(w, h) * 0.09 * sin(PI * at);
    const picture = at < 0.5 ? from : to;
    if (size < 1.5) context.drawImage(picture, 0, 0);
    else pixelate(context, picture, w, h, size);
  },
  rippleOver(context, from, to, at, w, h) {
    const reach = w * 0.03 * sin(PI * at);
    ripple(context, from, w, h, at * 3, reach);
    context.globalAlpha = smooth(at);
    ripple(context, to, w, h, at * 3, reach);
  },
  circle: grow('circle'), diamond: grow('diamond'), heart: grow('heart'), star: grow('star'),
  clock: (context, from, to, at, w, h) => uncover(context, from, to, () => {
    context.beginPath();
    context.moveTo(w / 2, h / 2);
    context.arc(w / 2, h / 2, hypot(w, h), -PI / 2, -PI / 2 + 2 * PI * smooth(at));
  }),
  blinds: (context, from, to, at, w, h) => uncover(context, from, to, () => {
    context.beginPath();
    for (let strip = 0; strip < 8; strip++) context.rect(0, strip * h / 8, w, h / 8 * smooth(at) + 0.5);
  }),
  doors(context, from, to, at, w, h) {
    const move = w / 2 * smooth(at);
    context.drawImage(to, 0, 0);
    context.drawImage(from, 0, 0, w / 2, h, -move, 0, w / 2, h);
    context.drawImage(from, w / 2, 0, w / 2, h, w / 2 + move, 0, w / 2, h);
  },
  mosaic: (context, from, to, at, w, h) => uncover(context, from, to, () => {
    const size = min(w, h) / 6;
    context.beginPath();
    for (let row = 0; row * size < h; row++) for (let column = 0; column * size < w; column++)
      if (chance(row * 13 + column) < at * 1.02) context.rect(column * size, row * size, size + 0.5, size + 0.5);
  }),
  ribbons(context, from, to, at, w, h) {
    const lean = h * 0.35;
    const edge = (delay) => (smooth((at - delay) / 0.7)) * (w + 2 * lean) - lean;
    const side = (x) => {
      context.beginPath();
      for (const [px, py] of [[-lean * 2, 0], [x + lean / 2, 0], [x - lean / 2, h], [-lean * 2, h]]) context.lineTo(px, py);
      context.closePath();
    };
    context.drawImage(from, 0, 0);
    for (const [index, color] of ['#ffd43b', '#ff5a7a', '#5b6cff'].entries()) {
      side(edge(index * 0.08));
      context.fillStyle = color;
      context.fill();
    }
    side(edge(0.28));
    context.clip();
    context.drawImage(to, 0, 0);
  },
  glitchOver(context, from, to, at, w, h) {
    const force = 1 - abs(at * 2 - 1);
    const beat = floor(at * 9);
    const picture = (at + 0.3 * (chance(beat) - 0.5) * force) < 0.5 ? from : to;
    splitChannels(context, picture, w, h, w * 0.03 * force * (chance(beat + 0.4) < 0.5 ? -1 : 1));
    jumpStrips(context, chance(beat + 0.7) < 0.5 ? from : to, w, h, beat + 40, force);
  },
  splitOver(context, from, to, at, w, h) {
    splitChannels(context, at < 0.5 ? from : to, w, h, w * 0.14 * (1 - abs(at * 2 - 1)) ** 2);
  },
  burn(context, from, to, at, w, h) {
    const heat = sin(PI * at);
    context.drawImage(from, 0, 0);
    context.globalAlpha = smooth((at - 0.3) * 2.5);
    context.drawImage(to, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'screen';
    for (const [x, y, size, color] of [[at * 1.4 - 0.2, 0.3, 0.75, '255,110,20'], [1.1 - at, 0.8, 0.6, '255,190,80'], [0.5, 0.5, 0.9, '255,150,60']]) {
      const light = context.createRadialGradient(x * w, y * h, 0, x * w, y * h, size * hypot(w, h) / 1.4);
      light.addColorStop(0, `rgba(${color},${heat})`);
      light.addColorStop(1, `rgba(${color},0)`);
      context.fillStyle = light;
      context.fillRect(0, 0, w, h);
    }
  },
  glowOver(context, from, to, at, w, h) {
    const heat = sin(PI * at);
    const light = `brightness(${1 + 1.1 * heat}) blur(${h * 0.012 * heat}px)`;
    context.drawImage(from, 0, 0);
    context.filter = light;
    context.drawImage(from, 0, 0);
    context.globalAlpha = smooth((at - 0.2) / 0.6);
    context.filter = 'none';
    context.drawImage(to, 0, 0);
    context.filter = light;
    context.drawImage(to, 0, 0);
  }
};
