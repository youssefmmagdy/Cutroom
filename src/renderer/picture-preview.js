import { blurSigma, clipSpeed, colorMatrix, colorStages, defaultTransform, isLayerKind, layerLook, pictureGeometry, sourceAt, transformAt } from './project-model.js';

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

const svgNamespace = 'http://www.w3.org/2000/svg';
let colorFilterHost;
const colorFilterIds = new Map();

// Canvas filters can only reach a per-channel matrix through an SVG filter in the document.
function colorFilterUrl(color) {
  const rows = colorMatrix(color);
  const values = rows.map((row) => [...row, 0, 0].join(' ')).concat('0 0 0 1 0').join(' ');
  if (!colorFilterIds.has(values)) {
    if (!colorFilterHost) {
      colorFilterHost = document.createElementNS(svgNamespace, 'svg');
      colorFilterHost.setAttribute('aria-hidden', 'true');
      colorFilterHost.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      document.body.append(colorFilterHost);
    }
    const id = `clip-color-${colorFilterIds.size}`;
    const filter = document.createElementNS(svgNamespace, 'filter');
    filter.id = id;
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    const matrix = document.createElementNS(svgNamespace, 'feColorMatrix');
    matrix.setAttribute('type', 'matrix');
    matrix.setAttribute('values', values);
    filter.append(matrix);
    colorFilterHost.append(filter);
    colorFilterIds.set(values, id);
  }
  return `url(#${colorFilterIds.get(values)})`;
}

// One color pass as CSS filter functions, in the same order the export applies them.
function colorFilterCss(color) {
  const { brightness, contrast, saturation, warmth } = color;
  const matrix = warmth !== 0 ? colorFilterUrl(color) : saturation !== 1 ? `saturate(${saturation})` : '';
  return `${matrix} contrast(${contrast}) brightness(${brightness})`.trim();
}

