// Fills the area of a mask. The preview, the export and the pictures between two clips all use this.
import { maskPath } from './mask-path.js';

const sheets = {};
// The finished masks of the last pictures. Most masks stand still while the video under them moves.
const ready = [];
function sheet(name, w, h) {
  const context = sheets[name] ??= document.createElement('canvas').getContext('2d');
  if (context.canvas.width !== w || context.canvas.height !== h) Object.assign(context.canvas, { width: w, height: h });
  else context.reset();
  return context;
}

// The letters fill the box of the mask without being stretched.
function words(context, { text, font = 'Arial', width, height }, w, h, stroke) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 8);
  if (!lines.length) return;
  const size = 200;
  context.font = `800 ${size}px "${font.replaceAll('"', '')}", Arial, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.direction = /^[^a-z]*[\u0590-\u08ff]/i.test(text) ? 'rtl' : 'ltr';
  const all = lines.map((line) => context.measureText(line));
  const step = size * 1.12;
  const across = Math.max(...all.map(({ actualBoundingBoxLeft: left, actualBoundingBoxRight: right }) => Math.max(1, left + right)));
  const [up, down] = [all[0].actualBoundingBoxAscent, all.at(-1).actualBoundingBoxDescent];
  const tall = Math.max(1, up + down + step * (lines.length - 1));
  const scale = Math.min(width * w / across, height * h / tall);
  context.scale(scale, scale);
  if (stroke) Object.assign(context, { lineWidth: stroke / scale, lineJoin: 'round' });
  for (const [index, line] of lines.entries()) {
    const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = all[index];
    const [x, y] = [(left - right) / 2, up - tall / 2 + index * step];
    context.fillText(line, x, y);
    if (stroke) context.strokeText(line, x, y);
  }
}

// Letters are thin, so they grow and shrink less.
const growOf = (mask, w, h) => (mask.grow ?? 0) * (mask.shape === 'words' ? 0.025 : 0.12) * Math.min(w, h);

// `unit` is how many points of the canvas one point of the picture takes.
function one(target, mask, w, h, unit) {
  const least = Math.min(w, h);
  const soft = mask.feather * 0.15 * least * unit;
  const grow = growOf(mask, w, h);
  const room = soft > 0.05 ? Math.ceil(soft * 3) : 0;
  const { width, height } = target.canvas;
  const shape = sheet('shape', width + 2 * room, height + 2 * room);
  shape.setTransform(new DOMMatrix([1, 0, 0, 1, room, room]).multiply(target.getTransform()));
  shape.translate(mask.x * w, mask.y * h);
  shape.rotate(mask.angle * Math.PI / 180);
  if (mask.shape === 'words') words(shape, mask, w, h, Math.max(0, 2 * grow));
  else {
    maskPath(shape, mask, w, h);
    shape.fill();
    if (grow < 0) shape.globalCompositeOperation = 'destination-out';
    if (grow) { Object.assign(shape, { lineWidth: 2 * Math.abs(grow), lineJoin: 'round' }); shape.stroke(); }
  }
  let result = shape;
  if (grow < 0 && mask.shape === 'words') {
    // Joined letters lie on each other, so a line along each of them would cut them apart. What stays is inside wherever they are pushed to.
    result = sheet('smaller', shape.canvas.width, shape.canvas.height);
    result.drawImage(shape.canvas, 0, 0);
    result.globalCompositeOperation = 'destination-in';
    const steps = 16;
    for (let step = 0; step < steps; step++) result.drawImage(shape.canvas, Math.cos(step / steps * Math.PI * 2) * -grow * unit, Math.sin(step / steps * Math.PI * 2) * -grow * unit);
  }
  return { canvas: result.canvas, room, soft };
}

// Fills the area of the mask with the color, the opacity and the way of mixing the context has. The middle of the picture of w by h is
// at 0, 0. What `invert` of a single mask means is left to the caller, a list of masks has it worked in.
export function fillMask(context, mask, w, h, unit) {
  if (!mask.list) {
    context.save();
    const soft = mask.feather * 0.15 * Math.min(w, h) * unit;
    if (soft > 0.05) context.filter = `blur(${soft}px)`;
    context.translate(mask.x * w, mask.y * h);
    context.rotate(mask.angle * Math.PI / 180);
    maskPath(context, mask, w, h);
    context.fill();
    context.restore();
    return;
  }
  const { width, height } = context.canvas;
  const spot = context.getTransform();
  const key = JSON.stringify([width, height, w, h, unit, spot.a, spot.b, spot.c, spot.d, spot.e, spot.f, mask.list.map(({ follow, ...one }) => one), document.fonts.status]);
  let kept = ready.find((one) => one.key === key);
  if (!kept) {
    kept = ready.length < 4 ? { canvas: document.createElement('canvas') } : ready.shift();
    kept.key = key;
    ready.push(kept);
    join(kept.canvas, context, mask, w, h, unit);
  }
  context.save();
  context.resetTransform();
  context.filter = 'none';
  context.drawImage(kept.canvas, 0, 0);
  context.restore();
}

function join(canvas, context, mask, w, h, unit) {
  const { width, height } = context.canvas;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const sum = canvas.getContext('2d');
  sum.reset();
  for (const [index, part] of mask.list.entries()) {
    sum.setTransform(context.getTransform());
    if (!part.invert && !part.grow && part.shape !== 'words' && (part.join !== 'subtract' || index)) {
      sum.globalCompositeOperation = part.join === 'subtract' ? 'destination-out' : part.join === 'both' && index ? 'destination-in' : 'source-over';
      fillMask(sum, part, w, h, unit);
      sum.globalCompositeOperation = 'source-over';
      continue;
    }
    let { canvas, room, soft } = one(sum, part, w, h, unit);
    sum.resetTransform();
    if (part.invert) {
      const turned = sheet('turned', width, height);
      turned.fillRect(0, 0, width, height);
      turned.globalCompositeOperation = 'destination-out';
      if (soft > 0.05) turned.filter = `blur(${soft}px)`;
      turned.drawImage(canvas, -room, -room);
      [canvas, room, soft] = [turned.canvas, 0, 0];
    }
    if (!index && part.join === 'subtract') sum.fillRect(0, 0, width, height);
    sum.globalCompositeOperation = part.join === 'subtract' ? 'destination-out' : part.join === 'both' && index ? 'destination-in' : 'source-over';
    if (soft > 0.05) sum.filter = `blur(${soft}px)`;
    sum.drawImage(canvas, -room, -room);
    sum.filter = 'none';
    sum.globalCompositeOperation = 'source-over';
  }
}
