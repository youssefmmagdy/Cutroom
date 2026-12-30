// The list where a font is chosen, for texts, captions and the brand kit. It stands in front of an ordinary <select>, which keeps the value.
import { captionFonts, installedFonts, registerFonts } from './caption-styles.js';
import { fontGroups, fontsIn, inKilobytes, onlineFonts } from './font-library.js';
import { forgetFont, reachFont } from './text-layer.js';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };

// Knows which fonts are here, and loads others. `changed` is called when a font came or went.
export function createFontLoader({ bridge, changed }) {
  const here = new Set();
  const listeners = new Set();
  bridge.onFont((news) => { if (news.ready) arrive(news.ready); else for (const listener of listeners) listener(news); });
  async function arrive(name) {
    if (here.has(name)) return;
    here.add(name);
    registerFonts([name]);
    forgetFont(name);
    await reachFont(name);
    changed(name);
  }
  const known = bridge.onlineFonts('list').then(async (names) => { for (const name of names) { here.add(name); registerFonts([name]); forgetFont(name); } if (names.length) changed(); }).catch(() => {});
  return {
    here, known,
    async get(name, tell = () => {}) {
      if (here.has(name)) return;
      const listener = (news) => { if (news.name === name) tell(news.fraction); };
      listeners.add(listener);
      try { await bridge.onlineFonts('get', name); await arrive(name); } finally { listeners.delete(listener); }
    },
    // After fonts were removed.
    gone(names) { for (const name of names) { here.delete(name); installedFonts.delete(name); forgetFont(name); for (const face of [...document.fonts]) if (face.family.replaceAll('"', '') === name) document.fonts.delete(face); } if (names.length) changed(); }
  };
}

function drawing({ box: [width, height], drawn }) {
  const space = 'http://www.w3.org/2000/svg';
  const picture = document.createElementNS(space, 'svg');
  picture.setAttribute('viewBox', `-1 -1 ${width + 2} ${height + 2}`);
  picture.setAttribute('aria-hidden', 'true');
  // 64 units of a drawing are the size of its font.
  const size = Math.min(23 / 64, 25 / height, 205 / width);
  picture.setAttribute('width', (width * size).toFixed(1));
  picture.setAttribute('height', (height * size).toFixed(1));
  const line = document.createElementNS(space, 'path');
  line.setAttribute('d', drawn);
  picture.append(line);
  return picture;
}

