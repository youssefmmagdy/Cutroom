// The pen for free masks. Drawing: a click sets a corner, pulling makes a curve, a click on the first point closes the shape. After
// that every point can be moved, added on the line, removed, and made round or sharp.
import { createStage } from './pen-stage.js';
import { mostPoints, roundPoint, splitCurve } from './mask-shapes.js';

const exact = (value) => Math.round(value * 10000) / 10000 + 0;
// A drawing on the whole picture as a mask: its place and size, and the points inside of its own box.
export function boxedPoints(points) {
  const along = points.flatMap((a, index) => { const b = points[(index + 1) % points.length]; return Array.from({ length: 12 }, (_, step) => splitCurve(a, b, step / 12).middle); });
  const [left, right] = [Math.min(...along.map(([x]) => x)), Math.max(...along.map(([x]) => x))];
  const [top, bottom] = [Math.min(...along.map(([, y]) => y)), Math.max(...along.map(([, y]) => y))];
  const [w, h] = [Math.max(0.04, right - left) / 2, Math.max(0.04, bottom - top) / 2];
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  return { x: exact(x / 2), y: exact(y / 2), width: exact(w), height: exact(h), angle: 0,
    points: points.map(([px, py, a, b, c, d]) => [(px - x) / w, (py - y) / h, a / w, b / h, c / w, d / h].map(exact)) };
}

