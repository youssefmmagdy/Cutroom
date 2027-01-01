// The settings of a text that go beyond its style: shadow, glow, gradient, lines, a bend, and movements by letter, word or line.
// The text window and the captions panel use the same ones. `now()` gives the look, `draft` shows a change while a slider is
// held, and `save` keeps it.
import { canSplit, captionPlacement, captionStyles } from './caption-styles.js';
import { addSteps, fillRange } from './setting-rows.js';
import { partsIn, textLoops, textMoves } from './text-moves.js';
import { curveLimits, lineLimits, partKinds, partOrders, textAligns, usualGlow, usualGradient, usualParts, usualShadow, wrapLimits } from './text-looks.js';

const percent = (name, field, low, high, more) => ({ name, field, low, high, step: 1, factor: 100, unit: '%', ...more });
const sections = [
  { id: 'shadow', name: 'Shadow', usual: usualShadow, rows: [
    { name: 'Color', field: 'color', color: true }, percent('Strength', 'strength', 0, 100), percent('Distance', 'distance', 0, 100),
    { name: 'Direction', field: 'angle', low: 0, high: 359, step: 1, factor: 1, unit: '°', hint: '0 falls to the right, 90 down' }, percent('Softness', 'softness', 0, 100)] },
  { id: 'glow', name: 'Glow', usual: usualGlow, rows: [{ name: 'Color', field: 'color', color: true }, percent('Size', 'size', 1, 150)] },
  { id: 'gradient', name: 'Gradient', usual: usualGradient, rows: [{ name: 'Colors', colors: true }, { name: 'Direction', field: 'angle', low: 0, high: 359, step: 1, factor: 1, unit: '°', hint: '0 goes up, 90 to the right, 180 down' }] },
  { id: 'lines', name: 'Lines', words: true, rows: [{ name: 'Alignment', choices: textAligns, field: 'align' },
    percent('Line spacing', 'line', lineLimits[0] * 100, lineLimits[1] * 100), { name: 'Width of the text', field: 'width', low: wrapLimits[0], high: wrapLimits[1], step: 1, factor: 1, unit: '%', hint: 'Longer lines break. You can also drag the sides of the text on the preview' }] },
  { id: 'curve', name: 'Curved text', words: true, rows: [{ name: 'Curve', field: 'curve', low: curveLimits[0], high: curveLimits[1], step: 1, factor: 1, unit: '', hint: 'Above 0 the middle goes up, below 0 it goes down. At the ends it is nearly a circle' }] }
];

export const row = (name, hint) => {
  const element = Object.assign(document.createElement('div'), { className: 'setting-row' });
  if (hint) element.title = hint;
  element.append(Object.assign(document.createElement('span'), { textContent: name }));
  return element;
};
// A slider with its number beside it. `heard(value, done)` gets the value in the units of the look.
export function slider({ name, low, high, step, factor, unit, hint }, heard) {
  const element = row(name, hint);
  element.firstChild.className = 'over';
  const [range, field] = ['range', 'number'].map((type) => Object.assign(document.createElement('input'), { type, min: low, max: high, step }));
  for (const input of [range, field]) input.setAttribute('aria-label', name);
  const number = Object.assign(document.createElement('span'), { className: 'number' });
  number.dataset.unit = unit;
  number.append(field);
  element.append(range, number);
  range.addEventListener('input', () => { field.value = range.value; fillRange(range); heard(range.valueAsNumber / factor, false); });
  for (const input of [range, field]) input.addEventListener('change', (event) => { event.stopPropagation(); if (Number.isFinite(input.valueAsNumber)) heard(input.valueAsNumber / factor, true); });
  return { element, show(value) {
    if (!range.matches(':active')) { range.value = value * factor; fillRange(range); }
    if (field !== document.activeElement) field.value = Math.round(value * factor * 100) / 100;
  } };
}
export function buttons(name, choices, chosen, hint) {
  const element = row(name, hint);
  const group = Object.assign(document.createElement('span'), { className: 'toggles is-joined look-choices' });
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', name);
  group.append(...Object.entries(choices).map(([value, label]) => Object.assign(document.createElement('button'), { type: 'button', className: 'toggle', value, textContent: label })));
  group.addEventListener('click', (event) => { const button = event.target.closest('button'); if (button) chosen(button.value); });
  element.append(group);
  return { element, show(value) { for (const button of group.children) button.setAttribute('aria-pressed', String(button.value === value)); } };
}
export function colorField(label, heard) {
  const field = Object.assign(document.createElement('input'), { type: 'color' });
  field.setAttribute('aria-label', label);
  field.addEventListener('input', () => heard(field.value, false));
  field.addEventListener('change', (event) => { event.stopPropagation(); heard(field.value, true); });
  return field;
}

