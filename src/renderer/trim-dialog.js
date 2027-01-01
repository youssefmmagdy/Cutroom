// The window where a clip is trimmed against its whole file: the file plays, and two handles say which part is used.
import { paintStrip } from './file-strip.js';
import { isPinch } from './pinch.js';
import { clipLength, clipStep, sourceLimit } from './project-model.js';

const $ = (id) => document.getElementById(id);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const tidy = (value) => Number(value.toFixed(6));

// `artOf(id)` gives the small frames and the sound wave of a file. `apply(id, from, to)` changes the clip.
export function createTrimDialog({ artOf, proxy, parseTime, formatTime, pause, apply }) {
  const dialog = $('trim-dialog');
  const player = $('trim-video');
  const strip = $('trim-strip');
  let scene;
  let grabbed;
  let frame;

  const across = (time) => (time - scene.view[0]) / (scene.view[1] - scene.view[0]);
  const onStep = (time) => tidy(clamp(Math.round(time / scene.step) * scene.step, 0, scene.end));
  const now = () => clamp(player.currentTime || 0, 0, scene.end);

  const drawStrip = () => paintStrip($('trim-frames'), scene.asset, artOf(scene.asset.id), scene.view);

  function paint() {
    const { from, to, clip } = scene;
    const [left, right] = [across(from), across(to)].map((part) => clamp(part, 0, 1) * 100);
    Object.assign($('trim-part').style, { left: `${left}%`, width: `${right - left}%` });
    $('trim-before').style.width = `${left}%`;
    $('trim-after').style.width = `${100 - right}%`;
    for (const [id, value] of [['trim-from', from], ['trim-to', to]]) if (document.activeElement !== $(id)) $(id).value = formatTime(value);
    const length = clipLength({ ...clip, in: from, out: to });
    $('trim-length').textContent = `${length.toFixed(2)} s on the timeline${Math.abs(length - clipLength(clip)) > 0.005 ? `, now ${clipLength(clip).toFixed(2)} s` : ''}`;
    $('trim-apply').disabled = from === clip.in && to === clip.out;
    paintNow();
  }

  function paintNow() {
    const part = across(now());
    $('trim-now').hidden = part < 0 || part > 1;
    $('trim-now').style.left = `${part * 100}%`;
    $('trim-time').textContent = formatTime(now());
  }

  function run() {
    cancelAnimationFrame(frame);
    if (!dialog.open) return;
    // It stops at the end of the part, and shows the last frame that is used.
    if (!player.paused && player.currentTime >= scene.to - 0.01) { player.pause(); show(Math.max(scene.from, scene.to - scene.step)); }
    paintNow();
    if (!player.paused) frame = requestAnimationFrame(run);
  }

  function show(time) {
    player.currentTime = clamp(time, 0, Math.max(0, scene.end - 0.001));
    paintNow();
  }

  function toggle() {
    if (!player.paused) { player.pause(); return; }
    if (now() < scene.from - 0.01 || now() >= scene.to - 2 * scene.step) show(scene.from);
    player.play().catch(() => {});
  }

  function move(edge, value) {
    const { least } = scene;
    if (edge === 'in') scene.from = clamp(onStep(value), 0, tidy(scene.to - least));
    else scene.to = clamp(Math.abs(value - scene.end) < scene.step ? scene.end : onStep(value), tidy(scene.from + least), scene.end);
    paint();
  }

  // The strip shows the whole file, or only the surroundings of a clip that would be tiny in it.
  function look(from, to) {
    const span = clamp(to - from, Math.min(scene.end, scene.step * 20), scene.end);
    const start = clamp((from + to - span) / 2, 0, scene.end - span);
    scene.view = [start, start + span];
    drawStrip();
    paint();
  }

  const timeAt = (event) => { const { left, width } = strip.getBoundingClientRect(); return scene.view[0] + clamp((event.clientX - left) / width, 0, 1) * (scene.view[1] - scene.view[0]); };

  strip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    // A time that is being typed counts first, and its field shows new times again.
    document.activeElement?.blur();
    const edge = event.target.dataset.edge;
    const at = timeAt(event);
    grabbed = { pointerId: event.pointerId, edge, at, from: scene.from, to: scene.to };
    player.pause();
    strip.setPointerCapture(event.pointerId);
    if (!edge) show(at);
    event.preventDefault();
  });
  strip.addEventListener('pointermove', (event) => {
    if (grabbed?.pointerId !== event.pointerId) return;
    const at = timeAt(event);
    if (!grabbed.edge) { show(at); return; }
    if (grabbed.edge === 'both') {
      const length = grabbed.to - grabbed.from;
      scene.from = clamp(onStep(grabbed.from + at - grabbed.at), 0, tidy(scene.end - length));
      scene.to = tidy(scene.from + length);
      paint();
      show(scene.from);
      return;
    }
    move(grabbed.edge, at);
    show(grabbed.edge === 'in' ? scene.from : scene.to - scene.step);
  });
  for (const type of ['pointerup', 'pointercancel']) strip.addEventListener(type, () => { grabbed = undefined; });
  strip.addEventListener('wheel', (event) => {
    event.preventDefault();
    const [from, to] = scene.view;
    const { deltaX, deltaY } = event;
    if (!event.ctrlKey) { const by = (Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY) / 1000 * (to - from); look(from + by, to + by); return; }
    const at = timeAt(event);
    const factor = isPinch(event) ? Math.exp(deltaY / 100) : 1.0018 ** deltaY;
    look(at - (at - from) * factor, at + (to - at) * factor);
  }, { passive: false });

  for (const [id, edge] of [['trim-from', 'in'], ['trim-to', 'out']]) {
    $(id).addEventListener('change', ({ target }) => {
      const value = parseTime(target.value.replace(',', '.'));
      if (Number.isFinite(value)) move(edge, value);
      target.value = formatTime(edge === 'in' ? scene.from : scene.to);
      show(edge === 'in' ? scene.from : scene.to - scene.step);
    });
    // A press on a time marks all of it, so a new one can be typed at once. A second press sets the cursor.
    $(id).addEventListener('pointerdown', ({ target }) => { if (document.activeElement !== target) target.addEventListener('click', () => target.select(), { once: true }); });
  }
  $('trim-play').addEventListener('click', toggle);
  $('trim-whole').addEventListener('click', () => { scene.from = 0; scene.to = scene.end; look(0, scene.end); });
  for (const type of ['play', 'pause']) player.addEventListener(type, () => { $('trim-play').classList.toggle('is-playing', !player.paused); $('trim-play').setAttribute('aria-label', player.paused ? 'Play this part' : 'Pause'); run(); });
  player.addEventListener('seeked', () => { if (dialog.open) paintNow(); });
  // A file that the window cannot play is shown as a copy that it can.
  player.addEventListener('error', async () => {
    const { asset, copied, from } = scene ?? {};
    if (!dialog.open || copied || !asset) return;
    scene.copied = true;
    $('trim-wait').hidden = false;
    try {
      const url = await proxy(asset.id);
      if (dialog.open && scene.asset === asset) { player.src = url; show(from); }
    } catch { /* The strip still shows the file. */ }
    $('trim-wait').hidden = true;
  });

  dialog.addEventListener('keydown', (event) => {
    const typing = event.target.matches('input');
    const step = (by) => { player.pause(); show(now() + by * scene.step * (event.shiftKey ? 10 : 1)); };
    const keys = { ' ': toggle, i: () => move('in', now()), o: () => move('out', now() + scene.step), arrowleft: () => step(-1), arrowright: () => step(1), home: () => show(scene.from), end: () => show(scene.to - scene.step) };
    const action = !event.ctrlKey && !event.metaKey && !event.altKey && keys[/^Key[IO]$/.test(event.code) ? event.code.slice(3).toLowerCase() : event.key.toLowerCase()];
    event.stopPropagation();
    if (typing || !action) return;
    event.preventDefault();
    action();
  });
  // Space on a button would press it when the key goes up.
  dialog.addEventListener('keyup', (event) => { if (event.key === ' ' && !event.target.matches('input')) event.preventDefault(); });
  $('trim-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const { clip, from, to } = scene;
    dialog.close();
    if (from !== clip.in || to !== clip.out) apply(clip.id, from, to);
  });
  dialog.addEventListener('close', () => { cancelAnimationFrame(frame); player.pause(); player.removeAttribute('src'); player.load(); scene = undefined; });
  new ResizeObserver(() => { if (scene) drawStrip(); }).observe(strip);

  function open({ clip }, asset) {
    pause();
    const end = tidy(Math.min(sourceLimit(clip, asset) ?? asset.duration, asset.duration));
    const step = clipStep(asset);
    scene = { clip, asset, end, step, least: Math.min(step, clip.out - clip.in), from: clip.in, to: clip.out, view: [0, end] };
    const sound = asset.kind === 'audio';
    dialog.classList.toggle('is-sound', sound);
    $('trim-name').textContent = asset.name;
    $('trim-wait').hidden = true;
    player.src = asset.preview;
    show(clip.in);
    dialog.showModal();
    const length = clip.out - clip.in;
    const near = length < end * 0.1 ? length * 5 : end;
    look((clip.in + clip.out - near) / 2, (clip.in + clip.out + near) / 2);
    $('trim-play').focus();
  }
  return { open };
}
