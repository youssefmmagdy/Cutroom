// The keyframe controls: a diamond beside every setting that can move, the panel with the ways between keyframes,
// and the path of a movement on the preview.
import { cleanEase, clipAt, easeAt, easeHandles, easeKeys, easeOf, eases, keyLimits, keyTimes, keysAt, sameMoment, stillKeys, toggleKeysAt, valueNow } from './keyframes.js';
import { captionPlacement } from './caption-styles.js';
import { elapsedAt } from './project-model.js';
import { say } from './setting-rows.js';

const $ = (id) => document.getElementById(id);
const [width, height, edge] = [260, 140, 12];
const names = { x: 'Position X', y: 'Position Y', scale: 'Scale', tall: 'Height', angle: 'Rotation', opacity: 'Opacity', left: 'Crop left', right: 'Crop right', top: 'Crop top', bottom: 'Crop bottom', volume: 'Volume', intensity: 'Strength', 'zoom.x': 'Zoom point X', 'zoom.y': 'Zoom point Y' };
const groups = { corners: 'Corner', space: 'In space', card: 'Frame' };
const own = { turn: 'left and right', tilt: 'up and down', points: 'shape', tlx: 'top left X', tly: 'top left Y', trx: 'top right X', try: 'top right Y', brx: 'bottom right X', bry: 'bottom right Y', blx: 'bottom left X', bly: 'bottom left Y' };
const nameOf = (name) => { const [group, key] = name.split('.'); return names[name] ?? `${group.startsWith('mask') ? group.replace('mask', 'Mask ').trim() : groups[group] ?? 'Color'}: ${own[key] ?? key}`; };

// The settings on the page that belong to a property of the selected item.
function propertyOf({ id, dataset }) {
  if (dataset.transform) return dataset.transform;
  if (dataset.tall !== undefined) return 'tall';
  if (dataset.color) return `color.${dataset.color}`;
  if (dataset.mask) return `mask.${dataset.mask}`;
  if (dataset.form) return dataset.form;
  if (dataset.zoom) return `zoom.${dataset.zoom}`;
  return { volume: 'volume', 'layer-intensity': 'intensity', 'layer-opacity': 'opacity', 'title-size': 'scale', 'title-angle': 'angle', 'title-opacity': 'opacity', 'title-x': 'x', 'title-y': 'y' }[id];
}

