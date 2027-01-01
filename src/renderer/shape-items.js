// Shapes that are drawn from their settings: lines, arrows, boxes, marks, a spotlight, a magnifier. Each one is an item of a title
// row with a `shape`, and gets its place, turn, keyframes and animations from there like any other text.
// Sizes are in hundredths of the short side of the picture at size 100, measured from the middle of the item, so a shape looks the
// same at every size of the picture. `shapeParts` gives plain outlines: the preview shows them as SVG and the export draws them.
import { hexColor } from './text-looks.js';

const bounded = (value, low, high, usual) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : usual;
const rounded = (value, digits = 2) => Number(value.toFixed(digits));
const share = (value) => Math.max(0, Math.min(1, value));

// The settings that a kind of shape has, with their usual values. A setting that is not in the list of a kind is left out.
const usualDraw = { in: 0.5, out: 0 };
export const shapeKinds = Object.freeze({
  arrow: { name: 'Arrow', usual: { from: { x: -18, y: 12 }, to: { x: 18, y: -12 }, bend: 0, line: '#ff3b3f', width: 2.4, dash: 0, head: 100, heads: 'one', draw: usualDraw } },
  line: { name: 'Line', usual: { from: { x: -20, y: 0 }, to: { x: 20, y: 0 }, bend: 0, line: '#ffd83d', width: 1.6, dash: 0, draw: usualDraw } },
  box: { name: 'Rectangle', usual: { wide: 40, high: 24, round: 20, fill: '#3f8cff', line: null, width: 1.2, dash: 0, draw: usualDraw } },
  ellipse: { name: 'Ellipse', usual: { wide: 36, high: 36, fill: null, line: '#ff3b3f', width: 1.6, dash: 0, draw: usualDraw } },
  frame: { name: 'Frame', usual: { wide: 50, high: 34, round: 12, line: '#ffd83d', width: 1.4, dash: 0, draw: usualDraw } },
  marker: { name: 'Marker', usual: { wide: 30, high: 7, fill: '#ffe600', side: 'left', draw: usualDraw } },
  step: { name: 'Numbered step', words: true, usual: { number: 1, fill: '#ff3b3f', back: '#ffffff', line: null, width: 0.8, round: 100, draw: { in: 0.35, out: 0 } } },
  callout: { name: 'Speech bubble', words: true, usual: { to: { x: 16, y: 20 }, round: 35, fill: '#ffffff', line: '#17131f', width: 0.7, draw: { in: 0.35, out: 0 } } },
  spotlight: { name: 'Spotlight', usual: { form: 'ellipse', wide: 44, high: 44, round: 20, dim: 70, soft: 25, fill: '#000000', draw: usualDraw } },
  magnifier: { name: 'Magnifier', usual: { form: 'ellipse', wide: 38, high: 38, round: 20, zoom: 2, line: '#ffffff', width: 1.2, draw: { in: 0.35, out: 0 } } },
  click: { name: 'Click ring', usual: { wide: 22, line: '#ffd83d', width: 1.4, pace: 0.8 } }
});
export const shapeNumbers = Object.freeze({ wide: [1, 300], high: [1, 300], round: [0, 100], width: [0.1, 20], dash: [0, 8], bend: [-100, 100], head: [30, 400],
  number: [0, 999], dim: [5, 100], soft: [0, 100], zoom: [1.1, 8], pace: [0.2, 5] });
const placeLimit = 400;
export const drawLimit = 10;
export const headKinds = Object.freeze({ one: 'One', both: 'Both' });
export const shapeForms = Object.freeze({ ellipse: 'Round', box: 'Box' });
export const shapeSides = Object.freeze({ left: 'Left', right: 'Right' });
const choices = { heads: headKinds, form: shapeForms, side: shapeSides };

