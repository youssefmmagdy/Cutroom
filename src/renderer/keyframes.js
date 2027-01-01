// Keyframes: values that change while an item is on screen. Every property has its own list, in `clip.keys`:
// { x: [{ time, value, ease }], 'color.light': [...] }. Times are moments of the source, so keyframes stay with the
// picture when a clip is moved, cut or played at another speed. `ease` says how the value goes on to the next keyframe.
import { normalizeCaptionAppearance } from './caption-styles.js';
import { animatedProperties, colorAdjustments, colorProperties, defaultTransform, layerZoom, maskProperties, roundTime, volumeLimit, zoomProperties } from './project-model.js';
import { maskExtras, maskGroup, maskIndex, masksOf, putMask } from './mask-tools.js';
import { cleanPoints } from './mask-shapes.js';
import { cornerLimits, cornersRest, spaceLimits, spaceRest } from './corners.js';
import { cardLimits, cardRest } from './devices.js';

export const keyLimit = 1000;
// The four numbers are the two handles of the curve, as in CSS: across is time, up is the way done.
export const eases = Object.freeze({ even: ['Constant speed', [0, 0, 1, 1]], smooth: ['Smooth', [0.42, 0, 0.58, 1]], slowStart: ['Slow start', [0.42, 0, 1, 1]],
  slowEnd: ['Slow end', [0, 0, 0.58, 1]], hold: ['Hold, then jump', null] });
const mirrored = { slowStart: 'slowEnd', slowEnd: 'slowStart' };
// Keyframes this close together are one.
export const sameMoment = (a, b) => Math.abs(a - b) < 0.004;
const between = (value, [low, high]) => Math.max(low, Math.min(high, value));
// The points of a free mask move all at once: their value is the whole list.
const shape = 'points';
const fits = (value, range) => range === shape ? Boolean(cleanPoints(value)) : Number.isFinite(value);
const held = (value, range) => range === shape ? cleanPoints(value) : roundTime(between(value, range));
const mixed = (a, b, part) => !Array.isArray(a) ? a + (b - a) * part : a.length === b.length ? a.map((value, index) => mixed(value, b[index], part)) : a;
// Read when it is needed: these files load each other, and which one is first depends on who asks.
const formRest = (group) => group === 'corners' ? cornersRest : group === 'space' ? spaceRest : group === 'card' ? { ...cardRest, color: '#ffffff', shade: '#000000' } : undefined;

export const easeHandles = (ease) => Array.isArray(ease) ? ease : eases[ease ?? 'even']?.[1] ?? null;
export function cleanEase(ease) {
  if (Array.isArray(ease)) return ease.length === 4 && ease.every(Number.isFinite) ? ease.map((value, index) => Number(between(value, index % 2 ? [-1, 2] : [0, 1]).toFixed(3))) : undefined;
  return ease !== 'even' && Object.hasOwn(eases, ease ?? '') ? ease : undefined;
}

// How much of the way to the next keyframe is done after `part` of the time.
export function easeAt(ease, part) {
  if (part <= 0) return 0;
  if (part >= 1) return 1;
  if (ease === undefined || ease === 'even') return part;
  if (ease === 'hold') return 0;
  const [x1, y1, x2, y2] = easeHandles(ease);
  const curve = (at, a, b) => 3 * (1 - at) ** 2 * at * a + 3 * (1 - at) * at ** 2 * b + at ** 3;
  let [low, high] = [0, 1];
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (curve(middle, x1, x2) < part) low = middle;
    else high = middle;
  }
  return curve((low + high) / 2, y1, y2);
}

// The keyframe a moment comes after, or -1 before the first one.
function indexAt(points, source) {
  let [low, high] = [-1, points.length];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (points[middle].time <= source) low = middle;
    else high = middle;
  }
  return low;
}

