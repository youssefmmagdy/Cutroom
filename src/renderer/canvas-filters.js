// Color and tone as canvas filters. Canvas filters can only reach a channel mix or a tone curve through an SVG filter in the document.
import { colorMatrix } from './project-model.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
let colorFilterHost;
const colorFilterIds = new Map();
let filterCount = 0;

export function svgFilter(key, build) {
  if (!colorFilterIds.has(key)) {
    if (!colorFilterHost) {
      colorFilterHost = document.createElementNS(svgNamespace, 'svg');
      colorFilterHost.setAttribute('aria-hidden', 'true');
      colorFilterHost.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      document.body.append(colorFilterHost);
    }
    // Animated colors make new filters all the time. The oldest ones go.
    if (colorFilterIds.size >= 400) {
      for (const [old, id] of [...colorFilterIds].slice(0, 200)) { document.getElementById(id)?.remove(); colorFilterIds.delete(old); }
    }
    const id = `clip-color-${filterCount++}`;
    const filter = document.createElementNS(svgNamespace, 'filter');
    filter.id = id;
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    filter.append(build((name, attributes) => {
      const node = document.createElementNS(svgNamespace, name);
      for (const [attribute, value] of Object.entries(attributes)) node.setAttribute(attribute, value);
      return node;
    }));
    colorFilterHost.append(filter);
    colorFilterIds.set(key, id);
  }
  // What is in use stays the newest.
  const id = colorFilterIds.get(key);
  colorFilterIds.delete(key);
  colorFilterIds.set(key, id);
  return `url(#${id})`;
}

function colorFilterUrl(color) {
  const values = colorMatrix(color).map((row) => [...row, 0, 0].join(' ')).concat('0 0 0 1 0').join(' ');
  return svgFilter(values, (node) => node('feColorMatrix', { type: 'matrix', values }));
}

function lightFilterUrl(light) {
  return svgFilter(`light ${light}`, (node) => {
    const transfer = node('feComponentTransfer', {});
    for (const channel of ['R', 'G', 'B'])
      transfer.append(node(`feFunc${channel}`, { type: 'gamma', amplitude: 1, exponent: 1 / light, offset: 0 }));
    return transfer;
  });
}

// Lifts or lowers the dark and the light tones on their own. `fade` turns black into grey.
function toneFilterUrl({ highlights, shadows, fade }) {
  return svgFilter(`tone ${highlights} ${shadows} ${fade}`, (node) => {
    const curve = Array.from({ length: 33 }, (_, index) => {
      const x = index / 32;
      const y = x + 1.1 * shadows * x * (1 - x) ** 3 + 1.1 * highlights * x ** 3 * (1 - x);
      return (0.17 * fade + y * (1 - 0.24 * fade)).toFixed(4);
    }).join(' ');
    const transfer = node('feComponentTransfer', {});
    for (const channel of ['R', 'G', 'B']) transfer.append(node(`feFunc${channel}`, { type: 'table', tableValues: curve }));
    return transfer;
  });
}

// Adds what a soft copy of the picture lacks. The radius follows the canvas, so every export size looks the same.
// A preview that is drawn smaller for a while, `part` of its size, would need a radius too small to blur. It takes the smallest one, with
// as much force as was measured to look the same in scripts/check-quality.cjs.
function sharpenFilterUrl(amount, height, part) {
  const wanted = Math.max(0.5, height / part * 0.0014) * part;
  const radius = Math.max(0.5, wanted).toFixed(2);
  const force = 1.6 * amount * (part < 1 ? Math.min(1, wanted / 0.36) : 1);
  return svgFilter(`sharpen ${amount} ${radius} ${force}`, (node) => {
    const group = document.createDocumentFragment();
    group.append(node('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: radius, result: 'soft' }),
      node('feComposite', { in: 'SourceGraphic', in2: 'soft', operator: 'arithmetic', k1: 0, k2: 1 + force, k3: -force, k4: 0, result: 'sharp' }),
      node('feComposite', { in: 'sharp', in2: 'SourceAlpha', operator: 'in' }));
    return group;
  });
}

// One color pass as CSS filter functions. `light` lifts or lowers the middle tones and leaves black and white alone.
export function colorFilterCss(color, height = 1080, part = 1) {
  const { brightness, contrast, saturation, warmth, light = 1, matrix, tint = 0, highlights = 0, shadows = 0, fade = 0, sharpen = 0 } = color;
  const mix = warmth !== 0 || tint !== 0 || matrix ? colorFilterUrl(color) : saturation !== 1 ? `saturate(${saturation})` : '';
  return [mix, `contrast(${contrast}) brightness(${brightness})`, light === 1 ? '' : lightFilterUrl(light),
    highlights || shadows || fade ? toneFilterUrl({ highlights, shadows, fade }) : '', sharpen ? sharpenFilterUrl(sharpen, height, part) : ''].filter(Boolean).join(' ');
}

export const channelOnly = (row) => svgFilter(`channel ${row}`, (node) => node('feColorMatrix', { type: 'matrix',
  values: [0, 1, 2].map((index) => [0, 1, 2].map((other) => Number(index === row && other === row)).concat(0, 0).join(' ')).concat('0 0 0 1 0').join(' ') }));

export const posterFilter = (steps) => svgFilter(`poster ${steps}`, (node) => {
  const transfer = node('feComponentTransfer', {});
  const tableValues = Array.from({ length: steps }, (_, step) => step / (steps - 1)).join(' ');
  for (const channel of ['R', 'G', 'B']) transfer.append(node(`feFunc${channel}`, { type: 'discrete', tableValues }));
  return transfer;
});

// Greys become a run of colors, from the darkest to the lightest.
export const duotoneFilter = (colors) => svgFilter(`duotone ${colors}`, (node) => {
  const group = document.createDocumentFragment();
  const transfer = node('feComponentTransfer', {});
  for (const [index, channel] of ['R', 'G', 'B'].entries()) transfer.append(node(`feFunc${channel}`, { type: 'table', tableValues: colors.map((color) => color[index]).join(' ') }));
  group.append(node('feColorMatrix', { type: 'matrix', values: `${'0.213 0.715 0.072 0 0 '.repeat(3)}0 0 0 1 0` }), transfer);
  return group;
});
