// The library of transitions, effects and filters: cards with a picture of each look, which moves under the mouse.
import { closerEffects, effectMoments, transitionMoments } from './card-moments.js';
import { createCardPictures } from './card-pictures.js';
import { playWhile } from './card-play.js';
import { createCardQueue } from './card-queue.js';
import { drawLayout } from './layout-cards.js';
import { layouts, sortedLayouts } from './layouts.js';
import { createPainter } from './picture-painter.js';
import { patience } from './picture-shader.js';
import { effectPresets, filterPresets, transitionKinds } from './preset-library.js';
import { evaluate, legacyTracks, defaultCanvas, isLayerKind, mainTrackId, pictureGeometry, drawnTransitions, withClips } from './project-model.js';
import { addMove, moves } from './moves.js';
import { shapes } from './shape-library.js';
import { closedStage } from './style-cards.js';
import { addTextTemplate, addVideoTemplate, text, textTemplates, videoTemplates } from './templates.js';
import { createTextBlock } from './text-layer.js';

const [width, height] = [224, 140];
const tables = { transitions: transitionKinds, effects: effectPresets, filters: filterPresets, texts: textTemplates, templates: videoTemplates, moves, layouts };
// These are shown as a small project of their own, others as one look on a picture.
const inProjects = new Set(['texts', 'templates', 'moves']);
const searchNames = { texts: 'text templates' };
const favoritesKey = 'favorite-looks';
const track = (kind) => ({ id: kind, kind });

function readFavorites() {
  try { return new Set(JSON.parse(localStorage.getItem(favoritesKey)) ?? []); } catch { return new Set(); }
}

function canvas(w = width, h = height) {
  const element = document.createElement('canvas');
  Object.assign(element, { width: w, height: h });
  return element;
}

// What lies under a look: green cliffs with sea and golden light, and dark blue surf as the other side of a cut. These groups of
// filters live from strong shapes and a big sky.
const usual = ['headland', 'surf'];
const underGroups = { 'Black and white': 'basalt', Night: 'basalt' };
// Seconds around a transition, before the way back begins.
const pause = 0.5;
// An effect fades from its end into its beginning, and what is over in a moment waits before that.
const fade = 0.35;
const wait = 0.5;
const wipe = 0.9;

