// The list of what was done since the project was opened, newest first. A click goes back to that point, or forward again.
// `steps()` gives { past, next, start }: past edits from the oldest on, taken back ones from the nearest on, each { text, sort, at }.
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const icons = { add: 'plus', remove: 'trash', move: 'layers', cut: 'scissors', look: 'sliders', sound: 'wave', text: 'text', project: 'folder', ai: 'sparkles' };
const nameLimit = 60;

export function createEditList({ steps, go, keep, flash, message }) {
  $('redo').insertAdjacentHTML('afterend', `<button id="edits-open" data-command="edits" class="icon-button" type="button" title="Past edits" aria-label="Past edits" aria-expanded="false" aria-controls="edit-list"><i class="dynamic-icon">${icon('clock')}</i></button>`);
  document.body.insertAdjacentHTML('beforeend', `<section id="edit-list" class="popup edit-list" role="group" aria-label="Past edits" hidden>
    <header><strong>Past edits</strong><button id="edits-close" class="icon-button" type="button" aria-label="Close"><i class="dynamic-icon">${icon('x')}</i></button></header>
    <ol id="edit-rows"></ol>
    <form id="keep-form"><button id="keep-open" class="button secondary" type="button"><i class="dynamic-icon">${icon('flag')}</i>Keep this state</button>
      <label id="keep-field" hidden><span>Name of this state</span><input id="keep-name" type="text" maxlength="${nameLimit}" placeholder="Before the client's changes" autocomplete="off"></label>
      <button id="keep-save" class="button primary" type="submit" hidden>Keep</button></form>
    <p class="setting-note">A kept state opens as a new project: Project menu › Earlier versions.</p></section>`);
  const [panel, button, rows] = [$('edit-list'), $('edits-open'), $('edit-rows')];
  const hours = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
  let waiting;
  let shown = [];

  function paint() {
    waiting = undefined;
    if (panel.hidden) return;
    const { past, next, start } = steps();
    // From the newest to the oldest. `by` is how many steps lie between now and there.
    const list = [...next.map((step, index) => ({ ...step, by: index + 1 })).reverse(), ...past.map((step, index) => ({ ...step, by: index + 1 - past.length })).reverse(), { text: start, by: -past.length, first: true }];
    const focused = rows.contains(document.activeElement);
    shown = list;
    rows.replaceChildren(...list.map(({ text, sort, at, by, first }, index) => {
      const item = document.createElement('li');
      const row = document.createElement('button');
      row.type = 'button';
      row.dataset.by = by;
      row.className = by > 0 ? 'edit-row taken-back' : 'edit-row';
      if (!by) row.setAttribute('aria-current', 'step');
      row.tabIndex = by ? -1 : 0;
      row.title = by > 0 ? 'Go forward to here' : by ? 'Go back to here' : 'You are here';
      row.innerHTML = `<i class="dynamic-icon">${icon(first ? 'folder' : icons[sort])}</i><span dir="auto"></span><time></time>`;
      row.querySelector('span').textContent = text;
      row.lastElementChild.textContent = at ? hours.format(at) : '';
      row.dataset.index = index;
      item.append(row);
      return item;
    }));
    const now = rows.querySelector('[aria-current]');
    now.scrollIntoView({ block: 'nearest' });
    if (focused) now.focus({ preventScroll: true });
  }

  function naming(open) {
    $('keep-field').hidden = $('keep-save').hidden = !open;
    $('keep-open').hidden = open;
    if (open) $('keep-name').focus();
  }
  function toggle(open = panel.hidden) {
    if (open === !panel.hidden) return;
    const inside = panel.contains(document.activeElement);
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    naming(false);
    if (!open) { rows.replaceChildren(); if (inside) button.focus(); return; }
    const place = button.getBoundingClientRect();
    panel.style.top = `${place.bottom + 6}px`;
    paint();
    rows.querySelector('[aria-current]').focus({ preventScroll: true });
  }

  rows.addEventListener('click', (event) => { const by = Number(event.target.closest('.edit-row')?.dataset.by); if (by) go(by); });
  panel.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault(); if ($('keep-field').hidden) toggle(false); else { naming(false); $('keep-open').focus(); } return; }
    const row = event.target.closest('.edit-row');
    const to = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity }[event.key];
    if (!row || !to) return;
    event.preventDefault();
    const all = [...rows.querySelectorAll('.edit-row')];
    all[Math.max(0, Math.min(all.length - 1, Number(row.dataset.index) + to))].focus();
  });
  button.addEventListener('click', () => toggle());
  $('edits-close').addEventListener('click', () => toggle(false));
  $('keep-open').addEventListener('click', () => naming(true));
  $('keep-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = $('keep-name').value.trim();
    if (!name) return $('keep-name').focus();
    $('keep-save').disabled = true;
    try {
      if (await keep(name)) { $('keep-name').value = ''; naming(false); $('keep-open').focus(); flash(`Kept as “${name}”. It opens from the project menu, under Earlier versions.`); }
    } catch (error) { flash(message(error), true); }
    $('keep-save').disabled = false;
  });
  return { toggle, keep() { toggle(true); naming(true); }, get open() { return !panel.hidden; }, get rows() { return shown; },
    // Called after every change. Many changes in a row are painted once.
    changed() { if (!panel.hidden) waiting ??= requestAnimationFrame(paint); } };
}
