import { createShapeLayer, readsRight, stepNumber, wordLook } from './shape-layer.js';
import { loadFaces, onlineFonts } from './font-library.js';
import { hasWords } from './shape-items.js';
import { captionFonts, captionHighlight, captionPlacement, captionStyles, inkOn, installedFonts, isSticker, letterCases, textBubbles, textKey, textMotion, textRuns, textState, validFont } from './caption-styles.js';
import { textAt } from './keyframes.js';
import { createLayers } from './text-layers.js';
import { isLayered as hasLayers } from './text-looks.js';
import { usualSecond } from './caption-second.js';
import { cutTo } from './text-layers.js';
import { fitted, motionFilter, movesInParts, needsBox } from './text-moves.js';

const isLayered = (look) => Boolean(captionStyles[look.style].rich || hasLayers(look) || movesInParts(look));
// The color of a bar that sweeps over the text.
export const barColor = (look) => look.highlightColor ?? captionHighlight(look.color);

// Windows lists some fonts by a name that the page does not know, such as “Eras Bold ITC”. Their full name leads to them.
const reached = new Map(captionFonts.map((name) => [name, true]));
const samples = ['Handgloves 123', 'مرحبا بكم'].flatMap((text) => ['monospace', 'serif'].map((other) => ({ text, other })));
let ruler;
function widthOf(name, { text, other }) {
  ruler ??= document.createElement('canvas').getContext('2d');
  ruler.font = `40px "${name}", ${other}`;
  return ruler.measureText(text).width;
}
// The letters are as wide as without the font when it is not found.
const draws = (name) => samples.some((sample) => widthOf(name, sample) !== (sample.bare ??= widthOf('no such font', sample)));
async function findFace(name) {
  // A face that is bold by itself takes every weight. Otherwise the page would make it bold a second time.
  const face = new FontFace(name, `local("${name}"), local("${name} Bold")`, /bold|demi|black|heavy/i.test(name) ? { weight: '400 900' } : {});
  try { await face.load(); } catch { return false; }
  document.fonts.add(face);
  return true;
}
// Makes a font ready to be drawn with. False when the page cannot find it at all.
export function reachFont(name) {
  // A font of the online library comes from its file. Without the file, one with this name in Windows does.
  if (!reached.has(name)) reached.set(name, onlineFonts.has(name) ? loadFaces(name).then((there) => there || draws(name) || findFace(name)) : validFont(name) && (draws(name) || findFace(name)));
  return reached.get(name);
}
// Looks for a font again after its files came or went.
export const forgetFont = (name) => reached.delete(name);
// The fonts that can be drawn with. Each one is a file to open, so a few at a time are looked at while the page has nothing to do.
export async function reachableFonts(names) {
  const found = [];
  let since = -Infinity;
  for (const name of names) {
    if (performance.now() - since > 10) { await new Promise(requestIdleCallback); since = performance.now(); }
    if (await reachFont(name)) found.push(name);
  }
  return found;
}

// The font lists: the ones that suit captions first, then everything else on this computer.
export function fillFonts(select, chosen = select.value) {
  const group = (label, names) => {
    const part = Object.assign(document.createElement('optgroup'), { label });
    part.append(...names.map((name) => { const option = new Option(name, name); option.style.fontFamily = `"${name}"`; return option; }));
    return part;
  };
  const others = [...installedFonts].filter((name) => !captionFonts.includes(name)).sort((a, b) => a.localeCompare(b));
  select.replaceChildren(group('Suggested', captionFonts), ...(others.length ? [group('On this computer', others)] : []));
  chooseFont(select, chosen);
}

export function chooseFont(select, name) {
  if (!name) return;
  if (![...select.options].some(({ value }) => value === name)) select.add(new Option(`${name} (not on this computer)`, name));
  select.value = name;
  select.dispatchEvent(new Event('fontshown'));
}

