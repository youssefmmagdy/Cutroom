// The Mask settings: the shapes as small pictures, the list of masks of an item, and what belongs to one of them.
import { maskKinds, maskShapes, shapeSvg } from './mask-shapes.js';
import { maskJoins, masksOf, mostMasks } from './mask-tools.js';

import { captionFonts } from './caption-styles.js';

const $ = (id) => document.getElementById(id);
const picture = (id) => id === '' ? '<path d="M5.5 5.5l13 13"/><circle cx="12" cy="12" r="9"/>'
  : id === 'free' ? '<path d="M4 19c2-9 7-1 9-8s5-6 7-6"/><path d="M2.500 17.500h3v3h-3zM11.500 9.500h3v3h-3zM18.500 3.500h3v3h-3z" fill="currentColor"/>'
    : id === 'words' ? '<path d="M4 7V4h16v3M12 4v16M8.500 20h7" stroke-width="2.600"/>' : `<path d="${shapeSvg(id)}" fill="currentColor" stroke="none"/>`;
const icon = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${picture(id)}</svg>`;

export function createMaskPanel({ choose, pick, add, remove, move, change, free, redraw }) {
  const shapes = { '': 'No mask', free: 'Draw your own shape', words: 'Words', ...maskShapes };
  $('mask-shapes').append(...Object.entries(shapes).map(([id, name]) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', title: name, innerHTML: icon(id) });
    button.dataset.shape = id;
    button.setAttribute('aria-label', name);
    return button;
  }));
  $('mask-shapes').addEventListener('click', (event) => { const shape = event.target.closest('[data-shape]')?.dataset.shape; if (shape !== undefined) choose(shape); });
  for (const font of captionFonts) $('mask-font').add(new Option(font, font));
  for (const [id, name] of Object.entries(maskJoins)) $('mask-join').add(new Option(name, id));
  $('mask-join').addEventListener('change', ({ target }) => change({ join: target.value === 'add' ? undefined : target.value }));
  $('mask-add').addEventListener('click', add);
  $('mask-free').addEventListener('click', free);
  $('mask-redraw').addEventListener('click', redraw);
  $('mask-text').addEventListener('change', ({ target }) => change({ text: target.value }));
  $('mask-font').addEventListener('change', ({ target }) => change({ font: target.value }));
  $('mask-list').addEventListener('click', (event) => {
    const row = event.target.closest('[data-index]');
    if (!row) return;
    const [index, act] = [Number(row.dataset.index), event.target.closest('[data-act]')?.dataset.act];
    if (act === 'remove') remove(index);
    else if (act === 'up' || act === 'down') move(index, index + (act === 'up' ? -1 : 1));
    else if (act === 'show') change({ off: row.classList.contains('is-off') ? undefined : true }, index);
    else pick(index);
  });

  return function render(clip, index) {
    const masks = masksOf(clip);
    const mask = masks[index];
    for (const button of $('mask-shapes').children) button.setAttribute('aria-pressed', String(button.dataset.shape === (mask?.shape ?? '')));
    $('mask-many').hidden = !mask;
    $('mask-add').disabled = masks.length >= mostMasks;
    $('mask-list').hidden = masks.length < 2 && !mask?.off;
    $('mask-list').replaceChildren(...masks.map((one, at) => {
      const row = document.createElement('div');
      row.className = `mask-row${at === index ? ' is-open' : ''}${one.off ? ' is-off' : ''}`;
      row.dataset.index = at;
      const name = one.shape === 'words' ? one.text.split('\n')[0] || 'Words' : maskKinds[one.shape];
      const button = (act, label, text, off) => Object.assign(document.createElement('button'), { type: 'button', title: label, ariaLabel: label, innerHTML: text, disabled: Boolean(off) }, {});
      const parts = [['show', one.off ? 'Turn this mask on' : 'Turn this mask off', '<svg viewBox="0 0 24 24"><path d="M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>'],
        ['up', 'Earlier', '↑', !at], ['down', 'Later', '↓', at === masks.length - 1], ['remove', 'Remove this mask', '×']].map(([act, ...rest]) => { const made = button(act, ...rest); made.dataset.act = act; return made; });
      const open = Object.assign(document.createElement('button'), { type: 'button', className: 'mask-name', innerHTML: `${icon(one.shape)}<span></span><small></small>` });
      open.querySelector('span').textContent = name;
      open.querySelector('small').textContent = at || one.join ? maskJoins[one.join ?? 'add'] : '';
      open.setAttribute('aria-pressed', String(at === index));
      row.append(open, ...parts);
      return row;
    }));
    $('mask-join-row').hidden = masks.length < 2;
    $('mask-join').value = mask?.join ?? 'add';
    $('mask-words').hidden = mask?.shape !== 'words';
    if (mask?.shape === 'words') { if (document.activeElement !== $('mask-text')) $('mask-text').value = mask.text; $('mask-font').value = mask.font ?? ''; }
    $('mask-free').hidden = !mask || ['free', 'words'].includes(mask.shape);
    $('mask-free-row').hidden = mask?.shape !== 'free';
    $('mask-hint').textContent = mask?.shape === 'free' ? 'Drag the points on the preview. Click on the line to add one, double-click a point to make it round or sharp, press Delete to remove it.'
      : 'Drag the mask on the preview to move it, and its corners to change its size.';
  };
}
