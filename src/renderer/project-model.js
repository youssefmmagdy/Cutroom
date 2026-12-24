export const mainTrackId = 'main';
export const roundTime = (value) => Number(value.toFixed(6));
export const clipSpeed = (clip) => clip.speed ?? 1;
export const clipLength = (clip) => (clip.out - clip.in) / clipSpeed(clip);
export const sourceAt = (entry, time) => entry.clip.in + (time - entry.start) * clipSpeed(entry.clip);
export const isFrozen = (clip) => clip?.freeze !== undefined;
// Stills and frozen frames have no source length of their own.
export const stillLength = 3600;
export const sourceLimit = (clip, asset) => isFrozen(clip) ? stillLength : asset?.duration;
// The moment of the source file on screen. A frozen clip shows one frame for as long as it lasts.
export const mediaTime = (entry, time) => entry.clip.freeze ?? sourceAt(entry, time);
export const volumeLimit = 3;
export const defaultTransform = Object.freeze({ x: 0, y: 0, scale: 1, angle: 0, opacity: 1, fit: 'fit',
  left: 0, top: 0, right: 0, bottom: 0, flipX: false, flipY: false });
// `background` fills whatever the pictures leave empty: a color, or 'blur' for a soft copy of the picture itself.
export const defaultCanvas = Object.freeze({ mode: 'source', width: 1920, height: 1080, background: '#000000' });
export const validBackground = (value) => value === 'blur' || typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value);
// `overlap` transitions show both shots at once, so they need spare footage on each side of the cut.
export const transitionKinds = Object.freeze({
  dissolve: { name: 'Dissolve', detail: 'Blend adjacent shots', overlap: true },
  slide: { name: 'Slide', detail: 'Push the next shot in', overlap: true },
  wipe: { name: 'Wipe', detail: 'Uncover the next shot', overlap: true },
  black: { name: 'Fade through black', detail: 'Dip to black at the cut', overlap: false },
  white: { name: 'White flash', detail: 'A quick flash at the cut', overlap: false }
});
export const makeTrack = (id, kind, name) => ({ id, kind, name, locked: false, hidden: false, muted: false, clips: [] });
export const animatedProperties = Object.freeze({ x: [-2, 2], y: [-2, 2], scale: [0.05, 4], opacity: [0, 1] });
export const colorProperties = Object.freeze({ brightness: [0, 2], contrast: [0, 2], saturation: [0, 2], warmth: [-1, 1], light: [0.5, 2] });
export const keyframeLimit = 200;
export const neutralColor = Object.freeze({ brightness: 1, contrast: 1, saturation: 1, warmth: 0, light: 1 });
export const filterPresets = Object.freeze({
  // Measured from a finished grade: bright middle tones, rich color, greens kept natural.
  fresh: { name: 'Fresh', detail: 'Bright, saturated spring color', swatch: '#b9d95a',
    color: { brightness: 0.872, contrast: 1.018, light: 1.18,
      matrix: [[1.3442, -0.085, 0.0947], [0.0333, 1.385, -0.0422], [0.05, 0.1646, 1.1427]] } },
  vivid: { name: 'Vivid', detail: 'Richer color', swatch: '#f7b66f', color: { brightness: 1.04, contrast: 1.13, saturation: 1.4 } },
  soft: { name: 'Soft light', detail: 'Brighter, softer tones', swatch: '#f2c3d7', color: { brightness: 1.09, contrast: 0.84, saturation: 0.78 } },
  mono: { name: 'Monochrome', detail: 'Black and white', swatch: '#d5dae0', color: { contrast: 1.12, saturation: 0 } },
  matte: { name: 'Matte', detail: 'Muted color and contrast', swatch: '#aab598', color: { contrast: 0.75, saturation: 0.68 } },
  punch: { name: 'High contrast', detail: 'Deeper shadows', swatch: '#b0a6f3', color: { brightness: 0.98, contrast: 1.35, saturation: 1.1 } },
  bold: { name: 'Bold Saturation', detail: 'Rich, warm color', swatch: '#ffb347',
    color: { brightness: 1.04, contrast: 1.08, saturation: 1.6, warmth: 0.4 } },
  spring: { name: 'Spring Scene', detail: 'Bright golden light', swatch: '#f6d77a',
    color: { brightness: 1.1, contrast: 0.95, saturation: 1.3, warmth: 0.75 } }
});
// Effects change the picture beneath them; `adjustable` effects scale with intensity.
export const effectPresets = Object.freeze({
  zoom: { name: 'Zoom to point', detail: 'Punch in on a face or detail', glyph: 'expand', adjustable: false },
  zoomIn: { name: 'Slow zoom in', detail: 'Push in across the layer', glyph: 'expand', adjustable: true },
  zoomOut: { name: 'Slow zoom out', detail: 'Pull back across the layer', glyph: 'fit', adjustable: true },
  blur: { name: 'Blur', detail: 'Soften the whole frame', glyph: '=◌', adjustable: true },
  vignette: { name: 'Vignette', detail: 'Darken the edges', glyph: '=◍', adjustable: true },
  mirror: { name: 'Mirror', detail: 'Flip the frame', glyph: 'transition', adjustable: false }
});
// Filter and effect tracks hold layers that change every video track beneath them while they run.
export const layerPresets = Object.freeze({ filter: filterPresets, effect: effectPresets });
export const isLayerKind = (kind) => Object.hasOwn(layerPresets, kind);
export const isTimedKind = (kind) => kind === 'title' || isLayerKind(kind);

