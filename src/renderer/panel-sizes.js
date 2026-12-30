// The edges between the sections of the window. Each can be dragged, and keeps its size for the next time.
// The style sheet holds the limits, so a section always leaves room for the preview, also in a small window.
const edges = {
  left: { panel: '.media-panel', name: 'Library width', across: true, grows: 1 },
  right: { panel: '.inspector', name: 'Settings width', across: true, grows: -1 },
  chat: { panel: '#claude-chat', name: 'Chat width', across: true, grows: -1 },
  bottom: { panel: '#timeline', name: 'Timeline height', across: false, grows: -1 }
};
const store = 'panel-sizes';

export function cleanSizes(value) {
  return Object.fromEntries(Object.keys(edges).filter((key) => Number.isFinite(value?.[key]) && value[key] > 0).map((key) => [key, Math.round(value[key])]));
}

export function createPanelSizes() {
  let sizes = {};
  try { sizes = cleanSizes(JSON.parse(localStorage.getItem(store))); } catch {}
  const save = () => localStorage.setItem(store, JSON.stringify(sizes));
  for (const [key, { panel: selector, name, across, grows }] of Object.entries(edges)) {
    const panel = document.querySelector(selector);
    const edge = document.createElement('div');
    edge.className = `panel-edge ${key}`;
    edge.tabIndex = 0;
    edge.title = 'Drag to resize. Double-click for the usual size';
    edge.setAttribute('role', 'separator');
    edge.setAttribute('aria-label', name);
    edge.setAttribute('aria-orientation', across ? 'vertical' : 'horizontal');
    const property = `--${key}-size`;
    const measure = () => panel.getBoundingClientRect()[across ? 'width' : 'height'];
    const place = (event) => across ? event.clientX : event.clientY;
    function paint() {
      if (sizes[key]) document.body.style.setProperty(property, `${sizes[key]}px`);
      else document.body.style.removeProperty(property);
    }
    // What is kept is the size the panel really got, so dragging back answers at once.
    function resize(size) {
      sizes[key] = Math.max(1, Math.round(size));
      paint();
      sizes[key] = Math.round(measure());
      paint();
    }
    let drag;
    edge.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      if (event.button !== 0 || drag) return;
      event.preventDefault();
      drag = { id: event.pointerId, from: place(event), size: measure() };
      edge.setPointerCapture(event.pointerId);
      edge.classList.add('dragging');
    });
    edge.addEventListener('pointermove', (event) => {
      if (drag?.id !== event.pointerId || place(event) === drag.last) return;
      drag.last = place(event);
      resize(drag.size + (drag.last - drag.from) * grows);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) edge.addEventListener(type, (event) => {
      if (drag?.id !== event.pointerId) return;
      drag = undefined;
      edge.classList.remove('dragging');
      save();
    });
    edge.addEventListener('dblclick', (event) => {
      event.stopPropagation();
      delete sizes[key];
      paint();
      save();
    });
    edge.addEventListener('keydown', (event) => {
      const way = (across ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 })[event.key];
      if (!way) return;
      event.preventDefault();
      event.stopPropagation();
      resize(measure() + way * grows * 16);
      save();
    });
    paint();
    panel.append(edge);
  }
  // Beside wide sections the playback buttons get a line of their own.
  const viewer = document.querySelector('.viewer');
  new ResizeObserver(([{ contentRect: { width } }]) => viewer.classList.toggle('narrow', width > 0 && width < 640)).observe(viewer);
}
