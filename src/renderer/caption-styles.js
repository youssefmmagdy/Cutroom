import { clipLoops, loopLimits } from './preset-library.js';
import { cleanLoop, clipMotion, landing } from './project-model.js';
import { loopGroups, moreLoops } from './clip-movement.js';
import { countedText } from './counting.js';
import { cleanKeyWords, keyRanges, placesOf, shareTime } from './words.js';
import { styleGroups, textEffects } from './text-effects.js';
import { moreBubbles } from './text-bubbles.js';
import { cleanTextLooks, partKinds, wrapLimits } from './text-looks.js';
import { changedText, partsIn, textLoops, textMoves } from './text-moves.js';
import { besideSecond, cleanSecondLook, usualSecond } from './caption-second.js';
import { cleanLines, lineAt, stackLines } from './caption-lines.js';

export const defaultCaptionStyle = 'classic';
export const defaultCaptionLayout = Object.freeze({ scale: 100, x: 50, y: 93, alignment: 2 });
export const captionLayoutLimits = Object.freeze({ scale: [30, 400], x: [4, 96], y: [3, 97] });
// Texts and stickers of their own can be made much bigger and smaller than captions.
export const textSizeLimits = Object.freeze([10, 1200]);
export const reelFont = 'Noto Sans Arabic';
export const captionFonts = Object.freeze(['Segoe UI', reelFont, 'Arial', 'Calibri', 'Georgia', 'Tahoma', 'Consolas']);

// Any font of this computer can be used. The names above come first in the lists and are always there.
export const installedFonts = new Set(captionFonts);
export const validFont = (name) => typeof name === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} ._&'()+-]{0,59}$/u.test(name);
export function registerFonts(names) { for (const name of names) if (validFont(name)) installedFonts.add(name); }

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

