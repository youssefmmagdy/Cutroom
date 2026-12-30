import { moveIn, moveRound } from './clip-movement.js';
import { clipLoops, clipMotions, effectPresets, filterPresets, loopLimits, pacedEffects, paceLimits, speedCurves, transitionKinds } from './preset-library.js';
import { isNamedBackground } from './background-library.js';
import { splitSecond } from './caption-second.js';
import { blendGain, blendsOf, longer } from './sound-blend.js';
import { carryKeys, clipAt, cropKeys, highestValue, valueNow } from './keyframes.js';
import { maskKinds, maskShapes, shapeWide } from './mask-shapes.js';
import { knownMask, maskMore, masksOf, mostMasks, paintedMask } from './mask-tools.js';
import { cleanCorners, cleanPin, cleanSpace } from './corners.js';
import { cleanCard, cleanDevice } from './devices.js';
import { markMore } from './mark-colors.js';

export { clipLoops, clipMotions, effectPresets, filterPresets, loopLimits, pacedEffects, paceLimits, speedCurves, transitionKinds };
export const mainTrackId = 'main';
export const roundTime = (value) => Number(value.toFixed(6));
export const clipSpeed = (clip) => clip.speed ?? 1;
export const speedLimits = Object.freeze([0.1, 10]);

// A speed curve is a list of points { time, speed } in seconds of the source file. The speed moves evenly from one point
// to the next and stays the same outside them, so cutting or trimming a clip never changes the rest of its curve.
export function speedAt(clip, source) {
  const { curve } = clip;
  if (!curve) return clipSpeed(clip);
  if (source <= curve[0].time) return curve[0].speed;
  const next = curve.findIndex((point) => point.time >= source);
  if (next < 0) return curve.at(-1).speed;
  const [a, b] = [curve[next - 1], curve[next]];
  return a.speed + (b.speed - a.speed) * (source - a.time) / (b.time - a.time);
}

// The stretches of a curve between two moments of the source, each with an even change of speed.
export function speedPieces(clip, from, to) {
  const inside = (clip.curve ?? []).map(({ time }) => time).filter((time) => time > from + 0.000001 && time < to - 0.000001);
  const moments = [from, ...inside, to];
  return moments.slice(1).map((end, index) => {
    const start = moments[index];
    const [low, high] = [speedAt(clip, start), speedAt(clip, end)];
    const change = (high - low) / (end - start || 1);
    return { from: start, to: end, speed: low, change,
      length: Math.abs(high - low) < 0.000001 ? (end - start) / low : Math.log(high / low) / change };
  });
}

// Seconds on the timeline from the start of a clip to a moment of its source, and the other way around.
export function elapsedAt(clip, source) {
  if (!clip.curve) return (source - clip.in) / clipSpeed(clip);
  if (source < clip.in) return -speedPieces(clip, source, clip.in).reduce((sum, piece) => sum + piece.length, 0);
  return speedPieces(clip, clip.in, source).reduce((sum, piece) => sum + piece.length, 0);
}

export function sourceAfter(clip, elapsed) {
  if (!clip.curve) return clip.in + elapsed * clipSpeed(clip);
  const within = (piece, time) => piece.from + (Math.abs(piece.change) < 0.000001 ? time * piece.speed
    : piece.speed * Math.expm1(piece.change * time) / piece.change);
  const [first, last] = [clip.curve[0].time, clip.curve.at(-1).time];
  if (elapsed < 0) {
    let left = -elapsed;
    if (clip.in > first) for (const piece of speedPieces(clip, first, clip.in).reverse()) {
      if (left <= piece.length) return within(piece, piece.length - left);
      left -= piece.length;
    }
    return Math.min(clip.in, first) - left * clip.curve[0].speed;
  }
  let left = elapsed;
  if (last > clip.in) for (const piece of speedPieces(clip, clip.in, last)) {
    if (left <= piece.length) return within(piece, left);
    left -= piece.length;
  }
  return Math.max(clip.in, last) + left * clip.curve.at(-1).speed;
}

// Keeps what is valid of a curve; a flat one is no curve.
export function cleanCurve(curve) {
  if (!Array.isArray(curve)) return undefined;
  const points = [];
  for (const point of curve.slice(0, 40)) {
    if (!Number.isFinite(point?.time) || !Number.isFinite(point.speed) || point.time < 0 || points.length && point.time < points.at(-1).time + 0.001) continue;
    points.push({ time: roundTime(point.time), speed: Number(Math.max(speedLimits[0], Math.min(speedLimits[1], point.speed)).toFixed(3)) });
  }
  return points.length > 1 ? points : undefined;
}

export const presetCurve = (clip, points) => cleanCurve(points.map(([part, speed]) => ({ time: clip.in + part * (clip.out - clip.in), speed })));

export const clipLength = (clip) => clip.curve ? elapsedAt(clip, clip.out) : (clip.out - clip.in) / clipSpeed(clip);
export const sourceAt = (entry, time) => sourceAfter(entry.clip, time - entry.start);
export const isFrozen = (clip) => clip?.freeze !== undefined;
// Stills and frozen frames have no source length of their own.
export const stillLength = 3600;
export const sourceLimit = (clip, asset) => isFrozen(clip) ? stillLength : asset?.duration;
// The moment of the source file on screen. A frozen clip shows one frame for as long as it lasts.
export const mediaTime = (entry, time) => entry.clip.freeze ?? sourceAt(entry, time);
export const volumeLimit = 3;
// Whether a clip shows a moving picture that plays.
export const isMoving = (clip, asset) => Boolean(clip?.moving && asset?.moving);
// `tall` is the height as a part of what the scale gives it, so 1 keeps the picture as it is.
export const defaultTransform = Object.freeze({ x: 0, y: 0, scale: 1, tall: 1, angle: 0, opacity: 1, fit: 'fit',
  left: 0, top: 0, right: 0, bottom: 0, flipX: false, flipY: false });
// `background` fills whatever the pictures leave empty: a color or a name from background-library.js, such as 'blur' for a soft
// copy of the picture itself.
export const defaultCanvas = Object.freeze({ mode: 'source', width: 1920, height: 1080, background: '#000000' });
export const validBackground = (value) => isNamedBackground(value) || typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value);
export const makeTrack = (id, kind, name) => ({ id, kind, name, locked: false, hidden: false, muted: false, clips: [] });
export const animatedProperties = Object.freeze({ x: [-2, 2], y: [-2, 2], scale: [0.05, 4], tall: [0.05, 20], angle: [-360, 360], opacity: [0, 1],
  left: [0, 0.95], right: [0, 0.95], top: [0, 0.95], bottom: [0, 0.95] });
export const colorProperties = Object.freeze({ brightness: [0, 2], contrast: [0, 2], saturation: [0, 2], warmth: [-1, 1], light: [0.5, 2],
  tint: [-1, 1], highlights: [-1, 1], shadows: [-1, 1], fade: [0, 1], sharpen: [0, 1], vignette: [0, 1], grain: [0, 1] });
export const neutralColor = Object.freeze({ brightness: 1, contrast: 1, saturation: 1, warmth: 0, light: 1,
  tint: 0, highlights: 0, shadows: 0, fade: 0, sharpen: 0, vignette: 0, grain: 0 });
