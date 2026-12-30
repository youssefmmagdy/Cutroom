// Arranges several pictures at once: two to nine clips that lie over each other in time each get a place of their own.
// Everything stays an ordinary clip that can be moved and sized by hand. Nothing is cut and no sound changes.
import { inStep, place as placeItems, tidyRow } from './arrange.js';
import { clipAt, stillKeys } from './keyframes.js';
import { layouts } from './layout-library.js';
import { maskGroup, maskIndex, masksOf, notFollowing } from './mask-tools.js';
import { addTrack, adjustRipple, adjustRipples, canvasSize, clipLength, cropInto, defaultTransform, evaluate, headSpot, mainTrackId, pictureGeometry, quarterOf, roomFor, roundTime, trackEntries, transformAt, withClips } from './project-model.js';

export { layouts, sortedLayouts } from './layout-library.js';

// Why pictures cannot be arranged, in the words of the app.
export class LayoutProblem extends Error {}
const problem = (text) => { throw new LayoutProblem(text); };

// Both controls go from 0 to 1. The numbers are parts of the short side of the canvas.
export const defaultSpacing = Object.freeze({ gap: 0.15, round: 0 });
const [widestGap, roundest] = [0.08, 0.14];
// Pictures without a gap lie over each other by a hair, so rounding never leaves a line of background.
const overlap = 0.003;

