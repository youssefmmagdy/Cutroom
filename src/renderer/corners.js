// A picture that is pulled at its four corners, turned in space or put on a screen in the shot beneath it. This file only counts,
// the painter draws the result with the graphics chip. Corners go around: top left, top right, bottom right, bottom left.
import { recordingOf, spotOnCanvas, mediaTime } from './project-model.js';

const names = ['tl', 'tr', 'br', 'bl'];
export const cornerNames = Object.freeze(names.flatMap((name) => [`${name}x`, `${name}y`]));
// How far each corner is from its usual place, in parts of the picture.
export const cornerLimits = Object.freeze(Object.fromEntries(cornerNames.map((name) => [name, [-3, 3]])));
export const spaceLimits = Object.freeze({ turn: [-80, 80], tilt: [-80, 80], depth: [0, 1] });
export const spaceRest = Object.freeze({ turn: 0, tilt: 0, depth: 0.5 });
export const cornersRest = Object.freeze(Object.fromEntries(cornerNames.map((name) => [name, 0])));

const held = (value, [low, high], rest) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : rest;
function cleaned(values, limits, rest) {
  if (!values || typeof values !== 'object') return undefined;
  const next = Object.fromEntries(Object.entries(limits).map(([name, range]) => [name, held(values[name], range, rest[name])]));
  return Object.keys(next).some((name) => next[name] !== rest[name]) ? next : undefined;
}
export const cleanCorners = (corners) => cleaned(corners, cornerLimits, cornersRest);
export const cleanSpace = (space) => cleaned(space, spaceLimits, spaceRest);

const mostMoments = 6000;
// The way of a screen: [source time, then x and y of its four corners as parts of the source picture].
export function cleanPin(pin) {
  if (typeof pin?.assetId !== 'string' || !Array.isArray(pin.path)) return undefined;
  const path = [];
  for (const point of pin.path.slice(0, mostMoments)) {
    if (!Array.isArray(point) || point.length !== 9 || !point.every(Number.isFinite) || path.length && point[0] <= path.at(-1)[0]) continue;
    path.push([Math.max(0, point[0]), ...point.slice(1).map((value) => Math.max(-3, Math.min(4, value)))]);
  }
  return path.length ? { assetId: pin.assetId, ...(pin.light > 0 && { light: Math.min(1, pin.light) }), path } : undefined;
}

function momentOf(path, time) {
  let [low, high] = [0, path.length - 1];
  while (high - low > 1) { const middle = (low + high) >> 1; if (path[middle][0] <= time) low = middle; else high = middle; }
  const [a, b] = [path[low], path[high]];
  const part = b[0] > a[0] ? Math.max(0, Math.min(1, (time - a[0]) / (b[0] - a[0]))) : 0;
  return a.slice(1).map((value, index) => value + (b[index + 1] - value) * part);
}

// Where the screen is on the canvas, in points of the canvas, or null while its shot is not on screen.
export function pinnedQuad(pin, time, scene, entries, self) {
  const below = entries.slice(entries.indexOf(self) + 1);
  for (const entry of below) {
    const { track, clip, start, end } = entry;
    if (track.kind !== 'video' || clip.follow || clip.pin || time < start || time >= end || !scene.assets.get(clip.assetId)) continue;
    const recording = clip.assetId === pin.assetId ? { at: (moment) => moment } : recordingOf(clip);
    if (clip.assetId !== pin.assetId && recording.assetId !== pin.assetId) continue;
    const moment = recording.at(mediaTime(entry, time));
    if (moment < pin.path[0][0] - 1 || moment > pin.path.at(-1)[0] + 1) continue;
    const spots = momentOf(pin.path, moment);
    return names.map((_, index) => {
      const spot = spotOnCanvas(entry, [spots[index * 2], spots[index * 2 + 1], 1], time, scene, entries, self);
      return [spot.x * scene.width, spot.y * scene.height];
    });
  }
  return null;
}

export const boxQuad = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];

// The four corners of a picture of w by h around 0, 0, or nothing while it is an ordinary one.
export function pulledQuad(w, h, corners, space) {
  const turned = space && (space.turn || space.tilt);
  if (!corners && !turned) return undefined;
  let quad = boxQuad(w, h);
  if (corners) quad = quad.map(([x, y], index) => [x + corners[`${names[index]}x`] * w, y + corners[`${names[index]}y`] * h]);
  if (!turned) return quad;
  const [turn, tilt] = [space.turn * Math.PI / 180, space.tilt * Math.PI / 180];
  const far = Math.hypot(w, h) / 2 * (1.35 + (1 - space.depth) ** 2 * 12);
  return quad.map(([x, y]) => {
    const [x1, z1] = [x * Math.cos(turn), -x * Math.sin(turn)];
    const [y2, z2] = [y * Math.cos(tilt) - z1 * Math.sin(tilt), y * Math.sin(tilt) + z1 * Math.cos(tilt)];
    const near = far / (far - z2);
    return [x1 * near, y2 * near];
  });
}

// A picture lies flat as long as its corners go around in one direction. Everything else cannot be a view of a real screen.
export function isFlat(quad) {
  const turns = quad.map((point, index) => {
    const [next, after] = [quad[(index + 1) % 4], quad[(index + 2) % 4]];
    return (next[0] - point[0]) * (after[1] - next[1]) - (next[1] - point[1]) * (after[0] - next[0]);
  });
  return turns.every((turn) => turn > 1e-6) || turns.every((turn) => turn < -1e-6);
}

