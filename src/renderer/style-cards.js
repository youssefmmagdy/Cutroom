// Small pictures of text styles, in groups with a search. Each one is drawn the first time it is seen, the way the preview draws it.
import { playWhile } from './card-play.js';
import { captionStyles, normalizeCaptionAppearance } from './caption-styles.js';
import { createTextBlock } from './text-layer.js';

const drawings = new WeakMap();
const watcher = new IntersectionObserver((seen) => {
  for (const { isIntersecting, target } of seen) {
    if (!isIntersecting) continue;
    watcher.unobserve(target);
    drawings.get(target)();
  }
}, { rootMargin: '100px' });

// A place for texts that keeps to itself. The rules of the window look at everything that is added to the page, which takes
// longer than the drawing of a text. They do not reach in here, so many cards can be drawn while the list scrolls.
let textRules;
export function closedStage(host) {
  if (!textRules) {
    textRules = new CSSStyleSheet();
    const rules = [...document.styleSheets].find(({ href }) => href?.endsWith('/text.css')).cssRules;
    textRules.replaceSync(`${[...rules].map(({ cssText }) => cssText).join('\n')}
      .text-stage { position: absolute; inset: 0; }
      .caption-positioned { font-size: calc(var(--caption-scale) * min(1cqh, 1cqw)); }
      .card-shape { position: absolute; translate: -50% -50%; }
      .card-shape svg { display: block; width: 100%; height: 100%; }`);
  }
  const root = host.attachShadow({ mode: 'open' });
  root.adoptedStyleSheets = [textRules];
  const stage = Object.assign(document.createElement('div'), { className: 'text-stage' });
  root.append(stage);
  return stage;
}

export function drawWhenSeen(element, draw) { drawings.set(element, draw); watcher.observe(element); }
export function styleCard(appearance, label, words = 'Text') {
  const button = Object.assign(document.createElement('button'), { type: 'button', title: label });
  const sample = Object.assign(document.createElement('span'), { className: 'caption-style-sample text-stage' });
  sample.setAttribute('aria-hidden', 'true');
  button.append(sample, Object.assign(document.createElement('small'), { textContent: label }));
  const { size, box } = captionStyles[appearance.style] ?? captionStyles.classic;
  const [item, still, round] = [{ text: words, start: 0, end: 9 }, 5, 1.4];
  let paint;
  let turn = 0;
  const draw = () => {
    if (paint) return;
    const block = createTextBlock();
    sample.append(block.element);
    // Every style is shown at the same size, whatever size it has in a video.
    const scale = (box || appearance.bubble ? 34 : 42) / size * (words.length > 4 ? 4 / words.length : 1);
    const look = (more) => normalizeCaptionAppearance({ ...appearance, exit: undefined, ...more, layout: { scale, x: 50, y: 50, alignment: 5, width: 100 } });
    // A style does not move by itself. Under the pointer its letters come in one by one, or as a kept look has it.
    const own = appearance.loop || appearance.animation && appearance.animation !== 'none';
    const [resting, playing] = [look({ animation: 'none', loop: undefined }), look(own ? {} : { animation: 'pop', inParts: { by: 'letters' } })];
    paint = (time) => block.paint(item, time === undefined ? resting : playing, time ?? still);
    paint();
  };
  drawWhenSeen(sample, draw);
  playWhile(button, () => {
    draw();
    const mine = ++turn;
    const from = performance.now();
    const step = (now) => {
      if (mine !== turn || !button.isConnected) return;
      paint(Math.max(0, now - from) / 1000 % round);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, () => { turn++; paint?.(); });
  return button;
}

// The names of a table in groups, for a list to choose from.
// For a table of plain names, `groupOf` tells the heading from the id.
export function groupedOptions(table, { nameOf = (entry) => entry.label ?? entry, groupOf = (id, { group }) => group, order = [] } = {}) {
  const groups = new Map(order.map((label) => [label, Object.assign(document.createElement('optgroup'), { label })]));
  for (const [id, entry] of Object.entries(table)) {
    const group = groupOf(id, entry);
    if (!groups.has(group)) groups.set(group, Object.assign(document.createElement('optgroup'), { label: group }));
    groups.get(group).append(new Option(nameOf(entry), id));
  }
  return [...groups.values()].filter((group) => group.children.length);
}

// A search and the names of the groups above cards. `cards` are { element, group, words }.
export function cardFilter(cards, { what, groups = [...new Set(cards.map(({ group }) => group))] }) {
  const holder = document.createElement('div');
  const search = Object.assign(document.createElement('input'), { type: 'search', className: 'sticker-search', placeholder: `Search ${what}` });
  search.setAttribute('aria-label', search.placeholder);
  const jumps = Object.assign(document.createElement('div'), { className: 'look-groups' });
  const nothing = Object.assign(document.createElement('p'), { className: 'layer-hint', textContent: `No ${what} match this search.`, hidden: true });
  let chosen = 'All';
  function filter() {
    const wanted = search.value.trim().toLowerCase();
    let found = 0;
    for (const { element, group, words } of cards) {
      element.hidden = wanted ? !words.toLowerCase().includes(wanted) : chosen !== 'All' && group !== chosen;
      found += !element.hidden;
    }
    for (const button of jumps.children) button.setAttribute('aria-pressed', String(!wanted && button.textContent === chosen));
    nothing.hidden = found > 0;
  }
  jumps.append(...['All', ...groups].map((name) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    button.addEventListener('click', () => { search.value = ''; chosen = name; filter(); button.scrollIntoView({ block: 'nearest', inline: 'center' }); });
    return button;
  }));
  search.addEventListener('input', filter);
  for (const event of ['change', 'input']) holder.addEventListener(event, (input) => input.stopPropagation());
  holder.append(search, jumps, nothing);
  filter();
  return holder;
}