// Only what a kind of shape has, inside its limits, and usual values are left out.
export function cleanShape(shape) {
  if (!shape || !Object.hasOwn(shapeKinds, shape.kind ?? '')) return undefined;
  const { usual } = shapeKinds[shape.kind];
  const result = { kind: shape.kind };
  for (const [name, own] of Object.entries(usual)) {
    const value = shape[name];
    if (value === undefined) continue;
    let clean;
    if (name === 'from' || name === 'to') clean = Object.fromEntries(['x', 'y'].map((axis) => [axis, rounded(bounded(value?.[axis], -placeLimit, placeLimit, own[axis]))]));
    else if (name === 'draw') clean = Object.fromEntries(['in', 'out'].map((way) => [way, rounded(bounded(value?.[way], 0, drawLimit, own[way]))]));
    else if (choices[name]) clean = Object.hasOwn(choices[name], value) ? value : own;
    else if (shapeNumbers[name]) clean = name === 'number' ? Math.round(bounded(value, ...shapeNumbers[name], own)) : rounded(bounded(value, ...shapeNumbers[name], own));
    // Without a fill or a line. One of them always stays, or there would be nothing to see.
    else clean = value === null && ['box', 'ellipse', 'step', 'callout'].includes(shape.kind) && ['fill', 'line', 'back'].includes(name) ? null : hexColor(value) ?? own;
    if (JSON.stringify(clean) !== JSON.stringify(own)) result[name] = clean;
  }
  const whole = { ...usual, ...result };
  if (whole.fill === null && whole.line === null) result[usual.line ? 'line' : 'fill'] = usual.line ?? usual.fill;
  return result;
}
export const wholeShape = (shape) => ({ ...shapeKinds[shape.kind].usual, ...shape });
export const hasWords = (shape) => Boolean(shape && shapeKinds[shape.kind].words);
// The name of a text or a shape in the timeline and in messages.
export const titleName = ({ text, shape }) => text || (shape ? shapeKinds[shape.kind].name : '');

// How much of the shape is drawn: `from` and `to` go along its outline from 0 to 1.
export function drawnPart({ kind, draw, pace }, elapsed, length) {
  if (kind === 'click') return { from: 0, to: 1, turn: elapsed / pace % 1 };
  const come = Math.min(draw.in, length);
  const go = Math.min(draw.out, length - come);
  return { from: go ? share((elapsed - (length - go)) / go) : 0, to: come ? share(elapsed / come) : 1 };
}

// Outlines are many short lines, close enough together that no corner shows in a 4K picture.
const arc = (x, y, rx, ry, from, to) => {
  const steps = Math.max(2, Math.ceil(Math.abs(to - from) / (Math.PI / 90)));
  return Array.from({ length: steps + 1 }, (_, index) => { const angle = from + (to - from) * index / steps; return [x + Math.cos(angle) * rx, y + Math.sin(angle) * ry]; });
};
const ellipse = (rx, ry) => arc(0, 0, rx, ry, -Math.PI / 2, Math.PI * 1.5).slice(0, -1);
function box(wide, high, round, [x, y] = [0, 0]) {
  const [w, h] = [wide / 2, high / 2];
  const r = Math.min(w, h) * round / 100;
  if (!r) return [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]];
  const turn = Math.PI / 2;
  return [arc(x + w - r, y - h + r, r, r, -turn, 0), arc(x + w - r, y + h - r, r, r, 0, turn), arc(x - w + r, y + h - r, r, r, turn, 2 * turn), arc(x - w + r, y - h + r, r, r, 2 * turn, 3 * turn)].flat();
}
const outlineOf = ({ form, wide, high, round }) => form === 'ellipse' ? ellipse(wide / 2, high / 2) : box(wide, high, round);

const lengthOf = (points) => points.reduce((sum, [x, y], index) => index ? sum + Math.hypot(x - points[index - 1][0], y - points[index - 1][1]) : 0, 0);
// The stretch of a line between two lengths along it.
function stretch(points, from, to) {
  const result = [];
  let at = 0;
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index - 1], points[index]];
    const step = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!step) continue;
    const on = (length) => { const part = (length - at) / step; return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]; };
    if (at + step > from && at < to) {
      if (!result.length) result.push(on(Math.max(from, at)));
      result.push(on(Math.min(to, at + step)));
    }
    at += step;
  }
  return result;
}
const trace = (points, closed) => points.length ? `M${points.map(([x, y]) => `${rounded(x, 3)} ${rounded(y, 3)}`).join('L')}${closed ? 'Z' : ''}` : '';
const turned = (points, angle, [x, y]) => points.map(([a, b]) => [x + a * Math.cos(angle) - b * Math.sin(angle), y + a * Math.sin(angle) + b * Math.cos(angle)]);
const grown = (points, size, [x, y] = [0, 0]) => points.map(([a, b]) => [x + (a - x) * size, y + (b - y) * size]);

