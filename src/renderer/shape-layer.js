// Puts the outlines of a shape on the page as SVG, for the preview, or on a canvas, for the export. Both get the same outlines.
import { captionStyles, inkOn } from './caption-styles.js';
import { paintLens, picturesUnder, watchPicture } from './magnifier.js';
import { drawnPart, gradientLine, shapeParts, wholeShape } from './shape-items.js';
import { shadeFilter, shadesOf } from './text-looks.js';

const space = 'http://www.w3.org/2000/svg';
const rightToLeft = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const drawnElement = (name, values) => {
  const element = document.createElementNS(space, name);
  for (const [key, value] of Object.entries(values)) if (value !== undefined) element.setAttribute(key, value);
  return element;
};
// The font size of the words in a shape, in the units of the shape.
export const wordSize = (appearance) => captionStyles[appearance.style].size * 100;
export const shapeShades = ({ shadow, glow }) => shadesOf({}, { shadow, glow });

// The words of a shape have no look of their own beyond the style: shadow, glow and gradient belong to the shape.
const plainLooks = new WeakMap();
export const shapeBox = ([left, top, right, bottom], em, [wide, high] = [0, 0]) => ({ x0: wide / 2 + left / em, y0: high / 2 + top / em, x1: wide / 2 + right / em, y1: high / 2 + bottom / em });
export function wordLook(appearance) {
  if (!plainLooks.has(appearance)) {
    const { shadow, glow, gradient, curve, inParts, outParts, loopParts, bubble, opacity, ...plain } = appearance;
    plainLooks.set(appearance, plain);
  }
  return plainLooks.get(appearance);
}
// The number of a step stands before its words, with the same room on every side.
export function stepNumber(item) {
  const { number, fill } = wholeShape(item.shape);
  const span = Object.assign(document.createElement('span'), { className: 'step-number', textContent: number });
  span.style.color = inkOn(fill ?? '#ffffff');
  return span;
}
export const readsRight = (text) => !rightToLeft.test(text);

