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
  // Bright looks: each one lifts the middle tones and keeps black and white in place.
  bright: { name: 'Bright', detail: 'More light, natural color', swatch: '#fff2b8', color: { contrast: 1.02, saturation: 1.1, light: 1.3 } },
  clean: { name: 'Clean white', detail: 'White walls, clear skin', swatch: '#ffffff', color: { brightness: 1.08, saturation: 1.04, light: 1.22 } },
  glow: { name: 'Skin glow', detail: 'Soft, warm and bright faces', swatch: '#ffd9bd', color: { brightness: 1.03, contrast: 0.95, saturation: 1.08, warmth: 0.18, light: 1.3 } },
  sunny: { name: 'Sunny day', detail: 'Bright, warm and rich', swatch: '#ffd75e', color: { brightness: 1.05, saturation: 1.22, warmth: 0.35, light: 1.24 } },
  candy: { name: 'Candy', detail: 'Bright with strong color', swatch: '#ff8fb8', color: { brightness: 1.03, saturation: 1.5, light: 1.3 } },
  crisp: { name: 'Crisp', detail: 'Bright with clear contrast', swatch: '#bfe8ff', color: { brightness: 1.06, contrast: 1.14, saturation: 1.15, light: 1.34 } },
  garden: { name: 'Garden', detail: 'Fresh greens, lots of light', swatch: '#a9e05f',
    color: { brightness: 0.98, light: 1.28, matrix: [[1.22, -0.05, 0.05], [0.02, 1.26, -0.03], [0.03, 0.1, 1.08]] } },
  sky: { name: 'Clear sky', detail: 'Cool, bright blues', swatch: '#8fd0ff', color: { brightness: 1.05, saturation: 1.25, warmth: -0.25, light: 1.28 } },
  airy: { name: 'Airy', detail: 'Very light and soft', swatch: '#eef6f2', color: { brightness: 1.12, contrast: 0.9, saturation: 1.05, light: 1.25 } },
  pastel: { name: 'Pastel', detail: 'Pale, gentle color', swatch: '#e3d0ff', color: { brightness: 1.1, contrast: 0.82, saturation: 0.92, light: 1.22 } },
  rose: { name: 'Rose', detail: 'Light with a touch of pink', swatch: '#ffc2d1',
    color: { light: 1.28, matrix: [[1.1, 0.03, 0], [-0.02, 1.03, 0], [0.03, 0.02, 1.05]] } },
  honey: { name: 'Honey', detail: 'Golden evening light', swatch: '#ffc266', color: { brightness: 1.04, saturation: 1.15, warmth: 0.65, light: 1.28 } },
  daylight: { name: 'Bright film', detail: 'Warm film color, open shadows', swatch: '#f3dcae', color: { brightness: 1.04, contrast: 0.88, saturation: 1.18, warmth: 0.2, light: 1.25 } },
  paper: { name: 'Bright black & white', detail: 'Light greys, no color', swatch: '#f2f2f2', color: { brightness: 1.05, contrast: 1.04, saturation: 0, light: 1.34 } },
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
  zoom: { name: 'Zoom to point', detail: 'Zoom in on a face or detail, then back out', glyph: 'expand', adjustable: false },
  zoomIn: { name: 'Slow zoom in', detail: 'Push in across the layer', glyph: 'expand', adjustable: true },
  zoomOut: { name: 'Slow zoom out', detail: 'Pull back across the layer', glyph: 'fit', adjustable: true },
  blur: { name: 'Blur', detail: 'Soften the whole frame', glyph: '=◌', adjustable: true },
  vignette: { name: 'Vignette', detail: 'Darken the edges', glyph: '=◍', adjustable: true },
  mirror: { name: 'Mirror', detail: 'Flip the frame', glyph: 'transition', adjustable: false },
  shake: { name: 'Camera shake', detail: 'A hit or a loud moment', glyph: '=≋', adjustable: true, length: 0.6 },
  flash: { name: 'White flash', detail: 'Bright, then back to the picture', glyph: '=✺', adjustable: true, length: 0.4 },
  dip: { name: 'Dip to black', detail: 'Dark in the middle of the layer', glyph: '=◐', adjustable: true, length: 1 },
  glitch: { name: 'Glitch', detail: 'Broken signal, split colors', glyph: '=▚', adjustable: true, length: 0.6 },
  film: { name: 'Old film', detail: 'Grain, warm color, flicker', glyph: 'film', adjustable: true },
  camcorder: { name: 'Camcorder', detail: 'REC sign, corners, scan lines', glyph: '=⏺', adjustable: false }
});
// Filter and effect tracks hold layers that change every video track beneath them while they run.
export const layerPresets = Object.freeze({ filter: filterPresets, effect: effectPresets });
export const isLayerKind = (kind) => Object.hasOwn(layerPresets, kind);
// A mask shows one part of a picture. Its place and size are parts of the picture, so it follows every move and zoom.
export const maskShapes = Object.freeze({ split: 'Split', strip: 'Strip', circle: 'Circle', box: 'Rectangle', heart: 'Heart', star: 'Star' });
export const maskProperties = Object.freeze({ x: [-1, 1], y: [-1, 1], width: [0.02, 3], height: [0.02, 3], angle: [-360, 360], feather: [0, 1], round: [0, 1] });
export const blendModes = Object.freeze({ 'source-over': 'Normal', lighten: 'Lighten', screen: 'Screen', 'color-dodge': 'Color dodge', lighter: 'Add',
  darken: 'Darken', multiply: 'Multiply', 'color-burn': 'Color burn', overlay: 'Overlay', 'soft-light': 'Soft light', 'hard-light': 'Hard light' });