export function valueAt(points, source) {
  const index = indexAt(points, source);
  if (index < 0) return points[0].value;
  const [a, b] = [points[index], points[index + 1]];
  return b ? mixed(a.value, b.value, easeAt(a.ease, (source - a.time) / (b.time - a.time))) : a.value;
}

const isText = (clip) => typeof clip.text === 'string';
export const textKeys = Object.freeze({ x: [-100, 200], y: [-100, 200], scale: [5, 1200], angle: [-720, 720], opacity: [0, 1] });
const prefixed = (name, limits) => Object.fromEntries(Object.entries(limits).map(([key, range]) => [`${name}.${key}`, range]));
let pictureKeys;

// Everything of an item that can have keyframes, with the smallest and the largest value.
export function keyLimits(clip, sound = false) {
  if (isText(clip)) return textKeys;
  if (sound) return { volume: [0, volumeLimit] };
  if (clip.assetId !== undefined) {
    pictureKeys ??= { ...animatedProperties, volume: [0, volumeLimit], ...prefixed('color', colorProperties), ...prefixed('corners', cornerLimits), ...prefixed('space', spaceLimits), ...prefixed('card', cardLimits) };
    return clip.mask ? { ...pictureKeys, ...maskKeys(clip), 'mask.strength': [0, 1] } : pictureKeys;
  }
  return { intensity: [0, 1], opacity: [0, 1], ...maskKeys(clip), ...(clip.preset === 'zoom' && prefixed('zoom', { x: zoomProperties.x, y: zoomProperties.y })), ...(clip.preset === 'adjust' && prefixed('color', colorProperties)) };
}

const maskKeys = (clip) => Object.assign({}, ...masksOf(clip).map((mask, index) => prefixed(maskGroup(index), { ...maskProperties, ...maskExtras, ...(mask.shape === 'free' && { points: shape }) })));

// Kept in the item itself. The opacity of a filter or an effect is too, a picture has it in its transform.
const ofItself = (clip, name) => name === 'volume' || name === 'intensity' || name === 'opacity' && clip.preset !== undefined && clip.assetId === undefined;

// The value a property has without keyframes.
export function restValue(clip, name) {
  if (isText(clip)) return name === 'opacity' ? clip.appearance?.opacity ?? 1 : clip.appearance?.layout?.[name] ?? { x: 50, y: 50, scale: 100, angle: 0 }[name];
  const [group, key] = name.split('.');
  if (group === 'color') return colorAdjustments(clip)[key];
  if (maskIndex(group) >= 0) return masksOf(clip)[maskIndex(group)]?.[key] ?? (key === 'strength' ? 0.5 : 0);
  if (formRest(group)) return clip[group]?.[key] ?? formRest(group)[key];
  if (group === 'zoom') return layerZoom(clip)?.[key] ?? 0.5;
  if (ofItself(clip, name)) return clip[name] ?? 1;
  return clip.transform?.[name] ?? defaultTransform[name];
}

export const valueNow = (clip, name, source) => clip.keys?.[name] ? valueAt(clip.keys[name], source) : restValue(clip, name);

// Puts values into the item itself.
export function withRest(clip, values) {
  const next = { ...clip };
  for (const [name, value] of Object.entries(values)) {
    const [group, key] = name.split('.');
    if (isText(clip)) next.appearance = name === 'opacity' ? { ...next.appearance, opacity: value } : { ...next.appearance, layout: { ...next.appearance?.layout, [name]: value } };
    else if (group === 'color') next.color = { ...colorAdjustments(next), [key]: value };
    else if (maskIndex(group) >= 0) { const [index, all] = [maskIndex(group), masksOf(next)]; if (all[index]) Object.assign(next, putMask(next, index, { ...all[index], [key]: value })); }
    else if (formRest(group)) next[group] = { ...formRest(group), ...next[group], [key]: value };
    else if (group === 'zoom') next.zoom = { ...layerZoom(next), [key]: value };
    else if (ofItself(clip, name)) next[name] = value;
    else next.transform = { ...defaultTransform, ...next.transform, [name]: value };
  }
  return next;
}

