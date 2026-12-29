// The rows of the settings panel: a name, a slider, a box with the number, and arrows for one step up or down.
export function fillRange(field) {
  field.style.setProperty('--fill', `${(field.value - field.min) / (field.max - field.min) * 100}%`);
}

// For texts that are painted on every picture while the video plays. A new text makes the browser style the whole page again,
// even when it says the same as before.
export function say(element, text) { if (element.textContent !== text) element.textContent = text; }

const bound = (value, low, high) => Math.min(high, Math.max(low, value));
const tell = (field, ...types) => { for (const type of types) field.dispatchEvent(new Event(type, { bubbles: true })); };

function arrows(name, move) {
  const steps = document.createElement('span');
  steps.className = 'steps';
  steps.append(...[['More', 1], ['Less', -1]].map(([label, way]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = -1;
    button.className = way > 0 ? 'up' : 'down';
    button.setAttribute('aria-label', `${label}: ${name}`);
    button.addEventListener('click', (event) => { event.preventDefault(); move(way); });
    return button;
  }));
  return steps;
}

// The arrows of every number box in `root`.
export function addSteps(root) {
  for (const number of root.querySelectorAll('.number')) {
    if (number.querySelector('.steps')) continue;
    const field = number.querySelector('input');
    // A field without a limit has none, and some fields are named by a label of their own.
    const limit = (text, none) => text === '' ? none : Number(text);
    number.append(arrows(field.getAttribute('aria-label') ?? field.labels[0]?.textContent.trim() ?? 'Value', (way) => {
      if (!Number.isFinite(field.valueAsNumber) || field.disabled) return;
      field.value = Math.round(bound(field.valueAsNumber + way * Number(field.dataset.step ?? 1), limit(field.min, -Infinity), limit(field.max, Infinity)) * 1000) / 1000;
      tell(field, 'change');
    }));
  }
}

// Turns a plain slider with its output into such a row. The output shows the number and becomes a field when it is
// clicked. `scale` is for sliders that do not go evenly: { read(range) gives the shown number, write(number) the slider's }.
export function dressSlider(row, scale) {
  const range = row.querySelector('input[type=range]');
  const output = row.querySelector('output');
  if (!range || !output || row.classList.contains('is-dressed')) return;
  row.classList.add('is-dressed');
  const name = document.createElement('span');
  name.className = 'slider-name';
  name.append(...[...row.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE));
  name.textContent = name.textContent.trim();
  row.prepend(name);
  if (!range.hasAttribute('aria-label')) range.setAttribute('aria-label', name.textContent);
  // Some sliders show their distance from a resting place, so the box counts from there too.
  const shown = () => scale ? scale.read(range) : parseFloat(output.textContent) || 0;
  function set(number) {
    if (range.disabled || !Number.isFinite(number)) return;
    const value = scale ? scale.write(number) : range.valueAsNumber + number - shown();
    range.value = bound(value, Number(range.min), Number(range.max));
    tell(range, 'input', 'change');
  }
  output.title = 'Click to type a number';
  output.addEventListener('click', (event) => {
    event.preventDefault();
    if (range.disabled || row.querySelector('.slider-typed')) return;
    const field = Object.assign(document.createElement('input'), { type: 'text', className: 'slider-typed', value: String(Number(shown().toFixed(2))), inputMode: 'decimal' });
    field.setAttribute('aria-label', name.textContent);
    let done = false;
    const close = (keep) => {
      if (done) return;
      done = true;
      const number = parseFloat(field.value.replace(',', '.'));
      field.remove();
      if (keep && number !== Number(shown().toFixed(2))) set(number);
    };
    field.addEventListener('keydown', (key) => {
      key.stopPropagation();
      if (key.key === 'Enter' || key.key === 'Escape') close(key.key === 'Enter');
    });
    for (const type of ['input', 'change']) field.addEventListener(type, (change) => change.stopPropagation());
    field.addEventListener('blur', () => close(true));
    row.append(field);
    field.focus();
    field.select();
  });
  row.append(arrows(name.textContent, (way) => set(shown() + way * Number(range.dataset.step ?? Math.max(1, Number(range.step) || 1)))));
}

