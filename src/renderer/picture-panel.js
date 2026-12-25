// The Basic settings of a picture: size, place, turn, blend and crop, with sliders, steppers, a dial and alignment.
import { animatedProperties, defaultTransform } from './project-model.js';

const $ = (id) => document.getElementById(id);
const foldsKey = 'inspector-folds';
// What the round arrow of each section puts back.
const parts = { transform: ['x', 'y', 'scale', 'tall', 'angle'], blend: ['opacity'], frame: ['left', 'right', 'top', 'bottom', 'fit', 'flipX', 'flipY'] };
const bound = (value, [low, high]) => Math.min(high, Math.max(low, value));

export function fillRange(field) {
  field.style.setProperty('--fill', `${(field.value - field.min) / (field.max - field.min) * 100}%`);
}

// `now` gives the transform at the playhead and `box` the size of the picture on the canvas, turned as it is.
export function createPicturePanel({ getEntry, now, box, change, draft, reset, blend }) {
  const panel = $('picture-settings');
  const fields = [...panel.querySelectorAll('[data-transform], [data-tall]')];
  const dial = $('angle-dial');
  // Clips whose width and height are set apart, although they are still the same.
  const apart = new Set();
  // The look of a clip before its blend section was switched off.
  const before = new Map();
  let turning;

  const isApart = ({ clip }) => apart.has(clip.id) || Boolean(clip.keys?.tall) || (clip.transform?.tall ?? 1) !== 1;
  const isBlended = ({ clip }) => Boolean(clip.blend || clip.keys?.opacity) || (clip.transform?.opacity ?? 1) !== 1;

  function paint(entry, transform) {
    const free = isApart(entry);
    for (const field of fields) {
      const value = field.dataset.tall === undefined ? transform[field.dataset.transform] : transform.scale * transform.tall;
      if (field.type === 'checkbox') field.checked = value;
      else field.value = field.dataset.percent !== undefined ? Math.round(value * 1000) / 10 : value;
      if (field.type === 'range') fillRange(field);
    }
    $('uniform-scale').setAttribute('aria-checked', String(!free));
    $('scale-name').textContent = free ? 'Scale width' : 'Scale';
    for (const row of panel.querySelectorAll('[data-apart]')) row.hidden = !free;
    dial.style.setProperty('--angle', `${transform.angle}deg`);
    $('blend-on').checked = isBlended(entry) || before.get(entry.clip.id) === 'open';
  }

  // The properties that a field changes. The height is kept as a part of the width, so both follow the same keyframes.
  function valuesOf(field, entry) {
    if (!Number.isFinite(field.valueAsNumber)) return undefined;
    let value = bound(field.valueAsNumber, [Number(field.min), Number(field.max)]);
    if (field.dataset.percent !== undefined) value /= 100;
    const { scale, tall } = now(entry);
    if (field.dataset.tall !== undefined) return { tall: bound(value / scale, animatedProperties.tall) };
    if (field.dataset.transform === 'scale' && isApart(entry)) return { scale: value, tall: bound(scale * tall / value, animatedProperties.tall) };
    return { [field.dataset.transform]: value };
  }

  panel.addEventListener('change', ({ target }) => {
    const entry = getEntry();
    if (!entry || !fields.includes(target)) return;
    const values = target.type === 'checkbox' ? { [target.dataset.transform]: target.checked } : target.tagName === 'SELECT' ? { [target.dataset.transform]: target.value } : valuesOf(target, entry);
    change(entry, values ?? {});
  });
  // Sliders show their result while they move.
  panel.addEventListener('input', ({ target }) => {
    if (target.type !== 'range') return;
    const entry = getEntry();
    fillRange(target);
    const twin = fields.find((field) => field !== target && field.dataset.transform === target.dataset.transform && field.dataset.tall === target.dataset.tall);
    if (twin) twin.value = target.value;
    if (entry) draft(entry, { ...now(entry), ...valuesOf(target, entry) });
  });

  for (const number of panel.querySelectorAll('.number')) {
    const field = number.querySelector('input');
    const steps = document.createElement('span');
    steps.className = 'steps';
    steps.append(...[['More', 1], ['Less', -1]].map(([label, way]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.className = way > 0 ? 'up' : 'down';
      button.setAttribute('aria-label', `${label}: ${field.getAttribute('aria-label')}`);
      button.addEventListener('click', () => {
        if (!Number.isFinite(field.valueAsNumber)) return;
        field.value = Math.round(bound(field.valueAsNumber + way * Number(field.dataset.step ?? 1), [Number(field.min), Number(field.max)]) * 100) / 100;
        field.dispatchEvent(new Event('change', { bubbles: true }));
      });
      return button;
    }));
    number.append(steps);
  }

  // The dial turns with the pointer around its middle. Shift holds on to steps of 15 degrees.
  const direction = (event) => {
    const { left, top, width, height } = dial.getBoundingClientRect();
    return Math.atan2(event.clientY - top - height / 2, event.clientX - left - width / 2) * 180 / Math.PI;
  };
  dial.addEventListener('pointerdown', (event) => {
    const entry = getEntry();
    if (!entry || event.button !== 0) return;
    event.preventDefault();
    turning = { id: event.pointerId, entry, last: direction(event), angle: now(entry).angle };
    dial.setPointerCapture(event.pointerId);
  });
  dial.addEventListener('pointermove', (event) => {
    if (turning?.id !== event.pointerId) return;
    const at = direction(event);
    turning.angle = bound(turning.angle + ((at - turning.last + 540) % 360) - 180, animatedProperties.angle);
    turning.last = at;
    turning.next = event.shiftKey ? Math.round(turning.angle / 15) * 15 : Math.round(turning.angle);
    dial.style.setProperty('--angle', `${turning.next}deg`);
    panel.querySelector('[data-transform=angle]').value = turning.next;
    draft(turning.entry, { ...now(turning.entry), angle: turning.next });
  });
  for (const type of ['pointerup', 'pointercancel']) dial.addEventListener(type, (event) => {
    if (turning?.id !== event.pointerId) return;
    const { entry, next } = turning;
    turning = undefined;
    change(entry, type === 'pointerup' && next !== undefined ? { angle: next } : {});
  });

  $('align-row').addEventListener('click', (event) => {
    const side = event.target.closest('[data-align]')?.dataset.align;
    const entry = getEntry();
    if (!side || !entry) return;
    const { wide, high } = box(entry, now(entry));
    const place = { left: { x: wide / 2 - 0.5 }, center: { x: 0 }, right: { x: 0.5 - wide / 2 }, top: { y: high / 2 - 0.5 }, middle: { y: 0 }, bottom: { y: 0.5 - high / 2 } }[side];
    change(entry, Object.fromEntries(Object.entries(place).map(([key, value]) => [key, bound(Math.round(value * 1e6) / 1e6, animatedProperties[key])])));
  });

  $('uniform-scale').addEventListener('click', () => {
    const entry = getEntry();
    if (!entry) return;
    if (!isApart(entry)) { apart.add(entry.clip.id); change(entry, {}); return; }
    apart.delete(entry.clip.id);
    if (entry.clip.keys?.tall || (entry.clip.transform?.tall ?? 1) !== 1) reset(entry, { tall: 1 }); else change(entry, {});
  });

  $('blend-on').addEventListener('change', ({ target }) => {
    const entry = getEntry();
    if (!entry) return;
    const { id } = entry.clip;
    const kept = before.get(id);
    before.delete(id);
    if (target.checked) {
      $('blend-section').open = true;
      if (kept && kept !== 'open') { blend(entry, kept.blend, kept.opacity); return; }
      before.set(id, 'open');
      change(entry, {});
    } else if (isBlended(entry)) {
      before.set(id, { blend: entry.clip.blend, opacity: now(entry).opacity });
      reset(entry, { opacity: 1 }, { blend: undefined });
    } else change(entry, {});
  });

  for (const button of panel.querySelectorAll('[data-reset]')) button.addEventListener('click', (event) => {
    event.preventDefault();
    const entry = getEntry();
    if (!entry) return;
    const { reset: part } = button.dataset;
    if (part === 'transform') apart.delete(entry.clip.id);
    if (part === 'blend') before.delete(entry.clip.id);
    reset(entry, Object.fromEntries(parts[part].map((name) => [name, defaultTransform[name]])), part === 'blend' ? { blend: undefined } : {});
  });

  // Each section stays open or closed the way it was left.
  let folds = {};
  try { folds = JSON.parse(localStorage.getItem(foldsKey)) ?? {}; } catch {}
  for (const fold of document.querySelectorAll('.inspector .fold')) {
    if (typeof folds[fold.dataset.fold] === 'boolean') fold.open = folds[fold.dataset.fold];
    fold.addEventListener('toggle', () => {
      folds[fold.dataset.fold] = fold.open;
      localStorage.setItem(foldsKey, JSON.stringify(folds));
    });
  }
  return { paint };
}
