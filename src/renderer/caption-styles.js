export const defaultCaptionStyle = 'classic';
export const defaultCaptionLayout = Object.freeze({ scale: 100, x: 50, y: 93, alignment: 2 });
export const captionLayoutLimits = Object.freeze({ scale: [50, 200], x: [10, 90], y: [8, 97] });
export const captionFonts = Object.freeze(['Segoe UI', 'Arial', 'Calibri', 'Georgia', 'Tahoma', 'Consolas']);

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
  minimal: { label: 'Minimal', size: 0.043, color: '#e6f1fb', outline: '#111820', stroke: 0.035, shadow: 0.025, bold: false }
};

export const titlePresets = Object.freeze({
  hook: { label: 'Hook', text: 'Your headline', appearance: { style: 'classic', layout: { scale: 150, x: 50, y: 28, alignment: 5 } } },
  lower: { label: 'Lower Third', text: 'Name or location', appearance: { style: 'boxed', layout: { scale: 85, x: 10, y: 78, alignment: 4 } } },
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

export function normalizeCaptionAppearance(appearance) {
  const style = normalizeCaptionStyle(appearance?.style);
  const preset = captionStyles[style];
  return { style, layout: normalizeCaptionLayout(appearance?.layout),
    font: captionFonts.includes(appearance?.font) ? appearance.font : captionFonts[0],
    color: typeof appearance?.color === 'string' && /^#[a-f\d]{6}$/i.test(appearance.color) ? appearance.color.toLowerCase() : preset.color,
    bold: typeof appearance?.bold === 'boolean' ? appearance.bold : preset.bold,
    italic: appearance?.italic === true,
    ...(appearance?.highlight === true && { highlight: true }) };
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
  const halfWidth = Math.min(42, x - 4, 96 - x);
  const left = horizontal === 'left' ? x : horizontal === 'right' ? Math.max(4, x - 84) : x - halfWidth;
  const right = horizontal === 'right' ? 100 - x : horizontal === 'left' ? 100 - Math.min(96, x + 84) : 100 - x - halfWidth;
  return { left, right, horizontal, vertical };
}