export function propertyKeys(clip, name) {
  const points = clip.keyframes ?? [];
  return points.filter((point, index) => index === 0 || index === points.length - 1 ||
    point[name] !== points[index - 1][name] || point[name] !== points[index + 1][name]);
}

export function transformAt(clip, sourceTime) {
  const transform = { ...defaultTransform, ...clip.transform };
  const points = clip.keyframes;
  if (!points?.length) return transform;
  const index = points.findIndex(({ time }) => time >= sourceTime);
  const right = points[index] ?? points.at(-1);
  const left = index > 0 ? points[index - 1] : right;
  const portion = left === right ? 0 : (sourceTime - left.time) / (right.time - left.time);
  for (const key of Object.keys(animatedProperties)) transform[key] = left[key] + (right[key] - left[key]) * portion;
  return transform;
}

export function colorAdjustments(clip) {
  const { brightness = 1, contrast = 1, saturation = 1, warmth = 0, light = 1 } = clip.color ?? {};
  return { brightness, contrast, saturation, warmth, light };
}

const isNeutral = (color) => !color.matrix && Object.entries(neutralColor).every(([key, value]) => color[key] === value);

export function colorStages(clip) {
  const color = colorAdjustments(clip);
  return isNeutral(color) ? [] : [color];
}

export function scaledColor(color, intensity = 1) {
  const mix = (value, neutral) => Number((neutral + (value - neutral) * intensity).toFixed(6));
  const result = Object.fromEntries(Object.entries(neutralColor).map(([key, neutral]) => [key, mix(color[key] ?? neutral, neutral)]));
  // Some looks carry their own channel mix, measured from a finished grade.
  if (color.matrix && intensity) result.matrix = color.matrix.map((row, y) => row.map((value, x) => mix(value, x === y ? 1 : 0)));
  return result;
}

// What a filter or effect layer does at a timeline moment: { color } or { zoom, blur, vignette, mirror }.
export function layerLook(entry, time) {
  const { clip, track, start, end } = entry;
  const intensity = clip.intensity ?? 1;
  if (track.kind === 'filter') {
    const color = scaledColor(filterPresets[clip.preset]?.color ?? {}, intensity);
    return isNeutral(color) ? null : { color };
  }
  const zoom = layerZoom(clip);
  if (zoom) {
    const { x, y } = zoom;
    return { zoom: zoomAt(zoom, time - start, end - start), x, y };
  }
  switch (clip.preset) {
    case 'blur': return intensity ? { blur: blurRange * intensity } : null;
    case 'vignette': return intensity ? { vignette: vignetteRange * intensity } : null;
    case 'mirror': return { mirror: true };
    default: return null;
  }
}

export const zoomProperties = Object.freeze({ from: [1, 4], to: [1, 4], x: [0, 1], y: [0, 1], ramp: [0, 10], release: [0, 10] });
export const defaultZoom = Object.freeze({ from: 1, to: 1.4, x: 0.5, y: 0.35, ramp: 0.35, release: 0 });

// The zoom a layer makes: from one scale to another around a point of the frame. A ramp of 0 drifts across the whole layer.
export function layerZoom(clip) {
  const range = zoomRange * (clip.intensity ?? 1);
  if (clip.preset === 'zoom') return { ...defaultZoom, ...clip.zoom };
  if (clip.preset === 'zoomIn') return { ...defaultZoom, from: 1, to: 1 + range, y: 0.5, ramp: 0 };
  if (clip.preset === 'zoomOut') return { ...defaultZoom, from: 1 + range, to: 1, y: 0.5, ramp: 0 };
  return null;
}

