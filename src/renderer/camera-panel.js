// The Cameras panel beside the preview: every camera of a multi-camera clip as it is at the playhead. A click or a number key
// switches to one of them, also while the video plays.
import { cameraOf, fileOf, soundsAt } from './cameras.js';
import { icon } from './icons.js';
import { isFrozen, sourceAt } from './project-model.js';

const $ = (id) => document.getElementById(id);

// How many columns give the biggest pictures in a space.
export function bestColumns(count, width, height, aspect, gap = 8) {
  let [best, most] = [1, 0];
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const size = Math.min((width - gap * (columns - 1)) / columns, (height - gap * (rows - 1)) / rows * aspect);
    if (size > most + 0.5) [best, most] = [columns, size];
  }
  return { columns: best, width: Math.max(0, Math.floor(most)) };
}
// Where every file of a piece is at a moment of the timeline, in seconds of each file.
export function cameraTimes(entry, time) {
  const { clip } = entry;
  const { shift = 0 } = clip.cams.find(({ assetId }) => assetId === fileOf(clip)) ?? {};
  const at = isFrozen(clip) ? clip.freeze : clip.work?.reverse ? clip.source.out - sourceAt(entry, time) : sourceAt(entry, time) + (clip.source?.in ?? 0);
  return clip.cams.map((cam) => at - shift + cam.shift);
}

