// The group "Animated emoji" of the Stickers tab. A card shows the emoji of Windows at first. Its moving picture is loaded when the pointer
// or the keyboard rests on it, and stays on this computer from then on.
import { animatedEmoji, emojiCredit, emojiGroups, emojiText, skinTones, withTone } from './emoji-library.js';

const rest = 300;
const rows = 24;
const kindName = 'Animated emoji';
const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const read = (key) => { try { const list = JSON.parse(localStorage.getItem(key)); return Array.isArray(list) ? list.filter((code) => animatedEmoji.has(code)) : []; } catch { return []; } };
const write = (key, list) => localStorage.setItem(key, JSON.stringify(list));
const plainCode = new Map(emojiGroups.flatMap(({ items }) => items.flatMap((item) => [[item.code, item], ...item.tones ? Object.keys(skinTones).filter(Boolean).map((tone) => [withTone(item.code, tone), item]) : []])));

// An older Windows has no picture for the newest emoji. Those show their name until they are loaded.
let ruler;
function drawnByWindows(text) {
  ruler ??= Object.assign(document.createElement('canvas'), { width: 24, height: 24 }).getContext('2d', { willReadFrequently: true });
  ruler.clearRect(0, 0, 24, 24);
  ruler.font = '16px "Segoe UI Emoji"';
  ruler.fillStyle = '#000';
  ruler.fillText(text, 1, 18);
  // A missing one is an empty box in the color of the text.
  return ruler.getImageData(0, 0, 24, 24).data.some((value, index) => index % 4 < 3 && value > 40);
}