const easeOut = (value) => 1 - (1 - Math.min(1, Math.max(0, value))) ** 3;

export function zoomAt({ from, to, ramp, release }, elapsed, length) {
  const arrive = ramp ? easeOut(elapsed / ramp) : Math.min(1, Math.max(0, elapsed / Math.max(0.000001, length)));
  const level = from + (to - from) * arrive;
  return release ? level + (from - level) * easeOut((elapsed - length + release) / release) : level;
}
export const zoomRange = 0.2;
// Blur sigma as a share of frame height, and the vignette falloff angle (radians).
const blurRange = 0.012;
const vignetteRange = Math.PI / 3;
export const blurSigma = (look, height) => look.blur * height;

// Saturation followed by a warm/cool channel balance, as one 3x3 RGB matrix (rows: output r, g, b).
export function colorMatrix({ saturation = 1, warmth = 0, matrix }) {
  if (matrix) return matrix;
  const weights = [0.213, 0.715, 0.072];
  const gains = [1 + 0.16 * warmth, 1 + 0.1 * warmth, 1 - 0.22 * warmth];
  return gains.map((gain, row) => weights.map((weight, col) =>
    Number((gain * (weight * (1 - saturation) + (row === col ? saturation : 0))).toFixed(6))));
}

export function clipFades(clip) {
  const duration = clipLength(clip);
  const fadeIn = Math.max(0, clip.fadeIn ?? 0);
  const fadeOut = Math.max(0, clip.fadeOut ?? 0);
  const scale = Math.min(1, duration / (fadeIn + fadeOut || 1));
  return { fadeIn: fadeIn * scale, fadeOut: fadeOut * scale };
}

export function audioGain(clip, elapsed) {
  const { fadeIn, fadeOut } = clipFades(clip);
  return Math.max(0, Math.min(1, fadeIn ? elapsed / fadeIn : 1,
    fadeOut ? (clipLength(clip) - elapsed) / fadeOut : 1));
}

export function transitionLimit(left, right, kind, assets) {
  if (!left || !right) return 0;
  let limit = Math.min(2, left.end - left.start, right.end - right.start);
  if (transitionKinds[kind].overlap) {
    const outgoing = assets.get(left.clip.assetId);
    const incoming = assets.get(right.clip.assetId);
    if (!outgoing || !incoming) return 0;
    if (outgoing.kind !== 'image' && !isFrozen(left.clip)) limit = Math.min(limit, 2 * (outgoing.duration - left.clip.out) / clipSpeed(left.clip));
    if (incoming.kind !== 'image' && !isFrozen(right.clip)) limit = Math.min(limit, 2 * right.clip.in / clipSpeed(right.clip));
  }
  return Math.max(0, Math.floor(limit * 1e6 + 0.00001) / 1e6);
}

export function transitionWindows(project, assets) {
  const track = project.tracks.find(({ id }) => id === mainTrackId);
  const entries = trackEntries(track);
  const indices = new Map(entries.map(({ clip }, index) => [clip.id, index]));
  return (project.transitions ?? []).flatMap(({ from, to, kind, duration }) => {
    const index = indices.get(from);
    const left = entries[index];
    const right = entries[index + 1];
    if (right?.clip.id !== to) return [];
    const length = Math.min(duration, transitionLimit(left, right, kind, assets));
    if (length < 0.08) return [];
    const cut = left.end;
    return [{ from, to, kind, duration: length, left, right, cut, start: cut - length / 2, end: cut + length / 2 }];
  });
}

export function sequence(clips) {
  let start = 0;
  return clips.map((clip) => {
    const end = start + clipLength(clip);
    const entry = { clip, start, end };
    start = end;
    return entry;
  });
}

export function timedEntry(clip) {
  return { clip, start: clip.start, end: clip.start + clipLength(clip) };
}

export function trackEntries(track) {
  const entries = track.id === mainTrackId ? sequence(track.clips) : track.clips.map(timedEntry);
  return entries.map((entry) => ({ ...entry, track }));
}

export function roomFor(clips, candidate) {
  const { start, end } = timedEntry(candidate);
  return start >= 0 && clips.every((clip) => clip.id === candidate.id ||
    clip.start >= end - 0.000002 || clip.start + clipLength(clip) <= start + 0.000002);
}