export function createMaskPen({ draft, finish, add, remove, drawn, cancel, flash }) {
  const stage = createStage('mask-pen');
  const { svg } = stage;
  let points = [];
  let chosen = -1;
  let mode;
  let drag;
  let pointer;
  let last = { at: -1000 };

  const line = () => {
    const parts = points.map((point, index) => {
      if (!index) return `M${stage.place(point).join(' ')}`;
      const before = points[index - 1];
      return `C${[[before[0] + before[4], before[1] + before[5]], [point[0] + point[2], point[1] + point[3]], point].map((spot) => stage.place(spot).join(' ')).join(' ')}`;
    });
    const [first, last] = [points[0], points.at(-1)];
    if (mode === 'edit' && first) parts.push(`C${[[last[0] + last[4], last[1] + last[5]], [first[0] + first[2], first[1] + first[3]], first].map((spot) => stage.place(spot).join(' ')).join(' ')}Z`);
    return parts.join('');
  };
  function paint() {
    svg.replaceChildren();
    if (mode === 'draw') stage.add('rect', { width: '100%', height: '100%', class: 'pen-sheet' });
    const path = line();
    stage.add('path', { d: path, class: 'pen-shadow' });
    stage.add('path', { d: path, class: 'pen-line' });
    if (mode === 'edit') stage.add('path', { d: path, class: 'pen-edge' }, { edge: '' }).append(Object.assign(document.createElementNS(svg.namespaceURI, 'title'), { textContent: 'Click to add a point' }));
    if (mode === 'draw' && points.length && pointer && !drag) {
      const last = points.at(-1);
      stage.add('path', { d: `M${stage.place(last).join(' ')}C${stage.place([last[0] + last[4], last[1] + last[5]]).join(' ')} ${stage.place(pointer).join(' ')} ${stage.place(pointer).join(' ')}`, class: 'pen-next' });
    }
    const open = points[chosen];
    if (open) for (const [arm, x, y] of [['in', open[2], open[3]], ['out', open[4], open[5]]]) if (x || y) {
      const [a, b] = [stage.place(open), stage.place([open[0] + x, open[1] + y])];
      stage.add('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'pen-arm-line' });
      stage.handle([open[0] + x, open[1] + y], { arm }, 'pen-arm');
    }
    points.forEach((point, index) => stage.handle(point, { point: index }, `${point.slice(2).some(Boolean) ? 'is-round' : 'is-sharp'}${index === chosen ? ' is-chosen' : ''}${mode === 'draw' && !index && points.length > 2 ? ' is-first' : ''}`,
      mode === 'edit' ? 'Drag to move. Double-click makes it round or sharp, Delete removes it' : index ? '' : 'Click to close the shape'));
  }

  function close() {
    if (points.length < 3) { flash('A shape needs three points at least. Click on the picture to set them.'); return; }
    const made = boxedPoints(points);
    stop();
    drawn(made);
  }
  function stop() { mode = undefined; points = []; chosen = -1; drag = undefined; pointer = undefined; stage.close(); }

  // The place on the line that is nearest to the pointer.
  function nearest(event) {
    let best = { far: Infinity };
    for (let index = 0; index < points.length; index++) for (let step = 1; step < 40; step++) {
      const far = stage.away(splitCurve(points[index], points[(index + 1) % points.length], step / 40).middle, event);
      if (far < best.far) best = { far, index, part: step / 40 };
    }
    return best;
  }

  svg.addEventListener('pointerdown', (event) => {
    if (!mode || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const on = event.target.closest('[data-point], [data-arm], [data-edge]');
    // The first press draws the handles anew, and then the browser knows of no double-click.
    const twice = event.timeStamp - last.at < 450 && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 5;
    last = { at: twice ? -1000 : event.timeStamp, x: event.clientX, y: event.clientY };
    if (twice && mode === 'draw') { close(); return; }
    if (twice && on?.dataset.point) { drag = undefined; pen.turn(Number(on.dataset.point)); return; }
    svg.setPointerCapture(event.pointerId);
    if (mode === 'draw') {
      if (on?.dataset.point === '0' && points.length > 2) { close(); return; }
      if (points.length >= mostPoints) return;
      points.push([...stage.spot(event), 0, 0, 0, 0]);
      chosen = points.length - 1;
      drag = { arm: 'new', x: event.clientX, y: event.clientY };
    } else if (on?.dataset.arm) drag = { arm: on.dataset.arm };
    else if (on?.dataset.point) { chosen = Number(on.dataset.point); drag = { point: chosen, x: event.clientX, y: event.clientY, from: stage.spot(event), was: points[chosen] }; }
    else if (on) { const { index, part } = nearest(event); chosen = index + 1; drag = undefined; add(index, part); return; }
    paint();
  });
  svg.addEventListener('pointermove', (event) => {
    if (!mode) return;
    const spot = stage.spot(event);
    if (mode === 'draw' && !drag) { pointer = spot; if (points.length) paint(); return; }
    if (!drag) return;
    const point = points[chosen];
    if (!point || drag.x !== undefined && !drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
    drag.moved = true;
    points = [...points];
    if (drag.arm) {
      const [x, y] = [spot[0] - point[0], spot[1] - point[1]];
      const next = [...point];
      if (drag.arm === 'new') next.splice(2, 4, -x, -y, x, y);
      else {
        const [own, other] = drag.arm === 'in' ? [2, 4] : [4, 2];
        // Both handles stay on one line, Alt moves only one and makes a corner between two curves.
        const reach = Math.hypot(point[other], point[other + 1]);
        const whole = Math.hypot(x, y);
        next.splice(own, 2, x, y);
        if (!event.altKey && reach && whole) next.splice(other, 2, -x / whole * reach, -y / whole * reach);
      }
      points[chosen] = next;
    } else points[chosen] = [drag.was[0] + spot[0] - drag.from[0], drag.was[1] + spot[1] - drag.from[1], ...point.slice(2)];
    paint();
    if (mode === 'edit') draft(points);
  });
  function end(event) {
    if (!drag) return;
    const { moved } = drag;
    drag = undefined;
    if (mode === 'edit' && moved) { if (event.type === 'pointercancel') cancel(); else finish(points.map((point) => point.map(exact))); }
    if (mode) paint();
  }
  for (const type of ['pointerup', 'pointercancel']) svg.addEventListener(type, end);

  const pen = {
    get drawing() { return mode === 'draw'; },
    get chosen() { return mode === 'edit' ? points[chosen] : undefined; },
    draw(view, width, height) { stop(); mode = 'draw'; stage.open(view, width, height); paint(); },
    // Follows the size of the preview while something is being drawn.
    place(view, width, height) { stage.open(view, width, height); paint(); },
    edit(list, view, width, height) {
      if (drag || mode === 'draw') return;
      mode = 'edit';
      points = list;
      if (chosen >= points.length) chosen = -1;
      stage.open(view, width, height);
      paint();
    },
    // A round point gets sharp, a sharp one gets the curve that its neighbours ask for.
    turn(index = chosen) {
      if (mode !== 'edit' || !points[index]) return;
      const point = points[index];
      finish(points.map((other, at) => at !== index ? other : point.slice(2).some(Boolean) ? [point[0], point[1], 0, 0, 0, 0] : roundPoint(points, index).map(exact)));
    },
    drop() { if (mode !== 'edit' || !points[chosen]) return false; const index = chosen; chosen = -1; remove(index); return true; },
    close: stop
  };
  // Keys go to the pen first while it is at work.
  window.addEventListener('keydown', (event) => {
    if (!mode || event.target.closest?.('input, textarea, select')) return;
    const { key } = event;
    if (mode === 'draw' && key === 'Escape') { stop(); cancel(); }
    else if (mode === 'draw' && key === 'Enter') close();
    else if (mode === 'draw' && ['Backspace', 'Delete'].includes(key)) { points.pop(); chosen = points.length - 1; paint(); }
    else if (mode === 'edit' && key === 'Escape' && points[chosen]) { chosen = -1; paint(); }
    else if (!(mode === 'edit' && ['Backspace', 'Delete'].includes(key) && pen.drop())) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  return pen;
}
