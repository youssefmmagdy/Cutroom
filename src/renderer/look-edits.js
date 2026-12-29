// What the AI can change about the look of texts beyond their style, and about drawn shapes, in plain names. Wrong values are told
// in words, so it can correct them.
import { cleanShape, shapeKinds, shapeNumbers, headKinds, shapeForms, shapeSides, wholeShape } from './shape-items.js';
import { readyShapes } from './shape-ready.js';
import { cleanTextLooks, curveLimits, hexColor, lineLimits, partKinds, partOrders, textAligns, usualGlow, usualGradient, usualParts, usualShadow, wrapLimits } from './text-looks.js';

function fail(message) { throw new Error(message); }
const listed = (object) => Object.keys(object).join(', ');
function known(fields, object, where) {
  if (typeof object !== 'object' || Array.isArray(object)) fail(`${where} must be an object with ${fields.join(', ')}.`);
  for (const key of Object.keys(object)) if (!fields.includes(key)) fail(`${where} has no field "${key}". It takes: ${fields.join(', ')}.`);
}
function number(value, name, low, high) {
  if (!Number.isFinite(value) || value < low || value > high) fail(`${name} must be a number from ${low} to ${high}.`);
}
const color = (value, name) => { if (!hexColor(value)) fail(`${name} must look like #ffc83d.`); };
const oneOf = (value, choices, name) => { if (!Object.hasOwn(choices, value ?? '')) fail(`${name} must be one of ${listed(choices)}.`); };

// `all` keeps a text whole when its movement would divide it by itself.
const partWays = { ...partKinds, all: 'As one' };
const partNames = { in_parts: 'inParts', out_parts: 'outParts', repeat_parts: 'loopParts' };
export const lookMore = ['shadow', 'glow', 'gradient', 'align', 'line_spacing', 'wrap_width', 'curve', ...Object.keys(partNames)];

// The fields of a look as the app keeps them. null takes one away.
export function readMore(look, base = {}) {
  const result = {};
  for (const [name, usual] of Object.entries({ shadow: usualShadow, glow: usualGlow, gradient: usualGradient })) {
    if (look[name] === undefined) continue;
    if (look[name] === null) { result[name] = undefined; continue; }
    known(Object.keys(usual), look[name], `look.${name}`);
    const next = { ...usual, ...base[name], ...look[name] };
    if (next.color !== undefined) color(next.color, `look.${name}.color`);
    if (name === 'gradient' && (!Array.isArray(next.colors) || next.colors.length < 2 || next.colors.length > 3 || !next.colors.every(hexColor))) fail('look.gradient.colors must be 2 or 3 colors such as #ffc83d.');
    for (const [key, high] of [['distance', 1], ['softness', 1], ['strength', 1], ['size', 1.5]]) if (next[key] !== undefined) number(next[key], `look.${name}.${key}`, 0, high);
    if (next.angle !== undefined) number(next.angle, `look.${name}.angle`, -720, 720);
    result[name] = next;
  }
  if (look.align !== undefined) { if (look.align !== null) oneOf(look.align, textAligns, 'look.align'); result.align = look.align ?? undefined; }
  if (look.line_spacing !== undefined) { if (look.line_spacing !== null) number(look.line_spacing, 'look.line_spacing', ...lineLimits); result.line = look.line_spacing ?? undefined; }
  if (look.curve !== undefined) { if (look.curve !== null) number(look.curve, 'look.curve', ...curveLimits); result.curve = look.curve ?? undefined; }
  if (look.wrap_width != null) number(look.wrap_width, 'look.wrap_width', ...wrapLimits);
  for (const [name, field] of Object.entries(partNames)) {
    if (look[name] === undefined) continue;
    if (look[name] === null) { result[field] = undefined; continue; }
    const { by, seconds, overlap, order } = look[name];
    known(name === 'repeat_parts' ? ['by', 'overlap', 'order'] : ['by', 'seconds', 'overlap', 'order'], look[name], `look.${name}`);
    if (by != null) oneOf(by, partWays, `look.${name}.by`);
    if (order !== undefined) oneOf(order, partOrders, `look.${name}.order`);
    if (seconds !== undefined) number(seconds, `look.${name}.seconds`, 0.1, 10);
    if (overlap !== undefined) number(overlap, `look.${name}.overlap`, 0, 0.95);
    const next = { ...base[field], ...(by !== undefined && { by: by ?? undefined }), ...(seconds !== undefined && { time: seconds }), ...(overlap !== undefined && { overlap }), ...(order !== undefined && { order }) };
    result[field] = { ...(next.by && next.by !== 'all' && name !== 'repeat_parts' && { time: usualParts.time }), ...next };
  }
  return result;
}
export const readWidth = (look) => look.wrap_width === undefined ? {} : { width: look.wrap_width ?? undefined };

