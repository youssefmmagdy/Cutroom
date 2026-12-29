import { clipLength, presetCurve, speedAt, speedCurves, speedLimits } from './project-model.js';

const $ = (id) => document.getElementById(id);
const [width, height, edge] = [260, 116, 8];
const between = (value, low, high) => Math.max(low, Math.min(high, value));
const across = (part) => edge + part * (width - 2 * edge);
// Half speed is as far from normal as double speed is.
const down = (speed) => edge + (1 - (Math.log10(speed) + 1) / 2) * (height - 2 * edge);
const speedFrom = (y) => Number(between(10 ** ((1 - (y - edge) / (height - 2 * edge)) * 2 - 1), ...speedLimits).toFixed(2));

// The graph of a clip's speed: from left to right through the clip, faster is higher. Its points can be dragged.
export function createSpeedCurve({ getEntry, getTime, change }) {
  const graph = $('speed-graph');
  let points = [];
  let chosen = -1;
  let drag;

  $('speed-presets').replaceChildren(...Object.entries(speedCurves).map(([key, { name, detail = '', points: shape }]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.curve = key;
    button.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><path d="${line(shape)}"/></svg><span></span>`;
    button.lastElementChild.textContent = name;
    button.title = detail;
    return button;
  }));

  function line(shape) {
    const parts = [];
    for (let step = 0; step <= 60; step++) {
      const at = step / 60;
      const next = shape.findIndex(([place]) => place >= at);
      const [a, b] = next < 1 ? [shape.at(next), shape.at(next)] : [shape[next - 1], shape[next]];
      const speed = a === b ? a[1] : a[1] + (b[1] - a[1]) * (at - a[0]) / (b[0] - a[0]);
      parts.push(`${step ? 'L' : 'M'}${across(at).toFixed(1)} ${down(speed).toFixed(1)}`);
    }
    return parts.join('');
  }

  // Points outside a trimmed clip stay in the project; the graph shows the part in use.
  function read(clip) {
    const place = (time) => (time - clip.in) / (clip.out - clip.in);
    const inside = clip.curve.filter(({ time }) => time > clip.in + 0.001 && time < clip.out - 0.001);
    return [[0, speedAt(clip, clip.in)], ...inside.map(({ time, speed }) => [place(time), speed]), [1, speedAt(clip, clip.out)]];
  }

  function draw() {
    const marks = [0.1, 1, 10].map((speed) => `<line x1="${edge}" x2="${width - edge}" y1="${down(speed)}" y2="${down(speed)}"${speed === 1 ? ' class="normal"' : ''}/>
      <text x="${width - edge - 2}" y="${down(speed) + (speed === 10 ? 11 : -3)}">${speed}×</text>`).join('');
    graph.innerHTML = `${marks}<path d="${line(points)}"/><line id="speed-now" y1="${edge}" y2="${height - edge}"/>${points.map(([at, speed], index) =>
      `<circle data-point="${index}" cx="${across(at)}" cy="${down(speed)}" r="6"${index === chosen ? ' class="chosen"' : ''}><title>${speed.toFixed(2)}×</title></circle>`).join('')}`;
    const point = points[chosen];
    $('speed-point').disabled = !point;
    if ($('speed-point') !== document.activeElement) $('speed-point').value = point ? Number(point[1].toFixed(2)) : '';
    $('speed-point-remove').disabled = !point || chosen === 0 || chosen === points.length - 1;
  }

  function paintTime() {
    const entry = getEntry();
    const now = $('speed-now');
    if (!entry?.clip.curve || !now) return;
    const part = place(entry);
    now.setAttribute('x1', across(part));
    now.setAttribute('x2', across(part));
    now.style.opacity = getTime() >= entry.start && getTime() <= entry.end ? 1 : 0;
  }

  const place = (entry) => between((getEntry.source(entry) - entry.clip.in) / (entry.clip.out - entry.clip.in), 0, 1);

  function paint(entry) {
    const clip = entry?.clip;
    for (const button of $('speed-presets').children) button.setAttribute('aria-pressed', 'false');
    $('speed-curve-edit').hidden = !clip?.curve;
    if (!clip?.curve) { chosen = -1; return; }
    if (drag) return;
    points = read(clip);
    if (chosen >= points.length) chosen = -1;
    draw();
    paintTime();
  }

  const save = () => { const entry = getEntry(); if (entry) change(entry.clip, { curve: presetCurve(entry.clip, points), speed: undefined }); };
  const spot = (event) => {
    const box = graph.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * width, (event.clientY - box.top) / box.height * height];
  };

  $('speed-presets').addEventListener('click', (event) => {
    const key = event.target.closest('[data-curve]')?.dataset.curve;
    const entry = getEntry();
    if (!key || !entry) return;
    chosen = -1;
    points = speedCurves[key].points.map((point) => [...point]);
    save();
  });
  graph.addEventListener('pointerdown', (event) => {
    const index = event.target.dataset?.point;
    if (index === undefined) return;
    chosen = Number(index);
    drag = { moved: false };
    graph.setPointerCapture(event.pointerId);
    draw();
  });
  graph.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const [x, y] = spot(event);
    const last = points.length - 1;
    const at = chosen === 0 ? 0 : chosen === last ? 1 : between((x - edge) / (width - 2 * edge), points[chosen - 1][0] + 0.01, points[chosen + 1][0] - 0.01);
    const speed = speedFrom(y);
    // Close to normal it holds on to normal.
    points[chosen] = [at, Math.abs(Math.log10(speed)) < 0.035 ? 1 : speed];
    drag.moved = true;
    draw();
    const { clip } = getEntry();
    $('speed-curve-length').textContent = `${clipLength({ ...clip, curve: presetCurve(clip, points) }).toFixed(2)} s`;
  });
  const finish = () => {
    if (!drag) return;
    const { moved } = drag;
    drag = undefined;
    if (moved) save();
  };
  graph.addEventListener('pointerup', finish);
  graph.addEventListener('pointercancel', finish);
  graph.addEventListener('dblclick', (event) => {
    if (event.target.dataset?.point !== undefined) return;
    add(between((spot(event)[0] - edge) / (width - 2 * edge), 0.01, 0.99));
  });

  function add(at) {
    if (points.length >= 30 || points.some(([other]) => Math.abs(other - at) < 0.01)) return;
    const { clip } = getEntry();
    points = [...points, [at, speedAt(clip, clip.in + at * (clip.out - clip.in))]].sort((a, b) => a[0] - b[0]);
    chosen = points.findIndex(([other]) => other === at);
    save();
  }
  $('speed-point-add').addEventListener('click', () => { const entry = getEntry(); if (entry?.clip.curve) add(place(entry)); });
  $('speed-point-remove').addEventListener('click', () => {
    if (chosen < 1 || chosen >= points.length - 1) return;
    points.splice(chosen, 1);
    chosen = -1;
    save();
  });
  $('speed-point').addEventListener('change', (event) => {
    const speed = event.target.valueAsNumber;
    if (!points[chosen] || !Number.isFinite(speed)) return;
    points[chosen] = [points[chosen][0], between(speed, ...speedLimits)];
    save();
  });
  $('speed-curve-remove').addEventListener('click', () => { const entry = getEntry(); if (entry) change(entry.clip, { curve: undefined }); });
  return { paint, paintTime };
}