// Besides the plain parts, a style can have a `gradient` for its letters, a `glow` in its outline color, `layers` of hard
// shadows ([right, down, blur, color], in font sizes) or `hollow` letters. Choosing another text color turns a gradient off.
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
    weight: 700, lineHeight: 1.4, box: { color: '#181420', opacity: 0.86, padding: 0.72, radius: 0.58, whole: true } },
  subtitle: { label: 'Yellow', font: 'Arial', size: 0.052, color: '#ffe94a', outline: '#000000', stroke: 0.06, shadow: 0.03, bold: true },
  sticker: { label: 'Sticker', font: reelFont, size: 0.0667, color: '#ff3f74', outline: '#ffffff', stroke: 0.14, shadow: 0.04, blur: 0.1, bold: true, weight: 900, lineHeight: 1.4 },
  sweet: { label: 'Sweet', font: reelFont, size: 0.0667, color: '#ffffff', outline: '#ff86b5', stroke: 0.13, shadow: 0.05, blur: 0.16, bold: true, weight: 900, lineHeight: 1.4 },
  marker: { label: 'Marker', font: reelFont, size: 0.0556, color: '#17131f', outline: '#ffffff', stroke: 0, shadow: 0, bold: true, weight: 800, lineHeight: 1.6,
    box: { color: '#ffe14d', opacity: 1, padding: 0.18 } },
  breaking: { label: 'Red bar', font: reelFont, size: 0.0556, color: '#ffffff', outline: '#000000', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.4,
    box: { color: '#d81f2a', opacity: 1, padding: 0.42, radius: 0.1, whole: true } },
  glass: { label: 'Glass', font: reelFont, size: 0.05, color: '#ffffff', outline: '#000000', stroke: 0, shadow: 0.02, blur: 0.14, bold: true, weight: 700, lineHeight: 1.4,
    box: { color: '#ffffff', opacity: 0.26, padding: 0.62, radius: 0.5, whole: true } },
  neon: { label: 'Neon pink', font: reelFont, size: 0.0667, color: '#fff4fa', outline: '#ff2fa0', stroke: 0, shadow: 0, bold: true, weight: 600, lineHeight: 1.4, glow: true },
  neonBlue: { label: 'Neon blue', font: reelFont, size: 0.0667, color: '#f1fbff', outline: '#12a8ff', stroke: 0, shadow: 0, bold: true, weight: 600, lineHeight: 1.4, glow: true },
  neonGreen: { label: 'Neon green', font: reelFont, size: 0.0667, color: '#f4fff3', outline: '#2bf05e', stroke: 0, shadow: 0, bold: true, weight: 600, lineHeight: 1.4, glow: true },
  fire: { label: 'Fire', font: reelFont, size: 0.072, color: '#ffa726', outline: '#5e1206', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.35, gradient: '#fff59a 26%, #ffb22e 50%, #f2380f 76%' },
  ice: { label: 'Ice', font: reelFont, size: 0.072, color: '#a5e3ff', outline: '#0d3f7d', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.35, gradient: '#ffffff 28%, #9fe2ff 52%, #3587ee 78%' },
  sunset: { label: 'Sunset', font: reelFont, size: 0.072, color: '#ff8a6b', outline: '#3b1236', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.35, gradient: '90deg, #ff4f8b, #ff9a4d, #ffd45c' },
  mint: { label: 'Mint', font: reelFont, size: 0.072, color: '#3fe0b0', outline: '#0b3140', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.35, gradient: '90deg, #7dffa8, #25dcc4, #38a7ff' },
  metal: { label: 'Gold metal', font: reelFont, size: 0.072, color: '#f0c050', outline: '#3a2503', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.35, gradient: '#fffbe0 26%, #f4c644 50%, #b07a18 55%, #ffe99a 76%' },
  silver: { label: 'Silver', font: reelFont, size: 0.072, color: '#d5dbe2', outline: '#20262e', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.35, gradient: '#ffffff 26%, #cfd6de 50%, #7c8794 55%, #f4f7fa 76%' },
  comic: { label: 'Comic', font: 'Impact', size: 0.072, color: '#ffe03d', outline: '#121212', stroke: 0.09, shadow: 0, bold: false, lineHeight: 1.35, layers: [[0.09, 0.09, 0, 'outline']] },
  block: { label: '3D', font: reelFont, size: 0.072, color: '#ffffff', outline: '#e2354b', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.4,
    layers: [1, 2, 3, 4, 5, 6].map((step) => [step * 0.018, step * 0.018, 0, 'outline']) },
  retro: { label: 'Retro', font: reelFont, size: 0.072, color: '#fff3d6', outline: '#ff6b4a', stroke: 0, shadow: 0, bold: true, weight: 900, lineHeight: 1.4,
    layers: [[0.05, 0.05, 0, 'outline'], [0.1, 0.1, 0, '#226f8f']] },
  glitch: { label: 'Glitch', font: reelFont, size: 0.0667, color: '#ffffff', outline: '#ff2a5f', stroke: 0, shadow: 0, bold: true, weight: 800, lineHeight: 1.4,
    layers: [[-0.045, 0, 0, 'outline'], [0.045, 0, 0, '#19e3ff'], [0, 0.03, 0.2, '#0f1214b8']] },
  hollow: { label: 'Outline', font: reelFont, size: 0.08, color: '#ffffff', outline: '#ffffff', stroke: 0.022, shadow: 0, bold: true, weight: 900, lineHeight: 1.35, hollow: true },
  typed: { label: 'Typewriter', font: 'Courier New', size: 0.05, color: '#26221c', outline: '#ffffff', stroke: 0, shadow: 0, bold: true, lineHeight: 1.45, animation: 'type',
    box: { color: '#f5edd9', opacity: 1, padding: 0.5, radius: 0.08, whole: true } },
  hand: { label: 'Handwriting', font: 'Segoe Print', size: 0.06, color: '#ffffff', outline: '#111111', stroke: 0, shadow: 0.04, blur: 0.18, bold: false, lineHeight: 1.5 },
  ...textEffects
};
for (const [group, ids] of Object.entries(styleGroups)) for (const id of ids) captionStyles[id].group = group;

export const captionAnimations = Object.freeze({
  none: 'None', pop: 'Pop', fade: 'Fade', slide: 'Slide up', words: 'Word by word', type: 'Typewriter', down: 'Slide down', left: 'From the left', right: 'From the right',
  zoom: 'Zoom', bounce: 'Bounce', drop: 'Drop', spin: 'Spin', swing: 'Swing', blur: 'Blur', flicker: 'Flicker',
  grow: 'Grow', rise: 'Rise softly', flip: 'Flip', stretch: 'Stretch', squeeze: 'Squeeze', roll: 'Roll in', whip: 'Whip', shake: 'Shake', elastic: 'Elastic',
  ...Object.fromEntries(Object.entries(textMoves).map(([id, { name }]) => [id, name]))
});
// How a text leaves. Without one it is simply gone at its end.
export const captionExits = Object.freeze({ none: 'None', fade: 'Fade', pop: 'Shrink', slide: 'Slide down', down: 'Slide up', left: 'To the left', right: 'To the right',
  zoom: 'Zoom', drop: 'Fly up', spin: 'Spin', blur: 'Blur', flicker: 'Flicker',
  grow: 'Shrink away', rise: 'Sink softly', flip: 'Flip', stretch: 'Stretch', squeeze: 'Squeeze', roll: 'Roll out', whip: 'Whip', shake: 'Shake',
  ...Object.fromEntries(Object.entries(textMoves).filter(([, { gone }]) => gone).map(([id, { gone }]) => [id, gone])) });
