// The Stickers tab: small cards in groups, with the kinds, favorites and search of the other tabs. What moves shows its movement under the mouse.
import { normalizeCaptionAppearance } from './caption-styles.js';
import { createCardQueue } from './card-queue.js';
import { shapeThumb } from './shape-layer.js';
import { shapeInks, shapes } from './shape-library.js';
import { stickerGroups } from './sticker-library.js';
import { createTextBlock, paintStyle } from './text-layer.js';

const favoritesKey = 'favorite-stickers';
const inkKey = 'sticker-ink';
const readable = (name) => name[0].toUpperCase() + name.slice(1);
function element(kind, className, text) {
  const made = document.createElement(kind);
  if (className) made.className = className;
  if (text !== undefined) made.textContent = text;
  if (kind === 'button') made.type = 'button';
  return made;
}
function readFavorites() {
  try { return new Set(JSON.parse(localStorage.getItem(favoritesKey)) ?? []); } catch { return new Set(); }
}
const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export const isRow = ({ text, look, figure }) => !figure && look?.style === 'plain' && [...segments.segment(text)].length > 1;

const waiting = [];
function measured(card) {
  if (waiting.push(card) > 1) return;
  const next = () => {
    const cards = waiting.splice(0, 24);
    for (const { build } of cards) build();
    for (const show of cards.map(({ fit }) => fit())) show();
    if (waiting.length) requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}

export function createStickerCards({ apply, drag }) {
  const favorites = readFavorites();
  let ink = localStorage.getItem(inkKey);
  if (!Object.hasOwn(shapeInks, ink ?? '')) ink = 'red';
  let turn = 0;

  // The same letters as in the picture, as big as the card allows.
  function moving(button, item, whenSeen) {
    const stage = element('span', 'text-stage');
    button.append(stage);
    const look = normalizeCaptionAppearance({ animation: 'none', ...item.look });
    const { loop, ...still } = look;
    const words = { text: item.face ?? item.text, start: 0, end: 3600 };
    const alone = item.look.style === 'plain' && !isRow(item);
    let block;
    let layout = { ...look.layout, x: 50, y: 50, alignment: 5 };
    const draw = (item, look, time) => block.paint(item, { ...look, layout }, time);
    const build = (scale) => {
      block = createTextBlock();
      stage.append(block.element);
      layout = { ...layout, scale };
      draw(words, still, 0);
    };
    // One emoji is as big as another. Words are measured, and every measurement lays out the whole page: so many go together.
    const fit = () => {
      const text = stage.querySelector('.caption-ink');
      const [wide, high] = [text.offsetWidth, text.offsetHeight].map((side) => side || 1);
      const scale = 400 * Math.min(stage.clientWidth * 0.8 / wide, stage.clientHeight * 0.72 / high);
      return () => { layout = { ...layout, scale }; draw(words, still, 0); };
    };
    whenSeen(button, () => {
      if (block) return;
      if (alone) build(930);
      else measured({ build: () => build(400), fit });
    });
    const play = () => {
      const mine = ++turn;
      const from = performance.now();
      const step = (now) => {
        if (mine !== turn || !button.isConnected) return;
        const time = Math.max(0, now - from) / 1000 % (item.length ?? 3600);
        if (block) draw(item.count ? { ...words, text: item.text, count: item.count, end: item.length } : words, loop ? { ...still, loop } : still, time);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    for (const start of ['pointerenter', 'focus']) button.addEventListener(start, play);
    for (const stop of ['pointerleave', 'blur', 'dragend']) button.addEventListener(stop, () => { turn++; if (block) draw(words, still, 0); });
  }

  function makeCard(item, whenSeen, changed) {
    const holder = element('div', 'sticker-card');
    const button = element('button', 'sticker');
    const id = () => item.mark ? `shape-${item.mark}-${ink}` : item.id;
    button.title = item.name;
    button.dataset.sticker = item.id;
    button.draggable = true;
    let tint;
    if (item.mark) {
      button.classList.add('shape-sticker');
      tint = () => { button.innerHTML = shapes[`${item.mark}-${ink}`].svg; button.dataset.ink = ink; };
      tint();
    } else if (item.figure) {
      button.classList.add('figure-sticker');
      button.append(shapeThumb(item));
    } else if (item.look.loop || item.count) {
      if (isRow(item)) holder.classList.add('row');
      moving(button, item, whenSeen);
    } else {
      button.classList.add('caption-look');
      button.append(element('span', 'caption-ink', item.text));
      paintStyle(button, normalizeCaptionAppearance(item.look));
    }
    button.addEventListener('click', () => apply('stickers', id()));
    button.addEventListener('dragstart', (event) => drag('stickers', id(), event.dataTransfer));
    const star = element('button', 'look-star');
    const show = () => {
      const on = favorites.has(item.id);
      star.textContent = on ? '★' : '☆';
      star.setAttribute('aria-pressed', String(on));
      star.title = on ? 'Remove from favorites' : 'Add to favorites';
      star.setAttribute('aria-label', `${star.title}: ${item.name}`);
      holder.classList.toggle('favorite', on);
    };
    star.addEventListener('click', () => {
      if (!favorites.delete(item.id)) favorites.add(item.id);
      localStorage.setItem(favoritesKey, JSON.stringify([...favorites]));
      show();
      changed();
    });
    show();
    holder.append(button, star);
    return { holder, item, tint };
  }

  // Drawn marks come in a few colors. One row of dots chooses for all of them, and the choice is kept.
  function inkChoice(cards) {
    const row = element('div', 'ink-choice');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Color of the drawn marks');
    const show = () => { for (const dot of row.children) dot.setAttribute('aria-pressed', String(dot.dataset.ink === ink)); };
    row.append(...Object.entries(shapeInks).map(([name, color]) => {
      const dot = element('button');
      dot.dataset.ink = name;
      dot.title = readable(name);
      dot.setAttribute('aria-label', dot.title);
      dot.style.background = color;
      dot.addEventListener('click', () => {
        ink = name;
        localStorage.setItem(inkKey, ink);
        for (const { tint } of cards) tint?.();
        show();
      });
      return dot;
    }));
    show();
    return row;
  }

  // Everything inside the tab.
  function show() {
    const search = element('input', 'sticker-search');
    search.type = 'search';
    search.placeholder = 'Search stickers';
    search.setAttribute('aria-label', 'Search stickers');
    const kinds = element('div', 'look-groups sticker-kinds');
    const jumps = element('div', 'sticker-jumps');
    const nothing = element('p');
    let chosen = 'All';
    const whenSeen = createCardQueue();
    const parts = stickerGroups.map(({ kind, name, icon, items, wide }) => {
      const part = element('section');
      const grid = element('div', `sticker-grid${wide ? ' wide' : ''}`);
      const cards = items.map((item) => ({ ...makeCard(item, whenSeen, filter), words: `${item.name} ${item.text ?? ''} ${name} ${kind}`.toLowerCase() }));
      grid.append(...cards.map(({ holder }) => holder));
      part.append(element('h2', '', name), grid);
      const jump = element('button', '', icon ?? items[0].text);
      jump.title = name;
      jump.setAttribute('aria-label', name);
      jump.addEventListener('click', () => part.scrollIntoView({ block: 'start' }));
      return { part, kind, cards, jump };
    });
    jumps.append(...parts.map(({ jump }) => jump));
    const drawn = parts.filter(({ kind }) => kind === 'Drawn');
    const dots = inkChoice(drawn.flatMap(({ cards }) => cards));

    function filter() {
      const wanted = search.value.trim().toLowerCase();
      for (const { part, kind, cards, jump } of parts) {
        let found = 0;
        for (const { holder, item, words } of cards) {
          const fits = wanted ? words.includes(wanted) : chosen === 'All' || (chosen === 'Favorites' ? favorites.has(item.id) : kind === chosen);
          holder.hidden = !fits;
          if (fits) found++;
        }
        part.hidden = !found;
        jump.hidden = !found;
      }
      dots.hidden = drawn.every(({ part }) => part.hidden);
      const open = parts.filter(({ part }) => !part.hidden).length;
      jumps.hidden = Boolean(wanted) || chosen === 'All' || open < 3;
      for (const button of kinds.children) button.setAttribute('aria-pressed', String(!wanted && button.textContent === chosen));
      nothing.hidden = open > 0;
      nothing.textContent = wanted ? 'No stickers match this search.' : 'Press the star on a card to keep it here.';
      kinds.dispatchEvent(new CustomEvent('filtered', { detail: { wanted, chosen } }));
    }
    kinds.append(...['All', 'Favorites', ...new Set(stickerGroups.map(({ kind }) => kind))].map((name) => element('button', '', name)));
    // The animated emoji add a kind of their own here, and "filtered" tells them what is asked for.
    kinds.addEventListener('click', ({ target }) => {
      if (target === kinds) return;
      search.value = '';
      chosen = target.textContent;
      filter();
      document.getElementById('library-panel').scrollTop = 0;
    });
    search.addEventListener('input', filter);
    filter();
    const sections = parts.map(({ part }) => part);
    sections.splice(sections.indexOf(drawn[0].part), 0, dots);
    return [search, kinds, jumps, nothing, ...sections];
  }

  return { show, stop: () => { turn++; } };
}