let gradients = 0;
export function createShapeLayer({ element, motion, ink }) {
  const holder = Object.assign(document.createElement('span'), { className: 'shape-holder' });
  const picture = drawnElement('svg', { class: 'shape-picture' });
  // A size in whole pixels, or the page would move the drawing by a part of a pixel.
  const sheet = drawnElement('g', {});
  picture.append(sheet);
  const bounds = Object.assign(document.createElement('span'), { className: 'caption-bounds' });
  const gradient = `shape-gradient-${++gradients}`;
  holder.append(picture);
  let drawn;
  let lens;
  let last;
  let look;
  let unwatch;

  function paint(item, appearance, elapsed, { angle = 0, grow = 1 } = {}, completeLine = false) {
    if (holder.parentElement !== motion) { motion.prepend(holder); motion.append(bounds); }
    look = appearance;
    const shape = wholeShape(item.shape);
    const part = completeLine ? { from: 0, to: 1 } : drawnPart(shape, elapsed, item.end - item.start);
    const em = wordSize(appearance);
    const box = getComputedStyle(motion);
    const pixels = parseFloat(box.fontSize) || 1;
    // The middle often falls between two pixels. A place in the layout would be rounded there, a transform is not.
    const middle = [box.width, box.height].map((size) => `${(parseFloat(size) || 0) / pixels / 2}em`).join(', ');
    if (holder.style.transform !== `translate(${middle})`) holder.style.transform = `translate(${middle})`;
    const words = { w: ink.offsetWidth / pixels * em, h: ink.offsetHeight / pixels * em };
    const { scale } = appearance.layout;
    const key = JSON.stringify([item.shape, part, words, em, scale, pixels, appearance.gradient, appearance.shadow, appearance.glow, item.text]);
    if (key !== drawn) {
      drawn = key;
      const shown = shapeParts(item.shape, part, { words, em, rightward: readsRight(item.text), scale: scale / 100 });
      last = shown;
      element.style.setProperty('--shape-unit', `calc(${scale / 100} * min(1cqh, 1cqw))`);
      const colors = appearance.gradient && gradientLine(shown.bounds, appearance.gradient);
      const paintOf = (color, own) => color ? colors && !own && !shown.plain ? `url(#${gradient})` : color : 'none';
      const paths = shown.parts.map(({ d, fill, stroke, width, dash, offset, blur, opacity, own }) => {
        // With a fill and a line, a gradient is for the fill.
        const path = drawnElement('path', { d, fill: paintOf(fill, own), stroke: paintOf(stroke, own || Boolean(fill) && fill !== stroke), 'stroke-width': width, 'stroke-dasharray': dash?.join(' '), 'stroke-dashoffset': offset, opacity, 'fill-rule': 'evenodd' });
        if (blur) path.style.filter = `blur(${blur}px)`;
        return path;
      });
      const { hit } = shown;
      sheet.setAttribute('transform', `scale(${pixels / em})`);
      sheet.replaceChildren(...paths, drawnElement('path', { d: hit.d, class: hit.width ? 'shape-hit is-line' : 'shape-hit', 'stroke-width': hit.width }));
      if (colors) {
        const [x1, y1, x2, y2] = colors.line;
        const fill = drawnElement('linearGradient', { id: gradient, gradientUnits: 'userSpaceOnUse', x1, y1, x2, y2 });
        fill.append(...colors.stops.map(([offset, color]) => drawnElement('stop', { offset, 'stop-color': color })));
        sheet.prepend(fill);
      }
      const [left, top, right, bottom] = shown.bounds.map((value) => `calc(${value} * var(--shape-unit))`);
      Object.assign(bounds.style, { left: `calc(50% + ${left})`, top: `calc(50% + ${top})`, width: `calc(${right} - ${left})`, height: `calc(${bottom} - ${top})` });
      ink.style.opacity = shown.words === undefined || shown.words === 1 ? '' : shown.words;
      holder.style.filter = shown.plain ? '' : shadeFilter(shapeShades(appearance));
    }
    if (last.lens) showLens(angle, grow, scale);
    else if (lens) { unwatch(); lens.remove(); lens = undefined; }
  }

  function showLens(angle, grow, scale) {
    if (!lens) {
      lens = Object.assign(document.createElement('canvas'), { className: 'shape-lens' });
      holder.prepend(lens);
      unwatch = watchPicture(() => {
        if (!element.isConnected) { unwatch(); lens = undefined; drawn = undefined; return; }
        lens.redraw();
      });
    }
    lens.redraw = () => {
      const stage = element.closest('.text-stage');
      const all = stage?.getBoundingClientRect();
      if (!all?.width || !last.lens) return;
      const { d, wide, high, zoom } = last.lens;
      const dense = all.width / stage.offsetWidth * devicePixelRatio;
      const unit = scale / 100 * Math.min(stage.offsetWidth, stage.offsetHeight) / 100;
      const [w, h] = [wide, high].map((size) => Math.max(1, Math.ceil(size * unit * dense)));
      if (lens.width !== w || lens.height !== h) Object.assign(lens, { width: w, height: h });
      Object.assign(lens.style, { width: `${w / dense}px`, height: `${h / dense}px` });
      const context = lens.getContext('2d');
      context.resetTransform();
      context.clearRect(0, 0, w, h);
      context.translate(w / 2, h / 2);
      const { left, top } = holder.getBoundingClientRect();
      paintLens(context, picturesUnder(element), { d, unit: unit * dense, x: (left - all.left) / all.width, y: (top - all.top) / all.height,
        wide: all.width * devicePixelRatio / grow, high: all.height * devicePixelRatio / grow, zoom, angle });
    };
    lens.redraw();
  }
  function clear() {
    unwatch?.();
    lens?.remove();
    holder.remove();
    bounds.remove();
    lens = drawn = undefined;
    ink.style.opacity = '';
  }
  // The box around the shape in font sizes, from the corner of what moves.
  function box() {
    const style = getComputedStyle(motion);
    const size = parseFloat(style.fontSize) || 1;
    return shapeBox(last.bounds, wordSize(look), [parseFloat(style.width) / size, parseFloat(style.height) / size]);
  }
  return { paint, clear, box };
}

