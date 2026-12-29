// The finer color tools of a grade: single chosen colors, curves by color, and stronger colors with natural skin. The graphics
// chip works them out for every point of a picture, before the grid of the other grading tools. A grid would show steps when only
// a narrow range of colors changes.
import { curveThrough } from './color-grade.js';

const between = (value, low, high) => Math.max(low, Math.min(high, value));
const tidy = (value) => Number(value.toFixed(4));
const number = (value, low, high, fallback = 0) => tidy(Number.isFinite(value) ? between(value, low, high) : fallback);

export const pickLimit = 4;
export const pickChanges = Object.freeze(['hue', 'saturation', 'light', 'warmth']);
// Skin of every kind has nearly the same hue. It differs in brightness and in how strong its color is.
export const skinPick = Object.freeze({ at: [21, 0.45, 0.55], reach: [15, 0.3, 0.5], soft: 0.4, hue: 0, saturation: 0, light: 0, warmth: 0, skin: true });
export const hueCurves = Object.freeze({ hue: 'Hue to hue', saturation: 'Hue to saturation', light: 'Hue to brightness', tones: 'Brightness to saturation' });

// What changes nothing is left out, as in the rest of a grade. A chosen color stays also before it is changed.
export function cleanPicks(picks) {
  if (!Array.isArray(picks)) return undefined;
  const clean = picks.filter((pick) => [pick?.at, pick?.reach].every((list) => Array.isArray(list) && list.length === 3 && list.every(Number.isFinite))).slice(0, pickLimit).map((pick) => ({
    at: [tidy((pick.at[0] % 360 + 360) % 360), number(pick.at[1], 0, 1), number(pick.at[2], 0, 1)],
    reach: [number(pick.reach[0], 1, 180), number(pick.reach[1], 0.01, 1), number(pick.reach[2], 0.01, 1)], soft: number(pick.soft, 0, 1, 0.5),
    ...Object.fromEntries(pickChanges.map((name) => [name, number(pick[name], -1, 1)])), ...(pick.skin === true && { skin: true }) }));
  return clean.length ? clean : undefined;
}

const isPlain = (points) => points.every(([, y]) => y === 0.5);
export function cleanByColor(curves) {
  const clean = {};
  for (const kind of Object.keys(hueCurves)) {
    const list = curves?.[kind];
    if (!Array.isArray(list)) continue;
    const points = [];
    for (const point of list.slice(0, 16).filter((one) => Array.isArray(one) && one.length === 2 && one.every(Number.isFinite)).sort((a, b) => a[0] - b[0])) {
      if (points.length && point[0] < points.at(-1)[0] + 0.005) continue;
      points.push([number(point[0], 0, kind === 'tones' ? 1 : 0.9949), number(point[1], 0, 1)]);
    }
    // The hues go round in a circle, so the last point is a neighbor of the first one.
    if (kind !== 'tones' && points.length > 1 && points[0][0] + 1 < points.at(-1)[0] + 0.005) points.pop();
    if (points.length > (kind === 'tones' ? 1 : 0) && !isPlain(points)) clean[kind] = points;
  }
  return Object.keys(clean).length ? clean : undefined;
}

// A curve by color as a function: 0.5 changes nothing.
export function byColorCurve(kind, points) {
  if (!points?.length) return () => 0.5;
  if (kind === 'tones') return points.length > 1 ? curveThrough(points) : () => points[0][1];
  return curveThrough([-2, -1, 0, 1, 2].flatMap((turn) => points.map(([x, y]) => [x + turn, y])));
}

export const byColorSize = 1024;
// The four curves for the graphics chip, from -1 to 1. Step 0 of the hues is red, the last one of the brightness is white.
export function byColorTable(curves) {
  const [hue, saturation, light, tones] = Object.keys(hueCurves).map((kind) => byColorCurve(kind, curves[kind]));
  const data = new Float32Array(byColorSize * 4);
  for (let step = 0; step < byColorSize; step++) {
    const turn = step / byColorSize;
    data.set([hue(turn), saturation(turn), light(turn), tones(step / (byColorSize - 1))].map((value) => value * 2 - 1), step * 4);
  }
  return data;
}

const isIdle = (pick) => pickChanges.every((name) => !pick[name]);
// The parts of a grade that change something. `shown` is the number of a chosen color that is looked at.
export function livePicks(picks = [], shown) { return shown === undefined ? picks.filter((pick) => !isIdle(pick)) : picks; }
export function gradeWorks({ picks, ...rest }, shown) { return Object.keys(rest).length > 0 || livePicks(picks, shown).length > 0; }

