export const defaultCaptionStyle = 'classic';
export const defaultCaptionLayout = Object.freeze({ scale: 100, x: 50, y: 93, alignment: 2 });
export const captionLayoutLimits = Object.freeze({ scale: [30, 400], x: [4, 96], y: [3, 97] });
export const reelFont = 'Noto Sans Arabic';
export const captionFonts = Object.freeze(['Segoe UI', reelFont, 'Arial', 'Calibri', 'Georgia', 'Tahoma', 'Consolas']);

export const captionPositions = Object.freeze([
  { alignment: 7, label: 'Top left', x: 10, y: 10 },
  { alignment: 8, label: 'Top center', x: 50, y: 10 },
  { alignment: 9, label: 'Top right', x: 90, y: 10 },
  { alignment: 4, label: 'Middle left', x: 10, y: 50 },
  { alignment: 5, label: 'Center', x: 50, y: 50 },
  { alignment: 6, label: 'Middle right', x: 90, y: 50 },
  { alignment: 1, label: 'Bottom left', x: 10, y: 93 },
  { alignment: 2, label: 'Bottom center', x: 50, y: 93 },
  { alignment: 3, label: 'Bottom right', x: 90, y: 93 }
]);

export const captionStyles = {
  classic: { label: 'Classic', size: 0.052, color: '#ffffff', outline: '#0f1214', stroke: 0.07, shadow: 0.045, bold: true },
  boxed: { label: 'Boxed', size: 0.052, color: '#ffffff', outline: '#0f1214', stroke: 0, shadow: 0, bold: true,
    box: { color: '#121722', opacity: 0.88, padding: 0.19 } },
  gold: { label: 'Gold', size: 0.068, color: '#ffd866', outline: '#171009', stroke: 0.09, shadow: 0.06, bold: true },
  minimal: { label: 'Minimal', size: 0.043, color: '#e6f1fb', outline: '#111820', stroke: 0.035, shadow: 0.025, bold: false },
  reel: { label: 'Reel', font: reelFont, size: 0.0667, color: '#ffffff', accent: '#ffc83d', outline: '#120e18', stroke: 0.09,
    shadow: 0.083, blur: 0.33, bold: true, weight: 800, accentWeight: 900, lineHeight: 1.35, animation: 'pop' },
  card: { label: 'Card', font: reelFont, size: 0.0611, color: '#17131f', outline: '#ffffff', stroke: 0, shadow: 0, bold: true,
    weight: 900, lineHeight: 1.45, box: { color: '#ffffff', opacity: 1, padding: 0.55, radius: 0.42, whole: true } },
  bubble: { label: 'Chat bubble', font: reelFont, size: 0.0444, color: '#1f1d24', outline: '#ffffff', stroke: 0, shadow: 0, bold: true,
    weight: 600, lineHeight: 1.4, animation: 'pop', box: { color: '#ffffff', opacity: 1, padding: 0.62, radius: 0.62, whole: true } },
  plain: { label: 'Plain', font: reelFont, size: 0.0611, color: '#ffffff', outline: '#120e18', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.35 },
  tag: { label: 'Name tag', font: reelFont, size: 0.0352, color: '#ffffff', outline: '#18141f', stroke: 0, shadow: 0, bold: true,
    weight: 700, lineHeight: 1.4, box: { color: '#181420', opacity: 0.86, padding: 0.72, radius: 0.58, whole: true } }
};

export const captionAnimations = Object.freeze({
  none: 'None', pop: 'Pop', fade: 'Fade', slide: 'Slide up', words: 'Word by word'
});
// How a text leaves. Without one it is simply gone at its end.
export const captionExits = Object.freeze({ none: 'None', fade: 'Fade', pop: 'Shrink', slide: 'Slide down' });
export const strokeLimit = 0.3;