export function createKeyframePanel({ getEntry, getEntries, getTime, sourceOf, change, changeMany, seek, show, flash }) {
  const possible = { ...keyLimits({ assetId: '', mask: {} }), ...keyLimits({ preset: 'zoom' }) };
  const fields = [...document.querySelectorAll('[data-transform], [data-tall], [data-color], [data-mask], [data-form], [data-zoom], #volume, #layer-intensity, #layer-opacity, #title-size, #title-angle, #title-opacity, #title-x, #title-y')]
    .map((input) => ({ input, name: propertyOf(input) })).filter(({ name }) => possible[name]).map((field) => {
      if (field.input.closest('[data-own-keys]')) return field;
      // A slider has its diamond at the end of its row, with the ways to the keyframes before and after.
      const line = field.input.closest('.slider-row');
      if (line) {
        const holder = Object.assign(document.createElement('span'), { className: 'key-nav' });
        Object.assign(holder.dataset, { keys: field.name, name: nameOf(field.name).toLowerCase() });
        line.append(holder);
        return field;
      }
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'key-dot';
      dot.dataset.key = field.name;
      const row = field.input.closest('label, .volume-row');
      row.classList.add('has-key-dot');
      row.append(dot);
      return { ...field, dot };
    });
  // A diamond for one or more settings, between the ways to the keyframes before and after.
  const navs = [...document.querySelectorAll('.key-nav')].map((holder) => {
    const names = holder.dataset.keys.split(' ');
    const [before, dot, after] = ['key-step', 'key-dot', 'key-step after'].map((className) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      return button;
    });
    dot.dataset.key = holder.dataset.keys;
    for (const [button, way, label] of [[before, -1, 'Previous'], [after, 1, 'Next']]) {
      button.title = `${label} keyframe of ${holder.dataset.name}`;
      button.setAttribute('aria-label', button.title);
      button.addEventListener('click', (event) => { event.preventDefault(); step(way, names); });
    }
    holder.append(before, dot, after);
    return { holder, names, name: holder.dataset.name, before, dot, after };
  });
  const graph = $('ease-graph');
  const choice = $('ease-choice');
  const property = $('keyframe-property');
  let drag;
  let shownFor;
  for (const [id, [name]] of Object.entries(eases)) choice.add(new Option(name, id));
  choice.add(new Option('Your own curve', 'own'));

  const reachable = (entry) => entry && !entry.track.locked && getTime() >= entry.start - 1e-6 && getTime() <= entry.end + 1e-6;
  const limitsOf = ({ clip, track }) => keyLimits(clip, track.kind === 'audio');
  const chosen = (clip) => property.value && clip.keys?.[property.value] ? [property.value] : undefined;
  const across = (part) => edge + part * (width - 2 * edge);
  // The graph has room above and below, because a curve can go past its goal and come back.
  const down = (part) => height - 32 - part * (height - 64);

  function paintDots(entry) {
    const limits = entry ? limitsOf(entry) : {};
    const source = entry && sourceOf(entry);
    const here = new Set(entry ? keysAt(entry.clip, source) : []);
    const inside = reachable(entry);
    for (const { holder, names, name, before, dot, after } of navs) {
      holder.hidden = !names.some((key) => limits[key]);
      if (holder.hidden) continue;
      const times = keyTimes(entry.clip, names);
      const at = inside && names.some((key) => here.has(key));
      dot.className = `key-dot${times.length ? ' is-animated' : ''}${at ? ' is-here' : ''}`;
      dot.disabled = !inside;
      dot.setAttribute('aria-pressed', String(at));
      dot.title = `${at ? 'Remove this keyframe of' : 'Add a keyframe for'} ${name}${at ? '' : ' at the playhead'}`;
      dot.setAttribute('aria-label', dot.title);
      before.disabled = !times.some((time) => time >= entry.clip.in - 0.004 && time < source - 0.004);
      after.disabled = !times.some((time) => time <= entry.clip.out + 0.004 && time > source + 0.004);
    }
    for (const { input, name, dot } of fields) {
      if (!dot) {
        if (limits[name] && entry.clip.keys?.[name] && !input.matches(':active') && (input.type === 'range' || input !== document.activeElement)) show(input, name, valueNow(entry.clip, name, source));
        continue;
      }
      dot.hidden = !limits[name];
      if (dot.hidden) continue;
      const animated = Boolean(entry.clip.keys?.[name]);
      const at = inside && here.has(name);
      dot.disabled = !inside || input.disabled;
      dot.className = `key-dot${animated ? ' is-animated' : ''}${at ? ' is-here' : ''}`;
      dot.setAttribute('aria-pressed', String(at));
      dot.title = at ? `Remove this keyframe of ${nameOf(name).toLowerCase()}` : `Add a keyframe for ${nameOf(name).toLowerCase()} at the playhead`;
      dot.setAttribute('aria-label', dot.title);
      if (animated && !input.matches(':active') && (input.type === 'range' || input !== document.activeElement)) show(input, name, valueNow(entry.clip, name, source));
    }
  }

  let drawnEase;
  function paintGraph(ease, part) {
    // While it plays, only the line that shows the time moves.
    const curve = JSON.stringify(ease);
    if (curve === drawnEase) { for (const side of ['x1', 'x2']) $('ease-now').setAttribute(side, across(part)); return; }
    drawnEase = curve;
    const handles = easeHandles(ease);
    const line = Array.from({ length: 61 }, (_, step) => `${step ? 'L' : 'M'}${across(step / 60).toFixed(1)} ${down(easeAt(ease === 'even' ? undefined : ease, step / 60)).toFixed(1)}`).join('');
    const [x1, y1, x2, y2] = handles ?? [0, 0, 1, 1];
    graph.innerHTML = `<line x1="${edge}" x2="${width - edge}" y1="${down(0)}" y2="${down(0)}"/><line x1="${edge}" x2="${width - edge}" y1="${down(1)}" y2="${down(1)}"/>
      ${handles ? `<line class="handle" x1="${across(0)}" y1="${down(0)}" x2="${across(x1)}" y2="${down(y1)}"/><line class="handle" x1="${across(1)}" y1="${down(1)}" x2="${across(x2)}" y2="${down(y2)}"/>` : ''}
      <path d="${line}"/><line id="ease-now" x1="${across(part)}" x2="${across(part)}" y1="${edge}" y2="${height - edge}"/>
      ${handles ? `<circle data-handle="0" cx="${across(x1)}" cy="${down(y1)}" r="6"/><circle data-handle="1" cx="${across(x2)}" cy="${down(y2)}" r="6"/>` : ''}`;
  }

  function paint(entry = getEntry()) {
    paintDots(entry);
    paintPath(entry);
    const panel = $('keyframe-settings');
    const selected = getEntries?.() ?? (entry ? [entry] : []);
    const batch = selected.length > 1;
    const active = selected.filter(reachable);
    // Every setting has its own way to add keyframes. This is for the ones that are there.
    panel.hidden = !entry || (!entry.clip.keys && !batch);
    if (!entry) return;
    const { clip } = entry;
    panel.disabled = batch ? !active.length : entry.track.locked;
    const times = keyTimes(clip).filter((time) => time >= clip.in - 0.004 && time <= clip.out + 0.004);
    const source = sourceOf(entry);
    const inside = reachable(entry);
    const here = times.some((time) => sameMoment(time, source));
    $('keyframe-previous').disabled = !times.some((time) => time < source - 0.004);
    $('keyframe-next').disabled = !times.some((time) => time > source + 0.004);
    const allHere = active.length > 0 && active.every((item) => keysAt(item.clip, sourceOf(item)).length > 0);
    $('keyframe-add').disabled = batch ? !active.length : !inside;
    say($('keyframe-add'), batch ? allHere ? 'Remove from all' : 'Add to all' : here && inside ? 'Remove' : 'Add');
    $('keyframe-add').title = batch ? allHere ? 'Removes keyframes at the playhead from all selected items' : 'Adds keyframes at the playhead to all selected items'
      : here && inside ? 'Removes every keyframe at the playhead' : clip.keys ? 'Adds a keyframe at the playhead for everything that moves' : 'Adds a keyframe at the playhead';
    say($('keyframe-count'), times.length ? `${times.length} ${times.length === 1 ? 'moment' : 'moments'} with keyframes` : 'Press a diamond beside a setting, move the playhead and change the setting.');
    $('keyframe-more').hidden = !clip.keys;
    if (!clip.keys) { shownFor = undefined; return; }
    if (shownFor !== clip) {
      shownFor = clip;
      const { value } = property;
      property.replaceChildren(new Option('Everything together', ''), ...Object.keys(clip.keys).map((name) => new Option(nameOf(name), name)));
      property.value = clip.keys[value] ? value : '';
    }
    if (drag) return;
    const ways = inside ? easeOf(clip, source, chosen(clip)) : [];
    choice.disabled = !ways.length;
    graph.classList.toggle('is-off', !ways.length);
    say($('ease-hint'), ways.length ? 'How it goes to the next keyframe. Drag the two points for your own curve.' : 'Put the playhead between two keyframes to choose how it goes from one to the other.');
    const [first] = ways;
    const alike = ways.every(({ ease }) => JSON.stringify(ease) === JSON.stringify(first.ease));
    choice.value = !first || !alike ? '' : Array.isArray(first.ease) ? 'own' : first.ease;
    paintGraph(first?.ease ?? 'even', first ? Math.max(0, Math.min(1, (source - first.from) / (first.to - first.from))) : 0);
  }

  // Where the middle of a picture, or the place of a text, goes on the canvas.
  let drawnPath;
  function paintPath(entry) {
    const path = $('motion-path');
    const scene = entry && show.scene(entry);
    const clip = entry?.clip;
    const points = scene && ['x', 'y'].some((name) => clip.keys?.[name]) ? keyTimes(clip, ['x', 'y']) : [];
    path.toggleAttribute('hidden', points.length < 2);
    if (points.length < 2) return;
    const place = (source) => {
      const now = clipAt(clip, source);
      if (entry.track.kind !== 'title') { const { x = 0, y = 0 } = now.transform ?? {}; return [(0.5 + x) * scene.width, (0.5 + y) * scene.height]; }
      const { horizontal, left, right } = captionPlacement(clip.appearance.layout);
      const base = { left, center: (left + 100 - right) / 2, right: 100 - right }[horizontal];
      const { x, y } = now.appearance.layout;
      return [(base + x - clip.appearance.layout.x) * scene.width / 100, y * scene.height / 100];
    };
    const [first, last] = [points[0], points.at(-1)];
    // The little points are equal steps of time: where they are close together, it goes slowly.
    const steps = Math.max(24, Math.min(240, Math.ceil(elapsedAt(clip, last) - elapsedAt(clip, first)) * 15));
    const way = Array.from({ length: steps + 1 }, (_, index) => place(first + (last - first) * index / steps));
    path.setAttribute('viewBox', `0 0 ${scene.width} ${scene.height}`);
    const unit = Math.max(scene.width, scene.height) / 640;
    const source = sourceOf(entry);
    const drawing = `<polyline points="${way.map((point) => point.map((value) => value.toFixed(1)).join()).join(' ')}"/>${way.map(([x, y]) => `<circle class="step" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1.6 * unit).toFixed(1)}"/>`).join('')}${
      points.length <= 60 ? points.map((time) => { const [x, y] = place(time); const size = 5 * unit; return `<rect data-time="${time}" class="${sameMoment(time, source) ? 'is-here' : ''}" x="${x - size}" y="${y - size}" width="${2 * size}" height="${2 * size}" transform="rotate(45 ${x} ${y})"><title>Go to this keyframe</title></rect>`; }).join('') : ''}`;
    if (drawing !== drawnPath) { drawnPath = drawing; path.innerHTML = drawing; }
  }
  $('motion-path').addEventListener('pointerdown', (event) => {
    const { time } = event.target.dataset;
    if (time === undefined) return;
    event.stopPropagation();
    go(Number(time));
  });

  const go = (source) => { const entry = getEntry(); if (entry) seek(entry.start + elapsedAt(entry.clip, source)); };
  function toggleSelected(entries, names) {
    if (entries.length < 2) return false;
    const active = entries.filter((entry) => reachable(entry) && (!names || names.some((name) => limitsOf(entry)[name])));
    if (!active.length) { flash('No selected items can take this keyframe at the playhead.', true); return true; }
    const changes = toggleKeysAt(active.map((entry) => ({ entry, clip: entry.clip, track: entry.track, source: sourceOf(entry), names })));
    const applied = changeMany(changes.map(({ entry, next }) => ({ entry, next })));
    if (entries.length > active.length || applied < active.length) {
      const skipped = entries.length - Math.min(applied, active.length);
      flash(`Keyframes updated on ${applied} selected ${applied === 1 ? 'item' : 'items'}; ${skipped} locked, unavailable or off-playhead ${skipped === 1 ? 'item was' : 'items were'} skipped.`);
    }
    return true;
  }

  function save(make) {
    const entry = getEntry();
    if (!entry || entry.track.locked) return;
    try { change(entry.clip, make(entry.clip, sourceOf(entry), entry)); } catch (error) { flash(error.message, true); }
  }

  document.addEventListener('click', (event) => {
    const dot = event.target.closest?.('.key-dot');
    if (!dot) return;
    event.preventDefault();
    const names = dot.dataset.key.split(' ');
    const entries = getEntries?.() ?? [getEntry()].filter(Boolean);
    if (toggleSelected(entries, names)) return;
    save((clip, source) => {
      return toggleKeysAt([{ clip, source, track: getEntry().track, names }])[0].next;
    });
  });
  $('keyframe-previous').addEventListener('click', () => step(-1));
  $('keyframe-next').addEventListener('click', () => step(1));
  function step(direction, names) {
    const entry = getEntry();
    if (!entry?.clip.keys) return false;
    const source = sourceOf(entry);
    const times = keyTimes(entry.clip, names).filter((time) => time >= entry.clip.in - 0.004 && time <= entry.clip.out + 0.004);
    const target = direction < 0 ? times.findLast((time) => time < source - 0.004) : times.find((time) => time > source + 0.004);
    if (target !== undefined) go(target);
    return true;
  }
  $('keyframe-add').addEventListener('click', () => {
    const entries = getEntries?.() ?? [getEntry()].filter(Boolean);
    if (toggleSelected(entries)) return;
    save((clip, source, { track }) => toggleKeysAt([{ clip, source, track }])[0].next);
  });
  $('keyframe-clear').addEventListener('click', () => save((clip, source) => stillKeys(clip, chosen(clip) ?? Object.keys(clip.keys ?? {}), source)));
  property.addEventListener('change', () => paint());
  choice.addEventListener('change', () => save((clip, source) => {
    const [first] = easeOf(clip, source, chosen(clip));
    return easeKeys(clip, source, choice.value === 'own' ? easeHandles(first?.ease) ?? [0.42, 0, 0.58, 1] : choice.value, chosen(clip));
  }));

  graph.addEventListener('pointerdown', (event) => {
    const handle = event.target.dataset?.handle;
    const entry = getEntry();
    const [first] = entry ? easeOf(entry.clip, sourceOf(entry), chosen(entry.clip)) : [];
    if (handle === undefined || !first || event.button !== 0) return;
    drag = { handle: Number(handle), ease: [...easeHandles(first.ease)] };
    graph.setPointerCapture(event.pointerId);
  });
  graph.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const box = graph.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width * width - edge) / (width - 2 * edge);
    const y = (height - 32 - (event.clientY - box.top) / box.height * height) / (height - 64);
    drag.ease[drag.handle * 2] = x;
    drag.ease[drag.handle * 2 + 1] = y;
    drag.ease = cleanEase(drag.ease);
    drag.moved = true;
    choice.value = 'own';
    paintGraph(drag.ease, 0);
  });
  const finish = (event) => {
    if (!drag) return;
    const { ease, moved } = drag;
    drag = undefined;
    if (moved && event.type === 'pointerup') save((clip, source) => easeKeys(clip, source, ease, chosen(clip)));
    paint();
  };
  for (const type of ['pointerup', 'pointercancel']) graph.addEventListener(type, finish);
  return { paint, step };
}