export function legacyTracks(clips = [], sounds = []) {
  const main = { ...makeTrack(mainTrackId, 'video', 'Main video'), clips };
  const audio = [makeTrack('a1', 'audio', 'Audio 1')];
  for (const clip of sounds.slice().sort((a, b) => a.start - b.start)) {
    let track = audio.find((lane) => roomFor(lane.clips, clip));
    if (!track) {
      track = makeTrack((audio.length + 10).toString(16), 'audio', `Audio ${audio.length + 1}`);
      audio.push(track);
    }
    track.clips.push(clip);
  }
  return [main, ...audio];
}

export function evaluate(project) {
  const tracks = project.tracks.map((track) => ({ track, entries: trackEntries(track) }));
  const entries = tracks.flatMap((lane) => lane.entries);
  const pictures = entries.filter(({ track }) => track.kind === 'video' && !track.hidden);
  const visuals = entries.filter(({ track }) => (track.kind === 'video' || isLayerKind(track.kind)) && !track.hidden);
  const titles = entries.filter(({ track }) => track.kind === 'title' && !track.hidden).reverse()
    .map(({ clip, start, end }, layer) => ({ id: clip.id, start, end, text: clip.text, appearance: clip.appearance, layer,
      ...(clip.reveal && { reveal: clip.reveal }) }));
  const duration = entries.reduce((end, entry) => Math.max(end, entry.end), 0);
  return { tracks, entries, pictures, visuals, titles, duration };
}

export function audioStems(entries, assets) {
  return entries.filter(({ track, clip }) => !track.muted && !clip.muted && !isFrozen(clip) && clip.volume > 0 &&
    assets.get(clip.assetId)?.hasAudio).map(({ clip, start }) => ({ ...clip, start }));
}

export function canvasSize(project, assets) {
  const canvas = project.canvas ?? defaultCanvas;
  if (canvas.mode === 'custom') return [canvas.width, canvas.height];
  if (canvas.mode === 'landscape') return [1920, 1080];
  if (canvas.mode === 'portrait') return [1080, 1920];
  if (canvas.mode === 'square') return [1080, 1080];
  if (canvas.mode === 'social') return [1080, 1350];
  const clip = project.tracks.find(({ id }) => id === mainTrackId)?.clips[0] ??
    project.tracks.find((track) => track.kind === 'video' && track.clips.length)?.clips[0];
  const asset = assets.get(clip?.assetId);
  return [asset?.width || 1920, asset?.height || 1080];
}

export function pictureGeometry(transform, sw, sh, width, height) {
  const { x, y, angle, scale, opacity, fit, left, top, right, bottom, flipX, flipY } = { ...defaultTransform, ...transform };
  const sx = Math.floor(sw * left);
  const sy = Math.floor(sh * top);
  const cw = Math.max(1, sw - sx - Math.floor(sw * right));
  const ch = Math.max(1, sh - sy - Math.floor(sh * bottom));
  const factor = (fit === 'fill' ? Math.max : Math.min)(width / cw, height / ch) * scale;
  return { sx, sy, cw, ch, w: Math.max(1, Math.round(cw * factor)), h: Math.max(1, Math.round(ch * factor)),
    x: width * (0.5 + x), y: height * (0.5 + y), angle: angle * Math.PI / 180, opacity, flipX, flipY };
}

const captionMinimum = 0.1;

// Keeps the word timings that still fall inside the caption after its start moves by `shift` seconds.
function shiftedWords(words, shift, length, offset = 0) {
  return words.map((word) => ({ from: word.from - offset, to: word.to - offset,
    start: roundTime(Math.max(0, word.start - shift)), end: roundTime(Math.min(length, word.end - shift)) }))
    .filter((word) => word.end > word.start);
}

// Moves one edge of a caption, stopping at the neighbouring captions and the ends of the timeline.
export function retimeCaption(cue, edge, value, captions, duration) {
  const minimum = Math.min(captionMinimum, cue.end - cue.start);
  const others = captions.filter((other) => other.id !== cue.id);
  let { start, end } = cue;
  if (edge === 'in') {
    const floor = others.reduce((limit, other) => other.end <= cue.start + 0.000001 ? Math.max(limit, other.end) : limit, 0);
    start = roundTime(Math.max(floor, Math.min(value, cue.end - minimum)));
  } else {
    const ceiling = others.reduce((limit, other) => other.start >= cue.end - 0.000001 ? Math.min(limit, other.start) : limit, duration);
    end = roundTime(Math.min(ceiling, Math.max(value, cue.start + minimum)));
  }
  if (start === cue.start && end === cue.end) return cue;
  return { ...cue, start, end, ...(cue.words && { words: shiftedWords(cue.words, start - cue.start, end - start) }) };
}

