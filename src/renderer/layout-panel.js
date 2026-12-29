// The Layouts tab: two controls and a button for all layouts above the cards, and what a click on a card does.
import { arrangePictures, defaultSpacing, LayoutProblem, layouts, nextPlaces, picturesFor } from './layouts.js';
import { dressSlider, fillRange } from './setting-rows.js';

const storedAs = 'layout-spacing';
function readSpacing() {
  try {
    const kept = JSON.parse(localStorage.getItem(storedAs));
    return Object.fromEntries(Object.entries(defaultSpacing).map(([name, usual]) => [name, Number.isFinite(kept?.[name]) ? Math.max(0, Math.min(1, kept[name])) : usual]));
  } catch { return { ...defaultSpacing }; }
}

// `now()` is the project as it is, `commit(next, ids, time)` makes one step of undo, `takeBack()` undoes the last one.
export function createLayoutPanel({ now, commit, takeBack, flash, clock, changed }) {
  const spacing = readSpacing();
  // The last layout, so that the two controls keep working on it. `turns` counts how often the pictures changed places.
  let last;

  function attempt(work) {
    try { return work(); } catch (error) {
      if (!(error instanceof LayoutProblem)) throw error;
      flash(error.message, true);
      return undefined;
    }
  }

  function show(made) {
    const { time } = now();
    commit(made.project, made.ids, time >= made.start && time < (made.ends ?? Infinity) ? time : made.start);
  }

  function arrange(id, ids, turns = 0) {
    const { project, assets, time } = now();
    const made = arrangePictures(project, id, { assets, ids, time, ...spacing });
    for (let turn = 0; turn < turns; turn++) made.project = nextPlaces(made.project, { assets, ids: new Set(made.ids), time: made.start }).project;
    return made;
  }

  function apply(id) {
    const made = attempt(() => arrange(id, now().selectedClips));
    if (!made) return;
    show(made);
    last = { id, ids: new Set(made.ids), turns: 0, after: now().project, swap: true };
    flash(`${layouts[id].name}. ${made.ends === undefined ? 'Every picture stays a clip of its own.' : `One picture ends at ${clock(made.ends)}, and its place is empty from there.`} Ctrl+Z takes it back.`);
  }

  function next() {
    const { project, assets, time, selectedClips } = now();
    const ids = last?.after === project && !picturesFor(project, assets, selectedClips, time).selected ? last.ids : selectedClips;
    const made = attempt(() => nextPlaces(project, { assets, ids, time }));
    if (!made) return;
    const known = last && made.ids.length === last.ids.size && made.ids.every((id) => last.ids.has(id));
    show(made);
    last = known ? { ...last, turns: made.rows ? last.turns : (last.turns + 1) % made.ids.length, after: now().project, swap: false } : undefined;
  }

  // A control changes the layout that was just chosen. Moving it several times stays one step of undo.
  function respace() {
    localStorage.setItem(storedAs, JSON.stringify(spacing));
    changed();
    if (!last) return;
    const { project } = now();
    if (last.after !== project) { last = undefined; return; }
    if (last.swap) takeBack();
    const made = attempt(() => arrange(last.id, last.ids, last.turns));
    if (!made) return;
    show(made);
    Object.assign(last, { after: now().project, swap: true });
  }

  function slider(name, label, title) {
    const row = document.createElement('label');
    row.className = 'slider-row';
    row.title = title;
    const field = document.createElement('input');
    Object.assign(field, { type: 'range', min: 0, max: 100, step: 1, value: Math.round(spacing[name] * 100) });
    field.dataset.layout = name;
    const output = document.createElement('output');
    const paint = () => { output.textContent = `${field.value}%`; fillRange(field); };
    row.append(`${label} `, field, output);
    field.addEventListener('input', paint);
    field.addEventListener('change', () => { spacing[name] = field.valueAsNumber / 100; respace(); });
    dressSlider(row);
    paint();
    return row;
  }

  function section() {
    const part = document.createElement('section');
    part.className = 'layout-tools';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button secondary';
    button.id = 'layout-next';
    button.textContent = 'Give every picture the next place';
    button.addEventListener('click', next);
    part.append(slider('gap', 'Gap', 'The space between the pictures'), slider('round', 'Roundness', 'How round the corners of the pictures are'), button);
    return [part];
  }

  return { apply, next, section, get spacing() { return spacing; } };
}
