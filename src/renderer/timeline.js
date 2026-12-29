import { cameraOf } from './cameras.js';
import { icon } from './icons.js';
import { easeAt, highestValue, keyTimes, sameMoment, valueNow } from './keyframes.js';
import { heightOf, volumeAt } from './sound-mix.js';
import { captionRows, clipFades, clipLength, clipSpeed, clipStep, elapsedAt, frameEdge, isFrozen, isLayerKind, layerPresets, mainTrackId, onFrame, retimeCaption, roomFor, sourceAfter, sourceLimit, speedAt, trackEntries, trimRoom } from './project-model.js';

export const mediaDragType = 'application/x-cutroom-assets';

const $ = (id) => document.getElementById(id);
const origin = 12;
const fitZoom = 34;
const tickSteps = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600, 7200];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function retimeClip(clip, edge, value, asset) {
  const minimum = Math.min(clipStep(asset), clip.out - clip.in);
  const first = clip.start === undefined ? 0 : Math.max(asset ? 0 : -Infinity, sourceAfter(clip, -clip.start));
  const next = edge === 'in' ? clamp(value, first, clip.out - minimum) : clamp(value, clip.in + minimum, sourceLimit(clip, asset) ?? 1e6);
  const result = { ...clip, [edge]: Number(next.toFixed(6)) };
  if (clip.start !== undefined && edge === 'in') {
    result.start = Number(Math.max(0, clip.start + elapsedAt(clip, result.in)).toFixed(6));
  }
  return result;
}

export function timecode(seconds, fps = 30) {
  const frames = Math.floor(Math.max(0, seconds) * fps + 0.0001);
  const whole = Math.floor(frames / fps);
  const fields = [Math.floor(whole / 60) % 60, whole % 60, frames % fps];
  if (whole >= 3600) fields.unshift(Math.floor(whole / 3600));
  return fields.map((value) => String(value).padStart(2, '0')).join(':');
}

// The moment that somebody typed. "12.5" is in seconds and "1:30" in minutes, "00:07:10" ends with frames like the display,
// and a plus or a minus in front counts from `now`.
export function timeFrom(text, fps = 30, now = 0) {
  const [, sign, rest] = text.trim().replace(',', '.').match(/^([+-]?)\s*(\d+(?::\d+){0,3}|\d+(?::\d+)?\.\d*)$/) ?? [];
  if (!rest) return undefined;
  const parts = rest.split(':').map(Number);
  const frames = parts.length > 2 ? parts.pop() / fps : 0;
  const seconds = parts.reduce((sum, part) => sum * 60 + part, 0) + frames;
  return Math.max(0, sign ? now + (sign === '-' ? -seconds : seconds) : seconds);
}

function rulerLabel(value, step) {
  const floor = Math.floor(value);
  const minutes = Math.floor(floor / 60);
  const seconds = String(floor % 60).padStart(2, '0');
  const fraction = step < 1 ? (value - floor).toFixed(2).slice(1).replace(/0$/, '') : '';
  return `${String(minutes).padStart(2, '0')}:${seconds}${fraction}`;
}

function node(tag, classes) {
  const element = document.createElement(tag);
  element.className = classes;
  return element;
}

// The loudest moment of a source, once for each list of peaks.
const loudest = new WeakMap();
// Draws the part of a wave between `from` and `to`, in pixels of the clip. There are a hundred values for each second.
function drawWave({ canvas, peaks, clip, asset, width, selected, independent }, from, to) {
  const pixels = Math.round((to - from) * devicePixelRatio);
  canvas.style.left = `${from}px`;
  canvas.style.width = `${to - from}px`;
  if (!peaks.length || width < 2 || pixels < 1) return;
  if (!loudest.has(peaks)) loudest.set(peaks, peaks.reduce((max, value) => Math.max(max, value), 8));
  canvas.width = pixels;
  canvas.height = Math.round((independent ? 28 : 19) * devicePixelRatio);
  const ctx = canvas.getContext('2d');
  const { height } = canvas;
  const step = Math.max(1, Math.round(2 * devicePixelRatio));
  const length = clipLength(clip);
  const perSecond = peaks.length / asset.duration;
  const place = (x) => sourceAfter(clip, Math.min(length, (from + x / devicePixelRatio) / width * length));
  ctx.fillStyle = independent ? '#7bc5d1' : selected ? '#a9c784' : '#819e71';
  // Bars start at steps of the clip, so they stay where they are while the timeline scrolls.
  for (let x = -(Math.round(from * devicePixelRatio) % step), time = place(x); x < pixels; x += step) {
    const next = place(x + step);
    let value = 0;
    const last = Math.min(peaks.length - 1, Math.max(Math.floor(time * perSecond), Math.ceil(next * perSecond) - 1));
    for (let index = Math.max(0, Math.floor(time * perSecond)); index <= last; index++) value = Math.max(value, peaks[index]);
    const amplitude = Math.max(devicePixelRatio, Math.min(height * 0.96, value / loudest.get(peaks) * height * 0.8 * Math.sqrt(valueNow(clip, 'volume', time))));
    ctx.fillRect(x, (height - amplitude) / 2, Math.max(1, step - Math.max(1, Math.round(devicePixelRatio / 2))), amplitude);
    time = next;
  }
}

// The line for the volume over a clip, with a point for each keyframe. `points` are [seconds of the clip, volume, ease].
const linePad = 5;
function volumeLine(clip, points, width, height) {
  const length = clipLength(clip);
  const across = (time) => time / length * width;
  const up = (volume) => height - linePad - heightOf(volume) * (height - 2 * linePad);
  let path = `M0 ${up(points[0][1]).toFixed(1)}`;
  for (const [index, [time, volume, ease]] of points.entries()) {
    path += `L${across(time).toFixed(1)} ${up(volume).toFixed(1)}`;
    const next = points[index + 1];
    if (!next || ease === undefined) continue;
    for (let step = 1; step < 16; step++) path += `L${across(time + (next[0] - time) * step / 16).toFixed(1)} ${up(volume + (next[1] - volume) * easeAt(ease, step / 16)).toFixed(1)}`;
    if (ease === 'hold') path += `L${across(next[0]).toFixed(1)} ${up(volume).toFixed(1)}`;
  }
  return { path: `${path}L${width.toFixed(1)} ${up(points.at(-1)[1]).toFixed(1)}`, across, up };
}

// How fast a clip with a speed curve runs, from left to right: over the dashed line it is faster than normal, under it slower.
function speedLine(clip, width, height) {
  const up = (speed) => (height - 4 - (Math.log10(speed) + 1) / 2 * (height - 8)).toFixed(1);
  const length = clipLength(clip);
  const steps = Math.min(300, Math.max(12, Math.round(width / 4)));
  const points = Array.from({ length: steps + 1 }, (_, step) => `${(step / steps * width).toFixed(1)} ${up(speedAt(clip, sourceAfter(clip, step / steps * length)))}`);
  return `<path class="normal" d="M0 ${up(1)}H${width.toFixed(1)}"/><path class="speed" d="M${points.join('L')}"/>`;
}

// How high the frames of a clip are: its sound lies in a band under them.
const framesHeight = (clip, asset) => asset?.hasAudio && !isFrozen(clip) ? 44 : 64;

// Fills a clip with small frames from the part of the source it shows.
function drawFilmstrip(canvas, { image, count }, clip, asset, width) {
  const pixels = Math.min(3200, Math.round(width * devicePixelRatio));
  const tall = framesHeight(clip, asset);
  const height = Math.round(tall * devicePixelRatio);
  if (pixels < 1 || !image.naturalWidth) return;
  canvas.width = pixels;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const frame = image.naturalWidth / count;
  const across = pixels / width;
  const length = clipLength(clip);
  const tile = tall * frame / image.naturalHeight * across;
  for (let x = 0; x < pixels; x += tile) {
    const time = clip.freeze ?? sourceAfter(clip, (x + tile / 2) / pixels * length);
    const index = Math.min(count - 1, Math.max(0, Math.floor(time / asset.duration * count)));
    context.drawImage(image, index * frame, 0, frame, image.naturalHeight, x, 0, tile, height);
  }
}

const captionRow = 29;

