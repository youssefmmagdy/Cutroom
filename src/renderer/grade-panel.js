import { logs } from './camera-logs.js';
import { cleanGrade, curveChannels, curveThrough, singleColors, wheelTones } from './color-grade.js';
import { createColorPicks } from './color-picks.js';
import { byColorCurve, hueCurves } from './color-tools.js';

const $ = (id) => document.getElementById(id);
const side = 200;
const between = (value, low, high) => Math.max(low, Math.min(high, value));
const straight = () => [[0, 0], [1, 1]];
const inks = { all: '#eef2e6', red: '#ff6b5e', green: '#6fdc7a', blue: '#6ea8ff' };

// Curves, color wheels, single colors and LUTs of the selected picture or adjustment layer.
// `draft` shows a grade while something is dragged, `save` keeps it. `luts` lists, adds and matches. `eye` reads colors from the
// picture and shows what a chosen color reaches.
export function createGradePanel({ getEntry, draft, save, luts, flash, eye }) {
  let grade = {};
  let shownId;
  let channel = 'all';
  // Which curve is open: '' for brightness and the channels, or one of the curves by color.
  let kind = '';
  let point = -1;
  let color = 'red';
  let drag;
  let known = [];
  const graph = $('curve-graph');

  const merged = (change) => cleanGrade({ ...grade, ...change });
  const show = (change) => { grade = { ...grade, ...change }; draft(cleanGrade(grade)); };
  const keep = (change = {}) => save(merged(change));
  const level = () => [[0, 0.5], [1, 0.5]];
  const circular = () => kind && kind !== 'tones';
  const pointsOf = () => kind ? grade.byColor?.[kind] ?? (circular() ? [] : level()) : grade.curves?.[channel] ?? straight();
  const withPoints = (points) => kind ? { byColor: { ...grade.byColor, [kind]: points } } : { curves: { ...grade.curves, [channel]: points } };
  const isEnd = (index, points = pointsOf()) => !circular() && (index < 1 || index >= points.length - 1);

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
  $('curve-kind').append(...Object.entries(hueCurves).map(([key, name]) => new Option(name, key)));
  $('curve-kind').addEventListener('change', ({ target }) => { kind = target.value; point = -1; paintCurve(); });
  const curveHints = { hue: 'Turns one color into another. Up and down go round the color circle in opposite ways.', saturation: 'Makes one color stronger or weaker.', light: 'Makes one color brighter or darker.',
    tones: 'Makes the colors of dark or bright parts stronger or weaker. Dark is on the left.' };
  // The colors behind a curve by color, so it is clear which place belongs to which one.
  function backdrop() {
    if (!kind) return '';
    const stops = kind === 'tones' ? [[0, '#000'], [1, '#fff']] : Array.from({ length: 13 }, (_, step) => [step / 12, `hsl(${step * 30} 90% 55%)`]);
    return `<defs><linearGradient id="curve-colors">${stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}</linearGradient></defs><rect class="curve-band" x="0" y="0" width="${side}" height="${side}" fill="url(#curve-colors)"/><rect x="0" y="${side - 9}" width="${side}" height="9" fill="url(#curve-colors)"/><path class="grid middle" d="M0 ${side / 2}H${side}"/>`;
  }
  function paintCurve() {
    const line = (points) => {
      const at = kind ? byColorCurve(kind, points) : curveThrough(points);
      const steps = kind ? 100 : 50;
      return Array.from({ length: steps + 1 }, (_, step) => `${step ? 'L' : 'M'}${step * side / steps} ${((1 - at(step / steps)) * side).toFixed(1)}`).join('');
    };
    const others = kind ? [] : Object.keys(curveChannels).filter((key) => key !== channel && grade.curves?.[key]);
    const ink = kind ? inks.all : inks[channel];
    graph.innerHTML = `${backdrop()}${[1, 2, 3].map((part) => `<path class="grid" d="M${part * side / 4} 0V${side}M0 ${part * side / 4}H${side}"/>`).join('')}${kind ? '' : `<path class="grid" d="M0 ${side}L${side} 0"/>`}
      ${others.map((key) => `<path class="other" stroke="${inks[key]}" d="${line(grade.curves[key])}"/>`).join('')}<path stroke="${ink}" d="${line(pointsOf())}"/>
      ${pointsOf().map(([x, y], index) => `<circle data-point="${index}" cx="${x * side}" cy="${(1 - y) * side}" r="6" fill="${ink}"${index === point ? ' class="chosen"' : ''}/>`).join('')}`;
    for (const button of $('curve-channels').children) button.setAttribute('aria-pressed', String(button.dataset.channel === channel));
    $('curve-kind').value = kind;
    for (const option of $('curve-kind').options) option.textContent = `${option.value ? hueCurves[option.value] : 'Brightness and channels'}${(option.value ? grade.byColor?.[option.value] : grade.curves) ? ' •' : ''}`;
    $('curve-channels').hidden = Boolean(kind);
    $('curve-pick').hidden = $('curve-hint').hidden = !kind;
    $('curve-hint').textContent = curveHints[kind] ?? '';
    $('curve-reset').textContent = kind ? 'Flat again' : 'Straight again';
    $('curve-remove').disabled = point < 0 || isEnd(point);
    $('curve-reset').disabled = !(kind ? grade.byColor?.[kind] : grade.curves?.[channel]);
  }
  const spot = (event) => {
    const box = graph.getBoundingClientRect();
    return [between((event.clientX - box.left) / box.width, 0, 1), between(1 - (event.clientY - box.top) / box.height, 0, 1)];
  };
  // A new point on a curve. On a curve by color it brings a point on each side that stays where it is, so only the hues near it move.
  function withPoint(points, x, y) {
    if (points.length >= 16 || points.some(([other]) => Math.abs(other - x) < 0.03)) return undefined;
    const added = [[x, y]];
    if (circular()) {
      const at = byColorCurve(kind, points);
      for (const place of [x - 0.09, x + 0.09].map((value) => (value + 1) % 1)) {
        const free = points.length + added.length < 16 && [...points, [x]].every(([other]) => Math.min(Math.abs(other - place), 1 - Math.abs(other - place)) > 0.06);
        if (free) added.push([Math.min(0.99, place), at(place)]);
      }
    }
    const next = [...points, ...added].sort((a, b) => a[0] - b[0]);
    return { points: next, point: next.findIndex(([other]) => other === x) };
  }
  graph.addEventListener('pointerdown', (event) => {
    if (event.button || !getEntry()) return;
    const hit = event.target.dataset?.point;
    let points = pointsOf().map((entry) => [...entry]);
    if (hit === undefined) {
      // A press on free space puts a new point there and holds it.
      const [x, y] = spot(event);
      const more = withPoint(points, x, y);
      if (!more) return;
      ({ points, point } = more);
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
    const high = point < points.length - 1 ? points[point + 1][0] - 0.02 : circular() ? 0.99 : 1;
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
    if (point < 0 || isEnd(point, points)) return;
    const next = points.filter((_, index) => index !== point);
    point = -1;
    keep(withPoints(next));
  };
  graph.addEventListener('dblclick', removePoint);
  $('curve-remove').addEventListener('click', removePoint);
  $('curve-reset').addEventListener('click', () => { point = -1; keep(withPoints(undefined)); });

  $('curve-pick').addEventListener('click', async () => {
    const pick = await eye.pickColor();
    if (!pick) return;
    if (circular() && pick.reach[0] >= 180) { flash(new Error('That is gray and has no color. Click something colorful.')); return; }
    const x = kind === 'tones' ? between(pick.at[2], 0.03, 0.97) : between(pick.at[0] / 360, 0, 0.99);
    const near = pointsOf().findIndex(([other]) => Math.abs(other - x) < 0.03);
    if (near >= 0) { point = near; paintCurve(); return; }
    // The point begins on the line. A little up shows where it is and keeps it.
    const added = withPoint(pointsOf(), x, between(byColorCurve(kind, pointsOf())(x) + 0.08, 0, 1));
    if (!added) return;
    ({ point } = added);
    keep(withPoints(added.points));
  });

  // Vibrance
  function paintVibrance(value) {
    const shown = Math.round(value * 100);
    $('vibrance').value = shown;
    $('vibrance').style.setProperty('--fill', `${(shown + 100) / 2}%`);
    $('vibrance').nextElementSibling.value = shown > 0 ? `+${shown}` : String(shown);
  }
  $('vibrance').addEventListener('input', ({ target }) => { show({ vibrance: target.valueAsNumber / 100 }); paintVibrance(grade.vibrance); });
  $('vibrance').addEventListener('change', () => keep());
  $('vibrance').addEventListener('dblclick', () => keep({ vibrance: undefined }));

  // Chosen colors
  const picks = createColorPicks({ now: () => grade.picks, show: (next) => show({ picks: next }), keep: (next) => keep({ picks: next }), pickColor: eye.pickColor, look: eye.look, looked: eye.looked, flash: eye.note });
  $('pick-group').addEventListener('toggle', () => { if (!$('pick-group').open) { eye.look(undefined); picks.paint(); } });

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
    refreshLuts: list,
    // `others` are the clips whose color this one can take over.
    render(entry, others) {
      if (drag || turning) return;
      if (entry.clip.id !== shownId) { shownId = entry.clip.id; point = -1; picks.letGo(); }
      grade = entry.clip.grade ?? {};
      if (point >= pointsOf().length) point = -1;
      paintCurve();
      paintWheels();
      paintSingle();
      paintVibrance(grade.vibrance ?? 0);
      picks.paint();
      paintLut();
      $('match-row').hidden = !others.length;
      const chosen = $('match-choice').value;
      const [clips, references] = [false, true].map((kind) => others.filter(({ reference = false }) => reference === kind).map(({ id, name }) => new Option(name, id)));
      const group = Object.assign(document.createElement('optgroup'), { label: 'Reference pictures' });
      group.append(...references);
      $('match-choice').replaceChildren(...clips, ...(references.length ? [group] : []));
      if (others.some(({ id }) => id === chosen)) $('match-choice').value = chosen;
      for (const [key, holder] of [['curves', 'curve-group'], ['wheels', 'wheel-group'], ['colors', 'single-group'], ['picks', 'pick-group'], ['lut', 'lut-group']]) $(holder).classList.toggle('in-use', Boolean(grade[key] || key === 'lut' && grade.log || key === 'curves' && grade.byColor));
    }
  };
}