export function createLookSections(holder, { now, draft, save, name }) {
  const parts = sections.map((section) => {
    const { id, usual, rows } = section;
    const fold = document.createElement('details');
    fold.className = 'fold';
    fold.dataset.fold = `${name}-${id}`;
    if (section.words) fold.dataset.words = '';
    const summary = document.createElement('summary');
    summary.innerHTML = `<span class="fold-name">${section.name}</span><span class="fold-tools"></span>`;
    const tools = summary.lastChild;
    const body = document.createElement('div');
    fold.append(summary, body);
    const change = (values, done) => {
      const look = now();
      if (!look) return;
      const next = usual ? { [id]: { ...usual, ...look[id], ...values } } : 'width' in values ? { layout: { ...look.layout, ...values } } : values;
      (done ? save : draft)(next);
    };
    let toggle;
    if (usual) {
      toggle = Object.assign(document.createElement('button'), { type: 'button', className: 'switch', role: 'switch', innerHTML: '<span></span>' });
      toggle.setAttribute('aria-label', section.name);
      toggle.addEventListener('click', (event) => {
        event.preventDefault();
        const on = !now()?.[id];
        save({ [id]: on ? usual : undefined });
        fold.open = on;
      });
      tools.append(toggle);
    } else {
      const reset = Object.assign(document.createElement('button'), { type: 'button', className: 'text-button', textContent: 'Reset' });
      reset.addEventListener('click', (event) => { event.preventDefault(); save(id === 'lines' ? { align: undefined, line: undefined, layout: { ...now().layout, width: undefined } } : { [id]: undefined }); });
      tools.append(reset);
      toggle = reset;
    }
    const controls = rows.map((entry) => {
      if (entry.color) {
        const field = colorField(`${section.name} color`, (color, done) => change({ color }, done));
        const element = row(entry.name);
        element.append(field);
        return { element, show: (look) => { field.value = look[id].color; } };
      }
      if (entry.colors) {
        const element = row(entry.name);
        const holderOf = Object.assign(document.createElement('span'), { className: 'look-colors' });
        const fields = [0, 1, 2].map((index) => colorField(`Color ${index + 1}`, (color, done) => change({ colors: (now().gradient ?? usual).colors.map((old, at) => at === index ? color : old) }, done)));
        const more = Object.assign(document.createElement('button'), { type: 'button', className: 'toggle' });
        more.addEventListener('click', () => { const { colors } = now().gradient; change({ colors: colors.length > 2 ? colors.slice(0, 2) : [...colors, '#19c3ff'] }, true); });
        holderOf.append(...fields, more);
        element.append(holderOf);
        return { element, show({ gradient: { colors } }) {
          fields.forEach((field, index) => { field.hidden = !colors[index]; if (colors[index]) field.value = colors[index]; });
          more.textContent = colors.length > 2 ? '−' : '+';
          more.title = colors.length > 2 ? 'Take the third color away' : 'Add a third color';
          more.setAttribute('aria-label', more.title);
        } };
      }
      if (entry.choices) {
        const control = buttons(entry.name, entry.choices, (value) => change({ [entry.field]: now()[entry.field] === value ? undefined : value }, true), 'Puts the lines to one side. The text itself stays where it is');
        return { element: control.element, show: (look) => control.show(look[entry.field] ?? captionPlacement(look.layout).horizontal) };
      }
      const control = slider(entry, (value, done) => change({ [entry.field]: value }, done));
      return { element: control.element, show(look) {
        const { left, right } = captionPlacement(look.layout);
        control.show(usual ? look[id][entry.field] : entry.field === 'width' ? look.layout.width ?? 100 - left - right : entry.field === 'line' ? look.line ?? captionStyles[look.style].lineHeight ?? 1.2 : look.curve ?? 0);
      } };
    });
    body.append(...controls.map(({ element }) => element));
    return { render(look) {
      const on = usual ? Boolean(look[id]) : id === 'lines' ? Boolean(look.align || look.line || look.layout.width) : Boolean(look[id]);
      if (usual) { toggle.setAttribute('aria-checked', String(on)); body.hidden = !on; if (!on) fold.open = false; } else toggle.hidden = !on;
      fold.classList.toggle('is-off', Boolean(usual) && !on);
      if (on || !usual) for (const control of controls) control.show(look);
    }, fold };
  });
  holder.append(...parts.map(({ fold }) => fold));
  // A section that is off has nothing to open, so a click on its name turns it on.
  for (const { fold } of parts) fold.firstChild.addEventListener('click', (event) => {
    if (!fold.classList.contains('is-off') || event.defaultPrevented) return;
    event.preventDefault();
    fold.querySelector('.switch').click();
  });
  addSteps(holder);
  return (look) => { for (const part of parts) part.render(look); };
}

