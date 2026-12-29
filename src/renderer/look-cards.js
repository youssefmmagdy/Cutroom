// The library of transitions, effects and filters: cards with a picture of each look, which moves under the mouse.
import { createCardQueue } from './card-queue.js';
import { createPainter } from './picture-painter.js';
import { effectPresets, filterPresets, transitionKinds } from './preset-library.js';
import { evaluate, legacyTracks, defaultCanvas, isLayerKind, mainTrackId, pictureGeometry, drawnTransitions, withClips } from './project-model.js';
import { drawLayout } from './layout-cards.js';
import { layouts, sortedLayouts } from './layouts.js';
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

// Two small landscapes, for projects without a picture and for the second side of a transition.
function scene(evening) {
  const [w, h] = [448, 280];
  const picture = canvas(w, h);
  const context = picture.getContext('2d');
  const down = (from, to, colors) => {
    const fall = context.createLinearGradient(0, from, 0, to);
    colors.forEach((color, index) => fall.addColorStop(index / (colors.length - 1), color));
    return fall;
  };
  const hill = (base, tall, stretch, shift, fill) => {
    context.beginPath();
    context.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) context.lineTo(x, base - tall * (0.5 + 0.5 * Math.sin(x / stretch + shift)));
    context.lineTo(w, h);
    context.fillStyle = fill;
    context.fill();
  };
  context.fillStyle = evening ? down(0, 200, ['#2b2a6b', '#b14f8f', '#ffb072']) : down(0, 200, ['#3f9be8', '#a9d9f7', '#fdf0d8']);
  context.fillRect(0, 0, w, h);
  context.fillStyle = evening ? '#fff1c9' : '#fff7dc';
  context.beginPath();
  context.arc(evening ? 110 : 340, evening ? 120 : 70, 26, 0, 7);
  context.fill();
  hill(190, 70, 60, evening ? 2 : 0.4, evening ? '#5a3f82' : '#7fa7c4');
  hill(215, 46, 42, evening ? 0 : 2.2, evening ? '#37295f' : '#5f9d6a');
  hill(258, 34, 90, 1, evening ? '#1f1b44' : '#8cc152');
  if (!evening) {
    context.fillStyle = '#e8503a';
    context.beginPath();
    context.arc(150, 92, 34, 0, 7);
    context.fill();
    context.fillStyle = '#ffd34d';
    context.beginPath();
    context.ellipse(150, 92, 12, 34, 0, 0, 7);
    context.fill();
    context.fillStyle = '#6b4a2f';
    context.fillRect(143, 136, 14, 11);
  } else for (let star = 0; star < 24; star++) {
    context.fillStyle = 'rgba(255,255,255,.8)';
    context.fillRect((star * 97) % w, (star * 41) % 90, 2, 2);
  }
  return picture;
}