export function createEmojiCards({ bridge, add, drag, flash, message }) {
  let here;
  let chosen = 'Faces';
  let tone = localStorage.getItem('emoji-tone') ?? '';
  if (!Object.hasOwn(skinTones, tone)) tone = '';
  let whole = false;
  let wanted = '';
  // Which kind of sticker is open in the tab.
  let kind = 'All';
  const favorites = new Set(read('emoji-favorites'));
  let recent = read('emoji-recent');
  let grid;
  let bar;
  let more;
  let tones;
  let part;

  const remember = (code) => { recent = [code, ...recent.filter((other) => other !== code)].slice(0, rows); write('emoji-recent', recent); };

  function card(code) {
    const name = animatedEmoji.get(code);
    const text = emojiText(code);
    const holder = make('div', 'emoji-card');
    const button = make('button', 'sticker emoji-sticker');
    button.type = 'button';
    button.draggable = true;
    const face = make('span', 'emoji-face', parseInt(code, 16) < 0x1fa70 || drawnByWindows(text) ? text : name);
    if (face.textContent === name) face.classList.add('is-name');
    button.append(face);
    const label = () => {
      holder.classList.toggle('is-away', !here?.has(code));
      button.title = here?.has(code) ? name : `${name} · not on this computer yet`;
      button.setAttribute('aria-label', button.title);
    };
    let timer;
    let over = false;
    async function play() {
      const loaded = here?.has(code);
      if (!loaded) holder.classList.add('is-loading');
      try {
        await bridge.emoji('get', code);
        here?.add(code);
        label();
        if (!over || holder.querySelector('img')) return;
        const picture = make('img');
        picture.alt = '';
        picture.draggable = false;
        picture.addEventListener('load', () => { if (over) button.classList.add('is-playing'); });
        picture.src = `cutroom://emoji/${code}`;
        button.append(picture);
      } catch (error) { if (over) say(message(error), true); } finally { holder.classList.remove('is-loading'); }
    }
    const come = () => { over = true; clearTimeout(timer); timer = setTimeout(play, here?.has(code) ? 60 : rest); };
    const go = () => { over = false; clearTimeout(timer); button.classList.remove('is-playing'); holder.querySelector('img')?.remove(); };
    holder.addEventListener('pointerenter', come);
    holder.addEventListener('pointerleave', () => { if (document.activeElement !== button) go(); });
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) come(); });
    button.addEventListener('blur', go);
    button.addEventListener('click', async () => {
      if (holder.classList.contains('is-adding')) return;
      holder.classList.add('is-loading', 'is-adding');
      try { if (await add(code)) { here?.add(code); remember(code); label(); say(''); } } catch (error) { say(message(error), true); }
      holder.classList.remove('is-loading', 'is-adding');
    });
    button.addEventListener('dragstart', (event) => { remember(code); drag(code, event.dataTransfer); });
    const star = make('button', 'look-star');
    star.type = 'button';
    const paintStar = () => {
      const on = favorites.has(code);
      star.textContent = on ? '★' : '☆';
      star.setAttribute('aria-pressed', String(on));
      star.title = on ? 'Remove from favorites' : 'Add to favorites';
      star.setAttribute('aria-label', `${star.title}: ${name}`);
      holder.classList.toggle('favorite', on);
    };
    star.addEventListener('click', () => {
      if (!favorites.delete(code)) favorites.add(code);
      write('emoji-favorites', [...favorites]);
      paintStar();
      paintBar();
    });
    paintStar();
    label();
    holder.append(button, star);
    return holder;
  }

  let status;
  function say(text, bad = false) { status.textContent = text; status.classList.toggle('error', bad); }

  // What is asked for: a search over everything, or one group.
  function codes() {
    if (wanted) {
      const all = emojiGroups.flatMap(({ items }) => items);
      const terms = wanted.split(/\s+/);
      return all.filter(({ words, code }) => terms.every((term) => words.includes(term)) || emojiText(code).includes(wanted)).map((item) => item.tones ? withTone(item.code, tone) : item.code);
    }
    if (kind === 'Favorites') return [...favorites];
    if (chosen === 'Recent') return recent;
    if (chosen === 'Favorites') return [...favorites];
    return emojiGroups.find(({ name }) => name === chosen).items.map((item) => item.tones ? withTone(item.code, tone) : item.code);
  }

  function paint() {
    const list = codes();
    const open = wanted || kind === 'Favorites' ? list.length > 0 : ['All', kindName].includes(kind);
    part.hidden = !open;
    if (!open) { grid.replaceChildren(); return false; }
    const shown = whole ? list : list.slice(0, rows);
    grid.replaceChildren(...shown.map(card));
    more.hidden = shown.length === list.length;
    more.textContent = `Show all ${list.length}`;
    bar.hidden = Boolean(wanted) || kind === 'Favorites';
    tones.hidden = !list.some((code) => plainCode.get(code)?.tones);
    return true;
  }

  function paintBar() {
    const names = [...recent.length ? ['Recent'] : [], ...favorites.size ? ['Favorites'] : [], ...emojiGroups.map(({ name }) => name)];
    if (!names.includes(chosen)) chosen = 'Faces';
    bar.replaceChildren(...names.map((name) => {
      const button = make('button', '', name);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(name === chosen));
      button.addEventListener('click', () => { chosen = name; whole = false; paintBar(); paint(); });
      return button;
    }));
  }

  // Puts the group into the Stickers tab, as a kind of its own.
  function show(tools) {
    part = make('section', 'emoji-part');
    part.id = 'animated-emoji';
    const heading = make('h2', '', 'Animated emoji');
    bar = make('div', 'look-groups emoji-groups');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Groups of animated emoji');
    tones = make('div', 'ink-choice');
    tones.replaceChildren(...Object.entries(skinTones).map(([key, [name, color]]) => {
      const dot = make('button');
      dot.type = 'button';
      dot.title = `Skin tone: ${name.toLowerCase()}`;
      dot.setAttribute('aria-label', dot.title);
      dot.setAttribute('aria-pressed', String(key === tone));
      dot.style.background = color;
      dot.addEventListener('click', () => {
        tone = key;
        localStorage.setItem('emoji-tone', tone);
        for (const other of tones.children) other.setAttribute('aria-pressed', String(other === dot));
        paint();
      });
      return dot;
    }));
    grid = make('div', 'sticker-grid emoji-grid');
    more = make('button', 'button secondary emoji-more');
    more.type = 'button';
    more.addEventListener('click', () => { whole = true; paint(); });
    status = make('p', 'emoji-status');
    status.setAttribute('role', 'status');
    const credit = make('p', 'emoji-credit', 'Animated emoji by Google, CC BY 4.0 ');
    const copy = make('button', '', 'Copy credit line');
    copy.type = 'button';
    copy.title = 'For the description of your video. The license asks for it';
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(emojiCredit); flash('Copied. Paste the line into the description of your video.'); } catch { flash('The line could not be copied.', true); } });
    credit.append(copy);
    part.append(heading, bar, tones, grid, more, status, credit);
    const nothing = tools.querySelector('.sticker-jumps').nextElementSibling;
    nothing.after(part);
    const kinds = tools.querySelector('.sticker-kinds');
    const mine = make('button', '', kindName);
    mine.type = 'button';
    mine.setAttribute('aria-pressed', 'false');
    kinds.children[1].after(mine);
    wanted = '';
    kind = 'All';
    whole = false;
    chosen = favorites.size ? 'Favorites' : 'Faces';
    kinds.addEventListener('filtered', ({ detail }) => {
      wanted = detail.wanted;
      kind = detail.chosen;
      whole = false;
      if (paint()) nothing.hidden = true;
    });
    paintBar();
    paint();
    reload();
  }

  // After files were removed.
  const reload = () => bridge.emoji('list').then((list) => { here = new Set(list); if (part?.isConnected) paint(); }).catch(() => {});
  return { show, reload };
}