export function createPicturePreview(canvas, makeProxy, notice) {
  const context = canvas.getContext('2d', { alpha: false });
  const alternate = document.createElement('canvas');
  const alternateContext = alternate.getContext('2d', { alpha: false });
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
      element.addEventListener('loadeddata', redraw);
      element.addEventListener('seeked', redraw);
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
    context.resetTransform();
    context.fillStyle = '#000';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.scale(canvas.width / width, canvas.height / height);
    const transition = transitionAt(position);
    let issue = '';
    function layer(entry, target) {
      const { clip } = entry;
      const player = players.get(clip.id);
      const asset = assets.get(clip.assetId);
      if (asset?.missing) { issue = `Locate ${asset.name} to preview it.`; return; }
      if (player?.failed) { issue = `Unable to preview ${asset.name}.`; return; }
      if (!player) return;
      const { element } = player;
      const sw = element.videoWidth || element.naturalWidth;
      const sh = element.videoHeight || element.naturalHeight;
      if (!sw || !sh || element instanceof HTMLVideoElement && element.readyState < 2) return;
      const source = override?.entry.clip.id === clip.id ? override.sourceTime : sourceAt(entry, position);
      const transform = transformAt(clip, source);
      const g = pictureGeometry(transform, asset.width, asset.height, width, height);
      const stages = colorStages(clip);
      target.save();
      target.translate(g.x, g.y);
      target.rotate(g.angle);
      target.scale(g.flipX ? -1 : 1, g.flipY ? -1 : 1);
      target.globalAlpha = g.opacity;
      if (stages.length) target.filter = stages.map(colorFilterCss).join(' ');
      target.drawImage(element, g.sx * sw / asset.width, g.sy * sh / asset.height, g.cw * sw / asset.width, g.ch * sh / asset.height,
        -g.w / 2, -g.h / 2, g.w, g.h);
      target.restore();
    }
    // Filter and effect layers rework everything already drawn beneath them.
    function adjust(entry) {
      const look = layerLook(entry, position);
      if (!look) return;
      context.save();
      context.resetTransform();
      if (look.vignette) {
        const radius = Math.hypot(canvas.width, canvas.height) / 2;
        const shade = context.createRadialGradient(canvas.width / 2, canvas.height / 2, 0, canvas.width / 2, canvas.height / 2, radius);
        for (let step = 0; step <= 16; step++) {
          const distance = step / 16;
          const keep = Math.cos(Math.min(Math.PI / 2, look.vignette * distance)) ** 4;
          shade.addColorStop(distance, `rgba(0,0,0,${(1 - keep).toFixed(4)})`);
        }
        context.fillStyle = shade;
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.restore();
        return;
      }
      if (alternate.width !== canvas.width || alternate.height !== canvas.height) {
        alternate.width = canvas.width;
        alternate.height = canvas.height;
      }
      alternateContext.resetTransform();
      alternateContext.globalAlpha = 1;
      alternateContext.filter = 'none';
      alternateContext.drawImage(canvas, 0, 0);
      if (look.color) context.filter = colorFilterCss(look.color);
      if (look.blur) context.filter = `blur(${blurSigma(look, canvas.height)}px)`;
      if (look.zoom || look.mirror) {
        context.fillStyle = '#000';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.translate(canvas.width / 2, canvas.height / 2);
        context.scale((look.mirror ? -1 : 1) * (look.zoom ?? 1), look.zoom ?? 1);
        context.translate(-canvas.width / 2, -canvas.height / 2);
      }
      context.drawImage(alternate, 0, 0);
      context.restore();
    }
    for (const entry of visible.slice().reverse()) {
      if (isLayerKind(entry.track.kind)) {
        adjust(entry);
        continue;
      }
      if (!transition || entry.track.id !== transition.left.track.id) {
        layer(entry, context);
        continue;
      }
      const progress = (position - transition.start) / transition.duration;
      if (transition.kind === 'dissolve') {
        if (alternate.width !== canvas.width || alternate.height !== canvas.height) {
          alternate.width = canvas.width;
          alternate.height = canvas.height;
        }
        alternateContext.resetTransform();
        alternateContext.drawImage(canvas, 0, 0);
        alternateContext.scale(canvas.width / width, canvas.height / height);
        layer(transition.right, alternateContext);
        layer(transition.left, context);
        context.globalAlpha = progress;
        context.drawImage(alternate, 0, 0, width, height);
      } else {
        layer(entry, context);
        context.globalAlpha = 1 - Math.abs(progress * 2 - 1);
        context.fillStyle = '#000';
        context.fillRect(0, 0, width, height);
      }
      context.globalAlpha = 1;
    }
    notice(issue);
  }

  function update(time, playing, previewOverride = null) {
    position = time;
    moving = playing;
    override = previewOverride;
    const visible = activeEntries();
    const transition = transitionAt(time);
    const inDissolve = transition?.kind === 'dissolve' ? [transition.left, transition.right] : [];
    const upcoming = entries.filter((entry) => time < entry.start && time + 0.65 >= entry.start);
    for (const edit of transitions) {
      if (edit.kind === 'dissolve' && !edit.left.track.hidden && time < edit.start && time + 0.65 >= edit.start) upcoming.push(edit.right);
    }
    const needed = new Set();
    for (const entry of [...inDissolve, ...visible, ...upcoming]) {
      const { clip } = entry;
      const asset = assets.get(clip.assetId);
      if (!asset?.preview || needed.has(clip.id)) continue;
      needed.add(clip.id);
      const player = players.get(clip.id) ?? prepare(clip, asset);
      const { element } = player;
      if (!(element instanceof HTMLVideoElement) || element.readyState < 1 || player.failed) continue;
      const extend = inDissolve.includes(entry);
      const running = playing && (extend || time >= entry.start && time < entry.end);
      if (element.playbackRate !== clipSpeed(clip)) element.playbackRate = clipSpeed(clip);
      if (!running) element.pause();
      const exact = override?.entry.clip.id === clip.id ? override.sourceTime : sourceAt(entry, time);
      const target = Math.max(extend ? 0 : clip.in, Math.min(exact, extend ? Infinity : clip.out - 0.0001, element.duration - 0.0001));
      if (Math.abs(element.currentTime - target) > (running && !element.paused ? 0.12 : 0.002)) element.currentTime = target;
      if (running && element.paused) element.play().catch(() => {});
    }
    for (const id of players.keys()) if (!needed.has(id)) release(id);
    draw(visible);
  }

  return {
    setTimeline(next, registry, w, h, end, edits = []) {
      entries = next;
      assets = registry;
      width = w;
      height = h;
      duration = end;
      transitions = edits;
      const factor = Math.min(1, 1600 / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * factor));
      canvas.height = Math.max(1, Math.round(h * factor));
      for (const [id, player] of players) if (registry.get(player.asset.id) !== player.asset) release(id);
    },
    update,
    pause() {
      moving = false;
      for (const { element } of players.values()) if (element instanceof HTMLVideoElement) element.pause();
    }
  };
}
