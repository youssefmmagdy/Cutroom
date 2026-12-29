// Animations as moving cards: In, Out and Loop, each with its own grid. The lists behind the cards keep the choice,
// so a click does the same as choosing from a list.
import { normalizeCaptionAppearance, textMotion, textState } from './caption-styles.js';
import { clipMotion } from './project-model.js';
import { createChoiceCards } from './setting-rows.js';

const star = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.7 5.8 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8Z"/></svg>';
const nothing = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m5.700 5.700 12.600 12.600"/></svg>';
const sample = 'ABC 123';
const typed = ['words', 'type'];
const shown = 3;
// How long a card moves before it starts again. The end of it stands still.
const cycle = 1.1;

// Where the drawing on a card stands `time` seconds into its round. `x` and `y` are in sizes of the drawing.
export function titlePose(part, kind, time) {
  const look = normalizeCaptionAppearance({ animation: part === 'in' ? kind : 'none', exit: part === 'out' ? kind : 'none', ...(part === 'loop' && { loop: { kind } }) });
  const state = textState({ text: sample, start: 0, end: shown }, look, part === 'out' ? Math.min(shown, shown - cycle + 0.2 + time) : time);
  return { tall: 1, ...textMotion(state), ...(typed.includes(kind) && { text: sample.slice(0, state.shown) }) };
}
export function clipPose(part, kind, time) {
  const motion = { kind, duration: 0.7 };
  const at = part === 'out' ? Math.min(shown, shown - cycle + 0.2 + time) : time;
  const pose = clipMotion(part === 'in' ? { motionIn: motion } : part === 'out' ? { motionOut: motion } : { motionLoop: { kind, duration: 1.4 } }, at, shown - at);
  return { ...pose, x: pose.x * 2.4, y: pose.y * 2.4, blur: pose.blur * 0.25 };
}

// The moment that shows best what a card does while nothing moves.
export function stillTime(pose, part, kind) {
  let best = { time: 0, score: -1 };
  for (let step = 0; step <= 60; step++) {
    const time = step / 60 * cycle;
    const { x, y, scale, wide, tall, angle, blur, opacity, text } = pose(part, kind, time);
    const size = [scale * wide, scale * tall].map(Math.abs);
    if (opacity < 0.4 || Math.abs(x) > 0.7 || Math.abs(y) > 0.7 || Math.min(...size) < 0.25 || Math.max(...size) > 1.9 || text === '') continue;
    const score = Math.abs(x) + Math.abs(y) + size.reduce((sum, side) => sum + Math.abs(side - 1), 0) + Math.abs(Math.sin(angle)) + blur * 3 + 1 - opacity + (text === undefined ? 0 : 1 - text.length / sample.length);
    if (score > best.score + 1e-6) best = { time, score };
  }
  return best.time;
}

// `parts` are { id, name, select, time }: the list with the choice and the label with its length, if it has one.
// `chosen` hears which part got a new animation.
export function createMotionCards(holder, parts, pose, chosen) {
  const tabs = document.createElement('div');
  tabs.className = 'segments motion-parts';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Which animation');
  holder.append(tabs);
  const choices = createChoiceCards(holder, { key: `stars-${holder.id}`, label: 'animations', draw: drawCard, choose });
  let open = parts[0];
  let skipped = false;
  let turn = 0;

  for (const part of parts) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = part.name;
    button.addEventListener('click', () => { open = part; render(skipped); });
    tabs.append(button);
  }

  function place(card, kind, time) {
    const { x, y, scale, wide, tall, angle, blur, opacity, text } = pose(open.id, kind, time);
    const drawing = card.querySelector('i');
    if (drawing.classList.contains('is-text')) drawing.textContent = text ?? sample;
    drawing.style.transform = `translate(${x}em, ${y}em) rotate(${angle}rad) scale(${scale * wide}, ${scale * tall})`;
    drawing.style.opacity = opacity;
    drawing.style.filter = blur ? `blur(${blur}em)` : '';
  }
  function play(card, kind) {
    const mine = ++turn;
    const part = open.id;
    const from = performance.now();
    const step = (now) => {
      if (mine !== turn || !card.isConnected) return;
      const time = Math.max(0, now - from) / 1000;
      place(card, kind, part === 'loop' ? time : time % cycle);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Words show their movement on letters, everything else on a star.
  function drawCard(value, name, card) {
    const part = open;
    const none = !value || value === 'none';
    const face = document.createElement('span');
    face.innerHTML = `<i${!none && letters() ? ' class="is-text"' : ''}>${none ? nothing : letters() ? sample : star}</i>`;
    if (none) return face;
    const still = stillTime(pose, part.id, value);
    queueMicrotask(() => place(card, value, still));
    for (const start of ['pointerenter', 'focus']) card.addEventListener(start, () => play(card, value));
    for (const stop of ['pointerleave', 'blur']) card.addEventListener(stop, () => { turn++; place(card, value, still); });
    return face;
  }
  const letters = () => pose === titlePose && !skipped;
  function choose(card) {
    const part = open;
    // The empty choice has a name of its own in some lists.
    const value = card || ([...part.select.options].some((option) => option.value === '') ? '' : 'none');
    if (part.select.value === value) return;
    part.select.value = value;
    part.select.dispatchEvent(new Event('change', { bubbles: true }));
    if (value && value !== 'none') chosen(part.id);
  }

  // `sticker` leaves out what only makes sense for words.
  function render(sticker = false) {
    skipped = sticker;
    parts.forEach((part, index) => {
      const button = tabs.children[index];
      button.setAttribute('aria-selected', String(part === open));
      button.setAttribute('aria-pressed', String(part === open));
      button.classList.toggle('is-set', Boolean(part.select.value) && part.select.value !== 'none');
      if (part.time) part.time.hidden = part !== open || !button.classList.contains('is-set');
      if (part.more) part.more.hidden = part !== open || !button.classList.contains('is-set');
    });
    const items = [...open.select.options].filter(({ value }) => !skipped || !typed.includes(value)).map(({ value, text }) => [value === 'none' ? '' : value, text]);
    choices.render({ items, group: `${open.id}${sticker ? '-sticker' : ''}`, value: open.select.value === 'none' ? '' : open.select.value });
  }
  return { render };
}