export function createFontPicker({ loader, message }) {
  const panel = make('div', 'font-panel');
  panel.id = 'font-panel';
  panel.popover = 'auto';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Choose a font');
  const search = Object.assign(make('input', 'sticker-search'), { type: 'search', placeholder: 'Search fonts' });
  search.setAttribute('aria-label', 'Search fonts');
  const jumps = make('div', 'look-groups emoji-groups');
  const list = make('div', 'font-list');
  const status = make('p', 'emoji-status');
  status.setAttribute('role', 'status');
  panel.append(search, jumps, status, list);
  document.body.append(panel);
  let target;
  let group = 'All';
  // The last wish counts when several fonts are loading.
  let wish;

  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('error', bad); };
  function use(name) {
    const { select } = target;
    if (![...select.options].some(({ value }) => value === name)) select.add(new Option(name, name));
    select.value = name;
    for (const kind of ['input', 'change']) select.dispatchEvent(new Event(kind, { bubbles: true }));
    target.paint();
  }

  function row(name) {
    const font = onlineFonts.get(name);
    const away = font && !installedFonts.has(name);
    const button = make('button', 'font-row');
    button.type = 'button';
    button.dataset.font = name;
    button.setAttribute('aria-pressed', String(target.select.value === name));
    button.title = away ? `${name} · ${inKilobytes(font.size)} to load, once` : name;
    button.setAttribute('aria-label', button.title);
    if (font) button.append(drawing(font));
    else { const text = make('span', '', name); text.style.fontFamily = `"${name}"`; button.append(text); }
    if (away) button.append(make('small', '', `↓ ${inKilobytes(font.size)}`));
    button.addEventListener('click', async () => {
      const chosenFor = target;
      wish = name;
      if (away) {
        const bar = make('progress');
        bar.max = 1;
        bar.value = 0;
        bar.setAttribute('aria-label', `Loading ${name}`);
        button.classList.add('is-loading');
        button.querySelector('small').replaceWith(bar);
        say(`Loading ${name}…`);
        try { await loader.get(name, (fraction) => { bar.value = fraction; }); } catch (error) { say(message(error), true); paint(); return; }
        say('');
      }
      if (wish !== name || target !== chosenFor) return;
      use(name);
      panel.hidePopover();
    });
    return button;
  }

  function plain() {
    const button = make('button', 'font-row');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(!target.select.value));
    button.append(make('span', '', target.none));
    button.addEventListener('click', () => { wish = ''; use(''); panel.hidePopover(); });
    return button;
  }

  function paint() {
    const wanted = search.value.trim().toLowerCase();
    const online = [...onlineFonts.values()];
    const loaded = online.filter(({ name }) => loader.here.has(name)).map(({ name }) => name);
    const own = [...installedFonts].filter((name) => !captionFonts.includes(name) && !onlineFonts.has(name)).sort((a, b) => a.localeCompare(b));
    const parts = [['Suggested', captionFonts], ['Loaded', loaded], ...fontGroups.map((title) => [title, online.filter((font) => font.group === title).map(({ name }) => name)]), ['On this computer', own]]
      .filter(([, names]) => names.length);
    jumps.hidden = Boolean(wanted);
    jumps.replaceChildren(...['All', ...parts.map(([title]) => title)].map((title) => {
      const button = make('button', '', title);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(title === group));
      button.addEventListener('click', () => { group = title; paint(); list.scrollTop = 0; });
      return button;
    }));
    const seen = new Set();
    // A search also finds a whole group: “arabic” shows all fonts with Arabic letters.
    const fits = (name, title) => `${name} ${title} ${onlineFonts.get(name)?.arabic ? 'arabic' : ''}`.toLowerCase().includes(wanted);
    list.replaceChildren(...parts.filter(([title]) => wanted || group === 'All' || title === group).flatMap(([title, names]) => {
      const shown = wanted ? names.filter((name) => fits(name, title) && !seen.has(name) && seen.add(name)) : names;
      return shown.length ? [make('h3', '', title), ...shown.map(row)] : [];
    }));
    if (!list.childElementCount) list.append(make('p', '', 'No font has this name.'));
    if (target.none && !wanted && group === 'All') list.prepend(plain());
  }

  search.addEventListener('input', () => { list.scrollTop = 0; paint(); });
  panel.addEventListener('keydown', (event) => {
    // The shortcuts of the editor rest while a font is chosen.
    event.stopPropagation();
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const rows = [...list.querySelectorAll('.font-row')];
    const at = rows.indexOf(document.activeElement);
    if (event.key === 'ArrowUp' && at === 0) search.focus();
    else rows[Math.max(0, Math.min(rows.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus();
  });
  panel.addEventListener('toggle', (event) => { if (event.newState === 'closed') { target?.button.setAttribute('aria-expanded', 'false'); if (panel.contains(document.activeElement) || document.activeElement === document.body) target?.button.focus({ preventScroll: true }); } });

  // Puts the list in front of a <select>. `none` is the name of the choice without a font of its own, if there is one.
  function dress(select, none = '') {
    const button = make('button', 'font-button');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    const paintButton = () => {
      const name = select.value;
      const absent = onlineFonts.has(name) && !installedFonts.has(name);
      button.textContent = absent ? `${name} (not loaded)` : name || none || 'Choose a font';
      button.setAttribute('aria-label', `Font: ${button.textContent}`);
      button.style.fontFamily = name && `"${name}"`;
      button.disabled = select.matches(':disabled');
    };
    const mine = { select, button, none, paint: paintButton };
    select.classList.add('font-native');
    select.after(button);
    select.addEventListener('fontshown', paintButton);
    button.addEventListener('click', (event) => {
      event.preventDefault();
      target = mine;
      search.value = '';
      group = 'All';
      say('');
      paint();
      panel.showPopover();
      button.setAttribute('aria-expanded', 'true');
      const box = button.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = panel;
      panel.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, box.right - width))}px`;
      panel.style.top = `${box.bottom + 4 + height < innerHeight ? box.bottom + 4 : Math.max(8, Math.min(innerHeight - height - 8, box.top - height - 4))}px`;
      search.focus();
      list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
    });
    paintButton();
  }
  return { dress, paint: () => { if (panel.matches(':popover-open')) paint(); } };
}

// Says when a project needs fonts that are not on this computer, and loads them.
export function createFontNotice({ loader, project, confirm, flash, message }) {
  const bar = make('div', 'font-notice');
  bar.setAttribute('role', 'status');
  bar.hidden = true;
  const text = make('span');
  const load = make('button', 'button primary');
  load.type = 'button';
  const close = make('button', 'button secondary', 'Not now');
  close.type = 'button';
  bar.append(text, load, close);
  document.body.append(bar);
  let quiet = '';
  const missing = (from = project()) => [...fontsIn(from)].filter((name) => !installedFonts.has(name)).sort();
  const size = (names) => inKilobytes(names.reduce((sum, name) => sum + onlineFonts.get(name).size, 0));
  const words = (names) => names.length === 1 ? `the font ${names[0]}, which is` : `${names.length} fonts that are`;
  const all = (names) => names.length === 1 ? '' : ` (${names.join(', ')})`;

  async function get(names) {
    for (const [index, name] of names.entries()) await loader.get(name, (fraction) => { text.textContent = `Loading ${name}… ${Math.round((index + fraction) / names.length * 100)}%`; });
  }
  function paint() {
    const names = missing();
    bar.hidden = !names.length || names.join() === quiet;
    if (!bar.hidden) text.textContent = `This project uses ${words(names)} not on this computer${all(names)}. Until then a similar one is shown.`;
    load.textContent = names.length === 1 ? `Load it (${size(names)})` : `Load them (${size(names)})`;
  }
  load.addEventListener('click', async () => {
    load.disabled = true;
    try { await get(missing()); } catch (error) { flash(message(error), true); }
    load.disabled = false;
    paint();
  });
  close.addEventListener('click', () => { quiet = missing().join(); paint(); });
  return {
    paint,
    // Whether an export can start. Asks for the fonts it needs.
    async ready(from) {
      await loader.known;
      const names = missing(from);
      if (!names.length) return true;
      if (!await confirm(names.length === 1 ? `Load the font ${names[0]} first?` : `Load ${names.length} fonts first?`, `This project uses ${words(names)} not on this computer${all(names)}. The export needs ${names.length === 1 ? 'it' : 'them'}: ${size(names)}, once.`, 'Load and go on')) return false;
      await get(names);
      paint();
      return true;
    }
  };
}
