// Detailed color work on a picture: normal colors for camera logs, curves, color wheels, single colors and LUT files. All of it is
// worked out once for a grid of colors, and the graphics chip then looks every point of the picture up in that grid.
import { logColor, logs } from './camera-logs.js';
import { cleanByColor, cleanPicks } from './color-tools.js';

export const gradeSize = 33;
export const curveChannels = Object.freeze({ all: 'All', red: 'Red', green: 'Green', blue: 'Blue' });
export const wheelTones = Object.freeze({ shadows: 'Shadows', mids: 'Middle tones', highs: 'Highlights' });
export const singleColors = Object.freeze({ red: ['Red', 0], orange: ['Orange', 30], yellow: ['Yellow', 60], green: ['Green', 120], aqua: ['Aqua', 180],
  blue: ['Blue', 220], purple: ['Purple', 270], pink: ['Pink', 320] });
const between = (value, low, high) => Math.max(low, Math.min(high, value));
const tidy = (value) => Number(value.toFixed(4));
const number = (value, low, high) => Number.isFinite(value) ? tidy(between(value, low, high)) : 0;
export const validLutKey = (key) => typeof key === 'string' && /^[a-f\d]{16}$/.test(key);

// Keeps what is valid. What changes nothing is left out, and nothing at all is `undefined`.
export function cleanGrade(grade) {
  const clean = {};
  if (Object.hasOwn(logs, grade?.log ?? '')) clean.log = grade.log;
  const curves = {};
  for (const channel of Object.keys(curveChannels)) {
    const list = grade?.curves?.[channel];
    if (!Array.isArray(list)) continue;
    const points = [];
    for (const point of list.slice(0, 16)) {
      if (!Array.isArray(point) || !point.every(Number.isFinite) || points.length && point[0] < points.at(-1)[0] + 0.005) continue;
      points.push([number(point[0], 0, 1), number(point[1], 0, 1)]);
    }
    if (points.length > 1 && points.some(([x, y]) => x !== y)) curves[channel] = points;
  }
  if (Object.keys(curves).length) clean.curves = curves;
  const wheels = {};
  for (const tone of Object.keys(wheelTones)) {
    const { x, y, level } = grade?.wheels?.[tone] ?? {};
    let value = { x: number(x, -1, 1), y: number(y, -1, 1), level: number(level, -1, 1) };
    const reach = Math.hypot(value.x, value.y);
    if (reach > 1) value = { ...value, x: tidy(value.x / reach), y: tidy(value.y / reach) };
    if (value.x || value.y || value.level) wheels[tone] = value;
  }
  if (Object.keys(wheels).length) clean.wheels = wheels;
  const colors = {};
  for (const name of Object.keys(singleColors)) {
    const { hue, saturation, light } = grade?.colors?.[name] ?? {};
    const value = { hue: number(hue, -1, 1), saturation: number(saturation, -1, 1), light: number(light, -1, 1) };
    if (value.hue || value.saturation || value.light) colors[name] = value;
  }
  if (Object.keys(colors).length) clean.colors = colors;
  const picks = cleanPicks(grade?.picks);
  if (picks) clean.picks = picks;
  const byColor = cleanByColor(grade?.byColor);
  if (byColor) clean.byColor = byColor;
  if (number(grade?.vibrance, -1, 1)) clean.vibrance = number(grade.vibrance, -1, 1);
  if (validLutKey(grade?.lut?.key)) clean.lut = { key: grade.lut.key, name: String(grade.lut.name ?? 'LUT').slice(0, 80), strength: Number.isFinite(grade.lut.strength) ? number(grade.lut.strength, 0, 1) : 1 };
  return Object.keys(clean).length ? clean : undefined;
}

// A smooth curve through the points that never swings past them.
export function curveThrough(points) {
  const count = points.length;
  const slopes = points.slice(1).map(([x, y], index) => (y - points[index][1]) / (x - points[index][0]));
  const lean = points.map((_, index) => {
    if (index === 0) return slopes[0];
    if (index === count - 1) return slopes[count - 2];
    const [a, b] = [slopes[index - 1], slopes[index]];
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  });
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[count - 1][0]) return points[count - 1][1];
    const index = points.findIndex(([place]) => place > x) - 1;
    const [[x0, y0], [x1, y1]] = [points[index], points[index + 1]];
    const width = x1 - x0;
    const t = (x - x0) / width;
    const u = 1 - t;
    return between(y0 * (1 + 2 * t) * u * u + lean[index] * width * t * u * u + y1 * t * t * (3 - 2 * t) - lean[index + 1] * width * t * t * u, 0, 1);
  };
}

function toHsl(r, g, b) {
  const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  const light = (high + low) / 2;
  const range = high - low;
  if (range < 1e-6) return [0, 0, light];
  const hue = high === r ? (g - b) / range + (g < b ? 6 : 0) : high === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [hue * 60, range / (1 - Math.abs(2 * light - 1) || 1), light];
}