const turned = (x, y, degrees) => { const a = degrees * Math.PI / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
const quarterTurn = (quarter, w, h) => quarter % 2 ? [h, w] : [w, h];

// The places of a layout in points of a canvas: { x, y (the middle), w, h, tilt, whole, mask }. A mask is measured from the middle
// of its place, in points, as it is seen on the screen.
export function boxesOf(id, width, height, { gap = defaultSpacing.gap, round = defaultSpacing.round } = {}) {
  const short = Math.min(width, height);
  const [wide, high] = [width / short, height / short];
  const between = gap * widestGap;
  return layouts[id].places(wide, high).map((place) => {
    const { line, shape, free, tilt = 0, whole } = place;
    // With round corners the gap also runs around the outside: a corner that is cut off by the edge looks like a mistake.
    const outside = !line && between && round ? between : -overlap;
    const inside = line ? -overlap : between / 2 || -overlap;
    const edge = (touches) => free ? between / 2 : touches ? outside : inside;
    const near = (a, b) => Math.abs(a - b) < 1e-6;
    let { x, y, w, h } = place;
    const [left, top, right, bottom] = [edge(near(x, 0)), edge(near(y, 0)), edge(near(x + w, wide)), edge(near(y + h, high))];
    [x, y, w, h] = [x + left, y + top, Math.max(0.05, w - left - right), Math.max(0.05, h - top - bottom)];
    const middle = [x + w / 2, y + h / 2];
    const radius = Math.max(place.round ?? 0, round * roundest);
    let mask;
    if (line) {
      const pull = between / 2 || -2 * overlap;
      // The side that stays is above the line, so the line moves up by half of the gap.
      const [dx, dy] = line.thick ? [0, 0] : turned(0, -pull, line.angle);
      mask = { shape: line.thick ? 'strip' : 'split', x: line.x + dx - middle[0], y: line.y + dy - middle[1], w, h: line.thick ? line.thick - 2 * pull : h, angle: line.angle };
    } else if (shape) mask = { shape, x: 0, y: 0, w, h, angle: 0 };
    else if (radius) mask = { shape: 'box', x: 0, y: 0, w, h, angle: 0, round: Math.min(1, radius / (Math.min(w, h) / 2)) };
    const points = (value) => value * short;
    return { x: points(middle[0]), y: points(middle[1]), w: points(w), h: points(h), tilt, ...(whole && { whole }),
      ...(mask && { mask: { ...mask, x: points(mask.x), y: points(mask.y), w: points(mask.w), h: points(mask.h) } }) };
  });
}

// Where the user has put the crop on purpose, or where a head usually is.
function focusOf({ left, right, top, bottom }, quarter) {
  const usual = headSpot(quarter);
  const spot = (from, to, wanted) => {
    const keep = 1 - from - to;
    return keep < 0.999 && Math.abs(from - Math.min(1 - keep, Math.max(0, wanted - keep / 2))) > 0.01 ? from + keep / 2 : wanted;
  };
  return { x: spot(left, right, usual.x), y: spot(top, bottom, usual.y) };
}

const clean = (value) => value === 0 ? 0 : roundTime(value);
const angleOf = (value) => clean((value % 360 + 540) % 360 - 180);
const placeKeys = ['x', 'y', 'scale', 'tall', 'angle', 'left', 'right', 'top', 'bottom'];
const maskKeys = ['mask.x', 'mask.y', 'mask.width', 'mask.height', 'mask.angle', 'mask.round'];

// The painter takes whole points of a source. In a small picture half a point is already a line of background, so the crop is made
// of whole points here, and the picture covers its place with what is left.
function wholePoints({ left, top, right, bottom }, asset, along, across, width, height) {
  const [l, r] = [left, right].map((part) => Math.round(part * asset.width));
  const [t, b] = [top, bottom].map((part) => Math.round(part * asset.height));
  const [w, h] = [Math.max(1, asset.width - l - r), Math.max(1, asset.height - t - b)];
  const part = (points, all) => points && roundTime((points + 0.01) / all);
  return { left: part(l, asset.width), right: part(r, asset.width), top: part(t, asset.height), bottom: part(b, asset.height),
    scale: roundTime(Math.max(along / w, across / h) / Math.min(width / w, height / h)) };
}

// Puts one clip into a box. Its own crop, size and movement of place give way; its color, opacity, mirroring and animations stay.
export function intoBox(clip, asset, box, width, height) {
  const before = transformAt(clip, clip.in);
  const quarter = quarterOf(before.angle);
  let { w, h } = box;
  const [sourceWide, sourceHigh] = quarterTurn(quarter, asset.width, asset.height);
  if (box.whole) { const factor = Math.min(w / sourceWide, h / sourceHigh); [w, h] = [sourceWide * factor, sourceHigh * factor]; }
  const [along, across] = quarterTurn(quarter, w, h);
  const crop = wholePoints(cropInto(asset, along, across, width, height, focusOf(before, quarter)), asset, along, across, width, height);
  const { opacity, flipX, flipY } = { ...defaultTransform, ...clip.transform };
  const transform = { ...defaultTransform, ...crop, x: clean(box.x / width - 0.5), y: clean(box.y / height - 0.5), angle: angleOf(quarter * 90 + box.tilt), opacity, flipX, flipY };
  // A mask that hides something, such as a face, stays on what it hides. Any other mask belonged to the old place.
  // Corners, a turn in space and a screen are places too.
  const hides = clip.mask?.effect;
  const old = ['corners', 'space', ...masksOf(clip).slice(1).map((_, index) => maskGroup(index + 1))];
  const next = { ...stillKeys(clip, hides ? [...placeKeys, 'corners', 'space'] : [...placeKeys, ...maskKeys, 'mask.feather', 'mask.strength', 'mask.grow', 'mask.points', ...old]), transform };
  for (const name of ['follow', 'corners', 'space', 'pin', ...(hides ? [] : ['masks'])]) delete next[name];
  if (hides) Object.assign(next, carriedMask(next, clip, before, transform));
  else if (box.mask) {
    const [x, y] = turned(box.mask.x, box.mask.y, -quarter * 90);
    const own = box.whole ? { w, h } : box.mask;
    const flat = ['circle', 'box', 'heart', 'star'].includes(box.mask.shape);
    const [mw, mh] = flat && quarter % 2 && !['heart', 'star'].includes(box.mask.shape) ? [own.h, own.w] : [own.w, own.h];
    const limit = (value) => clean(Math.max(0.02, Math.min(3, value)));
    next.mask = { shape: box.mask.shape, x: clean(x / along), y: clean(y / across), width: limit(mw / along), height: limit(mh / across),
      angle: box.mask.shape === 'circle' || box.mask.shape === 'box' ? angleOf(box.mask.angle) : angleOf(box.mask.angle - quarter * 90), feather: box.mask.feather ?? 0, round: clean(box.mask.round ?? 0), invert: Boolean(box.mask.invert), ...box.mask.form };
    if (box.mask.others) next.masks = box.mask.others;
  } else delete next.mask;
  if (next.keys && !Object.keys(next.keys).length) delete next.keys;
  return next;
}

// The mask is measured in the part of the picture that is seen, and another part is seen now.
function carriedMask(next, clip, before, after) {
  const change = (value, from, to, name) => {
    const [low, high, side] = name === 'x' || name === 'width' ? ['left', 'right', 'flipX'] : ['top', 'bottom', 'flipY'];
    const [old, now] = [1 - from[low] - from[high], 1 - to[low] - to[high]];
    if (name === 'width' || name === 'height') return clean(Math.max(0.02, Math.min(3, value * old / now)));
    const sign = to[side] ? -1 : 1;
    const spot = from[low] + (0.5 + sign * value) * old;
    return clean(Math.max(-1, Math.min(1, sign * ((spot - to[low]) / now - 0.5))));
  };
  const names = ['x', 'y', 'width', 'height'];
  const moved = (mask) => ({ ...mask, ...Object.fromEntries(names.map((name) => [name, change(mask[name], before, after, name)])) });
  const keys = next.keys && Object.fromEntries(Object.entries(next.keys).map(([key, points]) => {
    const [group, part] = key.split('.');
    const name = maskIndex(group) >= 0 && part;
    return [key, names.includes(name) ? points.map((point) => ({ ...point, value: change(point.value, before, after, name) })) : points];
  }));
  return { mask: moved(clip.mask), ...(clip.masks && { masks: clip.masks.map(moved) }), ...(keys && { keys }) };
}

const allEntries = (project) => project.tracks.flatMap(trackEntries);
const isPicture = (assets) => ({ clip }) => assets.get(clip.assetId)?.width > 0 && !clip.assetId.startsWith('shape-');

// The pictures that a layout is for: the selected ones, or with less than two of them all that are seen at the playhead.
export function picturesFor(project, assets, ids, time) {
  const { pictures, duration } = evaluate(project);
  const own = pictures.filter(isPicture(assets));
  const chosen = own.filter(({ clip }) => ids?.has(clip.id));
  if (chosen.length > 1) return { pictures: chosen, selected: true };
  const at = Math.max(0, Math.min(time, duration - 0.001));
  return { pictures: own.filter(({ start, end }) => at >= start - 0.000002 && at < end - 0.000002), selected: false };
}

const openRows = (entries) => { if (entries.some(({ track }) => track.locked)) problem('One of these pictures is on a locked row. Unlock it first.'); };

function wrongCount({ name, count }, found, selected) {
  const have = selected ? `You selected ${found}.` : found === 0 ? 'There is no picture at the playhead.' : `At the playhead ${found === 1 ? 'is one' : `are ${found}`}.`;
  return `${name} needs ${count} pictures. ${have} Hold Ctrl and click the ${count} clips you want on the timeline.`;
}

// Directly above another row: in the row that is there, when it is free at this time, or in a new one.
export function putAbove(project, below, clip) {
  const index = project.tracks.findIndex(({ id }) => id === below);
  const lane = project.tracks[index - 1];
  const fits = lane?.kind === 'video' && !lane.locked && !lane.hidden && lane.id !== mainTrackId && roomFor(lane.clips, clip);
  const { next, track } = fits ? { next: project, track: lane } : addTrack(project, 'video', index);
  return { next: withClips(next, track.id, [...track.clips, clip]), track: track.id };
}

const without = (project, ids) => ({ ...project, tracks: project.tracks.map((track) => track.clips.some(({ id }) => ids.has(id)) ? { ...track, clips: track.clips.filter(({ id }) => !ids.has(id)) } : track) });

// What is grouped with a picture that gets another time goes along with it, such as its sound on a row of its own.
function followers(project, chosen, shifts) {
  const ids = new Set(chosen.map(({ clip }) => clip.id));
  return allEntries(project).flatMap((entry) => {
    const { clip, track, start, end } = entry;
    if (!clip.group || ids.has(clip.id) || track.id === mainTrackId || track.locked) return [];
    const far = (other) => inStep(other, entry) ? -1 : Math.max(other.start - end, start - other.end, 0);
    const [near] = chosen.filter((other) => other.clip.group === clip.group).sort((a, b) => far(a) - far(b));
    const by = near && shifts.get(near.clip.id);
    return by ? [{ track, clip: { ...clip, start: roundTime(Math.max(0, start + by)) } }] : [];
  });
}
function takeAlong(project, moved) {
  if (!moved.length) return project;
  let next = placeItems(without(project, new Set(moved.map(({ clip }) => clip.id))), moved);
  for (const { track } of moved) next = tidyRow(next, track.id);
  return next;
}

const mapClips = (project, change) => ({ ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.map(change) })) });
const byRow = (project) => { const rows = new Map(project.tracks.map(({ id }, index) => [id, index])); return (a, b) => rows.get(b.track.id) - rows.get(a.track.id) || a.start - b.start; };