// Filter and effect tracks hold layers that change every video track beneath them while they run.
export const layerPresets = Object.freeze({ filter: filterPresets, effect: effectPresets });
export const isLayerKind = (kind) => Object.hasOwn(layerPresets, kind);
// A mask shows one part of a picture. Its place and size are parts of the picture, so it follows every move and zoom.
export { maskKinds, maskShapes };
export const maskProperties = Object.freeze({ x: [-1, 1], y: [-1, 1], width: [0.02, 3], height: [0.02, 3], angle: [-360, 360], feather: [0, 1], round: [0, 1] });
export const blendModes = Object.freeze({ 'source-over': 'Normal', lighten: 'Lighten', screen: 'Screen', 'color-dodge': 'Color dodge', lighter: 'Add',
  darken: 'Darken', multiply: 'Multiply', 'color-burn': 'Color burn', overlay: 'Overlay', 'soft-light': 'Soft light', 'hard-light': 'Hard light' });
export const motionLimits = Object.freeze([0.1, 5]);

// What a mask does to its part of the picture. Without an effect only that part is shown.
export const maskEffects = Object.freeze({ blur: 'Blur it', mosaic: 'Pixelate it' });

// A path is where something in a video is: points of [source time, x, y, size], as parts of the whole source picture.
export const pathLimit = 6000;
function cleanPath(path) {
  if (!Array.isArray(path)) return [];
  const points = [];
  for (const point of path.slice(0, pathLimit)) {
    if (!Array.isArray(point) || point.length !== 4 || !point.every(Number.isFinite) || points.length && point[0] <= points.at(-1)[0]) continue;
    const [time, x, y, size] = point;
    points.push([Math.max(0, time), Math.max(-1, Math.min(2, x)), Math.max(-1, Math.min(2, y)), Math.max(0.05, Math.min(20, size))]);
  }
  return points;
}

function pathAt(path, time) {
  let [low, high] = [0, path.length - 1];
  if (time <= path[0][0]) return path[0].slice(1);
  if (time >= path[high][0]) return path[high].slice(1);
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (path[middle][0] <= time) low = middle;
    else high = middle;
  }
  const part = (time - path[low][0]) / (path[high][0] - path[low][0]);
  return [1, 2, 3].map((key) => path[low][key] + part * (path[high][key] - path[low][key]));
}

// A clip or a text can follow something in the video beneath it. It keeps the way of that thing through its file, so it
// stays with it when the clip is cut, moved, zoomed or played at another speed. `base` is where the thing was on the
// canvas when the following began: that is where the item has its own place.
export const followParts = Object.freeze({ head: 'Head', left_hand: 'Left hand', right_hand: 'Right hand', body: 'Body' });
export function cleanFollow(follow) {
  const path = cleanPath(follow?.path);
  const base = ['x', 'y', 'size'].map((key) => follow?.base?.[key]);
  if (!path.length || !base.every(Number.isFinite) || base[2] <= 0 || typeof follow.assetId !== 'string' || !/^[\w-]{1,80}$/.test(follow.assetId)) return undefined;
  return { assetId: follow.assetId, base: { x: base[0], y: base[1], size: base[2] }, resize: Boolean(follow.resize),
    ...(Object.hasOwn(followParts, follow.part ?? '') && { part: follow.part }), path };
}

// The zooms and mirrors that lie above one entry and below another. `entries` are on screen now, the top one first.
const zoomsBetween = (entries, from, to, time) => entries.slice(from, to).reverse().filter(({ track }) => isLayerKind(track.kind))
  .map((entry) => layerLook(entry, time)).filter((look) => (look?.zoom || look?.mirror) && !look.within);

// Where a point of a source picture lies on the canvas, with its size there. `scene` is { width, height, assets }.
function onCanvas(entry, [x, y, size], time, { width, height, assets }, zooms) {
  const { clip, start, end } = entry;
  const asset = assets.get(clip.assetId);
  const g = pictureGeometry(transformAt(clip, sourceAt(entry, time)), asset.width, asset.height, width, height);
  const motion = clipMotion(clip, time - start, end - time);
  const [across, down] = [((x * asset.width - g.sx) / g.cw - 0.5) * g.w * (g.flipX ? -1 : 1) * motion.scale * motion.wide,
    ((y * asset.height - g.sy) / g.ch - 0.5) * g.h * (g.flipY ? -1 : 1) * motion.scale * motion.tall];
  const angle = g.angle + motion.angle;
  let place = { x: g.x / width + motion.x + (across * Math.cos(angle) - down * Math.sin(angle)) / width,
    y: g.y / height + motion.y + (across * Math.sin(angle) + down * Math.cos(angle)) / height, size: size * g.w / g.cw * motion.scale };
  for (const { zoom = 1, x: cx = 0.5, y: cy = 0.5, mirror } of zooms)
    place = { x: cx + (place.x - cx) * (mirror ? -zoom : zoom), y: cy + (place.y - cy) * zoom, size: place.size * zoom };
  return place;
}

// The way back: which point of an entry's source picture is seen at a place of the canvas.
export function sourceSpot(entry, { x, y }, time, scene, entries, self) {
  const { width, height, assets } = scene;
  const zooms = zoomsBetween(entries, self ? entries.indexOf(self) + 1 : 0, entries.indexOf(entry), time);
  for (const { zoom = 1, x: cx = 0.5, y: cy = 0.5, mirror } of zooms.toReversed()) [x, y] = [cx + (x - cx) / (mirror ? -zoom : zoom), cy + (y - cy) / zoom];
  const { clip, start, end } = entry;
  const asset = assets.get(clip.assetId);
  const g = pictureGeometry(transformAt(clip, sourceAt(entry, time)), asset.width, asset.height, width, height);
  const motion = clipMotion(clip, time - start, end - time);
  const angle = -(g.angle + motion.angle);
  const [dx, dy] = [(x - motion.x) * width - g.x, (y - motion.y) * height - g.y];
  const across = (dx * Math.cos(angle) - dy * Math.sin(angle)) / (motion.scale * motion.wide) * (g.flipX ? -1 : 1);
  const down = (dx * Math.sin(angle) + dy * Math.cos(angle)) / (motion.scale * motion.tall) * (g.flipY ? -1 : 1);
  const spot = { x: (g.sx + (across / g.w + 0.5) * g.cw) / asset.width, y: (g.sy + (down / g.h + 0.5) * g.ch) / asset.height };
  return { ...spot, inside: Math.abs(across) <= g.w / 2 && Math.abs(down) <= g.h / 2 };
}

// Where the thing that an item follows is on the canvas, or null while its video is not on screen.
export function followedSpot({ assetId, path }, time, scene, entries, self) {
  const within = ({ clip, track, start, end }) => {
    const source = clip.freeze ?? sourceAfter(clip, time - start);
    return track.kind === 'video' && clip.assetId === assetId && !clip.follow && time >= start && time < end && source > path[0][0] - 1 && source < path.at(-1)[0] + 1;
  };
  const target = entries.findLast(within);
  if (!target || !scene.assets.get(assetId)) return null;
  const spot = pathAt(path, target.clip.freeze ?? sourceAt(target, time));
  return onCanvas(target, spot, time, scene, zoomsBetween(entries, self ? entries.indexOf(self) + 1 : 0, entries.indexOf(target), time));
}

// The recording that a clip shows, and which moment of it a moment of the clip's file is. A copy that a tool made, such as one without
// its background, still shows that recording. Only a steadied one does not: there everything lies at other places.
export function recordingOf({ assetId, source, work }) {
  if (!source || work?.steady) return { assetId, at: (time) => time };
  return { assetId: source.assetId, at: work?.reverse ? (time) => source.out - time : (time) => source.in + time };
}

// Where a point of a picture [x, y, size] lies on the canvas for something above it, with the zooms between the two.
export function spotOnCanvas(entry, spot, time, scene, entries, self) {
  return onCanvas(entry, spot, time, scene, zoomsBetween(entries, entries.indexOf(self) + 1, entries.indexOf(entry), time));
}