// Splits a caption at a timeline position, dividing its text at the nearest space. A single word stays on both halves.
export function splitCaption(cue, position, id) {
  const elapsed = position - cue.start;
  if (elapsed < captionMinimum - 0.000001 || cue.end - position < captionMinimum - 0.000001) return null;
  const spoken = cue.words?.find((word) => (word.start + word.end) / 2 >= elapsed);
  const target = spoken ? spoken.from : cue.text.length * elapsed / (cue.end - cue.start);
  let gap;
  for (const match of cue.text.matchAll(/\s+/g)) {
    if (match.index && match.index + match[0].length < cue.text.length &&
        (!gap || Math.abs(match.index + match[0].length - target) < Math.abs(gap.index + gap[0].length - target))) gap = match;
  }
  const offset = gap ? gap.index + gap[0].length : 0;
  const first = gap ? cue.text.slice(0, gap.index) : cue.text;
  const boundary = roundTime(position);
  const left = { ...cue, end: boundary, text: first };
  const right = { ...cue, id, start: boundary, text: cue.text.slice(offset) };
  if (cue.words) {
    left.words = shiftedWords(cue.words.filter((word) => word.to <= first.length), 0, boundary - cue.start);
    right.words = shiftedWords(cue.words.filter((word) => word.from >= offset), elapsed, cue.end - boundary, offset);
  }
  return [left, right];
}

// Transform values that place a picture in one part of the canvas and fill it, keeping `focus` (0 to 1) in view.
export const picturePlaces = Object.freeze({ full: [0, 0, 1, 1], top: [0, 0, 1, 0.5], bottom: [0, 0.5, 1, 0.5],
  left: [0, 0, 0.5, 1], right: [0.5, 0, 0.5, 1], corner: [0.62, 0.05, 0.33, 0.33] });

export function placePicture(place, asset, width, height, focus = { x: 0.5, y: 0.35 }) {
  let [x, y, w, h] = picturePlaces[place];
  // Halves leave a thin line between them, where the canvas background shows.
  const gap = 0.002 * Math.max(width, height);
  if (h === 0.5) { h -= gap / height; if (y) y += gap / height; }
  if (w === 0.5) { w -= gap / width; if (x) x += gap / width; }
  const target = w * width / (h * height);
  const ratio = asset.width / asset.height;
  const keepX = Math.min(1, target / ratio);
  const keepY = Math.min(1, ratio / target);
  const cut = (keep, at) => Math.min(1 - keep, Math.max(0, at - keep / 2));
  const left = roundTime(cut(keepX, focus.x));
  const top = roundTime(cut(keepY, focus.y));
  // `fit` sizes the cropped picture to the canvas, so scale it down to the part it should cover.
  const cropped = { w: asset.width * keepX, h: asset.height * keepY };
  const fit = Math.min(width / cropped.w, height / cropped.h);
  return { ...defaultTransform, fit: 'fit', x: roundTime(x + w / 2 - 0.5), y: roundTime(y + h / 2 - 0.5),
    scale: roundTime(w * width / cropped.w / fit), left, top,
    right: roundTime(1 - keepX - left), bottom: roundTime(1 - keepY - top) };
}

export function clipStep(asset) {
  return asset?.kind === 'audio' || asset?.kind === 'image' ? 0.01 : 1 / (asset?.fps || 30);
}

export function adjustRipple(next, boundary, delta) {
  return adjustRipples(next, [{ boundary, delta }]);
}

export function adjustRipples(next, changes) {
  if (!next.rippleOthers || !changes.length) return next;
  const shift = (time) => roundTime(changes.reduce((sum, { boundary, delta }) => time >= boundary - 0.000001 ? sum + delta : sum, 0));
  const tracks = next.tracks.map((track) => track.id === mainTrackId || track.locked ? track : {
    ...track, clips: track.clips.map((clip) => {
      const delta = shift(clip.start);
      return delta ? { ...clip, start: roundTime(clip.start + delta) } : clip;
    })
  });
  if (tracks.some((track) => track.id !== mainTrackId && track.clips.some((clip) => !roomFor(track.clips, clip)))) return null;
  const shifts = next.captions.map((cue) => shift(cue.start));
  const captions = next.captions.map((cue, index) => shifts[index]
    ? { ...cue, start: roundTime(cue.start + shifts[index]), end: roundTime(cue.end + shifts[index]) } : cue);
  const overlaps = (a, b) => a.start < b.end - 0.000002 && b.start < a.end - 0.000002;
  if (captions.some((cue, index) => cue.start < 0 || cue !== next.captions[index] &&
      captions.some((other, otherIndex) => shifts[index] !== shifts[otherIndex] &&
        overlaps(cue, other) && !overlaps(next.captions[index], next.captions[otherIndex])))) return null;
  return { ...next, tracks, captions };
}

