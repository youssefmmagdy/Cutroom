// A drawing layer over the preview for points that can be dragged: the pen of a mask and the corners of a picture. One unit of it is
// one point of the screen, so the handles are equally easy to grab at every zoom.
import { through, turnedBack } from './corners.js';

const space = 'http://www.w3.org/2000/svg';
export function createStage(id) {
  const svg = document.createElementNS(space, 'svg');
  Object.assign(svg, { id });
  svg.setAttribute('class', 'pen-stage');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  document.getElementById('picture-controls').after(svg);
  svg.style.display = 'none';
  let size = { width: 1, height: 1 };
  let view;
  let back;
  const stage = {
    svg,
    // `matrix` brings the points of the drawing to the canvas of `width` by `height`.
    open(matrix, width, height) {
      svg.style.display = '';
      const rect = svg.getBoundingClientRect();
      size = { width: rect.width || 1, height: rect.height || 1 };
      svg.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`);
      view = matrix.map((value, index) => value * (index < 3 ? size.width / width : index < 6 ? size.height / height : 1));
      back = turnedBack(view);
    },
    close() { svg.style.display = 'none'; svg.replaceChildren(); },
    get shown() { return svg.style.display !== 'none'; },
    place: (point) => through(view, point),
    // The point of the drawing under the pointer.
    spot(event) { const rect = svg.getBoundingClientRect(); return through(back, [event.clientX - rect.left, event.clientY - rect.top]); },
    away: (a, event) => { const rect = svg.getBoundingClientRect(); const [x, y] = through(view, a); return Math.hypot(event.clientX - rect.left - x, event.clientY - rect.top - y); },
    add(kind, values, data = {}) {
      const part = document.createElementNS(space, kind);
      for (const [name, value] of Object.entries(values)) part.setAttribute(name, value);
      Object.assign(part.dataset, data);
      svg.append(part);
      return part;
    },
    // A handle with a large invisible area around it.
    handle(point, data, name, title) {
      const [x, y] = stage.place(point);
      const group = stage.add('g', { class: `pen-handle ${name}` }, data);
      for (const [r, kind] of [[13, 'pen-reach'], [name.includes('pen-arm') ? 4 : 5.5, 'pen-dot']]) {
        const dot = document.createElementNS(space, name.includes('is-sharp') && kind === 'pen-dot' ? 'rect' : 'circle');
        const values = dot.tagName === 'rect' ? { x: x - 5, y: y - 5, width: 10, height: 10, rx: 1.5 } : { cx: x, cy: y, r };
        for (const [key, value] of Object.entries({ ...values, class: kind })) dot.setAttribute(key, value);
        group.append(dot);
      }
      if (title) group.append(Object.assign(document.createElementNS(space, 'title'), { textContent: title }));
      return group;
    }
  };
  return stage;
}
