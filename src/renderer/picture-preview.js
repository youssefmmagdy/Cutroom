import { keepButtons, turned } from './guides.js';
import { createMovies } from './moving-pictures.js';
import { createPainter } from './picture-painter.js';
import { sourceAfter, speedAt, animatedProperties, continues, defaultTransform, isMoving, isShown, mainTrackId, maskProperties, mustJump, pictureGeometry, pictureGroups, readyAhead, rollIn, sourceAt, transitionKinds } from './project-model.js';

// Where a spot of the canvas falls inside a picture, from 0 to 1 on each side, or undefined when it is outside.
export function spotInPicture(g, x, y) {
  const [right, down] = [x - g.x, y - g.y];
  const spot = { x: (right * Math.cos(g.angle) + down * Math.sin(g.angle)) / g.w + 0.5, y: (down * Math.cos(g.angle) - right * Math.sin(g.angle)) / g.h + 0.5 };
  return spot.x >= 0 && spot.x <= 1 && spot.y >= 0 && spot.y <= 1 ? spot : undefined;
}

// Which picture a press on the preview takes. `under` lists the pictures under the pointer, the top one first:
// { id, solid }. The selected picture takes priority, even under another picture.
export function pictureToGrab(under, selected) {
  const held = under.find(({ id }) => id === selected);
  return held?.id ?? under.find(({ solid }) => solid)?.id;
}

