import { captionHighlight, captionPlacement, captionStyles, textMotion, textRuns, textState } from './caption-styles.js';

export function paintStyle(element, appearance) {
  const style = captionStyles[appearance.style];
  const properties = element.style;
  const set = (name, value) => properties.setProperty(`--caption-${name}`, value);
  set('color', appearance.color);
  set('accent', appearance.accent ?? appearance.color);
  set('accent-weight', appearance.bold ? style.accentWeight ?? style.weight ?? 700 : 400);
  set('accent-size', `${(appearance.accentScale ?? 100) / 100}em`);
  set('highlight', captionHighlight(appearance.color));
  set('font', `"${appearance.font}"`);
  set('font-style', appearance.italic ? 'italic' : 'normal');
  set('line', style.lineHeight ?? 1.2);
  set('outline', appearance.outline ?? style.outline);
  set('weight', appearance.bold ? style.weight ?? 700 : 400);
  set('stroke', `${(appearance.stroke ?? style.stroke) * 2}em`);
  set('shadow', `${style.shadow}em`);
  set('blur', `${style.blur ?? style.shadow}em`);
  set('padding', `${style.box?.padding ?? 0}em`);
  set('radius', `${style.box?.radius ?? 0}em`);
  const alpha = style.box ? Math.round(255 * style.box.opacity).toString(16).padStart(2, '0') : '';
  set('box', style.box ? (appearance.box ?? style.box.color) + alpha : 'transparent');
  set('scale', style.size * appearance.layout.scale);
  element.classList.toggle('caption-whole', Boolean(style.box?.whole));
}

export function paintTextPosition(element, layout) {
  const { left, right, horizontal, vertical } = captionPlacement(layout);
  element.style.setProperty('--caption-left', `${left}%`);
  element.style.setProperty('--caption-right', `${right}%`);
  element.style.setProperty('--caption-y', `${layout.y}%`);
  element.style.setProperty('--caption-offset-y', { top: '0%', middle: '-50%', bottom: '-100%' }[vertical]);
  element.style.setProperty('--caption-align', horizontal);
}

// A line with any Arabic or Hebrew reads right to left, even when it opens with a number or an English name.
const rightToLeft = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

function directed(text, from, to) {
  let result = '';
  for (let index = from; index < to; index++) {
    if (index === 0 || text[index - 1] === '\n') {
      const end = text.indexOf('\n', index);
      if (rightToLeft.test(text.slice(index, end < 0 ? undefined : end))) result += '\u200f';
    }
    result += text[index];
  }
  return result;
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
  let drawn;

  function paint(item, appearance, elapsed) {
    paintState(item, appearance, textState(item, appearance, elapsed));
  }

  function paintState(item, appearance, state) {
    if (look !== appearance) {
      look = appearance;
      paintStyle(element, appearance);
      paintTextPosition(element, appearance.layout);
    }
    const key = `${item.text}\u0000${state.shown}:${state.accentFrom}:${state.lit?.from}`;
    if (drawn !== key) {
      drawn = key;
      ink.replaceChildren(...textRuns(item.text, state).map((run) => {
        const span = document.createElement('span');
        span.textContent = directed(item.text, run.from, run.to);
        span.classList.toggle('caption-accent', run.accent);
        span.classList.toggle('caption-word', run.lit);
        span.classList.toggle('caption-unseen', run.hidden);
        return span;
      }));
    }
    const { entering, animation } = state;
    const { scale, shift } = textMotion(animation, entering);
    motion.style.opacity = entering < 1 ? entering : '';
    motion.style.transform = entering === 1 ? '' : `translateY(${shift}em) scale(${scale})`;
  }

  return { element, motion, ink, paint, paintState };
}
