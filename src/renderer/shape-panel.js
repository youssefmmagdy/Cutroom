// The settings of a drawn shape in the text window, and its points on the preview: the ends and the bend of a line, the tip of a
// bubble, the sides of a box. `now()` gives the shape, `draft` shows a change while something is held, and `save` keeps it.
import { addSteps } from './setting-rows.js';
import { drawLimit, headKinds, lineLength, resizeLine, shapeForms, shapeKinds, shapeNumbers, shapeSides, wholeShape } from './shape-items.js';
import { buttons, colorField, row, slider } from './text-look-panel.js';

const size = (name, low, high, more) => ({ name, low, high, step: 1, factor: 1, unit: '%', hint: 'In percent of the short side of the picture', ...more });
const rows = {
  number: { name: 'Number', low: 0, high: 99, step: 1, factor: 1, unit: '' },
  form: { name: 'Shape', choices: shapeForms },
  fill: { name: 'Fill', color: true },
  back: { name: 'Behind the words', color: true },
  line: { name: 'Line', color: true },
  width: size('Line width', shapeNumbers.width[0], 10, { step: 0.1 }),
  length: size('Length', 1, 800, { step: 0.1, hint: 'In percent of the short side of the picture' }),
  wide: size('Width', 1, 150),
  high: size('Height', 1, 150),
  round: { name: 'Round corners', low: 0, high: 100, step: 1, factor: 1, unit: '%' },
  dash: { name: 'Dashes', low: 0, high: 8, step: 0.5, factor: 1, unit: '', hint: '0 is a line without gaps. Higher makes the dashes longer' },
  bend: { name: 'Bend', low: -100, high: 100, step: 1, factor: 1, unit: '', hint: 'You can also drag the middle of the line on the preview' },
  heads: { name: 'Arrow heads', choices: headKinds },
  head: { name: 'Size of the head', low: 30, high: 400, step: 5, factor: 1, unit: '%' },
  side: { name: 'Starts at the', choices: shapeSides, hint: 'Choose Right for Arabic' },
  dim: { name: 'Darkness', low: 5, high: 100, step: 1, factor: 1, unit: '%' },
  soft: { name: 'Soft edge', low: 0, high: 100, step: 1, factor: 1, unit: '%' },
  zoom: { name: 'Enlarges', low: shapeNumbers.zoom[0], high: shapeNumbers.zoom[1], step: 0.1, factor: 1, unit: '×', hint: 'It enlarges the video under it, not other texts' },
  pace: { name: 'One round', low: shapeNumbers.pace[0], high: shapeNumbers.pace[1], step: 0.1, factor: 1, unit: 's' }
};
// These can be there without a fill, or without a line.
const loose = { fill: ['box', 'ellipse'], line: ['box', 'ellipse', 'step', 'callout'], back: ['step'] };
const lineNames = { spotlight: { fill: 'Color around it' }, step: { fill: 'Behind the number' }, marker: { fill: 'Color' }, line: { line: 'Color' }, arrow: { line: 'Color' }, frame: { line: 'Color' }, click: { line: 'Color', wide: 'Size' }, magnifier: { line: 'Edge', width: 'Edge width' } };

export function createShapePanel(holder, { now, draft, save }) {
  const change = (values, done) => { const shape = now(); if (shape) (done ? save : draft)({ ...shape, ...values }); };
  const controls = Object.fromEntries(Object.entries(rows).map(([field, entry]) => {
    if (entry.choices) return [field, buttons(entry.name, entry.choices, (value) => change({ [field]: value }, true), entry.hint)];
    if (field === 'length') return [field, slider(entry, (value, done) => {
      const shape = now();
      if (shape) (done ? save : draft)(resizeLine(shape, value));
    })];
    if (!entry.color) return [field, slider(entry, (value, done) => change({ [field]: value }, done))];
    const element = row(entry.name);
    const color = colorField(entry.name, (value, done) => change({ [field]: value }, done));
    const toggle = Object.assign(document.createElement('button'), { type: 'button', className: 'switch', role: 'switch', innerHTML: '<span></span>' });
    toggle.setAttribute('aria-label', entry.name);
    toggle.addEventListener('click', () => change({ [field]: wholeShape(now())[field] ? null : color.value }, true));
    const both = Object.assign(document.createElement('span'), { className: 'shape-color' });
    both.append(toggle, color);
    element.append(both);
    return [field, { element, show(value, kind) {
      toggle.hidden = !loose[field].includes(kind);
      toggle.setAttribute('aria-checked', String(Boolean(value)));
      color.disabled = !value;
      if (value) color.value = value;
    } }];
  }));
  const fold = Object.assign(document.createElement('details'), { className: 'fold' });
  fold.dataset.fold = 'title-draw';
  fold.innerHTML = '<summary><span class="fold-name">Drawing itself</span></summary>';
  const times = Object.fromEntries([['in', 'At the start'], ['out', 'At the end']].map(([way, name]) =>
    [way, slider({ name, low: 0, high: drawLimit / 2, step: 0.1, factor: 1, unit: 's', hint: 'How long the shape takes to draw itself. At 0 it is there at once' }, (value, done) => change({ draw: { ...wholeShape(now()).draw, [way]: value } }, done))]));
  fold.append(...Object.values(times).map(({ element }) => element));
  fold.open = true;
  const main = Object.assign(document.createElement('div'), { className: 'plain-rows' });
  main.append(...Object.values(controls).map(({ element }) => element));
  holder.append(main, fold);
  addSteps(holder);
  return (shape) => {
    holder.hidden = !shape;
    if (!shape) return;
    const whole = wholeShape(shape);
    const { usual } = shapeKinds[shape.kind];
    for (const [field, control] of Object.entries(controls)) {
      control.element.hidden = !(field in usual) && !(field === 'length' && usual.from && usual.to)
        || ['width', 'dash'].includes(field) && !whole.line || field === 'round' && whole.form === 'ellipse';
      control.element.firstChild.textContent = lineNames[shape.kind]?.[field] ?? rows[field].name;
      if (field === 'length') control.show(lineLength(whole));
      else if (field in usual) control.show(whole[field], shape.kind);
    }
    fold.hidden = !usual.draw;
    if (usual.draw) for (const way of ['in', 'out']) times[way].show(whole.draw[way]);
  };
}