// The mask of a layer that follows something in a picture beneath it, where it is now. Without that picture on screen there is no
// mask: what is made for a face must not work on whatever comes after the cut.
export function followedMask(mask, time, scene, entries, self) {
  const { assetId, base, path, resize } = mask.follow;
  for (const entry of entries.slice(entries.indexOf(self) + 1)) {
    const { track, clip } = entry;
    if (track.kind !== 'video' || clip.follow || time < entry.start || time >= entry.end || !scene.assets.get(clip.assetId)) continue;
    const recording = clip.assetId === assetId ? { at: (moment) => moment } : recordingOf(clip);
    const moment = recording.at(mediaTime(entry, time));
    if (clip.assetId !== assetId && recording.assetId !== assetId || moment < path[0][0] - 1 || moment > path.at(-1)[0] + 1) continue;
    const spot = spotOnCanvas(entry, pathAt(path, moment), time, scene, entries, self);
    const grown = resize ? spot.size / base.size : 1;
    return { ...mask, x: mask.x + spot.x - base.x, y: mask.y + spot.y - base.y, width: mask.width * grown, height: mask.height * grown, feather: Math.min(1, mask.feather * grown) };
  }
  return null;
}

// How far an item is from its own place because of what it follows.
export function followShift(follow, time, scene, entries, self) {
  const spot = follow && followedSpot(follow, time, scene, entries, self);
  return spot ? { x: spot.x - follow.base.x, y: spot.y - follow.base.y, scale: follow.resize ? spot.size / follow.base.size : 1 } : { x: 0, y: 0, scale: 1 };
}

// A mask can follow something in its own picture.
export const maskAt = (clip, source) => movedMask(clipAt(clip, source), source);
// All masks of a picture together, as the painter takes them.
export const masksAt = (clip, source) => clip.masks || clip.mask ? paintedMask(masksOf(clip).map((_, index) => movedMask(clipAt(putFirst(clip, index), source), source)), clipAt(clip, source).mask) : undefined;
// Only for reading: one of the masks in the place of the first, with its own keyframes.
function putFirst(clip, index) {
  if (!index) return clip;
  const group = `mask${index + 1}.`;
  const keys = clip.keys && Object.fromEntries(Object.entries(clip.keys).flatMap(([name, points]) => name.startsWith(group) ? [[`mask.${name.slice(group.length)}`, points]] : /^mask/.test(name) ? [] : [[name, points]]));
  return { ...clip, mask: clip.masks[index - 1], masks: undefined, keys };
}
function movedMask({ mask, transform }, source) {
  if (!mask?.follow) return mask;
  const { base, path, resize } = mask.follow;
  const [x, y, size] = pathAt(path, source);
  const { left, right, top, bottom, flipX, flipY } = { ...defaultTransform, ...transform };
  const grown = resize ? size / base.size : 1;
  return { ...mask, x: mask.x + (x - base.x) / (1 - left - right) * (flipX ? -1 : 1), y: mask.y + (y - base.y) / (1 - top - bottom) * (flipY ? -1 : 1),
    width: mask.width * grown, height: mask.height * grown };
}

// A new mask covers the middle of the picture; round shapes start out round, a cloud wider than high.
export function newMask(shape, asset, previous) {
  if (['free', 'words'].includes(shape)) { const { points, text, font, ...rest } = previous ?? {}; return { ...newMask('box', asset, rest), shape, ...(shape === 'words' ? { width: 0.9, height: 0.6, text: text ?? 'WORDS', font: font ?? 'Noto Sans Arabic' } : { points: points ?? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x, y, 0, 0, 0, 0]) }) }; }
  if (previous) { const { points, text, font, ...rest } = previous; previous = rest; }
  const { width = 1, height = 1 } = asset ?? {};
  const wide = shapeWide(shape);
  const tall = 0.7 * Math.min(width / wide, height);
  const even = !['split', 'strip', 'box'].includes(shape);
  return { x: 0, y: 0, angle: 0, feather: 0, round: 0, invert: false, ...previous, shape,
    width: even ? roundTime(tall * wide / width) : 0.7, height: even ? roundTime(tall / height) : shape === 'strip' ? 0.4 : 0.7 };
}

export const cleanLoop = (loop) => loop && Object.hasOwn(clipLoops, loop.kind) ? { kind: loop.kind,
  duration: Number.isFinite(loop.duration) ? Math.max(loopLimits[0], Math.min(loopLimits[1], loop.duration)) : clipLoops[loop.kind][1] } : undefined;

