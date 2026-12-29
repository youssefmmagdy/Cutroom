// The choice of what lies behind the pictures, in the canvas settings: a color, a blurred picture, or a card for each drawn one.
import { backgrounds } from './background-library.js';
import { movingBackgrounds, paintBackground } from './background-painter.js';

const names = { Gradients: 'Gradient', Patterns: 'Pattern', Moving: 'Moving' };
const inGroup = (group) => Object.keys(backgrounds).filter((id) => backgrounds[id].group === group);

export function createBackgroundPicker({ select, colorRow, color, cards, choose }) {
  const blurs = document.createElement('optgroup');
  blurs.label = 'Blur';
  blurs.append(...inGroup('Blur').map((id) => new Option(backgrounds[id].name, id)));
  const drawn = document.createElement('optgroup');
  drawn.label = 'Drawn';
  drawn.append(...Object.entries(names).map(([group, name]) => new Option(name, group)));
  select.replaceChildren(new Option('Color', 'color'), blurs, drawn);
  let group;
  let running;

  function stop() { cancelAnimationFrame(running); }
  function play(art, id) {
    stop();
    const start = performance.now();
    const step = (now) => { paintBackground(art.getContext('2d'), id, art.width, art.height, 1.7 + (now - start) / 1000); running = requestAnimationFrame(step); };
    running = requestAnimationFrame(step);
  }

  function fill(next) {
    group = next;
    stop();
    cards.hidden = !group;
    cards.replaceChildren(...(group ? inGroup(group) : []).map((id) => {
      const { name, detail } = backgrounds[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.dataset.background = id;
      card.title = `${name}: ${detail}`;
      card.setAttribute('aria-label', name);
      const art = document.createElement('canvas');
      Object.assign(art, { width: 144, height: 90 });
      const rest = () => { stop(); paintBackground(art.getContext('2d'), id, art.width, art.height, 1.7); };
      rest();
      card.append(art);
      card.addEventListener('click', () => choose(id));
      if (movingBackgrounds.includes(id)) {
        for (const type of ['pointerenter', 'focus']) card.addEventListener(type, () => play(art, id));
        for (const type of ['pointerleave', 'blur']) card.addEventListener(type, rest);
      }
      return card;
    }));
  }

  select.addEventListener('change', () => choose(select.value === 'color' ? '#000000' : names[select.value] ? inGroup(select.value)[0] : select.value));
  color.addEventListener('change', () => choose(color.value));
  let shown;
  return {
    // Cards are drawn when the settings are open and not before.
    show(background, open) {
      shown = background ?? shown;
      const from = backgrounds[shown]?.group;
      select.value = names[from] ? from : from ? shown : 'color';
      colorRow.hidden = Boolean(from);
      if (!from) color.value = shown;
      const next = open && names[from] ? from : undefined;
      if (next !== group) fill(next);
      for (const card of cards.children) card.setAttribute('aria-pressed', String(card.dataset.background === shown));
    }
  };
}