// Pictures that follow each other get rows above the first one and start together with it. The answer has them from the lowest row up.
function sideBySide(project, pictures) {
  const rowOrder = byRow(project);
  const sorted = pictures.toSorted((a, b) => a.start - b.start || rowOrder(a, b));
  const [first] = sorted;
  let [from, until] = [first.start, first.end];
  const used = new Set();
  const [staying, moving] = [[], []];
  for (const entry of sorted) {
    const [later, sooner] = [Math.max(from, entry.start), Math.min(until, entry.end)];
    if (used.has(entry.track.id) || sooner - later < 0.1) { moving.push(entry); continue; }
    [from, until] = [later, sooner];
    used.add(entry.track.id);
    staying.push(entry);
  }
  staying.sort(rowOrder);
  if (!moving.length) return { project, order: staying };
  const ids = new Set(moving.map(({ clip }) => clip.id));
  const along = followers(project, pictures, new Map(moving.map((entry) => [entry.clip.id, first.start - entry.start])));
  // Along with their pictures, before the rest of the video moves up.
  let next = without(project, new Set([...ids, ...along.map(({ clip }) => clip.id)]));
  next = adjustRipples(next, moving.filter(({ track }) => track.id === mainTrackId).map(({ start, end }) => ({ boundary: end, delta: start - end })));
  if (!next) problem('What comes after these clips has no room to move up. Move it to other rows first.');
  let below = staying.at(-1).track.id;
  for (const { clip } of moving) ({ next, track: below } = putAbove(next, below, { ...clip, start: roundTime(first.start) }));
  next = placeItems(next, along);
  for (const { track } of [...moving, ...along]) next = tidyRow(next, track.id);
  const now = new Map(allEntries(next).map((entry) => [entry.clip.id, entry]));
  return { project: next, order: [...staying, ...moving].map(({ clip }) => now.get(clip.id)) };
}

