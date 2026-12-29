// What a text can have besides its style: an own shadow, a glow, a gradient, a bend, and parts that move one after another.
// Sizes are in parts of the font size, so a look is the same at every size of the picture.
const bounded = (value, low, high, usual) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : usual;
const rounded = (value, digits = 3) => Number(value.toFixed(digits));
export const hexColor = (value) => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value) ? value.toLowerCase() : undefined;

export const textAligns = Object.freeze({ left: 'Left', center: 'Center', right: 'Right' });
export const lineLimits = Object.freeze([0.6, 3]);
export const wrapLimits = Object.freeze([10, 100]);
export const usualShadow = Object.freeze({ color: '#000000', distance: 0.08, angle: 45, softness: 0.12, strength: 0.7 });
export const usualGlow = Object.freeze({ color: '#ffd83d', size: 0.3 });
export const usualGradient = Object.freeze({ colors: Object.freeze(['#ff3d81', '#ffb02e']), angle: 90 });
const turn = (value, usual) => ((Math.round(bounded(value, -720, 720, usual)) % 360) + 360) % 360;

// `angle` is where the shadow falls: 0 is right, 90 is down.
export function cleanShadow(shadow) {
  if (!shadow || typeof shadow !== 'object') return;
  return { color: hexColor(shadow.color) ?? usualShadow.color, distance: rounded(bounded(shadow.distance, 0, 1, usualShadow.distance)), angle: turn(shadow.angle, usualShadow.angle),
    softness: rounded(bounded(shadow.softness, 0, 1, usualShadow.softness)), strength: rounded(bounded(shadow.strength, 0, 1, usualShadow.strength)) };
}
export function cleanGlow(glow) {
  if (!glow || typeof glow !== 'object') return;
  const size = bounded(glow.size, 0, 1.5, usualGlow.size);
  return size ? { color: hexColor(glow.color) ?? usualGlow.color, size: rounded(size) } : undefined;
}
// `angle` as in CSS: 0 goes up, 90 to the right, 180 down.
export function cleanGradient(gradient) {
  const colors = Array.isArray(gradient?.colors) ? gradient.colors.map(hexColor).filter(Boolean).slice(0, 3) : [];
  return colors.length > 1 ? { colors, angle: turn(gradient.angle, usualGradient.angle) } : undefined;
}

// How the parts of a text come, go or repeat. Without `by` the whole text moves and only `time` counts.
export const partKinds = Object.freeze({ letter: 'By letter', word: 'By word', line: 'By line' });
export const partOrders = Object.freeze({ start: 'From the start', end: 'From the end', middle: 'From the middle', mixed: 'Mixed' });
export const usualParts = Object.freeze({ time: 0.9, overlap: 0.6 });
export const partTimes = Object.freeze([0.1, 10]);
export function cleanParts(parts, timed = true) {
  if (!parts || typeof parts !== 'object') return;
  // `all` keeps a text whole when its movement would divide it.
  if (parts.by === 'all') { const own = timed ? bounded(parts.time, ...partTimes) : undefined; return { by: 'all', ...(own !== undefined && { time: rounded(own) }) }; }
  const by = Object.hasOwn(partKinds, parts.by ?? '') ? parts.by : undefined;
  const time = timed ? bounded(parts.time, ...partTimes, by && usualParts.time) : undefined;
  if (!by && time === undefined) return;
  return { ...(by && { by }), ...(time !== undefined && { time: rounded(time) }), ...(by && { overlap: rounded(bounded(parts.overlap, 0, 0.95, usualParts.overlap)) }),
    ...(by && parts.order !== 'start' && Object.hasOwn(partOrders, parts.order ?? '') && { order: parts.order }) };
}

export const curveLimits = Object.freeze([-100, 100]);
export const cleanCurveOf = (value) => Math.round(bounded(value, ...curveLimits, 0)) || undefined;