// The way of a line or an arrow. A bend pushes its middle to the side.
export function wayOf({ from, to, bend = 0 }) {
  if (!bend) return [[from.x, from.y], [to.x, to.y]];
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  // The point that pulls the curve lies twice as far out as the curve itself gets.
  const [px, py] = [(from.x + to.x) / 2 + dy * bend / 100, (from.y + to.y) / 2 - dx * bend / 100];
  return Array.from({ length: 65 }, (_, index) => {
    const [a, b] = [1 - index / 64, index / 64];
    return [a * a * from.x + 2 * a * b * px + b * b * to.x, a * a * from.y + 2 * a * b * py + b * b * to.y];
  });
}

export const lineLength = ({ from, to }) => Math.hypot(to.x - from.x, to.y - from.y);

export function resizeLine(shape, length) {
  const { from, to } = wholeShape(shape);
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const current = Math.hypot(dx, dy);
  const [ux, uy] = current ? [dx / current, dy / current] : [1, 0];
  const half = length / 2;
  const [x, y] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
  return { ...shape, from: { x: x - ux * half, y: y - uy * half }, to: { x: x + ux * half, y: y + uy * half } };
}

// A dashed line starts and ends with a whole dash, and keeps its dashes in place while it is drawn.
function dashes({ dash, width }, length, closed) {
  if (!dash) return {};
  const period = (dash + 1.6 + dash * 0.3) * width;
  const count = Math.max(1, Math.round(closed ? length / period : (length - dash * width) / period));
  const fit = closed ? length / count : Math.max(period * 0.5, (length - dash * width) / count);
  return { dash: [rounded(Math.min(dash * width, fit * 0.8), 3), rounded(fit - Math.min(dash * width, fit * 0.8), 3)] };
}
function stroke(points, shape, { from, to }, closed) {
  const whole = closed ? [...points, points[0]] : points;
  const length = lengthOf(whole);
  if (to <= from || !length) return undefined;
  const all = from === 0 && to === 1;
  return { d: trace(all ? points : stretch(whole, from * length, to * length), closed && all), stroke: shape.line, width: shape.width, ...dashes(shape, length, closed), ...(from && shape.dash && { offset: rounded(from * length, 3) }) };
}

function lineParts(shape, { from, to }) {
  const way = wayOf(shape);
  const length = lengthOf(way);
  const [start, end] = [from * length, to * length];
  if (end <= start) return [];
  const whole = { ...dashes(shape, length), ...(start && shape.dash && { offset: rounded(start, 3) }) };
  const line = (a, b) => ({ d: trace(stretch(way, a, b)), stroke: shape.line, width: shape.width, ...whole });
  if (shape.kind === 'line') return [line(start, end)];
  // A head never gets longer than what is drawn so far. The line ends inside of it, so its tip stays sharp.
  const both = shape.heads === 'both';
  const size = Math.min(shape.width * 4.2 * shape.head / 100, (end - start) * (both ? 0.48 : 0.98));
  const edge = Math.min(shape.width * 0.35, size * 0.1);
  const head = (tip, back) => {
    const angle = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
    return { d: trace(turned([[-edge, 0], [-size + edge, size * 0.5 - edge], [-size * 0.78, 0], [-size + edge, -size * 0.5 + edge]], angle, tip), true), fill: shape.line, stroke: shape.line, width: rounded(edge * 2, 3) };
  };
  const at = (place) => stretch(way, 0, Math.max(place, 1e-6)).at(-1);
  const body = [start + (both ? size * 0.7 : 0), end - size * 0.7];
  return [...(body[1] > body[0] ? [line(...body)] : []), head(at(end), at(end - size * 0.8)), ...(both ? [head(at(start), at(start + size * 0.8))] : [])];
}

