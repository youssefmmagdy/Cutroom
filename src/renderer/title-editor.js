import { captionFonts, normalizeCaptionAppearance, titlePresets } from './caption-styles.js';
import { paintStyle, paintTextPosition } from './caption-panel.js';

const $ = (id) => document.getElementById(id);

export function createTitleEditor({ selection, update, select, pause, invalid }) {
  const settings = $('title-settings');
  const overlay = $('title-overlay');
  const text = $('title-text');
  const preset = $('title-preset');
  const font = $('title-font');
  const color = $('title-color');
  const scale = $('title-size');
  for (const [id, entry] of Object.entries(titlePresets)) preset.add(new Option(entry.label, id));
  for (const family of captionFonts) font.add(new Option(family, family));
  const blocks = new Map();
  let timeline = [];
  let drag;

  function render(entry) {
    settings.hidden = !entry;
    settings.disabled = !entry || entry.track.locked;
    if (!entry) return;
    const { clip } = entry;
    const appearance = normalizeCaptionAppearance(clip.appearance);
    if (text !== document.activeElement || text.dataset.clip !== clip.id) text.value = clip.text;
    text.dataset.clip = clip.id;
    preset.value = clip.preset;
    font.value = appearance.font;
    color.value = appearance.color;
    scale.value = appearance.layout.scale;
  }

  function showTime(position) {
    const active = new Set();
    for (const cue of timeline) {
      if (position < cue.start || position >= cue.end) continue;
      active.add(cue.id);
      let block = blocks.get(cue.id);
      if (!block) {
        block = document.createElement('div');
        block.className = 'caption-positioned caption-look';
        block.dataset.title = cue.id;
        const ink = document.createElement('span');
        ink.className = 'caption-ink';
        block.append(ink);
        blocks.set(cue.id, block);
      }
      const appearance = cue.appearance;
      if (block.firstChild.textContent !== cue.text) block.firstChild.textContent = cue.text;
      block.style.zIndex = cue.layer;
      if (block.appearance !== appearance) {
        block.appearance = appearance;
        paintStyle(block, appearance);
        paintTextPosition(block, appearance.layout);
      }
      if (!block.isConnected) overlay.append(block);
    }
    for (const [id, block] of blocks) {
      if (!active.has(id)) { block.remove(); blocks.delete(id); }
    }
  }

  settings.addEventListener('change', (event) => {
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
        : { [event.target === font ? 'font' : 'color']: event.target.value };
      update(clip, { appearance: normalizeCaptionAppearance({ ...appearance, ...next }) });
    }
  });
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