// How the word that is said right now stands out. With `karaoke` everything said so far keeps the color.
export const wordMarks = Object.freeze({ color: 'Color', box: 'Box behind it', grow: 'Grows', karaoke: 'Karaoke' });
// Movements that go on while a text is shown. Everything a clip can do except what bends the letters.
export const captionLoops = Object.freeze({ ...Object.fromEntries(Object.entries(clipLoops).filter(([, [, , , , pictureOnly]]) => !pictureOnly).map(([id, [name]]) => [id, name])), ...Object.fromEntries(Object.entries(textLoops).map(([id, { name }]) => [id, name])) });
// A few movements exist for texts and for clips under the same name: texts take their own.
const cleanTextLoop = (loop) => loop && Object.hasOwn(textLoops, loop.kind ?? '') ? { kind: loop.kind, duration: Number.isFinite(loop.duration) ? Math.max(loopLimits[0], Math.min(loopLimits[1], loop.duration)) : textLoops[loop.kind].time } : cleanLoop(loop);
// Where a repeating movement stands `elapsed` seconds after it began.
export const loopTurn = (loop, elapsed) => textLoops[loop.kind] ? { own: textLoops[loop.kind], phase: elapsed / loop.duration - Math.floor(elapsed / loop.duration) } : clipMotion({ motionLoop: loop }, elapsed, 0);
// The headings over the movements in a list. Those that were there first are the usual ones.
export const moveGroups = Object.freeze({ in: (id) => textMoves[id]?.group ?? 'Usual', out: (id) => textMoves[id]?.group ?? 'Usual', loop: (id) => textLoops[id]?.group ?? (moreLoops[id] ? loopGroups[id] : 'Usual') });
// How the letters are written, whatever was typed.
export const letterCases = Object.freeze({ upper: 'uppercase', lower: 'lowercase', title: 'capitalize' });
// Shapes behind a text, whatever its style is: rounded corners in font sizes, a `tail` for speech, or an `outline` drawn over
// the whole of it as points from 0 to 100. `line` leaves the middle open. The room around the words is [up and down, sides].
const burst = Array.from({ length: 32 }, (_, index) => { const [reach, angle] = [index % 2 ? 39 : 50, index * Math.PI / 16]; return [50 + Math.sin(angle) * reach, 50 - Math.cos(angle) * reach]; });
export const textBubbles = Object.freeze({
  round: { group: 'Boxes', label: 'Rounded', room: [0.28, 0.5], corners: 0.4, color: '#ffffff' },
  pill: { group: 'Boxes', label: 'Pill', room: [0.25, 0.8], corners: 9, color: '#ffd84d' },
  square: { group: 'Boxes', label: 'Square', room: [0.25, 0.45], corners: 0, color: '#7dd3fc' },
  speechLeft: { group: 'Speech', label: 'Speech, left', room: [0.3, 0.6], corners: 0.5, tail: 'left', color: '#ffffff' },
  speechRight: { group: 'Speech', label: 'Speech, right', room: [0.3, 0.6], corners: 0.5, tail: 'right', color: '#5be38b' },
  speechMiddle: { group: 'Speech', label: 'Speech, middle', room: [0.3, 0.6], corners: 0.5, tail: 'middle', color: '#ffffff' },
  thought: { group: 'Speech', label: 'Thought', room: [0.35, 0.8], corners: 1.1, tail: 'thought', color: '#ffffff' },
  frame: { group: 'Frames', label: 'Frame', room: [0.28, 0.5], corners: 0.15, line: true, color: '#ffffff' },
  frameRound: { group: 'Frames', label: 'Round frame', room: [0.28, 0.75], corners: 9, line: true, color: '#ffd84d' },
  slant: { group: 'Signs', label: 'Slanted', room: [0.25, 0.7], outline: [[7, 0], [100, 0], [93, 100], [0, 100]], color: '#ff5a5f' },
  ribbon: { group: 'Signs', label: 'Ribbon', room: [0.25, 0.95], outline: [[0, 0], [100, 0], [94, 50], [100, 100], [0, 100], [6, 50]], color: '#ff5a8a' },
  arrow: { group: 'Signs', label: 'Arrow', room: [0.25, 0.8], outline: [[0, 0], [90, 0], [100, 50], [90, 100], [0, 100]], color: '#8b7bff' },
  burst: { group: 'Signs', label: 'Burst', room: [0.95, 1.4], outline: burst, color: '#ffe14d' },
  ...moreBubbles
});
export const spacingLimits = Object.freeze([-0.1, 1]);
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
  for (const [key, [min, max]] of Object.entries({ ...captionLayoutLimits, scale: textSizeLimits })) {
    const value = layout?.[key];
    if (Number.isFinite(value)) result[key] = Math.round(Math.max(min, Math.min(max, value)));
  }
  if (Number.isFinite(layout?.angle) && Math.round(layout.angle) % 360) result.angle = Math.round(Math.max(-180, Math.min(180, layout.angle)));
  // How wide the lines may get, in percent of the picture.
  if (Number.isFinite(layout?.width)) result.width = Math.round(Math.max(wrapLimits[0], Math.min(wrapLimits[1], layout.width)));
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
  const opacity = bounded(appearance?.opacity, 0.05, 1);
  const spacing = bounded(appearance?.spacing, ...spacingLimits) ?? preset.spacing;
  const loop = cleanTextLoop(appearance?.loop);
  const mark = appearance?.highlight === true && appearance.highlightKind !== 'color' && Object.hasOwn(wordMarks, appearance.highlightKind ?? '') && appearance.highlightKind;
  const markColor = hexColor(appearance?.highlightColor);
  const second = cleanSecondLook(appearance?.second, validFont);
  const keywords = cleanKeyWords(appearance?.keywords);
  const shape = appearance?.bubble?.shape ?? '';
  const bubble = Object.hasOwn(textBubbles, shape) && { shape, color: hexColor(appearance.bubble.color) ?? textBubbles[shape].color };
  return { style, layout: normalizeCaptionLayout(appearance?.layout),
    font: validFont(appearance?.font) ? appearance.font : preset.font ?? captionFonts[0],
    color: hexColor(appearance?.color) ?? preset.color,
    bold: typeof appearance?.bold === 'boolean' ? appearance.bold : preset.bold,
    italic: typeof appearance?.italic === 'boolean' ? appearance.italic : Boolean(preset.italic), accent, animation,
    ...(appearance?.exit !== 'none' && Object.hasOwn(captionExits, appearance?.exit ?? '') && { exit: appearance.exit }),
    ...(stroke !== undefined && stroke !== preset.stroke && { stroke }),
    ...(outline && outline !== preset.outline && { outline }),
    ...(box && box !== preset.box.color && { box }),
    ...(accentScale !== undefined && accentScale !== 100 && { accentScale: Math.round(accentScale) }),
    ...(opacity !== undefined && opacity !== 1 && { opacity }), ...((spacing || spacing === 0 && preset.spacing) && { spacing }), ...(loop && { loop }),
    ...(appearance?.underline === true && { underline: true }), ...(Object.hasOwn(letterCases, appearance?.letters ?? '') && { letters: appearance.letters }),
    ...(bubble && { bubble }), ...(appearance?.highlight === true && { highlight: true }), ...(mark && { highlightKind: mark }),
    ...(markColor && { highlightColor: markColor }), ...(keywords.length && { keywords }), ...cleanTextLooks(appearance), ...cleanLines(appearance), ...(second && { second }) };
}