function fromHsl(hue, saturation, light) {
  const reach = saturation * Math.min(light, 1 - light);
  const channel = (offset) => {
    const place = (offset + hue / 30) % 12;
    return light - reach * Math.max(-1, Math.min(place - 3, 9 - place, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

// The color of a LUT ({ size, data }) at a point, mixed from the eight grid colors around it.
export function lookUp({ size, data }, r, g, b) {
  const place = [r, g, b].map((value) => between(value, 0, 1) * (size - 1));
  const base = place.map((value) => Math.min(size - 2, Math.floor(value)));
  const part = place.map((value, index) => value - base[index]);
  const result = [0, 0, 0];
  for (let corner = 0; corner < 8; corner++) {
    const step = [corner & 1, corner >> 1 & 1, corner >> 2];
    const weight = step.reduce((product, on, index) => product * (on ? part[index] : 1 - part[index]), 1);
    if (!weight) continue;
    const at = ((base[2] + step[2]) * size * size + (base[1] + step[1]) * size + base[0] + step[0]) * 3;
    for (let channel = 0; channel < 3; channel++) result[channel] += weight * data[at + channel];
  }
  return result;
}

// Everything in a grade as one grid of colors, red first.
export function bakeGrade(grade, lut) {
  const { curves = {}, wheels = {}, colors = {} } = grade;
  const main = curves.all && curveThrough(curves.all);
  const single = ['red', 'green', 'blue'].map((channel) => curves[channel] && curveThrough(curves[channel]));
  const pushes = Object.entries(wheels).map(([tone, { x, y, level }]) => {
    const [reach, angle] = [Math.hypot(x, y), Math.atan2(y, x)];
    return [tone, [0, 1, 2].map((channel) => 0.24 * reach * Math.cos(angle - channel * Math.PI * 2 / 3) + 0.26 * level)];
  });
  const hues = Object.entries(singleColors).map(([name, [, hue]]) => ({ place: hue, ...colors[name] }));
  const mixed = Object.keys(colors).length > 0;
  const normal = grade.log && logColor(grade.log);
  const data = new Float32Array(gradeSize ** 3 * 4);
  let at = 0;
  for (let blue = 0; blue < gradeSize; blue++) for (let green = 0; green < gradeSize; green++) for (let red = 0; red < gradeSize; red++) {
    let color = [red, green, blue].map((value) => value / (gradeSize - 1));
    if (normal) color = normal(color);
    if (pushes.length) {
      const tone = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
      const weights = { shadows: (1 - tone) ** 2 * Math.min(1, tone * 6 + 0.35), mids: 4 * tone * (1 - tone), highs: tone ** 2 * Math.min(1, (1 - tone) * 6 + 0.35) };
      for (const [name, push] of pushes) color = color.map((value, channel) => value + weights[name] * push[channel]);
      color = color.map((value) => between(value, 0, 1));
    }
    if (main) color = color.map(main);
    color = color.map((value, channel) => single[channel] ? single[channel](value) : value);
    if (mixed) {
      let [hue, saturation, light] = toHsl(...color);
      const after = hues.findIndex((entry) => entry.place > hue);
      const next = hues[after < 0 ? 0 : after];
      const last = hues.at((after < 0 ? 0 : after) - 1);
      const width = (next.place - last.place + 360) % 360;
      const part = ((hue - last.place + 360) % 360) / width;
      const near = part * part * (3 - 2 * part);
      const change = (key) => (last[key] ?? 0) * (1 - near) + (next[key] ?? 0) * near;
      // Greys have no color of their own, so they stay out of it.
      const force = Math.min(1, saturation * 4) * Math.min(1, 6 * Math.min(light, 1 - light));
      const [turn, more, lift] = [change('hue') * force, change('saturation') * force, change('light') * force];
      hue = (hue + turn * 45 + 360) % 360;
      saturation = between(saturation * (1 + more), 0, 1);
      light = between(light + lift * 0.3 * Math.min(1, saturation * 1.5 + 0.25), 0, 1);
      color = fromHsl(hue, saturation, light);
    }
    if (lut && grade.lut?.strength) {
      const seen = lookUp(lut, ...color);
      color = color.map((value, channel) => value + (seen[channel] - value) * grade.lut.strength);
    }
    data[at++] = between(color[0], 0, 1);
    data[at++] = between(color[1], 0, 1);
    data[at++] = between(color[2], 0, 1);
    data[at++] = 1;
  }
  return data;
}

// Reads a .cube file: a grid of colors, or one curve for each channel.
export function readCube(text) {
  let size = 0;
  let curve = 0;
  let [low, high] = [[0, 0, 0], [1, 1, 1]];
  let title = '';
  const values = [];
  for (const line of text.split(/\r?\n/)) {
    const words = line.trim().split(/\s+/);
    if (!words[0] || words[0].startsWith('#')) continue;
    if (words[0] === 'TITLE') title = line.slice(line.indexOf('TITLE') + 5).trim().replace(/^"|"$/g, '');
    else if (words[0] === 'LUT_3D_SIZE') size = Number(words[1]);
    else if (words[0] === 'LUT_1D_SIZE') curve = Number(words[1]);
    else if (words[0] === 'DOMAIN_MIN') low = words.slice(1, 4).map(Number);
    else if (words[0] === 'DOMAIN_MAX') high = words.slice(1, 4).map(Number);
    else if (words[0] === 'LUT_3D_INPUT_RANGE' || words[0] === 'LUT_1D_INPUT_RANGE') [low, high] = [1, 2].map((at) => Array(3).fill(Number(words[at])));
    else if (/^[-+.\d]/.test(words[0]) && words.length >= 3) values.push(Number(words[0]), Number(words[1]), Number(words[2]));
  }
  const wrong = () => { throw new Error('This LUT file cannot be read. Cutroom reads .cube files.'); };
  if (!values.length || !values.every(Number.isFinite) || ![...low, ...high].every(Number.isFinite) || low.some((value, index) => high[index] <= value)) wrong();
  const known = size ? { size, data: Float32Array.from(values) } : { curve, data: Float32Array.from(values) };
  if (size ? !Number.isInteger(size) || size < 2 || size > 129 || values.length !== size ** 3 * 3 : !Number.isInteger(curve) || curve < 2 || curve > 65536 || values.length !== curve * 3) wrong();
  const plain = size && low.every((value) => value === 0) && high.every((value) => value === 1) && size <= 65;
  if (plain) return { title, ...known };
  // Everything else is brought to one ordinary grid.
  const target = 33;
  const data = new Float32Array(target ** 3 * 3);
  let at = 0;
  for (let blue = 0; blue < target; blue++) for (let green = 0; green < target; green++) for (let red = 0; red < target; red++) {
    const place = [red, green, blue].map((value, index) => (value / (target - 1) - low[index]) / (high[index] - low[index]));
    const color = size ? lookUp(known, ...place) : place.map((value, channel) => {
      const spot = between(value, 0, 1) * (curve - 1);
      const base = Math.min(curve - 2, Math.floor(spot));
      return known.data[base * 3 + channel] * (1 - spot + base) + known.data[(base + 1) * 3 + channel] * (spot - base);
    });
    for (const value of color) data[at++] = value;
  }
  return { title, size: target, data };
}

export function writeCube({ title, size, data }) {
  const lines = [`TITLE "${title.replace(/["\r\n]/g, ' ')}"`, `LUT_3D_SIZE ${size}`];
  for (let at = 0; at < data.length; at += 3) lines.push(`${data[at].toFixed(6)} ${data[at + 1].toFixed(6)} ${data[at + 2].toFixed(6)}`);
  return `${lines.join('\n')}\n`;
}

// A grid that gives one picture the colors of another. Both are lists of red, green and blue from 0 to 1.
// Light and the two color directions are matched on their own: the light along its whole range, the colors by middle and spread.
export function matchGrid(from, to, size = 17) {
  const split = ([r, g, b]) => [0.299 * r + 0.587 * g + 0.114 * b, r - g, (r + g) / 2 - b];
  const join = ([light, warm, cool]) => {
    const green = light - 0.299 * warm + 0.114 * (cool - warm / 2);
    return [green + warm, green, green + warm / 2 - cool];
  };
  const measure = (pixels) => {
    const parts = [[], [], []];
    for (let at = 0; at < pixels.length; at += 3) split([pixels[at], pixels[at + 1], pixels[at + 2]]).forEach((value, index) => parts[index].push(value));
    const light = parts[0].sort((a, b) => a - b);
    const spread = parts.map((values) => {
      const middle = values.reduce((sum, value) => sum + value, 0) / values.length;
      return [middle, Math.sqrt(values.reduce((sum, value) => sum + (value - middle) ** 2, 0) / values.length)];
    });
    return { steps: [0.02, 0.1, 0.25, 0.5, 0.75, 0.9, 0.98].map((part) => light[Math.floor(part * (light.length - 1))]), spread };
  };
  const [mine, goal] = [measure(from), measure(to)];
  // The light follows the other picture most of the way. All the way looks forced when the two show different things.
  const points = [[0, 0]];
  mine.steps.forEach((place, index) => {
    const value = between(place + (goal.steps[index] - place) * 0.8, 0, 1);
    if (place > points.at(-1)[0] + 0.02 && place < 0.98) points.push([place, Math.max(points.at(-1)[1], value)]);
  });
  points.push([1, Math.max(points.at(-1)[1], 1)]);
  const tone = curveThrough(points);
  const data = new Float32Array(size ** 3 * 3);
  let at = 0;
  for (let blue = 0; blue < size; blue++) for (let green = 0; green < size; green++) for (let red = 0; red < size; red++) {
    const parts = split([red, green, blue].map((value) => value / (size - 1)));
    const light = tone(parts[0]);
    // Black and white stay without color.
    const keep = Math.min(1, 5 * Math.min(light, 1 - light) + 0.15);
    const colors = [1, 2].map((index) => {
      const [[middle, wide], [aim, broad]] = [mine.spread[index], goal.spread[index]];
      const grown = between(broad / (wide || 1), 0.6, 1.7);
      return parts[index] + ((aim - middle) * keep + (parts[index] - middle) * (grown - 1)) * 0.85;
    });
    for (const value of join([light, ...colors])) data[at++] = between(value, 0, 1);
  }
  return { size, data };
}