// `frame()` is the size of the canvas and `spacing()` the gap and roundness of layouts.
export function createLookCards({ apply, drag, sample, frame, spacing }) {
  const favorites = readFavorites();
  // Twice as many points as the card shows, so that fine dots and lines stay clear.
  const shared = canvas(2 * width, 2 * height);
  const paint = createPainter(shared, { smoothing: 'medium' });
  let scenes;
  let pictures;
  let moving = 0;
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

  function drawSample(target, type, id, time) {
    const { visuals, titles, transitions, blocks } = sampleOf(type, id);
    const transition = transitions.find(({ start, end }) => time >= start && time < end);
    const crossing = transition && transitionKinds[transition.kind].overlap ? transition : undefined;
    const now = visuals.filter(({ start, end }) => time >= start && time < end);
    const drawn = ({ clip }) => clip.assetId?.startsWith('shape-');
    paint({ assets, width, height, position: time, transition, sourceTime: ({ clip, start }) => clip.in + time - start, pictureOf: ({ clip }) => pictures.get(clip.assetId),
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

  const lengthOf = (type, id) => type === 'templates' || type === 'moves' ? sampleOf(type, id).duration : type === 'transitions' ? 2 : tables[type][id].length ?? 3;

  // The first picture is the project's own, cut to the shape of a card.
  function prepare() {
    scenes ??= [scene(false), scene(true)];
    const own = sample();
    const fitted = [own, ...scenes].filter(Boolean).slice(0, 2).map((source) => {
      const picture = canvas(2 * width, 2 * height);
      const [w, h] = [source.naturalWidth || source.width, source.naturalHeight || source.height];
      const factor = Math.max(picture.width / w, picture.height / h);
      const context = picture.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, (picture.width - w * factor) / 2, (picture.height - h * factor) * 0.4, w * factor, h * factor);
      return picture;
    });
    samples.clear();
    pictures = new Map(fitted.map((image, index) => [String(index), { image, width: image.width, height: image.height }]));
  }

  const assets = new Map(['0', '1'].map((id) => [id, { id, kind: 'image', width: 2 * width, height: 2 * height }]));
  const videos = new Map([...assets].map(([id, asset]) => [id, { ...asset, kind: 'video', duration: 60, fps: 30, hasAudio: true }]));
  const picture = (id, start, end) => ({ track: track('video'), clip: { id, assetId: id, in: 0, out: end - start }, start, end });

  function draw(target, type, id, time) {
    if (type === 'layouts') { drawLayout(target, id, frame(), spacing()); return; }
    if (inProjects.has(type)) drawSample(target, type, id, time);
    else drawLook(type, id, time);
    target.getContext('2d').drawImage(shared, 0, 0);
  }

  function drawLook(type, id, time) {
    const scene = { assets, width, height, pictureOf: ({ clip }) => pictures.get(clip.id), sourceTime: () => 0 };
    if (type === 'transitions') {
      const [left, right] = [picture('0', 0, 1), picture('1', 1, 2)];
      paint({ ...scene, position: time, visible: [time < 1 ? left : right], transition: { kind: id, left, right, start: 0.5, end: 1.5, duration: 1 } });
    } else {
      const length = tables[type][id].length ?? 3;
      const look = { track: track(type === 'filters' ? 'filter' : 'effect'), clip: { id: 'look', preset: id, intensity: 1, in: 0, out: length }, start: 0, end: length };
      paint({ ...scene, position: time, visible: [look, picture('0', 0, length)] });
    }
  }

  // The moment that shows a look best while nothing moves.
  const still = (type, id) => type === 'layouts' ? 0 : type === 'moves' ? sampleOf(type, id).best : type === 'texts' ? tables.texts[id].length * 0.7 : type === 'templates' ? Math.min(tables.templates[id].best ?? 2.2, lengthOf(type, id) / 2) : type === 'transitions' ? 0.92 : type === 'filters' ? 0 : tables.effects[id].best ?? (tables.effects[id].length ?? 3) * 0.42;

  function play(target, type, id) {
    const turn = ++moving;
    const from = performance.now();
    const length = lengthOf(type, id);
    const step = (now) => {
      if (turn !== moving || !target.isConnected) return;
      draw(target, type, id, Math.max(0, now - from) / 1000 % length);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function rest(target, type, id) {
    moving++;
    draw(target, type, id, still(type, id));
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
    prepare();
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
      const art = canvas(2 * width, 2 * height);
      art.className = 'look-art';
      art.setAttribute('aria-hidden', 'true');
      whenSeen(art, () => draw(art, type, id, still(type, id)));
      const label = document.createElement('strong');
      label.textContent = name;
      const holdsText = inProjects.has(type);
      const stage = document.createElement('div');
      stage.className = 'card-stage';
      const frame = document.createElement('div');
      frame.className = 'card-frame';
      frame.append(art, stage);
      button.append(holdsText ? frame : art, label);
      button.addEventListener('click', () => apply(type, id));
      button.draggable = !['templates', 'moves', 'layouts'].includes(type);
      button.addEventListener('dragstart', (event) => drag(type, id, event.dataTransfer));
      if (type !== 'filters' && type !== 'layouts') {
        for (const start of ['pointerenter', 'focus']) button.addEventListener(start, () => play(art, type, id));
        for (const stop of ['pointerleave', 'blur', 'dragend']) button.addEventListener(stop, () => rest(art, type, id));
      }
      holder.append(button, star(type, id, holder, filter));
      return { holder, art, id, group, words: `${name} ${group} ${detail}${table[id].count ? ` ${table[id].count} pictures` : ''}`.toLowerCase() };
    });

    repaint = () => { for (const { art, id } of cards) whenSeen(art, () => draw(art, type, id, still(type, id))); };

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
    return [search, jumps, nothing, grid];
  }

  return { show, repaint: () => repaint(), stop: () => { moving++; } };
}