// Moves and scales the selected picture on the preview, or its mask while the mask settings are open.
export function createPictureControls({ pause, refresh, draft, finish, draftMask, finishMask, cancel, remove, guides }) {
  const overlay = document.getElementById('picture-controls');
  const box = document.getElementById('picture-box');
  const outside = document.getElementById('picture-outside');
  let active;
  let dragging;
  let cropping = false;

  function paint(transform, mask = active.mask) {
    const { asset, width, height } = active;
    const picture = pictureGeometry(transform, asset.width, asset.height, width, height);
    let g = picture;
    if (mask) {
      const [x, y] = [mask.x * g.w, mask.y * g.h];
      const wide = ['split', 'strip'].includes(mask.shape);
      g = { angle: g.angle + mask.angle * Math.PI / 180, w: wide ? g.w : mask.width * g.w, h: mask.shape === 'split' ? 0 : mask.height * g.h,
        x: g.x + x * Math.cos(g.angle) - y * Math.sin(g.angle), y: g.y + x * Math.sin(g.angle) + y * Math.cos(g.angle) };
    }
    active.shown = { picture, x: g.x / width, y: g.y / height };
    box.classList.toggle('is-mask', Boolean(mask));
    box.classList.toggle('is-main', active.entry.track.id === mainTrackId);
    box.classList.toggle('is-line', mask?.shape === 'split');
    box.classList.toggle('is-cropping', cropping && !mask);
    box.style.left = `${g.x * 100 / width}%`;
    box.style.top = `${g.y * 100 / height}%`;
    box.style.width = `${g.w * 100 / width}%`;
    box.style.height = `${g.h * 100 / height}%`;
    box.style.transform = `translate(-50%, -50%) rotate(${g.angle}rad)`;
    outside.style.cssText = box.style.cssText;
    // The outline of a mask can be taken everywhere by itself.
    outside.hidden = Boolean(mask);
    outside.classList.toggle('is-main', active.entry.track.id === mainTrackId);
    if (!dragging) keepButtons(box);
  }

  function start(event, kind, slack = 0) {
    if (!active || event.button !== 0 || dragging) return;
    const rect = overlay.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pause();
    event.preventDefault();
    const { transform, entry, mask, shown, width, height } = active;
    const centerX = rect.left + shown.x * rect.width;
    const centerY = rect.top + shown.y * rect.height;
    dragging = { id: event.pointerId, kind, slack, entry, transform, mask, picture: shown.picture, unit: { x: width / rect.width, y: height / rect.height },
      x: event.clientX, y: event.clientY, rect, centerX, centerY,
      radius: Math.max(1, Math.hypot(event.clientX - centerX, event.clientY - centerY)) };
    overlay.setPointerCapture(event.pointerId);
  }
  box.querySelector('.picture-remove').addEventListener('click', () => { if (active) remove(); });
  outside.addEventListener('pointerdown', (event) => start(event, 'move', 3));
  outside.addEventListener('dblclick', (event) => event.stopPropagation());
  overlay.addEventListener('pointerdown', (event) => {
    const element = event.target.closest('[data-picture]');
    if (element && !event.target.closest('.picture-remove')) start(event, element.dataset.picture, element === box ? 3 : 0);
  });
  overlay.addEventListener('pointermove', (event) => {
    if (dragging?.id !== event.pointerId) return;
    // A click that shakes a little selects the picture without moving it.
    if (Math.hypot(event.clientX - dragging.x, event.clientY - dragging.y) < dragging.slack) return;
    dragging.slack = 0;
    const { entry, transform, kind, x, y, rect, centerX, centerY, radius } = dragging;
    const bound = (value, min, max) => Math.min(max, Math.max(min, value));
    const { mask, picture, unit } = dragging;
    if (mask) {
      const grow = Math.hypot(event.clientX - centerX, event.clientY - centerY) / radius;
      const [right, down] = [(event.clientX - x) * unit.x, (event.clientY - y) * unit.y];
      const [cos, sin] = [Math.cos(picture.angle), Math.sin(picture.angle)];
      dragging.next = kind === 'move' ? { ...mask, x: bound(mask.x + (right * cos + down * sin) / picture.w, ...maskProperties.x),
        y: bound(mask.y + (down * cos - right * sin) / picture.h, ...maskProperties.y) }
        : { ...mask, width: bound(mask.width * grow, ...maskProperties.width), height: bound(mask.height * grow, ...maskProperties.height) };
      paint(transform, dragging.next);
      draftMask(entry, dragging.next);
      return;
    }
    if (kind.startsWith('crop-')) {
      const side = kind.slice(5);
      const horizontal = side === 'left' || side === 'right';
      const leading = side === 'left' || side === 'top';
      const opposite = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[side];
      const [cos, sin] = [Math.cos(picture.angle), Math.sin(picture.angle)];
      const [right, down] = [(event.clientX - x) * unit.x, (event.clientY - y) * unit.y];
      const moved = horizontal ? right * cos + down * sin : -right * sin + down * cos;
      const dimension = horizontal ? active.asset.width : active.asset.height;
      const factor = horizontal ? picture.w / picture.cw : picture.h / picture.ch;
      const sign = leading ? 1 : -1;
      const value = bound(transform[side] + moved * sign / (factor * dimension), 0, Math.min(0.95, 0.999 - transform[opposite]));
      const shift = (value - transform[side]) * factor * dimension * sign / 2;
      const localX = horizontal ? shift : 0;
      const localY = horizontal ? 0 : shift;
      const worldX = localX * cos - localY * sin;
      const worldY = localX * sin + localY * cos;
      dragging.next = { ...transform, [side]: value,
        x: bound(transform.x + worldX / active.width, -2, 2),
        y: bound(transform.y + worldY / active.height, -2, 2) };
      paint(dragging.next);
      draft(entry, dragging.next);
      return;
    }
    dragging.next = kind === 'move' ? { ...transform,
      x: bound(transform.x + (event.clientX - x) / rect.width, -2, 2),
      y: bound(transform.y + (event.clientY - y) / rect.height, -2, 2) }
      : kind === 'angle' ? { ...transform, angle: bound(turned(transform.angle, { x: x - centerX, y: y - centerY }, { x: event.clientX - centerX, y: event.clientY - centerY },
        { free: event.ctrlKey, animated: Boolean(entry.clip.keys?.angle) }), ...animatedProperties.angle) }
      : { ...transform, scale: bound(transform.scale * Math.hypot(event.clientX - centerX, event.clientY - centerY) / radius, 0.05, 4) };
    if (kind === 'move') {
      // The outline of the picture holds on to the edges, the center and the guides. Ctrl moves freely.
      const { asset, width, height } = active;
      const g = pictureGeometry(dragging.next, asset.width, asset.height, width, height);
      const [cos, sin] = [Math.abs(Math.cos(g.angle)), Math.abs(Math.sin(g.angle))];
      const [halfWide, halfHigh] = [(g.w * cos + g.h * sin) / 2, (g.w * sin + g.h * cos) / 2];
      const by = guides.snap({ left: (g.x - halfWide) / width, right: (g.x + halfWide) / width, top: (g.y - halfHigh) / height, bottom: (g.y + halfHigh) / height }, rect, event.ctrlKey);
      dragging.next = { ...dragging.next, x: bound(dragging.next.x + by.x, -2, 2), y: bound(dragging.next.y + by.y, -2, 2) };
    }
    paint(dragging.next);
    draft(entry, dragging.next);
  });
  function end(event) {
    if (dragging?.id !== event.pointerId) return;
    const { entry, next, mask } = dragging;
    dragging = undefined;
    guides.letGo();
    if (event.type === 'pointerup' && next) (mask ? finishMask : finish)(entry, next);
    else cancel();
    refresh();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) overlay.addEventListener(type, end);

  return {
    get cropping() { return cropping; },
    setCrop(enabled) {
      cropping = enabled;
      if (active && !dragging) paint(active.transform);
    },
    // Drags the shown picture from any place on it. A mask is dragged by its own outline.
    grab(event) { if (active && !active.mask) start(event, 'move', 3); },
    render(entry, asset, width, height, transform = { ...defaultTransform, ...entry?.clip.transform }, mask = undefined, formed = false) {
      if (dragging) return;
      overlay.hidden = !entry;
      if (!entry) { active = undefined; outside.hidden = true; return; }
      box.classList.toggle('is-formed', formed);
      active = { entry, asset, width, height, transform, mask };
      paint(transform);
    }
  };
}