// The same shape on a canvas. The context starts in the middle of the shape and is turned and enlarged with it.
export function createShapePainter(width, height) {
  let sheet;
  // `alpha`, `blur` (in pixels of the finished picture) and the shadows are for the shape as a whole, so it is drawn beside first.
  return function paintShape(context, shown, { unit, em, appearance, alpha = 1, blur = 0, under }) {
    const shades = shown.plain ? [] : shapeShades(appearance);
    const matrix = context.getTransform();
    const size = Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c));
    const apart = alpha < 1 || blur || shades.length;
    let to = context;
    if (apart) {
      sheet ??= Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
      sheet.resetTransform();
      sheet.clearRect(0, 0, width, height);
      sheet.setTransform(matrix);
      to = sheet;
    }
    to.save();
    if (shown.lens) paintLens(to, [under], { d: shown.lens.d, unit, zoom: shown.lens.zoom / size, angle: Math.atan2(matrix.b, matrix.a), x: matrix.e / width, y: matrix.f / height, wide: width, high: height });
    to.scale(unit, unit);
    const colors = appearance.gradient && !shown.plain && gradientLine(shown.bounds, appearance.gradient);
    let blend;
    if (colors) {
      blend = to.createLinearGradient(...colors.line);
      for (const [at, color] of colors.stops) blend.addColorStop(at, color);
    }
    for (const { d, fill, stroke, width: thick, dash, offset, blur: soft, opacity = 1, own } of shown.parts) {
      const path = new Path2D(d);
      to.globalAlpha = opacity;
      to.filter = soft ? `blur(${soft * unit * size}px)` : 'none';
      if (fill) { to.fillStyle = blend && !own ? blend : fill; to.fill(path, 'evenodd'); }
      if (stroke) {
        Object.assign(to, { strokeStyle: blend && !own && (!fill || fill === stroke) ? blend : stroke, lineWidth: thick, lineCap: 'round', lineJoin: 'round', lineDashOffset: offset ?? 0 });
        to.setLineDash(dash ?? []);
        to.stroke(path);
      }
    }
    to.restore();
    if (!apart) return;
    context.save();
    context.resetTransform();
    context.globalAlpha = alpha;
    const angle = Math.atan2(matrix.b, matrix.a);
    // The shadow turns with the shape, as it does on the page.
    const turned = shades.map(([x, y, soft, color]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), soft, color]);
    context.filter = [shadeFilter(turned, em * size, 'px'), ...(blur ? [`blur(${blur}px)`] : [])].filter(Boolean).join(' ') || 'none';
    // Only the part of the picture that the shape can reach.
    const [x0, y0, x1, y1] = shown.plain ? [-1e5, -1e5, 1e5, 1e5] : (shown.area ?? shown.bounds).map((value) => value * unit);
    const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => matrix.transformPoint({ x, y }));
    const room = 4;
    const left = Math.max(0, Math.floor(Math.min(...corners.map(({ x }) => x)) - room));
    const top = Math.max(0, Math.floor(Math.min(...corners.map(({ y }) => y)) - room));
    const right = Math.min(width, Math.ceil(Math.max(...corners.map(({ x }) => x)) + room));
    const bottom = Math.min(height, Math.ceil(Math.max(...corners.map(({ y }) => y)) + room));
    if (right > left && bottom > top) context.drawImage(sheet.canvas, left, top, right - left, bottom - top, left, top, right - left, bottom - top);
    context.restore();
  };
}

// A small still picture of a shape for the library. Words are shown as a line of text.
export function shapeThumb({ figure, look, text }) {
  const em = 6;
  const words = { w: text ? text.length * em * 0.62 + (figure.kind === 'step' ? em * 2.4 : 0) : em * 1.9, h: em * 1.9 };
  const { parts, bounds, area } = shapeParts(figure, { turn: 0.55 }, { words, em, rightward: readsRight(text), scale: 40 });
  const dimmed = figure.kind === 'spotlight';
  const edge = dimmed ? 10 : 3;
  const [x0, y0, x1, y1] = (area ?? bounds).map((value, index) => value + (index < 2 ? -edge : edge));
  const svg = drawnElement('svg', { viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`, class: `shape-thumb${dimmed ? ' is-light' : ''}` });
  const colors = look.gradient && gradientLine(bounds, look.gradient);
  const id = `shape-gradient-${++gradients}`;
  if (colors) {
    const [ax, ay, bx, by] = colors.line;
    const fill = drawnElement('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: ax, y1: ay, x2: bx, y2: by });
    fill.append(...colors.stops.map(([offset, color]) => drawnElement('stop', { offset, 'stop-color': color })));
    svg.append(fill);
  }
  const holder = drawnElement('g', { opacity: look.opacity });
  holder.append(...parts.map(({ d, fill, stroke, width, dash, opacity }) => drawnElement('path', { d, fill: fill ? colors ? `url(#${id})` : fill : 'none', stroke: stroke ?? 'none', 'stroke-width': width, 'stroke-dasharray': dash?.join(' '), opacity, 'fill-rule': 'evenodd', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
  svg.append(holder);
  const say = (content, x, color) => { const label = drawnElement('text', { x, y: em * 0.34, fill: color, 'font-size': em, 'font-weight': 800, 'text-anchor': 'middle' }); label.textContent = content; svg.append(label); };
  if (figure.kind === 'step') {
    const side = readsRight(text) ? 1 : -1;
    const disc = -side * (words.w / 2 - em * 0.95);
    say('1', disc, inkOn(wholeShape(figure).fill));
    say(text, side * em * 1.1, look.color);
  } else if (text) say(text, 0, look.color);
  if (figure.kind === 'magnifier') say('+', 0, '#ffffff');
  return svg;
}