// Keeps only what is valid of the mask, the blend mode, the cutout and the animations of a picture.
// Touch-ups for the faces in a clip. `key` names the file that holds where the faces are.
export const faceTouches = Object.freeze({ smooth: 'Smooth skin', even: 'Even skin tone', light: 'Brighten skin', eyes: 'Bright eyes', teeth: 'White teeth', lips: 'Lip color', blush: 'Blush' });
export const faceCovers = Object.freeze({ blur: 'Blur', mosaic: 'Pixelate' });
export const lipColors = Object.freeze({ Rose: '#c2506a', Red: '#b8202e', Coral: '#e0604a', Berry: '#8c2650', Nude: '#b87262' });
export function cleanFace(face) {
  if (!face || !/^[a-f\d]{16}$/.test(face.key ?? '')) return undefined;
  const share = (value, fallback = 0) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
  const touches = Object.fromEntries(Object.keys(faceTouches).flatMap((name) => share(face[name]) ? [[name, share(face[name])]] : []));
  const cover = Object.hasOwn(faceCovers, face.cover ?? '') && { cover: face.cover, strength: share(face.strength, 0.5) };
  if (!cover && !Object.keys(touches).length) return undefined;
  return { key: face.key, ...touches, ...((touches.lips || touches.blush) && { color: /^#[a-f\d]{6}$/i.test(face.color ?? '') ? face.color.toLowerCase() : lipColors.Rose }), ...cover };
}

// The part of a file in which the faces of a clip are looked for: all of a short file, and some room around a clip of a long one.
export function faceRange(clip, asset) {
  if (asset.kind === 'image') return { from: 0, to: 1 };
  if (asset.duration <= 12) return { from: 0, to: asset.duration };
  const [first, last] = clip.freeze === undefined ? [clip.in, clip.out] : [clip.freeze, clip.freeze];
  return { from: Math.max(0, Math.floor((first - 1) / 4) * 4), to: Math.min(asset.duration, Math.ceil((last + 1) / 4) * 4) };
}

// A line or a glow around whatever a see-through clip shows.
export const outlineKinds = Object.freeze({ line: 'Line', glow: 'Glow' });
export function cleanOutline(outline) {
  if (!Object.hasOwn(outlineKinds, outline?.kind ?? '')) return undefined;
  return { kind: outline.kind, color: /^#[a-f\d]{6}$/i.test(outline.color ?? '') ? outline.color.toLowerCase() : '#ffffff', size: Number.isFinite(outline.size) ? Math.max(0.05, Math.min(1, outline.size)) : 0.3 };
}

// One mask with only what is valid, or nothing.
export function cleanMask(mask, first = true) {
  if (!knownMask(mask)) return undefined;
  const number = (value, [low, high], fallback) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : fallback;
  const fallback = { width: 0.7, height: 0.7 };
  const clean = { shape: mask.shape, ...Object.fromEntries(Object.entries(maskProperties).map(([name, limits]) => [name, number(mask[name], limits, fallback[name] ?? 0)])),
    invert: Boolean(mask.invert), ...(first && Object.hasOwn(maskEffects, mask.effect ?? '') && { effect: mask.effect, strength: number(mask.strength, [0, 1], 0.5) }) };
  const { path, base, resize } = mask.follow ?? {};
  const way = cleanPath(path);
  if (way.length && ['x', 'y', 'size'].every((name) => Number.isFinite(base?.[name])) && base.size > 0)
    clean.follow = { base: { x: base.x, y: base.y, size: base.size }, resize: Boolean(resize), path: way };
  return Object.assign(clean, maskMore(mask));
}
export const cleanMasks = (mask, masks) => mask && Array.isArray(masks) ? masks.slice(0, mostMasks - 1).map((one) => cleanMask(one, false)).filter(Boolean) : [];

export function pictureLooks({ mask, masks, blend, key, motionIn, motionOut, motionLoop, motionBlur, follow, face, outline, corners, space, pin, card, device }) {
  const number = (value, [low, high], fallback) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : fallback;
  const motion = (value) => value && Object.hasOwn(clipMotions, value.kind) && { kind: value.kind, duration: number(value.duration, motionLimits, 0.5) };
  const looks = {};
  if (cleanMask(mask)) looks.mask = cleanMask(mask);
  if (cleanMasks(looks.mask, masks).length) looks.masks = cleanMasks(looks.mask, masks);
  if (blend !== 'source-over' && Object.hasOwn(blendModes, blend ?? '')) looks.blend = blend;
  if (key && ['green', 'blue'].includes(key.color)) looks.key = { color: key.color, strength: number(key.strength, [0, 1], 0.4) };
  if (motion(motionIn)) looks.motionIn = motion(motionIn);
  if (motion(motionOut)) looks.motionOut = motion(motionOut);
  const loop = cleanLoop(motionLoop);
  if (loop) looks.motionLoop = loop;
  const followed = cleanFollow(follow);
  if (followed) looks.follow = followed;
  if (motionBlur > 0) looks.motionBlur = number(motionBlur, [0, 1], 0);
  if (cleanFace(face)) looks.face = cleanFace(face);
  if (cleanOutline(outline)) looks.outline = cleanOutline(outline);
  for (const [name, value] of Object.entries({ corners: cleanCorners(corners), space: cleanSpace(space), pin: cleanPin(pin), card: cleanCard(card), device: cleanDevice(device) })) if (value) looks[name] = value;
  return looks;
}

// Motion blur mixes everything a clip passes in this many seconds, at full strength.
export const shutter = 0.06;

// How far a clip is from its resting place, `since` seconds after it starts and `left` seconds before it ends. `looks` are the ways
// in which its picture is bent or cut at this moment, if any.
export function clipMotion({ motionIn, motionOut, motionLoop }, since, left) {
  const rest = { x: 0, y: 0, scale: 1, wide: 1, tall: 1, angle: 0, opacity: 1, blur: 0 };
  if (motionLoop) repeat(rest, motionLoop, since, left);
  if (!motionIn && !motionOut) return rest;
  const wanted = (motionIn?.duration ?? 0) + (motionOut?.duration ?? 0);
  const fit = Math.min(1, Math.max(0.001, since + left) / wanted);
  for (const [motion, elapsed] of [[motionIn, since], [motionOut, left]]) {
    if (!motion) continue;
    const progress = Math.min(1, Math.max(0, elapsed / (motion.duration * fit)));
    const away = (1 - progress) ** 3;
    if (!away) continue;
    const { kind } = motion;
    if (['fade', 'grow', 'shrink', 'spin', 'zoom', 'blur', 'rise'].includes(kind)) rest.opacity *= kind === 'fade' ? progress : 1 - away;
    if (kind === 'grow') rest.scale *= 1 - 0.5 * away;
    if (kind === 'shrink') rest.scale *= 1 + 0.6 * away;
    if (kind === 'pop') rest.scale *= Math.max(0, 1 + 2.7 * (progress - 1) ** 3 + 1.7 * (progress - 1) ** 2);
    if (kind === 'spin') { rest.angle -= Math.PI * away; rest.scale *= 1 - 0.6 * away; }
    if (kind === 'left' || kind === 'right') rest.x += kind === 'left' ? -away : away;
    if (kind === 'up' || kind === 'down') rest.y += kind === 'up' ? away : -away;
    if (kind === 'zoom') rest.scale *= 1 + 2.2 * away;
    if (kind === 'blur') { rest.blur = Math.max(rest.blur, away); rest.scale *= 1 + 0.12 * away; }
    if (kind === 'bounce') rest.scale *= Math.max(0, landing(progress));
    if (kind === 'drop') rest.y -= 1 - landing(progress);
    if (kind === 'swing') rest.angle += 0.6 * away * Math.cos(progress * 11);
    if (kind === 'flipX') rest.wide *= Math.cos(away * Math.PI / 2);
    if (kind === 'flipY') rest.tall *= Math.cos(away * Math.PI / 2);
    if (kind === 'stretch') { rest.wide *= 1 + 1.4 * away; rest.tall *= 1 - away; }
    if (kind === 'roll') { rest.x -= away; rest.angle -= 2 * Math.PI * away; }
    if (kind === 'rise') rest.y += 0.12 * away;
    if (kind === 'flicker') rest.opacity *= progress > 0.75 || Math.floor(progress * 11) % 2 ? 1 : 0;
    moveIn(rest, kind, progress);
  }
  return rest;
}

// From 0 to 1 like something that lands and hops a few times.
export function landing(progress) {
  for (const [until, middle, floor] of [[4 / 11, 0, 0], [8 / 11, 6 / 11, 0.75], [10 / 11, 9 / 11, 0.9375]])
    if (progress < until) return 7.5625 * (progress - middle) ** 2 + floor;
  return 7.5625 * (progress - 21 / 22) ** 2 + 0.984375;
}

// One moment of a movement that goes round and round.
function repeat(rest, { kind, duration }, since, left) {
  const turn = Math.max(0, since) / duration;
  const at = turn % 1;
  const wave = Math.sin(2 * Math.PI * turn);
  if (kind === 'pulse') rest.scale *= 1 + 0.06 * (1 - Math.cos(2 * Math.PI * turn));
  if (kind === 'breathe') rest.scale *= 1 + 0.03 * (1 - Math.cos(2 * Math.PI * turn));
  if (kind === 'heartbeat') rest.scale *= 1 + 0.14 * (Math.exp(-(((at - 0.12) / 0.06) ** 2)) + 0.7 * Math.exp(-(((at - 0.34) / 0.07) ** 2)));
  if (kind === 'sway') rest.angle += 0.09 * wave;
  if (kind === 'pendulum') { rest.angle += 0.28 * wave; rest.x += 0.05 * wave; }
  if (kind === 'hop') { const up = 4 * at * (1 - at); rest.y -= 0.08 * up; rest.tall *= 0.94 + 0.08 * up; rest.wide *= 1.05 - 0.06 * up; }
  if (kind === 'float') { rest.y += 0.025 * wave; rest.x += 0.012 * Math.sin(Math.PI * turn); }
  if (kind === 'tremble') { rest.x += 0.008 * wave; rest.y += 0.008 * Math.sin(2 * Math.PI * turn * 1.7 + 1); rest.angle += 0.02 * Math.sin(2 * Math.PI * turn * 2.3); }
  if (kind === 'turn' || kind === 'turnBack') rest.angle += (kind === 'turn' ? 2 : -2) * Math.PI * at;
  if (kind === 'coin') rest.wide *= Math.cos(2 * Math.PI * turn);
  if (kind === 'blink') rest.opacity *= at < 0.55 ? 1 : 0.1;
  moveRound(rest, kind, turn, duration, Math.max(0, since) / Math.max(0.001, since + left));
}

export const isTimedKind = (kind) => kind === 'title' || isLayerKind(kind);

export const transformAt = (clip, source) => ({ ...defaultTransform, ...clipAt(clip, source).transform });

export function colorAdjustments(clip) {
  return Object.fromEntries(Object.entries(neutralColor).map(([key, neutral]) => [key, clip.color?.[key] ?? neutral]));
}

// Balanced color for a picture, from what its pixels look like: { mid, spread, colorful, cast }, each from 0 to 1.
export function balancedColor({ mid, spread, colorful, cast }) {
  const within = (value, low, high) => roundTime(Math.min(high, Math.max(low, value)));
  const from = Math.min(0.92, Math.max(0.05, mid));
  const goal = from + (0.52 - from) * 0.6;
  return { ...neutralColor, light: within(Math.log(from) / Math.log(goal), 0.85, 1.6), contrast: within(1 + (0.85 - spread) * 0.3, 1, 1.16),
    saturation: within(1 + (0.55 - colorful) * 0.6, 1.04, 1.3), warmth: within(-cast * 0.18, -0.12, 0.12), sharpen: 0.15 };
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
// With `within` it works only there: { mask, opacity }.
export function layerLook(entry, time) {
  const clip = clipAt(entry.clip, sourceAt(entry, time));
  const { opacity = 1 } = clip;
  const mask = clip.masks ? { list: masksOf(clip) } : clip.mask?.follow ? clip.mask : clip.mask && paintedMask([clip.mask]);
  const look = opacity > 0 ? plainLook(entry, clip, time) : null;
  return look && (mask || opacity < 1) ? { ...look, within: { mask, opacity } } : look;
}
function plainLook({ track, start, end }, clip, time) {
  const elapsed = (time - start) * (pacedEffects.has(clip.preset) ? clip.pace ?? 1 : 1);
  const intensity = clip.intensity ?? 1;
  if (track.kind === 'filter') {
    // An adjustment layer brings its own color, the others a ready-made one.
    const own = clip.preset === 'adjust';
    const { color: colors, grade } = (own ? clip : filterPresets[clip.preset]) ?? {};
    const color = scaledColor(colors ?? {}, intensity);
    const look = { ...(!isNeutral(color) && { color }), ...(grade && intensity && { grade, amount: intensity }) };
    return look.color || look.grade ? look : null;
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
    case 'glitch': return intensity ? { glitch: intensity, beat: Math.floor(elapsed * 14 + 0.0001) } : null;
    case 'film': return intensity ? { film: intensity, beat: Math.floor(elapsed * 18 + 0.0001),
      color: scaledColor({ brightness: 1.02, contrast: 0.92, saturation: 0.68, warmth: 0.5 }, intensity) } : null;
    case 'camcorder': return { camcorder: true, elapsed: time - start };
    // The rest is drawn by picture-effects.js.
    default: return intensity && Object.hasOwn(effectPresets, clip.preset) ? { paint: clip.preset, force: intensity, elapsed, length: end - start, ...(clip.ink && { ink: clip.ink }), ...(clip.edge && { edge: clip.edge }) } : null;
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
export function colorMatrix({ saturation = 1, warmth = 0, tint = 0, matrix }) {
  if (matrix) return matrix;
  const weights = [0.213, 0.715, 0.072];
  const gains = [1 + 0.16 * warmth + 0.06 * tint, 1 + 0.1 * warmth - 0.1 * tint, 1 - 0.22 * warmth + 0.06 * tint];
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
    fadeOut ? (clipLength(clip) - elapsed) / fadeOut : 1)) * blendGain(clip, elapsed);
}

export function transitionLimit(left, right, kind, assets) {
  if (!left || !right) return 0;
  const limit = Math.min(2, left.end - left.start, right.end - right.start);
  if (transitionKinds[kind].overlap && !(assets.get(left.clip.assetId) && assets.get(right.clip.assetId))) return 0;
  return Math.max(0, Math.floor(limit * 1e6 + 0.00001) / 1e6);
}

// A clip that is switched off keeps its place and is neither seen nor heard.
export const isShown = ({ track, clip }) => !track.hidden && !clip.off;
export const shownCaptions = (project) => (project.captions ?? []).filter(({ off }) => !off);
// The transitions that are drawn: both of their clips have to be seen.
export const drawnTransitions = (project, assets) => transitionWindows(project, assets).filter(({ left, right }) => isShown(left) && isShown(right));

// The cuts of a row: [left, right] for all clips that meet. On the main video neighbours always do, above it only some.
export function cutPairs(track) {
  const main = track.id === mainTrackId;
  const entries = trackEntries(track);
  if (!main) entries.sort((a, b) => a.start - b.start);
  return entries.slice(1).flatMap((right, index) => main || Math.abs(right.start - entries[index].end) < 0.002 ? [[entries[index], right]] : []);
}

export function transitionWindows(project, assets) {
  if (!project.transitions?.length) return [];
  const nexts = new Map(project.tracks.filter(({ kind }) => kind === 'video').flatMap(cutPairs).map((pair) => [pair[0].clip.id, pair]));
  return project.transitions.flatMap(({ from, to, kind, duration, sound }) => {
    const [left, right] = nexts.get(from) ?? [];
    if (right?.clip.id !== to) return [];
    const length = Math.min(duration, transitionLimit(left, right, kind, assets));
    if (length < 0.08) return [];
    const cut = left.end;
    return [{ from, to, kind, duration: length, ...(sound === true && { sound }), left, right, cut, start: cut - length / 2, end: cut + length / 2 }];
  });
}

// The transitions that still fit, as they are stored. `sound` blends the sound of both clips too. Transitions from before that switch have none.
export const storedTransitions = (project, assets) => transitionWindows(project, assets).map(({ from, to, kind, duration, sound }) => ({ from, to, kind, duration, ...(sound && { sound }) }));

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
    return Math.max(value, roundTime(sourceAfter(clip, before - clip.start)));
  }
  const after = Math.min(...track.clips.filter((item) => item.id !== clip.id && item.start >= end - 0.000002).map((item) => item.start));
  return Number.isFinite(after) ? Math.min(value, roundTime(sourceAfter(clip, after - clip.start))) : value;
}

// Whether one clip goes on exactly where another stops, as both halves of a split do. One player can then play both.
export function continues(before, after) {
  const [a, b] = [before.clip, after.clip];
  return a.assetId !== undefined && a.assetId === b.assetId && a.freeze === undefined && b.freeze === undefined &&
    Math.abs(before.end - after.start) < 0.002 && Math.abs(a.out - b.in) < 0.002 && clipSpeed(a) === clipSpeed(b) && JSON.stringify(a.curve) === JSON.stringify(b.curve);
}

// How long before its start a clip can already run unseen, so that it is moving when its turn comes.
export const rollIn = ({ clip }) => clip.freeze === undefined ? Math.min(0.4, clip.in / speedAt(clip, clip.in)) : 0;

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
  const shown = entries.filter(isShown);
  const pictures = shown.filter(({ track }) => track.kind === 'video');
  const visuals = shown.filter(({ track }) => track.kind === 'video' || isLayerKind(track.kind));
  const titles = shown.filter(({ track }) => track.kind === 'title').reverse()
    .map(({ clip, start, end, row }) => ({ id: clip.id, start, end, text: clip.text, appearance: clip.appearance, row, layer: (tracks.length - row) * 2,
      ...(clip.keys && { keys: clip.keys, in: clip.in }), ...(clip.count && { count: clip.count, in: clip.in }), ...(clip.reveal && { reveal: clip.reveal }), ...(clip.follow && { follow: clip.follow }), ...(clip.shape && { shape: clip.shape }) }));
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

// Marks on the ruler: moments of the timeline, in order, none twice. A mark with a name starts a chapter.
export const markerLimit = 5000;
export function cleanMarkers(markers) {
  if (!Array.isArray(markers)) return [];
  const times = new Map();
  for (const mark of markers.slice(0, markerLimit)) {
    if (!Number.isFinite(mark?.time) || mark.time < 0 || mark.time > 1e6) continue;
    const time = Math.round(mark.time * 1000) / 1000;
    const name = !mark.beat && typeof mark.name === 'string' ? mark.name.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
    if (!times.has(time) || times.get(time).beat) times.set(time, { time, ...(mark.beat === true && { beat: true }), ...(name && { name }), ...(!mark.beat && markMore(mark)) });
  }
  return [...times.values()].sort((a, b) => a.time - b.time);
}

// A part of the timeline that was marked, for the export.
export function cleanRange(range, duration = 1e6) {
  const [start, end] = [range?.start, range?.end].map((value) => Number.isFinite(value) ? roundTime(Math.max(0, Math.min(duration, value))) : NaN);
  return end - start >= 0.05 ? { start, end } : undefined;
}

// Where a zoom would help in a recording of the screen: [time, length, x, y] in the file. See zoom-ideas.js.
export const cleanSpots = (value, duration) => !Array.isArray(value) ? [] : value.slice(0, 2000).filter((spot) => Array.isArray(spot) && spot.length === 4 && spot.every(Number.isFinite)
  && spot[0] >= 0 && spot[1] > 0 && spot[0] + spot[1] <= duration + 0.05 && spot[2] >= 0 && spot[2] <= 1 && spot[3] >= 0 && spot[3] <= 1).map((spot) => spot.map(roundTime));

// What a person noted about the files of the library, by the id of the file. `in` and `out` mark the good part, in seconds of the file.
export function cleanItemInfo(value, assetOf, marksOf = () => ({})) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const all = Object.entries(value).slice(0, 500).flatMap(([id, info]) => {
    const asset = assetOf(id);
    if (!asset || !info) return [];
    const mark = (time) => Number.isFinite(time) && time >= 0 && time <= asset.duration + 0.05 ? roundTime(Math.min(time, asset.duration)) : undefined;
    const [from, until] = [mark(info.in), mark(info.out)];
    const spots = cleanSpots(info.spots, asset.duration);
    const entry = { ...(from !== undefined && { in: from }), ...(until !== undefined && until > (from ?? 0) + 0.001 && { out: until }), ...(spots.length && { spots }), ...marksOf(info) };
    return Object.keys(entry).length ? [[id, entry]] : [];
  });
  return all.length ? Object.fromEntries(all) : undefined;
}

// Recordings of the same moment, at hand in every piece of a multi-camera clip: { assetId, shift }. When the clock that they share
// is at zero, a file is at `shift` seconds.
export function cleanCams(value, known = () => true) {
  if (!Array.isArray(value)) return undefined;
  const cams = [];
  for (const { assetId, shift } of value.slice(0, 12).filter(Boolean))
    if (typeof assetId === 'string' && known(assetId) && !cams.some((cam) => cam.assetId === assetId)) cams.push({ assetId, shift: Number.isFinite(shift) ? roundTime(Math.max(-1e5, Math.min(1e5, shift))) : 0 });
  return cams.length > 1 ? cams : undefined;
}
const camOf = ({ cams, source, assetId }) => cams?.find((cam) => cam.assetId === (source?.assetId ?? assetId));
// The same moment is this much later in the file of one clip than in the file of another. Without an answer they do not belong together.
export function fileShift(clip, other) {
  if (clip.assetId === undefined || other.assetId === undefined) return undefined;
  if (clip.assetId === other.assetId) return 0;
  if (clip.work?.reverse || other.work?.reverse) return undefined;
  const [file, otherFile] = [clip, other].map(({ source, assetId }) => source?.assetId ?? assetId);
  const copies = (other.source?.in ?? 0) - (clip.source?.in ?? 0);
  // The files of one recording of the screen all begin at the same moment.
  if (file === otherFile || clip.take && clip.take === other.take) return roundTime(copies);
  const [cam, otherCam] = [camOf(clip), camOf(other)];
  if (!cam || !otherCam || !clip.cams.some(({ assetId }) => other.cams.some((one) => one.assetId === assetId))) return undefined;
  return roundTime(copies + cam.shift - otherCam.shift);
}

// Some changes need a new file: playing backwards, a steadier picture, less noise, more frames. The clip then uses a copy
// of its part of the file. `work` says what was done, and `source` says which part of which file it was.
export function cleanWork(work) {
  const level = (value, most) => Number.isFinite(value) ? Math.max(0, Math.min(most, Math.round(value))) : 0;
  const clean = { ...(level(work?.steady, 3) && { steady: level(work.steady, 3) }), ...(level(work?.noise, 3) && { noise: level(work.noise, 3) }),
    ...(work?.flicker === true && { flicker: true }), ...([2, 4].includes(work?.smooth) && { smooth: work.smooth }), ...(work?.reverse === true && { reverse: true }), ...(work?.person === true && { person: true }),
    // Only the voice of a sound, or only what is left without it.
    ...(['voice', 'music'].includes(work?.only) && { only: work.only }) };
  return Object.keys(clean).length ? clean : undefined;
}

export function originalClip(clip) {
  const { source, work, ...rest } = clip;
  return source ? { ...moveSource(rest, work?.reverse ? (time) => source.out - time : (time) => source.in + time), assetId: source.assetId } : rest;
}

// Moves everything of a clip that is tied to a moment of its file. A move that turns time around also turns the order.
function moveSource({ keys, curve, ...clip }, move) {
  const place = (time) => roundTime(Math.max(0, move(time)));
  const points = (list) => list.map((point) => ({ ...point, time: place(point.time) })).sort((a, b) => a.time - b.time);
  const [from, to] = [place(clip.in), place(clip.out)].sort((a, b) => a - b);
  return { ...clip, in: from, out: to, ...(keys && { keys: carryKeys(keys, place, move(1) < move(0)) }), ...(curve && { curve: points(curve) }),
    ...(clip.marks && { marks: points(clip.marks.filter(({ time }) => move(time) >= 0)) }) };
}

// The part of the original file that a copy is made of. A clip that was trimmed keeps all of its part.
export const workRange = (clip) => clip.source ?? { assetId: clip.assetId, in: clip.in, out: clip.out };

// `copy` is the finished file for `range`; without `work` the clip is its old self again.
export function workClip(clip, work, copy, range = workRange(clip)) {
  const original = originalClip(clip);
  if (!work) return original;
  const { in: from, out: to, assetId } = range;
  const moved = moveSource({ ...original, ...(original.keys && { keys: cropKeys(original.keys, from, to) }) }, work.reverse ? (time) => to - time : (time) => time - from);
  // The new file can be a hair shorter.
  if (moved.keys) moved.keys = Object.fromEntries(Object.entries(moved.keys).map(([name, points]) => [name,
    points.map((point) => ({ ...point, time: Math.min(point.time, copy.duration) })).filter(({ time }, index, all) => !index || time > all[index - 1].time)]));
  // Times in the new file are different ones.
  const { follow, ...mask } = moved.mask ?? {};
  // The others do not follow into the new file either.
  const masks = moved.masks?.map(({ follow: _, ...other }) => other);
  return { ...moved, ...(follow && { mask }), ...(masks && { masks }), assetId: copy.id, out: Math.min(copy.duration, moved.out), source: { assetId, in: from, out: to }, work };
}

export const trackVolume = (track) => track?.volume ?? 1;
const soundGoesOn = (before, after) => {
  const [a, b] = [before.clip, after.clip];
  return continues(before, after) && !a.muted && !b.muted && !before.track.muted && !after.track.muted && trackVolume(before.track) === trackVolume(after.track) && !a.fadeOut && !b.fadeIn &&
    ['voice', 'voiceEffect', 'tone', 'level', 'balance', 'sides'].every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key])) && Math.abs(valueNow(a, 'volume', a.out) - valueNow(b, 'volume', b.in)) < 0.001;
};