// Hue in degrees, strength of the color and brightness, measured as the graphics chip does it. Colors from 0 to 1.
export function colorParts([r, g, b]) {
  const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  const range = high - low;
  const hue = range < 1e-5 ? 0 : (high === r ? (g - b) / range + (g < b ? 6 : 0) : high === g ? (b - r) / range + 2 : (r - g) / range + 4) * 60;
  const dark = between(high / 0.08, 0, 1);
  return [hue, high ? range / high * dark * dark * (3 - 2 * dark) : 0, 0.2126 * r + 0.7152 * g + 0.0722 * b];
}

// A chosen color from a few pixels (bytes of red, green, blue and alpha). Its reach grows with how much they differ. A gray has no
// hue, so then all hues count.
export function pickFrom(pixels) {
  const seen = usable(pixels, 0, 256);
  if (!seen.length) return undefined;
  const parts = seen.map((color) => colorParts(color));
  const middle = colorParts([0, 1, 2].map((channel) => seen.reduce((sum, color) => sum + color[channel], 0) / seen.length));
  const spread = (at, away) => { const list = parts.map((part) => away(part[at] - middle[at])).sort((a, b) => a - b); return list[Math.floor(list.length * 0.8)]; };
  const gray = middle[1] < 0.08;
  const turn = spread(0, (off) => Math.abs((off + 540) % 360 - 180));
  return { at: gray ? [0, middle[1], middle[2]] : middle, reach: [gray ? 180 : between(12 + turn, 12, 40), gray ? 0.08 : between(0.25 + spread(1, Math.abs), 0.25, 0.5), between(0.4 + spread(2, Math.abs), 0.4, 0.7)],
    soft: 0.4, hue: 0, saturation: 0, light: 0, warmth: 0 };
}

// The pixels that say something about a color, from 0 to 1: not the clear ones, the burnt-out ones and the black ones.
export function usable(pixels, darkest = 10, brightest = 250) {
  const seen = [];
  for (let at = 0; at < pixels.length; at += 4) {
    const color = [pixels[at], pixels[at + 1], pixels[at + 2]];
    if (pixels[at + 3] > 250 && Math.max(...color) >= darkest && Math.max(...color) < brightest) seen.push(color.map((value) => value / 255));
  }
  return seen;
}

// The warmth and tint that make a color gray, with the numbers that `colorMatrix` in project-model.js uses. What is out of reach is
// brought as near as it goes. `left` is the difference that stays between the channels, as a part of the strongest, `toward` its color.
const [warmGains, tintGains] = [[0.16, 0.1, -0.22], [0.06, -0.1, 0.06]];
export function whiteBalance(color, saturation = 1) {
  const gray = 0.213 * color[0] + 0.715 * color[1] + 0.072 * color[2];
  const mixed = color.map((value) => Math.max(0.0001, gray * (1 - saturation) + value * saturation));
  // Red minus green and blue minus green, each as fixed part + warmth part + tint part.
  const gaps = [0, 2].map((channel) => [mixed[channel] - mixed[1], mixed[channel] * warmGains[channel] - mixed[1] * warmGains[1], mixed[channel] * tintGains[channel] - mixed[1] * tintGains[1]]);
  const off = ([warmth, tint]) => gaps.reduce((sum, [fixed, warm, side]) => sum + (fixed + warm * warmth + side * tint) ** 2, 0);
  const [[f1, a1, b1], [f2, a2, b2]] = gaps;
  const whole = a1 * b2 - a2 * b1;
  let best = [(f2 * b1 - f1 * b2) / whole, (f1 * a2 - f2 * a1) / whole];
  if (!best.every((value) => Number.isFinite(value) && Math.abs(value) <= 1)) {
    // On each edge of what the two settings reach, the best place of the other one.
    best = [-1, 1].flatMap((end) => [[1, 2], [2, 1]].map(([held, free]) => {
      const slope = gaps.reduce((sum, gap) => sum + gap[free] ** 2, 0);
      const value = between(-gaps.reduce((sum, gap) => sum + gap[free] * (gap[0] + gap[held] * end), 0) / (slope || 1), -1, 1);
      return held === 1 ? [end, value] : [value, end];
    })).sort((one, other) => off(one) - off(other))[0];
  }
  const [warmth, tint] = best.map((value) => Number(value.toFixed(3)));
  const after = mixed.map((value, channel) => value * (1 + warmth * warmGains[channel] + tint * tintGains[channel]));
  const [most, least] = [Math.max(...after), Math.min(...after)];
  const strongest = after.indexOf(most);
  const toward = after[1] === least ? (Math.abs(after[0] - after[2]) < (most - least) / 3 ? 'pink' : strongest ? 'blue' : 'red') : strongest === 1 ? (after[0] - least > (most - least) / 2 ? 'yellow' : 'green') : strongest ? 'blue' : 'orange';
  return { warmth, tint, left: (most - least) / most, toward };
}