// Three rows of three numbers that bring a rectangle [x, y, w, h] onto four corners in true perspective.
export function ontoQuad([left, top, w, h], [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const [dx1, dx2, sx] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, sy] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const area = dx1 * dy2 - dx2 * dy1;
  const [g, k] = [(sx * dy2 - dx2 * sy) / area, (dx1 * sy - sx * dy1) / area];
  const unit = [x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0, g, k, 1];
  return times(unit, [1 / w, 0, -left / w, 0, 1 / h, -top / h, 0, 0, 1]);
}
export function times(a, b) {
  return Array.from({ length: 9 }, (_, at) => { const [row, column] = [Math.floor(at / 3) * 3, at % 3]; return a[row] * b[column] + a[row + 1] * b[column + 3] + a[row + 2] * b[column + 6]; });
}
export function turnedBack([a, b, c, d, e, f, g, h, i]) {
  const back = [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
  const size = a * back[0] + b * back[3] + c * back[6];
  return back.map((value) => value / size);
}
export function through(m, [x, y]) {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}

// Brings four corners measured on the canvas to the corners of a picture with this place.
export function cornersFor(quad, g) {
  const [c, s] = [Math.cos(g.angle), Math.sin(g.angle)];
  const rest = boxQuad(g.w, g.h);
  return Object.fromEntries(quad.flatMap(([x, y], index) => {
    const [dx, dy] = [x - g.x, y - g.y];
    const [px, py] = [dx * c + dy * s, dy * c - dx * s];
    return [[`${names[index]}x`, held((px - rest[index][0]) / g.w, [-3, 3], 0)], [`${names[index]}y`, held((py - rest[index][1]) / g.h, [-3, 3], 0)]];
  }));
}

// Smooths the shaking of what was found, the same amount forward and backward, so nothing comes late.
export function smoothPath(path, reach = 0.05) {
  return path.map((point) => {
    const near = path.filter(([time]) => Math.abs(time - point[0]) <= reach * 2);
    // Only as far on one side as on the other, so the ends stay where they are.
    const room = Math.min(point[0] - near[0][0], near.at(-1)[0] - point[0]) + 1e-6;
    const even = near.filter(([time]) => Math.abs(time - point[0]) <= room);
    const weights = even.map(([time]) => Math.exp(-(((time - point[0]) / reach) ** 2)));
    const all = weights.reduce((sum, weight) => sum + weight, 0);
    return [point[0], ...point.slice(1).map((_, at) => even.reduce((sum, other, index) => sum + other[at + 1] * weights[index], 0) / all)];
  });
}

export const perspective = `
vec4 pick(vec2 at) {
  vec3 p = vec3(at * size, 1.);
  float w = dot(three_, p);
  vec2 uv = vec2(dot(one_, p), dot(two_, p)) / w / size;
  if (w <= 0. || uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return vec4(0.);
  return texture(one, uv);
}
vec4 look(vec2 at) {
  vec3 p = vec3(at * size, 1.);
  vec2 uv = vec2(dot(one_, p), dot(two_, p)) / dot(three_, p);
  // Where the picture gets smaller several of its points share one, so that thin lines and letters do not flicker.
  float small = clamp(max(length(dFdx(uv)), length(dFdy(uv))) - 1., 0., 1.);
  if (small < .02) return pick(at);
  vec2 s = small / size;
  return (pick(at + s * vec2(-.375, -.125)) + pick(at + s * vec2(.125, -.375)) + pick(at + s * vec2(.375, .125)) + pick(at + s * vec2(-.125, .375))) * .25;
}`;

// Where a clip stands when it is more than an ordinary picture: `quad` is around its middle, before it is turned and moved, `pinned` is on
// the canvas already.
export function standing({ corners, space, pin }, g, time, scene, entries, self) {
  const on = pin && pinnedQuad(pin, time, scene, entries, self);
  if (on) return { pinned: on.map(([x, y], index) => [x + (corners?.[`${names[index]}x`] ?? 0) * g.w, y + (corners?.[`${names[index]}y`] ?? 0) * g.h]) };
  return { quad: pulledQuad(g.w, g.h, corners, space) };
}

// Brings points of a picture, measured from its middle, to the canvas.
export function pictureView(g, { quad, pinned } = {}) {
  const [c, s] = [Math.cos(g.angle), Math.sin(g.angle)];
  const box = [-g.w / 2, -g.h / 2, g.w, g.h];
  if (pinned) return ontoQuad(box, pinned);
  const place = [c, -s, g.x, s, c, g.y, 0, 0, 1];
  return quad ? times(place, ontoQuad(box, quad)) : place;
}
// The same for the points of a mask, whose box goes from -1 to 1.
export function maskView(mask, g, form) {
  const [c, s] = [Math.cos(mask.angle * Math.PI / 180), Math.sin(mask.angle * Math.PI / 180)];
  const [w, h] = [mask.width * g.w / 2, mask.height * g.h / 2];
  return times(pictureView(g, form), [c * w, -s * h, mask.x * g.w, s * w, c * h, mask.y * g.h, 0, 0, 1]);
}