export const titlePresets = Object.freeze({
  hook: { label: 'Hook', text: 'Your headline', appearance: { style: 'classic', layout: { scale: 150, x: 50, y: 28, alignment: 5 } } },
  lower: { label: 'Lower Third', text: 'Name or location', appearance: { style: 'boxed', layout: { scale: 85, x: 10, y: 78, alignment: 4 } } },
  headline: { label: 'White card', text: 'Your headline', appearance: { style: 'card', layout: { scale: 100, x: 50, y: 18, alignment: 5 } } },
  name: { label: 'Name tag', text: 'Name', appearance: { style: 'tag', layout: { scale: 100, x: 50, y: 61, alignment: 5 } } },
  bubble: { label: 'Chat bubble', text: 'Message', appearance: { style: 'bubble', layout: { scale: 100, x: 90, y: 64, alignment: 6 } } },
  reel: { label: 'Reel text', text: 'First line\nSecond line', appearance: { style: 'reel', layout: { scale: 100, x: 50, y: 64, alignment: 8 } } },
  end: { label: 'End Card', text: 'Thanks for watching', appearance: { style: 'gold', layout: { scale: 125, x: 50, y: 50, alignment: 5 } } }
});

export function normalizeCaptionStyle(id) {
  return typeof id === 'string' && Object.hasOwn(captionStyles, id) ? id : defaultCaptionStyle;
}

export function normalizeCaptionLayout(layout) {
  const result = { ...defaultCaptionLayout };
  for (const [key, [min, max]] of Object.entries(captionLayoutLimits)) {
    const value = layout?.[key];
    if (Number.isFinite(value)) result[key] = Math.round(Math.max(min, Math.min(max, value)));
  }
  if (Number.isInteger(layout?.alignment) && layout.alignment >= 1 && layout.alignment <= 9) result.alignment = layout.alignment;
  return result;
}

const hexColor = (value) => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value) ? value.toLowerCase() : undefined;

export function normalizeCaptionAppearance(appearance) {
  const style = normalizeCaptionStyle(appearance?.style);
  const preset = captionStyles[style];
  // `accent` colors every line after the first; null turns off the style's own accent.
  const accent = appearance?.accent === null ? null : hexColor(appearance?.accent) ?? preset.accent ?? null;
  const animation = Object.hasOwn(captionAnimations, appearance?.animation ?? '') ? appearance.animation : preset.animation ?? 'none';
  const bounded = (value, low, high) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : undefined;
  const stroke = bounded(appearance?.stroke, 0, strokeLimit);
  const accentScale = bounded(appearance?.accentScale, 50, 300);
  const outline = hexColor(appearance?.outline);
  const box = preset.box && hexColor(appearance?.box);
  return { style, layout: normalizeCaptionLayout(appearance?.layout),
    font: captionFonts.includes(appearance?.font) ? appearance.font : preset.font ?? captionFonts[0],
    color: hexColor(appearance?.color) ?? preset.color,
    bold: typeof appearance?.bold === 'boolean' ? appearance.bold : preset.bold,
    italic: appearance?.italic === true, accent, animation,
    ...(appearance?.exit !== 'none' && Object.hasOwn(captionExits, appearance?.exit ?? '') && { exit: appearance.exit }),
    ...(stroke !== undefined && stroke !== preset.stroke && { stroke }),
    ...(outline && outline !== preset.outline && { outline }),
    ...(box && box !== preset.box.color && { box }),
    ...(accentScale !== undefined && accentScale !== 100 && { accentScale: Math.round(accentScale) }),
    ...(appearance?.highlight === true && { highlight: true }) };
}

// Roughly the part of the picture a caption covers, in percent. `aspect` is the canvas width over its height.
function captionBox(text, appearance, aspect) {
  const { left, right, vertical } = captionPlacement(appearance.layout);
  const size = captionStyles[appearance.style].size * appearance.layout.scale * Math.min(1, 1 / aspect);
  const letters = Math.max(1, (100 - left - right) / (size * 0.5));
  const lines = text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / letters)), 0);
  const height = lines * size * aspect * (captionStyles[appearance.style].lineHeight ?? 1.2);
  const top = appearance.layout.y - { top: 0, middle: height / 2, bottom: height }[vertical];
  return { left, right: 100 - right, top, bottom: top + height };
}