// `busy` tells whether the preview plays, `frame()` is the size of the canvas and `spacing()` the gap and roundness of layouts.
export function createLookCards({ apply, drag, preview, sample, frame, spacing, busy = () => false }) {
  const favorites = readFavorites();
  // Twice as many points as the card shows, so that fine dots and lines stay clear.
  const shared = canvas(2 * width, 2 * height);
  const paint = createPainter(shared, { smoothing: 'medium' });
  const pictures = createCardPictures({ width: 2 * width, height: 2 * height, sample });
  let moving = 0;
  let playing;
  // The width of the pictures on the page. Asking each card would lay out the whole list again for every one of them.
  let shownWidth = width;
  let repaint = () => {};

  // A template is shown as a small project of its own, made of the same clips it adds to the timeline.
  const samples = new Map();
  const shapeAsset = (key) => ({ id: `shape-${key}`, kind: 'image', width: shapes[key].width, height: shapes[key].height });
  // A move on two shots of two seconds, put at the moment it is made for.
  function moveSample(empty, id) {
    const { same, at = 0.6, note, from, to } = moves[id].card ?? {};
    const shots = withClips(empty, mainTrackId, ['0', same ? '0' : '1'].map((assetId, index) => ({ id: `shot${index}`, assetId, in: 10 + index * 10, out: 12 + index * 10, volume: 1, muted: false })));
    const { project, best } = addMove(shots, id, { assets: videos, time: at, shape: shapeAsset });
    return { best, project: note ? addTextTemplate(project, { length: to - from, parts: [text(note, 84, 105, { style: 'boxed', exit: 'none' })] }, at + from, shapeAsset, videos).project : project };
  }
  function sampleOf(type, id) {
    if (samples.has(id)) return samples.get(id);
    const media = [...assets.values()];
    const empty = { items: [], tracks: legacyTracks(), canvas: { ...defaultCanvas, mode: 'custom', width, height }, captions: [], transitions: [] };
    const { project, best } = type === 'moves' ? moveSample(empty, id) : { project: type === 'templates' ? addVideoTemplate(empty, id, { media, assets, shapeAsset }).project
      : addTextTemplate(withClips(empty, mainTrackId, [{ id: '0', assetId: '0', in: 0, out: textTemplates[id].length, transform: { fit: 'fill' } }]), id, 0, shapeAsset, assets).project };
    const sample = { best, ...evaluate(project), transitions: drawnTransitions(project, assets), blocks: new Map() };
    samples.set(id, sample);
    return sample;
  }

  function drawSample(target, type, id, time, sea) {
    const { visuals, titles, transitions, blocks } = sampleOf(type, id);
    const transition = transitions.find(({ start, end }) => time >= start && time < end);
    const crossing = transition && transitionKinds[transition.kind].overlap ? transition : undefined;
    const now = visuals.filter(({ start, end }) => time >= start && time < end);
    const drawn = ({ clip }) => clip.assetId?.startsWith('shape-');
    paint({ assets, width, height, position: time, transition, sourceTime: ({ clip, start }) => clip.in + time - start, pictureOf: ({ clip }) => pictureAt(clip.assetId, usual, sea),
      visible: [...now.filter((entry) => !drawn(entry) && (isLayerKind(entry.track.kind) || entry.track.id !== crossing?.left.track.id)), ...(crossing ? [crossing.left, crossing.right] : [])] });
    const stage = target.nextElementSibling.shadowRoot?.firstChild ?? closedStage(target.nextElementSibling);
    const shown = new Set();
    for (const entry of now.filter(drawn)) {
      const { clip, start } = entry;
      const shape = shapes[clip.assetId.slice(6)];
      if (!blocks.has(clip.id)) {
        const element = document.createElement('div');
        element.className = 'card-shape';
        element.innerHTML = shape.svg;
        const { x, y, w, h } = pictureGeometry(clip.transform, shape.width, shape.height, width, height);
        Object.assign(element.style, { left: `${x / width * 100}%`, top: `${y / height * 100}%`, width: `${w / width * 100}%`, height: `${h / height * 100}%` });
        blocks.set(clip.id, { element });
      }
      const { element } = blocks.get(clip.id);
      element.style.scale = Math.min(1, 0.2 + (time - start) / 0.3);
      shown.add(element);
    }
    for (const title of titles.filter(({ start, end }) => time >= start && time < end)) {
      if (!blocks.has(title.id)) blocks.set(title.id, createTextBlock());
      const block = blocks.get(title.id);
      // A drawn shape is measured on the page, so its block has to be there first.
      if (title.shape && block.element.parentElement !== stage) stage.append(block.element);
      block.paint(title, title.appearance, time - title.start);
      shown.add(block.element);
    }
    const order = [...shown];
    if (stage.children.length !== order.length || order.some((element, index) => stage.children[index] !== element)) stage.replaceChildren(...order);
  }

  const lengthOf = (type, id) => type === 'texts' ? textTemplates[id].length : sampleOf(type, id).duration;

  // A resting card. Gives false while the graphics chip gets ready for its look.
  function drawAtRest(target, type, id) {
    Object.assign(patience, { patient: true, waiting: false });
    try { draw(target, type, id, still(type, id)); } finally { patience.patient = false; }
    const ready = !patience.waiting;
    patience.waiting = false;
    return ready;
  }

  const pictureAt = (id, names, sea) => pictures.picture(names[id], sea, id === '0');
  const assets = new Map(['0', '1'].map((id) => [id, { id, kind: 'image', width: 2 * width, height: 2 * height }]));
  const videos = new Map([...assets].map(([id, asset]) => [id, { ...asset, kind: 'video', duration: 60, fps: 30, hasAudio: true }]));
  const picture = (id, start, end) => ({ track: track('video'), clip: { id, assetId: id, in: 0, out: end - start }, start, end });

  // `sea` is the time of the moving sea, and nothing while a card rests.
  function draw(target, type, id, time, sea) {
    if (type === 'layouts') { Object.assign(target, { width: 2 * width, height: 2 * height }); drawLayout(target, id, frame(), spacing()); return; }
    if (inProjects.has(type)) drawSample(target, type, id, time, sea);
    else if (type === 'transitions') drawTransition(id, time, sea);
    else if (type === 'filters') drawLayer('filter', id, 0, 1, sea);
    else return drawEffect(target, id, time, sea);
    put(target);
  }

  // As many points as the screen shows. More would only fill the memory.
  function put(target, share = 1, [closer = 1, x = 0.5, y = 0.5] = []) {
    if (patience.waiting) return;
    const context = target.getContext('2d');
    if (share === 1) {
      const wide = Math.min(2 * width, Math.max(1, Math.round(shownWidth * devicePixelRatio)));
      const high = Math.round(wide * height / width);
      if (target.width !== wide || target.height !== high) Object.assign(target, { width: wide, height: high });
      context.imageSmoothingQuality = 'high';
    }
    context.globalAlpha = share;
    const [w, h] = [shared.width / closer, shared.height / closer];
    context.drawImage(shared, (shared.width - w) * x, (shared.height - h) * y, w, h, 0, 0, target.width, target.height);
    context.globalAlpha = 1;
  }

  const looksOf = (names, sea) => ({ assets, width, height, pictureOf: ({ clip }) => pictureAt(clip.id, names, sea), sourceTime: () => 0 });

  // There and back again: the second half goes from the second picture to the first, so nothing jumps when it starts anew.
  function drawTransition(id, time, sea) {
    const round = 1 + 2 * pause;
    const back = Math.floor(time / round) % 2 === 1;
    const at = time % round;
    const half = round / 2;
    const [left, right] = [picture(back ? '1' : '0', 0, half), picture(back ? '0' : '1', half, round)];
    paint({ ...looksOf(usual, sea), position: at, visible: [at < half ? left : right], transition: at >= pause && at < pause + 1 ? { kind: id, left, right, start: pause, end: pause + 1, duration: 1 } : undefined });
  }

  function drawLayer(kind, id, time, length, sea) {
    const under = kind === 'filter' ? [underGroups[filterPresets[id].group] ?? usual[0]] : usual;
    const look = { track: track(kind), clip: { id: 'look', preset: id, intensity: 1, in: 0, out: length }, start: 0, end: length };
    paint({ ...looksOf(under, sea), position: time, visible: [look, picture('0', 0, length)] });
  }

  function drawEffect(target, id, time, sea) {
    const { length } = effectPresets[id];
    const all = length ?? 3;
    // Long effects go on while they fade, short ones stand at their end.
    const round = length ? length + wait : all - fade;
    const at = time % round;
    const show = (moment, share) => { drawLayer('effect', id, Math.min(moment, all - 0.001), all, sea); put(target, share, closerEffects[id]); };
    if (time < round || at >= fade) return show(at);
    show(round + at);
    show(at, at / fade);
  }

  // The moment that shows a look best while nothing moves.
  function still(type, id) {
    if (type === 'moves') return sampleOf(type, id).best;
    if (type === 'texts') return textTemplates[id].length * 0.7;
    if (type === 'templates') return Math.min(videoTemplates[id].best ?? 2.2, lengthOf(type, id) / 2);
    if (type === 'transitions') return pause + (transitionMoments[id] ?? 0.5);
    if (type === 'filters' || type === 'layouts') return 0;
    const { best, length = 3 } = effectPresets[id];
    return best ?? length * (effectMoments[id] ?? 0.42);
  }

  function animate(target, step) {
    const turn = ++moving;
    const from = performance.now();
    let rested = false;
    const next = (now) => {
      if (turn !== moving || !target.isConnected) return;
      // The card itself is not drawn yet.
      if (!target.width) return requestAnimationFrame(next);
      // The preview comes first: beside it a card takes only every second picture.
      rested = !rested && busy();
      if (rested || step(Math.max(0, now - from) / 1000) !== false) requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }

  function play(target, type, id) {
    if (playing === target) return;
    playing = target;
    if (type === 'filters') return uncover(target, id);
    // Looks go on from the moment the card shows. What tells a little story starts at its beginning.
    const first = inProjects.has(type) ? 0 : still(type, id);
    const length = inProjects.has(type) ? lengthOf(type, id) : Infinity;
    animate(target, (seconds) => draw(target, type, id, (first + seconds) % length, seconds));
  }

  // The filter comes over the plain picture once, from the left to the right.
  function uncover(target, id) {
    let after;
    const before = pictureAt('0', [underGroups[filterPresets[id].group] ?? usual[0]]);
    animate(target, (seconds) => {
      if (!after) {
        drawLayer('filter', id, 0, 1);
        after = canvas(target.width, target.height);
        after.getContext('2d').drawImage(shared, 0, 0, after.width, after.height);
      }
      const done = Math.min(1, seconds / wipe);
      const edge = target.width * done * done * (3 - 2 * done);
      const context = target.getContext('2d');
      if (before) context.drawImage(before.image, 0, 0, target.width, target.height);
      if (edge > 0) context.drawImage(after, 0, 0, edge, target.height, 0, 0, edge, target.height);
      if (done === 1) return false;
      context.fillStyle = '#fff';
      context.fillRect(edge - 1, 0, 2, target.height);
    });
  }

  function rest(target, type, id) {
    if (playing !== target) return;
    stop();
    if (target.width) draw(target, type, id, still(type, id));
  }

  function stop() {
    moving++;
    playing = undefined;
  }

  function star(type, id, holder, changed) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'look-star';
    const key = `${type}:${id}`;
    const show = () => {
      const on = favorites.has(key);
      button.textContent = on ? '★' : '☆';
      button.setAttribute('aria-pressed', String(on));
      button.title = on ? 'Remove from favorites' : 'Add to favorites';
      button.setAttribute('aria-label', `${button.title}: ${tables[type][id].name}`);
      holder.classList.toggle('favorite', on);
    };
    button.addEventListener('click', () => {
      if (!favorites.delete(key)) favorites.add(key);
      localStorage.setItem(favoritesKey, JSON.stringify([...favorites]));
      show();
      changed();
    });
    show();
    return button;
  }

  // Everything inside one library tab.
  function show(type) {
    samples.clear();
    const ready = pictures.prepare();
    const table = tables[type];
    // Layouts for the shape of the canvas come first.
    const listed = type === 'layouts' ? sortedLayouts(...frame()) : Object.entries(table);
    const groups = [...new Set(Object.values(table).map(({ group }) => group))];
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'sticker-search';
    search.placeholder = `Search ${searchNames[type] ?? type}`;
    search.setAttribute('aria-label', search.placeholder);
    const jumps = document.createElement('div');
    jumps.className = 'look-groups';
    const nothing = document.createElement('p');
    const grid = document.createElement('div');
    grid.className = 'library-grid looks';
    let chosen = 'All';

    const whenSeen = createCardQueue();

    const cards = listed.map(([id, { name, group, detail }]) => {
      const holder = document.createElement('div');
      holder.className = 'look-card';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'library-card';
      button.title = detail;
      const art = canvas(0, 0);
      art.className = 'look-art';
      art.setAttribute('aria-hidden', 'true');
      const label = document.createElement('strong');
      label.textContent = name;
      const holdsText = inProjects.has(type);
      const stage = document.createElement('div');
      stage.className = 'card-stage';
      const both = document.createElement('div');
      both.className = 'card-frame';
      both.append(art, stage);
      button.append(holdsText ? both : art, label);
      button.addEventListener('click', () => {
        if (type === 'filters' || type === 'effects') preview?.(type, id);
        else apply(type, id);
      });
      button.draggable = !['templates', 'moves', 'layouts'].includes(type);
      button.dataset.card = `${type}:${id}`;
      button.addEventListener('dragstart', (event) => drag(type, id, event.dataTransfer));
      if (type !== 'layouts') playWhile(button, () => play(art, type, id), () => rest(art, type, id));
      holder.append(button, star(type, id, holder, filter));
      if (type === 'filters' || type === 'effects') {
        const plus = document.createElement('button');
        plus.type = 'button';
        plus.className = 'look-plus';
        plus.textContent = '+';
        plus.title = `Add ${table[id].name}`;
        plus.setAttribute('aria-label', `Add ${table[id].name}`);
        plus.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); apply(type, id); });
        holder.append(plus);
      }
      return { holder, art, id, group, words: `${name} ${group} ${detail}${table[id].count ? ` ${table[id].count} pictures` : ''}`.toLowerCase() };
    });

    function filter() {
      const wanted = search.value.trim().toLowerCase();
      let found = 0;
      for (const { holder, id, group, words } of cards) {
        const fits = wanted ? words.includes(wanted) : chosen === 'All' || (chosen === 'Favorites' ? favorites.has(`${type}:${id}`) : group === chosen);
        holder.hidden = !fits;
        if (fits) found++;
      }
      for (const button of jumps.children) button.setAttribute('aria-pressed', String(!wanted && button.textContent === chosen));
      nothing.hidden = found > 0;
      nothing.textContent = wanted ? `No ${searchNames[type] ?? type} match this search.` : 'Press the star on a card to keep it here.';
    }

    jumps.append(...['All', 'Favorites', ...groups].map((name) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.addEventListener('click', () => { search.value = ''; chosen = name; filter(); button.scrollIntoView({ block: 'nearest', inline: 'center' }); });
      return button;
    }));
    search.addEventListener('input', filter);
    grid.append(...cards.map(({ holder }) => holder));
    filter();

    const begin = () => {
      shownWidth = cards.find(({ holder }) => !holder.hidden)?.art.clientWidth || width;
      for (const { holder, art, id } of cards) whenSeen(holder, () => drawAtRest(art, type, id), () => { if (playing === art) stop(); art.width = art.height = 0; });
    };
    // The frames of the sea are read once the first cards are there, so that the first one under the pointer moves at once.
    ready.then(begin).then(() => { if (type !== 'filters' && type !== 'layouts') pictures.warm(...usual.slice(0, type === 'effects' || type === 'texts' ? 1 : 2)); });
    const again = repaint = () => whenSeen.again(cards.map(({ holder }) => holder));
    // Wider cards need more points.
    let drawnFor;
    new ResizeObserver(() => {
      const now = cards.find(({ holder }) => !holder.hidden)?.art.clientWidth;
      if (!now) return;
      shownWidth = now;
      if (drawnFor && now > drawnFor * 1.1) again();
      drawnFor = Math.max(drawnFor ?? 0, now);
    }).observe(grid);

    const body = document.createElement('div');
    body.className = 'look-body';
    const list = document.createElement('div');
    list.className = 'look-list';
    list.append(nothing, grid);
    body.append(jumps, list);
    const head = document.createElement('div');
    head.className = 'look-head';
    head.append(search, ...type === 'layouts' ? [] : [choice(() => { stop(); pictures.prepare().then(again); })]);
    return [head, body];
  }

  // What the cards show under their looks.
  function choice(changed) {
    const row = document.createElement('div');
    row.className = 'look-under';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Picture on the cards');
    row.append(...[['sea', 'Sea', 'Show every look on the sea'], ['mine', 'My video', 'Show every look on a frame of your own video']].map(([value, name, title]) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name, title });
      button.dataset.under = value;
      button.setAttribute('aria-pressed', String(pictures.choice === value));
      button.addEventListener('click', () => {
        if (pictures.choice === value) return;
        pictures.choose(value);
        for (const other of row.children) other.setAttribute('aria-pressed', String(other === button));
        changed();
      });
      return button;
    }));
    return row;
  }

  return { show, repaint: () => repaint(), stop: () => { stop(); pictures.letGo(); } };
}

