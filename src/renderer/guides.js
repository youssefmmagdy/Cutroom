// Lines over the preview: what the buttons and texts of an app cover, thirds and the center. Dragged items hold on to them.
const $ = (id) => document.getElementById(id);
const store = 'guides';
// In pixels of an upright picture of 1080 × 1920. The apps change these now and then and do not publish exact numbers,
// so these are on the careful side.
export const safeAreas = {
  reels: { name: 'Instagram Reels', top: 269, right: 65, bottom: 672, left: 65 },
  tiktok: { name: 'TikTok', top: 108, right: 120, bottom: 320, left: 60 },
  shorts: { name: 'YouTube Shorts', top: 288, right: 192, bottom: 672, left: 48 }
};
const upright = (aspect) => Math.abs(aspect - 9 / 16) < 0.02;
export function safeArea(name, aspect) {
  const area = upright(aspect) && safeAreas[name];
  return area ? { left: area.left / 1080, right: 1 - area.right / 1080, top: area.top / 1920, bottom: 1 - area.bottom / 1920 } : undefined;
}

export function guideLines({ thirds, area }, aspect) {
  const safe = safeArea(area, aspect);
  return { x: [0, 0.5, 1, ...(thirds ? [1 / 3, 2 / 3] : []), ...(safe ? [safe.left, safe.right] : [])],
    y: [0, 0.5, 1, ...(thirds ? [1 / 3, 2 / 3] : []), ...(safe ? [safe.top, safe.bottom] : [])] };
}
// How far to move a box, in parts of the picture, so that an edge or its middle meets the nearest line.
export function snapBox({ left, right, top, bottom }, lines, room) {
  const nearest = (edges, list, limit) => {
    let best = { by: 0 };
    let distance = limit;
    for (const edge of edges) for (const line of list) if (Math.abs(line - edge) < distance) { distance = Math.abs(line - edge); best = { by: line - edge, line }; }
    return best;
  };
  const [x, y] = [nearest([(left + right) / 2, left, right], lines.x, room.x), nearest([(top + bottom) / 2, top, bottom], lines.y, room.y)];
  return { x: x.by, y: y.by, lines: { x: x.line, y: y.line } };
}

// The angle of something that is turned around its middle, in degrees. `before` and `now` say where the pointer is from there.
// It holds on to every eighth of a turn unless it is `free`. With keyframes the angle may go past half a turn.
export function turned(angle, before, now, { free = false, animated = false } = {}) {
  const half = (value) => ((value + 180) % 360 + 360) % 360 - 180;
  const by = half((Math.atan2(now.y, now.x) - Math.atan2(before.y, before.x)) * 180 / Math.PI);
  const next = animated ? angle + by : half(angle + by);
  const step = Math.round(next / 45) * 45;
  return Math.round(!free && Math.abs(next - step) < 4 ? step : next);
}

// Keeps the round buttons of a box in reach: each goes to the first of its places that lies inside `room`.
const buttonPlaces = { '.picture-turn': ['', 'turn-above', 'turn-center'], '.picture-remove': ['', 'remove-inside', 'remove-center'] };
export function keepButtons(box, room = $('monitor')) {
  const all = room.getBoundingClientRect();
  for (const [name, places] of Object.entries(buttonPlaces)) {
    const button = box.querySelector(name);
    for (const place of places) {
      box.classList.remove(...places.filter(Boolean));
      if (place) box.classList.add(place);
      const { left, right, top, bottom } = button.getBoundingClientRect();
      if (left >= all.left && right <= all.right && top >= all.top && bottom <= all.bottom) break;
    }
  }
}

export function createGuides({ aspect }) {
  let choice = { area: 'none', thirds: false, center: false, snap: true };
  try { choice = { ...choice, ...JSON.parse(localStorage.getItem(store)) }; } catch {}
  let before = choice.area !== 'none' || choice.thirds || choice.center ? choice : { ...choice, center: true, thirds: true };
  let held = {};
  const shows = () => choice.area !== 'none' || choice.thirds || choice.center;

  function paint() {
    const safe = safeArea(choice.area, aspect());
    const line = (axis, at, name) => `<i class="guide-${axis} ${name}" style="${axis === 'x' ? 'left' : 'top'}:${at * 100}%"></i>`;
    $('guides').innerHTML = [
      ...(safe ? [`<b class="guide-cover" style="left:${safe.left * 100}%;right:${(1 - safe.right) * 100}%;top:${safe.top * 100}%;bottom:${(1 - safe.bottom) * 100}%"></b>`] : []),
      ...(choice.thirds ? [1 / 3, 2 / 3].flatMap((at) => [line('x', at, ''), line('y', at, '')]) : []),
      ...(choice.center ? [line('x', 0.5, 'center'), line('y', 0.5, 'center')] : []),
      ...['x', 'y'].filter((axis) => held[axis] !== undefined).map((axis) => line(axis, held[axis], 'held'))].join('');
    for (const field of document.querySelectorAll('[data-guide]')) {
      if (field.type === 'checkbox') field.checked = Boolean(choice[field.dataset.guide]);
      else field.value = choice.area;
    }
    $('guides-open').classList.toggle('is-on', shows());
    $('guides-note').textContent = choice.area === 'none' ? '' : safe ? 'Keep text and faces inside the clear part. The apps change their buttons now and then, so this is approximate.' : 'These areas are for upright 9:16 videos. You can change the canvas under the preview.';
    $('guides-note').hidden = !$('guides-note').textContent;
  }
  function set(next) {
    choice = next;
    localStorage.setItem(store, JSON.stringify(choice));
    if (shows()) before = choice;
    paint();
  }
  const menu = (open) => { $('guides-menu').hidden = !open; $('guides-open').setAttribute('aria-expanded', String(open)); };
  $('guides-open').addEventListener('click', () => menu($('guides-menu').hidden));
  $('guides-menu').addEventListener('change', ({ target }) => set({ ...choice, [target.dataset.guide]: target.type === 'checkbox' ? target.checked : target.value }));
  // After a click the focus is still on the button.
  for (const part of [$('guides-menu'), $('guides-open')]) part.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !$('guides-menu').hidden) { event.stopPropagation(); menu(false); $('guides-open').focus(); } });
  document.addEventListener('pointerdown', (event) => { if (!event.target.closest('.guides-holder')) menu(false); }, true);
  paint();

  return {
    paint,
    // The app whose buttons are shown, and what it leaves free.
    get free() { const area = safeArea(choice.area, aspect()); return area ? { area, app: safeAreas[choice.area].name } : {}; },
    // The text of a block in parts of the picture.
    boxOf(block, frame) {
      const [ink, all] = [block.querySelector('.caption-bounds') ?? block.querySelector('.caption-ink') ?? block, frame].map((item) => item.getBoundingClientRect());
      return { left: (ink.left - all.left) / all.width, right: (ink.right - all.left) / all.width, top: (ink.top - all.top) / all.height, bottom: (ink.bottom - all.top) / all.height };
    },
    toggle() { set(shows() ? { ...choice, area: 'none', thirds: false, center: false } : { ...before, snap: choice.snap }); },
    // The box in parts of the picture, and the size of the picture on screen. Answers how far to move it.
    snap(box, { width, height }, free) {
      const found = choice.snap && !free ? snapBox(box, guideLines(choice, aspect()), { x: 7 / width, y: 7 / height }) : { x: 0, y: 0, lines: {} };
      if (found.lines.x !== held.x || found.lines.y !== held.y) { held = found.lines; paint(); }
      return found;
    },
    letGo() { if (held.x !== undefined || held.y !== undefined) { held = {}; paint(); } }
  };
}