// The item as it is at one moment of its source. The preview, the export and the settings all read their values here.
export function clipAt(clip, source) {
  if (!clip.keys) return clip;
  const { keys, ...rest } = clip;
  const next = withRest(rest, Object.fromEntries(Object.entries(keys).map(([name, points]) => [name, valueAt(points, source)])));
  // Two crops that grow toward each other always leave a part of the picture.
  for (const [a, b] of [['left', 'right'], ['top', 'bottom']]) if (next.transform && next.transform[a] + next.transform[b] > 0.99)
    next.transform = { ...next.transform, [b]: Math.max(0, 0.99 - next.transform[a]), [a]: Math.min(0.99, next.transform[a]) };
  return next;
}

// Only for numbers.
export const highestValue = (clip, name) => clip.keys?.[name] ? Math.max(...clip.keys[name].map(({ value }) => value)) : restValue(clip, name);

const withKeys = ({ keys, ...clip }, next) => Object.values(next).some((points) => points?.length)
  ? { ...clip, keys: Object.fromEntries(Object.entries(next).filter(([, points]) => points?.length)) } : clip;
const settled = (clip) => isText(clip) ? { ...clip, appearance: normalizeCaptionAppearance(clip.appearance) } : clip;

// Sets keyframes at one moment. A new one between two others goes on the way the one before it did.
export function putKeys(clip, source, values) {
  const next = { ...clip.keys };
  const limits = keyLimits(clip);
  for (const [name, value] of Object.entries(values)) {
    if (!limits[name] || !fits(value, limits[name])) continue;
    const points = next[name] ?? [];
    const here = points.find(({ time }) => sameMoment(time, source));
    const before = points[indexAt(points, source)];
    if (!here && points.length >= keyLimit) throw new Error('There is no room for more keyframes.');
    const point = here ? { ...here, value: held(value, limits[name]) }
      : { time: roundTime(source), value: held(value, limits[name]), ...(before?.ease !== undefined && { ease: before.ease }) };
    next[name] = [...points.filter((item) => item !== here), point].sort((a, b) => a.time - b.time);
  }
  return withKeys(clip, next);
}

// Changes values the way the settings do: what has keyframes gets one here, the rest changes for the whole item.
export function editValues(clip, source, values) {
  const animated = Object.fromEntries(Object.entries(values).filter(([name]) => clip.keys?.[name]));
  const still = Object.fromEntries(Object.entries(values).filter(([name]) => !clip.keys?.[name]));
  return putKeys(Object.keys(still).length ? settled(withRest(clip, still)) : clip, source, animated);
}

// Removes the keyframes at one moment. After the last one of a property, its value stays.
export function dropKeys(clip, source, names = Object.keys(clip.keys ?? {})) {
  const next = { ...clip.keys };
  const left = {};
  for (const name of names) {
    if (!next[name]) continue;
    const points = next[name].filter(({ time }) => !sameMoment(time, source));
    if (!points.length) left[name] = next[name][0].value;
    next[name] = points;
  }
  return withKeys(Object.keys(left).length ? settled(withRest(clip, left)) : clip, next);
}

// Without any keyframes for some properties. They keep the value of one moment, or their own when there is none.
export function stillKeys(clip, names, source) {
  const wanted = Object.keys(clip.keys ?? {}).filter((name) => names.some((item) => name === item || name.startsWith(`${item}.`)));
  if (!wanted.length) return clip;
  const values = source === undefined ? {} : Object.fromEntries(wanted.map((name) => [name, valueAt(clip.keys[name], source)]));
  return withKeys(source === undefined ? clip : settled(withRest(clip, values)), { ...clip.keys, ...Object.fromEntries(wanted.map((name) => [name, undefined])) });
}

// Every moment with keyframes, once each.
export function keyTimes(clip, names) {
  const all = Object.entries(clip.keys ?? {}).flatMap(([name, points]) => !names || names.includes(name) ? points.map(({ time }) => time) : []).sort((a, b) => a - b);
  return all.filter((time, index) => !index || !sameMoment(time, all[index - 1]));
}