// `now()` gives the piece under the playhead with the project, `playable(asset)` where a file can be played from, and `lent(video)`
// says whether the preview shows this very video.
export function createCameraPanel({ now, playable, coverOf, lent, choose, sound, shift, opened, closed, seen }) {
  const [panel, grid, select] = ['cameras', 'camera-grid', 'camera-sound'].map($);
  let tiles = [];
  let last = { time: 0, running: false, rate: 1 };
  let shown = {};

  function empty(tile) {
    tile.gone = true;
    tile.video.pause();
    tile.video.removeAttribute('src');
    tile.video.load();
  }

  function makeTile(asset, index) {
    const element = document.createElement('div');
    element.className = 'camera-tile';
    element.dataset.camera = index;
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'camera-view', title: `${asset.name} · press ${index + 1}` });
    button.setAttribute('aria-label', `Camera ${index + 1}: ${asset.name}`);
    const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous', tabIndex: -1 });
    const cover = coverOf(asset.id);
    if (cover) video.poster = cover;
    const name = Object.assign(document.createElement('span'), { className: 'camera-name' });
    name.append(Object.assign(document.createElement('b'), { textContent: index + 1 }), Object.assign(document.createElement('span'), { textContent: asset.name }));
    button.append(video, Object.assign(document.createElement('span'), { className: 'camera-off', textContent: asset.missing ? 'File missing' : 'Not recording here' }), name);
    const nudges = Object.assign(document.createElement('span'), { className: 'camera-nudges' });
    for (const [by, picture, title] of [[-1, 'chevron-left', 'Show this camera one frame earlier. Shift: ten frames'], [1, 'chevron-right', 'Show this camera one frame later. Shift: ten frames']]) {
      const nudge = Object.assign(document.createElement('button'), { type: 'button', title, innerHTML: `<i class="dynamic-icon">${icon(picture)}</i>` });
      nudge.dataset.nudge = by;
      nudge.setAttribute('aria-label', `${title.split('.')[0]}: camera ${index + 1}`);
      nudges.append(nudge);
    }
    element.append(button, nudges);
    const tile = { element, video, asset, index };
    const again = () => { if (!tile.gone && !last.running) { update(last.time, false, last.rate); seen(); } };
    for (const type of ['loadeddata', 'seeked']) video.addEventListener(type, again);
    // The cover is only for the time until the video is there.
    video.addEventListener('loadeddata', () => video.removeAttribute('poster'));
    const presented = () => { if (tile.gone) return; if (!last.running) seen(); video.requestVideoFrameCallback(presented); };
    video.requestVideoFrameCallback(presented);
    return tile;
  }

  // Heavy files play from a light copy, which is made one after the other.
  let loading = 0;
  async function load(list) {
    const round = ++loading;
    for (const tile of list) {
      if (tile.asset.missing) continue;
      const from = (light) => playable(tile.asset, light).then((url) => { if (!tile.gone) tile.video.src = url; });
      tile.video.addEventListener('error', () => { if (!tile.gone && !tile.light) { tile.light = true; from(true).catch(() => tile.element.classList.add('is-broken')); } });
      await from(false).catch(() => tile.element.classList.add('is-broken'));
      if (round !== loading) return;
    }
  }

  function arrange() {
    if (panel.hidden || !tiles.length) return;
    const { clientWidth, clientHeight } = grid;
    const aspect = Math.max(...tiles.map(({ asset }) => asset.width / asset.height));
    const { columns, width } = bestColumns(tiles.length, clientWidth, clientHeight, aspect);
    grid.style.gridTemplateColumns = `repeat(${columns}, ${width}px)`;
    grid.style.setProperty('--aspect', aspect);
  }
  new ResizeObserver(arrange).observe(grid);

  function fill(entry, assets) {
    const files = entry ? entry.clip.cams.map(({ assetId }) => assets.get(assetId)).filter(Boolean) : [];
    if (tiles.length !== files.length || tiles.some(({ asset }, index) => asset !== files[index])) {
      closed();
      tiles.forEach(empty);
      tiles = files.map(makeTile);
      grid.replaceChildren(...tiles.map(({ element }) => element));
      arrange();
      load(tiles);
    }
    const current = entry ? cameraOf(entry.clip) : -1;
    for (const { element, index } of tiles) {
      element.classList.toggle('is-on', index === current);
      element.firstElementChild.setAttribute('aria-pressed', String(index === current));
    }
  }

  // Which recording is heard. With several at once there is nothing to choose.
  function fillSound(entry, project, assets, time) {
    const sounds = entry ? soundsAt(project, entry.clip, Math.max(entry.start, Math.min(time, entry.end - 0.01))) : [];
    const files = sounds.length === 1 ? sounds[0].clip.cams.map(({ assetId }) => assets.get(assetId)).filter((asset) => asset?.hasAudio && !asset.missing) : [];
    $('camera-sound-row').hidden = files.length < 2;
    if (files.length < 2) return;
    select.replaceChildren(...files.map((asset) => {
      const number = entry.clip.cams.findIndex(({ assetId }) => assetId === asset.id);
      return Object.assign(document.createElement('option'), { value: asset.id, textContent: number < 0 ? asset.name : `Camera ${number + 1} · ${asset.name}` });
    }));
    select.value = fileOf(sounds[0].clip);
  }

  function follow({ element, video }, target, running, rate) {
    if (video.readyState < 1) return;
    const off = target < 0 || target > video.duration - 0.02;
    element.classList.toggle('is-off', off);
    // What the preview shows is kept in time by the preview.
    if (lent(video)) return;
    if (off || !running) { if (!video.paused) video.pause(); }
    if (off) return;
    const late = target - video.currentTime;
    if (!running) { if (Math.abs(late) > 0.004 && !video.seeking) video.currentTime = target; return; }
    if (Math.abs(late) > 0.2 * Math.max(1, rate)) { if (!video.seeking) video.currentTime = target; }
    // A little faster or slower until it is in step, so nothing jumps.
    const pace = Math.min(16, rate * (Math.abs(late) < 0.02 ? 1 : 1 + Math.max(-0.1, Math.min(0.1, late))));
    if (Math.abs(video.playbackRate - pace) > 0.005) video.playbackRate = pace;
    if (video.paused) video.play().catch(() => {});
  }

  function update(time, running, rate = 1) {
    last = { time, running, rate };
    if (panel.hidden) return;
    const { entry, project, assets } = now();
    // A gap between two pieces does not empty the panel.
    panel.classList.toggle('is-empty', !entry);
    if (entry && (shown.clip !== entry.clip || shown.project !== project || shown.assets !== assets)) {
      shown = { clip: entry.clip, project, assets };
      fill(entry, assets);
      if (!running) fillSound(entry, project, assets, time);
    }
    if (!entry) { for (const { video } of tiles) if (!video.paused && !lent(video)) video.pause(); return; }
    const times = cameraTimes(entry, time);
    for (const tile of tiles) follow(tile, times[tile.index], running, rate);
  }

  function show(open) {
    if (open === !panel.hidden) return;
    panel.hidden = !open;
    $('monitor').classList.toggle('with-cameras', open);
    $('cameras-open').classList.toggle('is-on', open);
    $('cameras-open').setAttribute('aria-pressed', String(open));
    if (open) { opened(); return; }
    loading++;
    closed();
    tiles.forEach(empty);
    tiles = [];
    shown = {};
    grid.replaceChildren();
  }

  grid.addEventListener('click', (event) => {
    const number = Number(event.target.closest('[data-camera]')?.dataset.camera);
    if (!Number.isInteger(number)) return;
    const nudge = event.target.closest('[data-nudge]');
    if (nudge) shift(number, Number(nudge.dataset.nudge) * (event.shiftKey ? 10 : 1));
    else choose(number, { whole: event.shiftKey });
  });
  select.addEventListener('change', () => {
    sound(select.value);
    // The number keys belong to the cameras again, and the list shows what is really heard.
    select.blur();
    shown = {};
    update(last.time, last.running, last.rate);
  });
  $('cameras-open').addEventListener('click', () => show(panel.hidden));
  $('cameras-close').addEventListener('click', () => show(false));

  return { update, show, get open() { return !panel.hidden; },
    // The video of a file that is already there, for the moment in which the preview switches to it.
    videoOf: (assetId) => tiles.find(({ asset }) => asset.id === assetId)?.video };
}
