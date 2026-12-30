// The source viewer: a file from the library is watched and its good part marked before any of it is on the timeline.
import { icon } from './icons.js';
import { clipStep } from './project-model.js';
import { insertParts, insertWays } from './source-edits.js';
import { paintStrip } from './file-strip.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const tidy = (value) => Number(value.toFixed(6));
// Beside the preview only where both have room for their pictures and buttons.
const besideFrom = 880;
const wayHints = { insert: 'Put the marked part at the playhead. Everything after it moves along', overwrite: 'Put the marked part at the playhead, in place of what is there. The rest stays where it is',
  top: 'Put the marked part on a free row over the picture, at the playhead', fit: 'Fill the gap at the playhead, or the range, by changing the speed' };
const partIcons = { both: 'video', picture: 'film', sound: 'wave' };

const page = `<div class="panel-heading">
    <div class="viewer-tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-tab="source">Source</button><button type="button" role="tab" aria-selected="false" data-tab="preview">Preview</button></div>
    <i class="dynamic-icon source-mark">${icon('film')}</i><h2 id="source-name" dir="auto"></h2>
    <button type="button" class="icon-button" id="source-close" aria-label="Close the source viewer" title="Close (Esc)"><i class="dynamic-icon">${icon('x')}</i></button>
  </div>
  <div class="source-stage" id="source-stage" draggable="true" title="Drag it to the timeline"><video id="source-video" playsinline preload="auto"></video><img id="source-image" alt=""><canvas id="source-wave"></canvas><p id="source-wait" hidden>Preparing this file…</p></div>
  <div class="trim-strip source-strip" id="source-strip" title="Drag to look through the file. The two ends of the green part move the marks">
    <canvas id="source-frames"></canvas><div class="trim-off" id="source-before"></div><div class="trim-off after" id="source-after"></div>
    <div class="trim-part" id="source-part"><span data-edge="in"></span><span data-edge="out"></span></div><div class="trim-now" id="source-now"></div>
  </div>
  <div class="source-row">
    <span class="source-time" id="source-time"></span>
    <div class="source-marks"><button type="button" class="icon-button" id="source-in" data-command="mark-in" aria-label="Start the part here" title="Start the part here"><i class="dynamic-icon">${icon('mark-in')}</i></button>
      <button type="button" class="icon-button play-button" id="source-play" aria-label="Play" title="Play (Space)"><i class="dynamic-icon when-still">${icon('play')}</i><i class="dynamic-icon when-playing">${icon('pause')}</i></button>
      <button type="button" class="icon-button" id="source-out" data-command="mark-out" aria-label="End the part here" title="End the part here"><i class="dynamic-icon">${icon('mark-out')}</i></button></div>
    <button type="button" class="source-length" id="source-length" title="The length of the marked part. Click to use the whole file again"></button>
  </div>
  <div class="source-row source-ways">
    <div class="source-parts" role="group" aria-label="What is used">${Object.entries(insertParts).map(([id, name]) => `<button type="button" class="icon-button" data-parts="${id}" aria-label="${name}" title="${name}"><i class="dynamic-icon">${icon(partIcons[id])}</i></button>`).join('')}</div>
    ${Object.entries(insertWays).map(([id, name]) => `<button type="button" class="button secondary" data-way="${id}" data-command="source-${id}" title="${wayHints[id]}">${name}</button>`).join('')}
  </div>`;

