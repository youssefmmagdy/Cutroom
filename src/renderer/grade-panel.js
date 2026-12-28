import { logs } from './camera-logs.js';
import { cleanGrade, curveChannels, curveThrough, singleColors, wheelTones } from './color-grade.js';

const $ = (id) => document.getElementById(id);
const side = 200;
const between = (value, low, high) => Math.max(low, Math.min(high, value));
const straight = () => [[0, 0], [1, 1]];
const inks = { all: '#eef2e6', red: '#ff6b5e', green: '#6fdc7a', blue: '#6ea8ff' };

// Curves, color wheels, single colors and LUTs of the selected picture or adjustment layer.
// `draft` shows a grade while something is dragged, `save` keeps it. `luts` lists, adds and matches.
export function createGradePanel({ getEntry, draft, save, luts, flash }) {
  let grade = {};
  let shownId;
  let channel = 'all';
  let point = -1;
  let color = 'red';
  let drag;
  let known = [];
  const graph = $('curve-graph');

  const merged = (change) => cleanGrade({ ...grade, ...change });
  const show = (change) => { grade = { ...grade, ...change }; draft(cleanGrade(grade)); };
  const keep = (change = {}) => save(merged(change));
  const pointsOf = () => grade.curves?.[channel] ?? straight();
  const withPoints = (points) => ({ curves: { ...grade.curves, [channel]: points } });

  // Curves
  $('curve-channels').replaceChildren(...Object.entries(curveChannels).map(([key, name]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.channel = key;
    button.textContent = name;
    button.style.setProperty('--ink', inks[key]);
    return button;
  }));
  $('curve-channels').addEventListener('click', ({ target }) => {
    if (!target.dataset.channel) return;
    channel = target.dataset.channel;
    point = -1;
    paintCurve();
  });
  function paintCurve() {
    const line = (points) => {
      const at = curveThrough(points);
      return Array.from({ length: 51 }, (_, step) => `${step ? 'L' : 'M'}${step * side / 50} ${((1 - at(step / 50)) * side).toFixed(1)}`).join('');
    };
    const others = Object.keys(curveChannels).filter((key) => key !== channel && grade.curves?.[key]);
    graph.innerHTML = `${[1, 2, 3].map((part) => `<path class="grid" d="M${part * side / 4} 0V${side}M0 ${part * side / 4}H${side}"/>`).join('')}<path class="grid" d="M0 ${side}L${side} 0"/>
      ${others.map((key) => `<path class="other" stroke="${inks[key]}" d="${line(grade.curves[key])}"/>`).join('')}<path stroke="${inks[channel]}" d="${line(pointsOf())}"/>
      ${pointsOf().map(([x, y], index) => `<circle data-point="${index}" cx="${x * side}" cy="${(1 - y) * side}" r="6" fill="${inks[channel]}"${index === point ? ' class="chosen"' : ''}/>`).join('')}`;
    for (const button of $('curve-channels').children) button.setAttribute('aria-pressed', String(button.dataset.channel === channel));
    $('curve-remove').disabled = !(point > 0 && point < pointsOf().length - 1);
    $('curve-reset').disabled = !grade.curves?.[channel];
  }
  const spot = (event) => {
    const box = graph.getBoundingClientRect();
    return [between((event.clientX - box.left) / box.width, 0, 1), between(1 - (event.clientY - box.top) / box.height, 0, 1)];
  };
  graph.addEventListener('pointerdown', (event) => {
    if (event.button || !getEntry()) return;
    const hit = event.target.dataset?.point;
    let points = pointsOf().map((entry) => [...entry]);
    if (hit === undefined) {
      // A press on free space puts a new point there and holds it.
      const [x, y] = spot(event);
      if (points.length >= 16 || points.some(([other]) => Math.abs(other - x) < 0.03)) return;
      points = [...points, [x, y]].sort((a, b) => a[0] - b[0]);
      point = points.findIndex(([other]) => other === x);
    } else point = Number(hit);
    drag = { points, before: grade, moved: hit === undefined };
    graph.setPointerCapture(event.pointerId);
    if (drag.moved) show(withPoints(points));
    paintCurve();
  });
  graph.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const [x, y] = spot(event);
    const { points } = drag;
    const low = point ? points[point - 1][0] + 0.02 : 0;
    const high = point < points.length - 1 ? points[point + 1][0] - 0.02 : 1;
    points[point] = [between(x, low, high), y];
    drag.moved = true;
    show(withPoints(points));
    paintCurve();
  });
  function endCurve(event) {
    if (!drag) return;
    const { moved, before } = drag;
    drag = undefined;
    if (event.type === 'pointercancel') { grade = before; draft(cleanGrade(grade)); paintCurve(); } else if (moved) keep();
  }
  graph.addEventListener('pointerup', endCurve);
  graph.addEventListener('pointercancel', endCurve);
  const removePoint = () => {
    const points = pointsOf();
    if (point < 1 || point >= points.length - 1) return;
    const next = points.filter((_, index) => index !== point);
    point = -1;
    keep(withPoints(next));
  };
  graph.addEventListener('dblclick', removePoint);
  $('curve-remove').addEventListener('click', removePoint);
  $('curve-reset').addEventListener('click', () => { point = -1; keep(withPoints(undefined)); });

  // Wheels
  const still = { x: 0, y: 0, level: 0 };
  const wheelOf = (tone) => ({ ...still, ...grade.wheels?.[tone] });
  $('color-wheels').replaceChildren(...Object.entries(wheelTones).map(([tone, name]) => {
    const holder = document.createElement('div');
    holder.className = 'color-wheel';
    holder.dataset.tone = tone;
    holder.innerHTML = '<span></span><div class="wheel-disc" tabindex="0" role="slider" title="Drag to push these tones to a color. Double-click to put it back."><i></i></div><input type="range" min="-100" max="100" step="1" title="Lighter or darker. Double-click to put it back.">';
    holder.firstElementChild.textContent = name;
    holder.querySelector('.wheel-disc').setAttribute('aria-label', `${name} color`);
    holder.querySelector('input').setAttribute('aria-label', `${name} light`);
    return holder;
  }));
  function paintWheels() {
    for (const holder of $('color-wheels').children) {
      const { x, y, level } = wheelOf(holder.dataset.tone);
      const puck = holder.querySelector('i');
      puck.style.left = `${50 + x * 46}%`;
      puck.style.top = `${50 - y * 46}%`;
      const amount = Math.hypot(x, y);
      holder.querySelector('.wheel-disc').setAttribute('aria-valuetext', amount ? `${Math.round(amount * 100)} percent toward ${Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360)} degrees` : 'no color');
      const slider = holder.querySelector('input');
      slider.value = level * 100;
      slider.style.setProperty('--fill', `${50 + level * 50}%`);
    }
  }
  const withWheel = (tone, change) => ({ wheels: { ...grade.wheels, [tone]: { ...wheelOf(tone), ...change } } });
  const toneOf = (event) => event.target.closest('[data-tone]')?.dataset.tone;
  let turning;
  function turn(event) {
    const box = turning.disc.getBoundingClientRect();
    let x = ((event.clientX - box.left) / box.width - 0.5) / 0.46;
    let y = -((event.clientY - box.top) / box.height - 0.5) / 0.46;
    const reach = Math.hypot(x, y);
    if (reach > 1) [x, y] = [x / reach, y / reach];
    if (reach < 0.05) [x, y] = [0, 0];
    show(withWheel(turning.tone, { x, y }));
    paintWheels();
  }
  $('color-wheels').addEventListener('pointerdown', (event) => {
    const disc = event.target.closest('.wheel-disc');
    if (!disc || event.button || !getEntry()) return;
    turning = { disc, tone: toneOf(event) };
    disc.setPointerCapture(event.pointerId);
  });
  $('color-wheels').addEventListener('pointermove', (event) => { if (turning) { turning.moved = true; turn(event); } });
  for (const type of ['pointerup', 'pointercancel']) $('color-wheels').addEventListener(type, () => {
    if (!turning) return;
    const { moved } = turning;
    turning = undefined;
    if (moved) keep();
  });
  $('color-wheels').addEventListener('dblclick', (event) => {
    const tone = toneOf(event);
    if (tone) keep(withWheel(tone, event.target.matches('input') ? { level: 0 } : { x: 0, y: 0 }));
  });
  $('color-wheels').addEventListener('keydown', (event) => {
    const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key] ?? [];
    if (x === undefined || !event.target.matches('.wheel-disc')) return;
    event.preventDefault();
    event.stopPropagation();
    const tone = toneOf(event);
    const now = wheelOf(tone);
    keep(withWheel(tone, { x: now.x + x * 0.05, y: now.y + y * 0.05 }));
  });
  $('color-wheels').addEventListener('input', (event) => { show(withWheel(toneOf(event), { level: event.target.valueAsNumber / 100 })); paintWheels(); });
  $('color-wheels').addEventListener('change', () => keep());

  // Single colors
  $('single-colors').replaceChildren(...Object.entries(singleColors).map(([key, [name, hue]]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.single = key;
    button.title = name;
    button.setAttribute('aria-label', name);
    button.style.background = `hsl(${hue} 85% 55%)`;
    return button;
  }));
  $('single-colors').addEventListener('click', ({ target }) => { if (target.dataset.single) { color = target.dataset.single; paintSingle(); } });
  const singleOf = () => ({ hue: 0, saturation: 0, light: 0, ...grade.colors?.[color] });
  function paintSingle() {
    for (const button of $('single-colors').children) {
      button.setAttribute('aria-pressed', String(button.dataset.single === color));
      button.classList.toggle('changed', Boolean(grade.colors?.[button.dataset.single]));
    }
    const values = singleOf();
    const [, hue] = singleColors[color];
    $('single-sliders').style.setProperty('--turn', `linear-gradient(90deg, hsl(${hue - 45} 85% 55%), hsl(${hue} 85% 55%), hsl(${hue + 45} 85% 55%))`);
    for (const slider of $('single-sliders').querySelectorAll('input')) {
      const value = Math.round(values[slider.dataset.part] * 100);
      slider.value = value;
      slider.style.setProperty('--fill', `${(value + 100) / 2}%`);
      slider.nextElementSibling.value = value > 0 ? `+${value}` : String(value);
    }
  }
  const withSingle = (change) => ({ colors: { ...grade.colors, [color]: { ...singleOf(), ...change } } });
  $('single-sliders').addEventListener('input', ({ target }) => { show(withSingle({ [target.dataset.part]: target.valueAsNumber / 100 })); paintSingle(); });
  $('single-sliders').addEventListener('change', () => keep());
  $('single-sliders').addEventListener('dblclick', ({ target }) => { if (target.dataset.part) keep(withSingle({ [target.dataset.part]: 0 })); });

  // LUTs
  $('log-choice').append(new Option('No log', ''), ...Object.entries(logs).map(([id, name]) => new Option(name, id)));
  $('log-choice').addEventListener('change', ({ target }) => keep({ log: target.value || undefined }));
  function paintLut() {
    const { lut } = grade;
    $('log-choice').value = grade.log ?? '';
    const options = [new Option('None', ''), ...known.map(({ key, name }) => new Option(name, key))];
    if (lut && !known.some(({ key }) => key === lut.key)) options.push(new Option(`${lut.name} (not on this computer)`, lut.key));
    $('lut-choice').replaceChildren(...options);
    $('lut-choice').value = lut?.key ?? '';
    $('lut-strength-row').hidden = !lut;
    const value = Math.round((lut?.strength ?? 1) * 100);
    $('lut-strength').value = value;
    $('lut-strength').style.setProperty('--fill', `${value}%`);
    $('lut-strength').nextElementSibling.value = String(value);
  }
  async function list() {
    try { known = await luts.list(); } catch { known = []; }
    paintLut();
  }
  $('lut-choice').addEventListener('change', ({ target }) => {
    const found = known.find(({ key }) => key === target.value);
    keep({ lut: found && { ...found, strength: 1 } });
  });
  $('lut-strength').addEventListener('input', ({ target }) => { show({ lut: { ...grade.lut, strength: target.valueAsNumber / 100 } }); paintLut(); });
  $('lut-strength').addEventListener('change', () => keep());
  $('lut-add').addEventListener('click', async () => {
    const id = getEntry()?.clip.id;
    try {
      const added = await luts.choose();
      await list();
      if (added.length && getEntry()?.clip.id === id) keep({ lut: { ...added[0], strength: 1 } });
    } catch (error) { flash(error); }
  });
  $('match-color').addEventListener('click', async () => {
    const id = getEntry()?.clip.id;
    const other = $('match-choice').value;
    if (!id || !other) return;
    $('match-color').disabled = true;
    try {
      const lut = await luts.match(other);
      await list();
      if (getEntry()?.clip.id === id) keep({ lut: { ...lut, strength: 1 } });
    } catch (error) { flash(error); }
    $('match-color').disabled = false;
  });

  list();
  return {
    // `others` are the clips whose color this one can take over.
    render(entry, others) {
      if (drag || turning) return;
      if (entry.clip.id !== shownId) { shownId = entry.clip.id; point = -1; }
      grade = entry.clip.grade ?? {};
      if (point >= pointsOf().length) point = -1;
      paintCurve();
      paintWheels();
      paintSingle();
      paintLut();
      $('match-row').hidden = !others.length;
      const chosen = $('match-choice').value;
      $('match-choice').replaceChildren(...others.map(({ id, name }) => new Option(name, id)));
      if (others.some(({ id }) => id === chosen)) $('match-choice').value = chosen;
      for (const [key, holder] of [['curves', 'curve-group'], ['wheels', 'wheel-group'], ['colors', 'single-group'], ['lut', 'lut-group']]) $(holder).classList.toggle('in-use', Boolean(grade[key] || key === 'lut' && grade.log));
    }
  };
}