// A bubble around its words, with a tip that points at something. The tip is part of the outline, so a line goes around both.
function bubbleOutline({ round, to }, wide, high) {
  const body = box(wide, high, round);
  const [w, h] = [wide / 2, high / 2];
  if (Math.abs(to.x) < w && Math.abs(to.y) < h) return body;
  const angle = Math.atan2(to.y / h, to.x / w);
  // The place of the outline that looks at the tip is opened, as wide as fits.
  const closed = [...body, body[0]];
  const length = lengthOf(closed);
  let [best, at, near] = [Infinity, 0, 0];
  for (const [index, [x, y]] of closed.entries()) if (index) {
    const [a, b] = closed[index - 1];
    const step = Math.hypot(x - a, y - b);
    for (let part = 0; part < 1; part += Math.min(1, 0.5 / Math.max(step, 0.5))) {
      const [px, py] = [a + (x - a) * part, b + (y - b) * part];
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(py / h, px / w) - angle), Math.cos(Math.atan2(py / h, px / w) - angle)));
      if (off < best) [best, near] = [off, at + step * part];
    }
    at += step;
  }
  const half = Math.min(wide, high) * 0.24;
  const twice = [...closed, ...closed.slice(1)];
  const start = near + half;
  return [...stretch(twice, start, start + length - 2 * half), [to.x, to.y]];
}

const edgesOf = (points) => points.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);
const wider = ([a, b, c, d], by) => [a - by, b - by, c + by, d + by];
const smooth = (part) => 1 - (1 - part) ** 3;