// Roughly the part of the picture a caption covers, in percent. `aspect` is the canvas width over its height.
function captionBox(text, appearance, aspect) {
  const { left, right, vertical } = captionPlacement(appearance.layout);
  const size = captionStyles[appearance.style].size * appearance.layout.scale * Math.min(1, 1 / aspect);
  const letters = Math.max(1, (100 - left - right) / (size * 0.5));
  const lines = text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / letters)), 0);
  const height = lines * size * aspect * (appearance.line ?? captionStyles[appearance.style].lineHeight ?? 1.2);
  const top = appearance.layout.y - { top: 0, middle: height / 2, bottom: height }[vertical];
  return { left, right: 100 - right, top, bottom: top + height };
}

// The same as wide as its longest line, and the height of its letters in percent of the short side.
export function textArea(text, appearance, aspect) {
  const { left, right, top, bottom } = captionBox(text, appearance, aspect);
  const size = captionStyles[appearance.style].size * appearance.layout.scale;
  const wide = Math.min(right - left, Math.max(...text.split('\n').map((line) => line.length)) * size * Math.min(1, 1 / aspect) * 0.5);
  const { horizontal } = captionPlacement(appearance.layout);
  const from = horizontal === 'left' ? left : horizontal === 'right' ? right - wide : (left + right - wide) / 2;
  return { left: from, right: from + wide, top, bottom, size };
}