const boxesTouch = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const sameTime = (a, b) => a.start < b.end - 0.002 && b.start < a.end - 0.002;

// Whether two captions are on screen together and cover each other.
export function captionsCollide(a, b, defaults, aspect) {
  return sameTime(a, b) && boxesTouch(captionBox(a.text, a.appearance ?? defaults, aspect), captionBox(b.text, b.appearance ?? defaults, aspect));
}

// Moves a caption up, or down when there is no room above, until it covers none of the captions shown at the same time.
export function clearCaption(cue, captions, defaults, aspect) {
  const look = cue.appearance ?? defaults;
  const taken = captions.filter((other) => other.id !== cue.id && sameTime(cue, other))
    .map((other) => captionBox(other.text, other.appearance ?? defaults, aspect));
  for (const up of [true, false]) {
    let { y } = look.layout;
    for (let step = 0; step <= taken.length; step++) {
      const box = captionBox(cue.text, { ...look, layout: { ...look.layout, y } }, aspect);
      if (step && (box.top < 0 || box.bottom > 100)) break;
      const hits = taken.filter((other) => boxesTouch(box, other));
      if (!hits.length) return y === look.layout.y ? cue : { ...cue, appearance: normalizeCaptionAppearance({ ...look, layout: { ...look.layout, y } }) };
      y = up ? Math.floor(y + Math.min(...hits.map(({ top }) => top)) - box.bottom - 1)
        : Math.ceil(y + Math.max(...hits.map(({ bottom }) => bottom)) - box.top + 1);
    }
  }
  return cue;
}

// Gives the track defaults and every caption the parts of a look that differ between `previous` and `next`, or all of it
// without `previous`. Captions shown together stay apart; the one with the id `keep` stays exactly where it was put.
export function styleEveryCaption(project, previous, next, aspect, keep) {
  const whole = !previous || previous.style !== next.style;
  const keys = [...new Set([...Object.keys(previous ?? {}), ...Object.keys(next)])]
    .filter((key) => key !== 'layout' && (whole || previous[key] !== next[key]));
  const places = Object.keys(next.layout).filter((key) => !previous || previous.layout[key] !== next.layout[key]);
  const change = (look) => normalizeCaptionAppearance({ ...(whole ? {} : look), ...Object.fromEntries(keys.map((key) => [key, next[key]])),
    layout: { ...look.layout, ...Object.fromEntries(places.map((key) => [key, next.layout[key]])) } });
  const defaults = change(projectCaptionAppearance(project));
  const plain = JSON.stringify(defaults);
  let captions = project.captions.map(({ appearance, ...cue }) => {
    const own = appearance && change(normalizeCaptionAppearance(appearance));
    return own && JSON.stringify(own) !== plain ? { ...cue, appearance: own } : cue;
  });
  if (places.length) {
    const kept = captions.find(({ id }) => id === keep);
    let shown = [];
    captions = captions.map((cue) => {
      shown = shown.filter((other) => other === kept || other.end > cue.start);
      const placed = cue === kept ? cue : clearCaption(cue, kept ? [kept, ...shown] : shown, defaults, aspect);
      if (placed !== kept) shown.push(placed);
      return placed;
    });
  }
  return { ...project, captions, captionStyle: defaults.style, captionLayout: defaults.layout, captionAppearance: defaults };
}

export const textEntrance = 0.13;
export const textLeave = 0.2;
const easeOut = (progress) => 1 - (1 - Math.min(1, Math.max(0, progress))) ** 3;