export function createTimeline(callbacks) {
  const scroller = $('timeline-scroll');
  const content = $('timeline-content');
  const ruler = $('ruler');
  const lanes = $('media-lanes');
  const headers = $('media-tracks');
  const captionLane = $('caption-lane');
  const marker = $('drop-marker');
  const rectangle = $('selection-rectangle');
  const timeline = $('timeline');
  const rowMarker = node('div', 'row-marker');
  const ghost = node('div', 'drop-ghost');
  rowMarker.hidden = ghost.hidden = true;
  content.append(rowMarker, ghost);
  let zoom = fitZoom;
  let pixels = 40;
  let entries = [];
  let all = [];
  let renderedTracks;
  let held;
  let duration = 0;
  let state;
  let dragging;
  let sheetWidth = 0;
  let rulerWindow;
  let programmaticScroll = 0;
  let browsing = false;
  let wheelFrame;
  let wheelZoom = 0;
  let selectionFrame = 0;
  let waves = [];
  let lastPress;

  const xAt = (time) => origin + time * pixels;
  const timeAt = (clientX) => (clientX - content.getBoundingClientRect().left - origin) / pixels;
  const dropIndex = (time) => (held?.entries ?? entries).filter((entry) => time >= (entry.start + entry.end) / 2).length;
  const viewportWidth = () => scroller.clientWidth - $('tracks').offsetWidth;

  function setScrollLeft(left) {
    scroller.scrollLeft = Math.max(0, left);
    programmaticScroll = scroller.scrollLeft;
  }

  function drawPlayhead(time) {
    $('playhead').style.left = `${xAt(time)}px`;
  }

  function updateTime(time, follow = false) {
    drawPlayhead(time);
    if (!follow) {
      browsing = false;
    } else if (!browsing) {
      const left = xAt(time);
      if (left > scroller.scrollLeft + viewportWidth() - 22) setScrollLeft(left - 65);
      else if (left < scroller.scrollLeft) setScrollLeft(left - 45);
    }
  }

  // Waves are drawn for the part on screen and a little around it. Scrolling further draws the next part.
  function paintWaves() {
    const [from, to] = [scroller.scrollLeft, scroller.scrollLeft + viewportWidth()];
    const room = Math.max(300, (to - from) / 2);
    for (const wave of waves) {
      const [left, right] = [Math.max(0, from - wave.left), Math.min(wave.width, to - wave.left)];
      if (right <= left || wave.drawn && wave.drawn[0] <= left && wave.drawn[1] >= right) continue;
      wave.drawn = [Math.max(0, Math.floor(left - room)), Math.min(wave.width, Math.ceil(right + room))];
      drawWave(wave, ...wave.drawn);
    }
  }

  function renderRuler() {
    if (!sheetWidth) return;
    const pageWidth = Math.max(1, viewportWidth());
    const page = Math.floor(scroller.scrollLeft / pageWidth);
    if (rulerWindow?.width === sheetWidth && rulerWindow.pixels === pixels &&
        rulerWindow.pageWidth === pageWidth && rulerWindow.page === page) return;
    rulerWindow = { width: sheetWidth, pixels, pageWidth, page };
    const major = tickSteps.find((step) => step * pixels >= 77) || Math.ceil(100 / pixels / 7200) * 7200;
    const count = major === 15 ? 3 : 5;
    const minor = major / count;
    const first = Math.max(0, Math.floor(((page - 1) * pageWidth - origin) / (minor * pixels)));
    const last = Math.ceil((Math.min(sheetWidth, (page + 3) * pageWidth) - origin) / (minor * pixels));
    const fragment = document.createDocumentFragment();
    for (let index = first; index < last; index++) {
      const majorTick = index % count === 0;
      const tick = node('div', majorTick ? 'tick major' : 'tick');
      tick.style.left = `${xAt(index * minor)}px`;
      if (majorTick) {
        const label = document.createElement('span');
        label.textContent = rulerLabel(index * minor, major);
        tick.append(label);
      }
      fragment.append(tick);
    }
    ruler.replaceChildren(fragment);
    content.style.setProperty('--grid-px', `${major * pixels}px`);
  }

  function renderMarks() {
    $('ruler-marks').replaceChildren(...state.markers.flatMap(({ time, beat, name }, index) => {
      const flag = node('button', beat ? 'ruler-mark beat' : 'ruler-mark');
      flag.type = 'button';
      flag.tabIndex = -1;
      flag.style.left = `${xAt(time)}px`;
      flag.title = beat ? 'Beat. Double-click removes it' : `${name ? `${name}. ` : ''}Double-click for its name`;
      flag.addEventListener('pointerdown', (event) => event.stopPropagation());
      flag.addEventListener('click', () => callbacks.seek(clamp(time, 0, duration)));
      flag.addEventListener('dblclick', () => beat ? callbacks.removeMarker(time) : callbacks.openMarker(time, flag.getBoundingClientRect()));
      if (!name) return [flag];
      const label = node('span', 'ruler-name');
      label.textContent = name;
      label.dir = 'auto';
      // As wide as there is room before the next name.
      const next = state.markers.slice(index + 1).find((mark) => mark.name)?.time ?? Infinity;
      Object.assign(label.style, { left: `${xAt(time) + 7}px`, maxWidth: `${Math.max(0, Math.min(150, (next - time) * pixels - 12))}px` });
      return [flag, label];
    }));
  }

  // The pieces that are marked in the Speech tab, over all rows.
  let shaded = [];
  function renderShades() {
    $('cut-shades').replaceChildren(...shaded.map(({ start, end }) => {
      const shade = node('div');
      Object.assign(shade.style, { left: `${xAt(start)}px`, width: `${Math.max(1, (end - start) * pixels)}px` });
      return shade;
    }));
  }

  // The range: a band on the ruler whose two ends can be dragged.
  let stretched;
  function renderRange(range = state.range) {
    $('ruler-range').hidden = !range;
    if (range) Object.assign($('ruler-range').style, { left: `${xAt(range.start)}px`, width: `${Math.max(2, (range.end - range.start) * pixels)}px` });
  }
  $('ruler-range').addEventListener('pointerdown', (event) => {
    const { range: edge } = event.target.dataset;
    if (!edge || event.button !== 0 || dragging || !state.range) return;
    stretched = { pointerId: event.pointerId, edge, from: state.range };
    event.target.setPointerCapture(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
  });
  $('ruler-range').addEventListener('pointermove', (event) => {
    if (stretched?.pointerId !== event.pointerId) return;
    const { edge, from: { start, end } } = stretched;
    const at = clamp(frameTime(timeAt(event.clientX), 'range'), 0, duration);
    stretched.range = edge === 'start' ? { start: Math.min(at, end - 0.1), end } : { start, end: Math.max(at, start + 0.1) };
    renderRange(stretched.range);
    callbacks.tip(`${(stretched.range.end - stretched.range.start).toFixed(2)} s`, event);
  });
  for (const type of ['pointerup', 'pointercancel']) $('ruler-range').addEventListener(type, (event) => {
    if (stretched?.pointerId !== event.pointerId) return;
    const { range } = stretched;
    stretched = undefined;
    callbacks.tip('');
    if (type === 'pointerup' && range) callbacks.setRange(range); else renderRange();
  });

  function makeClip(entry) {
    const { clip, start, end, track } = entry;
    const asset = state.assets.get(clip.assetId);
    const title = track.kind === 'title';
    const layer = isLayerKind(track.kind) ? layerPresets[track.kind][clip.preset] : null;
    if (!asset && !title && !layer) return;
    const compound = asset && state.compounds.get(clip.assetId);
    const name = title ? clip.text : layer ? layer.name : compound?.name ?? asset.name;
    const artwork = state.artwork.get(clip.assetId);
    const selected = state.selectedClips.has(clip.id);
    const independent = track.kind === 'audio';
    const width = Math.max(1, (end - start) * pixels - 2);
    const variant = title ? ' title-clip' : layer ? ` layer-clip ${track.kind}-clip` : independent ? ' audio-clip' : '';
    const block = node('div', `timeline-clip${variant}${selected ? ' selected' : ''}`);
    block.dataset.clip = clip.id;
    block.tabIndex = 0;
    block.setAttribute('role', 'button');
    block.setAttribute('aria-pressed', String(selected));
    block.setAttribute('aria-label', name);
    block.title = clip.by === 'claude' ? `${name} · added by AI` : name;
    if (clip.by === 'claude') block.classList.add('by-claude');
    if (compound) { block.classList.add('compound-clip'); block.title += compound.stale ? ' · shows how it was until it is drawn again' : ' · double-click to open it'; block.classList.toggle('is-stale', Boolean(compound.stale)); }
    if (clip.off) { block.classList.add('is-off'); block.title += ' · deactivated'; }
    block.style.left = `${xAt(start)}px`;
    block.style.width = `${width}px`;
    const label = node('span', 'timeline-label');
    const picture = title ? 'text' : layer ? (track.kind === 'filter' ? 'sliders' : 'sparkles') : compound ? 'layers' : independent ? 'wave' : 'film';
    label.innerHTML = `<i class="dynamic-icon">${icon(picture)}</i><span></span>`;
    label.lastElementChild.textContent = isFrozen(clip) ? `Freeze · ${name}` : clip.curve ? `Curve · ${name}` : clipSpeed(clip) === 1 ? name : `${clipSpeed(clip)}× · ${name}`;
    if (clip.cams && track.kind === 'video') {
      const camera = node('b', 'camera-mark');
      camera.textContent = cameraOf(clip) + 1;
      label.lastElementChild.before(camera);
      block.title += ` · camera ${cameraOf(clip) + 1} of ${clip.cams.length}`;
    }
    if (clip.off) label.insertAdjacentHTML('afterbegin', `<i class="dynamic-icon">${icon('eye-off')}</i>`);
    if (clip.group) {
      label.insertAdjacentHTML('beforeend', `<i class="dynamic-icon group-mark">${icon('link')}</i>`);
      block.title += ' · moves with its group';
    }
    block.append(label);
    if (layer && (track.kind === 'filter' || layer.adjustable)) {
      const strength = node('span', 'layer-strength');
      strength.textContent = `${Math.round(highestValue(clip, 'intensity') * 100)}%`;
      block.append(strength);
    }
    if (!independent && !title && !layer) {
      const filmstrip = node('span', 'filmstrip');
      if (artwork?.strip) {
        const frames = document.createElement('canvas');
        drawFilmstrip(frames, artwork.strip, clip, asset, width);
        filmstrip.classList.add('has-frames');
        filmstrip.append(frames);
      } else if (artwork?.cover) filmstrip.style.backgroundImage = `url("${artwork.cover}")`;
      block.append(filmstrip);
    }
    if (asset?.hasAudio && !isFrozen(clip)) {
      const holder = node('span', `clip-wave${clip.muted || track.muted ? ' muted' : ''}`);
      holder.title = clip.muted || track.muted ? 'Clip audio muted' : 'Clip audio waveform';
      const canvas = document.createElement('canvas');
      holder.append(canvas);
      waves.push({ canvas, peaks: artwork?.peaks || [], clip, asset, left: xAt(start), width, selected, independent });
      block.append(holder);
      if (selected && !clip.muted && !track.muted && !track.locked && !asset.missing) block.append(makeVolumeLine(clip, width, independent));
      if (!asset.missing && !track.locked) {
        for (const [edge, duration] of Object.entries(clipFades(clip))) {
          const handle = node('span', 'fade-handle');
          handle.dataset.fade = edge;
          handle.title = edge === 'fadeIn' ? 'Drag to set fade in' : 'Drag to set fade out';
          handle.style[edge === 'fadeIn' ? 'left' : 'right'] = `${Math.max(0, Math.min(width - 20, duration * pixels)) + 5}px`;
          block.append(handle);
        }
      }
    }
    if (state.speedLines && clip.curve) {
      const [line, height] = [document.createElementNS('http://www.w3.org/2000/svg', 'svg'), independent ? 28 : framesHeight(clip, asset)];
      line.classList.add('speed-line');
      line.setAttribute('viewBox', `0 0 ${width} ${height}`);
      line.style.height = `${height}px`;
      line.innerHTML = speedLine(clip, width, height);
      block.append(line);
    }
    // A diamond for every moment with keyframes. Where they are too close together, zooming in shows them all.
    let last = -Infinity;
    // Points of the volume are on their own line while the clip is selected.
    const lined = block.querySelector('.volume-line');
    for (const time of clip.keys ? keyTimes(clip, lined ? Object.keys(clip.keys).filter((name) => name !== 'volume') : undefined) : []) {
      if (time < clip.in - 0.002 || time > clip.out + 0.002) continue;
      const left = elapsedAt(clip, time) * pixels;
      if (left - last < 6) continue;
      last = left;
      const key = node('span', 'clip-key');
      key.dataset.time = time;
      key.title = 'Keyframe. Drag it to another moment, press Delete to remove it, Ctrl+C to copy it';
      key.style.left = `${clamp(left, 5, Math.max(5, width - 5))}px`;
      key.classList.toggle('chosen', state.chosenKey?.id === clip.id && sameMoment(state.chosenKey.time, time));
      block.append(key);
    }
    if (!asset?.missing && !track.locked) {
      for (const kind of ['in', 'out']) {
        const handle = node('span', `trim-handle ${kind}`);
        handle.dataset.trim = kind;
        handle.title = kind === 'in' ? 'Drag to trim the start' : 'Drag to trim the end';
        block.append(handle);
      }
    }
    return block;
  }

  // The volume of a selected clip as a line: drag it up or down, double-click it for a point, drag the points.
  const volumePoints = (clip) => clip.keys?.volume?.map(({ time, value, ease }) => [elapsedAt(clip, time), value, ease]) ?? [[0, clip.volume]];
  function makeVolumeLine(clip, width, independent) {
    const height = independent ? 28 : 62;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('volume-line');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.style.height = `${height}px`;
    paintVolumeLine(svg, clip, volumePoints(clip), width, height);
    return svg;
  }
  function paintVolumeLine(svg, clip, points, width, height) {
    const { path, across, up } = volumeLine(clip, points, width, height);
    const percent = (value) => `${Math.round(value * 100)}%`;
    svg.innerHTML = `<path class="shown" d="${path}"/><path class="grip" data-volume="line" d="${path}"><title>Volume${clip.keys?.volume ? '' : ` ${percent(clip.volume)}`}. Drag it up or down. Double-click for a point</title></path>${
      clip.keys?.volume ? points.map(([time, value], index) => time < -0.002 || time > clipLength(clip) + 0.002 ? '' :
        `<circle data-volume="${index}" class="${state.chosenKey?.id === clip.id && sameMoment(state.chosenKey.time, clip.keys.volume[index]?.time) ? 'chosen' : ''}" cx="${across(time).toFixed(1)}" cy="${up(value).toFixed(1)}" r="4.5"><title>${percent(value)}. Drag it. Double-click removes it</title></circle>`).join('') : ''}`;
  }

  function makeTrack(track, index) {
    const header = node('div', `track media-track ${track.kind}-track`);
    header.dataset.track = track.id;
    const name = node('div', 'track-name');
    const glyph = { title: 'text', audio: 'wave', filter: 'sliders', effect: 'sparkles' }[track.kind] ?? 'video';
    name.innerHTML = `<i class="dynamic-icon">${icon(glyph)}</i><span></span>`;
    name.lastElementChild.textContent = track.name;
    const controls = node('div', 'track-controls');
    const actions = [
      ['locked', track.locked ? 'Unlock track' : 'Lock track', 'lock'],
      ...(track.kind !== 'audio' ? [['hidden', track.hidden ? 'Show track' : 'Hide track', 'eye']] : []),
      ...(track.kind !== 'title' && !isLayerKind(track.kind) ? [['muted', track.muted ? 'Unmute track' : 'Mute track', track.muted ? 'volume-off' : 'volume'], ['solo', 'Solo: hear only this row', 'headphones']] : []),
      ['up', 'Move track up', 'arrow-up', !index],
      ['down', 'Move track down', 'arrow-down', index === state.tracks.length - 1],
      ...(track.id !== mainTrackId && !track.clips.length ? [['remove', 'Remove empty track', 'trash', track.locked]] : [])
    ];
    for (const [action, label, picture, disabled] of actions) {
      const button = node('button', 'icon-button');
      button.type = 'button';
      button.dataset.action = action;
      button.title = label;
      button.setAttribute('aria-label', `${label} — ${track.name}`);
      if (action in track) button.setAttribute('aria-pressed', String(track[action]));
      if (action === 'solo') button.setAttribute('aria-pressed', String(state.solo.has(track.id)));
      button.disabled = Boolean(disabled);
      button.innerHTML = `<i class="dynamic-icon">${icon(picture)}</i>`;
      controls.append(button);
    }
    name.title = 'Drag to move this row. Click to put new items here';
    header.append(name, controls);
    for (const [side, row, label] of [['above', index, 'New row above'], ['below', index + 1, 'New row below']]) {
      const button = node('button', `row-add ${side}`);
      button.type = 'button';
      button.dataset.row = row;
      button.title = label;
      button.setAttribute('aria-label', `${label} ${track.name}`);
      button.innerHTML = `<i class="dynamic-icon">${icon('plus')}</i>`;
      header.append(button);
    }
    return header;
  }

  function render(nextState, draft, keepScale = false, trial = false) {
    state = nextState;
    const evaluated = state.tracks.map((track) => ({ track,
      items: trackEntries(draft ? { ...track, clips: track.clips.map((clip) => clip.id === draft.id ? draft : clip) } : track)
    }));
    entries = evaluated.find(({ track }) => track.id === mainTrackId).items;
    all = evaluated.flatMap(({ items }) => items);
    duration = all.reduce((end, item) => Math.max(end, item.end), 0);
    if (renderedTracks !== state.tracks) {
      const focus = headers.contains(document.activeElement) ? document.activeElement : null;
      const track = focus?.closest('[data-track]')?.dataset.track;
      const action = focus?.dataset.action;
      headers.replaceChildren(...state.tracks.map(makeTrack));
      if (track && action) headers.querySelector(`[data-track="${track}"] [data-action="${action}"]`)?.focus();
      renderedTracks = state.tracks;
    }
    for (const header of headers.children) header.classList.toggle('is-target', header.dataset.track === state.targetTrack);
    const videos = state.tracks.filter((track) => track.kind === 'video').length;
    const sounds = state.tracks.length - videos;
    // The panel keeps its height during a drag, so nothing moves away from the pointer.
    if (!trial) document.body.style.setProperty('--extra-track-space', `${Math.min(198, (videos - 1) * 99 + Math.max(0, sounds - 1) * 53)}px`);
    if (!keepScale) {
      const ceiling = Math.min(600, 8_000_000 / Math.max(1, duration));
      const fit = Math.min(ceiling, Math.max(1, viewportWidth() - origin * 2) / Math.max(12, duration * 1.13));
      pixels = zoom <= fitZoom ? fit * 2 ** ((zoom - fitZoom) / 15)
        : fit * (ceiling / fit) ** ((zoom - fitZoom) / (100 - fitZoom));
    }
    sheetWidth = Math.max(viewportWidth(), Math.ceil(xAt(duration) + Math.max(origin * 2, viewportWidth() * 0.18)));
    content.style.width = `${sheetWidth}px`;
    renderRuler();
    renderMarks();
    renderRange();
    renderShades();
    waves = [];
    lanes.replaceChildren(...evaluated.map(({ track, items }) => {
      const lane = node('div', `clip-lane ${track.kind}-lane${track.locked ? ' is-locked' : ''}${track.hidden ? ' is-hidden' : ''}`);
      lane.dataset.lane = track.id;
      lane.append(...items.map(makeClip).filter(Boolean));
      if (track.id === mainTrackId && !track.hidden) {
        for (const [index, left] of items.slice(0, -1).entries()) {
          const right = items[index + 1];
          const edit = state.transitions.find(({ from, to }) => from === left.clip.id && to === right.clip.id);
          const button = node('button', `transition-marker${edit ? ' is-set' : ''}`);
          button.type = 'button';
          button.dataset.cut = left.clip.id;
          button.style.left = `${xAt(left.end)}px`;
          button.disabled = track.locked;
          button.title = edit ? 'Edit transition' : 'Add transition';
          button.setAttribute('aria-label', `${button.title} at ${timecode(left.end, state.rate)}`);
          button.innerHTML = `<i class="dynamic-icon">${icon('transition')}</i>`;
          lane.append(button);
        }
      }
      if (!items.length) {
        const hint = node('div', track.id === mainTrackId ? 'timeline-empty' : 'audio-lane-empty');
        hint.textContent = track.kind === 'title' ? 'Add text from the Text tab' :
          track.kind === 'filter' ? 'Add a filter from the Filters tab' : track.kind === 'effect' ? 'Add an effect from the Effects tab' : track.kind === 'audio' ? 'Drop audio here' : 'Drop video or images here';
        lane.append(hint);
      }
      return lane;
    }));
    paintWaves();
    renderCaptions(nextState);
    $('playhead').hidden = !duration;
    drawPlayhead(clamp(state.time, 0, duration));
  }

  function renderCaptions(nextState) {
    state = nextState;
    const captions = state.captions.filter((cue) => cue.start < duration);
    const rows = captionRows(captions);
    const count = rows.reduce((most, row) => Math.max(most, row + 1), 1);
    document.body.style.setProperty('--caption-rows', count);
    document.body.style.setProperty('--caption-space', captions.length ? `${35 + captionRow * (Math.min(count, 3) - 1)}px` : '0px');
    $('caption-track').hidden = !captions.length;
    captionLane.hidden = !captions.length;
    const captionBlocks = document.createDocumentFragment();
    for (const [index, cue] of captions.entries()) {
      const selected = state.selectedCaptions.has(cue.id) || state.selectedCaption === cue.id;
      const block = node('button', `caption-block${selected ? ' selected' : ''}`);
      block.type = 'button';
      block.dir = 'auto';
      block.dataset.caption = cue.id;
      block.textContent = cue.text;
      block.title = cue.by === 'claude' ? `${cue.text} · added by AI` : cue.text;
      if (cue.by === 'claude') block.classList.add('by-claude');
      if (cue.off) { block.classList.add('is-off'); block.title += ' · deactivated'; }
      block.setAttribute('aria-pressed', String(selected));
      block.style.top = `${4 + captionRow * (count - 1 - rows[index])}px`;
      block.style.left = `${xAt(cue.start)}px`;
      block.style.width = `${Math.max(1, (Math.min(cue.end, duration) - cue.start) * pixels - 2)}px`;
      for (const kind of ['in', 'out']) {
        const handle = node('span', `trim-handle ${kind}`);
        handle.dataset.trim = kind;
        handle.title = kind === 'in' ? 'Drag to change when the caption starts' : 'Drag to change when the caption ends';
        block.append(handle);
      }
      captionBlocks.append(block);
    }
    captionLane.replaceChildren(captionBlocks);
    if (dragging?.kind === 'rectangle' && dragging.moved) paintRectangle(dragging);
  }

  function showMarker(time) {
    marker.style.left = `${xAt(time)}px`;
    marker.hidden = false;
  }

  // A time from the pointer: at an edge that is near, or else on a whole frame.
  function frameTime(time, excludeId) {
    const snapped = snapTime(time, excludeId);
    return snapped === time ? onFrame(time, state.rate) : snapped;
  }

  function snapTime(time, excludeId) {
    if (!$('snap').classList.contains('is-on')) return time;
    const skip = excludeId instanceof Set ? excludeId : new Set([excludeId]);
    const points = (held?.all ?? all).filter(({ clip }) => !skip.has(clip.id)).flatMap(({ start, end }) => [start, end]);
    if (dragging?.cue) points.push(...dragging.captions.filter(({ id }) => !skip.has(id)).flatMap(({ start, end }) => [start, end]));
    points.push(0);
    if (excludeId) points.push(state.time);
    points.push(...state.markers.map((mark) => mark.time));
    let nearest = time;
    let distance = 7 / pixels;
    for (const point of points) {
      if (Math.abs(point - time) <= distance) {
        nearest = point;
        distance = Math.abs(point - time);
      }
    }
    return nearest;
  }

  // Which gap between the rows a height on screen belongs to, counted from the top.
  const measureRows = () => {
    const from = content.getBoundingClientRect().top;
    return [...lanes.children].map((lane) => {
      const { top, bottom } = lane.getBoundingClientRect();
      return { id: lane.dataset.lane, top: top - from, bottom: bottom - from };
    });
  };
  const rowsNow = () => held?.rows ?? measureRows();
  const rowAt = (clientY) => {
    const y = clientY - content.getBoundingClientRect().top;
    return rowsNow().filter(({ top, bottom }) => y > (top + bottom) / 2).length;
  };

  // Rows and clips as they were when a drag began. Places are read from these, so the picture of the result
  // can change under the pointer without changing where the pointer is.
  function hold() {
    if (held) return;
    held = { entries, all, tracks: state.tracks, rows: measureRows(), chosen: { selectedClips: state.selectedClips, selectedCaptions: state.selectedCaptions } };
    content.style.minHeight = `${content.offsetHeight}px`;
  }

  function letGo() {
    held = undefined;
    content.style.minHeight = '';
    content.querySelector(':scope > .timeline-clip')?.remove();
  }

  // Takes a clip out of its row to go along with the pointer.
  function lift(item) {
    const from = content.getBoundingClientRect();
    const { left, top, width, height } = item.getBoundingClientRect();
    item.classList.add('dragging');
    item.removeAttribute('data-clip');
    Object.assign(item.style, { left: `${left - from.left}px`, top: `${top - from.top}px`, bottom: 'auto', width: `${width}px`, height: `${height}px` });
    content.append(item);
    return { item, top: top - from.top };
  }

  // Draws the rows as they would be after a drop at `position`. False when the edit cannot tell yet.
  function preview(position, action, id) {
    const key = JSON.stringify(position);
    if (held.key === key) return held.shown;
    held.key = key;
    const result = callbacks.simulate(action);
    held.shown = Boolean(result);
    if (!result) held.key = undefined;
    render(result ?? callbacks.state(), undefined, true, true);
    const before = new Set(held.all.map(({ clip }) => clip.id));
    for (const block of lanes.querySelectorAll('[data-clip]'))
      block.classList.toggle('landing', result ? block.dataset.clip === id || !before.has(block.dataset.clip) : block.dataset.clip === id);
    return held.shown;
  }

  // Everything that moves along with an item: what is selected with it.
  function partners(id) {
    const { selectedClips, selectedCaptions } = held?.chosen ?? state;
    return id && (selectedClips.has(id) || selectedCaptions.has(id)) ? new Set([...selectedClips, ...selectedCaptions]) : new Set(id ? [id] : []);
  }

  // Where a dragged item lands: on the row under the pointer, or on a new row beside it. A new row is made near the edge
  // of a row, on a row of another kind, and where the item has no room.
  function positionAt(clientX, clientY, { id, kind, length = 0 }, time = timeAt(clientX)) {
    const along = partners(id);
    const start = snapTime(time, along);
    const end = snapTime(time + length, along) - length;
    const free = start === time && Math.abs(end - time) < 0.000001;
    const at = Math.max(0, free ? onFrame(time, state.rate) : start === time || end !== time && Math.abs(end - time) < Math.abs(start - time) ? end : start);
    const position = { time: at, index: dropIndex(timeAt(clientX)) };
    const y = clientY - content.getBoundingClientRect().top;
    const { tracks } = held ?? state;
    const place = rowsNow().findIndex(({ id: lane, top, bottom }) => {
      const height = bottom - top;
      const edge = Math.min(12, height * 0.16);
      // A new video dropped on the upper part of the main row goes on top of the main video.
      const above = !id && kind === 'video' && lane === mainTrackId && tracks.some(({ id: row, clips }) => row === mainTrackId && clips.length);
      return y >= top + (above ? height * 0.35 : edge) && y <= bottom - edge;
    });
    const track = tracks[place];
    if (track && track.kind === kind && !track.locked && (track.id === mainTrackId || roomFor(track.clips.filter((clip) => !along.has(clip.id)), { id, start: at, in: 0, out: length }))) {
      position.track = track.id;
    } else position.row = rowAt(clientY);
    return position;
  }

  function showDrop({ track, row, time, index }, length = 0) {
    clearDrop();
    const top = content.getBoundingClientRect().top;
    const lane = track && [...lanes.children].find((item) => item.dataset.lane === track);
    if (lane) {
      lane.classList.add('drop-target');
      showMarker(track === mainTrackId ? entries[index]?.start ?? entries.at(-1)?.end ?? 0 : time);
      if (track === mainTrackId) return;
    } else showRow(row);
    const edge = lane ? lane.getBoundingClientRect() : rowMarker.getBoundingClientRect();
    Object.assign(ghost.style, { left: `${xAt(time)}px`, width: `${Math.max(4, length * pixels)}px`,
      top: `${edge.top - top - (lane ? 0 : 6)}px`, height: `${lane ? edge.height - 1 : 15}px` });
    ghost.hidden = false;
  }

  function showRow(row) {
    const below = lanes.children[row]?.getBoundingClientRect();
    const y = below ? below.top : lanes.lastElementChild.getBoundingClientRect().bottom;
    rowMarker.style.top = `${y - content.getBoundingClientRect().top - 2}px`;
    rowMarker.hidden = false;
  }

  function clearDrop() {
    lanes.querySelector('.drop-target')?.classList.remove('drop-target');
    marker.hidden = rowMarker.hidden = ghost.hidden = true;
  }

  // Rows outside the view come closer while something is dragged to the upper or lower edge.
  function scrollRows(clientY) {
    const { top, bottom } = scroller.getBoundingClientRect();
    if (clientY < top + ruler.offsetHeight + 14) scroller.scrollTop -= 9;
    else if (clientY > bottom - 26) scroller.scrollTop += 9;
  }

  function selectionBlocks() {
    const origin = content.getBoundingClientRect();
    return [...content.querySelectorAll('[data-clip], [data-caption]')].map((node) => {
      const bounds = node.getBoundingClientRect();
      return { node, left: bounds.left - origin.left, right: bounds.right - origin.left,
        top: bounds.top - origin.top, bottom: bounds.bottom - origin.top };
    });
  }

  function selectionViewport() {
    const bounds = scroller.getBoundingClientRect();
    return { left: bounds.left + $('tracks').offsetWidth, right: bounds.left + scroller.clientWidth,
      top: bounds.top + ruler.offsetHeight, bottom: bounds.top + scroller.clientHeight };
  }

  function paintRectangle(gesture) {
    const viewport = selectionViewport();
    const origin = content.getBoundingClientRect();
    const x = clamp(clamp(gesture.x, viewport.left, viewport.right) - origin.left, 0, origin.width - 1);
    const y = clamp(clamp(gesture.y, viewport.top, viewport.bottom) - origin.top, 0, origin.height - 1);
    const left = Math.min(gesture.originX, x);
    const top = Math.min(gesture.originY, y);
    const width = Math.max(1, Math.abs(x - gesture.originX));
    const height = Math.max(1, Math.abs(y - gesture.originY));
    Object.assign(rectangle.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    const clips = new Set(gesture.baseClips);
    const captions = new Set(gesture.baseCaptions);
    if (!gesture.blocks?.every(({ node }) => node.isConnected)) gesture.blocks = selectionBlocks();
    for (const { node, left: x1, right: x2, top: y1, bottom: y2 } of gesture.blocks) {
      const id = node.dataset.clip ?? node.dataset.caption;
      const group = node.dataset.clip ? clips : captions;
      if (x1 < left + width && x2 > left && y1 < top + height && y2 > top) group.add(id);
      const selected = group.has(id);
      node.classList.toggle('selected', selected);
      if (node.getAttribute('aria-pressed') !== String(selected)) node.setAttribute('aria-pressed', String(selected));
    }
    return { clips, captions };
  }

  function scrollSelection() {
    selectionFrame = 0;
    if (dragging?.kind !== 'rectangle' || !dragging.moved) return;
    const { x, y } = dragging;
    const { left, right, top, bottom } = selectionViewport();
    const speed = (point, start, end) => {
      const margin = 22;
      if (point < start + margin) return -Math.ceil(clamp((start + margin - point) / 3, 0, 20));
      return Math.ceil(clamp((point - (end - margin)) / 3, 0, 20));
    };
    const scrollLeft = scroller.scrollLeft;
    const scrollTop = scroller.scrollTop;
    scroller.scrollLeft += speed(x, left, right);
    scroller.scrollTop += speed(y, top, bottom);
    if (scrollLeft === scroller.scrollLeft && scrollTop === scroller.scrollTop) return;
    paintRectangle(dragging);
    selectionFrame = requestAnimationFrame(scrollSelection);
  }

  function moveRectangle(event) {
    dragging.x = event.clientX;
    dragging.y = event.clientY;
    if (!dragging.moved) {
      if (Math.max(Math.abs(event.clientX - dragging.clientX), Math.abs(event.clientY - dragging.clientY)) <= 4) return;
      dragging.moved = true;
      callbacks.pause();
      rectangle.hidden = false;
      content.classList.add('selecting');
    }
    paintRectangle(dragging);
    if (!selectionFrame) selectionFrame = requestAnimationFrame(scrollSelection);
  }

  function finishRectangle(gesture, event) {
    if (selectionFrame) cancelAnimationFrame(selectionFrame);
    selectionFrame = 0;
    rectangle.hidden = true;
    content.classList.remove('selecting');
    if (event.type !== 'pointerup') {
      render(callbacks.state());
      return;
    }
    if (gesture.moved) {
      gesture.x = event.clientX;
      gesture.y = event.clientY;
      const { clips, captions } = paintRectangle(gesture);
      callbacks.selectRegion(clips, captions);
    } else {
      if (!gesture.additive) callbacks.selectRegion(new Set(), new Set());
      callbacks.seek(clamp(frameTime(timeAt(event.clientX)), 0, duration));
    }
  }

  function movePointer(event) {
    if (!dragging || event.pointerId !== dragging.pointerId) return;
    if (dragging.kind === 'rectangle') { moveRectangle(event); return; }
    const delta = event.clientX - dragging.clientX + scroller.scrollLeft - dragging.scrollLeft;
    if (dragging.kind === 'scrub') callbacks.seek(clamp(frameTime(timeAt(event.clientX)), 0, duration));
    if (dragging.kind === 'move' && (dragging.moved || Math.abs(delta) > 4 || Math.abs(event.clientY - dragging.clientY) > 4)) {
      dragging.moved = true;
      hold();
      scrollRows(event.clientY);
      const length = dragging.end - dragging.start;
      dragging.position = positionAt(event.clientX, event.clientY, { id: dragging.clip.id, kind: dragging.track.kind, length }, dragging.start + delta / pixels);
      // The item goes along with the pointer, while the rows already show how it will be after the drop.
      dragging.floating ??= lift(lanes.querySelector(`[data-clip="${dragging.clip.id}"]`));
      const { item, top } = dragging.floating;
      const down = clamp(event.clientY - dragging.clientY + scroller.scrollTop - dragging.scrollTop, Math.min(0, scroller.scrollTop + ruler.offsetHeight - top), Math.max(0, content.offsetHeight - top - item.offsetHeight));
      item.style.transform = `translate(${delta}px, ${down}px)`;
      const { clip, position } = dragging;
      if (preview(position, () => callbacks.moveClip(clip.id, position), clip.id)) clearDrop();
      else showDrop(position, length);
    }
    if (dragging.kind === 'trim' && (dragging.moved || Math.abs(delta) > 2)) {
      dragging.moved = true;
      const { clip, edge, start, end, asset, playhead } = dragging;
      const boundary = (edge === 'in' ? start : end) + delta / pixels;
      const aligned = $('snap').classList.contains('is-on') && Math.abs(boundary - playhead) * pixels <= 7 ? playhead : boundary;
      const offset = aligned - (edge === 'in' ? start : end);
      const at = (edge === 'in' ? start : end) + offset;
      const value = aligned === playhead ? sourceAfter(clip, at - start) : frameEdge(dragging, edge, at, state.rate);
      const draft = retimeClip(clip, edge, trimRoom(dragging.track, clip, edge, value), asset);
      dragging.value = draft[edge];
      const together = partners(clip.id).size > 1 && callbacks.simulate(() => callbacks.trim(clip.id, edge, dragging.value));
      if (together) render(together, undefined, true); else render(callbacks.state(), draft, true);
      callbacks.trimPreview(clip.id, edge, dragging.value);
      callbacks.tip(`${clipLength(draft).toFixed(2)} s`, event);
    }
    // The picture inside a clip moves, and the clip stays where it is.
    if (dragging.kind === 'slip' && (dragging.moved || Math.abs(delta) > 2)) {
      const { clip, asset } = dragging;
      if (!dragging.moved) callbacks.pause();
      dragging.moved = true;
      const step = clipStep(asset);
      dragging.value = Math.round(-delta / pixels * clipSpeed(clip) / step) * step;
      const result = callbacks.simulate(() => callbacks.slip(clip.id, dragging.value));
      const now = result?.tracks.flatMap((track) => track.clips).find(({ id }) => id === clip.id) ?? clip;
      render(result ?? callbacks.state(), undefined, true);
      callbacks.showFrame(clip.id, now.in);
      callbacks.tip(`Starts ${Math.abs(now.in - clip.in).toFixed(2)} s ${now.in < clip.in ? 'earlier' : 'later'}`, event);
    }
    // The cut between two neighbours moves, and both ends stay where they are.
    if (dragging.kind === 'roll' && (dragging.moved || Math.abs(delta) > 2)) {
      const { clip, edge, start, end, pair } = dragging;
      if (!dragging.moved) callbacks.pause();
      dragging.moved = true;
      dragging.value = frameTime((edge === 'in' ? start : end) + delta / pixels, new Set([...partners(clip.id), ...pair]));
      const result = callbacks.simulate(() => callbacks.roll(clip.id, edge, dragging.value));
      render(result ?? callbacks.state(), undefined, true);
      const now = all.find((entry) => entry.clip.id === pair[1]);
      callbacks.showFrame(pair[1], now.clip.in);
      const by = now.start - (edge === 'in' ? start : end);
      callbacks.tip(`Cut ${Math.abs(by).toFixed(2)} s ${by < 0 ? 'earlier' : 'later'}`, event);
    }
    if (dragging.kind === 'caption' && (dragging.moved || Math.abs(delta) > 2)) {
      dragging.moved = true;
      const { cue, edge, captions } = dragging;
      const boundary = (edge === 'in' ? cue.start : Math.min(cue.end, duration)) + delta / pixels;
      const draft = retimeCaption(cue, edge, frameTime(boundary, cue.id), duration);
      dragging.value = edge === 'in' ? draft.start : draft.end;
      renderCaptions({ ...callbacks.state(), captions: captions.map((item) => item.id === cue.id ? draft : item) });
    }
    if (dragging.kind === 'caption-move' && (dragging.moved || Math.abs(delta) > 4)) {
      const { cue, captions } = dragging;
      if (!dragging.moved) content.setPointerCapture(event.pointerId);
      dragging.moved = true;
      const length = cue.end - cue.start;
      const wanted = cue.start + delta / pixels;
      if (partners(cue.id).size > 1) {
        dragging.position = { time: Math.max(0, frameTime(wanted, partners(cue.id))) };
        render(callbacks.simulate(() => callbacks.moveClip(cue.id, dragging.position)) ?? callbacks.state(), undefined, true);
        return;
      }
      const snapped = snapTime(wanted, cue.id);
      const start = clamp(snapped === wanted ? snapTime(wanted + length, cue.id) - length : snapped, 0, Math.max(0, duration - length));
      dragging.value = start;
      renderCaptions({ ...callbacks.state(), captions: captions.map((item) => item === cue ? { ...cue, start, end: start + length } : item)
        .sort((a, b) => a.start - b.start) });
      const block = captionLane.querySelector(`[data-caption="${cue.id}"]`);
      if (block) {
        block.classList.add('dragging');
        const top = event.clientY - captionLane.getBoundingClientRect().top - dragging.grabbed;
        block.style.top = `${clamp(top, 1, Math.max(1, captionLane.offsetHeight - block.offsetHeight - 2))}px`;
      }
    }
    if (dragging.kind === 'volume' && (dragging.moved || Math.hypot(delta, event.clientY - dragging.clientY) > 2)) {
      const { clip, start, svg, points, grabbed, box } = dragging;
      if (!dragging.moved) callbacks.pause();
      dragging.moved = true;
      const height = box.height - 2 * linePad;
      const rise = (dragging.clientY - event.clientY) / height;
      const moved = (value) => { const next = volumeAt(heightOf(value) + rise); return Math.abs(next - 1) < 0.03 ? 1 : Math.round(next * 100) / 100; };
      // A point moves alone. The line between two points takes both along, and without points the whole line moves.
      const next = points.map(([time, value, ease], index) => [time, grabbed.includes(index) ? moved(value) : value, ease]);
      if (dragging.point !== undefined) {
        const index = dragging.point;
        const free = start + points[index][0] + delta / pixels;
        const step = clipStep(state.assets.get(clip.assetId)) / clipSpeed(clip);
        next[index][0] = clamp(snapTime(free, clip.id) - start, index ? points[index - 1][0] + step : 0, index < points.length - 1 ? points[index + 1][0] - step : clipLength(clip));
      }
      dragging.next = next;
      paintVolumeLine(svg, clip, next, box.width, box.height);
      callbacks.tip(`Volume ${Math.round(next[grabbed[0]][1] * 100)}%`, event);
    }
    if (dragging.kind === 'key' && (dragging.moved || Math.abs(delta) > 2)) {
      const { clip, start, from, times } = dragging;
      if (!dragging.moved) callbacks.pause();
      dragging.moved = true;
      // It stays between its neighbours, on a whole frame, and holds on to the playhead and to cuts.
      const free = start + elapsedAt(clip, from) + delta / pixels;
      const snapped = snapTime(free, clip.id);
      const step = clipStep(state.assets.get(clip.assetId));
      const before = Math.max(clip.in, (times.findLast((time) => time < from - 0.004) ?? -Infinity) + step);
      const after = Math.min(clip.out, (times.find((time) => time > from + 0.004) ?? Infinity) - step);
      if (before > after) return;
      const wanted = sourceAfter(clip, snapped - start);
      dragging.value = Number(clamp(snapped === free ? clip.in + Math.round((wanted - clip.in) / step) * step : wanted, before, after).toFixed(6));
      const block = lanes.querySelector(`[data-clip="${clip.id}"]`);
      const mark = [...block.querySelectorAll('.clip-key')].find((item) => sameMoment(Number(item.dataset.time), from));
      if (mark) mark.style.left = `${elapsedAt(clip, dragging.value) * pixels}px`;
    }
    if (dragging.kind === 'fade' && (dragging.moved || Math.abs(delta) > 2)) {
      const { clip, edge, start, end } = dragging;
      const other = edge === 'fadeIn' ? 'fadeOut' : 'fadeIn';
      const fades = clipFades(clip);
      const length = end - start;
      dragging.moved = true;
      dragging.value = clamp(fades[edge] + (edge === 'fadeIn' ? delta : -delta) / pixels, 0, length - fades[other]);
      render(callbacks.state(), { ...clip, [edge]: dragging.value }, true);
    }
  }

  function endPointer(event) {
    if (!dragging || event.pointerId !== dragging.pointerId) return;
    const gesture = dragging;
    dragging = null;
    callbacks.tip('');
    clearDrop();
    letGo();
    if (gesture.kind === 'rectangle') { finishRectangle(gesture, event); return; }
    // The click that follows selects the caption, so its block has to stay.
    if (gesture.kind === 'caption-move' && !gesture.moved) return;
    if (event.type !== 'pointercancel' && gesture.moved) {
      if (gesture.kind === 'trim') callbacks.trim(gesture.clip.id, gesture.edge, gesture.value);
      if (gesture.kind === 'slip' && gesture.value) callbacks.slip(gesture.clip.id, gesture.value);
      if (gesture.kind === 'roll' && gesture.value !== undefined) callbacks.roll(gesture.clip.id, gesture.edge, gesture.value);
      if (gesture.kind === 'caption-move' && gesture.position) callbacks.moveClip(gesture.cue.id, gesture.position);
      else if (gesture.kind === 'caption-move') callbacks.moveCaption(gesture.cue.id, gesture.value);
      if (gesture.kind === 'caption') callbacks.trimCaption(gesture.cue.id, gesture.edge, gesture.value);
      if (gesture.kind === 'volume' && gesture.next) callbacks.changeVolume(gesture.clip.id, gesture.next, gesture.point);
      if (gesture.kind === 'key' && gesture.value !== undefined) callbacks.moveKey(gesture.clip.id, gesture.from, gesture.value);
      if (gesture.kind === 'fade') callbacks.changeFade(gesture.clip.id, gesture.edge, gesture.value);
      if (gesture.kind === 'move' && gesture.position) callbacks.moveClip(gesture.clip.id, gesture.position);
    }
    if (gesture.kind !== 'scrub') {
      if (['trim', 'slip', 'roll'].includes(gesture.kind)) callbacks.restorePreview();
      // A click on one of several selected items chooses that one.
      if (gesture.kept && !gesture.moved && event.type === 'pointerup') callbacks.select(gesture.clip.id);
      else render(callbacks.state());
    }
  }

  // The blocks are made anew after a press, so a double-click is counted here. `line` asks for both presses on the volume line.
  function pressedAgain({ timeStamp: time, clientX: x, clientY: y }, id, line) {
    const again = lastPress?.id === id && lastPress.line === line && time - lastPress.time < 420 && Math.hypot(x - lastPress.x, y - lastPress.y) < 5;
    lastPress = again ? undefined : { id, line, time, x, y };
    return again;
  }

  content.addEventListener('pointerdown', (event) => {
    if (dragging || event.button !== 0 || !duration || event.target.closest('[data-cut]')) return;
    const caption = event.target.closest('[data-caption]');
    if (caption) {
      const edge = event.target.dataset.trim;
      if (event.ctrlKey || event.metaKey) return;
      const id = caption.dataset.caption;
      const grabbed = event.clientY - caption.getBoundingClientRect().top;
      if (edge) callbacks.openCaption(id, false);
      const { captions } = callbacks.state();
      dragging = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, scrollLeft: scroller.scrollLeft,
        kind: edge ? 'caption' : 'caption-move', edge, grabbed, captions, cue: captions.find((item) => item.id === id) };
      if (!edge) return;
      content.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    const block = event.target.closest('[data-clip]');
    const entry = block && all.find(({ clip }) => clip.id === block.dataset.clip);
    const edge = event.target.dataset.trim;
    const fade = event.target.dataset.fade;
    if (entry && (event.ctrlKey || event.metaKey)) {
      callbacks.select(entry.clip.id, true);
      event.preventDefault();
      return;
    }
    dragging = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, scrollLeft: scroller.scrollLeft, scrollTop: scroller.scrollTop, kind: 'scrub' };
    content.setPointerCapture(event.pointerId);
    const key = event.target.dataset.time;
    const line = event.target.dataset.volume;
    if (entry && line !== undefined) {
      const svg = event.target.closest('svg');
      const { width, height } = svg.getBoundingClientRect();
      const points = volumePoints(entry.clip);
      const at = timeAt(event.clientX) - entry.start;
      // The first press of a double-click selects the clip, and only then this line appears under the pointer.
      const compound = line === 'line' && state.compounds.has(entry.clip.assetId);
      if (pressedAgain(event, entry.clip.id, !compound)) {
        dragging = null;
        if (compound) callbacks.openCompound(entry.clip.id);
        else callbacks.toggleVolumePoint(entry.clip.id, clamp(at, 0, clipLength(entry.clip)), line === 'line' ? undefined : Number(line));
        event.preventDefault();
        return;
      }
      if (line === 'line') {
        const after = points.findIndex(([time]) => time > at);
        Object.assign(dragging, { grabbed: points.length === 1 || after === 0 ? [0] : after < 0 ? [points.length - 1] : [after - 1, after] });
      } else {
        Object.assign(dragging, { point: Number(line), grabbed: [Number(line)] });
        callbacks.chooseKey(entry.clip.id, entry.clip.keys.volume[Number(line)].time, ['volume']);
      }
      Object.assign(dragging, { kind: 'volume', ...entry, svg: lanes.querySelector(`[data-clip="${entry.clip.id}"] .volume-line`), points, box: { width, height } });
      event.preventDefault();
      return;
    }
    if (entry && key !== undefined && event.target.classList.contains('clip-key')) {
      const from = Number(key);
      callbacks.chooseKey(entry.clip.id, from);
      if (entry.track.locked) dragging = null;
      else Object.assign(dragging, { kind: 'key', ...entry, from, times: keyTimes(entry.clip) });
      event.preventDefault();
      return;
    }
    if (entry) {
      // A second press on a compound clip opens it.
      if (!edge && !fade && state.compounds.has(entry.clip.assetId) && pressedAgain(event, entry.clip.id, false)) { dragging = null; event.preventDefault(); callbacks.openCompound(entry.clip.id); return; }
      // Several selected items stay selected, so they can be dragged. With Alt only the item itself is chosen.
      const kept = !event.altKey && state.selectedClips.has(entry.clip.id) && state.selectedClips.size + state.selectedCaptions.size > 1;
      if (!kept) callbacks.select(entry.clip.id, false, event.altKey);
      if (entry.track.locked) { dragging = null; return; }
      dragging.kept = kept;
      if (fade) Object.assign(dragging, { kind: 'fade', ...entry, edge: fade });
      else if (edge && event.shiftKey) {
        const pair = callbacks.pairAt(entry.clip.id, edge);
        if (pair) Object.assign(dragging, { kind: 'roll', ...entry, edge, pair });
        else dragging = null;
      } else if (event.shiftKey) {
        const asset = state.assets.get(entry.clip.assetId);
        if (asset && asset.kind !== 'image' && !isFrozen(entry.clip)) Object.assign(dragging, { kind: 'slip', ...entry, asset });
        else dragging = null;
      } else if (edge) Object.assign(dragging, { kind: 'trim', ...entry, edge, asset: state.assets.get(entry.clip.assetId), playhead: callbacks.state().time });
      else Object.assign(dragging, { kind: 'move', ...entry });
    } else if (event.target.closest('#ruler') || event.pointerType === 'touch') {
      callbacks.seek(clamp(frameTime(timeAt(event.clientX)), 0, duration));
    } else {
      const origin = content.getBoundingClientRect();
      const additive = event.ctrlKey || event.metaKey || event.shiftKey;
      const baseCaptions = additive ? [...state.selectedCaptions] : [];
      if (additive && state.selectedCaption) baseCaptions.push(state.selectedCaption);
      Object.assign(dragging, { kind: 'rectangle', originX: event.clientX - origin.left, originY: event.clientY - origin.top,
        additive, baseClips: additive ? state.selectedClips : [], baseCaptions });
    }
    event.preventDefault();
  });
  content.addEventListener('pointermove', movePointer);
  content.addEventListener('pointerup', endPointer);
  content.addEventListener('pointercancel', endPointer);
  content.addEventListener('lostpointercapture', (event) => {
    if (dragging?.kind === 'rectangle') endPointer(event);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || dragging?.kind !== 'rectangle') return;
    const { pointerId } = dragging;
    endPointer({ type: 'pointercancel', pointerId });
    if (content.hasPointerCapture(pointerId)) content.releasePointerCapture(pointerId);
    event.preventDefault();
  });
  content.addEventListener('click', (event) => {
    const button = event.target.closest('[data-cut]');
    if (button) callbacks.editTransition(button.dataset.cut);
  });
  // A row moves by its name. A click on the name makes it the place for new items.
  let carried;
  headers.addEventListener('pointerdown', (event) => {
    const header = event.target.closest('[data-track]');
    if (!header || event.button !== 0 || event.target.closest('button')) return;
    carried = { pointerId: event.pointerId, id: header.dataset.track, y: event.clientY, header };
    headers.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  headers.addEventListener('pointermove', (event) => {
    if (carried?.pointerId !== event.pointerId || !carried.moved && Math.abs(event.clientY - carried.y) <= 4) return;
    carried.moved = true;
    carried.header.classList.add('carried');
    scrollRows(event.clientY);
    carried.row = rowAt(event.clientY);
    showRow(carried.row);
  });
  function dropRow(event) {
    if (carried?.pointerId !== event.pointerId) return;
    const { id, row, moved, header } = carried;
    carried = undefined;
    header.classList.remove('carried');
    clearDrop();
    if (event.type !== 'pointerup') return;
    if (moved) callbacks.moveTrack(id, row);
    else callbacks.aimTrack(id);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) headers.addEventListener(type, dropRow);
  headers.addEventListener('click', (event) => {
    const add = event.target.closest('[data-row]');
    if (add) {
      const { left, bottom } = add.getBoundingClientRect();
      callbacks.rowMenu({ x: left, y: bottom + 4, row: Number(add.dataset.row) });
      return;
    }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action) callbacks.trackAction(event.target.closest('[data-track]').dataset.track, action);
  });
  captionLane.addEventListener('click', (event) => {
    const caption = event.target.closest('[data-caption]');
    if (caption) callbacks.openCaption(caption.dataset.caption, event.ctrlKey || event.metaKey);
  });
  content.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (dragging || !duration) return;
    callbacks.editMenu({ x: event.clientX, y: event.clientY, clip: event.target.closest('[data-clip]')?.dataset.clip,
      caption: event.target.closest('[data-caption]')?.dataset.caption, track: event.target.closest('[data-lane]')?.dataset.lane, free: timeAt(event.clientX),
      position: clamp(frameTime(timeAt(event.clientX)), 0, duration) });
  });
  content.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.dataset.clip) {
      callbacks.select(event.target.dataset.clip, event.ctrlKey || event.metaKey);
      event.preventDefault();
    }
  });

  function setZoom(value, fit = false) {
    const next = Math.round(clamp(Number(value), 0, 100) * 10) / 10;
    if (!fit && next === zoom) return;
    zoom = next;
    $('zoom').value = zoom;
    $('zoom').style.setProperty('--fill', `${zoom}%`);
    $('zoom-in').disabled = zoom === 100;
    $('zoom-out').disabled = zoom === 0;
    if (!state) return;
    const nextState = callbacks.state();
    const width = viewportWidth();
    const playhead = xAt(nextState.time) - scroller.scrollLeft;
    const anchor = playhead >= 0 && playhead < width ? playhead : width / 2;
    render(nextState);
    setScrollLeft(fit ? 0 : xAt(nextState.time) - anchor);
    browsing = !fit;
    renderRuler();
  }
  $('zoom').addEventListener('input', (event) => setZoom(event.target.value));
  $('zoom-in').addEventListener('click', () => setZoom(zoom + 8));
  $('zoom-out').addEventListener('click', () => setZoom(zoom - 8));
  $('zoom-fit').addEventListener('click', () => setZoom(fitZoom, true));
  scroller.addEventListener('scroll', () => {
    if (scroller.scrollLeft !== programmaticScroll) browsing = true;
    renderRuler();
    paintWaves();
    if (dragging?.kind === 'rectangle' && dragging.moved) paintRectangle(dragging);
  }, { passive: true });
  timeline.addEventListener('wheel', (event) => {
    const { deltaX, deltaY } = event;
    if (!deltaX && !deltaY) return;
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewportWidth() : 1;
    if (event.ctrlKey) {
      event.preventDefault();
      if (!state || dragging) return;
      wheelZoom -= clamp((deltaY || deltaX) * units / 15, -12, 12);
      if (!wheelFrame) {
        wheelFrame = requestAnimationFrame(() => {
          const nextZoom = zoom + wheelZoom;
          wheelFrame = null;
          wheelZoom = 0;
          if (!dragging) setZoom(nextZoom);
        });
      }
    } else if (event.altKey || (deltaX && !scroller.contains(event.target))) {
      event.preventDefault();
      const pan = Math.abs(deltaX) > Math.abs(deltaY) || !event.altKey ? deltaX : deltaY;
      browsing = true;
      setScrollLeft(scroller.scrollLeft + pan * units);
    } else if (deltaX) browsing = true;
  }, { passive: false });
  $('snap').addEventListener('click', () => {
    const enabled = $('snap').classList.toggle('is-on');
    $('snap').setAttribute('aria-pressed', String(enabled));
  });
  new ResizeObserver(() => { if (state && !dragging && !held) render(callbacks.state()); }).observe(scroller);

  function stopPreview() {
    clearDrop();
    timeline.classList.remove('previewing');
    if (!held || dragging) return;
    letGo();
    render(callbacks.state());
  }
  timeline.addEventListener('dragover', (event) => {
    const types = event.dataTransfer.types;
    if (!types.includes('Files') && !types.includes(mediaDragType)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    if (!types.includes(mediaDragType)) return;
    timeline.classList.add('drag-over');
    const item = callbacks.dragged();
    if (!item || !state) return;
    // Rows are redrawn during the drag, so the drop has to reach something that stays.
    timeline.classList.add('previewing');
    if (lanes.contains(event.target) || headers.contains(event.target)) return;
    hold();
    scrollRows(event.clientY);
    const position = positionAt(event.clientX, event.clientY, item);
    if (preview(position, () => item.drop(position))) clearDrop();
    else showDrop(position, item.length);
  });
  timeline.addEventListener('dragleave', (event) => {
    if (timeline.contains(event.relatedTarget)) return;
    timeline.classList.remove('drag-over');
    stopPreview();
  });
  document.addEventListener('dragend', stopPreview);
  timeline.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    timeline.classList.remove('drag-over');
    const item = event.dataTransfer.types.includes(mediaDragType) && callbacks.dragged();
    const position = item && positionAt(event.clientX, event.clientY, item);
    stopPreview();
    if (item) item.drop(position);
    else if (event.dataTransfer.files.length) callbacks.importFiles(Array.from(event.dataTransfer.files));
  });

  setZoom(fitZoom, true);
  // A drag in progress draws the timeline itself and shows the latest state when it ends.
  return { render: (next) => { if (!held) render(next); }, renderCaptions, updateTime, fit: () => setZoom(fitZoom, true),
    shade(pieces) { if (!shaded.length && !pieces.length) return; shaded = pieces; renderShades(); } };
}
