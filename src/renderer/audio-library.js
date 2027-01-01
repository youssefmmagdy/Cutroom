// The Audio tab: its parts on the left, sounds in rows next to them, and a small player below.
import { icon } from './icons.js';
import { librarySounds, soundGroups, soundUrl } from './sound-library.js';

const favoritesKey = 'favorite-sounds';
const menu = [
  { id: 'import', name: 'Import' },
  { name: 'Yours', parts: { mine: 'Your sounds', favorites: 'Favorites' } },
  { name: 'Generate', parts: { speech: 'Text to speech', maker: 'AI sounds' } },
  { id: 'halal', name: 'Halal music' },
  { name: 'Sound effects', parts: { all: 'All', ...soundGroups } },
  { id: 'mix', name: 'Clip audio' }
];
const names = Object.fromEntries(menu.flatMap(({ id, name, parts }) => parts ? Object.entries(parts) : [[id, name]]));
// These parts are forms that are in the page already. Each has its own fold, which stays open here.
const forms = { speech: 'speech', maker: 'sound-maker' };

function readFavorites() {
  try { return new Set(JSON.parse(localStorage.getItem(favoritesKey)) ?? []); } catch { return new Set(); }
}

function clock(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function element(kind, className, text) {
  const made = document.createElement(kind);
  if (className) made.className = className;
  if (text !== undefined) made.textContent = text;
  if (kind === 'button') made.type = 'button';
  return made;
}

function iconButton(className, name, label) {
  const made = element('button', className);
  made.innerHTML = `<i class="dynamic-icon">${icon(name)}</i>`;
  made.title = label;
  made.setAttribute('aria-label', label);
  return made;
}

export function createAudioLibrary({ apply, drag, own, mix }) {
  const get = (id) => document.getElementById(id);
  const panel = get('library-panel');
  const tools = get('library-tools');
  const nav = get('audio-nav');
  const favorites = readFavorites();
  const inOrder = Object.keys(soundGroups);
  const builtIn = librarySounds.map(([id, { name, detail, group, length }]) => ({ id, name, detail, group, length })).sort((a, b) => inOrder.indexOf(a.group) - inOrder.indexOf(b.group));
  let mine = [];
  let view = 'all';
  let shown = false;

  // Listening. The row that plays and the player below show the same sound.
  const player = new Audio();
  player.volume = 0.7;
  let playing;

  function paintPlayer() {
    const bar = get('sound-player');
    bar.hidden = !playing;
    if (!playing) return;
    const length = Number.isFinite(player.duration) ? player.duration : playing.length;
    get('player-name').textContent = playing.name;
    get('player-time').textContent = `${clock(player.currentTime)} / ${clock(Math.max(1, Math.round(length)))}`;
    get('player-seek').max = length;
    get('player-seek').value = player.currentTime;
    const label = player.paused ? 'Play' : 'Pause';
    if (get('player-toggle').title !== label) {
      get('player-toggle').title = label;
      get('player-toggle').setAttribute('aria-label', label);
      get('player-toggle').innerHTML = `<i class="dynamic-icon">${icon(player.paused ? 'play' : 'pause')}</i>`;
    }
  }

  function paintRows() {
    for (const row of tools.querySelectorAll('.sound-card')) {
      const now = row.dataset.sound === playing?.id;
      const glyph = now && !player.paused ? 'pause' : now ? 'play' : 'wave';
      row.classList.toggle('playing', now);
      const art = row.querySelector('.library-art');
      if (art.dataset.glyph !== glyph) { art.dataset.glyph = glyph; art.innerHTML = icon(glyph); }
    }
  }

  function toggle(sound = playing) {
    if (sound.id !== playing?.id) {
      playing = sound;
      player.src = soundUrl(sound.id);
    } else if (!player.paused) { player.pause(); return; }
    player.play().catch(() => {});
  }

  function silence() {
    player.pause();
    playing = undefined;
    paintPlayer();
    paintRows();
  }

  for (const event of ['play', 'pause', 'ended']) player.addEventListener(event, () => { paintPlayer(); paintRows(); });
  for (const event of ['timeupdate', 'loadedmetadata']) player.addEventListener(event, paintPlayer);
  get('player-toggle').addEventListener('click', () => toggle());
  get('player-seek').addEventListener('input', () => { player.currentTime = get('player-seek').valueAsNumber; });
  get('player-close').addEventListener('click', silence);

  function rowOf(sound) {
    const { id, name, detail, length, key } = sound;
    const row = element('div', 'sound-card');
    row.dataset.sound = id;
    const listen = element('button', 'library-card');
    listen.title = `Listen to ${name}`;
    listen.draggable = true;
    const art = element('span', 'library-art');
    art.setAttribute('aria-hidden', 'true');
    listen.append(art, element('strong', '', name), element('small', '', [detail, clock(Math.max(1, Math.round(length)))].filter(Boolean).join(' · ')));
    listen.addEventListener('click', () => toggle(sound));
    listen.dataset.card = `sounds:${id}`;
    listen.addEventListener('dragstart', (event) => { player.pause(); drag('sounds', id, event.dataTransfer); });

    const star = element('button', 'sound-star');
    const paintStar = () => {
      const on = favorites.has(id);
      star.textContent = on ? '★' : '☆';
      star.title = on ? 'Remove from favorites' : 'Add to favorites';
      star.setAttribute('aria-pressed', String(on));
      star.setAttribute('aria-label', `${star.title}: ${name}`);
    };
    star.addEventListener('click', () => {
      if (!favorites.delete(id)) favorites.add(id);
      localStorage.setItem(favoritesKey, JSON.stringify([...favorites]));
      if (view === 'favorites') paint();
      else paintStar();
    });
    paintStar();

    const add = iconButton('media-add', 'plus', `Add ${name} at the playhead`);
    add.addEventListener('click', () => { player.pause(); apply('sounds', id); });
    row.append(listen);
    if (key) {
      const away = iconButton('sound-remove', 'x', `Remove ${name} from your sounds. Projects that use it keep it.`);
      away.addEventListener('click', async () => {
        if (playing?.id === id) silence();
        const left = await own.remove(key);
        if (left) setOwn(left);
      });
      row.append(away);
    }
    row.append(star, add);
    return row;
  }

  // The search looks through everything, whatever part is open.
  const search = element('input', 'sticker-search');
  search.type = 'search';
  search.placeholder = 'Search sounds';
  search.setAttribute('aria-label', 'Search sounds');
  const list = element('div', 'sound-list');
  search.addEventListener('input', () => { paint(); panel.scrollTop = 0; });

  function work(label, task, tip = '') {
    const button = element('button', 'button secondary', label);
    button.title = tip;
    button.addEventListener('click', async () => {
      const kept = await task();
      if (kept) setOwn(kept);
    });
    return button;
  }

  const inPart = {
    mine: { rows: () => mine.filter(({ halal }) => !halal), note: 'Sound files you add here are ready in every project.', button: () => work('Add sounds', () => own.add(false)) },
    halal: { rows: () => mine.filter(({ halal }) => halal), note: 'Your own nasheeds and vocal backgrounds, ready in every project. Check that you may use them in your videos.', button: () => work('Add halal tracks', () => own.add(true)) },
    favorites: { rows: () => [...mine, ...builtIn].filter(({ id }) => favorites.has(id)), empty: 'Press the star of a sound to keep it here.' },
    all: { rows: () => builtIn }
  };

  function paint() {
    if (!shown || panel.dataset.view !== 'list' || view === 'mix') return;
    const wanted = search.value.trim().toLowerCase();
    const { rows, note, button, empty } = inPart[view] ?? { rows: () => builtIn.filter(({ group }) => group === view) };
    const found = wanted ? [...mine, ...builtIn].filter(({ name, detail = '', group }) => `${name} ${detail} ${soundGroups[group] ?? ''}`.toLowerCase().includes(wanted)) : rows();
    const text = wanted ? found.length ? '' : 'No sound has this name.' : found.length ? '' : note ?? empty ?? '';
    list.replaceChildren(element('h2', '', wanted ? 'Search results' : names[view]), ...text ? [element('p', '', text)] : [], ...!wanted && button ? [button()] : [], ...found.flatMap((sound, index) => [...view === 'all' && !wanted && sound.group !== found[index - 1]?.group ? [element('h3', '', soundGroups[sound.group])] : [], rowOf(sound)]));
    paintRows();
  }

  function setOwn(sounds) {
    mine = sounds.map(({ key, name, duration, halal }) => ({ id: `mine-${key}`, key, name, length: duration, halal }));
    paint();
  }

  function paintMenu() {
    for (const button of nav.querySelectorAll('[data-part]')) button.setAttribute('aria-current', String(button.dataset.part === view));
  }

  function show(part) {
    view = part;
    search.value = '';
    paintMenu();
    const form = forms[part];
    panel.dataset.view = form ? part : part === 'import' ? 'import' : 'list';
    if (form) get(form).open = true;
    tools.hidden = Boolean(form);
    if (part === 'import') tools.replaceChildren(work('Keep selected for all projects', own.keep, 'Puts the audio files you selected above into Your sounds'));
    else if (part === 'mix') tools.replaceChildren(...mix());
    else { tools.replaceChildren(search, list); paint(); }
    panel.scrollTop = 0;
  }

  // One part of the menu is unfolded at a time.
  const folds = [];
  for (const { id, name, parts } of menu) {
    const button = element('button', 'audio-part', name);
    if (!parts) {
      button.dataset.part = id;
      button.addEventListener('click', () => show(id));
      nav.append(button);
      continue;
    }
    const inside = element('div', 'audio-parts');
    button.insertAdjacentHTML('beforeend', `<i class="dynamic-icon">${icon('chevron-down')}</i>`);
    const unfold = (open) => { inside.hidden = !open; button.setAttribute('aria-expanded', String(open)); };
    inside.append(...Object.entries(parts).map(([part, label]) => {
      const choice = element('button', '', label);
      choice.dataset.part = part;
      choice.addEventListener('click', () => show(part));
      return choice;
    }));
    button.addEventListener('click', () => {
      const open = inside.hidden;
      for (const fold of folds) fold(false);
      unfold(open);
      if (open && !Object.hasOwn(parts, view)) show(Object.keys(parts)[0]);
    });
    folds.push(unfold);
    unfold(Object.hasOwn(parts, view));
    nav.append(button, inside);
  }

  return {
    open() {
      shown = true;
      nav.hidden = false;
      show(view);
      own.list().then(setOwn, () => {});
    },
    close() {
      shown = false;
      nav.hidden = true;
      delete panel.dataset.view;
      silence();
    },
    show: (part) => { if (shown) show(part); },
    setOwn,
    stop: () => player.pause()
  };
}