export const keysAt = (clip, source) => Object.keys(clip.keys ?? {}).filter((name) => clip.keys[name].some(({ time }) => sameMoment(time, source)));

export function toggleKeysAt(entries) {
  const remove = entries.length > 0 && entries.every(({ clip, source, names }) => keysAt(clip, source).some((name) => !names || names.includes(name)));
  return entries.map(({ clip, track, source, names, ...rest }) => {
    const here = keysAt(clip, source).filter((name) => !names || names.includes(name));
    if (remove) return { ...rest, next: dropKeys(clip, source, here) };
    const limits = keyLimits(clip, track.kind === 'audio');
    const wanted = names
      ? names.filter((name) => limits[name] && (name !== 'tall' || clip.keys?.tall || valueNow(clip, 'tall', source) !== 1))
      : clip.keys ? Object.keys(clip.keys) : ['x', 'y', 'scale', 'angle', 'opacity', 'zoom.x', 'zoom.y', 'intensity'].filter((name) => limits[name]);
    const wantedNames = names ? wanted : wanted.length ? wanted : ['volume'];
    return { ...rest, next: putKeys(clip, source, Object.fromEntries(wantedNames.map((name) => [name, valueNow(clip, name, source)]))) };
  });
}

export function moveKeys(clip, from, to, names) {
  return withKeys(clip, Object.fromEntries(Object.entries(clip.keys ?? {}).map(([name, points]) => {
    if (names && !names.includes(name) || !points.some(({ time }) => sameMoment(time, from))) return [name, points];
    return [name, points.filter(({ time }) => sameMoment(time, from) || !sameMoment(time, to)).map((point) => sameMoment(point.time, from) ? { ...point, time: roundTime(to) } : point).sort((a, b) => a.time - b.time)];
  })));
}

export const shiftKeys = (clip, by) => clip.keys && by ? { ...clip, keys: Object.fromEntries(Object.entries(clip.keys).map(([name, points]) => [name, points.map((point) => ({ ...point, time: roundTime(point.time + by) }))])) } : clip;

// The way to the next keyframe, for every property that is on its way at a moment.
export const easeOf = (clip, source, names = Object.keys(clip.keys ?? {})) => names.flatMap((name) => {
  const points = clip.keys?.[name] ?? [];
  const index = indexAt(points, source + 0.004);
  return index >= 0 && index < points.length - 1 ? [{ name, ease: points[index].ease ?? 'even', from: points[index].time, to: points[index + 1].time }] : [];
});
export function easeKeys(clip, source, ease, names) {
  const wanted = new Set(easeOf(clip, source, names).map(({ name }) => name));
  const clean = cleanEase(ease);
  return withKeys(clip, Object.fromEntries(Object.entries(clip.keys ?? {}).map(([name, points]) => {
    if (!wanted.has(name)) return [name, points];
    const index = indexAt(points, source + 0.004);
    return [name, points.map(({ ease: old, ...point }, at) => at !== index ? { ...point, ...(old !== undefined && { ease: old }) } : { ...point, ...(clean !== undefined && { ease: clean }) })];
  })));
}

// Only what a stretch of the source needs. What comes from outside it begins and ends at its edges.
export function cropKeys(keys, from, to) {
  return Object.fromEntries(Object.entries(keys).map(([name, points]) => {
    const inside = points.filter(({ time }) => time >= from && time <= to);
    const before = points[indexAt(points, from)];
    const early = points[0].time < from && inside[0]?.time !== from ? [{ time: from, value: valueAt(points, from), ...(before?.ease !== undefined && { ease: before.ease }) }] : [];
    const late = points.at(-1).time > to && inside.at(-1)?.time !== to ? [{ time: to, value: valueAt(points, to) }] : [];
    return [name, [...early, ...inside, ...late]];
  }));
}