// How a clip comes in or goes out. The same list serves both ends.
export const clipMotions = Object.freeze({ fade: 'Fade', grow: 'Grow', shrink: 'Shrink', pop: 'Pop', left: 'Slide, left side', right: 'Slide, right side',
  up: 'Slide, from below', down: 'Slide, from above', spin: 'Spin' });
export const motionLimits = Object.freeze([0.1, 5]);

// A new mask covers the middle of the picture; round shapes start out round.
export function newMask(shape, asset, previous) {
  const { width = 1, height = 1 } = asset ?? {};
  const side = 0.7 * Math.min(width, height);
  const even = !['split', 'strip', 'box'].includes(shape);
  return { x: 0, y: 0, angle: 0, feather: 0, round: 0, invert: false, ...previous, shape,
    width: even ? roundTime(side / width) : 0.7, height: even ? roundTime(side / height) : shape === 'strip' ? 0.4 : 0.7 };
}

// Keeps only what is valid of the mask, the blend mode, the cutout and the animations of a picture.
export function pictureLooks({ mask, blend, key, motionIn, motionOut }) {
  const number = (value, [low, high], fallback) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : fallback;
  const motion = (value) => value && Object.hasOwn(clipMotions, value.kind) && { kind: value.kind, duration: number(value.duration, motionLimits, 0.5) };
  const looks = {};
  if (mask && Object.hasOwn(maskShapes, mask.shape)) {
    const fallback = { width: 0.7, height: 0.7 };
    looks.mask = { shape: mask.shape, ...Object.fromEntries(Object.entries(maskProperties).map(([name, limits]) => [name, number(mask[name], limits, fallback[name] ?? 0)])),
      invert: Boolean(mask.invert) };
  }
  if (blend !== 'source-over' && Object.hasOwn(blendModes, blend ?? '')) looks.blend = blend;
  if (key && ['green', 'blue'].includes(key.color)) looks.key = { color: key.color, strength: number(key.strength, [0, 1], 0.4) };
  if (motion(motionIn)) looks.motionIn = motion(motionIn);
  if (motion(motionOut)) looks.motionOut = motion(motionOut);
  return looks;
}

// How far a clip is from its resting place, `since` seconds after it starts and `left` seconds before it ends.
export function clipMotion({ motionIn, motionOut }, since, left) {
  const rest = { x: 0, y: 0, scale: 1, angle: 0, opacity: 1 };
  if (!motionIn && !motionOut) return rest;
  const wanted = (motionIn?.duration ?? 0) + (motionOut?.duration ?? 0);
  const fit = Math.min(1, Math.max(0.001, since + left) / wanted);
  for (const [motion, elapsed] of [[motionIn, since], [motionOut, left]]) {
    if (!motion) continue;
    const progress = Math.min(1, Math.max(0, elapsed / (motion.duration * fit)));
    const away = (1 - progress) ** 3;
    if (!away) continue;
    const { kind } = motion;
    if (['fade', 'grow', 'shrink', 'spin'].includes(kind)) rest.opacity *= kind === 'fade' ? progress : 1 - away;
    if (kind === 'grow') rest.scale *= 1 - 0.5 * away;
    if (kind === 'shrink') rest.scale *= 1 + 0.6 * away;
    if (kind === 'pop') rest.scale *= Math.max(0, 1 + 2.7 * (progress - 1) ** 3 + 1.7 * (progress - 1) ** 2);
    if (kind === 'spin') { rest.angle -= Math.PI * away; rest.scale *= 1 - 0.6 * away; }
    if (kind === 'left' || kind === 'right') rest.x += kind === 'left' ? -away : away;
    if (kind === 'up' || kind === 'down') rest.y += kind === 'up' ? away : -away;
  }
  return rest;
}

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