// `marksOf(id)` and `mark(id, marks)` read and change what the project keeps. `insert(way)` puts the part on the timeline.
export function createSourceViewer({ artOf, proxy, formatTime, marksOf, mark, insert, startDrag, pausePreview }) {
  const around = document.querySelector('.viewer');
  const box = Object.assign(document.createElement('div'), { className: 'source-viewer', id: 'source-viewer', hidden: true, innerHTML: page });
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Source viewer');
  around.append(box);
  const back = Object.assign(document.createElement('div'), { className: 'viewer-tabs is-back', innerHTML: box.querySelector('.viewer-tabs').innerHTML.replace('"true"', '"off"').replace('"false"', '"true"').replace('"off"', '"false"') });
  back.setAttribute('role', 'tablist');
  around.querySelector('.panel-heading').prepend(back);
  const $ = (id) => box.querySelector(`#source-${id}`);
  const player = $('video');
  const strip = $('strip');
  let scene;
  let parts = 'both';
  let active = false;
  let front = false;
  let pace = 0;
  let frame;
  let grabbed;

  const kind = () => scene?.asset.kind;
  const now = () => scene && kind() !== 'image' ? clamp(scene.wanted ?? player.currentTime ?? 0, 0, scene.end) : 0;
  const marks = () => ({ in: 0, out: scene.end, ...(grabbed?.marks ?? marksOf(scene.asset.id)) });
  const marked = () => { const { in: from, out } = grabbed?.marks ?? marksOf(scene.asset.id); return from !== undefined || out !== undefined; };
  const onStep = (time) => tidy(clamp(Math.round(time / scene.step) * scene.step, 0, scene.end));

  function paintNow() {
    if (!scene) return;
    $('now').style.left = `${now() / scene.end * 100}%`;
    $('time').textContent = kind() === 'image' ? '' : `${formatTime(now())} / ${formatTime(scene.end)}`;
  }

  function paint() {
    if (!scene) return;
    const { in: from, out } = marks();
    const [left, right] = [from, out].map((time) => time / scene.end * 100);
    Object.assign($('part').style, { left: `${left}%`, width: `${right - left}%` });
    $('before').style.width = `${left}%`;
    $('after').style.width = `${100 - right}%`;
    $('part').classList.toggle('is-whole', !marked());
    const still = kind() === 'image';
    $('length').textContent = still ? 'Photo' : `${marked() ? 'Part' : 'Whole file'} ${(out - from).toFixed(2)} s`;
    $('length').disabled = !marked();
    for (const id of ['in', 'out', 'play']) $(id).disabled = still;
    for (const button of box.querySelectorAll('[data-parts]')) {
      button.classList.toggle('is-on', button.dataset.parts === used());
      button.setAttribute('aria-pressed', String(button.dataset.parts === used()));
      button.disabled = kind() !== 'video' || !scene.asset.hasAudio && button.dataset.parts !== 'picture';
    }
    paintNow();
  }
  // A photo has no sound and a sound no picture, whatever was chosen before.
  const used = () => kind() === 'audio' ? 'sound' : kind() === 'image' || !scene?.asset.hasAudio ? 'picture' : parts;

  function draw() {
    if (!scene || box.hidden) return;
    paintStrip($('frames'), scene.asset, artOf(scene.asset.id), [0, scene.end]);
    if (kind() === 'audio') paintStrip($('wave'), scene.asset, artOf(scene.asset.id), [0, scene.end]);
  }

  function show(time) {
    if (!scene || kind() === 'image') return;
    scene.wanted = clamp(time, 0, Math.max(0, scene.end - 0.001));
    // One jump at a time: a new one would start the one that runs over again.
    if (!player.seeking) jump();
    paintNow();
  }
  function jump() {
    if (scene?.wanted === undefined || !player.readyState) return;
    player.currentTime = scene.wanted;
  }
  player.addEventListener('loadedmetadata', jump);
  player.addEventListener('seeked', () => {
    if (!scene) return;
    if (scene.wanted !== undefined && Math.abs(player.currentTime - scene.wanted) > 0.002) jump(); else scene.wanted = undefined;
    paintNow();
  });

  // Backwards there is no player for it, so it goes from picture to picture.
  function run(at) {
    cancelAnimationFrame(frame);
    if (!scene || !pace) return;
    if (pace < 0) {
      const passed = scene.ranAt ? (at - scene.ranAt) / 1000 : 0;
      scene.ranAt = at;
      show(now() + passed * pace);
      if (now() <= 0) return stop();
    } else if (player.ended) return stop();
    paintNow();
    frame = requestAnimationFrame(run);
  }
  function stop() {
    pace = 0;
    cancelAnimationFrame(frame);
    if (!player.paused) player.pause();
    box.classList.remove('is-playing');
    $('play').setAttribute('aria-label', 'Play');
    if (scene) { scene.ranAt = undefined; paintNow(); }
  }
  function play(speed) {
    if (!scene || kind() === 'image') return;
    pausePreview();
    pace = speed;
    scene.ranAt = undefined;
    if (speed > 0) {
      if (now() >= scene.end - 2 * scene.step) show(marks().in);
      jump();
      scene.wanted = undefined;
      player.playbackRate = speed;
      player.play().catch(() => {});
    } else player.pause();
    box.classList.add('is-playing');
    $('play').setAttribute('aria-label', 'Pause');
    frame = requestAnimationFrame(run);
  }
  const shuttle = (direction) => play(pace && Math.sign(pace) === direction ? direction * Math.min(4, Math.abs(pace) * 2) : direction);
  const step = (by) => { stop(); show(onStep(now()) + by * scene.step); };

  function setMark(edge) {
    if (!scene || kind() === 'image') return;
    // The picture that is seen belongs to the part at both ends.
    const at = edge === 'in' ? onStep(now()) : onStep(Math.min(scene.end, now() + scene.step));
    const old = marksOf(scene.asset.id);
    const next = { in: old.in, out: old.out, [edge]: at };
    // A start behind the end begins a new part, and the other way around.
    if (next.in !== undefined && next.out !== undefined && next.out - next.in < scene.step * 0.5) next[edge === 'in' ? 'out' : 'in'] = undefined;
    mark(scene.asset.id, next);
  }

  // Which of the two viewers gets the keys.
  function use(value) {
    active = Boolean(value && scene);
    box.classList.toggle('is-used', active);
    around.classList.toggle('source-used', active);
  }
  function bring(value) {
    front = value;
    layout();
    use(value);
    if (!value) stop();
  }
  let wasBeside;
  function layout() {
    const beside = Boolean(scene) && around.offsetWidth >= besideFrom;
    around.classList.toggle('with-source', Boolean(scene));
    around.classList.toggle('source-beside', beside);
    box.hidden = !scene || !beside && !front;
    if (beside !== wasBeside) { wasBeside = beside; if (!beside && active) { front = true; box.hidden = false; } }
    draw();
  }

  function open(asset, at) {
    const same = scene?.asset.id === asset.id;
    stop();
    if (!same) {
      scene = { asset, end: tidy(asset.kind === 'image' ? 1 : asset.duration), step: clipStep(asset) };
      box.dataset.kind = asset.kind;
      $('name').textContent = asset.name;
      $('name').title = asset.name;
      $('wait').hidden = true;
      if (asset.kind === 'image') { player.removeAttribute('src'); $('image').src = asset.preview; } else { $('image').removeAttribute('src'); player.src = asset.preview; }
    }
    front = true;
    layout();
    use(true);
    paint();
    if (at !== undefined || !same) show(at ?? marks().in);
  }
  function close() {
    if (!scene) return;
    stop();
    scene = undefined;
    player.removeAttribute('src');
    player.load();
    $('image').removeAttribute('src');
    front = false;
    use(false);
    layout();
  }

  // A file that the window cannot play is shown as a copy that it can.
  player.addEventListener('error', async () => {
    const { asset, copied } = scene ?? {};
    if (!asset || copied || kind() === 'image') return;
    scene.copied = true;
    $('wait').hidden = false;
    const at = now();
    try {
      const url = await proxy(asset.id);
      if (scene?.asset === asset) { player.src = url; show(at); }
    } catch { /* The strip still shows the file. */ }
    if (scene?.asset === asset) $('wait').hidden = true;
  });

  const timeAt = (event) => { const { left, width } = strip.getBoundingClientRect(); return clamp((event.clientX - left) / width, 0, 1) * scene.end; };
  strip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !scene || kind() === 'image') return;
    stop();
    pausePreview();
    const { edge } = event.target.dataset;
    grabbed = { pointerId: event.pointerId, edge };
    strip.setPointerCapture(event.pointerId);
    if (!edge) show(onStep(timeAt(event)));
    event.preventDefault();
  });
  strip.addEventListener('pointermove', (event) => {
    if (grabbed?.pointerId !== event.pointerId) return;
    const at = onStep(timeAt(event));
    if (!grabbed.edge) return show(at);
    const current = marks();
    grabbed.marks = grabbed.edge === 'in' ? { in: clamp(at, 0, tidy(current.out - scene.step)), out: current.out } : { in: current.in, out: clamp(at, tidy(current.in + scene.step), scene.end) };
    paint();
    show(grabbed.edge === 'in' ? grabbed.marks.in : grabbed.marks.out - scene.step);
  });
  for (const type of ['pointerup', 'pointercancel']) strip.addEventListener(type, () => {
    const next = type === 'pointerup' && grabbed?.marks;
    grabbed = undefined;
    // An end that is where the file ends needs no mark.
    if (next) mark(scene.asset.id, { in: next.in > 0 ? next.in : undefined, out: next.out < scene.end ? next.out : undefined }); else paint();
  });

  $('stage').addEventListener('dragstart', (event) => { if (scene) startDrag(event, scene.asset, used()); });
  $('stage').addEventListener('click', () => pace ? stop() : play(1));
  $('play').addEventListener('click', () => pace ? stop() : play(1));
  $('in').addEventListener('click', () => setMark('in'));
  $('out').addEventListener('click', () => setMark('out'));
  $('length').addEventListener('click', () => mark(scene.asset.id, { in: undefined, out: undefined }));
  $('close').addEventListener('click', close);
  box.addEventListener('click', ({ target }) => {
    const { parts: wanted, way } = target.closest('button')?.dataset ?? {};
    if (wanted) { parts = wanted; paint(); }
    if (way) insert(way);
  });
  around.addEventListener('click', ({ target }) => { const tab = target.closest('[data-tab]')?.dataset.tab; if (tab) bring(tab === 'source'); });
  document.addEventListener('pointerdown', ({ target }) => {
    if (!scene || target.closest('[data-tab]')) return;
    if (box.contains(target)) use(true);
    else if (around.contains(target)) use(false);
    // Whoever works on the timeline looks at the preview.
    else if (target.closest('#timeline-content')) { if (box.hidden || around.classList.contains('source-beside')) use(false); else bring(false); }
  }, true);
  new ResizeObserver(layout).observe(around);
  new ResizeObserver(draw).observe(strip);

  const keys = { play: () => pace ? stop() : play(1), stop, forward: () => shuttle(1), backward: () => shuttle(-1), 'previous-frame': () => step(-1), 'next-frame': () => step(1), start: () => { stop(); show(0); }, end: () => { stop(); show(scene.end - scene.step); },
    'previous-cut': () => { stop(); show(marks().in); }, 'next-cut': () => { stop(); show(marks().out - scene.step); }, 'mark-in': () => setMark('in'), 'mark-out': () => setMark('out') };
  return {
    open, close, stop,
    // Makes room for the preview where only one of the two is seen.
    aside() { stop(); if (scene && !around.classList.contains('source-beside')) bring(false); else use(false); },
    get asset() { return scene && !box.hidden ? scene.asset : undefined; },
    get parts() { return used(); },
    get active() { return active && !box.hidden; },
    // Does what a key says when this viewer was used last. Everything it does not know belongs to the timeline.
    command(name) { if (!active || box.hidden || !keys[name]) return false; keys[name](); return true; },
    // After every edit, and when the pictures of a file are ready.
    render(known) { if (scene && !known(scene.asset.id)) close(); else { paint(); draw(); } }
  };
}
