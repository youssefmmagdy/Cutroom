// Before and after: shows the preview without its color, whole or on the left of a line that can be dragged. A kept picture can
// take the place of the one before. Only the preview is drawn this way. Exports, covers and pictures for the AI are drawn elsewhere and never see it.
import { createPainter } from './picture-painter.js';
import { createReferencePictures } from './reference-pictures.js';

const $ = (id) => document.getElementById(id);
const store = 'compare';
const between = (value, low, high) => Math.max(low, Math.min(high, value));

export function createCompare({ redraw, ...tools }) {
  let choice = { how: 'whole', line: 0.5, with: '' };
  try { choice = { ...choice, ...JSON.parse(localStorage.getItem(store)) }; } catch {}
  if (!['whole', 'split'].includes(choice.how)) choice.how = 'whole';
  choice.line = between(Number(choice.line) || 0.5, 0, 1);
  let on = false;
  // Only the chosen color of one clip, the rest in gray: { id, index }.
  let pick;
  // One more canvas for each group of pictures, while the picture is split.
  const others = [];

  function paintBefore(level, canvas, scene) {
    others[level] ??= (() => { const sheet = document.createElement('canvas'); return { sheet, paint: createPainter(sheet, { clear: level > 0 }) }; })();
    const { sheet, paint } = others[level];
    if (sheet.width !== canvas.width || sheet.height !== canvas.height) Object.assign(sheet, { width: canvas.width, height: canvas.height });
    paint({ ...scene, plain: true });
    return sheet;
  }

  // The kept picture, whole in the middle of a canvas of this size.
  let framed;
  function reference({ width, height }, image) {
    if (!image) return undefined;
    if (framed?.image === image && framed.sheet.width === width && framed.sheet.height === height) return framed.sheet;
    const sheet = Object.assign(document.createElement('canvas'), { width, height });
    const context = sheet.getContext('2d');
    const factor = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const [w, h] = [image.naturalWidth * factor, image.naturalHeight * factor];
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    framed = { image, sheet };
    return sheet;
  }

  // Lays a picture over everything left of the line.
  function coverLeft(canvas, image, part = choice.line) {
    const context = canvas.getContext('2d');
    const width = Math.round(canvas.width * part);
    context.save();
    context.resetTransform();
    context.filter = 'none';
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    context.beginPath();
    context.rect(0, 0, width, canvas.height);
    context.clip();
    context.clearRect(0, 0, width, canvas.height);
    if (image) context.drawImage(image, 0, 0);
    context.restore();
  }

  // Draws one group of pictures of the preview. `level` counts them, 0 is the lowest.
  function around(paint, canvas, scene, level) {
    if (!on) return paint(pick ? { ...scene, pick } : scene);
    const other = references.shown;
    if (other) {
      paint(pick ? { ...scene, pick } : scene);
      // Nothing of the project lies above the kept picture.
      coverLeft(canvas, level ? undefined : reference(canvas, other.image), choice.how === 'whole' ? 1 : choice.line);
      return;
    }
    if (choice.how === 'whole') return paint({ ...scene, plain: true });
    paint(pick ? { ...scene, pick } : scene);
    coverLeft(canvas, paintBefore(level, canvas, scene));
  }

  const frame = $('monitor-frame');
  const line = $('compare-line');
  function place() {
    line.style.left = `${choice.line * 100}%`;
    line.setAttribute('aria-valuenow', String(Math.round(choice.line * 100)));
  }
  function paint() {
    const split = on && choice.how === 'split';
    $('compare-open').classList.toggle('is-on', on);
    $('compare-open').setAttribute('aria-pressed', String(on));
    line.hidden = !split;
    $('compare-before').hidden = !on;
    $('compare-after').hidden = !split;
    const other = references.shown;
    $('compare-before').textContent = other?.name ?? 'Before';
    $('compare-after').textContent = other ? 'Now' : 'After';
    $('compare-note').textContent = other ? 'Only here in the preview, never in an export.' : 'Leaves out color settings, LUTs, filters and adjustment layers. Only here in the preview, never in an export.';
    // Texts lie on the picture as a page of their own.
    $('text-stage').style.clipPath = on && other ? `inset(0 0 0 ${split ? choice.line * 100 : 100}%)` : '';
    for (const field of $('compare-menu').querySelectorAll('[name=compare-how]')) field.checked = field.value === choice.how;
    place();
  }
  function set(next) {
    choice = { ...choice, ...next };
    localStorage.setItem(store, JSON.stringify(choice));
    paint();
    if (on) redraw();
  }
  function show(next) {
    on = next;
    if (!on) { others.length = 0; framed = undefined; }
    paint();
    redraw();
  }

  const references = createReferencePictures({ ...tools, chosen: () => choice.with,
    changed(id) {
      if (id !== undefined) { set({ with: id }); if (id && !on) show(true); }
      else { paint(); if (on) redraw(); }
      references.paint();
    } });
  $('compare-with').addEventListener('change', ({ target }) => { set({ with: target.value }); if (!on) show(true); references.paint(); });

  line.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    event.preventDefault();
    event.stopPropagation();
    line.setPointerCapture(event.pointerId);
    line.focus({ preventScroll: true });
  });
  line.addEventListener('pointermove', (event) => {
    if (!line.hasPointerCapture(event.pointerId)) return;
    const box = frame.getBoundingClientRect();
    set({ line: between((event.clientX - box.left) / box.width, 0, 1) });
  });
  line.addEventListener('dblclick', () => set({ line: 0.5 }));
  line.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -0.02, ArrowRight: 0.02 }[event.key];
    if (!step || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    set({ line: between(choice.line + step, 0, 1) });
  });

  const menu = (open) => { $('compare-menu').hidden = !open; $('compare-more').setAttribute('aria-expanded', String(open)); };
  $('compare-open').addEventListener('click', () => show(!on));
  $('compare-more').addEventListener('click', () => menu($('compare-menu').hidden));
  $('compare-menu').addEventListener('change', ({ target }) => { if (target.name === 'compare-how') { set({ how: target.value }); if (!on) show(true); } });
  for (const part of [$('compare-menu'), $('compare-more')]) part.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('compare-menu').hidden) { event.stopPropagation(); menu(false); $('compare-more').focus(); }
  });
  document.addEventListener('pointerdown', (event) => { if (!event.target.closest('.compare-holder')) menu(false); }, true);
  paint();

  return {
    around, references, toggle: () => show(!on),
    // Shows only what a chosen color reaches, or everything again.
    get pick() { return pick; },
    showPick(next) { if (JSON.stringify(next) === JSON.stringify(pick)) return; pick = next; redraw(); }
  };
}
