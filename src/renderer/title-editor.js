import { captionAnimations, captionExits, captionFonts, captionStyles, normalizeCaptionAppearance, titlePresets } from './caption-styles.js';
import { createTextBlock, paintTextPosition } from './text-layer.js';

const $ = (id) => document.getElementById(id);

export function createTitleEditor({ selection, update, select, pause, invalid }) {
  const settings = $('title-settings');
  const overlay = $('title-overlay');
  const text = $('title-text');
  const preset = $('title-preset');
  const font = $('title-font');
  const color = $('title-color');
  const scale = $('title-size');
  const style = $('title-style');
  const accent = $('title-accent');
  const animation = $('title-animation');
  const exit = $('title-exit');
  const moves = $('title-moves');
  const box = $('title-box');
  for (const [id, { label }] of Object.entries(captionStyles)) style.add(new Option(label, id));
  for (const [id, label] of Object.entries(captionAnimations)) animation.add(new Option(label, id));
  for (const [id, label] of Object.entries(captionExits)) exit.add(new Option(label, id));
  for (const [id, entry] of Object.entries(titlePresets)) preset.add(new Option(entry.label, id));
  for (const family of captionFonts) font.add(new Option(family, family));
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
    preset.value = clip.preset;
    font.value = appearance.font;
    color.value = appearance.color;
    scale.value = appearance.layout.scale;
    style.value = appearance.style;
    animation.value = appearance.animation;
    exit.value = appearance.exit ?? 'none';
    accent.value = appearance.accent ?? appearance.color;
    const boxed = captionStyles[appearance.style].box;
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
      if (!block.element.isConnected) overlay.append(block.element);
    }
    for (const [id, block] of blocks) {
      if (!active.has(id)) { block.element.remove(); blocks.delete(id); }
    }
  }

  function change(event) {
    const entry = selection();
    if (!entry || entry.track.locked) return;
    const { clip } = entry;
    const appearance = normalizeCaptionAppearance(clip.appearance);
    if (event.target === text) {
      if (text.value.trim()) update(clip, { text: text.value.trim() });
      else { text.value = clip.text; invalid('Enter title text.'); }
    } else if (event.target === preset) {
      update(clip, { preset: preset.value, appearance: normalizeCaptionAppearance(titlePresets[preset.value].appearance) });
    } else {
      const next = event.target === scale ? { layout: { ...appearance.layout, scale: scale.valueAsNumber } }
        : event.target === style ? { style: style.value, color: undefined, bold: undefined, font: undefined, accent: undefined,
          animation: undefined, stroke: undefined, outline: undefined, box: undefined }
          : { [event.target.dataset.look]: event.target.value };
      update(clip, { appearance: normalizeCaptionAppearance({ ...appearance, ...next }) });
    }
  }
  settings.addEventListener('change', change);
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

  return { render, showTime, setTimeline(titles) { timeline = titles; } };
}