export function paintStyle(element, appearance) {
  const style = captionStyles[appearance.style];
  const properties = element.style;
  const set = (name, value) => properties.setProperty(`--caption-${name}`, value);
  set('color', appearance.color);
  set('accent', appearance.accent ?? appearance.color);
  set('accent-weight', appearance.bold ? style.accentWeight ?? style.weight ?? 700 : 400);
  set('accent-size', `${(appearance.accentScale ?? 100) / 100}em`);
  const { size = usualSecond.size, color = appearance.color, font, bold = appearance.bold } = appearance.second ?? {};
  set('other-size', `${size / 100}em`);
  set('other-color', color);
  set('other-font', `"${font ?? appearance.font}"`);
  set('other-weight', bold ? Math.min(800, style.weight ?? 700) : 400);
  if (font) reachFont(font);
  set('key-size', `${(appearance.keyScale ?? 100) / 100}em`);
  const light = appearance.highlightColor ?? captionHighlight(appearance.color);
  set('highlight', light);
  set('highlight-ink', inkOn(light));
  element.classList.toggle('mark-box', appearance.highlightKind === 'box');
  reachFont(appearance.font);
  set('font', `"${appearance.font}"`);
  set('font-style', appearance.italic ? 'italic' : 'normal');
  set('line', appearance.line ?? style.lineHeight ?? 1.2);
  set('outline', style.hollow ? appearance.color : appearance.outline ?? style.outline);
  set('weight', appearance.bold ? style.weight ?? 700 : 400);
  set('stroke', `${(appearance.stroke ?? style.stroke) * 2}em`);
  const outline = appearance.outline ?? style.outline;
  set('shade', style.hollow ? 'none' : style.glow ? [0.04, 0.12, 0.3, 0.6].map((blur) => `0 0 ${blur}em ${outline}`).join(', ')
    : style.layers ? style.layers.map(([x, y, blur, color]) => `${x}em ${y}em ${blur}em ${color === 'outline' ? outline : color}`).join(', ')
      : `0 ${style.shadow}em ${style.blur ?? style.shadow}em #0f1214b8`);
  const layered = isLayered(appearance);
  element.classList.toggle('caption-layered', layered);
  element.classList.toggle('caption-rich', Boolean(style.rich));
  // The text stays around its place, only its lines go to one side. A bent text takes its place from its own size.
  element.classList.toggle('caption-aligned', Boolean(appearance.align && !appearance.curve));
  element.classList.toggle('caption-lined', Boolean(appearance.align && appearance.curve));
  if (appearance.align) set('lines', appearance.align);
  const gradient = !layered && style.gradient && appearance.color === style.color;
  set('gradient', gradient ? `linear-gradient(${style.gradient})` : 'none');
  set('underline', appearance.underline ? 'underline' : 'none');
  set('letters', letterCases[appearance.letters] ?? 'none');
  set('spacing', appearance.spacing ? `${appearance.spacing}em` : 'normal');
  properties.opacity = appearance.opacity ?? '';
  element.classList.toggle('caption-gradient', Boolean(gradient));
  element.classList.toggle('caption-hollow', Boolean(style.hollow && !appearance.gradient));
  set('padding', `${style.box?.padding ?? 0}em`);
  set('radius', `${style.box?.radius ?? 0}em`);
  const alpha = style.box ? Math.round(255 * style.box.opacity).toString(16).padStart(2, '0') : '';
  set('box', style.box ? (appearance.box ?? style.box.color) + alpha : 'transparent');
  if (style.box && layered) set('box-solid', appearance.box ?? style.box.color);
  set('box-pick', style.box ? appearance.box ?? style.box.color : 'transparent');
  set('box-image', style.box?.image ?? 'none');
  set('box-edge', style.box?.edge ?? 'none');
  set('scale', style.size * appearance.layout.scale);
  element.classList.toggle('caption-whole', Boolean(style.box?.whole));
}

// The shape behind a text, as an element that lies under its letters. The tail and the corners grow with the font.
export const bubbleRoom = (shape) => { const { room: [high, wide, low = high], left = wide } = textBubbles[shape]; return `${high}em ${wide}em ${low}em ${left}em`; };
export function drawBubble({ shape, color }) {
  const { corners = 0, tail, outline, line, look, draw, side } = textBubbles[shape];
  const bubble = document.createElement('span');
  bubble.className = 'caption-bubble';
  bubble.setAttribute('aria-hidden', 'true');
  const svg = (box, content, name) => {
    const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    drawing.setAttribute('viewBox', box);
    drawing.setAttribute('preserveAspectRatio', 'none');
    drawing.setAttribute('fill', color);
    drawing.setAttribute('class', name);
    drawing.innerHTML = content;
    bubble.append(drawing);
  };
  if (look || draw) {
    if (look) Object.assign(bubble.style, look(color));
    if (draw) svg('0 0 100 100', draw(color), 'bubble-body');
    if (tail) svg('0 0 10 10', tail(color), `bubble-tail at-${side}`);
    return bubble;
  }
  if (outline) { svg('0 0 100 100', `<path d="M${outline.map((point) => point.map((value) => value.toFixed(2)).join(' ')).join('L')}Z"/>`, 'bubble-body'); return bubble; }
  bubble.style.borderRadius = `${corners}em`;
  if (line) bubble.style.border = `.09em solid ${color}`;
  else bubble.style.backgroundColor = color;
  if (tail === 'thought') svg('0 0 10 10', '<circle cx="6.6" cy="3" r="2.700"/><circle cx="2.600" cy="7.600" r="1.600"/>', 'bubble-tail at-left');
  else if (tail) svg('0 0 10 10', `<path d="${{ left: 'M1 0H9C7 4 4 8 0 10C2 6 2 3 1 0Z', right: 'M9 0H1C3 4 6 8 10 10C8 6 8 3 9 0Z', middle: 'M0 0H10L5 9Z' }[tail]}"/>`, `bubble-tail at-${tail}`);
  return bubble;
}

