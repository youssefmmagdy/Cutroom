import { styleGroups } from './text-effects.js';
import { cardFilter, groupedOptions, styleCard } from './style-cards.js';
import { captionAnimations, captionExits, captionLoops, moveGroups, captionPlacement, captionStyles, isSticker, normalizeCaptionAppearance, normalizeCaptionLayout, textBubbles, textSizeLimits } from './caption-styles.js';
import { wrapLimits } from './text-looks.js';
import { cleanCount, numbersIn, usualCount } from './counting.js';
import { keepButtons, turned } from './guides.js';
import { createMotionCards, titlePose } from './motion-cards.js';
import { fillRange } from './setting-rows.js';
import { cleanShape, hasWords } from './shape-items.js';
import { createShapePanel, createShapePoints } from './shape-panel.js';
import { createLookSections, createPartRows } from './text-look-panel.js';
import { chooseFont, createTextBlock, bubbleRoom, drawBubble, fillFonts } from './text-layer.js';

const $ = (id) => document.getElementById(id);
const presetsKey = 'text-presets';
const lightOf = (color) => [1, 3, 5].reduce((sum, at, index) => sum + parseInt(color.slice(at, at + 2), 16) / 255 * [0.213, 0.715, 0.072][index], 0);
const dark = '#17131f';
const alike = (a, b) => Math.abs(lightOf(a) - lightOf(b)) < 0.4;

