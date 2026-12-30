// The library of the project: its folders, the search, the marks of the files, and as many cards as can be seen.
import { icon } from './icons.js';
import { projectRate } from './project-model.js';
import { addFolder, folderCounts, folderOf, foldersOf, markColors, markFiles, mediaList, mediaSorts, mediaViews, moveFolder, removeFolder, renameFolder, sizeInWords, subfolders, unusedFiles } from './media-library.js';

const $ = (id) => document.getElementById(id);
const make = (tag, className, text) => Object.assign(document.createElement(tag), { ...(className && { className }), ...(text !== undefined && { textContent: text }) });
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// `project()` is the whole project, `shown()` the files that belong into the library, `card(id)` makes the card of one,
// `sign(id)` is everything else that decides how it looks. `change(next)` keeps a change as one step.
export function createMediaView({ bridge, project, assets, shown, flat, card, sign, painted, change, chosen, dragged, dragType, flash, menu, details }) {
  const [grid, tools, places, head] = [$('media-grid'), $('media-tools'), $('media-folders'), $('media-columns')];
  const scroller = grid.closest('.media-body');
  const [search, view, sort] = [$('media-search'), $('media-view'), $('media-sort')];
  let folder;
  let list = localStorage.getItem('media-list') === 'on';
  let facts = {};
  let known;
  let ids = [];
  let cards = new Map();
  let naming;
  // How large one card is with the gap to the next, and how many stand side by side.
  let shape;

  view.append(...Object.entries(mediaViews).map(([id, name]) => new Option(name, id)));
  sort.append(...Object.entries(mediaSorts).map(([id, name]) => new Option(name, id)));

  const state = () => ({ search: search.value, view: view.value, sort: sort.value, folder, facts });
  const usual = () => !search.value.trim() && view.value === 'all';
  // Size and date of the files are read when something needs them.
  function learn() {
    const items = project().items.join();
    if (known === items) return;
    known = items;
    bridge.mediaFacts().then((news) => { facts = news; cards = new Map(); render(); }, () => {});
  }

  function decorate(element, id) {
    const info = project().itemInfo?.[id];
    const asset = assets().get(id);
    if (info?.color) element.style.setProperty('--mark', markColors[info.color]);
    element.classList.toggle('is-marked', Boolean(info?.color));
    if (info?.stars || info?.note) {
      const signs = make('span', 'media-signs', '★'.repeat(info.stars ?? 0));
      if (info.note) { signs.insertAdjacentHTML('beforeend', `<i class="dynamic-icon">${icon('edit')}</i>`); element.title += `\n${info.note}`; }
      signs.setAttribute('aria-label', [info.stars && `${info.stars} of 5 stars`, info.note && `Note: ${info.note}`].filter(Boolean).join(', '));
      element.querySelector('.media-card-cover').append(signs);
    }
    if (!list) return;
    const [bytes, changed] = facts[id] ?? [];
    const columns = [asset.missing ? 'Missing' : asset.kind === 'image' ? 'Still' : clock(asset.duration), asset.width ? `${asset.width}×${asset.height}` : 'Sound', sizeInWords(bytes), changed ? new Date(changed).toLocaleDateString() : ''];
    element.querySelector('.media-select').append(...columns.map((text, index) => make('span', `media-column c${index}`, text)));
  }
  function cardOf(id) {
    const now = [...sign(id), project().itemInfo?.[id], list, facts[id]];
    const old = cards.get(id);
    if (old && old.now.every((value, index) => value === now[index])) return old.element;
    const element = card(id);
    decorate(element, id);
    cards.set(id, { now, element });
    return element;
  }

  // With many files only the rows near the view are in the page. The room of the others is kept free above and below.
  function draw() {
    const few = ids.length <= 60;
    let [from, to] = [0, ids.length];
    let [above, below] = [0, 0];
    if (!few && grid.offsetParent) {
      if (!shape || shape.wide !== grid.clientWidth || shape.list !== list) {
        grid.style.padding = '0';
        grid.replaceChildren(cardOf(ids[0]));
        const [box, style] = [grid.firstChild.getBoundingClientRect(), getComputedStyle(grid)];
        shape = { wide: grid.clientWidth, list, columns: style.gridTemplateColumns.split(' ').length, high: box.height + (parseFloat(style.rowGap) || 0) };
      }
      const top = scroller.getBoundingClientRect().top - grid.getBoundingClientRect().top;
      const rows = Math.ceil(ids.length / shape.columns);
      const first = Math.max(0, Math.min(rows - 1, Math.floor(top / shape.high) - 2));
      const last = Math.min(rows, Math.max(first + 1, Math.ceil((top + scroller.clientHeight) / shape.high) + 2));
      [from, to] = [first * shape.columns, last * shape.columns];
      [above, below] = [first * shape.high, (rows - last) * shape.high];
    } else if (!few) to = 60;
    const wanted = ids.slice(from, to).map(cardOf);
    const now = grid.children;
    if (wanted.length !== now.length || wanted.some((element, index) => element !== now[index])) {
      const focused = grid.contains(document.activeElement) && document.activeElement;
      const [id, button] = [focused && focused.closest('.media-card')?.dataset.asset, focused?.classList?.contains('media-add') ? '.media-add' : '.media-select'];
      grid.replaceChildren(...wanted);
      if (id) wanted.find((element) => element.dataset.asset === id)?.querySelector(button)?.focus({ preventScroll: true });
    }
    grid.style.padding = `${above}px 0 ${below}px`;
    if (cards.size > 400) { const near = new Set(ids.slice(from, to)); cards = new Map([...cards].filter(([id]) => near.has(id))); }
    painted();
  }

  function folderCard({ id, name }) {
    if (naming === id) return nameField(id, name);
    const button = make('button', 'media-folder');
    button.type = 'button';
    button.dataset.folder = id;
    button.draggable = true;
    button.title = `${name} · Drag files onto it. A right-click renames or deletes it`;
    button.innerHTML = `<i class="dynamic-icon">${icon('folder')}</i>`;
    button.append(make('span', '', name), make('b', '', counts.get(id) ?? 0));
    return button;
  }
  function nameField(id, name) {
    const field = Object.assign(make('input', 'media-folder-name'), { value: name, maxLength: 60 });
    field.setAttribute('aria-label', 'Name of the folder');
    const finish = (keep) => {
      if (naming !== id) return;
      naming = undefined;
      const next = keep ? renameFolder(project(), id, field.value) : project();
      if (next !== project() && field.value.trim() !== name) change(next);
      render();
    };
    field.addEventListener('blur', () => finish(true));
    field.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Enter') finish(true); if (event.key === 'Escape') finish(false); });
    requestAnimationFrame(() => { field.focus(); field.select(); });
    return field;
  }
  let drawnPlaces;
  let counts = new Map();
  function drawPlaces() {
    const all = foldersOf(project());
    const here = all.find(({ id }) => id === folder);
    if (folder && !here) folder = undefined;
    counts = folderCounts(project());
    const now = JSON.stringify([all, folder, naming, usual(), flat(), [...counts]]);
    if (now === drawnPlaces) return;
    drawnPlaces = now;
    places.hidden = flat() || !usual() || !all.length;
    const way = [undefined, here?.parent && all.find(({ id }) => id === here.parent), here].filter((one, index) => !index || one);
    const path = here ? [make('nav', 'media-path')] : [];
    path[0]?.append(...way.flatMap((one, index) => {
      const button = Object.assign(make('button', '', one?.name ?? 'All files'), { type: 'button' });
      button.dataset.folder = one?.id ?? '';
      if (index === way.length - 1) button.setAttribute('aria-current', 'true');
      return index ? [make('i', '', '›'), button] : [button];
    }));
    places.replaceChildren(...path, ...subfolders(project(), here?.id).map(folderCard));
  }

  function render() {
    const inside = shown();
    const marked = Object.values(project().itemInfo ?? {}).some(({ stars, color, note }) => stars || color || note);
    tools.hidden = flat() || !(inside.length >= 8 || foldersOf(project()).length || marked || list || !usual());
    drawPlaces();
    const now = tools.hidden ? { folder: flat() ? undefined : folder } : state();
    if (['date', 'size'].includes(now.sort) || list) learn();
    ids = flat() ? inside : mediaList(project(), assets(), inside, now);
    grid.classList.toggle('as-list', list && !flat());
    head.hidden = !list || flat() || !ids.length;
    for (const button of head.children) button.setAttribute('aria-pressed', String(button.dataset.sort === sort.value));
    $('media-list').setAttribute('aria-pressed', String(list));
    const none = $('media-none');
    none.hidden = ids.length > 0 || !inside.length || usual() && !folder;
    none.firstElementChild.textContent = usual() ? 'This folder is empty. Drag files onto it, or import while it is open.' : 'No file fits.';
    $('media-clean').hidden = view.value !== 'unused' || tools.hidden || !ids.length;
    draw();
  }

  function openFolder(id) { folder = id || undefined; chosen.clear(); scroller.scrollTop = 0; render(); }
  function newFolder(files = []) {
    const { next, id, problem } = addFolder(project(), 'New folder', folder && !foldersOf(project()).find((one) => one.id === folder)?.parent ? folder : undefined);
    if (problem) { flash(problem, true); return; }
    if (!change(files.length ? markFiles(next, files, { folder: id }) : next)) return;
    [search.value, view.value] = ['', 'all'];
    naming = id;
    render();
  }

  // What the menu of the files offers beside the usual: { id, name, items }.
  function menuOf(files) {
    const info = files.map((id) => project().itemInfo?.[id] ?? {});
    const same = (key) => info.every((one) => one[key] === info[0][key]) ? info[0][key] : null;
    const entry = (id, name, checked) => ({ id: `files:${id}`, name, ...(checked && { checked }) });
    return [[{ id: 'files:stars', name: 'Stars', items: [[5, 4, 3, 2, 1].map((count) => entry(`stars=${count}`, '★'.repeat(count), same('stars') === count)), [entry('stars=', 'No star')]] },
      { id: 'files:color', name: 'Color', items: [Object.keys(markColors).map((color) => entry(`color=${color}`, color[0].toUpperCase() + color.slice(1), same('color') === color)), [entry('color=', 'No color')], [entry('show-colors', 'Show the colors on the timeline', localStorage.getItem('file-colors') === 'on')]] },
      { id: 'files:folder', name: 'Move to folder', items: [foldersOf(project()).map((one) => entry(`folder=${one.id}`, one.parent ? `   ${one.name}` : one.name, same('folder') === one.id)), [...(files.some((id) => folderOf(project(), id)) ? [entry('folder=', 'Out of the folder')] : []), entry('new-folder', 'New folder')]].filter((part) => part.length) },
      { ...entry('details', 'Details and note…'), ...(files.length > 1 && { why: 'Select only one file.' }) }, entry('clean', 'Remove what is not used…')]];
  }
  let onFolder;
  function run(choice) {
    const files = chosen.list();
    const [key, value] = choice.split('=');
    if (['stars', 'color', 'folder'].includes(key) && value !== undefined) { change(markFiles(project(), files, { [key]: key === 'stars' ? Number(value) || undefined : value || undefined })); return; }
    ({ details: () => details(files[0]), 'new-folder': () => newFolder(files), 'show-colors': () => window.dispatchEvent(new Event('filecolors')), clean,
      'folder-open': () => openFolder(onFolder), 'folder-rename': () => { naming = onFolder; render(); }, 'folder-delete': () => { const { name } = foldersOf(project()).find(({ id }) => id === onFolder); if (change(removeFolder(project(), onFolder))) flash(`The folder “${name}” is gone. Its files are still in the project.`); } })[key]?.();
  }

  // Shows what would go first. Nothing on the disk is touched.
  function clean() {
    const unused = unusedFiles(project(), shown());
    if (!unused.length) { flash('Every file is used on a timeline.'); return; }
    $('clean-count').textContent = `${unused.length} ${unused.length === 1 ? 'file is' : 'files are'} on no timeline. ${unused.length === 1 ? 'It leaves' : 'They leave'} the project, but nothing is deleted from your computer.`;
    $('clean-files').replaceChildren(...unused.map((id) => {
      const row = make('label', 'clean-file');
      const box = Object.assign(make('input'), { type: 'checkbox', checked: true, value: id });
      row.append(box, make('span', '', assets().get(id)?.name ?? id));
      return row;
    }));
    $('clean-dialog').showModal();
  }

  tools.addEventListener('input', (event) => { if (event.target === search) { scroller.scrollTop = 0; render(); } });
  tools.addEventListener('change', (event) => { if (event.target !== search) { scroller.scrollTop = 0; render(); event.target.blur(); } });
  search.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Escape') { search.value = ''; render(); search.blur(); } });
  $('media-list').addEventListener('click', () => { list = !list; localStorage.setItem('media-list', list ? 'on' : 'off'); render(); });
  $('media-new-folder').addEventListener('click', () => newFolder());
  $('media-clean').addEventListener('click', clean);
  head.addEventListener('click', ({ target }) => { if (target.dataset.sort) { sort.value = target.dataset.sort; render(); } });
  places.addEventListener('click', ({ target }) => { const button = target.closest('[data-folder]'); if (button) openFolder(button.dataset.folder); });
  places.addEventListener('contextmenu', (event) => {
    const button = event.target.closest('.media-folder');
    if (!button) return;
    event.preventDefault();
    onFolder = button.dataset.folder;
    menu.open({ x: event.clientX, y: event.clientY, sections: [[{ id: 'files:folder-open', name: 'Open' }, { id: 'files:folder-rename', name: 'Rename' }], [{ id: 'files:folder-delete', name: 'Delete the folder, keep its files' }]] });
  });
  places.addEventListener('keydown', (event) => { const button = event.target.closest('.media-folder'); if (button && event.key === 'F2') { event.preventDefault(); event.stopPropagation(); naming = button.dataset.folder; render(); } });
  let folderDrag;
  places.addEventListener('dragstart', (event) => { folderDrag = event.target.closest('.media-folder')?.dataset.folder; event.dataTransfer.setData('text/x-cutroom-folder', folderDrag ?? ''); event.dataTransfer.effectAllowed = 'move'; });
  places.addEventListener('dragend', () => { folderDrag = undefined; });
  const target = (event) => folderDrag || event.dataTransfer.types.includes(dragType) ? event.target.closest('[data-folder]') : null;
  places.addEventListener('dragover', (event) => { const over = target(event); for (const one of places.querySelectorAll('.is-over')) if (one !== over) one.classList.remove('is-over'); if (!over) return; event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = folderDrag ? 'move' : 'copy'; over.classList.add('is-over'); });
  places.addEventListener('dragleave', (event) => event.target.closest?.('.is-over')?.classList.remove('is-over'));
  places.addEventListener('drop', (event) => {
    const over = target(event);
    if (!over) return;
    event.preventDefault();
    event.stopPropagation();
    over.classList.remove('is-over');
    const to = over.dataset.folder || undefined;
    if (folderDrag) change(moveFolder(project(), folderDrag, to)); else change(markFiles(project(), dragged() ?? [], { folder: to }));
  });
  $('clean-form').addEventListener('submit', (event) => { event.preventDefault(); const wanted = [...$('clean-files').querySelectorAll(':checked')].map(({ value }) => value); $('clean-dialog').close(); if (wanted.length) chosen.remove(wanted); });
  scroller.addEventListener('scroll', () => { if (ids.length > 60) draw(); }, { passive: true });
  new ResizeObserver(() => { if (ids.length > 60) draw(); }).observe(scroller);

  return { render, menuOf, run, clean, learnAgain() { known = undefined; }, get ids() { return ids; }, get folder() { return flat() ? undefined : folder; }, fps: (asset) => projectRate(project(), assets(), asset),
    // Shows one file, whatever was searched for before.
    reveal(id) {
      if (!ids.includes(id)) { [search.value, view.value] = ['', 'all']; folder = folderOf(project(), id); render(); }
      const at = ids.indexOf(id);
      if (at < 0) return undefined;
      if (ids.length > 60 && shape) { scroller.scrollTop = grid.offsetTop - scroller.offsetTop + Math.floor(at / shape.columns) * shape.high; draw(); }
      return grid.querySelector(`[data-asset="${CSS.escape(id)}"]`);
    },
    fresh() { folder = naming = undefined; [search.value, view.value, sort.value] = ['', 'all', 'added']; cards = new Map(); facts = {}; known = undefined; } };
}
