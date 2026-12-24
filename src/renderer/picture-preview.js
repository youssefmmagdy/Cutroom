import { createPainter } from './picture-painter.js';
import { clipSpeed, defaultTransform, pictureGeometry, sourceAt, transitionKinds } from './project-model.js';

export function createPictureControls({ pause, refresh, draft, finish, cancel }) {
  const overlay = document.getElementById('picture-controls');
  const box = document.getElementById('picture-box');
  const grip = document.getElementById('picture-move');
  let active;
  let dragging;

  function paint(transform) {
    const { asset, width, height } = active;
    const g = pictureGeometry(transform, asset.width, asset.height, width, height);
    box.style.left = `${g.x * 100 / width}%`;
    box.style.top = `${g.y * 100 / height}%`;
    box.style.width = `${g.w * 100 / width}%`;
    box.style.height = `${g.h * 100 / height}%`;
    box.style.transform = `translate(-50%, -50%) rotate(${g.angle}rad)`;
  }

  overlay.addEventListener('pointerdown', (event) => {
    const element = event.target.closest('[data-picture]');
    if (!element || !active || event.button !== 0 || dragging) return;
    const rect = overlay.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pause();
    event.preventDefault();
    const { transform, entry } = active;
    const centerX = rect.left + (0.5 + transform.x) * rect.width;
    const centerY = rect.top + (0.5 + transform.y) * rect.height;
    dragging = { id: event.pointerId, kind: element.dataset.picture, entry, transform,
      x: event.clientX, y: event.clientY, rect, centerX, centerY,
      radius: Math.max(1, Math.hypot(event.clientX - centerX, event.clientY - centerY)) };
    overlay.setPointerCapture(event.pointerId);
  });
  overlay.addEventListener('pointermove', (event) => {
    if (dragging?.id !== event.pointerId) return;
    const { entry, transform, kind, x, y, rect, centerX, centerY, radius } = dragging;
    const bound = (value, min, max) => Math.min(max, Math.max(min, value));
    dragging.next = kind === 'move' ? { ...transform,
      x: bound(transform.x + (event.clientX - x) / rect.width, -2, 2),
      y: bound(transform.y + (event.clientY - y) / rect.height, -2, 2) }
      : { ...transform, scale: bound(transform.scale * Math.hypot(event.clientX - centerX, event.clientY - centerY) / radius, 0.05, 4) };
    paint(dragging.next);
    draft(entry, dragging.next);
  });
  function end(event) {
    if (dragging?.id !== event.pointerId) return;
    const { entry, next } = dragging;
    dragging = undefined;
    if (event.type === 'pointerup' && next) finish(entry, next);
    else cancel();
    refresh();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) overlay.addEventListener(type, end);
  grip.title = 'Drag to move clip';

  return {
    render(entry, asset, width, height, transform = { ...defaultTransform, ...entry?.clip.transform }) {
      if (dragging) return;
      overlay.hidden = !entry;
      if (!entry) { active = undefined; return; }
      active = { entry, asset, width, height, transform };
      paint(transform);
    }
  };
}

// Bigger pictures than this play and scrub from a light copy.
const heavy = (asset) => asset.kind === 'video' && asset.width * asset.height > 2000 * 1200;