// The new parts of a look, cleaned. What has its usual value is left out.
export function cleanTextLooks(look) {
  const line = bounded(look?.line, ...lineLimits);
  const entries = { shadow: cleanShadow(look?.shadow), glow: cleanGlow(look?.glow), gradient: cleanGradient(look?.gradient),
    align: Object.hasOwn(textAligns, look?.align ?? '') ? look.align : undefined, line: line && rounded(line, 2), curve: cleanCurveOf(look?.curve),
    inParts: cleanParts(look?.inParts), outParts: cleanParts(look?.outParts), loopParts: cleanParts(look?.loopParts, false) };
  return Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined));
}

// A text with one of these is drawn in layers instead of as one plain text.
export const isLayered = (look) => Boolean(look.shadow || look.glow || look.gradient || look.curve);

const withAlpha = (color, strength) => color + Math.round(255 * strength).toString(16).padStart(2, '0');

// Everything behind the letters, one after another: each entry [x, y, softness, color] is a shadow of all before it, in font sizes.
// As shadows of the finished text they never lie on the letter or the line beside them.
export function shadesOf(style, look) {
  const outline = look.outline ?? style.outline;
  const shades = [];
  const named = { outline, color: look.color };
  if (style.rich) for (const [x, y, blur, color] of style.shades ?? []) shades.push([x, y, blur, named[color] ?? color]);
  else if (style.hollow && !look.gradient) { /* Only the outline is drawn, so a shadow of the style would fill the letters. */ }
  else if (style.glow) for (const blur of [0.02, 0.06, 0.15, 0.3]) shades.push([0, 0, blur, outline]);
  else if (style.layers) {
    let last = [0, 0];
    for (const [x, y, blur, color] of style.layers) {
      // A layer that goes on in the same direction starts from the one before it.
      const on = x * last[0] > 0 && y * last[1] >= 0;
      shades.push([rounded(on ? x - last[0] : x), rounded(on ? y - last[1] : y), blur / 2, color === 'outline' ? outline : color]);
      last = [x, y];
    }
  } else {
    if (style.gradient && look.stroke === undefined) shades.push([0.025, 0, 0, outline], [-0.025, 0, 0, outline], [0, 0.03, 0, outline]);
    if (!look.shadow) shades.push(style.gradient ? [0, 0.05, 0.1, '#0f1214b8'] : [0, style.shadow, (style.blur ?? style.shadow) / 2, '#0f1214b8']);
  }
  if (look.shadow?.strength) {
    const { distance, angle, softness, strength, color } = look.shadow;
    shades.push([rounded(Math.cos(angle * Math.PI / 180) * distance), rounded(Math.sin(angle * Math.PI / 180) * distance), softness / 2, withAlpha(color, strength)]);
  }
  if (look.glow) shades.push([0, 0, look.glow.size * 0.18, look.glow.color], [0, 0, look.glow.size * 0.5, look.glow.color]);
  return shades.filter(([x, y, blur]) => x || y || blur);
}
export const shadeFilter = (shades, size = 1, unit = 'em') => shades.map(([x, y, blur, color]) => `drop-shadow(${rounded(x * size, 4)}${unit} ${rounded(y * size, 4)}${unit} ${rounded(blur * size, 4)}${unit} ${color})`).join(' ');
// How far all of them reach outside the letters.
export const shadeReach = (shades) => shades.reduce((sum, [x, y, blur]) => sum + Math.max(Math.abs(x), Math.abs(y)) + blur * 3, 0);

// The letters fill only the middle of their line, so a gradient that goes up or down has to start and end there.
export function gradientFill({ gradient }, style) {
  if (!gradient) return style.gradient.includes('gradient(') ? style.gradient : `linear-gradient(${style.gradient})`;
  const { colors, angle } = gradient;
  const edge = Math.round(24 * Math.abs(Math.cos(angle * Math.PI / 180)));
  return `linear-gradient(${angle}deg, ${colors.map((color, index) => `${color} ${edge + (100 - 2 * edge) * index / (colors.length - 1)}%`).join(', ')})`;
}