// Both languages take room, whichever of them is above.
const everyWord = ({ text, second }) => second ? `${text}\n${second}` : text;
const boxesTouch = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const sameTime = (a, b) => a.start < b.end - 0.002 && b.start < a.end - 0.002;

// Whether two captions are on screen together and cover each other.
export function captionsCollide(a, b, defaults, aspect) {
  return sameTime(a, b) && boxesTouch(captionBox(everyWord(a), a.appearance ?? defaults, aspect), captionBox(everyWord(b), b.appearance ?? defaults, aspect));
}

// Moves a caption up, or down when there is no room above, until it covers none of the captions shown at the same time.
export function clearCaption(cue, captions, defaults, aspect) {
  const look = cue.appearance ?? defaults;
  const taken = captions.filter((other) => other.id !== cue.id && sameTime(cue, other))
    .map((other) => captionBox(everyWord(other), other.appearance ?? defaults, aspect));
  for (const up of [true, false]) {
    let { y } = look.layout;
    for (let step = 0; step <= taken.length; step++) {
      const box = captionBox(everyWord(cue), { ...look, layout: { ...look.layout, y } }, aspect);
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
    .filter((key) => key !== 'layout' && (whole || JSON.stringify(previous[key]) !== JSON.stringify(next[key])));
  const places = [...new Set([...Object.keys(previous?.layout ?? {}), ...Object.keys(next.layout)])].filter((key) => !previous || previous.layout[key] !== next.layout[key]);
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
// The movements that need more time than the short ones to be seen.
const movingTimes = Object.freeze({ down: 0.3, left: 0.35, right: 0.35, zoom: 0.35, bounce: 0.7, drop: 0.6, spin: 0.5, swing: 0.8, blur: 0.4, flicker: 0.5,
  grow: 0.4, rise: 0.7, flip: 0.5, stretch: 0.4, squeeze: 0.4, roll: 0.6, whip: 0.35, shake: 0.5, elastic: 0.8,
  ...Object.fromEntries(Object.entries(textMoves).filter(([, { at }]) => at).map(([id, { time }]) => [id, time])) });
const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const typingSpeed = 18;
const comes = (kind) => ['pop', 'fade', 'slide'].includes(kind) || Boolean(movingTimes[kind]) && !textMoves[kind]?.change;
const easeOut = (progress) => 1 - (1 - Math.min(1, Math.max(0, progress))) ** 3;

// How far a movement is after this part of its time. The short ones slow down at the end by themselves.
export const settled = (kind, progress) => movingTimes[kind] ? progress : easeOut(progress);
export const canSplit = (kind) => comes(kind);

// How long a text comes and goes when the user chose it. Both together fit into the time that it is shown.
function chosenTimes({ animation, exit }, { in: inParts, out: outParts }, length) {
  const [come, go] = [animation === 'none' ? 0 : inParts?.time ?? 0, exit ? outParts?.time ?? 0 : 0];
  const fit = Math.min(1, length / Math.max(0.001, come + go));
  return [come * fit, go * fit];
}

// Nobody knows when the words of a typed text are said, so they share the time that it is shown.
const shared = new WeakMap();
function sharedWords(item) {
  if (!shared.has(item)) shared.set(item, shareTime(placesOf(item.text), 0, item.end - item.start));
  return shared.get(item);
}

// The word that is said now. It stays lit through the short gap before the next one, so nothing flickers.
function spokenNow(words, elapsed, kind) {
  let index = -1;
  while (index + 1 < words.length && words[index + 1].start <= elapsed + 0.000001) index++;
  if (index < 0) return {};
  const [word, next] = [words[index], words[index + 1]];
  if (kind === 'karaoke') return { lit: { from: 0, to: word.to } };
  if (elapsed >= (next && next.start - word.end < 0.35 ? next.start : word.end)) return {};
  return { lit: word, ...(kind === 'grow' && { swell: elapsed - word.start < 0.04 ? 0.5 : 1 }) };
}

// The same text in stacked lines. It is made once for each text and look.
const stacks = new WeakMap();
function stackedItem(item, look) {
  const { left, right } = captionPlacement(look.layout);
  const room = (100 - left - right) / (captionStyles[look.style].size * look.layout.scale) * 0.96;
  const key = `${look.stack} ${room.toFixed(2)} ${look.letters} ${look.keywords}`;
  if (stacks.get(item)?.key !== key) {
    const places = keyRanges(item.text, look.keywords);
    const { text, lines } = stackLines(item.text, look.stack, { room, letters: look.letters, isKey: ({ from }) => places.some((place) => place.from === from) });
    stacks.set(item, { key, lines, item: { ...item, text, stacked: true } });
  }
  return stacks.get(item);
}

// Where a caption or title stands `elapsed` seconds after it starts. The preview draws this and the export
// draws this, so equal states always give the same picture.
export function textState(item, appearance, elapsed) {
  if (item.other) return besideSecond(textState(item.own, appearance, elapsed), item);
  if (appearance.stack && !item.stacked && !item.shape && !item.reveal) {
    const { item: made, lines } = stackedItem(item, appearance);
    const state = textState(made, appearance, elapsed);
    return { ...state, text: state.text ?? made.text, lines };
  }
  // A number that is still counting makes another text at every moment.
  const now = item.count ? countedText(item, elapsed) : item.text;
  if (now !== item.text) return { ...textState({ ...item, count: undefined, text: now }, appearance, elapsed), text: now };
  const { text, words = [] } = item;
  const { animation } = appearance;
  // A drawn shape moves as a whole.
  const { in: inParts, out: outParts, loop: loopParts } = item.shape ? {} : partsIn(appearance);
  const [inTime, outTime] = chosenTimes(appearance, item.shape ? { in: appearance.inParts, out: appearance.outParts } : { in: inParts, out: outParts }, item.end - item.start);
  // Letters that change until they are the right ones.
  const [coming, going] = [textMoves[animation], textMoves[appearance.exit]];
  if ((coming?.change || going?.change) && !item.settled) {
    const total = item.end - item.start;
    const parts = [coming?.change && [coming, elapsed / (inTime || Math.min(coming.time, total * 0.45))], going?.change && [going, (total - elapsed) / (outTime || Math.min(going.time, total * 0.45))]].filter(Boolean);
    const [kind, progress] = parts.reduce((least, part) => part[1] < least[1] ? part : least);
    const changed = changedText(text, kind.change, progress, elapsed);
    if (changed !== text) return { ...textState({ ...item, settled: true, text: changed }, appearance, elapsed), text: changed };
  }
  const accentFrom = item.stacked || text.indexOf('\n') < 0 ? text.length : text.indexOf('\n') + 1;
  let shown = text.length;
  if (item.reveal && elapsed < item.reveal - 0.000001) shown = accentFrom;
  if (animation === 'words') {
    const spoken = [...text.matchAll(/\S+/g)];
    const spread = inTime ? inTime / Math.max(1, spoken.length) : Math.min(0.28, (item.end - item.start) * 0.7 / Math.max(1, spoken.length));
    const visible = spoken.filter((match, index) => {
      const timed = words.find(({ from, to }) => from < match.index + match[0].length && to > match.index);
      return elapsed >= (timed ? timed.start : index * spread) - 0.000001;
    }).at(-1);
    shown = Math.min(shown, visible ? visible.index + visible[0].length : 0);
  }
  if (animation === 'type') {
    const parts = [...letters.segment(text)];
    const speed = inTime ? parts.length / inTime : Math.max(typingSpeed, parts.length / Math.max(0.1, (item.end - item.start) * 0.7));
    const next = parts[Math.floor(elapsed * speed + 0.0001) + 1];
    shown = Math.min(shown, next ? next.index : text.length);
  }
  const typing = [coming, going].find((move) => move?.typing);
  let cursor;
  if (typing) {
    const total = item.end - item.start;
    const parts = [...letters.segment(text)];
    const need = Math.min(parts.length / typingSpeed, total * 0.6);
    const [typed, deleted] = [coming?.typing ? inTime || need : 0, going?.typing ? outTime || Math.min(parts.length / typingSpeed / 2, total * 0.4) : 0];
    const count = Math.min(typed ? Math.floor(elapsed / typed * parts.length + 0.0001) : parts.length, deleted ? Math.ceil((total - elapsed) / deleted * parts.length - 0.0001) : parts.length);
    shown = Math.min(shown, parts[Math.max(0, count)]?.index ?? text.length);
    // It stands still while letters come, and blinks while it waits.
    const busy = typed && elapsed < typed || deleted && elapsed > total - deleted;
    if (busy || (elapsed - typed) % 1 < 0.5) cursor = typing.typing;
  }
  const mark = appearance.highlight && !item.calm ? spokenNow(words.length ? words : sharedWords(item), elapsed, appearance.highlightKind) : {};
  // One frame of head start, so the first frame of a caption is never empty.
  const length = item.end - item.start;
  const part = (kind, time, short, own) => movingTimes[kind] ? Math.min(1, Math.max(0, time / (own || Math.min(movingTimes[kind], length * 0.45)))) : easeOut(time / (own || short));
  const [splitIn, splitOut, splitLoop] = [comes(animation) && inParts?.by, comes(appearance.exit) && outParts?.by, appearance.loop && loopParts?.by];
  const entering = comes(animation) && !splitIn ? part(animation, elapsed + 1 / 30, textEntrance, inTime) : 1;
  const leaving = appearance.exit && !splitOut && !(going && !going.at) ? part(appearance.exit, length - elapsed, textLeave, outTime) : 1;
  const state = leaving < Math.min(1, entering) ? { shown, accentFrom, ...mark, entering: leaving, animation: appearance.exit } : { shown, accentFrom, ...mark, entering, animation };
  if (cursor) state.cursor = cursor;
  // Letters, words or lines that move on their own. In between them the text is one picture again.
  const parted = [splitIn && elapsed < inTime && splitIn, splitOut && elapsed > length - outTime && splitOut, splitLoop];
  if (parted.some(Boolean)) {
    state.split = { level: Object.keys(partKinds).find((level) => parted.includes(level)), elapsed, length, ...(parted[0] && { in: inTime }), ...(parted[1] && { out: outTime }) };
  }
  return appearance.loop && !splitLoop ? { ...state, turn: loopTurn(appearance.loop, elapsed) } : state;
}

// How far a text is from its resting place: `scale` around its middle, `x` and `y` in font sizes, `angle` in radians.
// `turn` is where a repeating movement stands.
const wholeText = Object.freeze({ index: 0, count: 1, side: 0 });
export function textMotion({ animation, entering, turn }, part = wholeText) {
  const motion = { scale: 1, wide: 1, high: 1, x: 0, y: 0, angle: 0, blur: 0, opacity: 1 };
  if (turn?.own) turn.own.at(motion, turn.phase, part);
  else if (turn) {
    motion.scale = turn.scale;
    motion.wide = turn.wide;
    motion.angle = turn.angle;
    motion.opacity = turn.opacity;
    // Clips move by parts of the frame. For a text a few font sizes look the same.
    motion.x = turn.x * 5;
    motion.y = turn.y * 5;
  }
  if (entering >= 1) return motion;
  if (textMoves[animation]) { textMoves[animation].at?.(motion, entering, part); return motion; }
  const away = (1 - entering) ** 3;
  if (!movingTimes[animation]) motion.opacity *= entering;
  else if (animation !== 'flicker' && animation !== 'bounce') motion.opacity *= Math.min(1, entering * 3);
  if (animation === 'pop') motion.scale *= 0.82 + 0.18 * entering;
  if (animation === 'slide') motion.y += (1 - entering) * 0.7;
  if (animation === 'down') motion.y -= away * 1.6;
  if (animation === 'left' || animation === 'right') motion.x += (animation === 'left' ? -4 : 4) * away;
  if (animation === 'zoom') motion.scale *= 1 + 1.8 * away;
  if (animation === 'bounce') motion.scale *= Math.max(0.01, landing(entering));
  if (animation === 'drop') motion.y -= 5 * (1 - landing(entering));
  if (animation === 'spin') { motion.angle -= 2 * Math.PI * away; motion.scale *= 1 - 0.8 * away; }
  if (animation === 'swing') motion.angle += 0.5 * away * Math.cos(entering * 11);
  if (animation === 'blur') { motion.blur = 0.5 * away; motion.scale *= 1 + 0.15 * away; }
  if (animation === 'grow') motion.scale *= 1 - 0.95 * away;
  if (animation === 'rise') motion.y += 0.55 * away;
  // Around its upright middle, a turn is only a change of width.
  if (animation === 'flip') motion.wide *= Math.cos(Math.PI * away) || 0.001;
  if (animation === 'stretch') motion.wide *= 1 + 1.6 * away;
  if (animation === 'squeeze') motion.wide *= Math.max(0.02, 1 - away);
  if (animation === 'roll') { motion.x -= 4 * away; motion.angle -= 2 * Math.PI * away; }
  if (animation === 'whip') { motion.x += 7 * away; motion.blur = 0.35 * away; }
  if (animation === 'shake') motion.x += 0.4 * (1 - entering) * Math.sin(entering * 34);
  if (animation === 'elastic') motion.wide *= 1 + 0.55 * (1 - entering) ** 2 * Math.cos(entering * 20);
  if (animation === 'flicker') motion.opacity *= entering > 0.75 || Math.floor(entering * 11) % 2 ? 1 : 0.05;
  return motion;
}

// States with the same key are the same picture. Only the movement of the whole text can differ.
export const textKey = ({ shown, accentFrom, lit, swell, text = '', split, cursor }) => `${shown}:${accentFrom}:${lit ? `${lit.from}-${lit.to}` : ''}:${swell ?? ''}:${text}${split ? `:${split.level}` : ''}${cursor ? `:${cursor}` : ''}`;

const lineLook = (lines, from) => { const line = lineAt(lines, from); return line ? { size: line.size, ...(line.big && { accent: true }) } : {}; };
// The text cut where its look changes: accent line, highlighted word, key word, or still hidden.
export function textRuns(text, { shown, accentFrom, lit, lines, other }, keywords) {
  const inOther = (index) => Boolean(other && index >= other.from && index < other.to);
  // The break between both languages belongs to the first of them.
  const edges = other ? [other.from, other.to] : [];
  const keys = keyRanges(text, keywords).filter(({ from }) => !inOther(from));
  const cuts = [...new Set([0, text.length, shown, accentFrom, ...(lit ? [lit.from, lit.to] : []), ...edges, ...(lines ?? []).flatMap(({ from, to }) => [from, to]), ...keys.flatMap(({ from, to }) => [from, to])])]
    .filter((cut) => cut >= 0 && cut <= text.length).sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, index) => ({ from, to: cuts[index + 1],
    hidden: from >= shown && !inOther(from), accent: from >= accentFrom && !inOther(from), lit: Boolean(lit && from >= lit.from && from < lit.to), key: keys.some((range) => from >= range.from && from < range.to),
    ...(inOther(from) && { other: true }), ...lineLook(lines, from) }));
}

// A color that is seen beside the color of the text: yellow, white beside yellow letters, and red beside dark ones.
const parts = (color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
const brightness = (color) => { const [red, green, blue] = parts(color); return (red * 299 + green * 587 + blue * 114) / 1000; };
export function captionHighlight(color) {
  const [red, green, blue] = parts(color);
  if (brightness(color) < 110) return '#e8364f';
  return red > 215 && green > 165 && blue < 150 ? '#ffffff' : '#ffd866';
}
// Letters that can be read on a box of this color.
export const inkOn = (color) => brightness(color) > 140 ? '#15171a' : '#ffffff';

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

// One emoji or symbol and nothing else.
const single = /^(?:\p{RGI_Emoji}|\p{Extended_Pictographic}\ufe0f?|.\ufe0e)$/v;
export const isSticker = (text) => single.test(text.trim());

export function captionPlacement({ x, alignment, width }) {
  const horizontal = ['left', 'center', 'right'][(alignment - 1) % 3];
  const vertical = ['bottom', 'middle', 'top'][Math.floor((alignment - 1) / 3)];
  if (width) {
    const left = horizontal === 'left' ? x : horizontal === 'right' ? x - width : x - width / 2;
    return { left, right: 100 - left - width, horizontal, vertical };
  }
  const halfWidth = Math.max(4, Math.min(42, x - 4, 96 - x));
  const left = horizontal === 'left' ? x : horizontal === 'right' ? Math.max(4, x - 84) : x - halfWidth;
  const right = horizontal === 'right' ? 100 - x : horizontal === 'left' ? 100 - Math.min(96, x + 84) : 100 - x - halfWidth;
  return { left, right, horizontal, vertical };
}