export const withClips = (project, id, clips) =>
  ({ ...project, tracks: project.tracks.map((track) => track.id === id ? { ...track, clips } : track) });

export function addTrack(next, kind) {
  const count = next.tracks.filter((track) => track.kind === kind && track.id !== mainTrackId).length;
  const labels = { video: 'Video', audio: 'Audio', title: 'Titles', filter: 'Filters', effect: 'Effects' };
  const plural = kind === 'title' || isLayerKind(kind);
  const track = makeTrack(crypto.randomUUID(), kind, plural && !count ? labels[kind] : `${labels[kind]} ${count + 1}`);
  const tracks = next.tracks.slice();
  // Titles sit on top; new filter and effect tracks go just below them so they cover every video track.
  const index = kind === 'audio' ? tracks.length : kind === 'title' ? 0 : tracks.findIndex((lane) => lane.kind !== 'title');
  tracks.splice(index, 0, track);
  return { next: { ...next, tracks }, track };
}

const between = (value, low, high) => Math.max(low, Math.min(value, high));

// Cuts a clip in two at a timeline moment, on a whole frame of its source.
export function splitClip(project, entry, asset, time) {
  const { clip, start, track } = entry;
  const minimum = clipStep(asset);
  const source = roundTime(between(Math.round(sourceAt(entry, time) / minimum) * minimum, clip.in + minimum, clip.out - minimum));
  const cutTime = start + (source - clip.in) / clipSpeed(clip);
  const right = { ...clip, id: crypto.randomUUID(), in: source, ...(clip.fadeIn && { fadeIn: 0 }) };
  if (right.start !== undefined) right.start = roundTime(cutTime);
  const left = { ...clip, out: source, ...(clip.fadeOut && { fadeOut: 0 }) };
  for (const piece of [left, right]) if (clip.fadeIn || clip.fadeOut) Object.assign(piece, clipFades(piece));
  const next = withClips(project, track.id, track.clips.flatMap((item) => item.id === clip.id ? [left, right] : item));
  if (track.id === mainTrackId) next.transitions = next.transitions.map((edit) => edit.from === clip.id ? { ...edit, from: right.id } : edit);
  return { next, left, right, cutTime };
}

// Holds one frame of a clip for `length` seconds and moves the rest of the clip after it. `next` is null when other tracks have no room.
export function freezeClip(project, entry, asset, time, length) {
  const { clip, track, start } = entry;
  const step = clipStep(asset);
  const source = roundTime(between(Math.round(sourceAt(entry, time) / step) * step, clip.in, clip.out));
  const cutTime = roundTime(start + (source - clip.in) / clipSpeed(clip));
  const { speed, preservePitch, fadeIn, fadeOut, keyframes, start: placed, ...look } = clip;
  const still = { ...look, id: crypto.randomUUID(), in: 0, out: length, muted: true,
    freeze: roundTime(Math.min(source, asset.duration - step)), ...(keyframes && { transform: transformAt(clip, source) }) };
  const left = source - clip.in >= step - 0.000001 ? { ...clip, out: source, ...(fadeOut && { fadeOut: 0 }) } : null;
  const right = clip.out - source >= step - 0.000001
    ? { ...clip, id: left ? crypto.randomUUID() : clip.id, in: source, ...(left && fadeIn && { fadeIn: 0 }) } : null;
  const main = track.id === mainTrackId;
  if (!main) {
    still.start = cutTime;
    if (right) right.start = roundTime(cutTime + length);
  }
  const pieces = [left, still, right].filter(Boolean);
  for (const piece of pieces) if (piece.fadeIn || piece.fadeOut) Object.assign(piece, clipFades(piece));
  let next = withClips(project, track.id, track.clips.flatMap((item) => item.id === clip.id ? pieces
    : !main && item.start >= entry.end - 0.000002 ? { ...item, start: roundTime(item.start + length) } : item));
  next.transitions = next.transitions.map((edit) => edit.from === clip.id ? { ...edit, from: pieces.at(-1).id } : edit);
  if (main) next = adjustRipple(next, cutTime, length);
  return { next, still, cutTime };
}