export function createPicturePreview(canvas, makeProxy, notice, working = () => {}) {
  const paint = createPainter(canvas);
  const players = new Map();
  const proxies = new Map();
  let entries = [];
  let assets = new Map();
  let position = 0;
  let moving = false;
  let override;
  let duration = 0;
  let transitions = [];
  let width = 1920;
  let height = 1080;
  let background;
  let copying = false;

  // The copy keeps the graphics chip busy, so the picture on screen goes first.
  async function firstPicture() {
    const drawn = ({ element, presented }) => element instanceof HTMLVideoElement ? presented && !element.seeking : element.complete;
    for (let wait = 0; wait < 50 && !(players.size && [...players.values()].every(drawn)); wait++) await new Promise((resolve) => setTimeout(resolve, 100));
  }

  // Makes light copies of heavy sources one at a time, and switches to each when it is ready.
  async function lighten() {
    if (copying) return;
    copying = true;
    try {
      for (;;) {
        const asset = [...new Set(entries.map(({ clip }) => assets.get(clip.assetId)))].find((source) => source && !source.missing &&
          heavy(source) && !proxies.has(source.preview));
        if (!asset) return;
        await firstPicture();
        working(asset.name);
        const request = makeProxy(asset.id);
        try {
          await request;
          proxies.set(asset.preview, request);
          if (moving) continue;
          for (const [id, player] of players) if (player.asset.preview === asset.preview && !player.proxy) release(id);
          update(position, moving, override);
        } catch { proxies.set(asset.preview, Promise.resolve(asset.preview)); }
      }
    } finally {
      copying = false;
      working();
    }
  }

  function release(id) {
    const player = players.get(id);
    players.delete(id);
    if (player.element instanceof HTMLVideoElement) {
      player.element.pause();
      player.element.removeAttribute('src');
      player.element.load();
    }
  }

  function prepare(clip, asset) {
    const image = asset.kind === 'image';
    const element = document.createElement(image ? 'img' : 'video');
    const player = { element, asset, failed: false, proxy: proxies.has(asset.preview) };
    players.set(clip.id, player);
    const valid = () => players.get(clip.id) === player;
    const redraw = () => { if (valid()) draw(); };
    const seekReady = () => { if (valid() && !moving) update(position, moving, override); };
    if (image) element.addEventListener('load', redraw);
    else {
      element.muted = true;
      element.playsInline = true;
      element.preload = 'auto';
      element.addEventListener('loadedmetadata', seekReady);
      // A frame can be drawn only once the browser presents it, a moment after `seeked`.
      const presented = () => {
        if (!valid()) return;
        player.presented = true;
        if (!moving) draw();
        element.requestVideoFrameCallback(presented);
      };
      element.requestVideoFrameCallback(presented);
    }
    element.addEventListener('error', async () => {
      if (!valid()) return;
      if (image || player.proxy) {
        player.failed = true;
        draw();
        return;
      }
      player.proxy = true;
      const request = proxies.get(asset.preview) ?? makeProxy(asset.id);
      proxies.set(asset.preview, request);
      try {
        const url = await request;
        if (valid()) element.src = url;
      } catch {
        if (valid()) { player.failed = true; draw(); }
      }
    });
    if (player.proxy) {
      proxies.get(asset.preview).then((url) => { if (valid()) element.src = url; }).catch(() => {
        if (valid()) { player.failed = true; draw(); }
      });
    } else element.src = asset.preview;
    return player;
  }

  function activeEntries() {
    const at = position === duration ? Math.max(0, position - 0.0000001) : position;
    const visible = entries.filter((entry) => at >= entry.start && at < entry.end);
    if (!override || override.entry.track.hidden) return visible;
    return [...visible.filter(({ track }) => track.id !== override.entry.track.id), override.entry]
      .sort((a, b) => entries.findIndex((entry) => entry.track.id === a.track.id) -
        entries.findIndex((entry) => entry.track.id === b.track.id));
  }

  function transitionAt(time) {
    return !override && transitions.find(({ start, end, left }) => !left.track.hidden && time >= start && time < end);
  }

  function draw(visible = activeEntries()) {
    let issue = '';
    let waiting = false;
    const transition = transitionAt(position);
    const pictures = new Map();
    for (const { clip } of [...visible, ...(transition ? [transition.left, transition.right] : [])]) {
      const asset = assets.get(clip.assetId);
      if (!asset || pictures.has(clip.id)) continue;
      const player = players.get(clip.id);
      if (asset.missing) issue = `Locate ${asset.name} to preview it.`;
      else if (player?.failed) issue = `Unable to preview ${asset.name}.`;
      else if (player) {
        const image = player.element;
        const loaded = image instanceof HTMLVideoElement ? player.presented && image.readyState >= 2 : image.complete;
        const picture = loaded && { image, width: image.videoWidth || image.naturalWidth, height: image.videoHeight || image.naturalHeight };
        if (picture?.width && picture.height) pictures.set(clip.id, picture);
        else waiting = true;
      }
    }
    notice(issue);
    // Hold the last picture for the moment a new one needs, instead of blinking to black.
    if (waiting) return;
    paint({ visible, position, transition, assets, width, height, background, pictureOf: ({ clip }) => pictures.get(clip.id),
      sourceTime: (entry) => override?.entry.clip.id === entry.clip.id ? override.sourceTime : sourceAt(entry, position) });
  }

  function update(time, playing, previewOverride = null) {
    position = time;
    moving = playing;
    override = previewOverride;
    const visible = activeEntries();
    const transition = transitionAt(time);
    const crossing = transition && transitionKinds[transition.kind].overlap ? [transition.left, transition.right] : [];
    const upcoming = entries.filter((entry) => time < entry.start && time + 0.65 >= entry.start);
    for (const edit of transitions) {
      if (transitionKinds[edit.kind].overlap && !edit.left.track.hidden && time < edit.start && time + 0.65 >= edit.start) upcoming.push(edit.right);
    }
    const needed = new Set();
    for (const entry of [...crossing, ...visible, ...upcoming]) {
      const { clip } = entry;
      const asset = assets.get(clip.assetId);
      if (!asset?.preview || needed.has(clip.id)) continue;
      needed.add(clip.id);
      const player = players.get(clip.id) ?? prepare(clip, asset);
      const { element } = player;
      if (!(element instanceof HTMLVideoElement) || element.readyState < 1 || player.failed) continue;
      const extend = crossing.includes(entry);
      const frozen = clip.freeze !== undefined;
      const running = playing && !frozen && (extend || time >= entry.start && time < entry.end);
      if (element.playbackRate !== clipSpeed(clip)) element.playbackRate = clipSpeed(clip);
      if (!running) element.pause();
      const exact = override?.entry.clip.id === clip.id ? override.sourceTime : sourceAt(entry, time);
      const target = frozen ? Math.min(clip.freeze, element.duration - 0.0001)
        : Math.max(extend ? 0 : clip.in, Math.min(exact, extend ? Infinity : clip.out - 0.0001, element.duration - 0.0001));
      if (Math.abs(element.currentTime - target) > (running && !element.paused ? 0.12 : 0.002)) element.currentTime = target;
      if (running && element.paused) element.play().catch(() => {});
    }
    for (const id of players.keys()) if (!needed.has(id)) release(id);
    draw(visible);
  }

  return {
    setTimeline(next, registry, w, h, end, edits = [], fill = undefined) {
      entries = next;
      assets = registry;
      width = w;
      height = h;
      duration = end;
      transitions = edits;
      background = fill;
      const factor = Math.min(1, 1600 / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * factor));
      canvas.height = Math.max(1, Math.round(h * factor));
      for (const [id, player] of players) if (registry.get(player.asset.id) !== player.asset) release(id);
      lighten();
    },
    update,
    pause() {
      moving = false;
      for (const { element } of players.values()) if (element instanceof HTMLVideoElement) element.pause();
    }
  };
}