export function paintTextPosition(element, layout, sticker = false) {
  const { left: from, right: until, horizontal, vertical } = captionPlacement(layout);
  // A sticker has no lines to break. With room on both sides it stays around its place, even when it is big or near an edge.
  const [left, right] = sticker && horizontal === 'center' ? [layout.x - 100, -layout.x] : [from, until];
  element.style.setProperty('--caption-left', `${left}%`);
  element.style.setProperty('--caption-right', `${right}%`);
  element.style.setProperty('--caption-y', `${layout.y}%`);
  element.style.setProperty('--caption-offset-y', { top: '0%', middle: '-50%', bottom: '-100%' }[vertical]);
  element.style.setProperty('--caption-align', horizontal);
  element.style.setProperty('--caption-angle', `${layout.angle ?? 0}deg`);
  element.style.setProperty('--caption-origin', `${horizontal} ${{ top: '0%', middle: '50%', bottom: '100%' }[vertical]}`);
}

// A line with any Arabic or Hebrew reads right to left, even when it opens with a number or an English name.
const rightToLeft = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

// The direction of a line that began in the run before.
function markBefore(text, index, state) {
  const from = text.lastIndexOf('\n', index - 1) + 1;
  const end = text.indexOf('\n', index);
  return rightToLeft.test(text.slice(from, end < 0 ? undefined : end)) ? directed(text, from, from + 1, state)[0].replace(/[^\u200e\u200f]/, '') : '';
}

function directed(text, from, to, state) {
  let result = '';
  // After a line of the other direction the page puts brackets in the wrong place, so each of them is told its direction.
  let mark = '';
  for (let index = from; index < to; index++) {
    if (index === 0 || text[index - 1] === '\n') {
      const end = text.indexOf('\n', index);
      // Beside a line in another script it is known which of them is Arabic, so a foreign name does not turn a line around.
      const way = state.other && index >= state.other.from && index < state.other.to ? state.other.way : state.way;
      if (rightToLeft.test(text.slice(index, end < 0 ? undefined : end))) result += mark = way === 'left' ? '\u200e' : '\u200f';
      else mark = '';
    }
    else if (state.other && /[()[\]{}]/.test(text[index])) result += mark ||= markBefore(text, index, state);
    result += text[index];
  }
  return result;
}

// The page elements of these runs. Each one knows its place in the text, and where it got a mark for the direction.
function drawRuns(words, runs, state) {
  const last = state.cursor && Math.max(0, runs.findLastIndex(({ hidden, other }) => !hidden && !other));
  return runs.map((run, index) => {
    const span = document.createElement('span');
    const letters = directed(words, run.from, run.to, state);
    span.classList.add('caption-run');
    // A word that grows is drawn again above its place, so the words beside it stay where they are.
    if (run.lit && state.swell) span.append(...['caption-ghost', 'caption-swell'].map((name) => Object.assign(document.createElement('span'), { className: name, textContent: letters })));
    else span.textContent = letters;
    if (run.lit && state.swell) span.lastChild.style.scale = 1 + state.swell * Math.max(0.08, Math.min(0.2, 0.7 / letters.length));
    span.classList.toggle('caption-deep', run.lit && rightToLeft.test(letters));
    span.classList.toggle('caption-key', run.key);
    span.classList.toggle('caption-grown', Boolean(run.lit && state.swell));
    span.classList.toggle('caption-accent', run.accent);
    span.classList.toggle('caption-word', run.lit);
    span.classList.toggle('caption-other', Boolean(run.other));
    span.classList.toggle('caption-tall', rightToLeft.test(letters));
    if (run.size) span.style.fontSize = `${run.size}em`;
    span.classList.toggle('caption-unseen', run.hidden);
    const marks = [];
    for (let index = run.from; index < run.to; index++) if (/[\u200e\u200f]/.test(letters[index - run.from + marks.length]) && words[index] !== letters[index - run.from + marks.length]) marks.push(index);
    // The typing cursor stands behind the last letter that is there, and takes no room.
    if (index === last) span[run.hidden ? 'before' : 'append'](Object.assign(document.createElement('b'), { className: `caption-cursor is-${state.cursor}` }));
    span.place = { from: run.from, to: run.to, marks };
    return span;
  });
}