// The steps for the graphics chip. `at`, `reach` and `change` hold four chosen colors at most.
export const toolShader = `
uniform int picks, looked; uniform bool byColor; uniform float vibrance;
uniform vec4 at_[4], reach_[4], change_[4]; uniform sampler2D bands;
float bright(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
float hueOf(vec3 c, float high, float range) {
  if (range < .00001) return 0.;
  float hue = high == c.r ? (c.g - c.b) / range : high == c.g ? (c.b - c.r) / range + 2. : (c.r - c.g) / range + 4.;
  return fract(hue / 6. + 1.);
}
// Hue, strength of the color, brightness and the distance between the strongest and the weakest channel.
vec4 partsOf(vec3 c) {
  float high = max(c.r, max(c.g, c.b)), range = high - min(c.r, min(c.g, c.b));
  return vec4(hueOf(c, high, range), high > 0. ? range / high * smoothstep(0., .08, high) : 0., bright(c), range);
}
float away(float one, float other) { return abs(fract(one - other + .5) - .5); }
float inside(float off, float reach, float soft) { return 1. - smoothstep(reach * (1. - soft), reach * (1. + soft) + .003, off); }
// Brings a color back into what a screen can show, without changing its brightness.
vec3 fitted(vec3 c) {
  float light = clamp(bright(c), 0., 1.);
  float high = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
  if (high > 1.) c = light + (c - light) * (1. - light) / max(high - light, .00001);
  if (low < 0.) c = light + (c - light) * light / max(light - low, .00001);
  return clamp(c, 0., 1.);
}
vec3 stronger(vec3 c, float gain) { float light = bright(c); return fitted(light + (c - light) * gain); }
vec3 lighter(vec3 c, float lift) { float light = bright(c); return light < .0001 ? c : fitted(c * pow(light, exp2(-lift)) / light); }
// Turns the hue and keeps the strongest and the weakest channel, so the color stays as strong as it is.
vec3 turned(vec3 c, float turn) {
  float high = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
  vec3 pure = clamp(abs(fract(hueOf(c, high, high - low) + turn + vec3(0., 2. / 3., 1. / 3.)) * 6. - 3.) - 1., 0., 1.);
  return low + (high - low) * pure;
}
float chosen(vec4 seen, int index) {
  vec4 spot = at_[index], reach = reach_[index];
  float hue = reach.x > .499 ? 1. : inside(away(seen.x, spot.x), reach.x, reach.w) * smoothstep(.02, .08, seen.w);
  return hue * inside(abs(seen.y - spot.y), reach.y, reach.w) * inside(abs(seen.z - spot.z), reach.z, reach.w);
}
vec3 tuned(vec3 now) {
  vec4 seen = partsOf(now);
  for (int index = 0; index < picks; index++) {
    float part = chosen(seen, index);
    if (part <= 0.) continue;
    vec4 change = change_[index];
    vec3 other = change.x == 0. ? now : turned(now, change.x);
    if (change.w != 0.) other = fitted(other * (1. + 1.6 * change.w * vec3(.16, .04, -.24)));
    if (change.y != 0.) other = stronger(other, change.y < 0. ? 1. + change.y : 1. + 1.5 * change.y);
    if (change.z != 0.) other = lighter(other, change.z * 1.4);
    now = mix(now, other, part);
  }
  if (byColor) {
    // Grays have no hue, so the curves let go of a color as it becomes gray.
    vec4 from = partsOf(now);
    float force = smoothstep(0., .1, from.w);
    vec3 way = texture(bands, vec2(from.x + ${(0.5 / byColorSize).toFixed(8)}, .5)).rgb * force;
    float tone = texture(bands, vec2((clamp(from.z, 0., 1.) * ${(byColorSize - 1).toFixed(1)} + .5) / ${byColorSize.toFixed(1)}, .5)).a;
    if (way.x != 0.) now = turned(now, way.x / 6.);
    float gain = (way.y < 0. ? 1. + way.y : 1. + 2. * way.y) * (tone < 0. ? 1. + tone : 1. + 2. * tone);
    if (gain != 1.) now = stronger(now, gain);
    if (way.z != 0.) now = lighter(now, way.z * 1.4);
  }
  if (vibrance != 0.) {
    // Weak colors change the most, strong ones hardly, and skin the least.
    vec4 from = partsOf(now);
    float skin = inside(away(from.x, .06), .055, .6) * (1. - smoothstep(.62, .82, from.y));
    float weak = 1. - from.y;
    now = stronger(now, 1. + vibrance * (vibrance > 0. ? 1.3 * weak * weak : weak) * (1. - .85 * skin));
  }
  return now;
}`;