// Puts each picture into its place of a layout. The answer is the project and the pictures in the order of the places.
export function arrangePictures(project, id, { assets, ids, time = 0, gap, round }) {
  const layout = layouts[id];
  const { pictures, selected } = picturesFor(project, assets, ids, time);
  if (pictures.length !== layout.count) problem(wrongCount(layout, pictures.length, selected));
  openRows(pictures);
  const { project: next, order } = sideBySide(project, pictures);
  const [width, height] = canvasSize(next, assets);
  const boxes = boxesOf(id, width, height, { gap, round });
  return { project: withBoxes(next, assets, order.map((entry, index) => [entry, boxes[index]]), width, height), ids: order.map(({ clip }) => clip.id), ends: unevenEnd(order), start: Math.max(...order.map(({ start }) => start)) };
}

function withBoxes(project, assets, pairs, width, height) {
  const boxOf = new Map(pairs.map(([{ clip }, box]) => [clip.id, box]));
  return mapClips(project, (clip) => boxOf.has(clip.id) ? intoBox(clip, assets.get(clip.assetId), boxOf.get(clip.id), width, height) : clip);
}

// When the first picture ends before the others, its place is empty from then on.
function unevenEnd(order) {
  const ends = order.map(({ end }) => end);
  return Math.max(...ends) - Math.min(...ends) > 0.1 ? Math.min(...ends) : undefined;
}

// What a mask has besides its place: its own points, its words, and how far its edge grew.
const formOf = ({ points, text, font, grow, off }) => ({ ...(off && { off }), ...(points && { points }), ...(text && { text }), ...(font && { font }), ...(grow && { grow }) });