// A steady pseudo-random number from 0 to 1, so the preview and the export show the same thing.
export function chance(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// A short push off the center that swings back and fades out. The small zoom keeps the edges out of sight.
function shakeAt(elapsed, length, intensity) {
  const force = intensity * (1 - Math.min(1, elapsed / length) ** 2);
  const swing = (a, b, shift) => 0.6 * Math.sin(elapsed * a + shift) + 0.4 * Math.sin(elapsed * b + shift * 2);
  return { zoom: 1 + shakeRange * force, x: 0.5 + 0.5 * swing(47, 83, 0.4), y: 0.5 + 0.5 * swing(59, 71, 1.9) };
}
const shakeRange = 0.09;

// What a filter or effect layer does at a timeline moment: { color }, { zoom, x, y } or one of the other looks.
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
    case 'shake': return intensity ? shakeAt(time - start, end - start, intensity) : null;
    case 'flash': return { wash: '#ffffff', amount: intensity * (1 - Math.min(1, (time - start) / (end - start))) ** 2 };
    case 'dip': return { wash: '#000000', amount: intensity * Math.min(1, 1.25 * Math.sin(Math.PI * Math.min(1, (time - start) / (end - start)))) };
    case 'glitch': return intensity ? { glitch: intensity, beat: Math.floor((time - start) * 14 + 0.0001) } : null;
    case 'film': return intensity ? { film: intensity, beat: Math.floor((time - start) * 18 + 0.0001),
      color: scaledColor({ brightness: 1.02, contrast: 0.92, saturation: 0.68, warmth: 0.5 }, intensity) } : null;
    case 'camcorder': return { camcorder: true, elapsed: time - start };
    default: return null;
  }
}

export const zoomProperties = Object.freeze({ from: [1, 4], to: [1, 4], x: [0, 1], y: [0, 1], ramp: [0, 10], release: [0, 10] });
export const defaultZoom = Object.freeze({ from: 1, to: 1.4, x: 0.5, y: 0.35, ramp: 0.35, release: 0.35 });

// The zoom a layer makes: from one scale to another around a point of the frame, and back the same way before the layer ends.
// A ramp of 0 drifts across the whole layer. A release of 0 stays zoomed until the end.
export function layerZoom(clip) {
  const range = zoomRange * (clip.intensity ?? 1);
  if (clip.preset === 'zoom') return { ...defaultZoom, ...clip.zoom };
  if (clip.preset === 'zoomIn') return { ...defaultZoom, from: 1, to: 1 + range, y: 0.5, ramp: 0, release: 0 };
  if (clip.preset === 'zoomOut') return { ...defaultZoom, from: 1 + range, to: 1, y: 0.5, ramp: 0, release: 0 };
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

// Keeps a trimmed edge from running into the neighbour on the same row.
export function trimRoom(track, clip, edge, value) {
  if (track.id === mainTrackId) return value;
  const end = clip.start + clipLength(clip);
  if (edge === 'in') {
    const before = Math.max(0, ...track.clips.filter((item) => item.id !== clip.id && item.start < clip.start).map((item) => item.start + clipLength(item)));
    return Math.max(value, roundTime(clip.in - (clip.start - before) * clipSpeed(clip)));
  }
  const after = Math.min(...track.clips.filter((item) => item.id !== clip.id && item.start >= end - 0.000002).map((item) => item.start));
  return Math.min(value, roundTime(clip.out + (after - end) * clipSpeed(clip)));
}

// Whether one clip goes on exactly where another stops, as both halves of a split do. One player can then play both.
export function continues(before, after) {
  const [a, b] = [before.clip, after.clip];
  return a.assetId !== undefined && a.assetId === b.assetId && a.freeze === undefined && b.freeze === undefined &&
    Math.abs(before.end - after.start) < 0.002 && Math.abs(a.out - b.in) < 0.002 && clipSpeed(a) === clipSpeed(b);
}

// How long before its start a clip can already run unseen, so that it is moving when its turn comes.
export const rollIn = ({ clip }) => clip.freeze === undefined ? Math.min(0.4, clip.in / clipSpeed(clip)) : 0;

// How long before its turn a clip is loaded and moved to its first picture.
export const readyAhead = 1.5;

// Whether a player has to jump to `target`. A jump takes a moment, and a new one would start that over.
export const mustJump = (element, target, tolerance, playing) => {
  const off = Math.abs(element.currentTime - target);
  return off > (playing && element.seeking ? 1 : tolerance);
};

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
  const tracks = project.tracks.map((track, row) => ({ track, entries: trackEntries(track).map((entry) => ({ ...entry, row })) }));
  const entries = tracks.flatMap((lane) => lane.entries);
  const pictures = entries.filter(({ track }) => track.kind === 'video' && !track.hidden);
  const visuals = entries.filter(({ track }) => (track.kind === 'video' || isLayerKind(track.kind)) && !track.hidden);
  const titles = entries.filter(({ track }) => track.kind === 'title' && !track.hidden).reverse()
    .map(({ clip, start, end, row }) => ({ id: clip.id, start, end, text: clip.text, appearance: clip.appearance, row, layer: (tracks.length - row) * 2,
      ...(clip.reveal && { reveal: clip.reveal }) }));
  const duration = entries.reduce((end, entry) => Math.max(end, entry.end), 0);
  return { tracks, entries, pictures, visuals, titles, duration };
}

