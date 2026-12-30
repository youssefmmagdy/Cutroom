// All markers of the timeline in one list, with a search.
import { chapterMarks, changeMark, findMarks, removeMark } from './markers.js';
import { colorName, markColors } from './mark-colors.js';

const $ = (id) => document.getElementById(id);
const make = (tag, more) => Object.assign(document.createElement(tag), more);

export function createMarkerList({ project, commit, seek, formatTime, openMark, copyChapters }) {
  const [panel, search, color, chapters, rows] = ['marker-list', 'marker-search', 'marker-filter', 'marker-chapter-color', 'marker-rows'].map($);
  let shown;
  color.append(new Option('All colors', ''), ...Object.keys(markColors).map((id) => new Option(colorName(id), id)));
  chapters.append(new Option('all with a name', ''), ...Object.keys(markColors).map((id) => new Option(`only ${id}`, id)));

  function row(mark) {
    const element = make('li', { className: 'marker-row' });
    const place = make('button', { type: 'button', className: 'marker-time', textContent: `${formatTime(mark.time)}${mark.length ? ` – ${formatTime(mark.time + mark.length)}` : ''}`, title: 'Go there' });
    place.addEventListener('click', () => seek(mark.time));
    const dot = make('button', { type: 'button', className: 'mark-dot', title: 'Color, note and more' });
    dot.setAttribute('aria-label', `More about the marker at ${formatTime(mark.time)}`);
    if (mark.color) dot.style.setProperty('--mark', markColors[mark.color]);
    dot.addEventListener('click', () => openMark(mark.key, dot.getBoundingClientRect()));
    const name = make('input', { value: mark.name ?? '', maxLength: 100, dir: 'auto', placeholder: 'No name' });
    name.setAttribute('aria-label', `Name of the marker at ${formatTime(mark.time)}`);
    name.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Enter') name.blur(); if (event.key === 'Escape') { name.value = mark.name ?? ''; name.blur(); } });
    name.addEventListener('change', () => commit(changeMark(project(), mark, { name: name.value })));
    const remove = make('button', { type: 'button', className: 'marker-gone', textContent: '×', title: 'Remove this marker' });
    remove.setAttribute('aria-label', `Remove the marker at ${formatTime(mark.time)}`);
    remove.addEventListener('click', () => commit(removeMark(project(), mark)));
    element.append(place, dot, name, remove);
    if (mark.note || mark.clip) element.append(make('p', { dir: 'auto', textContent: [mark.clip && 'On a clip', mark.note].filter(Boolean).join(' · ') }));
    return element;
  }
  function render(force = false) {
    const any = findMarks(project()).length;
    $('markers-open').hidden = !any;
    if (panel.hidden) return;
    const list = findMarks(project(), search.value, color.value || undefined);
    chapters.value = project().chapterColor ?? '';
    const now = JSON.stringify(list);
    if (now === shown && !force) return;
    shown = now;
    const held = rows.contains(document.activeElement) && [...rows.children].findIndex((element) => element.contains(document.activeElement));
    rows.replaceChildren(...list.map(row));
    if (held !== false && held >= 0) (rows.children[held] ?? rows.lastElementChild)?.querySelector('.marker-time').focus({ preventScroll: true });
    $('marker-nothing').hidden = list.length > 0;
    $('marker-nothing').textContent = any ? 'No marker fits.' : 'There are no markers yet. Press M at a moment to set one.';
    $('marker-copy').disabled = !chapterMarks(project()).some(({ name, beat }) => name && !beat);
  }
  function open(shownNow = panel.hidden) {
    panel.hidden = !shownNow;
    $('markers-open').setAttribute('aria-expanded', String(shownNow));
    if (shownNow) { search.value = ''; color.value = ''; render(true); search.focus(); }
  }
  for (const field of [search, color]) field.addEventListener('input', () => render(true));
  chapters.addEventListener('change', () => { const { chapterColor, ...rest } = project(); commit(chapters.value ? { ...rest, chapterColor: chapters.value } : rest); render(true); });
  $('markers-open').addEventListener('click', () => open());
  $('marker-copy').addEventListener('click', copyChapters);
  $('marker-list-close').addEventListener('click', () => open(false));
  panel.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Escape') { open(false); $('markers-open').focus(); } });
  return { render, open };
}