export function writeMore(appearance) {
  const { shadow, glow, gradient, align, line, curve, inParts, outParts, loopParts } = cleanTextLooks(appearance);
  const parts = Object.fromEntries(Object.entries(partNames).map(([name, field]) => [name, { inParts, outParts, loopParts }[field]]).filter(([, part]) => part)
    .map(([name, { time, ...part }]) => [name, { ...part, ...(time !== undefined && { seconds: time }) }]));
  return { ...(shadow && { shadow }), ...(glow && { glow }), ...(gradient && { gradient }), ...(align && { align }), ...(line && { line_spacing: line }), ...(curve && { curve }),
    ...(appearance.layout.width && { wrap_width: appearance.layout.width }), ...parts };
}
export const writtenByMore = ['shadow', 'glow', 'gradient', 'align', 'line', 'curve', 'inParts', 'outParts', 'loopParts'];

export const readyShape = (name) => readyShapes.find(({ id }) => id === `drawn-${name}`);
export const shapeCatalog = () => ({ ready: Object.fromEntries(readyShapes.map(({ id, name }) => [id.slice(6), name])), kinds: Object.fromEntries(Object.entries(shapeKinds).map(([kind, { usual }]) => [kind, usual])) });

// A drawn shape: the one that is there with changes, a ready one, or a new one. Places are percents of the canvas, as in a look.
export function readShape(wish, { before, layout, canvas: [width, height] }) {
  if (typeof wish !== 'object' || !wish || Array.isArray(wish)) fail('shape must be an object such as {kind: "arrow", point_at: {x: 60, y: 40}}.');
  const { ready, start_at: startAt, point_at: pointAt, ...changes } = wish;
  if (ready !== undefined && !readyShape(ready)) fail(`Unknown ready shape "${ready}". Use ${readyShapes.map(({ id }) => id.slice(6)).join(', ')}.`);
  const start = ready ? readyShape(ready).figure : before && (changes.kind ?? before.kind) === before.kind ? before : {};
  const kind = changes.kind ?? start.kind;
  oneOf(kind, shapeKinds, 'shape.kind');
  const { usual } = shapeKinds[kind];
  known(['kind', 'ready', 'start_at', 'point_at', ...Object.keys(usual)], wish, `A shape of the kind ${kind}`);
  for (const [name, value] of Object.entries(changes)) {
    if (shapeNumbers[name]) number(value, `shape.${name}`, ...shapeNumbers[name]);
    else if (['fill', 'line', 'back'].includes(name)) { if (value !== null) color(value, `shape.${name}`); } else if (name === 'heads') oneOf(value, headKinds, 'shape.heads');
    else if (name === 'form') oneOf(value, shapeForms, 'shape.form');
    else if (name === 'side') oneOf(value, shapeSides, 'shape.side');
    else if (name === 'draw') { known(['in', 'out'], value ?? fail('shape.draw must be {in, out} in seconds.'), 'shape.draw'); for (const key of Object.keys(value)) number(value[key], `shape.draw.${key}`, 0, 10); } else if (name === 'from' || name === 'to') { known(['x', 'y'], value ?? fail(`shape.${name} must be {x, y}.`), `shape.${name}`); }
  }
  // From a place on the canvas to a place beside the middle of the item, which may be turned and enlarged.
  const beside = (point, name) => {
    known(['x', 'y'], point, `shape.${name}`);
    for (const axis of ['x', 'y']) number(point[axis], `shape.${name}.${axis}`, -100, 200);
    const unit = Math.min(width, height) * layout.scale / 1e4;
    const [x, y, angle] = [(point.x - layout.x) / 100 * width / unit, (point.y - layout.y) / 100 * height / unit, (layout.angle ?? 0) * Math.PI / 180];
    return { x: x * Math.cos(angle) + y * Math.sin(angle), y: y * Math.cos(angle) - x * Math.sin(angle) };
  };
  if (startAt && !usual.from || pointAt && !usual.to) fail(`A ${kind} has no ${startAt && !usual.from ? 'start_at' : 'point_at'}. ${usual.wide ? 'Put it in its place with look.x and look.y.' : ''}`);
  return cleanShape({ ...start, ...changes, kind, ...(changes.draw && { draw: { ...wholeShape({ ...start, kind }).draw, ...changes.draw } }),
    ...(startAt && { from: beside(startAt, 'start_at') }), ...(pointAt && { to: beside(pointAt, 'point_at') }) });
}