// Every sound of the timeline as it is played and exported. With the transitions, sounds that blend are a little longer than their clips.
export function audioStems(all, assets, transitions) {
  const entries = all.filter(({ clip }) => !clip.off);
  // Only what stops or starts at the same moment can go on. Looking there and not at every clip keeps long projects fast.
  const moment = (time) => Math.round(time * 100);
  const [starts, ends] = ['start', 'end'].map((edge) => Map.groupBy(entries, (entry) => moment(entry[edge])));
  const around = (edges, time) => [-1, 0, 1].flatMap((by) => edges.get(moment(time) + by) ?? []);
  const heard = ({ track, clip }) => !track.muted && !clip.muted && !isFrozen(clip) && highestValue(clip, 'volume') > 0 && trackVolume(track) > 0 && Boolean(assets.get(clip.assetId)?.hasAudio);
  const blends = blendsOf(entries, transitions, assets, heard, soundGoesOn);
  return entries.filter(heard).map((entry) => longer({ ...entry.clip, start: entry.start, ...(trackVolume(entry.track) !== 1 && { loud: trackVolume(entry.track) }),
      ...(entry.track.balance && { rowBalance: entry.track.balance }), ...((entry.track.tone || entry.track.even) && { row: { tone: entry.track.tone, even: entry.track.even } }),
      trackId: entry.track.id,
      // Where a sound goes straight on in the next clip, nothing needs to be smoothed.
      smooth: { in: !around(ends, entry.start).some((other) => soundGoesOn(other, entry)), out: !around(starts, entry.end).some((other) => soundGoesOn(entry, other)) } }, blends.get(entry.clip.id) ?? {}));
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

// The size of an exported picture. A number is its longest side, a name the shorter one.
export const exportSizes = Object.freeze(['source', '2160', '1080', '720']);
export function exportSize([canvasWidth, canvasHeight], size) {
  const even = (number) => Math.max(2, Math.round(number / 2) * 2);
  const ratio = canvasWidth / canvasHeight;
  if (Number.isFinite(size)) return [canvasWidth, canvasHeight].map((side) => even(side * size / Math.max(canvasWidth, canvasHeight)));
  if (size === 'source') return [even(canvasWidth), even(canvasHeight)];
  const height = { 2160: 2160, 1080: 1080 }[size] ?? 720;
  return ratio >= 1 ? [Math.min(height * 4, even(height * ratio)), height] : [height, Math.min(height * 4, even(height / ratio))];
}

// Bits for each pixel of each frame. HEVC needs fewer of them for the same picture.
const bitDensity = { high: 0.24, standard: 0.13, small: 0.055 };
export const videoBitrate = ({ width, height, fps, quality, format }) =>
  Math.round(width * height * fps * (bitDensity[quality] ?? bitDensity.standard) * (format === 'hevc' ? 0.62 : 1));
// A GIF hardly compresses, so it is small and has fewer frames. The size is that of its longer side.
export const longestGif = 60;
export function gifShape(quality, canvas) {
  const [size, fps] = { high: [720, 20], small: [360, 10] }[quality] ?? [540, 15];
  return { size: Math.min(size, Math.max(...canvas)), fps };
}
// How large a finished file is, roughly, in bytes.
export function exportBytes({ width, height, fps, quality, format, seconds }) {
  if (format === 'gif') return seconds * width * height * fps * 0.6;
  const sound = { wav: 48000 * 2 * 24, mp3: 320000 }[format];
  return seconds * (sound ?? videoBitrate({ width, height, fps, quality, format }) + 192000) / 8;
}

export function pictureGeometry(transform, sw, sh, width, height) {
  const { x, y, angle, scale, tall, opacity, fit, left, top, right, bottom, flipX, flipY } = { ...defaultTransform, ...transform };
  const sx = Math.floor(sw * left);
  const sy = Math.floor(sh * top);
  const cw = Math.max(1, sw - sx - Math.floor(sw * right));
  const ch = Math.max(1, sh - sy - Math.floor(sh * bottom));
  const factor = (fit === 'fill' ? Math.max : Math.min)(width / cw, height / ch) * scale;
  return { sx, sy, cw, ch, w: Math.max(1, Math.round(cw * factor)), h: Math.max(1, Math.round(ch * factor * tall)),
    x: width * (0.5 + x), y: height * (0.5 + y), angle: angle * Math.PI / 180, opacity, flipX, flipY };
}

const captionMinimum = 0.1;

// Keeps the word timings that still fall inside the caption after its start moves by `shift` seconds.
export function shiftedWords(words, shift, length, offset = 0) {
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
  const seconds = splitSecond(cue.second, gap ? offset / cue.text.length : elapsed / (cue.end - cue.start));
  const left = { ...cue, end: boundary, text: first, ...seconds[0] };
  const right = { ...cue, id, start: boundary, text: cue.text.slice(offset), ...seconds[1] };
  if (cue.words) {
    left.words = shiftedWords(cue.words.filter((word) => word.to <= first.length), 0, boundary - cue.start);
    right.words = shiftedWords(cue.words.filter((word) => word.from >= offset), elapsed, cue.end - boundary, offset);
  }
  return [left, right];
}

// Transform values that place a picture in one part of the canvas and fill it, keeping `focus` (0 to 1) in view. A picture
// that is turned by `angle` covers that part as well.
export const picturePlaces = Object.freeze({ full: [0, 0, 1, 1], top: [0, 0, 1, 0.5], bottom: [0, 0.5, 1, 0.5],
  left: [0, 0, 0.5, 1], right: [0.5, 0, 0.5, 1], corner: [0.62, 0.05, 0.33, 0.33] });

export function placePicture(place, asset, width, height, focus, angle = 0) {
  let [x, y, w, h] = picturePlaces[place];
  // Halves leave a thin line between them, where the canvas background shows.
  const gap = 0.002 * Math.max(width, height);
  if (h === 0.5) { h -= gap / height; if (y) y += gap / height; }
  if (w === 0.5) { w -= gap / width; if (x) x += gap / width; }
  const quarter = quarterOf(angle);
  const turn = (place === 'full' ? angle : quarter * 90) * Math.PI / 180;
  const [along, across] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const wide = w * width * along + h * height * across;
  return { ...defaultTransform, fit: 'fit', x: roundTime(x + w / 2 - 0.5), y: roundTime(y + h / 2 - 0.5),
    ...cropInto(asset, wide, w * width * across + h * height * along, width, height, focus ?? headSpot(quarter)) };
}

export const quarterOf = (angle) => (Math.round(angle / 90) % 4 + 4) % 4;
// Heads are a little above the middle of what is seen, wherever the turned picture has that side.
export const headSpot = (quarter) => [{ x: 0.5, y: 0.35 }, { x: 0.35, y: 0.5 }, { x: 0.5, y: 0.65 }, { x: 0.65, y: 0.5 }][quarter];

// The crop and the size with which a picture fills `wide` by `high` points, measured along its own sides.
export function cropInto(asset, wide, high, width, height, focus) {
  const target = wide / high;
  const ratio = asset.width / asset.height;
  const keepX = Math.min(1, target / ratio);
  const keepY = Math.min(1, ratio / target);
  const cut = (keep, at) => Math.min(1 - keep, Math.max(0, at - keep / 2));
  const left = roundTime(cut(keepX, focus.x));
  const top = roundTime(cut(keepY, focus.y));
  // `fit` sizes the cropped picture to the canvas, so scale it down to the part it should cover.
  const cropped = { w: asset.width * keepX, h: asset.height * keepY };
  const fit = Math.min(width / cropped.w, height / cropped.h);
  return { scale: roundTime(wide / cropped.w / fit), left, top, right: roundTime(1 - keepX - left), bottom: roundTime(1 - keepY - top) };
}

// Moves a clip so that a spot of its source stays in the middle, as far as the picture reaches. `path` holds [source time, x, y].
// The picture always covers the canvas, and it moves calmly: small and quick movements of the spot are ignored.
export function keepInFrame(clip, asset, path, width, height, calm = 0.6) {
  const still = { ...defaultTransform, ...clip.transform, fit: 'fill' };
  still.scale = Math.max(1, clip.transform?.fit === 'fill' ? still.scale : 1);
  const sizeOf = () => { const { w, h } = pictureGeometry(still, asset.width, asset.height, width, height); return [w / width, h / height]; };
  // A picture with the shape of the canvas has no room to move, so it comes a little closer.
  if (Math.max(...sizeOf()) < 1.06) still.scale = 1.3;
  const [w, h] = sizeOf();
  const within = (value, room) => { const most = Math.max(0, (room - 1) / 2); return Math.max(-most, Math.min(most, value)); };
  const wanted = path.map(([time, x, y]) => {
    const [u, v] = [(x - still.left) / (1 - still.left - still.right) - 0.5, (y - still.top) / (1 - still.top - still.bottom) - 0.5];
    return [time, within(-u * w * (still.flipX ? -1 : 1), w), within(-v * h * (still.flipY ? -1 : 1), h)];
  });
  const at = (time) => {
    const index = wanted.findIndex((point) => point[0] >= time);
    if (index < 1) return wanted.at(index < 0 ? -1 : 0);
    const [a, b] = [wanted[index - 1], wanted[index]];
    const part = (time - a[0]) / (b[0] - a[0] || 1);
    return [time, a[1] + (b[1] - a[1]) * part, a[2] + (b[2] - a[2]) * part];
  };
  const step = Math.max(0.1, (clip.out - clip.in) / 1500);
  const count = Math.max(1, Math.ceil((clip.out - clip.in) / step));
  const raw = Array.from({ length: count + 1 }, (_, index) => at(clip.in + (clip.out - clip.in) * index / count));
  const reach = Math.ceil(2.5 * calm / step);
  const smooth = raw.map((_, index) => {
    let [sum, x, y] = [0, 0, 0];
    for (let near = Math.max(0, index - reach); near <= Math.min(count, index + reach); near++) {
      const weight = Math.exp(-(((near - index) * step / calm) ** 2) / 2);
      sum += weight; x += raw[near][1] * weight; y += raw[near][2] * weight;
    }
    return [clip.in + (clip.out - clip.in) * index / count, x / sum, y / sum];
  });
  let points;
  for (let slack = 0.002; ; slack *= 1.5) {
    points = [0];
    const split = (from, to) => {
      let [worst, far] = [0, slack];
      for (let index = from + 1; index < to; index++) {
        const part = (index - from) / (to - from);
        const off = Math.max(...[1, 2].map((axis) => Math.abs(smooth[index][axis] - smooth[from][axis] - (smooth[to][axis] - smooth[from][axis]) * part)));
        if (off > far) [worst, far] = [index, off];
      }
      if (worst) { split(from, worst); split(worst, to); } else points.push(to);
    };
    split(0, count);
    if (points.length <= 180) break;
  }
  const [x, y] = [1, 2].map((axis) => points.map((index) => ({ time: roundTime(smooth[index][0]), value: roundTime(smooth[index][axis]) })));
  const { scale, left, right, top, bottom, ...others } = clip.keys ?? {};
  return { transform: { ...still, x: x[0].value, y: y[0].value }, keys: { ...others, x, y } };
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

// The frame rates a project can have. Without a choice of its own it follows the first video on the main track.
export const frameRates = [24, 25, 30, 50, 60];
export function projectRate(project, assets, asset) {
  if (frameRates.includes(project.fps)) return project.fps;
  const main = project.tracks.find(({ id }) => id === mainTrackId)?.clips ?? [];
  const fps = [...main, ...project.tracks.flatMap(({ clips }) => clips)].map(({ assetId }) => assets.get(assetId)).concat(asset).find((item) => item?.kind === 'video' && item.fps > 0)?.fps ?? 30;
  // 120 and 240 frames play as 60, and 29.97 is 30 here.
  return frameRates.toSorted((a, b) => Math.abs(a - fps) - Math.abs(b - fps))[0];
}
export const onFrame = (time, rate) => roundTime(Math.round(time * rate) / rate);
// The source moment for an edge that is dragged to a time, so that the cut lands on a whole frame of the project.
export function frameEdge({ clip, track, start, end }, edge, time, rate) {
  // On the main video the start stays and the end moves, so there the end has to land on a frame.
  if (edge === 'in' && track.id === mainTrackId) return roundTime(sourceAfter(clip, end - onFrame(end - (time - start), rate)));
  return roundTime(sourceAfter(clip, onFrame(time, rate) - start));
}

// Cuts a clip in two at a timeline moment: on a whole frame of the project, or without a rate on one of its source.
function cutSource(entry, asset, time, rate) {
  const step = clipStep(asset);
  return rate ? sourceAt(entry, onFrame(time, rate)) : Math.round(sourceAt(entry, time) / step) * step;
}
export function splitClip(project, entry, asset, time, rate) {
  const { clip, start, track } = entry;
  const minimum = Math.min(clipStep(asset), (clip.out - clip.in) / 2);
  const source = roundTime(between(cutSource(entry, asset, time, rate), clip.in + minimum, clip.out - minimum));
  const cutTime = start + elapsedAt(clip, source);
  const right = { ...clip, id: crypto.randomUUID(), in: source, ...(clip.fadeIn && { fadeIn: 0 }) };
  delete right.motionIn;
  // A clock runs on over the cut. Any other counting number has arrived before it.
  if (right.count && !right.count.even) delete right.count;
  if (right.start !== undefined) right.start = roundTime(cutTime);
  const left = { ...clip, out: source, ...(clip.fadeOut && { fadeOut: 0 }) };
  delete left.motionOut;
  delete left.soundBlend;
  for (const piece of [left, right]) if (clip.fadeIn || clip.fadeOut) Object.assign(piece, clipFades(piece));
  const next = withClips(project, track.id, track.clips.flatMap((item) => item.id === clip.id ? [left, right] : item));
  if (next.transitions) next.transitions = next.transitions.map((edit) => edit.from === clip.id ? { ...edit, from: right.id } : edit);
  return { next, left, right, cutTime };
}

// Holds one frame of a clip for `length` seconds and moves the rest of the clip after it. `next` is null when other tracks have no room.
export function freezeClip(project, entry, asset, time, length, rate) {
  const { clip, track, start } = entry;
  const step = clipStep(asset);
  const source = roundTime(between(cutSource(entry, asset, time, rate), clip.in, clip.out));
  const cutTime = roundTime(start + elapsedAt(clip, source));
  const { speed, curve, preservePitch, fadeIn, fadeOut, start: placed, motionIn, motionOut, marks, ...look } = clipAt(clip, source);
  const still = { ...look, id: crypto.randomUUID(), in: 0, out: length, muted: true,
    freeze: roundTime(Math.min(source, asset.duration - step)) };
  const left = source - clip.in >= step - 0.000001 ? { ...clip, out: source, ...(fadeOut && { fadeOut: 0 }) } : null;
  const right = clip.out - source >= step - 0.000001
    ? { ...clip, id: left ? crypto.randomUUID() : clip.id, in: source, ...(left && fadeIn && { fadeIn: 0 }) } : null;
  if (left) delete left.motionOut;
  if (right) for (const piece of [left, still]) delete piece?.soundBlend;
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