// The box in which a clip is now, whoever put it there.
function boxNow(clip, asset, width, height) {
  const transform = transformAt(clip, clip.in);
  const { x, y, w, h } = pictureGeometry(transform, asset.width, asset.height, width, height);
  const quarter = quarterOf(transform.angle);
  const [across, down] = quarterTurn(quarter, w, h);
  const { mask } = clipAt(clip, clip.in);
  const box = { x, y, w: across, h: down, tilt: angleOf(transform.angle - quarter * 90) };
  if (!mask || mask.effect) return box;
  const [dx, dy] = turned(mask.x * w, mask.y * h, quarter * 90);
  const upright = ['circle', 'box'].includes(mask.shape);
  const [mw, mh] = upright ? quarterTurn(quarter, mask.width * w, mask.height * h) : [mask.width * w, mask.height * h];
  return { ...box, mask: { shape: mask.shape, x: dx, y: dy, w: mw, h: mh, angle: upright ? mask.angle : angleOf(mask.angle + quarter * 90), round: mask.round, feather: mask.feather, invert: mask.invert, form: formOf(mask),
    ...(clip.masks && { others: notFollowing(clip).masks }) } };
}

const seenSize = ({ w, h, mask }) => mask && !['split', 'strip'].includes(mask.shape) ? mask.w * mask.h : w * h;
// A small picture over a large one has to stay in front of it, or nobody sees it.
function liesOver(low, high) {
  const across = Math.min(low.x + low.w / 2, high.x + high.w / 2) - Math.max(low.x - low.w / 2, high.x - high.w / 2);
  const down = Math.min(low.y + low.h / 2, high.y + high.h / 2) - Math.max(low.y - low.h / 2, high.y - high.h / 2);
  return across > 0 && down > 0 && seenSize(high) < 0.6 * seenSize(low) && across * down > 0.2 * seenSize(high);
}

// Every picture gets the place of the next one, and the last one gets the first.
export function nextPlaces(project, { assets, ids, time = 0 }) {
  const { pictures } = picturesFor(project, assets, ids, time);
  if (pictures.length < 2) problem('Select the pictures of a layout first, or put the playhead where they are seen together.');
  openRows(pictures);
  if (Math.min(...pictures.map(({ end }) => end)) - Math.max(...pictures.map(({ start }) => start)) < 0.02) problem('These pictures are not seen at the same time. Choose a layout for them first.');
  const [width, height] = canvasSize(project, assets);
  const order = pictures.toSorted(byRow(project));
  const boxes = order.map(({ clip }) => boxNow(clip, assets.get(clip.assetId), width, height));
  const taker = (index) => order[(index + order.length - 1) % order.length];
  const layered = boxes.some((low, index) => boxes.slice(index + 1).some((high) => high.mask?.shape !== 'split' && high.mask?.shape !== 'strip' && liesOver(low, high)));
  const next = layered ? otherRows(project, order, taker) : project;
  return { project: withBoxes(next, assets, boxes.map((box, index) => [taker(index), box]), width, height), ids: order.map(({ clip }) => clip.id), rows: layered, start: Math.max(...order.map(({ start }) => start)) };
}

// The pictures change their rows with their places. The row of the main video always runs without gaps, so there another clip
// takes the place of the first one, and what follows moves along.
function otherRows(project, order, taker) {
  const [low, first] = [order[0], taker(0)];
  const onMain = low.track.id === mainTrackId;
  if (onMain && Math.abs(first.start - low.start) > 0.002) problem('The picture on the main row has to come to the front for this, and the other one starts at another moment. Let both start together first.');
  let next = without(project, new Set(order.map(({ clip }) => clip.id)));
  if (onMain) {
    const { start, ...clip } = first.clip;
    next = withClips(next, mainTrackId, low.track.clips.map((other) => other.id === low.clip.id ? clip : other));
    next = adjustRipple(next, low.end, clipLength(clip) - clipLength(low.clip));
    if (!next) problem('What comes after these clips has no room to move along. Move it to other rows first.');
  } else next = withClips(next, low.track.id, [...next.tracks.find(({ id }) => id === low.track.id).clips, first.clip]);
  let below = low.track.id;
  for (let slot = 1; slot < order.length; slot++) {
    const { clip, start } = taker(slot);
    const item = { ...clip, start: roundTime(start) };
    const lane = next.tracks.find(({ id }) => id === order[slot].track.id);
    if (lane.id !== below && roomFor(lane.clips, item)) { next = withClips(next, lane.id, [...lane.clips, item]); below = lane.id; }
    else ({ next, track: below } = putAbove(next, below, item));
  }
  for (const { track } of order) next = tidyRow(next, track.id);
  return next;
}
