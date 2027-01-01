// One field that finds everything: tools, settings, the library, what was said, and places in the project. Ctrl+K opens it.
// The list is made when the field opens for the first time, so starting the app takes no longer.
import { libraryCards } from './editing-library.js';
import { icon } from './icons.js';
import { otherNames } from './other-names.js';
import { everyDay, libraryEntries, sorts, toolEntries, weightOf, whyNotCommand, whyNotLibrary, whyNotMenu } from './search-entries.js';
import { because, plain, prepared, ranked } from './search-match.js';
import { comesWith, hiddenBy, nameIn, readSettings } from './setting-list.js';
import { timelineFormats } from './timelines.js';

const $ = (id) => document.getElementById(id);
const recentKey = 'search-recent';
const shownAtOnce = 40;
const kindNames = { video: 'Clip', audio: 'Sound', title: 'Text', filter: 'Filter', effect: 'Effect' };
const holderNames = { video: 'a video', audio: 'a sound', title: 'a text', filter: 'a filter', effect: 'an effect' };
const icons = { command: 'bolt', menu: 'bolt', setting: 'sliders', choice: 'sliders', transitions: 'transition', effects: 'sparkles', filters: 'palette', moves: 'bolt', texts: 'text', templates: 'play-square', layouts: 'layout', animations: 'sparkles',
  stickers: 'sticker', emoji: 'sticker', sounds: 'wave', looks: 'captions', backgrounds: 'image', card: 'library', caption: 'speech', title: 'text', chapter: 'flag', project: 'film', place: 'arrow-right' };
// Small windows of the page, with the button that opens them.
const popups = [['canvas-settings', 'canvas-button', 'Project › Canvas'], ['mixer', 'mixer-open', 'Project › Mixer'], ['guides-menu', 'guides-open', 'Preview › Guides'], ['compare-menu', 'compare-more', 'Preview › Compare']];
// Buttons of the window that are no commands and stand in no menu.
const buttons = [['export', 'Export video', 'Window'], ['claude-toggle', 'AI chat', 'Window'], ['claude-app', 'Connect Claude or Codex', 'Window'], ['mixer-open', 'Mixer', 'Window'], ['canvas-button', 'Canvas', 'Window'], ['save-cover', 'Save this frame as an image', 'Preview'], ['preview-audio', 'Mute the preview', 'Preview'], ['drag-tool', 'How dragging an edge works', 'Timeline']];

function element(tag, className, text) {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text !== undefined) made.textContent = text;
  if (tag === 'button') made.type = 'button';
  return made;
}

