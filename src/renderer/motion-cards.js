// Animations as moving cards: In, Out and Loop, each with its own grid. The lists behind the cards keep the choice,
// so a click does the same as choosing from a list.
import { captionStyles, normalizeCaptionAppearance, textMotion, textState } from './caption-styles.js';
import { playWhile } from './card-play.js';
import { createCardQueue } from './card-queue.js';
import { moveLook } from './clip-looks.js';
import { loopGroups, moreLoops, moreMotions, motionGroups } from './clip-movement.js';
import { clipMotion } from './project-model.js';
import { createChoiceCards } from './setting-rows.js';
import { createTextBlock } from './text-layer.js';
import { textLoops, textMoves } from './text-moves.js';

const star = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.7 5.8 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8Z"/></svg>';
const nothing = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m5.700 5.700 12.600 12.600"/></svg>';
const sample = 'ABC 123';
const typed = ['words', 'type', ...Object.keys(textMoves).filter((id) => !textMoves[id].at)];
const shown = 3;
// How long a card moves before it starts again. The end of it stands still.
const cycle = 1.1;

// A star moves as a whole, so it needs the movement without parts.
const titleLook = (part, kind, parts = { by: 'all' }) => normalizeCaptionAppearance({ style: 'plain', animation: part === 'in' ? kind : 'none', exit: part === 'out' ? kind : 'none', ...(part === 'loop' && { loop: { kind } }),
  ...(parts && { inParts: parts, outParts: parts, loopParts: parts }) });
const sizeOf = (points) => points.reduce((sum, [x, y], index) => { const [right, down] = points[(index + 1) % points.length]; return sum + (x * down - right * y) / 2; }, 0);
// Where the drawing on a card stands `time` seconds into its round. `x` and `y` are in sizes of the drawing.
export function titlePose(part, kind, time) {
  const state = textState({ text: sample, start: 0, end: shown }, titleLook(part, kind), part === 'out' ? Math.min(shown, shown - cycle + 0.2 + time) : time);
  const { high, skew = 0, light = 1, fringe = 0, across = 0, down = 0, clip, pivot, bar, slot, ...pose } = textMotion(state);
  return { ...pose, x: pose.x + across, y: pose.y + down, tall: high, skew, light, fringe, cut: clip ? 1 - Math.abs(sizeOf(clip)) : 0, ...(clip && { clip: clip.map((spot) => spot.map((side) => `${(side * 100).toFixed(1)}%`).join(' ')).join() }),
    ...(typed.includes(kind) && { text: (state.text ?? sample).slice(0, state.shown) }) };
}
export function clipPose(part, kind, time) {
  const motion = { kind, duration: 0.7 };
  const at = part === 'out' ? Math.min(shown, shown - cycle + 0.2 + time) : time;
  const pose = clipMotion(part === 'in' ? { motionIn: motion } : part === 'out' ? { motionOut: motion } : { motionLoop: { kind, duration: 1.4 } }, part === 'loop' ? at % (2.8 * shown) : at, shown - at);
  return { ...pose, x: pose.x * 2.4, y: pose.y * 2.4, blur: pose.blur * 0.25 };
}

// The moment that shows best what a card does while nothing moves.
export function stillTime(pose, part, kind) {
  // What bends or cuts the picture shows best half way.
  if (pose(part, kind, 0.4).looks) return part === 'loop' ? 0.28 : part === 'in' ? 0.36 : cycle - 0.55;
  let best = { time: 0, score: -1 };
  for (let step = 0; step <= 60; step++) {
    const time = step / 60 * cycle;
    const { x, y, scale, wide, tall, angle, blur, opacity, text, skew = 0, light = 1, fringe = 0, cut = 0 } = pose(part, kind, time);
    const size = [scale * wide, scale * tall].map(Math.abs);
    if (opacity < 0.4 || Math.abs(x) > 0.7 || Math.abs(y) > 0.7 || Math.min(...size) < 0.25 || Math.max(...size) > 1.9 || text === '' || cut > 0.75) continue;
    const score = Math.abs(x) + Math.abs(y) + size.reduce((sum, side) => sum + Math.abs(side - 1), 0) + Math.abs(Math.sin(angle)) + blur * 3 + 1 - opacity + cut + Math.abs(skew) + Math.abs(light - 1) + Math.abs(fringe) * 3 + (text === undefined ? 0 : 1 - text.length / sample.length);
    if (score > best.score + 1e-6) best = { time, score };
  }
  return best.time;
}

// The picture on the cards of clips: the cliffs from the library. Nothing until it is read.
const side = 124;
let picture;
function samplePicture() {
  if (picture !== undefined) return picture;
  picture = null;
  const sheet = Object.assign(document.createElement('canvas'), { width: 240, height: 180 });
  const context = sheet.getContext('2d');
  context.fillStyle = '#5f9d6a';
  context.fillRect(0, 0, 240, 180);
  const photo = new Image();
  photo.src = '/sea/headland.jpg';
  photo.decode().then(() => {
    const wide = photo.naturalHeight * 4 / 3;
    context.filter = 'brightness(1.2) saturate(1.2)';
    context.imageSmoothingQuality = 'high';
    context.drawImage(photo, (photo.naturalWidth - wide) / 2, 0, wide, photo.naturalHeight, 0, 0, 240, 180);
  }).catch(() => {}).then(() => { picture = sheet; });
  return picture;
}
// The picture as the clip's movement has it at this moment. `sheet` is a canvas of the same size for what bends it.
let bent;
function paintPose(context, { x, y, scale, wide, tall, angle, blur, opacity, looks }) {
  bent ??= Object.assign(document.createElement('canvas'), { width: side, height: side }).getContext('2d');
  const [w, h] = [side * 0.72, side * 0.54];
  bent.reset();
  bent.translate(side / 2 + x / 2.4 * side, side / 2 + y / 2.4 * side);
  bent.rotate(angle);
  bent.scale(scale * wide, scale * tall);
  if (blur > 0.004) bent.filter = `blur(${blur * side * 0.1}px)`;
  if (samplePicture()) bent.drawImage(samplePicture(), -w / 2, -h / 2, w, h);
  bent.filter = 'none';
  if (looks) moveLook(bent, looks, { x: side / 2 + x / 2.4 * side, y: side / 2 + y / 2.4 * side, w: Math.abs(w * scale * wide), h: Math.abs(h * scale * tall), angle });
  context.clearRect(0, 0, side, side);
  context.globalAlpha = Math.max(0, Math.min(1, opacity));
  context.drawImage(bent.canvas, 0, 0);
}