// The points of a shape that can be dragged, in its own units: { name: [x, y, what the mouse says] }.
export function pointsOf(shape) {
  const whole = wholeShape(shape);
  const { kind, from, to, bend, wide, high } = whole;
  if (from && to) return { from: [from.x, from.y, 'Drag the start'], to: [to.x, to.y, 'Drag the end'],
    bend: [(from.x + to.x) / 2 + (to.y - from.y) * bend / 200, (from.y + to.y) / 2 - (to.x - from.x) * bend / 200, 'Drag to bend it'] };
  if (to) return { to: [to.x, to.y, 'Drag the tip to what it points at'] };
  if (!wide) return {};
  const reach = { left: [-wide / 2, 0, 'Drag to change the width'], right: [wide / 2, 0, 'Drag to change the width'] };
  return kind === 'click' ? { right: [...reach.right.slice(0, 2), 'Drag to change the size'] } : { ...reach, top: [0, -high / 2, 'Drag to change the height'], bottom: [0, high / 2, 'Drag to change the height'] };
}
// The shape after one of its points went to `x`, `y`. Lines stop when they lie flat or upright, unless `free`.
export function movePoint(shape, name, x, y, free = false) {
  const whole = wholeShape(shape);
  if (name === 'bend') {
    const [dx, dy] = [whole.to.x - whole.from.x, whole.to.y - whole.from.y];
    const off = ((x - (whole.from.x + whole.to.x) / 2) * dy - (y - (whole.from.y + whole.to.y) / 2) * dx) / Math.max(1e-6, dx * dx + dy * dy) * 200;
    return { ...shape, bend: !free && Math.abs(off) < 6 ? 0 : Math.max(-100, Math.min(100, Math.round(off))) };
  }
  if (name === 'from' || name === 'to') {
    const other = whole[name === 'from' ? 'to' : 'from'];
    const near = (value, target) => !free && other && Math.abs(value - target) < 1.2 ? target : value;
    return { ...shape, [name]: { x: near(x, other?.x), y: near(y, other?.y) } };
  }
  const [field, value] = name === 'left' || name === 'right' ? ['wide', Math.abs(x) * 2] : ['high', Math.abs(y) * 2];
  return { ...shape, [field]: Math.max(1, Math.min(shapeNumbers[field][1], Math.round(value * 10) / 10)) };
}

export function createShapePoints(holder, { now, draft, save, pause }) {
  const layer = Object.assign(document.createElement('div'), { className: 'shape-points' });
  holder.append(layer);
  let place;
  let drag;
  layer.addEventListener('pointerdown', (event) => {
    const { point } = event.target.dataset;
    const shape = now();
    if (!point || !shape || event.button !== 0 || drag) return;
    event.preventDefault();
    event.stopPropagation();
    pause();
    const [x, y] = pointsOf(shape)[point];
    drag = { id: event.pointerId, point, shape, x: event.clientX, y: event.clientY, from: [x, y] };
    layer.setPointerCapture(event.pointerId);
  });
  layer.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const [dx, dy] = [(event.clientX - drag.x) / place.unit, (event.clientY - drag.y) / place.unit];
    const [cos, sin] = [Math.cos(place.angle), Math.sin(place.angle)];
    drag.next = movePoint(drag.shape, drag.point, drag.from[0] + dx * cos + dy * sin, drag.from[1] + dy * cos - dx * sin, event.ctrlKey);
    draft(drag.next);
  });
  const end = (event) => {
    if (drag?.id !== event.pointerId) return;
    const { next } = drag;
    drag = undefined;
    if (next && event.type === 'pointerup') save(next); else draft(undefined);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) layer.addEventListener(type, end);
  // `x` and `y` are the middle of the shape in parts of the picture, `unit` a hundredth of its short side on the screen.
  return function paint(shape, spot) {
    layer.hidden = !shape;
    if (!shape) return;
    place = spot;
    const points = pointsOf(shape);
    const names = Object.keys(points);
    if (layer.dataset.points !== names.join()) {
      layer.dataset.points = names.join();
      layer.replaceChildren(...names.map((name) => { const element = document.createElement('span'); element.dataset.point = name; return element; }));
    }
    const [cos, sin] = [Math.cos(spot.angle) * spot.unit, Math.sin(spot.angle) * spot.unit];
    for (const element of layer.children) {
      const [x, y, title] = points[element.dataset.point];
      element.title = title;
      Object.assign(element.style, { left: `calc(${spot.x * 100}% + ${x * cos - y * sin}px)`, top: `calc(${spot.y * 100}% + ${x * sin + y * cos}px)` });
    }
  };
}
