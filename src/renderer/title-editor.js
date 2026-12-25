import { captionAnimations, captionExits, captionLoops, captionStyles, isSticker, normalizeCaptionAppearance, normalizeCaptionLayout, textSizeLimits } from './caption-styles.js';
import { keepButtons, turned } from './guides.js';
import { createMotionCards, titlePose } from './motion-cards.js';
import { chooseFont, createTextBlock, fillFonts, paintStyle } from './text-layer.js';

const $ = (id) => document.getElementById(id);

export function createTitleEditor({ selection, update, edit, now, select, pause, invalid, shiftOf, remove, rehearse, guides }) {
  const settings = $('title-settings');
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
  for (const [id, { label }] of Object.entries(captionStyles)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.style = id;
    const sample = document.createElement('span');
    sample.className = 'caption-style-sample caption-look';
    sample.setAttribute('aria-hidden', 'true');
    const ink = document.createElement('span');
    ink.className = 'caption-ink';
    ink.textContent = 'Text';
    sample.append(ink);
    paintStyle(sample, normalizeCaptionAppearance({ style: id }));
    const name = document.createElement('small');
    name.textContent = label;
    button.append(sample, name);
    styles.append(button);
  }
  for (const [id, label] of Object.entries(captionAnimations)) animation.add(new Option(label, id));
  for (const [id, label] of Object.entries(captionExits)) exit.add(new Option(label, id));
  fillFonts(font);
  const loop = $('title-loop');
  const loopTime = $('title-loop-time');
  const angle = $('title-angle');
  // These can have keyframes, so they are changed at the playhead.
  const movable = { 'title-x': 'x', 'title-y': 'y', 'title-size': 'scale', 'title-angle': 'angle', 'title-opacity': 'opacity' };
  loop.add(new Option('None', ''));
  for (const [id, label] of Object.entries(captionLoops)) loop.add(new Option(label, id));
  const cards = createMotionCards($('title-motion-cards'), [{ id: 'in', name: 'In', select: animation }, { id: 'out', name: 'Out', select: exit },
    { id: 'loop', name: 'Loop', select: loop, time: loopTime.closest('label') }], titlePose, rehearse);
  const controls = $('title-controls');
  const frame = $('title-frame');
  const blocks = new Map();
  let timeline = [];
  let drag;
  let shownAt = 0;
  let framed;
  // A text that is being dragged, sized or turned is drawn the way the pointer holds it.
  function held(cue) {
    if (drag?.title !== cue.id || !drag.next) return cue;
    const [keys, layout] = [{ ...cue.keys }, { ...cue.appearance.layout }];
    for (const [name, value] of Object.entries(drag.next)) {
      if (cue.keys?.[name] || drag.free && ['x', 'y'].includes(name)) keys[name] = [{ time: 0, value }];
      else layout[name] = value;
    }
    return { ...cue, ...(cue.keys && { keys }), appearance: { ...cue.appearance, layout } };
  }

  function render(entry) {
    settings.hidden = moves.hidden = !entry;
    settings.disabled = moves.disabled = !entry || entry.track.locked;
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
    for (const button of styles.children) button.setAttribute('aria-pressed', String(button.dataset.style === appearance.style));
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
    angle.value = appearance.layout.angle ?? 0;
    loop.value = appearance.loop?.kind ?? '';
    loopTime.disabled = !appearance.loop;
    loopTime.value = appearance.loop?.duration ?? 1;
    box.disabled = !boxed;
    box.value = appearance.box ?? boxed?.color ?? '#000000';
    const sticker = isSticker(clip.text);
    $('title-legend').textContent = sticker ? 'Sticker' : 'Text';
    settings.classList.toggle('is-sticker', sticker);
    cards.render(sticker);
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
      block.paint(cue, cue.appearance, position - cue.start, cue.follow && shiftOf(cue, position));
      if (!block.element.isConnected) overlay.append(block.element);
    }
    for (const [id, block] of blocks) {
      if (!active.has(id)) { block.element.remove(); blocks.delete(id); }
    }
    placeFrame();
  }

  // The box around the selected text, with corners for its size. It stays around the place of the text while an animation moves it.
  function placeFrame() {
    const block = framed && blocks.get(framed.clip.id);
    controls.hidden = !block?.element.isConnected;
    if (controls.hidden) return;
    const { element, motion, ink } = block;
    const [rotate, transform] = [element.style.rotate, motion.style.transform];
    element.style.rotate = '0deg';
    motion.style.transform = 'none';
    const [all, whole, text] = [overlay, element, ink].map((item) => item.getBoundingClientRect());
    const origin = getComputedStyle(element).transformOrigin.split(' ').map(parseFloat);
    const [wide, high] = [element.offsetWidth, element.offsetHeight];
    element.style.rotate = rotate;
    motion.style.transform = transform;
    if (!all.width || !wide || !high) { controls.hidden = true; return; }
    const angle = drag?.next?.angle ?? now(framed).layout.angle ?? 0;
    // The text turns around its own fixed point, which is not always its middle.
    const pivot = { x: whole.left + origin[0] * whole.width / wide, y: whole.top + origin[1] * whole.height / high };
    const from = { x: text.left + text.width / 2 - pivot.x, y: text.top + text.height / 2 - pivot.y };
    const [cos, sin] = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)];
    framed.middle = { x: (pivot.x + from.x * cos - from.y * sin - all.left) / all.width, y: (pivot.y + from.x * sin + from.y * cos - all.top) / all.height };
    Object.assign(frame.style, { left: `${framed.middle.x * 100}%`, top: `${framed.middle.y * 100}%`, width: `${text.width / all.width * 100}%`,
      height: `${text.height / all.height * 100}%`, transform: `translate(-50%, -50%) rotate(${angle}deg)` });
    if (!drag) keepButtons(frame);
  }

  const valueOf = (field) => field.type === 'checkbox' ? field.checked : field.dataset.percent === undefined ? field.value
    : Number.isFinite(field.valueAsNumber) ? field.valueAsNumber / 100 : undefined;

  function change(event) {
    const entry = selection();
    if (!entry || entry.track.locked) return;
    const { clip } = entry;
    const appearance = normalizeCaptionAppearance(clip.appearance);
    if (event.target === text) {
      if (text.value.trim()) update(clip, { text: text.value.trim() });
      else { text.value = clip.text; invalid('Enter some text.'); }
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
  settings.addEventListener('change', change);
  // A style brings its own colors, font and animation. The text keeps its place and size.
  styles.addEventListener('click', (event) => {
    const chosen = event.target.closest('[data-style]')?.dataset.style;
    const entry = selection();
    if (!chosen || !entry || entry.track.locked) return;
    const { layout } = normalizeCaptionAppearance(entry.clip.appearance);
    update(entry.clip, { appearance: normalizeCaptionAppearance({ style: chosen, layout }) });
  });
  moves.addEventListener('change', change);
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
  function begin(event, entry, kind, box) {
    const { left, top, width, height } = overlay.getBoundingClientRect();
    if (!width || !height) return;
    const { clip } = entry;
    const middle = kind !== 'move' && { x: left + framed.middle.x * width, y: top + framed.middle.y * height };
    drag = { kind, box, middle, id: event.pointerId, title: clip.id, free: Boolean(clip.keys?.x || clip.keys?.y), animated: Boolean(clip.keys?.angle),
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
    if (kind === 'scale') {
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
    if (event.type === 'pointerup' && next) edit(next);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) for (const layer of [overlay, controls]) layer.addEventListener(type, endDrag);
  controls.addEventListener('dblclick', (event) => event.stopPropagation());
  // A font that arrives late changes the size of the text.
  document.fonts.addEventListener('loadingdone', placeFrame);
  overlay.addEventListener('dblclick', (event) => {
    if (event.target.closest('[data-title]')) event.stopPropagation();
  });

  return { render, showTime,
    // Shows the box around this entry, or none.
    frame(entry) { if (drag) return; framed = entry && { ...entry }; placeFrame(); },
    refreshFonts: () => fillFonts(font), setTimeline(titles) { timeline = titles; } };
}