// Rows are stacked: a picture covers the text in the rows below it. Splits what is on screen into groups of pictures,
// bottom first, with text between them. Filters and effects change pictures only, so they run in every group.
export function pictureGroups(visible, titles) {
  const pictures = visible.filter(({ track }) => !isLayerKind(track.kind));
  const rows = [...new Set(titles.map(({ row }) => row))].filter((row) => pictures.some((entry) => entry.row < row)).sort((a, b) => b - a);
  return [Infinity, ...rows].map((top, index) => ({ row: top,
    visible: rows.length ? visible.filter((entry) => isLayerKind(entry.track.kind) || entry.row < top && entry.row > (rows[index] ?? -1)) : visible }));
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

// Moves one edge of a caption, stopping at the ends of the timeline. Captions may run over each other.
export function retimeCaption(cue, edge, value, duration) {
  const minimum = Math.min(captionMinimum, cue.end - cue.start);
  let { start, end } = cue;
  if (edge === 'in') {
    start = roundTime(Math.max(0, Math.min(value, cue.end - minimum)));
  } else {
    end = roundTime(Math.min(duration, Math.max(value, cue.start + minimum)));
  }
  if (start === cue.start && end === cue.end) return cue;
  return { ...cue, start, end, ...(cue.words && { words: shiftedWords(cue.words, start - cue.start, end - start) }) };
}

// The row of each caption on the timeline, counted from the bottom, so captions shown together sit above each other.
export function captionRows(captions, most = 6) {
  const ends = [];
  return captions.map((cue) => {
    let row = ends.findIndex((end) => end <= cue.start + 0.002);
    if (row < 0) row = Math.min(ends.length, most - 1);
    ends[row] = Math.max(ends[row] ?? 0, cue.end);
    return row;
  });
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

export function addTrack(next, kind, row) {
  const count = next.tracks.filter((track) => track.kind === kind && track.id !== mainTrackId).length;
  const labels = { video: 'Video', audio: 'Audio', title: 'Titles', filter: 'Filters', effect: 'Effects' };
  const plural = kind === 'title' || isLayerKind(kind);
  const track = makeTrack(crypto.randomUUID(), kind, plural && !count ? labels[kind] : `${labels[kind]} ${count + 1}`);
  const tracks = next.tracks.slice();
  // Titles sit on top; new filter and effect tracks go just below them so they cover every video track.
  const index = row !== undefined ? row : kind === 'audio' ? tracks.length : kind === 'title' ? 0 : tracks.findIndex((lane) => lane.kind !== 'title');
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
  delete right.motionIn;
  if (right.start !== undefined) right.start = roundTime(cutTime);
  const left = { ...clip, out: source, ...(clip.fadeOut && { fadeOut: 0 }) };
  delete left.motionOut;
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
  const { speed, preservePitch, fadeIn, fadeOut, keyframes, start: placed, motionIn, motionOut, ...look } = clip;
  const still = { ...look, id: crypto.randomUUID(), in: 0, out: length, muted: true,
    freeze: roundTime(Math.min(source, asset.duration - step)), ...(keyframes && { transform: transformAt(clip, source) }) };
  const left = source - clip.in >= step - 0.000001 ? { ...clip, out: source, ...(fadeOut && { fadeOut: 0 }) } : null;
  const right = clip.out - source >= step - 0.000001
    ? { ...clip, id: left ? crypto.randomUUID() : clip.id, in: source, ...(left && fadeIn && { fadeIn: 0 }) } : null;
  if (left) delete left.motionOut;
  if (left && right) delete right.motionIn;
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
