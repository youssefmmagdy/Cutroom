// The tabs above the timeline. They are there only when a project has more than one timeline.
import { icon } from './icons.js';
import { closedTimelines, copyTimeline, addTimeline, facesToFind, inFormat, moveTimeline, openTimelineId, removeTimeline, renameTimeline, timelineFormats, timelinesOf } from './timelines.js';

const $ = (id) => document.getElementById(id);

// `project()` is the whole project. `change(next)` keeps a new state of it as one step, `show(id)` opens another timeline.
// `heads(clips)` finds heads in files. `menu` is the menu of the app: its choices come back through `run`.
export function createTimelineTabs({ project, assets, view, ready, change, show, heads, menu, flash }) {
  const bar = $('timeline-tabs');
  let chosen;
  let renaming;
  let shape;

  const done = ({ problem, next }) => { if (problem) flash(problem, true); else change(next); };
  const formats = () => Object.entries(timelineFormats).map(([mode, name]) => ({ id: `timelines:${mode}`, name }));
  const newOnes = () => [[{ id: 'timelines:add', name: 'New empty timeline' }, { id: 'timelines:copy', name: 'Duplicate this timeline' },
    { id: 'timelines:format', name: 'Duplicate in another format', items: [formats()] }]];

  function openMenu({ left, bottom }) { if (ready()) menu.open({ x: left, y: bottom + 5, sections: newOnes() }); }
  function openTabMenu(id, x, y) {
    if (!ready()) return;
    if (id !== openTimelineId(project()) && show(id) === false) return;
    chosen = id;
    const list = timelinesOf(project());
    const at = list.findIndex((entry) => entry.id === id);
    menu.open({ x, y, sections: [[{ id: 'timelines:rename', name: 'Rename' }, { id: 'timelines:left', name: 'Move to the left', why: at ? '' : 'It is the first one.' },
      { id: 'timelines:right', name: 'Move to the right', why: at < list.length - 1 ? '' : 'It is the last one.' }], ...newOnes(), [{ id: 'timelines:remove', name: 'Delete this timeline' }]] });
  }

  // The same video in another format. Heads are looked for first, so that they stay in the picture.
  async function duplicate(mode, wish) {
    if (!ready()) return undefined;
    const before = project();
    const wanted = facesToFind(before, assets());
    const faces = wanted.length ? await heads(wanted) : new Map();
    if (!faces) return undefined;
    if (project() !== before) { flash('The timeline was changed in the meantime. Please try again.', true); return undefined; }
    const from = timelinesOf(before).find(({ open }) => open)?.name;
    const made = copyTimeline(before, view(), { name: wish?.trim() ? wish : from && !/^Timeline \d+$/.test(from) ? `${from.replace(/ (?:9:16|16:9|1:1|4:5)$/, '')} ${timelineFormats[mode]}` : timelineFormats[mode], change: (one) => inFormat(one, assets(), mode, faces) });
    done(made);
    if (!made.problem) flash(`This is a copy in ${timelineFormats[mode]}. The first one stays as it was. Look through it once: every picture can be moved.`);
    return made.id;
  }

  function run(choice) {
    if (!ready()) return;
    const id = chosen ?? openTimelineId(project());
    const at = timelinesOf(project()).findIndex((entry) => entry.id === id);
    if (Object.hasOwn(timelineFormats, choice)) { duplicate(choice); return; }
    ({ add: () => done(addTimeline(project(), undefined, view())), copy: () => done(copyTimeline(project(), view())),
      rename: () => { renaming = id; render(); }, left: () => change(moveTimeline(project(), id, at - 1)), right: () => change(moveTimeline(project(), id, at + 1)), remove: () => remove(id) })[choice]?.();
    if (choice !== 'rename') chosen = undefined;
  }
  function remove(id) {
    const { name } = timelinesOf(project()).find((entry) => entry.id === id) ?? {};
    if (!name) return;
    change(removeTimeline(project(), id));
    flash(`“${name}” is deleted. Undo brings it back.`);
  }

  function nameField(entry) {
    const field = Object.assign(document.createElement('input'), { value: entry.name, maxLength: 60, className: 'timeline-tab-name' });
    field.setAttribute('aria-label', 'Name of the timeline');
    const finish = (keep) => {
      if (renaming !== entry.id) return;
      renaming = undefined;
      shape = undefined;
      if (keep && field.value.trim() && field.value.trim() !== entry.name && ready()) change(renameTimeline(project(), entry.id, field.value));
      else render();
    };
    field.addEventListener('blur', () => finish(true));
    field.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Enter') finish(true); if (event.key === 'Escape') finish(false); });
    requestAnimationFrame(() => { field.focus(); field.select(); });
    return field;
  }

  function render() {
    const list = timelinesOf(project());
    const now = JSON.stringify([list.map(({ id, name, open }) => [id, name, open]), renaming]);
    if (now === shape) return;
    const focused = bar.contains(document.activeElement) && document.activeElement.dataset.timeline;
    shape = now;
    bar.hidden = !list.length;
    bar.replaceChildren(...list.map((entry) => {
      if (renaming === entry.id) return nameField(entry);
      const tab = Object.assign(document.createElement('button'), { type: 'button', className: 'timeline-tab', title: `${entry.name} · Double-click to rename, drag to move`, textContent: entry.name, draggable: true });
      tab.dataset.timeline = entry.id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(Boolean(entry.open)));
      tab.tabIndex = entry.open ? 0 : -1;
      return tab;
    }), ...(list.length ? [Object.assign(document.createElement('button'), { type: 'button', className: 'icon-button timeline-tab-add', title: 'Another timeline', innerHTML: `<i class="dynamic-icon">${icon('plus')}</i>` })] : []));
    bar.querySelector('.timeline-tab-add')?.setAttribute('aria-label', 'Another timeline');
    if (focused && !renaming) bar.querySelector('[aria-selected=true]')?.focus();
  }

  const tabOf = (event) => event.target.closest('[data-timeline]')?.dataset.timeline;
  bar.addEventListener('click', (event) => {
    if (event.target.closest('.timeline-tab-add')) { chosen = undefined; openMenu(event.target.closest('button').getBoundingClientRect()); return; }
    const id = tabOf(event);
    if (id && id !== openTimelineId(project())) show(id);
  });
  bar.addEventListener('dblclick', (event) => { const id = tabOf(event); if (id && ready()) { renaming = id; render(); } });
  bar.addEventListener('contextmenu', (event) => { const id = tabOf(event); if (!id) return; event.preventDefault(); openTabMenu(id, event.clientX, event.clientY); });
  bar.addEventListener('keydown', (event) => {
    const id = tabOf(event);
    const list = timelinesOf(project());
    const at = list.findIndex((entry) => entry.id === id);
    if (at < 0) return;
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: list.length - 1 }[event.key];
    if (to === undefined && !['F2', 'Delete'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'F2') { renaming = id; render(); } else if (event.key === 'Delete') { if (ready()) remove(id); } else if (list[to]) show(list[to].id);
  });
  let dragged;
  bar.addEventListener('dragstart', (event) => { dragged = tabOf(event); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/x-cutroom-timeline', dragged ?? ''); });
  const placeOf = (event) => { const others = [...bar.querySelectorAll('[data-timeline]')].filter((tab) => tab.dataset.timeline !== dragged); const at = others.findIndex((tab) => { const box = tab.getBoundingClientRect(); return event.clientX < box.left + box.width / 2; }); return at < 0 ? others.length : at; };
  bar.addEventListener('dragover', (event) => { if (dragged) event.preventDefault(); });
  bar.addEventListener('drop', (event) => { if (!dragged) return; event.preventDefault(); event.stopPropagation(); const id = dragged; dragged = undefined; if (ready()) change(moveTimeline(project(), id, placeOf(event))); });
  bar.addEventListener('dragend', () => { dragged = undefined; });
  $('timelines-open').addEventListener('click', ({ currentTarget }) => { chosen = undefined; openMenu(currentTarget.getBoundingClientRect()); });
  $('canvas-copy').addEventListener('change', ({ target }) => { const mode = target.value; target.value = ''; if (!mode) return; target.blur(); $('canvas-button').click(); duplicate(mode); });
  $('canvas-copy').append(...Object.entries(timelineFormats).map(([mode, name]) => new Option(name, mode)));
  return { render, run, duplicate, get others() { return closedTimelines(project()).length; } };
}