// Everything there is to draw of a shape. `words` is the room of its words, `em` their size and `scale` the size of the item.
// { parts: [{ d, fill, stroke, width, dash, offset, blur, opacity }], hit, bounds, words: how much of the words is there, lens }
export function shapeParts(item, { from = 0, to = 1, turn = 0 } = {}, { words, em = 6, rightward = true, scale = 1 } = {}) {
  const shape = wholeShape(item);
  const part = { from, to };
  const { kind } = shape;
  // What grows as a whole comes and goes in the same way.
  const there = smooth(to * (1 - from));
  if (kind === 'line' || kind === 'arrow') {
    const way = wayOf(shape);
    const reach = kind === 'arrow' ? Math.max(shape.width / 2, shape.width * 2.1 * shape.head / 100) : shape.width / 2;
    return { parts: lineParts(shape, part), hit: { d: trace(way), width: Math.max(shape.width, 3) }, bounds: wider(edgesOf(way), reach) };
  }
  if (kind === 'click') {
    const ring = (at) => ({ d: trace(ellipse(shape.wide / 2 * (0.2 + 0.8 * smooth(at)), shape.wide / 2 * (0.2 + 0.8 * smooth(at))), true), stroke: shape.line, width: rounded(shape.width * (1 - at * 0.6), 3), opacity: rounded(Math.min(1, (1 - at) * 1.6), 3) });
    const size = shape.wide / 2;
    return { parts: [ring(turn), ...(turn > 0.25 ? [ring(turn - 0.25)] : [])], hit: { d: trace(ellipse(size, size), true) }, bounds: wider([-size, -size, size, size], shape.width / 2) };
  }
  if (kind === 'marker') {
    // The ends lean a little, like those of a pen. It starts at the side where the reading starts.
    const [w, h, lean] = [shape.wide / 2, shape.high / 2, shape.high * 0.12];
    const [a, b] = shape.side === 'right' ? [w - shape.wide * to, w - shape.wide * from] : [-w + shape.wide * from, -w + shape.wide * to];
    const points = (x0, x1) => [[x0 + lean, -h], [x1 + lean, -h * 0.94], [x1 - lean, h], [x0 - lean, h * 0.94]];
    return { parts: b > a ? [{ d: trace(points(a, b), true), fill: shape.fill }] : [], hit: { d: trace(points(-w, w), true) }, bounds: [-w - lean, -h, w + lean, h] };
  }
  if (kind === 'spotlight' || kind === 'magnifier') {
    const size = kind === 'spotlight' ? 1 + 0.6 * (1 - there) : there;
    const outline = grown(outlineOf(shape), Math.max(size, 0.001));
    const bounds = [-shape.wide / 2, -shape.high / 2, shape.wide / 2, shape.high / 2];
    const hit = { d: trace(outlineOf(shape), true) };
    if (kind === 'magnifier') return { lens: { d: trace(outline, true), wide: shape.wide, high: shape.high, zoom: 1 + (shape.zoom - 1) * there }, hit, bounds: wider(bounds, shape.width / 2),
      parts: there ? [{ d: trace(outline, true), stroke: shape.line, width: rounded(shape.width * there, 3) }] : [] };
    // Dark far beyond every edge of the picture, wherever the light is.
    const far = 1000 / scale;
    return { parts: there ? [{ d: `M${-far} ${-far}H${far}V${far}H${-far}Z${trace(outline.toReversed(), true)}`, fill: shape.fill, opacity: rounded(shape.dim / 100 * there, 3), ...(shape.soft && { blur: rounded(Math.min(shape.wide, shape.high) * shape.soft / 400, 3) }) }] : [], hit, bounds, plain: true };
  }
  if (kind === 'step' || kind === 'callout') {
    const { w = 0, h = 0 } = words ?? {};
    const pad = shape.kind === 'step' ? [em * 0.3, em * 0.3] : [em * 0.75, em * 0.5];
    const [wide, high] = [w + 2 * pad[0], h + 2 * pad[1]];
    const late = share((to - 0.4) / 0.6) * (1 - from);
    if (kind === 'callout') {
      const outline = bubbleOutline(shape, wide, high);
      const points = grown(outline, Math.max(there, 0.001), [shape.to.x, shape.to.y]);
      return { words: late, hit: { d: trace(outline, true) }, bounds: wider(edgesOf(box(wide, high, 0)), shape.line ? shape.width / 2 : 0), area: wider(edgesOf(outline), shape.width),
        parts: there ? [{ d: trace(points, true), ...(shape.fill && { fill: shape.fill }), ...(shape.line && { stroke: shape.line, width: shape.width }) }] : [] };
    }
    // The number stands in a disc at the side where the reading starts, and the words come out of it.
    const disc = Math.min(high, em * 1.9) / 2;
    const side = rightward ? 1 : -1;
    const middle = -side * (w / 2 - disc);
    // With several lines of words the corners stay as round as with one.
    const whole = box(wide, high, Math.min(shape.round, em * 250 / Math.min(wide, high)));
    const more = w > disc * 2 + 0.01;
    const back = shape.back && more && late ? [{ d: trace(whole.map(([x, y]) => [side > 0 ? Math.min(x, -wide / 2 + high + (wide - high) * late) : Math.max(x, wide / 2 - high - (wide - high) * late), y]), true), fill: shape.back, own: true, ...(shape.line && { stroke: shape.line, width: shape.width }) }] : [];
    const circle = arc(middle, 0, disc, disc, 0, Math.PI * 2).slice(0, -1);
    return { words: late, hit: { d: trace(whole, true) }, bounds: wider(edgesOf(whole), shape.line ? shape.width / 2 : 0),
      parts: there ? [...back, { d: trace(grown(circle, there, [middle, 0]), true), ...(shape.fill && { fill: shape.fill }), ...(shape.line && !(shape.back && more) && { stroke: shape.line, width: shape.width }) }] : [] };
  }
  // A rectangle, an ellipse or a frame: the line runs around, and the fill gets stronger meanwhile.
  const points = kind === 'ellipse' ? ellipse(shape.wide / 2, shape.high / 2) : box(shape.wide, shape.high, shape.round);
  const line = shape.line && stroke(points, shape, part, true);
  const strength = to * (1 - from);
  const d = trace(points, true);
  return { parts: [...(shape.fill && strength ? [{ d, fill: shape.fill, ...(strength < 1 && { opacity: rounded(strength, 3) }) }] : []), ...(line ? [line] : [])],
    hit: { d, ...(!shape.fill && { width: Math.max(shape.width, 3) }) }, bounds: wider(edgesOf(points), shape.line ? shape.width / 2 : 0) };
}

// A gradient over the whole shape: where it starts and ends, and its colors. Angles are those of the gradients of texts.
export function gradientLine([x0, y0, x1, y1], { colors, angle }) {
  const turn = angle * Math.PI / 180;
  const half = (Math.abs((x1 - x0) * Math.sin(turn)) + Math.abs((y1 - y0) * Math.cos(turn))) / 2;
  const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return { line: [x - Math.sin(turn) * half, y + Math.cos(turn) * half, x + Math.sin(turn) * half, y - Math.cos(turn) * half].map((value) => rounded(value, 3)), stops: colors.map((color, index) => [index / (colors.length - 1), color]) };
}