// A grid of choices with a search field, a star on each card, and the ones with a star on their own when asked for.
// `items` are [id, name, group, detail]; `draw(id)` gives what a card shows. With groups there is a button for each of them.
// Returns the way to paint it again.
export function createChoiceCards(holder, { key, label, draw, choose, none = '' }) {
  const bar = document.createElement('div');
  bar.className = 'choice-bar';
  bar.innerHTML = '<input type="search" placeholder="Search"><div class="choice-filter"><button type="button" data-only="stars" aria-label="Only the ones with a star" title="Only the ones with a star">★</button><button type="button" data-only="all">All</button></div>';
  const search = bar.querySelector('input');
  search.setAttribute('aria-label', `Search ${label}`);
  const grid = document.createElement('div');
  grid.className = 'motion-cards';
  const empty = Object.assign(document.createElement('p'), { className: 'layer-hint', hidden: true });
  holder.append(bar, grid, empty);
  let only = 'all';
  const groups = document.createElement('div');
  groups.className = 'choice-groups';
  bar.append(groups);
  let shown = {};
  let built;
  let stars;
  function starred(group) {
    try { stars = JSON.parse(localStorage.getItem(key)) ?? {}; } catch { stars = {}; }
    return new Set(Array.isArray(stars[group]) ? stars[group] : []);
  }
  function build() {
    const { items, group } = shown;
    const mine = starred(group);
    const kinds = [...new Set(items.map(([, , kind]) => kind).filter(Boolean))];
    if (!['all', 'stars', ...kinds.map((kind) => `group ${kind}`)].includes(only)) only = 'all';
    groups.replaceChildren(...kinds.map((kind) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: kind });
      button.dataset.only = `group ${kind}`;
      return button;
    }));
    groups.hidden = groups.children.length < 2;
    grid.replaceChildren(...items.map(([id, name, kind, detail]) => {
      const card = document.createElement('div');
      card.className = 'choice-card';
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.kind = id;
      button.title = detail ? `${name}: ${detail}` : name;
      if (kind) card.dataset.group = kind;
      const small = document.createElement('small');
      small.textContent = name;
      button.append(draw(id, name, button), small);
      button.addEventListener('click', () => choose(id));
      card.append(button);
      if (id !== none) {
        const star = document.createElement('button');
        star.type = 'button';
        star.className = 'choice-star';
        star.textContent = '★';
        star.setAttribute('aria-pressed', String(mine.has(id)));
        star.title = 'Keep it with the ones that have a star';
        star.setAttribute('aria-label', `Star: ${name}`);
        star.addEventListener('click', () => {
          const now = starred(group);
          if (!now.delete(id)) now.add(id);
          localStorage.setItem(key, JSON.stringify({ ...stars, [group]: [...now] }));
          star.setAttribute('aria-pressed', String(now.has(id)));
          filter();
        });
        card.append(star);
      }
      return card;
    }));
  }
  function filter() {
    const words = search.value.trim().toLowerCase();
    const mine = starred(shown.group);
    let found = 0;
    for (const card of grid.children) {
      const { dataset, title } = card.firstElementChild;
      const fits = only === 'all' || dataset.kind === none || (only === 'stars' ? mine.has(dataset.kind) : words || only === `group ${card.dataset.group}`);
      card.hidden = !fits || !`${title} ${card.dataset.group ?? ''}`.toLowerCase().includes(words);
      if (!card.hidden && dataset.kind !== none) found++;
    }
    empty.hidden = found > 0;
    empty.textContent = words ? 'Nothing has this name.' : 'Press the star on a card to keep it here.';
    for (const button of bar.querySelectorAll('[data-only]')) button.setAttribute('aria-pressed', String(button.dataset.only === (words && only !== 'stars' ? 'all' : only)));
  }
  search.addEventListener('input', filter);
  search.addEventListener('keydown', (event) => event.stopPropagation());
  bar.addEventListener('click', (event) => {
    const wanted = event.target.closest('[data-only]')?.dataset.only;
    if (wanted) { only = wanted; if (wanted.startsWith('group ')) search.value = ''; filter(); }
  });
  return { grid,
    // `group` says which set of cards this is. The cards are only made again when it changes.
    render({ items, group, value }) {
      shown = { items, group };
      const shape = `${group} ${items.map(([id]) => id).join()}`;
      if (built !== shape) { built = shape; build(); }
      for (const card of grid.children) card.firstElementChild.setAttribute('aria-pressed', String(card.firstElementChild.dataset.kind === value));
      filter();
    } };
}
