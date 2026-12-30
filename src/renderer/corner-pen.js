// The four corners of a picture on the preview. Each one can be dragged by itself, a side between two of them moves both.
import { createStage } from './pen-stage.js';
import { isFlat } from './corners.js';

const names = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
export function createCornerPen({ draft, finish, cancel }) {
  const stage = createStage('corner-pen');
  const { svg } = stage;
  let quad;
  let drag;
  function paint() {
    svg.replaceChildren();
    const line = `M${quad.map((point) => stage.place(point).join(' ')).join('L')}Z`;
    stage.add('path', { d: line, class: 'pen-shadow' });
    stage.add('path', { d: line, class: 'pen-line' });
    quad.forEach((point, index) => {
      const next = quad[(index + 1) % 4];
      const [a, b] = [stage.place(point), stage.place(next)];
      stage.add('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'pen-edge is-side' }, { side: index });
    });
    quad.forEach((point, index) => stage.handle(point, { corner: index }, 'is-round', `${names[index]} corner`));
  }
  svg.addEventListener('pointerdown', (event) => {
    const on = event.target.closest('[data-corner], [data-side]');
    if (!on || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const index = Number(on.dataset.corner ?? on.dataset.side);
    drag = { moves: on.dataset.corner ? [index] : [index, (index + 1) % 4], from: stage.spot(event), was: quad };
    svg.setPointerCapture(event.pointerId);
  });
  svg.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const spot = stage.spot(event);
    // Shift is for fine work: the corner goes a fifth of the way.
    const slow = event.shiftKey ? 0.2 : 1;
    const next = drag.was.map(([x, y], index) => drag.moves.includes(index) ? [x + (spot[0] - drag.from[0]) * slow, y + (spot[1] - drag.from[1]) * slow] : [x, y]);
    if (!isFlat(next)) return;
    drag.moved = true;
    quad = next;
    paint();
    draft(quad);
  });
  for (const type of ['pointerup', 'pointercancel']) svg.addEventListener(type, () => {
    if (!drag) return;
    const { moved } = drag;
    drag = undefined;
    if (moved && type === 'pointerup') finish(quad);
    else if (moved) cancel();
  });
  return {
    render(next, width, height) {
      if (drag) return;
      if (!next) { stage.close(); return; }
      quad = next;
      stage.open([1, 0, 0, 0, 1, 0, 0, 0, 1], width, height);
      paint();
    }
  };
}
