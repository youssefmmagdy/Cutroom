// An item can have several masks. The first one is `clip.mask`, as it always was, the others are in `clip.masks`. Their keyframes are
// called "mask.x", "mask2.x", "mask3.x" and so on. What happens to the masked part (blur, squares) belongs to all of them together and is
// kept in the first one.
import { cleanPoints, maskKinds, shapePoints, splitCurve } from './mask-shapes.js';

export const mostMasks = 8;
export const maskJoins = Object.freeze({ add: 'Add', subtract: 'Take away', both: 'Keep only both' });
export const maskGroup = (index) => index ? `mask${index + 1}` : 'mask';
// Which mask a group of keyframes belongs to, or -1.
export const maskIndex = (group) => /^mask[2-8]?$/.test(group) ? Number(group.slice(4) || 1) - 1 : -1;
export const masksOf = ({ mask, masks }) => mask ? [mask, ...masks ?? []] : [];
// Values that are left out while they have their usual size.
export const maskExtras = Object.freeze({ grow: [-1, 1] });
export const longestWords = 200;

export function putMask(clip, index, mask) {
  return index ? { ...clip, masks: clip.masks.map((old, at) => at === index - 1 ? mask : old) } : { ...clip, mask };
}

// The way of a followed thing belongs to one file. The masks of an item that gets another file stay where they are.
export function notFollowing({ mask, masks, ...clip }) {
  const still = ({ follow, ...one }) => one;
  return { ...clip, ...(mask && { mask: still(mask) }), ...(masks && { masks: masks.map(still) }) };
}

const plain = ({ effect, strength, ...mask }) => mask;
// Puts another list of masks into an item. `from` says for each of them which one it was before, so its keyframes go along.
export function withMasks(clip, list, from) {
  const { mask: first, masks, keys, ...rest } = clip;
  const { effect, strength } = first ?? {};
  const next = list.map(plain);
  if (next.length && effect) Object.assign(next[0] = { ...next[0] }, { effect, strength });
  const moved = Object.fromEntries(Object.entries(keys ?? {}).flatMap(([name, points]) => {
    const [group, key] = name.split('.');
    const index = maskIndex(group);
    if (index < 0) return [[name, points]];
    if (key === 'strength') return next.length && effect ? [[name, points]] : [];
    const to = from.indexOf(index);
    return to < 0 ? [] : [[`${maskGroup(to)}.${key}`, points]];
  }));
  return { ...rest, mask: next[0], masks: next.length > 1 ? next.slice(1) : undefined, keys: Object.keys(moved).length ? moved : undefined };
}
export const removeMask = (clip, index) => { const list = masksOf(clip); const from = list.map((_, at) => at).filter((at) => at !== index); return withMasks(clip, from.map((at) => list[at]), from); };
export function moveMask(clip, index, to) {
  const list = masksOf(clip);
  const from = list.map((_, at) => at);
  from.splice(to, 0, ...from.splice(index, 1));
  return withMasks(clip, from.map((at) => list[at]), from);
}
export function addMask(clip, mask) {
  const list = masksOf(clip);
  if (list.length >= mostMasks) throw new Error(`An item can have ${mostMasks} masks at most.`);
  return withMasks(clip, [...list, mask], [...list.keys()]);
}
// The item with one of its masks in the first place, for settings that work on `clip.mask`. The same again brings it back.
export function swapMask(clip, index) {
  if (!index || !clip.masks?.[index - 1]) return clip;
  const list = masksOf(clip);
  const from = [...list.keys()];
  [from[0], from[index]] = [index, 0];
  return withMasks(clip, from.map((at) => list[at]), from);
}

// What the painter needs: the mask itself while there is only one of the usual kind, else the list of all that count.
export function paintedMask(list, { effect, strength } = {}) {
  const on = list.filter((mask) => mask && !mask.off);
  if (!on.length) return undefined;
  const [one] = on;
  if (on.length === 1 && !one.grow && one.shape !== 'words' && one.join !== 'subtract') return one.effect === effect ? one : { ...one, effect, strength };
  return { list: on, effect, strength, invert: false, feather: Math.max(...on.map(({ feather }) => feather)) };
}

// The part of a mask that older versions do not know. Everything is left out while it has its usual value.
export function maskMore(mask) {
  const more = {};
  if (mask.shape === 'free') more.points = cleanPoints(mask.points);
  if (mask.shape === 'words') {
    more.text = String(mask.text ?? '').slice(0, longestWords);
    if (typeof mask.font === 'string') more.font = mask.font.slice(0, 80);
  }
  if (Number.isFinite(mask.grow) && mask.grow) more.grow = Math.max(-1, Math.min(1, mask.grow));
  if (mask.off) more.off = true;
  if (['subtract', 'both'].includes(mask.join)) more.join = mask.join;
  return more;
}
export const knownMask = (mask) => Object.hasOwn(maskKinds, mask?.shape ?? '') && (mask.shape !== 'free' || Boolean(cleanPoints(mask.points)));

// A ready shape as a free mask, at the same place in a picture of this size.
export function freed(mask, { width = 1, height = 1 } = {}) {
  const { round, text, font, ...rest } = mask;
  const wide = mask.shape === 'split' ? { width: 1, height: 1 } : mask.shape === 'strip' ? { width: 1 } : {};
  return { ...rest, ...wide, round: 0, shape: 'free', points: shapePoints(mask, mask.width * width / (mask.height * height)) };
}

// Changes the shape of a free mask in every one of its keyframes, for adding and removing a point.
function everyShape(clip, index, change) {
  const name = `${maskGroup(index)}.points`;
  const mask = masksOf(clip)[index];
  const next = putMask(clip, index, { ...mask, points: change(mask.points) });
  return clip.keys?.[name] ? { ...next, keys: { ...clip.keys, [name]: clip.keys[name].map((point) => ({ ...point, value: change(point.value) })) } } : next;
}
export function addPoint(clip, index, after, part) {
  return everyShape(clip, index, (points) => {
    const to = (after + 1) % points.length;
    const { before, middle, after: next } = splitCurve(points[after], points[to], part);
    const list = points.map((point, at) => at === after ? before : at === to ? next : point);
    list.splice(after + 1, 0, middle);
    return cleanPoints(list) ?? points;
  });
}
export const removePoint = (clip, index, at) => everyShape(clip, index, (points) => points.length > 3 ? points.filter((_, place) => place !== at) : points);