// `app` is what the editor gives: how things stand, and what can be done. See the end of editor.js.
export function createCommandSearch(app) {
  const dialog = element('dialog', 'command-search');
  dialog.id = 'command-search';
  dialog.setAttribute('aria-label', 'Search for everything');
  dialog.innerHTML = `<div class="search-field"><i class="dynamic-icon">${icon('search')}</i><input id="search-words" type="text" role="combobox" aria-expanded="true" aria-controls="search-list" aria-label="Search for everything" placeholder="Search tools, settings, looks, sounds and words that were said" autocomplete="off" spellcheck="false" dir="auto" maxlength="120"><kbd>Esc</kbd></div>
    <div class="search-sorts" role="group" aria-label="What to search"></div><div class="search-list" id="search-list" role="listbox" aria-label="Found"></div><p class="search-foot" role="status"></p>`;
  document.body.append(dialog);
  const field = dialog.querySelector('input');
  const list = dialog.querySelector('.search-list');
  const foot = dialog.querySelector('.search-foot');
  const chips = dialog.querySelector('.search-sorts');
  let steady;
  let entries = [];
  let byId = new Map();
  let rows = [];
  let at = 0;
  let only = '';
  let now;
  let turn = 0;
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(recentKey)) ?? []; } catch {}
  if (!Array.isArray(recent)) recent = [];

  const ready = (entry) => prepared(entry, [...entry.others ?? [], ...otherNames[entry.id] ?? []]);

  // ---- What there is

  // Where each part of the settings is open: the kind of item, its tab and the part of the tab.
  const homes = new Map();
  for (const [kind, tabs] of Object.entries(app.tabs)) for (const [tab, parts] of Object.entries(tabs)) {
    for (const [part, sections] of Array.isArray(parts) ? [[undefined, parts]] : Object.entries(parts)) for (const id of sections) homes.set(id, [...homes.get(id) ?? [], { kind, tab, part }]);
  }
  const wayTo = ({ kind, tab, part }) => [kindNames[kind], tab !== kindNames[kind] && !(kind === 'video' && tab === 'Video') && tab, part].filter(Boolean).join(' › ');

  // Reading the window takes a moment, so the list stays as long as the parts of the settings are the same.
  let settings = [];
  let parts;
  function settingEntries() {
    // Some labels are other words for another kind of item.
    const count = `${now.kind} ${document.querySelectorAll('.inspector :is(label, button, summary), .popup :is(label, button), dialog label').length}`;
    if (count !== parts || settings.some(({ element: one }) => !one.isConnected)) settings = readAll().map(ready);
    parts = count;
    return settings;
  }
  function readAll() {
    const found = [];
    for (const [id, all] of homes) found.push(...readSettings($(id), { where: wayTo(all[0]) }).map((entry) => ({ ...entry, homes: all, section: $(id) })));
    for (const [id, mode, where] of [['caption-content', 'caption-text-mode', 'Captions'], ['caption-appearance', 'caption-appearance-mode', 'Captions › Appearance']]) found.push(...readSettings($(id), { where }).map((entry) => ({ ...entry, mode, section: $(id) })));
    for (const [id, opener, where] of popups) found.push(...readSettings($(id), { where }).map((entry) => ({ ...entry, opener, section: $(id) })));
    found.push(...readSettings($('export-dialog'), { where: 'Export' }).map((entry) => ({ ...entry, opener: 'export', section: $('export-dialog'), later: true })));
    found.push(...readSettings(document.querySelector('.timeline-tools'), { id: 'timeline-tools', where: 'Timeline' }).filter(({ element: one }) => !one.matches('button')).map((entry) => ({ ...entry, section: document.querySelector('.timeline-tools') })));
    return found;
  }

  function placeEntries() {
    const place = (id, name, where, run, more = {}) => ({ id, kind: 'place', sort: 'place', name, where, run, ...more });
    const open = { why: () => now.home ? 'Open a project first.' : '' };
    return [
      ...[...document.querySelectorAll('[data-library]')].map((tab) => place(`library:${tab.dataset.library}`, nameIn(tab), 'Library tab', () => app.library(tab.dataset.library), open)),
      ...[...document.querySelectorAll('#audio-nav [data-part]')].map((part) => place(`audio:${part.dataset.part}`, part.textContent.trim(), 'Library › Audio', () => app.library('audio', part.dataset.part), open)),
      ...Object.entries(app.tabs).flatMap(([kind, tabs]) => Object.entries(tabs).flatMap(([tab, parts]) => (Array.isArray(parts) ? [undefined] : Object.keys(parts)).map((part) => {
        const home = { kind, tab, part };
        return place(`tab:${[kind, tab, part].filter(Boolean).join(':')}`, part && part !== 'Basic' ? part : tab, `Settings › ${wayTo(home)}`, () => app.setting(home), { why: () => whyNotHome([home]) });
      }))),
      ...[...document.querySelectorAll('[data-project]:not([data-command])')].map((item) => place(`project:${item.dataset.project}`, nameIn(item).replace(/…$/, ''), 'Project menu', () => app.project(item.dataset.project),
        { why: () => now.home && ['rename', 'versions', 'pack', 'find-missing', 'brand', 'home'].includes(item.dataset.project) ? 'Open a project first.' : '' })),
      ...[['copy', 'Duplicate this timeline'], ...Object.entries(timelineFormats).map(([mode, name]) => [mode, `Duplicate the timeline in ${name}`])].map(([id, name]) => place(`timelines:${id}`, name, 'Timelines', () => app.timelines(id), open)),
      place('markers:list', 'List of markers', 'Timeline', () => app.markers(), open),
      place('media:folder', 'New folder in the library', 'Library › Media', () => { app.library('media'); $('media-new-folder').click(); }, open),
      place('media:unused', 'Files that are not used', 'Library › Media', () => { app.library('media'); $('media-view').value = 'unused'; $('media-view').dispatchEvent(new Event('change', { bubbles: true })); },
        { why: () => now.home ? 'Open a project first.' : $('media-tools').hidden ? 'The library has only a few files.' : '' }),
      ...buttons.map(([id, name, where]) => place(`window:${id}`, name, where, () => (id === 'claude-app' ? document.querySelector('[data-claude-app]') : $(id)).click(), { why: () => id === 'claude-app' ? '' : now.home ? 'Open a project first.' : $(id).disabled ? 'There is nothing on the timeline yet.' : '' }))
    ];
  }

  const spoken = new WeakMap();
  function said() {
    const line = (item, kind, text, start) => {
      if (!spoken.has(item)) spoken.set(item, prepared({ kind, sort: 'said', exact: true, name: text.replace(/\s+/g, ' ').trim() }));
      return Object.assign(spoken.get(item), { id: `said:${item.id}`, start, where: `${kind === 'caption' ? 'Caption' : 'Text'} · ${app.clock(start)}`, run: () => app.goTo(start, kind === 'title' ? item.id : undefined) });
    };
    return [...now.captions.map((cue) => line(cue, 'caption', cue.second ? `${cue.text} ${typeof cue.second === 'string' ? cue.second : cue.second.text ?? ''}` : cue.text, cue.start)), ...now.titles.map(({ clip, start }) => line(clip, 'title', clip.text, start))]
      .filter(({ name }) => name).sort((a, b) => a.start - b.start);
  }
  const chapters = () => now.markers.filter(({ name }) => name).map(({ time, name }) => ({ id: `chapter:${time}`, kind: 'chapter', sort: 'place', name, where: `Chapter · ${app.clock(time)}`, run: () => app.goTo(time) }));

  const timelines = () => now.timelines.map(({ id, name }) => ({ id: `timeline:${id}`, kind: 'chapter', sort: 'place', name, where: 'Another timeline', run: () => app.timeline(id) }));

  function gather(late = []) {
    steady ??= [...toolEntries(), ...libraryEntries({ tabs: libraryCards, ink: localStorage.getItem('sticker-ink') ?? undefined }), ...placeEntries()].map(ready);
    entries = [...steady, ...settingEntries(), ...chapters().map(ready), ...timelines().map(ready), ...late.map(ready), ...said()];
    byId = new Map(entries.map((entry) => [entry.id, entry]));
  }

  // What the main process knows comes a moment later: the projects and the sounds of this person.
  async function gatherLate() {
    const mine = turn;
    const [projects, sounds] = await Promise.all([app.recent().catch(() => []), app.sounds().catch(() => [])]);
    if (mine !== turn || !dialog.open) return;
    const late = [...projects.map(({ id, name, missing }) => ({ id: `recent:${id}`, kind: 'project', sort: 'place', name, where: 'Project', why: () => missing ? 'Its file was moved or deleted.' : '', run: () => app.project('recent', id) })),
      ...sounds.map(({ key, name }) => ({ id: `sounds:mine-${key}`, kind: 'sounds', sort: 'library', name, where: 'Your sounds', item: ['sounds', `mine-${key}`] }))].map(ready);
    entries.push(...late);
    for (const entry of late) byId.set(entry.id, entry);
    if (late.length) paint(rows[at]);
  }

  // ---- What can be used

  function whyNotHome(all) {
    if (now.home) return 'Open a project first.';
    const there = all.find(({ kind }) => now.holders[kind]);
    if (!there) return `Select ${[...new Set(all.map(({ kind }) => holderNames[kind]))].join(' or ')} first.`;
    return all.some((home) => now.offers(home)) ? '' : { Audio: 'This clip has no sound.', Speed: 'A held picture has no speed.', Tracking: 'For a picture, a sticker or a text on a row above the main video.' }[there.tab] ?? 'Not for the selected item.';
  }
  function whyNotSetting(entry) {
    if (entry.homes) {
      const why = whyNotHome(entry.homes);
      // How things stand is only painted for the selected item.
      if (why || !entry.homes.some(({ kind }) => kind === now.kind)) return why;
    } else if (now.home) return 'Open a project first.';
    if (entry.opener && $(entry.opener).disabled) return 'There is nothing on the timeline yet.';
    if (entry.later) return '';
    const part = hiddenBy(entry.element, entry.section);
    if (!part) return '';
    const with_ = comesWith(part);
    return with_ ? `Only there after another choice at “${with_}”.` : 'Not for the selected item.';
  }
  const why = (entry) => entry.why ? entry.why() : entry.kind === 'command' ? whyNotCommand(entry.action, now) : entry.kind === 'menu' ? whyNotMenu(entry, now)
    : entry.sort === 'setting' ? whyNotSetting(entry) : entry.sort === 'library' ? whyNotLibrary(entry, now) : '';

  function run(entry) {
    if (entry.run) return entry.run();
    if (entry.kind === 'command') return app.command(entry.action);
    if (entry.kind === 'menu') return app.menu(entry.action);
    if (entry.kind === 'animations') return app.animation(entry.part, entry.choices);
    if (entry.item) return app.add(...entry.item);
    const home = entry.homes?.find((one) => one.kind === now.kind && now.offers(one)) ?? entry.homes?.find((one) => now.offers(one));
    // Choosing another item can draw its settings anew, so the field is looked for again.
    const find = () => entry.element.isConnected ? entry.element : readSettings(entry.section, { id: entry.id.split(':')[1] }).find(({ id }) => id === entry.id)?.element;
    return app.setting({ ...home, mode: entry.mode, opener: entry.opener, section: entry.section }, find, entry.kind === 'choice');
  }

  // ---- The list

  function lit(name, typed) {
    const holder = element('span', 'search-name');
    holder.dir = 'auto';
    const from = typed ? name.toLowerCase().indexOf(typed.toLowerCase()) : -1;
    if (from < 0) holder.textContent = name;
    else holder.append(name.slice(0, from), element('mark', '', name.slice(from, from + typed.length)), name.slice(from + typed.length));
    return holder;
  }

  function row(entry, index, typed) {
    const made = element('div', 'search-row');
    made.id = `search-${index}`;
    made.role = 'option';
    made.dataset.at = index;
    made.dataset.id = entry.id;
    const sign = element('i', 'dynamic-icon');
    if (entry.sign) sign.textContent = entry.sign; else sign.innerHTML = icon(icons[entry.kind] ?? 'arrow-right');
    const reason = why(entry);
    made.setAttribute('aria-disabled', String(Boolean(reason)));
    const other = because(entry, typed);
    const home = entry.homes?.find(({ kind }) => kind === now.kind);
    const fold = entry.homes ? entry.where.slice(wayTo(entry.homes[0]).length) : '';
    const about = element('small', '', reason || (home ? wayTo(home) + fold : entry.where));
    const words = element('span', 'search-text');
    // What is gray shows its reason at the right, so its place stands beside the name.
    const beside = other || (reason ? entry.where : '');
    words.append(lit(entry.name, typed), ...beside ? [element('em', '', beside)] : []);
    made.append(sign, words, about);
    const key = entry.command && app.keyOf(entry.command);
    if (key) made.append(element('kbd', '', key));
    return made;
  }

  function choose(index, scroll = true) {
    list.querySelector('[aria-selected=true]')?.setAttribute('aria-selected', 'false');
    at = Math.max(0, Math.min(index, rows.length - 1));
    const chosen = $(`search-${at}`);
    chosen?.setAttribute('aria-selected', 'true');
    if (scroll) chosen?.scrollIntoView({ block: 'nearest' });
    if (chosen) field.setAttribute('aria-activedescendant', chosen.id); else field.removeAttribute('aria-activedescendant');
  }

  function paint(keep) {
    const typed = field.value.trim();
    const inSort = only ? entries.filter(({ sort }) => sort === only) : entries;
    let found;
    let heads = new Map();
    if (plain(typed)) {
      const used = new Map(recent.map((id, index) => [id, 6 - index / 4]));
      ({ list: rows, found } = ranked(inSort, typed, { weight: (entry) => weightOf(entry) + (used.get(entry.id) ?? 0), limit: only === 'said' ? 200 : shownAtOnce, blocked: why }));
    } else if (only) { rows = inSort.slice(0, only === 'library' ? shownAtOnce : 400); found = inSort.length; }
    else {
      const lately = recent.map((id) => byId.get(id)).filter(Boolean).slice(0, 8);
      const often = everyDay.map((id) => byId.get(id)).filter((entry) => entry && !lately.includes(entry));
      rows = [...lately, ...often];
      heads = new Map([...lately.length ? [[0, 'Used lately']] : [], [lately.length, 'Often needed']]);
      found = rows.length;
    }
    list.replaceChildren(...rows.flatMap((entry, index) => [...heads.has(index) ? [element('h3', '', heads.get(index))] : [], row(entry, index, typed)]));
    list.scrollTop = 0;
    foot.textContent = !rows.length ? only === 'said' && !typed ? 'There are no captions and texts in this project yet.' : `Nothing is called “${typed}”.${only ? ' Try it in “All”.' : ' Try another word, in English or Arabic.'}`
      : found > rows.length ? `The best ${rows.length} of ${found}. More letters find it faster.` : '';
    foot.hidden = !foot.textContent;
    choose(keep ? Math.max(0, rows.indexOf(keep)) : 0);
  }

  function paintSorts() {
    for (const chip of chips.children) chip.setAttribute('aria-pressed', String(chip.dataset.sort === only));
  }
  chips.append(...[['', 'All'], ...Object.entries(sorts)].map(([id, name]) => { const chip = element('button', '', name); chip.dataset.sort = id; return chip; }));

  // Where the caret was in a text field, so that typing goes on there after closing.
  let caret;

  function open() {
    if (dialog.open || app.blocked()) return;
    const from = document.activeElement;
    caret = from?.matches('textarea, input') && typeof from.selectionStart === 'number' ? { from, range: [from.selectionStart, from.selectionEnd, from.selectionDirection] } : undefined;
    turn++;
    now = app.now();
    only = '';
    field.value = '';
    gather();
    paintSorts();
    dialog.showModal();
    paint();
    gatherLate();
  }

  function use(index) {
    const entry = rows[index];
    if (!entry) return;
    choose(index);
    if ($(`search-${at}`).getAttribute('aria-disabled') === 'true') { $(`search-${at}`).classList.remove('refused'); void $(`search-${at}`).offsetWidth; $(`search-${at}`).classList.add('refused'); return; }
    if (entry.sort !== 'said' && entry.kind !== 'chapter') {
      recent = [entry.id, ...recent.filter((id) => id !== entry.id)].slice(0, 12);
      localStorage.setItem(recentKey, JSON.stringify(recent));
    }
    // The focus goes back to where it was, and from there the chosen thing may take it.
    dialog.close();
    // Then it shows where that can be found without the search.
    Promise.resolve(run(entry)).then(() => app.point(entry));
  }

  field.addEventListener('input', () => paint());
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (app.isSearch(event)) { event.preventDefault(); dialog.close(); return; }
    if (event.isComposing) return;
    const page = Math.max(1, Math.floor(list.clientHeight / 34) - 1);
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page }[event.key];
    if (step) {
      event.preventDefault();
      // At the ends the arrows go around.
      choose(Math.abs(step) === 1 && rows.length ? (at + step + rows.length) % rows.length : at + step);
      if (at === 0) list.scrollTop = 0;
    } else if (event.key === 'Enter' && event.target === field) { event.preventDefault(); if (!event.repeat) use(at); }
  });
  chips.addEventListener('click', (event) => {
    const chip = event.target.closest('button');
    if (!chip) return;
    only = chip.dataset.sort;
    paintSorts();
    paint();
    field.focus();
  });
  list.addEventListener('mousemove', (event) => { const found = event.target.closest('.search-row'); if (found && Number(found.dataset.at) !== at) choose(Number(found.dataset.at), false); });
  // The caret stays in the field.
  list.addEventListener('mousedown', (event) => { if (event.target.closest('.search-row')) event.preventDefault(); });
  list.addEventListener('click', (event) => { const found = event.target.closest('.search-row'); if (found) use(Number(found.dataset.at)); });
  dialog.addEventListener('mousedown', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (caret && document.activeElement === caret.from) caret.from.setSelectionRange(...caret.range);
    caret = undefined;
    turn++; entries = []; byId = new Map(); rows = []; list.replaceChildren();
  });
  // It has to work in text fields too, which keep all other keys for themselves. A key without Ctrl or Alt is a letter there.
  document.addEventListener('keydown', (event) => {
    if (dialog.open || !app.isSearch(event) || !event.ctrlKey && !event.metaKey && !event.altKey && !/^F\d/.test(event.key) && event.target.closest?.(app.typing)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) open();
  }, true);
  $('search-open').addEventListener('click', open);
  return { open, get opened() { return dialog.open; }, why, now: () => now, all: () => entries };
}