// One caption or title on the text stage. `paint` draws it as it looks `elapsed` seconds after its start.
export function createTextBlock() {
  const element = document.createElement('div');
  element.className = 'caption-positioned caption-look';
  const motion = document.createElement('span');
  motion.className = 'caption-motion';
  const ink = document.createElement('span');
  ink.className = 'caption-ink';
  motion.append(ink);
  element.append(motion);
  let look;
  let lone;
  let drawn;
  let bubble;
  let layers;
  let last;
  let room = '';
  let drawing;
  // A font that arrives late makes the letters wider, and then the copies have to be made again.
  let watcher;
  let width;
  // The box around the words. It is measured once for every drawing of the text.
  let measured;
  // Whether a cut, a pivot or a bar is set on the page.
  let moved = false;
  function watch(on) {
    if (!on) { watcher?.disconnect(); watcher = undefined; return; }
    const measure = () => ink.offsetWidth / parseFloat(getComputedStyle(ink).fontSize);
    width = measure();
    if (watcher) return;
    watcher = new ResizeObserver(() => {
      if (!element.isConnected || Math.abs(measure() - width) < 0.02) return;
      drawn = undefined;
      paintState(...last);
    });
    watcher.observe(motion);
    watcher.observe(ink);
  }

  // `shift` is how far the text is from its place, in parts of the canvas, because of what it follows.
  function paint(item, appearance, elapsed, shift, completeLine = false) {
    const { appearance: plain, move } = textAt({ ...item, appearance }, elapsed);
    const state = textState(item, appearance, elapsed);
    paintState(item, plain, state, move);
    if (item.shape) {
      const { angle: leaning, scale: grown } = textMotion(state);
      drawing ??= createShapeLayer({ element, motion, ink });
      drawing.paint(item, plain, elapsed, { angle: (move?.angle ?? plain.layout.angle ?? 0) * Math.PI / 180 + leaning, grow: (move?.grow ?? 1) * grown }, completeLine);
      pose(plain, state, move, drawing.box());
    } else if (drawing) { drawing.clear(); drawing = undefined; }
    const [x, y] = [(move?.x ?? 0) + (shift?.x ?? 0), (move?.y ?? 0) + (shift?.y ?? 0)].map((part) => part * 100);
    // One cqw is a hundredth of the stage.
    element.style.translate = x || y ? `${x}cqw calc(var(--caption-offset-y) + ${y}cqh)` : '';
    element.style.scale = move && move.grow !== 1 ? move.grow : '';
    element.style.rotate = move ? `${move.angle}deg` : '';
    element.style.opacity = move?.opacity ?? plain.opacity ?? '';
    motion.style.scale = shift && shift.scale !== 1 ? shift.scale : '';
  }

  function paintState(item, whole, state, move) {
    const appearance = item.shape ? wordLook(whole) : whole;
    const sticker = isSticker(item.text) || Boolean(item.shape);
    if (look !== appearance || lone !== sticker) {
      look = appearance;
      lone = sticker;
      paintStyle(element, appearance);
      paintTextPosition(element, appearance.layout, sticker);
      const shape = sticker ? undefined : appearance.bubble;
      bubble = shape && drawBubble(shape);
      element.classList.toggle('has-bubble', Boolean(shape));
      element.classList.toggle('caption-shaped', Boolean(item.shape));
      if (item.shape) element.style.setProperty('--shape-room', `${appearance.layout.width ?? 70}cqw`);
      room = shape ? bubbleRoom(shape.shape) : '';
      ink.style.padding = room;
      drawn = undefined;
    }
    // A number that counts is part of the state. Digits of one width keep the text from trembling.
    const words = state.text ?? item.text;
    ink.classList.toggle('caption-counts', Boolean(item.count));
    const key = `${words}\u0000${textKey(state)}${item.shape ? JSON.stringify(item.shape) : ''}`;
    if (drawn !== key) {
      drawn = key;
      measured = undefined;
      // Lines of several sizes are each as high as their own letters.
      const sized = Boolean(state.other || state.lines?.length || appearance.keyScale);
      element.classList.toggle('caption-sized', sized);
      element.classList.toggle('caption-whole', sized || Boolean(captionStyles[appearance.style].box?.whole));
      if (isLayered(appearance)) {
        layers ??= createLayers({ element, motion, ink, drawRuns });
        ink.style.padding = room;
        // What bends or moves in parts has to be measured first, and a text that is not in the page yet has no size.
        if (!layers.build(item, words, appearance, state, bubble)) drawn = undefined;
        watch(appearance.curve || state.split);
      } else {
        layers?.clear();
        watch(false);
        ink.replaceChildren(...(bubble ? [bubble] : []), ...drawRuns(words, textRuns(words, state, appearance.keywords), state));
        if (item.shape) {
          const said = Object.assign(document.createElement('span'), { className: 'shape-words' });
          said.append(...ink.childNodes);
          ink.replaceChildren(...(item.shape.kind === 'step' ? [stepNumber(item)] : []), ...(words && hasWords(item.shape) ? [said] : []));
          ink.classList.toggle('reads-left', !readsRight(words));
        }
      }
    } else if (state.split) layers.move(state);
    last = [item, appearance, state, move];
    if (!item.shape) pose(appearance, state, move);
  }

  // The box around the words in font sizes, from the corner of what moves.
  function area() {
    if (measured) return measured;
    const size = parseFloat(getComputedStyle(motion).fontSize);
    const around = motion.querySelector('.caption-bounds') ?? ink;
    const inside = around.offsetParent === motion;
    const [left, top] = [around.offsetLeft - (inside ? 0 : motion.offsetLeft), around.offsetTop - (inside ? 0 : motion.offsetTop)];
    const box = { x0: left / size, y0: top / size, x1: (left + around.offsetWidth) / size, y1: (top + around.offsetHeight) / size };
    // A font that is still on its way will change it.
    if (box.x1 > box.x0 && drawn && document.fonts.status === 'loaded') measured = box;
    return box;
  }

  let bar;
  // Moves the whole text, or a shape in its own box.
  function pose(appearance, state, move, box) {
    if (state.entering === 1 && !state.turn) {
      motion.style.opacity = motion.style.transform = motion.style.filter = '';
      if (moved) { moved = false; motion.style.clipPath = motion.style.transformOrigin = ''; bar?.remove(); bar = undefined; }
      return;
    }
    const now = textMotion(state);
    const { scale, wide, x, y, angle, opacity, high = 1, skew = 0 } = now;
    // The block itself may stand at an angle. The way it comes in is measured on the screen, so that angle is taken back.
    const lean = (move?.angle ?? appearance.layout.angle ?? 0) * Math.PI / 180;
    motion.style.opacity = opacity;
    motion.style.filter = motionFilter(box ? { blur: now.blur } : now);
    motion.style.transform = `translate(${x * Math.cos(lean) + y * Math.sin(lean)}em, ${y * Math.cos(lean) - x * Math.sin(lean)}em) rotate(${angle}rad) ${skew ? `matrix(1, 0, ${skew}, 1, 0, 0) ` : ''}scale(${scale * wide}, ${scale * high})`;
    const special = needsBox(now);
    if (!special && !moved) return;
    moved = special;
    const { right, down, pivot, clip, bar: over } = special ? fitted(now, box ?? area()) : {};
    if (right || down) motion.style.transform += ` translate(${right}em, ${down}em)`;
    motion.style.transformOrigin = pivot ? `${pivot[0]}em ${pivot[1]}em` : '';
    motion.style.clipPath = clip ? cutTo(clip) : '';
    if (!over) { bar?.remove(); bar = undefined; return; }
    if (!bar) { bar = Object.assign(document.createElement('span'), { className: 'caption-bar' }); element.append(bar); }
    const [left, top, until, bottom] = over;
    Object.assign(bar.style, { background: barColor(appearance), left: `calc(${motion.offsetLeft}px + ${left}em)`, top: `calc(${motion.offsetTop}px + ${top}em)`, width: `${until - left}em`, height: `${bottom - top}em` });
  }

  return { element, motion, ink, paint, paintState, area,
    get layers() { return layers; },
    // What the text covers, for the box around it.
    get bounds() { return motion.querySelector('.caption-bounds') ?? ink; } };
}