// The rows below the animations: what moves, how long it takes, how much the parts overlap, and which one is first.
const partFields = { in: ['inParts', 'animation'], out: ['outParts', 'exit'], loop: ['loopParts', 'loop'] };
export function createPartRows(kind, { now, save, play }) {
  const [field, animated] = partFields[kind];
  const element = Object.assign(document.createElement('div'), { className: 'part-rows' });
  const change = (values, done = true) => { if (done) save({ [field]: { ...partsIn(now())[kind], ...now()[field], ...values } }); };
  const by = buttons('Moves', { whole: 'All', letter: 'Letters', word: 'Words', line: 'Lines' }, (value) => change({ by: value !== 'whole' ? value : (kind === 'loop' ? textLoops[now().loop?.kind] : textMoves[now()[animated]])?.parts ? 'all' : undefined, ...(now()[field]?.time === undefined && value !== 'whole' && { time: usualParts.time }) }),
    'Arabic words stay joined: by letter, they are uncovered from the right');
  const time = kind === 'loop' ? undefined : slider({ name: 'Length', low: 0.1, high: 5, step: 0.05, factor: 1, unit: 's', hint: 'How long it takes until the whole text is there, or gone. Shorter is faster.' }, (value, done) => { change({ time: value }, done); if (done) play?.(kind); });
  const overlap = slider({ name: 'Overlap', low: 0, high: 95, step: 1, factor: 100, unit: '%', hint: 'At 0 each part waits for the one before it' }, (value, done) => change({ overlap: value }, done));
  const order = row('Order');
  const orders = document.createElement('select');
  orders.setAttribute('aria-label', 'Order');
  for (const [value, label] of Object.entries(partOrders)) orders.add(new Option(label, value));
  orders.addEventListener('change', (event) => { event.stopPropagation(); change({ order: orders.value }); });
  order.append(orders);
  element.append(by.element, ...(time ? [time.element] : []), overlap.element, order);
  addSteps(element);
  return { element, length: time?.element, render(look, words = true) {
    const animation = look[animated];
    const some = animation && animation !== 'none';
    const parts = partsIn(look)[kind] ?? {};
    // Words that appear when they are said, and a typewriter, go through the text by themselves.
    const split = words && some && (kind === 'loop' || canSplit(animation));
    by.element.hidden = !split;
    overlap.element.hidden = order.hidden = !split || !parts.by;
    if (time) { if (element.contains(time.element)) time.element.hidden = !some; time.show(parts.time ?? (textMoves[animation]?.time ?? (['words', 'type'].includes(animation) ? 1 : 0.4))); }
    by.show(parts.by ?? 'whole');
    overlap.show(parts.overlap ?? usualParts.overlap);
    orders.value = parts.order ?? 'start';
  } };
}