export function createTitleEditor({ selection, update, edit, now, select, pause, invalid, shiftOf, remove, rehearse, guides }) {
  const panels = ['title-settings', 'title-bubbles', 'title-effects'].map($);
  const [settings, bubbles, effects] = panels;
  const overlay = $('title-overlay');
  const text = $('title-text');
  const font = $('title-font');
  const color = $('title-color');
  const scale = $('title-size');
  const styles = $('title-styles');
  const accent = $('title-accent');
  const animation = $('title-animation');
  const exit = $('title-exit');
  const moves = $('title-moves');
  const box = $('title-box');
  // The styles with a background are with the bubbles, the others are effects of the letters.
  const pictures = Object.entries(captionStyles).map(([id, { label, group, box }]) => {
    const element = styleCard({ style: id }, label);
    element.dataset.style = id;
    (box ? $('title-boxes') : styles).append(element);
    return { element, group, box, words: `${label} ${group}` };
  });
  const styleCards = pictures.map(({ element }) => element);
  styles.before(cardFilter(pictures.filter(({ box: boxed }) => !boxed), { what: 'styles', groups: Object.keys(styleGroups) }));
  const bubbleCards = ['', ...Object.keys(textBubbles)].map((shape) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.bubble = shape;
    const sample = document.createElement('span');
    const words = Object.assign(document.createElement('i'), { textContent: shape ? 'Abc' : '⊘' });
    if (shape) words.prepend(drawBubble({ shape, color: textBubbles[shape].color }));
    words.classList.toggle('is-light', Boolean(textBubbles[shape]?.line || textBubbles[shape]?.open || shape && lightOf(textBubbles[shape].color) <= 0.5));
    if (shape) words.style.padding = bubbleRoom(shape);
    sample.append(words);
    button.append(sample, Object.assign(document.createElement('small'), { textContent: textBubbles[shape]?.label ?? 'None' }));
    return button;
  });
  $('title-bubble-cards').append(...bubbleCards);
  $('title-bubble-cards').before(cardFilter(bubbleCards.map((element) => { const { group = '', label = 'None' } = textBubbles[element.dataset.bubble] ?? {}; return { element, group, words: `${label} ${group}` }; }), { what: 'bubbles', groups: ['Boxes', 'Speech', 'Frames', 'Signs', 'Paper'] }));

  // Looks that the user kept for other texts. They stay on this computer.
  function readPresets() {
    try { const list = JSON.parse(localStorage.getItem(presetsKey)); return Array.isArray(list) ? list.filter((item) => item?.appearance && typeof item.name === 'string') : []; } catch { return []; }
  }
  function paintPresets() {
    const list = readPresets();
    $('title-own').hidden = !list.length;
    $('title-presets').replaceChildren(...list.map(({ name, appearance }, index) => {
      const holder = document.createElement('div');
      holder.className = 'own-preset';
      const button = styleCard(appearance, name);
      button.addEventListener('click', () => {
        const entry = editable();
        if (!entry) return;
        const { layout } = normalizeCaptionAppearance(entry.clip.appearance);
        update(entry.clip, { appearance: normalizeCaptionAppearance({ ...appearance, layout: { ...layout, scale: appearance.layout?.scale ?? layout.scale } }) });
      });
      const gone = Object.assign(document.createElement('button'), { type: 'button', className: 'preset-gone', textContent: '×', title: 'Remove this preset' });
      gone.setAttribute('aria-label', `Remove ${name}`);
      gone.addEventListener('click', () => { localStorage.setItem(presetsKey, JSON.stringify(readPresets().filter((_, at) => at !== index))); paintPresets(); });
      holder.append(button, gone);
      return holder;
    }));
  }
  paintPresets();
  $('title-save').addEventListener('click', () => {
    const entry = selection();
    if (entry?.track.kind !== 'title') return;
    const list = readPresets();
    if (list.length >= 60) { invalid('There is room for 60 presets. Remove one first.'); return; }
    const number = Math.max(0, ...list.map(({ name }) => Number(/^Preset (\d+)$/.exec(name)?.[1] ?? 0))) + 1;
    localStorage.setItem(presetsKey, JSON.stringify([...list, { name: `Preset ${number}`, appearance: normalizeCaptionAppearance(entry.clip.appearance) }]));
    paintPresets();
    invalid(`Saved as Preset ${number}. You find it under Text, Effects.`, false);
  });
  const editable = () => { const entry = selection(); return entry?.track.kind === 'title' && !entry.track.locked ? entry : undefined; };
  animation.append(...groupedOptions(captionAnimations, { groupOf: moveGroups.in }));
  exit.append(...groupedOptions(captionExits, { groupOf: moveGroups.out }));
  fillFonts(font);
  const loop = $('title-loop');
  const loopTime = $('title-loop-time');
  const angle = $('title-angle');
  // These can have keyframes, so they are changed at the playhead.
  const movable = { 'title-x': 'x', 'title-y': 'y', 'title-size': 'scale', 'title-angle': 'angle', 'title-opacity': 'opacity' };
  loop.add(new Option('None', ''));
  loop.append(...groupedOptions(captionLoops, { groupOf: moveGroups.loop }));
  // What the settings beyond the style show and change.
  const looks = {
    name: 'title',
    now: () => { const entry = editable(); return entry && normalizeCaptionAppearance(entry.clip.appearance); },
    draft(look) {
      const entry = editable();
      if (!entry) return;
      sliding = { title: entry.clip.id, look: look.layout ? { layout: { width: look.layout.width } } : look };
      pause();
      showTime(shownAt);
    },
    save(look) {
      const entry = editable();
      if (!entry) return;
      sliding = undefined;
      update(entry.clip, { appearance: normalizeCaptionAppearance({ ...entry.clip.appearance, ...look }) });
    }
  };
  const paintLooks = createLookSections($('title-looks'), looks);
  const parts = Object.fromEntries(['in', 'out', 'loop'].map((kind) => [kind, createPartRows(kind, { ...looks, play: rehearse })]));
  $('title-parts').append(...Object.values(parts).map(({ element }) => element));
  const cards = createMotionCards($('title-motion-cards'), [{ id: 'in', name: 'In', select: animation, time: parts.in.length, more: parts.in.element }, { id: 'out', name: 'Out', select: exit, time: parts.out.length, more: parts.out.element },
    { id: 'loop', name: 'Loop', select: loop, time: loopTime.closest('label'), more: parts.loop.element }], titlePose, rehearse);
  const controls = $('title-controls');
  const frame = $('title-frame');
  const outside = $('title-outside');
  const shapes = {
    now: () => editable()?.clip.shape,
    draft(shape) {
      const entry = editable();
      if (!entry) return;
      sliding = shape && { title: entry.clip.id, look: {}, shape: cleanShape(shape) };
      pause();
      showTime(shownAt);
    },
    save(shape) {
      const entry = editable();
      if (!entry) return;
      sliding = undefined;
      update(entry.clip, { shape: cleanShape(shape) });
    }
  };
  const paintShape = createShapePanel($('title-shape'), shapes);
  const paintPoints = createShapePoints(controls, { ...shapes, pause });
  const blocks = new Map();
  let timeline = [];
  let drag;
  let shownAt = 0;
  let framed;
  let textInputGroup;
  // The values a slider shows while it is still held.
  let sliding;
  // A text that is being dragged, sized or turned is drawn the way the pointer holds it.
  function held(cue) {
    if (sliding?.title === cue.id && !drag) {
      const { layout = {}, ...look } = sliding.look;
      const keys = cue.keys && Object.fromEntries(Object.entries(cue.keys).filter(([name]) => !(name in layout) && !(name in look)));
      return { ...cue, ...(sliding.shape && { shape: sliding.shape }), ...(keys && { keys: Object.keys(keys).length ? keys : undefined }), appearance: { ...cue.appearance, ...look, layout: { ...cue.appearance.layout, ...layout } } };
    }
    if (drag?.title !== cue.id || !drag.next) return cue;
    const [keys, layout] = [{ ...cue.keys }, { ...cue.appearance.layout }];
    for (const [name, value] of Object.entries(drag.next)) {
      if (cue.keys?.[name] || drag.free && ['x', 'y'].includes(name)) keys[name] = [{ time: 0, value }];
      else layout[name] = value;
    }
    return { ...cue, ...(cue.keys && { keys }), appearance: { ...cue.appearance, layout } };
  }

  // The number in the text is where the counting ends.
  function paintCount({ text: words, count }) {
    const numbers = numbersIn(words);
    const on = Boolean(count && numbers.length);
    $('title-count').checked = on;
    $('title-count').disabled = !numbers.length;
    $('title-count-hint').hidden = numbers.length > 0;
    $('title-count-fields').hidden = !on;
    if (!on) return;
    $('title-count-which').replaceChildren(...numbers.map(({ from, to }, index) => new Option(words.slice(from, to), index + 1)));
    $('title-count-which').value = Math.min(count.which ?? 1, numbers.length);
    $('title-count-which-row').hidden = numbers.length < 2;
    $('title-count-from').value = count.from;
    $('title-count-time').value = count.time;
    $('title-count-pace').value = count.even ? 'even' : '';
  }
  function changeCount(field, clip) {
    const { count, text: words } = clip;
    const length = clip.out - clip.in;
    const goal = numbersIn(words)[(count?.which ?? 1) - 1];
    const value = field.valueAsNumber;
    let next;
    if (field.id === 'title-count') next = field.checked ? usualCount(words, length) : undefined;
    else if (field.id === 'title-count-which') next = usualCount(words, length, Number(field.value));
    else if (field.id === 'title-count-pace') next = { ...count, even: field.value === 'even', ...(field.value === 'even' && goal?.clock && { time: Math.abs(goal.value - count.from) }) };
    else if (!Number.isFinite(value)) { paintCount(clip); return; }
    else if (field.id === 'title-count-time') next = { ...count, time: value };
    // What ran in real seconds still does from another start.
    else next = { ...count, from: value, ...(count.even && goal && Math.abs(count.time - Math.abs(goal.value - count.from)) < 0.01 && { time: Math.abs(goal.value - value) }) };
    update(clip, { count: cleanCount(next) });
  }

  function render(entry) {
    for (const panel of [...panels, moves]) { panel.hidden = !entry; panel.disabled = !entry || entry.track.locked; }
    sliding = undefined;
    if (!entry) return;
    const { clip } = entry;
    const appearance = normalizeCaptionAppearance(clip.appearance);
    if (text !== document.activeElement || text.dataset.clip !== clip.id) text.value = clip.text;
    text.dataset.clip = clip.id;
    chooseFont(font, appearance.font);
    color.value = appearance.color;
    scale.value = appearance.layout.scale;
    $('title-x').value = appearance.layout.x;
    $('title-y').value = appearance.layout.y;
    for (const button of styleCards) button.setAttribute('aria-pressed', String(button.dataset.style === appearance.style));
    animation.value = appearance.animation;
    exit.value = appearance.exit ?? 'none';
    accent.value = appearance.accent ?? appearance.color;
    const boxed = captionStyles[appearance.style].box;
    $('title-outline').value = appearance.outline ?? captionStyles[appearance.style].outline;
    $('title-stroke').value = Math.round((appearance.stroke ?? captionStyles[appearance.style].stroke) * 1000) / 10;
    $('title-spacing').value = Math.round((appearance.spacing ?? 0) * 100);
    $('title-opacity').value = Math.round((appearance.opacity ?? 1) * 100);
    $('title-bold').checked = appearance.bold;
    $('title-italic').checked = appearance.italic;
    $('title-underline').checked = Boolean(appearance.underline);
    for (const button of $('title-letters').children) button.setAttribute('aria-pressed', String(button.dataset.letters === appearance.letters));
    for (const card of bubbleCards) card.setAttribute('aria-pressed', String(card.dataset.bubble === (appearance.bubble?.shape ?? '')));
    $('title-bubble-row').hidden = !appearance.bubble;
    $('title-bubble-color').value = appearance.bubble?.color ?? '#ffffff';
    $('title-box-row').hidden = !boxed || Boolean(appearance.bubble);
    angle.value = appearance.layout.angle ?? 0;
    paintCount(clip);
    for (const range of twins) paintTwin($(range.dataset.twin));
    loop.value = appearance.loop?.kind ?? '';
    loopTime.disabled = !appearance.loop;
    loopTime.value = appearance.loop?.duration ?? 1;
    box.disabled = !boxed;
    box.value = appearance.box ?? boxed?.color ?? '#000000';
    // A shape without words has no font and no lines, like a sticker.
    const sticker = isSticker(clip.text) || Boolean(clip.shape);
    for (const panel of panels) {
      panel.classList.toggle('is-sticker', sticker && !hasWords(clip.shape));
      panel.classList.toggle('is-shape', Boolean(clip.shape));
    }
    paintShape(clip.shape);
    $('title-size-name').textContent = sticker ? 'Size' : 'Font size';
    $('title-color-name').textContent = clip.shape ? 'Color of the words' : 'Color';
    paintLooks(appearance);
    for (const part of Object.values(parts)) part.render(appearance, !sticker);
    cards.render(sticker);
    frame.classList.toggle('no-width', sticker);
    frame.classList.toggle('is-line', ['line', 'arrow'].includes(clip.shape?.kind));
  }

  function showTime(position) {
    shownAt = position;
    const active = new Set();
    for (const cue of timeline.map(held)) {
      if (position < cue.start || position >= cue.end) continue;
      active.add(cue.id);
      let block = blocks.get(cue.id);
      if (!block) {
        block = createTextBlock();
        block.element.dataset.title = cue.id;
        blocks.set(cue.id, block);
      }
      block.element.style.zIndex = cue.layer;
      if (!block.element.isConnected) overlay.append(block.element);
      const completeLine = cue.id === framed?.clip.id && ['line', 'arrow'].includes(cue.shape?.kind);
      block.paint(cue, cue.appearance, position - cue.start, cue.follow && shiftOf(cue, position), completeLine);
    }
    for (const [id, block] of blocks) {
      if (!active.has(id)) { block.element.remove(); blocks.delete(id); }
    }
    placeFrame();
  }

  // The box around the selected text, with corners for its size. It stays around the place of the text while an animation moves it.
  function placeFrame() {
    const block = framed && blocks.get(framed.clip.id);
    controls.hidden = outside.hidden = !block?.element.isConnected;
    if (controls.hidden) return;
    const { element, motion, bounds } = block;
    const [rotate, transform] = [element.style.rotate, motion.style.transform];
    element.style.rotate = '0deg';
    motion.style.transform = 'none';
    const [all, whole, text] = [overlay, element, bounds].map((item) => item.getBoundingClientRect());
    const origin = getComputedStyle(element).transformOrigin.split(' ').map(parseFloat);
    // A shape without words has no height of its own. It stands around one point.
    const point = framed.clip.shape && element.querySelector('.shape-holder')?.getBoundingClientRect();
    const [wide, high] = [element.offsetWidth, point ? 1 : element.offsetHeight];
    element.style.rotate = rotate;
    motion.style.transform = transform;
    if (!all.width || !wide || !high) { controls.hidden = outside.hidden = true; return; }
    const angle = drag?.next?.angle ?? now(framed).layout.angle ?? 0;
    // The text turns around its own fixed point, which is not always its middle.
    const pivot = point ? { x: point.left, y: point.top } : { x: whole.left + origin[0] * whole.width / wide, y: whole.top + origin[1] * whole.height / high };
    const from = { x: text.left + text.width / 2 - pivot.x, y: text.top + text.height / 2 - pivot.y };
    const [cos, sin] = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)];
    framed.middle = { x: (pivot.x + from.x * cos - from.y * sin - all.left) / all.width, y: (pivot.y + from.x * sin + from.y * cos - all.top) / all.height };
    Object.assign(frame.style, { left: `${framed.middle.x * 100}%`, top: `${framed.middle.y * 100}%`, width: `${text.width / all.width * 100}%`,
      height: `${text.height / all.height * 100}%`, transform: `translate(-50%, -50%) rotate(${angle}deg)` });
    outside.style.cssText = frame.style.cssText;
    if (!drag) keepButtons(frame);
    const { shape } = sliding?.shape ? sliding : framed.clip;
    paintPoints(drag ? undefined : shape, { x: (pivot.x - all.left) / all.width, y: (pivot.y - all.top) / all.height, angle: angle * Math.PI / 180, unit: now(framed).layout.scale / 1e4 * Math.min(all.width, all.height) });
  }

  const valueOf = (field) => field.type === 'checkbox' ? field.checked : field.dataset.percent === undefined ? field.value
    : Number.isFinite(field.valueAsNumber) ? field.valueAsNumber / 100 : undefined;

  function change(event) {
    const entry = selection();
    if (!entry || entry.track.locked) return;
    const { clip } = entry;
    const appearance = normalizeCaptionAppearance(clip.appearance);
    if (event.target.id.startsWith('title-count')) { changeCount(event.target, clip); return; }
    if (event.target === text) {
      const words = text.value.trim();
      if (words || clip.shape) {
        if (words !== clip.text) update(clip, { text: words }, undefined, textInputGroup);
      } else { text.value = clip.text; invalid('Enter some text.'); }
      textInputGroup = undefined;
    } else if (movable[event.target.id]) {
      const value = event.target.valueAsNumber;
      if (Number.isFinite(value)) edit({ [movable[event.target.id]]: value / (event.target === $('title-opacity') ? 100 : 1) });
    } else {
      const next = event.target === loop ? { loop: { kind: loop.value } }
          : event.target === loopTime ? { loop: { ...appearance.loop, duration: loopTime.valueAsNumber } }
            : { [event.target.dataset.look]: valueOf(event.target) };
      update(clip, { appearance: normalizeCaptionAppearance({ ...appearance, ...next }) });
    }
  }
  for (const panel of panels) panel.addEventListener('change', change);
  // Each slider goes with the number box beside it, and the text on the preview follows while it moves.
  const twins = [...settings.querySelectorAll('[data-twin]')];
  function paintTwin(field) {
    const range = twins.find(({ dataset }) => dataset.twin === field.id);
    if (!range || range.matches(':active')) return;
    range.value = field.value;
    fillRange(range);
  }
  for (const range of twins) {
    const field = $(range.dataset.twin);
    range.addEventListener('input', () => {
      field.value = range.value;
      fillRange(range);
      const entry = editable();
      if (!entry) return;
      const value = field.valueAsNumber / (field.dataset.percent !== undefined || field.id === 'title-opacity' ? 100 : 1);
      sliding = { title: entry.clip.id, look: field.id === 'title-size' ? { layout: { scale: value } } : { [field.dataset.look ?? 'opacity']: value } };
      pause();
      showTime(shownAt);
    });
    range.addEventListener('change', (event) => {
      event.stopPropagation();
      sliding = undefined;
      field.dispatchEvent(new Event('change', { bubbles: true }));
      showTime(shownAt);
    });
  }
  $('title-letters').addEventListener('click', (event) => {
    const button = event.target.closest('[data-letters]');
    const entry = editable();
    if (!button || !entry) return;
    const letters = button.getAttribute('aria-pressed') === 'true' ? undefined : button.dataset.letters;
    update(entry.clip, { appearance: normalizeCaptionAppearance({ ...entry.clip.appearance, letters }) });
  });
  $('title-bubble-cards').addEventListener('click', (event) => {
    const shape = event.target.closest('[data-bubble]')?.dataset.bubble;
    const entry = editable();
    if (shape === undefined || !entry) return;
    const before = normalizeCaptionAppearance(entry.clip.appearance);
    // White letters on a white bubble cannot be read, so the letters turn dark or light when they are too close to it.
    // The outline goes too: on a bubble it only makes them thicker. Without a bubble the style's own look comes back.
    const next = { ...before, bubble: shape ? { shape } : undefined };
    const filled = shape && !textBubbles[shape].line && !textBubbles[shape].open;
    if (filled && alike(before.color, textBubbles[shape].color)) next.color = lightOf(textBubbles[shape].color) > 0.5 ? dark : '#ffffff';
    if (filled) next.stroke = 0;
    else if (before.bubble && before.stroke === 0) { next.stroke = undefined; if (before.color === dark) next.color = undefined; }
    update(entry.clip, { appearance: normalizeCaptionAppearance(next) });
  });
  $('title-bubble-color').addEventListener('change', (event) => {
    event.stopPropagation();
    const entry = editable();
    if (entry?.clip.appearance.bubble) update(entry.clip, { appearance: normalizeCaptionAppearance({ ...entry.clip.appearance, bubble: { ...entry.clip.appearance.bubble, color: event.target.value } }) });
  });
  // The round arrow of a section puts its settings back to what the style brings.
  function reset(name) {
    const entry = editable();
    if (!entry) return;
    const appearance = normalizeCaptionAppearance(entry.clip.appearance);
    if (name === 'title-stroke') update(entry.clip, { appearance: normalizeCaptionAppearance({ ...appearance, outline: undefined, stroke: undefined }) });
    else {
      const { angle: turned, ...layout } = appearance.layout;
      const keys = entry.clip.keys && Object.fromEntries(Object.entries(entry.clip.keys).filter(([key]) => !['x', 'y', 'angle'].includes(key)));
      update(entry.clip, { keys: keys && Object.keys(keys).length ? keys : undefined, appearance: normalizeCaptionAppearance({ ...appearance, layout: { ...layout, x: 50, y: 50, alignment: 5 } }) });
    }
  }
  // A style brings its own colors, font and animation. The text keeps its place and size.
  for (const grid of [styles, $('title-boxes')]) grid.addEventListener('click', (event) => {
    const chosen = event.target.closest('[data-style]')?.dataset.style;
    const entry = selection();
    if (!chosen || !entry || entry.track.locked) return;
    const { layout, bubble, underline, letters, align, line, curve } = normalizeCaptionAppearance(entry.clip.appearance);
    update(entry.clip, { appearance: normalizeCaptionAppearance({ style: chosen, layout, underline, letters, align, line, curve, ...(!captionStyles[chosen].box && { bubble }) }) });
  });
  moves.addEventListener('change', change);
  text.addEventListener('focus', () => { textInputGroup = { kind: 'title-text' }; });
  text.addEventListener('input', () => {
    const entry = editable();
    const words = text.value.trim();
    if (entry && (words || entry.clip.shape) && words !== entry.clip.text) update(entry.clip, { text: words }, undefined, textInputGroup);
  });
  text.addEventListener('blur', () => { textInputGroup = undefined; });
  text.addEventListener('keydown', (event) => {
    if (event.ctrlKey && event.key === 'Enter') { event.preventDefault(); text.blur(); }
  });

  overlay.addEventListener('pointerdown', (event) => {
    const block = event.target.closest('[data-title]');
    if (!block || event.button !== 0 || drag) return;
    event.preventDefault();
    pause();
    select(block.dataset.title);
    const entry = selection();
    if (!entry || entry.track.locked) return;
    begin(event, entry, 'move', guides.boxOf(block, overlay));
    if (drag) overlay.setPointerCapture(event.pointerId);
  });
  // The part beyond the edge of the video is not drawn, but the frame around it is, and it moves the text as well.
  outside.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag || !framed?.middle) return;
    event.preventDefault();
    pause();
    begin(event, framed, 'move', guides.boxOf(blocks.get(framed.clip.id).element, overlay));
    if (drag) overlay.setPointerCapture(event.pointerId);
  });
  outside.addEventListener('dblclick', (event) => event.stopPropagation());
  function begin(event, entry, kind, box) {
    const { left, top, width, height } = overlay.getBoundingClientRect();
    if (!width || !height) return;
    const { clip } = entry;
    const middle = kind !== 'move' && { x: left + framed.middle.x * width, y: top + framed.middle.y * height };
    drag = { kind, box, middle, wide: frame.offsetWidth, id: event.pointerId, title: clip.id, free: Boolean(clip.keys?.x || clip.keys?.y), animated: Boolean(clip.keys?.angle),
      layout: now(entry).layout, x: event.clientX, y: event.clientY, width, height };
  }
  controls.addEventListener('pointerdown', (event) => {
    const kind = event.target.closest('[data-grip]')?.dataset.grip;
    if (!kind || event.button !== 0 || drag || !framed?.middle) return;
    event.preventDefault();
    pause();
    begin(event, framed, kind);
    if (drag) controls.setPointerCapture(event.pointerId);
  });
  controls.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId || drag.kind === 'move') return;
    const { kind, layout, middle, animated } = drag;
    const [before, after] = [drag, { x: event.clientX, y: event.clientY }].map(({ x, y }) => ({ x: x - middle.x, y: y - middle.y }));
    if (kind === 'width') {
      // The lines get as wide as the pointer is away from where the text is held.
      const lean = (layout.angle ?? 0) * Math.PI / 180;
      const { horizontal } = captionPlacement(layout);
      const middleAt = drag.wide / 2;
      const along = Math.abs(after.x * Math.cos(lean) + after.y * Math.sin(lean));
      const wide = horizontal === 'center' ? along * 2 : along + middleAt;
      drag.width100 = Math.round(Math.max(wrapLimits[0], Math.min(wrapLimits[1], wide / drag.width * 100)));
      drag.next = { width: drag.width100 };
    } else if (kind === 'scale') {
      const grown = layout.scale * Math.hypot(after.x, after.y) / Math.max(1, Math.hypot(before.x, before.y));
      drag.next = { scale: Math.round(Math.max(textSizeLimits[0], Math.min(textSizeLimits[1], grown))) };
    } else drag.next = { angle: Math.max(-720, Math.min(720, turned(layout.angle ?? 0, before, after, { free: event.ctrlKey, animated }))) };
    showTime(shownAt);
  });
  frame.querySelector('.picture-remove').addEventListener('click', () => { if (framed) remove(); });
  overlay.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId || drag.kind !== 'move') return;
    const { layout, x, y, width, height, free, box } = drag;
    const [right, down1] = [(event.clientX - x) / width, (event.clientY - y) / height];
    const by = guides.snap({ left: box.left + right, right: box.right + right, top: box.top + down1, bottom: box.bottom + down1 }, { width, height }, event.ctrlKey);
    const place = { x: layout.x + (right + by.x) * 100, y: layout.y + (down1 + by.y) * 100 };
    // A text that moves can go anywhere, a still one stays inside the picture.
    const { x: across, y: down } = free ? { x: Math.max(-100, Math.min(200, place.x)), y: Math.max(-100, Math.min(200, place.y)) } : normalizeCaptionLayout({ ...layout, ...place });
    drag.next = { x: across, y: down };
    showTime(shownAt);
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const { next } = drag;
    drag = undefined;
    guides.letGo();
    showTime(shownAt);
    if (event.type === 'pointerup' && next) { if (next.width) looks.save({ layout: { ...editable()?.clip.appearance.layout, width: next.width } }); else edit(next); }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) for (const layer of [overlay, controls]) layer.addEventListener(type, endDrag);
  controls.addEventListener('dblclick', (event) => event.stopPropagation());
  // A font that arrives late changes the size of the text.
  document.fonts.addEventListener('loadingdone', placeFrame);
  overlay.addEventListener('dblclick', (event) => {
    if (event.target.closest('[data-title]')) event.stopPropagation();
  });

  return { render, showTime, reset, paintTwin,
    // Shows the box around this entry, or none.
    frame(entry) { if (drag) return; framed = entry && { ...entry }; placeFrame(); },
    refreshFonts: () => fillFonts(font), setTimeline(titles) { timeline = titles; } };
}