// Where a caption or title stands `elapsed` seconds after it starts. The preview draws this and the export
// draws this, so equal states always give the same picture.
export function textState(item, appearance, elapsed) {
  const { text, words = [] } = item;
  const { animation } = appearance;
  const accentFrom = text.indexOf('\n') < 0 ? text.length : text.indexOf('\n') + 1;
  let shown = text.length;
  if (item.reveal && elapsed < item.reveal - 0.000001) shown = accentFrom;
  if (animation === 'words') {
    const spoken = [...text.matchAll(/\S+/g)];
    const spread = Math.min(0.28, (item.end - item.start) * 0.7 / Math.max(1, spoken.length));
    const visible = spoken.filter((match, index) => {
      const timed = words.find(({ from, to }) => from < match.index + match[0].length && to > match.index);
      return elapsed >= (timed ? timed.start : index * spread) - 0.000001;
    }).at(-1);
    shown = Math.min(shown, visible ? visible.index + visible[0].length : 0);
  }
  const lit = appearance.highlight ? words.find(({ start, end }) => elapsed >= start && elapsed < end) : undefined;
  // One frame of head start, so the first frame of a caption is never empty.
  const entering = ['pop', 'fade', 'slide'].includes(animation) ? easeOut((elapsed + 1 / 30) / textEntrance) : 1;
  const leaving = appearance.exit ? easeOut((item.end - item.start - elapsed) / textLeave) : 1;
  if (leaving < Math.min(1, entering)) return { shown, accentFrom, lit, entering: leaving, animation: appearance.exit };
  return { shown, accentFrom, lit, entering, animation };
}

// How far an entering text is from its resting place: a scale around its middle and a drop in font sizes.
export const textMotion = (animation, entering) => ({
  scale: animation === 'pop' ? 0.82 + 0.18 * entering : 1,
  shift: animation === 'slide' ? (1 - entering) * 0.7 : 0
});

// The text cut where its look changes: accent line, highlighted word, or still hidden.
export function textRuns(text, { shown, accentFrom, lit }) {
  const cuts = [...new Set([0, text.length, shown, accentFrom, ...(lit ? [lit.from, lit.to] : [])])]
    .filter((cut) => cut >= 0 && cut <= text.length).sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, index) => ({ from, to: cuts[index + 1],
    hidden: from >= shown, accent: from >= accentFrom, lit: Boolean(lit && from >= lit.from && from < lit.to) }));
}

export const captionHighlight = (color) => color === '#ffd866' ? '#ffffff' : '#ffd866';

export function captionWords(cue) {
  if (!Array.isArray(cue.words) || cue.words.length > cue.text.length) return [];
  const duration = cue.end - cue.start;
  let lastIndex = 0;
  let lastTime = 0;
  const words = [];
  for (const word of cue.words) {
    if (!word || !Number.isInteger(word.from) || !Number.isInteger(word.to) || word.from < lastIndex ||
        word.to <= word.from || word.to > cue.text.length || !Number.isFinite(word.start) || !Number.isFinite(word.end) ||
        word.start < lastTime - 0.000001 || word.end <= word.start || word.end > duration + 0.000001) continue;
    words.push({ from: word.from, to: word.to, start: word.start, end: word.end });
    lastIndex = word.to;
    lastTime = word.end;
  }
  return words;
}

export function projectCaptionAppearance(project) {
  return normalizeCaptionAppearance(project.captionAppearance ?? { style: project.captionStyle, layout: project.captionLayout });
}

export function captionPlacement({ x, alignment }) {
  const horizontal = ['left', 'center', 'right'][(alignment - 1) % 3];
  const vertical = ['bottom', 'middle', 'top'][Math.floor((alignment - 1) / 3)];
  const halfWidth = Math.max(4, Math.min(42, x - 4, 96 - x));
  const left = horizontal === 'left' ? x : horizontal === 'right' ? Math.max(4, x - 84) : x - halfWidth;
  const right = horizontal === 'right' ? 100 - x : horizontal === 'left' ? 100 - Math.min(96, x + 84) : 100 - x - halfWidth;
  return { left, right, horizontal, vertical };
}