// Follows a clip into another file. When that runs backwards, so do the keyframes and the ways between them.
export function carryKeys(keys, place, backwards) {
  return Object.fromEntries(Object.entries(keys).map(([name, points]) => {
    if (!backwards) return [name, points.map((point) => ({ ...point, time: place(point.time) }))];
    const turned = points.toReversed().flatMap((point, index, all) => {
      const { ease } = all[index + 1] ?? {};
      const back = Array.isArray(ease) ? [1 - ease[2], 1 - ease[3], 1 - ease[0], 1 - ease[1]].map(roundTime) : mirrored[ease] ?? ease;
      const { ease: old, ...here } = { ...point, time: place(point.time) };
      // A value that jumped at the end of its time jumps at the start of it now.
      if (ease === 'hold') return [here, { time: roundTime(here.time + 0.001), value: all[index + 1].value, ease }];
      return [{ ...here, ...(back !== undefined && { ease: back }) }];
    });
    return [name, turned];
  }));
}

// Checks keyframes from a file. `last` is the latest moment they may have.
export function cleanKeys(keys, limits, last = Infinity) {
  if (keys === undefined) return undefined;
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) throw new Error('Invalid keyframes.');
  const clean = {};
  for (const [name, range] of Object.entries(limits)) {
    const points = keys[name];
    if (points === undefined) continue;
    if (!Array.isArray(points) || points.length > keyLimit) throw new Error('Invalid keyframes.');
    let previous = -Infinity;
    const list = points.map((point) => {
      if (!Number.isFinite(point?.time) || point.time <= previous || point.time > last || last < Infinity && point.time < 0 ||
          !fits(point.value, range) || range !== shape && (point.value < range[0] || point.value > range[1])) throw new Error('Invalid keyframe.');
      previous = point.time;
      const ease = cleanEase(point.ease);
      return { time: point.time, value: range === shape ? cleanPoints(point.value) : point.value, ...(ease !== undefined && { ease }) };
    });
    if (list.length) clean[name] = list;
  }
  return Object.keys(clean).length ? clean : undefined;
}

// Up to version 10 a keyframe held position, scale and opacity together. What never changed becomes a plain value.
export function fromKeyframes({ keyframes, ...clip }) {
  if (!keyframes?.length) return clip;
  const keys = {};
  const still = {};
  for (const [name, fallback] of Object.entries({ x: 0, y: 0, scale: 1, opacity: 1 })) {
    const points = keyframes.map((point) => ({ time: point.time, value: point[name] ?? fallback }));
    const needed = points.filter(({ value }, index) => index === 0 || index === points.length - 1 || value !== points[index - 1].value || value !== points[index + 1].value);
    if (needed.every(({ value }) => value === needed[0].value)) still[name] = needed[0].value;
    else keys[name] = needed;
  }
  return withKeys(withRest(clip, still), { ...clip.keys, ...keys });
}

// Where an animated text is, `elapsed` seconds after its start. Its letters are laid out once, at its own size and
// place, and then moved, turned and enlarged as a whole, so its lines never break in another way while it moves.
const plainTexts = new WeakMap();
export function textAt(item, elapsed) {
  const { keys, appearance } = item;
  if (!keys) return { appearance };
  if (!plainTexts.has(keys)) plainTexts.set(keys, new WeakMap());
  const known = plainTexts.get(keys);
  if (!known.has(appearance)) known.set(appearance, keys.opacity ? { ...appearance, opacity: undefined } : appearance);
  const now = clipAt({ text: '', appearance, keys }, (item.in ?? 0) + elapsed);
  const [from, to] = [appearance.layout, now.appearance.layout];
  return { appearance: known.get(appearance), move: { x: (to.x - from.x) / 100, y: (to.y - from.y) / 100, grow: to.scale / from.scale, angle: to.angle ?? 0,
    opacity: keys.opacity ? now.appearance.opacity : undefined } };
}
