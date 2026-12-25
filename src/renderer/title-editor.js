import { captionAnimations, captionExits, captionLoops, captionStyles, normalizeCaptionAppearance } from './caption-styles.js';
import { chooseFont, createTextBlock, fillFonts, paintStyle, paintTextPosition } from './text-layer.js';

const $ = (id) => document.getElementById(id);

export function createTitleEditor({ selection, update, select, pause, invalid, shiftOf }) {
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
  loop.add(new Option('None', ''));
  for (const [id, label] of Object.entries(captionLoops)) loop.add(new Option(label, id));
  const blocks = new Map();
  let timeline = [];
  let drag;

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
  }

  function showTime(position) {
    const active = new Set();
    for (const cue of timeline) {
      if (position < cue.start || position >= cue.end) continue;
      active.add(cue.id);
      let block = blocks.get(cue.id);
      if (!block) {
        block = createTextBlock();
        block.element.dataset.title = cue.id;
        blocks.set(cue.id, block);
      }
      block.element.style.zIndex = cue.layer;
      block.paint(cue, cue.appearance, position - cue.start);
      // `translate` and `scale` leave the text's own place and movement alone.
      const shift = cue.follow && shiftOf(cue, position);
      block.element.style.translate = shift ? `${shift.x}px ${shift.y}px` : '';
      block.motion.style.scale = shift && shift.scale !== 1 ? shift.scale : '';
      if (!block.element.isConnected) overlay.append(block.element);
    }
    for (const [id, block] of blocks) {
      if (!active.has(id)) { block.element.remove(); blocks.delete(id); }
    }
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
    } else {
      const next = event.target === scale ? { layout: { ...appearance.layout, scale: scale.valueAsNumber } }
        : event.target === angle ? { layout: { ...appearance.layout, angle: angle.valueAsNumber || 0 } }
          : event.target === loop ? { loop: { kind: loop.value } }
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
    const { width, height } = overlay.getBoundingClientRect();
    if (!width || !height) return;
    const { clip } = entry;
    const appearance = normalizeCaptionAppearance(clip.appearance);
    drag = { id: event.pointerId, block, clip, appearance, x: event.clientX, y: event.clientY, width, height };
    overlay.setPointerCapture(event.pointerId);
  });
  overlay.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const { appearance, x, y, width, height, block } = drag;
    const layout = { ...appearance.layout, x: appearance.layout.x + (event.clientX - x) * 100 / width,
      y: appearance.layout.y + (event.clientY - y) * 100 / height };
    drag.next = normalizeCaptionAppearance({ ...appearance, layout });
    paintTextPosition(block, drag.next.layout);
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const { clip, appearance, next, block } = drag;
    drag = undefined;
    paintTextPosition(block, appearance.layout);
    if (event.type === 'pointerup' && next) update(clip, { appearance: next });
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) overlay.addEventListener(type, endDrag);
  overlay.addEventListener('dblclick', (event) => {
    if (event.target.closest('[data-title]')) event.stopPropagation();
  });

  return { render, showTime, refreshFonts: () => fillFonts(font), setTimeline(titles) { timeline = titles; } };
}