// How finely the preview is drawn while it plays. When it stops, the picture is always shown in full.
export const previewQualities = { full: 1, half: 0.5, quarter: 0.25 };
// The choice belongs to this computer and not to the project.
export function createQualityChoice(select, preview) {
  const kept = localStorage.getItem('preview-quality');
  select.value = Object.hasOwn(previewQualities, kept ?? '') ? kept : 'full';
  const use = () => preview.setQuality(previewQualities[select.value]);
  select.addEventListener('change', () => {
    localStorage.setItem('preview-quality', select.value);
    use();
    // Otherwise the next key would choose from the list again instead of playing or cutting.
    select.blur();
  });
  use();
}

// Bigger pictures than this play and scrub from a light copy. So do HDR videos: their copy has the colors of the export.
const heavy = (asset) => asset.kind === 'video' && (asset.hdr || asset.width * asset.height > 2000 * 1200);

export function createPicturePreview(canvas, covers, makeProxy, notice, working = () => {}) {
  const paint = createPainter(canvas);
  const upper = [];
  let titles = [];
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
  let around;
  let drawn;
  let afterDraw;
  let copying = false;
  let pace = 1;
  let quality = 1;
  let full = {};
  // Videos of the Cameras panel, by file. One that is in time already is shown at once when the preview switches to it.
  let guests = () => undefined;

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

  const openMovie = createMovies((address) => fetch(address).then((answer) => { if (!answer.ok) throw new Error('This file could not be read.'); return answer.arrayBuffer(); }));
  // A clip can begin or stop to move while its picture is on screen.
  function movieOf(player, clip) {
    if (isMoving(clip, player.asset)) return player.movie ??= openMovie(player.asset.preview);
    player.movie?.release();
    player.movie = undefined;
    return undefined;
  }

  function release(id) {
    const player = players.get(id);
    players.delete(id);
    player.movie?.release();
    if (player.element instanceof HTMLVideoElement && !player.guest) {
      player.element.pause();
      player.element.removeAttribute('src');
      player.element.load();
    }
  }

  function prepare(clip, asset) {
    const image = asset.kind === 'image';
    const element = document.createElement(image ? 'img' : 'video');
    // Otherwise the graphics chip may not read what the canvas shows.
    element.crossOrigin = 'anonymous';
    const player = { id: clip.id, element, asset, failed: false, proxy: proxies.has(asset.preview) };
    players.set(clip.id, player);
    if (image) movieOf(player, clip);
    const valid = () => players.get(player.id) === player;
    const redraw = () => { if (valid()) draw(); };
    const seekReady = () => { if (valid() && !moving) update(position, moving, override); };
    if (image) element.addEventListener('load', redraw);
    else {
      element.muted = true;
      element.playsInline = true;
      element.preload = 'auto';
      element.addEventListener('loadedmetadata', seekReady);
      // The first frame can be presented a moment before it may be drawn. Without this the preview stays black until the next move.
      element.addEventListener('loadeddata', () => { if (valid() && !moving) draw(); });
      // A frame can be drawn only once the browser presents it, a moment after `seeked`.
      const presented = () => {
        if (!valid()) return;
        player.presented = true;
        player.waiting = false;
        if (!moving) draw();
        element.requestVideoFrameCallback(presented);
      };
      element.requestVideoFrameCallback(presented);
      // The frame can also come before the move is reported as done, while it cannot be drawn yet.
      element.addEventListener('seeked', () => {
        if (!valid() || moving) return;
        draw();
        requestAnimationFrame(() => { if (valid() && !moving) draw(); });
      });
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

  function borrow(entry, asset) {
    const element = guests(asset.id);
    if (!element || element.readyState < 2 || element.seeking || Math.abs(element.currentTime - sourceAt(entry, position)) > 0.25) return;
    const player = { id: entry.clip.id, element, asset, failed: false, proxy: true, presented: true, guest: true };
    players.set(player.id, player);
    return player;
  }

  // The other half of a split goes on with the player that is already running.
  function takeOver(entry, busy) {
    const donor = entries.find((other) => players.has(other.clip.id) && !busy.has(other.clip.id) && (continues(other, entry) || continues(entry, other)));
    if (!donor) return;
    const player = players.get(donor.clip.id);
    players.delete(donor.clip.id);
    player.id = entry.clip.id;
    players.set(player.id, player);
    return player;
  }

  function activeEntries() {
    const at = position === duration ? Math.max(0, position - 0.0000001) : position;
    const visible = entries.filter((entry) => at >= entry.start && at < entry.end);
    if (!override || !isShown(override.entry)) return visible;
    return [...visible.filter(({ track }) => track.id !== override.entry.track.id), override.entry]
      .sort((a, b) => entries.findIndex((entry) => entry.track.id === a.track.id) -
        entries.findIndex((entry) => entry.track.id === b.track.id));
  }

  // Every row can have one of its own.
  function transitionsAt(time) {
    return override ? [] : transitions.filter(({ start, end }) => time >= start && time < end);
  }

  const partNow = () => moving ? quality : 1;
  // Setting the size empties the canvas, so this comes right before something is drawn.
  function fitCanvas() {
    const [w, h] = [full.width, full.height].map((side) => Math.max(1, Math.round(side * partNow())));
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  }

  function draw(visible = activeEntries()) {
    let issue = '';
    let waiting = false;
    const transition = transitionsAt(position);
    const pictures = new Map();
    for (const entry of [...visible, ...transition.flatMap(({ left, right }) => [left, right])]) {
      const { clip } = entry;
      const asset = assets.get(clip.assetId);
      if (!asset || pictures.has(clip.id)) continue;
      const player = players.get(clip.id);
      if (asset.missing) issue = asset.compound ? 'This compound clip is not drawn yet.' : `Locate ${asset.name} to preview it.`;
      else if (player?.failed || player?.movie?.failed) issue = `Unable to preview ${asset.name}.`;
      else if (player && movieOf(player, clip)) {
        const { movie } = player;
        const source = clip.freeze ?? (override?.entry.clip.id === clip.id ? override.sourceTime : sourceAt(entry, position));
        player.waiting = !movie.try(clip, source, moving, () => { if (player.movie === movie && players.get(clip.id) === player && !moving) draw(); });
        // While playing, a late picture is no reason to hold everything else.
        if (movie.current && (moving || !player.waiting)) pictures.set(clip.id, movie.current);
        else waiting = true;
      } else if (player) {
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
    fitCanvas();
    const scene = { part: partNow(), backdrop: visible, position, transition, assets, width, height, background, pictureOf: ({ clip }) => pictures.get(clip.id),
      sourceTime: (entry) => override?.entry.clip.id === entry.clip.id ? override.sourceTime : sourceAt(entry, position) };
    const paintGroup = (paint, canvas, scene, level) => around ? around(paint, canvas, scene, level) : paint(scene);
    const [lowest, ...higher] = pictureGroups(visible, titles.filter(({ start, end }) => position >= start && position < end));
    paintGroup(paint, canvas, { ...scene, visible: lowest.visible }, 0);
    // Pictures above a text row are drawn on their own canvas, which lies over that text.
    for (const [index, group] of higher.entries()) {
      if (!upper[index]) {
        const cover = document.createElement('canvas');
        cover.className = 'picture-cover';
        upper[index] = { cover, paint: createPainter(cover, { clear: true }) };
      }
      const { cover } = upper[index];
      if (cover.width !== canvas.width || cover.height !== canvas.height) Object.assign(cover, { width: canvas.width, height: canvas.height });
      cover.style.zIndex = titles.find(({ row }) => row === group.row).layer + 1;
      paintGroup(upper[index].paint, cover, { ...scene, visible: group.visible }, index + 1);
      if (!cover.isConnected) covers.append(cover);
    }
    drawn = { ...scene, visible };
    afterDraw?.();
    for (const { cover } of upper.slice(higher.length)) cover.remove();
  }

  function update(time, playing, previewOverride = null) {
    position = time;
    moving = playing;
    override = previewOverride;
    const visible = activeEntries();
    const crossing = transitionsAt(time).flatMap(({ kind, left, right }) => transitionKinds[kind].overlap ? [left, right] : []);
    const upcoming = entries.filter((entry) => time < entry.start && time + readyAhead >= entry.start &&
      !entries.some((other) => other.end > time && continues(other, entry)));
    for (const edit of transitions) {
      if (transitionKinds[edit.kind].overlap && time < edit.start && time + readyAhead >= edit.start) upcoming.push(edit.right);
    }
    const needed = new Set();
    const onScreen = new Set([...crossing, ...visible].map(({ clip }) => clip.id));
    for (const entry of [...crossing, ...visible, ...upcoming]) {
      const { clip } = entry;
      const asset = assets.get(clip.assetId);
      if (!asset?.preview || needed.has(clip.id)) continue;
      needed.add(clip.id);
      const player = players.get(clip.id) ?? takeOver(entry, onScreen) ?? (visible.includes(entry) && !override ? borrow(entry, asset) : undefined) ?? prepare(clip, asset);
      const { element } = player;
      if (!(element instanceof HTMLVideoElement) || element.readyState < 1 || player.failed) continue;
      const extend = crossing.includes(entry);
      const frozen = clip.freeze !== undefined;
      const early = !extend && time < entry.start && override?.entry.clip.id !== clip.id ? rollIn(entry) : 0;
      // Past the ends of its source a clip holds its first or last frame.
      const held = extend && (sourceAt(entry, time) < 0 || sourceAt(entry, time) > element.duration - 0.01);
      const running = playing && !frozen && !held && (extend || time >= entry.start - early && time < entry.end);
      if (!running) element.pause();
      const exact = override?.entry.clip.id === clip.id ? override.sourceTime
        : early ? sourceAfter(clip, -Math.min(early, entry.start - time)) : sourceAt(entry, time);
      const target = frozen ? Math.min(clip.freeze, element.duration - 0.0001)
        : Math.max(extend || early ? 0 : clip.in, Math.min(exact, extend ? Infinity : clip.out - 0.0001, element.duration - 0.0001));
      // A player that started a little late catches up while it is still unseen.
      const speed = frozen ? 1 : speedAt(clip, target);
      const rate = Math.min(16, speed * pace * (early && running && !element.seeking && target - element.currentTime > 0.02 ? 1.6 : 1));
      if (element.playbackRate !== rate) element.playbackRate = rate;
      if (mustJump(element, target, running && (early || !element.paused) ? 0.12 * Math.max(1, speed * pace) : 0.002, playing)) { element.currentTime = target; player.waiting = true; }
      if (running && element.paused) element.play().catch(() => {});
    }
    for (const id of players.keys()) if (!needed.has(id)) release(id);
    draw(visible);
  }

  // Whether a picture shows something around a spot of it. Graphics are often mostly empty.
  let probe;
  function solidAt(id, g, asset, spot, reach) {
    const { element, movie } = players.get(id) ?? {};
    const image = movie?.current?.image ?? element;
    const [wide, high] = [movie?.current?.width || image?.videoWidth || image?.naturalWidth, movie?.current?.height || image?.videoHeight || image?.naturalHeight];
    if (!wide || !high) return true;
    probe ??= Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true });
    const [x, y] = [g.sx + (g.flipX ? 1 - spot.x : spot.x) * g.cw, g.sy + (g.flipY ? 1 - spot.y : spot.y) * g.ch];
    const [across, down] = [wide / asset.width, high / asset.height];
    const [halfWide, halfHigh] = [Math.max(1, reach * g.cw / g.w * across), Math.max(1, reach * g.ch / g.h * down)];
    try {
      probe.clearRect(0, 0, 8, 8);
      probe.drawImage(image, x * across - halfWide, y * down - halfHigh, halfWide * 2, halfHigh * 2, 0, 0, 8, 8);
      return probe.getImageData(0, 0, 8, 8).data.some((value, index) => index % 4 === 3 && value > 24);
    } catch { return true; }
  }

  return {
    solidAt,
    setPace(value) { pace = value; },
    setQuality(value) { quality = value; if (moving) draw(); },
    // Whether a picture that was asked for is not on screen yet.
    get waiting() { return [...players.values()].some((player) => player.waiting && !player.failed); },
    setTimeline(next, registry, w, h, end, edits = [], fill = undefined, texts = []) {
      titles = texts;
      entries = next;
      assets = registry;
      width = w;
      height = h;
      duration = end;
      transitions = edits;
      background = fill;
      const factor = Math.min(1, 1600 / Math.max(w, h));
      // Setting the size empties the canvas, and the last picture should stay until the next one is there.
      const size = { width: Math.max(1, Math.round(w * factor)), height: Math.max(1, Math.round(h * factor)) };
      if (full.width !== size.width || full.height !== size.height) { full = size; fitCanvas(); }
      // A clip can also show another file now, because it was replaced, reworked or drawn again.
      const files = new Map(next.map(({ clip }) => [clip.id, clip.assetId]));
      for (const [id, player] of players) if (registry.get(player.asset.id) !== player.asset || (files.get(id) ?? player.asset.id) !== player.asset.id) release(id);
      lighten();
    },
    update,
    redraw: () => { if (!moving) draw(); },
    // Draws each group of pictures through `next(paint, canvas, scene, level)`, for a comparison with the picture before its color.
    setAround(next) { around = next; },
    // Called right after every new picture.
    onDraw(next) { afterDraw = next; },
    // What the last picture was drawn from, for reading a color out of it.
    get drawn() { return drawn; },
    setGuests(find) { guests = find; },
    dropGuests() { for (const [id, { guest }] of players) if (guest) players.delete(id); },
    shows: (element) => [...players.values()].some((player) => player.element === element),
    // Where a small picture of a file plays from. Heavy files, and those that this window cannot play, have a light copy.
    async playable(asset, light = heavy(asset)) {
      if (!light && !proxies.has(asset.preview)) return asset.preview;
      const request = proxies.get(asset.preview) ?? makeProxy(asset.id);
      proxies.set(asset.preview, request);
      return request;
    },
    pause() {
      moving = false;
      for (const { element } of players.values()) if (element instanceof HTMLVideoElement) element.pause();
      if (full.width && (canvas.width !== full.width || canvas.height !== full.height)) draw();
    }
  };
}