// `parts` are { id, name, select, time }: the list with the choice and the label with its length, if it has one.
// `chosen` hears which part got a new animation.
export function createMotionCards(holder, parts, pose, chosen) {
  const tabs = document.createElement('div');
  tabs.className = 'segments motion-parts';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Which animation');
  // The length stays in view while the cards scroll.
  const head = Object.assign(document.createElement('div'), { className: 'motion-head' });
  head.append(tabs, ...parts.flatMap(({ time }) => time ?? []));
  holder.append(head);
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
    if (words.has(card)) return words.get(card)(time);
    const now = pose(open.id, kind, time);
    const art = card.querySelector('canvas');
    if (art) { paintPose(art.getContext('2d'), now); return; }
    const { x, y, scale, wide, tall, angle, blur, opacity, skew = 0, clip } = now;
    const drawing = card.querySelector('i');
    drawing.style.transform = `translate(${x}em, ${y}em) rotate(${angle}rad) matrix(1, 0, ${skew}, 1, 0, 0) scale(${scale * wide}, ${scale * tall})`;
    drawing.style.clipPath = clip ? `polygon(${clip})` : '';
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

  // With this many, a card is drawn when it comes into view.
  const whenSeen = createCardQueue();
  // Words show their movement on words, drawn as in the picture.
  const words = new WeakMap();
  function drawWords(part, kind, card) {
    const face = document.createElement('span');
    const stage = Object.assign(document.createElement('i'), { className: 'text-stage' });
    face.append(stage);
    const own = (part === 'loop' ? textLoops : textMoves)[kind];
    const long = own?.time ?? 0.9;
    const still = !own ? stillTime(pose, part, kind) : part === 'loop' ? long * 0.36 : part === 'out' ? cycle - 0.2 - long * 0.45 : long * 0.45;
    const look = { ...titleLook(part, kind, null), layout: { x: 50, y: 50, alignment: 5, scale: 21 / captionStyles.plain.size, width: 100 } };
    const item = { text: sample, start: 0, end: shown };
    let block;
    words.set(card, (time = still) => {
      if (!block) { block = createTextBlock(); stage.append(block.element); }
      block.paint(item, look, part === 'out' ? Math.min(shown - 0.001, shown - cycle + 0.2 + time) : time);
    });
    whenSeen(card, () => words.get(card)());
    return face;
  }
  // Clips move a small picture, and stickers a star.
  function drawCard(value, name, card) {
    const part = open;
    const none = !value || value === 'none';
    const wordy = !none && letters();
    const clips = !none && pose === clipPose;
    const face = wordy ? drawWords(part.id, value, card) : document.createElement('span');
    if (clips) face.append(Object.assign(document.createElement('canvas'), { width: side, height: side }));
    else if (!wordy) face.innerHTML = `<i>${none ? nothing : star}</i>`;
    if (none) return face;
    const still = wordy ? undefined : stillTime(pose, part.id, value);
    // The cards of the other parts are gone by then.
    if (clips) whenSeen(card, () => { if (!samplePicture()) return false; if (part === open) place(card, value, still); });
    else if (!wordy) queueMicrotask(() => place(card, value, still));
    playWhile(card, () => play(card, value), () => { turn++; place(card, value, still); });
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

  const about = (part, kind) => part === 'loop' ? [loopGroups[kind], moreLoops[kind]?.[3]] : [motionGroups[kind], moreMotions[kind]?.[2]];
  // `sticker` leaves out what only makes sense for words.
  function render(sticker = false) {
    skipped = sticker;
    parts.forEach((part, index) => {
      const button = tabs.children[index];
      button.setAttribute('aria-selected', String(part === open));
      button.setAttribute('aria-pressed', String(part === open));
      button.classList.toggle('is-set', Boolean(part.select.value) && part.select.value !== 'none');
      if (part.time) {
        part.time.hidden = part !== open;
        for (const input of part.time.querySelectorAll('input')) input.disabled = !button.classList.contains('is-set');
      }
      if (part.more) part.more.hidden = part !== open || !button.classList.contains('is-set');
    });
    // Clips have a table with the group and a few words for each card, texts have headings in their list.
    const extra = ({ value, parentElement }) => pose !== clipPose ? [parentElement.label] : value && value !== 'none' ? about(open.id, value) : [];
    const items = [...open.select.options].filter(({ value }) => !skipped || !typed.includes(value) && value !== 'accordion').map((option) => [option.value === 'none' ? '' : option.value, option.text, ...extra(option)]);
    choices.render({ items, group: `${open.id}${sticker ? '-sticker' : ''}`, value: open.select.value === 'none' ? '' : open.select.value });
  }
  return { render };
}
