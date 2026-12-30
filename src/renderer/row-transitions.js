// Transitions between two clips above the main video. They have a place, a mask and see-through areas of their own, so the transition
// happens inside of that: both pictures are finished on a canvas as large as their place, and the result goes onto the picture below.
import { maskPath } from './mask-path.js';
import { transitionKinds } from './project-model.js';
import { paintApart } from './picture-transitions.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const resting = ({ x, y, scale, wide, tall, angle, looks }) => !x && !y && !angle && scale === 1 && wide === 1 && tall === 1 && !looks;

// The four corners of something around a point, with the turns and moves in `matrix`.
function around(matrix, x, y, w, h, angle) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([right, down]) => {
    const [px, py] = [right * w / 2, down * h / 2];
    return matrix.transformPoint(new DOMPoint(x + px * c - py * s, y + px * s + py * c));
  });
}

export function createRowTransitions() {
  const sheets = {};
  function sheet(name, w, h) {
    const context = sheets[name] ??= document.createElement('canvas').getContext('2d');
    if (context.canvas.width !== w || context.canvas.height !== h) Object.assign(context.canvas, { width: w, height: h });
    else { context.reset(); }
    return context;
  }

  // `places` are where the two clips are now, `layer(entry, target)` draws one of them. `view` is a zoom that lies above.
  return function draw({ context, canvas, transition, entry, progress, places, view, layer, width, height }) {
    const { left, right, kind } = transition;
    const base = new DOMMatrix([canvas.width / width, 0, 0, canvas.height / height, 0, 0]).multiply(new DOMMatrix([view.zoom, 0, 0, view.zoom, view.x, view.y]));
    const [one, two] = places;
    const still = resting(one.motion) && resting(two.motion);
    // Two clips behind the same mask change behind it: the mask stands still while the pictures move.
    const mask = still && one.mask && !one.mask.effect && same(one.mask, two.mask) && ['x', 'y', 'w', 'h', 'angle'].every((name) => Math.abs(one.g[name] - two.g[name]) < 0.01) ? one.mask : undefined;
    const spots = mask && !mask.invert && mask.shape !== 'split'
      ? around(base.translate(one.g.x, one.g.y).rotate(one.g.angle * 180 / Math.PI).translate(mask.x * one.g.w, mask.y * one.g.h), 0, 0, mask.width * one.g.w, mask.height * one.g.h, mask.angle * Math.PI / 180)
      : places.flatMap(({ g, motion }) => around(base, g.x + motion.x * width, g.y + motion.y * height, Math.abs(g.w * motion.scale * motion.wide), Math.abs(g.h * motion.scale * motion.tall), g.angle + motion.angle));
    // Lines, glows and soft edges reach out of the picture itself.
    const reach = left.clip.outline || right.clip.outline || mask?.feather || !still ? 0.06 * Math.min(canvas.width, canvas.height) : 0;
    const x = Math.max(0, Math.floor(Math.min(...spots.map((spot) => spot.x)) - reach + 0.01));
    const y = Math.max(0, Math.floor(Math.min(...spots.map((spot) => spot.y)) - reach + 0.01));
    const w = Math.min(canvas.width, Math.ceil(Math.max(...spots.map((spot) => spot.x)) + reach - 0.01)) - x;
    const h = Math.min(canvas.height, Math.ceil(Math.max(...spots.map((spot) => spot.y)) + reach - 0.01)) - y;
    if (w < 1 || h < 1) return;

    function picture(which, name) {
      const { mask: own, blend, ...clip } = which.clip;
      const full = sheet('full', canvas.width, canvas.height);
      full.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      layer({ ...which, clip: { ...clip, ...(!mask && own && { mask: own }) } }, full);
      const part = sheet(name, w, h);
      part.drawImage(full.canvas, -x, -y);
      return part;
    }

    let result;
    if (transitionKinds[kind].overlap) {
      const [from, to] = [picture(left, 'from'), picture(right, 'to')];
      result = sheet('result', w, h);
      paintApart(result, from.canvas, to.canvas, kind, progress, w, h);
      result.setTransform(1, 0, 0, 1, 0, 0);
      result.filter = 'none';
    } else {
      result = picture(entry, 'from');
      result.globalAlpha = 1 - Math.abs(progress * 2 - 1);
      result.globalCompositeOperation = 'source-atop';
      result.fillStyle = kind === 'white' ? '#fff' : '#000';
      result.fillRect(0, 0, w, h);
    }
    if (mask) {
      const { g } = one;
      result.globalAlpha = 1;
      result.globalCompositeOperation = mask.invert ? 'destination-out' : 'destination-in';
      const soft = mask.feather * 0.15 * Math.min(g.w, g.h) * view.zoom * canvas.height / height;
      if (soft > 0.05) result.filter = `blur(${soft}px)`;
      result.setTransform(new DOMMatrix([1, 0, 0, 1, -x, -y]).multiply(base));
      result.translate(g.x, g.y);
      result.rotate(g.angle);
      result.translate(mask.x * g.w, mask.y * g.h);
      result.rotate(mask.angle * Math.PI / 180);
      result.fillStyle = '#000';
      maskPath(result, mask, g.w, g.h);
      result.fill();
    }
    context.save();
    context.resetTransform();
    context.globalAlpha = 1;
    context.globalCompositeOperation = (progress < 0.5 ? left : right).clip.blend ?? 'source-over';
    context.drawImage(result.canvas, x, y);
    context.restore();
  };
}
