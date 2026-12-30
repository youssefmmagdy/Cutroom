// The two pictures at a cut, large: the last one of the left clip and the first one of the right one. Here a cut is moved picture by
// picture, and played in a loop to judge it.
import { icon } from './icons.js';
import { isFrozen, mediaTime } from './project-model.js';
import { near } from './arrange.js';
import { footageAround } from './trim-tools.js';

const sides = { left: 'Left side', both: 'Both', right: 'Right side' };
const hints = { left: 'Only the left clip gets longer or shorter, and what comes after follows', both: 'The cut moves, and everything else stays where it is', right: 'Only the start of the right clip changes, and what comes after follows' };
const picture = (side) => `<figure data-side="${side}"><div><video playsinline muted preload="auto"></video><img alt=""></div><figcaption><b></b><span></span></figcaption></figure>`;
const page = `<div class="panel-heading"><i class="dynamic-icon">${icon('scissors')}</i><h2>Cut <span id="cut-view-time"></span></h2>
    <button type="button" class="icon-button" id="cut-view-close" aria-label="Close the view of the cut" title="Close (Esc)"><i class="dynamic-icon">${icon('x')}</i></button></div>
  <div class="cut-pictures">${picture('left')}${picture('right')}</div>
  <div class="cut-bar"><div class="cut-sides" role="group" aria-label="What is trimmed">${Object.entries(sides).map(([id, name]) => `<button type="button" data-side="${id}" title="${hints[id]}">${name}</button>`).join('')}</div>
    <div class="cut-steps">${[-10, -1, 0, 1, 10].map((by) => by ? `<button type="button" class="button secondary" data-by="${by}" title="${Math.abs(by)} picture${Math.abs(by) > 1 ? 's' : ''} ${by < 0 ? 'earlier' : 'later'} (${by < 0 ? '←' : '→'}${Math.abs(by) > 1 ? ' with Shift' : ''})">${by < 0 ? '−' : '+'}${Math.abs(by)}</button>`
    : `<button type="button" class="icon-button play-button" id="cut-view-play" aria-label="Play around the cut again and again" title="Play around the cut again and again (Space)"><i class="dynamic-icon when-still">${icon('play')}</i><i class="dynamic-icon when-playing">${icon('pause')}</i></button>`).join('')}</div></div>`;

// `trim(side, pair, frames)` changes the project. `loop(range)` plays a stretch over and over, or stops without one.
export function createCutView({ now, proxy, formatTime, trim, loop, seek }) {
  const around = document.querySelector('.viewer');
  const box = Object.assign(document.createElement('div'), { className: 'cut-view', id: 'cut-view', hidden: true, innerHTML: page });
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'View of the cut');
  around.append(box);
  let pair;
  let side = 'both';
  let playing = false;
  const copies = new Map();

  // The clips of the pair as they are now, or nothing when they no longer touch.
  function entries() {
    if (!pair) return;
    const all = now().allEntries;
    const [left, right] = pair.map((id) => all.find(({ clip }) => clip.id === id));
    return left && right && left.track.id === right.track.id && near(left.end, right.start) ? [left, right] : undefined;
  }

  function showPicture(figure, entry, time) {
    const { assets } = now();
    const asset = assets.get(entry.clip.assetId);
    const video = figure.querySelector('video');
    const image = figure.querySelector('img');
    const still = asset.kind === 'image';
    image.hidden = !still;
    video.hidden = still;
    if (still) { if (image.getAttribute('src') !== asset.preview) image.src = asset.preview; return; }
    const url = copies.get(asset.id) ?? asset.preview;
    figure.wanted = Math.max(0, Math.min(asset.duration - 0.001, time));
    figure.asset = asset;
    if (video.getAttribute('src') !== url) video.src = url;
    else if (video.readyState && !video.seeking) video.currentTime = figure.wanted;
  }
  for (const figure of box.querySelectorAll('figure')) {
    const video = figure.querySelector('video');
    const reach = () => { if (figure.wanted !== undefined && Math.abs(video.currentTime - figure.wanted) > 0.002) video.currentTime = figure.wanted; };
    video.addEventListener('loadedmetadata', reach);
    video.addEventListener('seeked', reach);
    // A file that the window cannot play is shown as a copy that it can.
    video.addEventListener('error', async () => {
      const { asset } = figure;
      if (!asset || box.hidden || copies.has(asset.id)) return;
      copies.set(asset.id, asset.preview);
      try { copies.set(asset.id, await proxy(asset.id)); render(); } catch { /* The times and the loop still work. */ }
    });
  }

  function render() {
    if (box.hidden) return;
    const found = entries();
    if (!found) { close(); return; }
    const [left, right] = found;
    const { assets, rate } = now();
    const room = footageAround(assets, left, right);
    box.querySelector('#cut-view-time').textContent = formatTime(left.end);
    for (const button of box.querySelectorAll('.cut-sides button')) button.setAttribute('aria-pressed', String(button.dataset.side === side));
    for (const [name, entry] of [['left', left], ['right', right]]) {
      const figure = box.querySelector(`figure[data-side=${name}]`);
      const asset = assets.get(entry.clip.assetId);
      figure.classList.toggle('is-trimmed', side === 'both' || side === name);
      figure.querySelector('b').textContent = asset.name;
      // The left clip has pictures left after its end, the right one before its start.
      const more = name === 'left' ? room.left : room.right;
      figure.querySelector('span').textContent = more === Infinity ? 'lasts as long as you like' : more * rate < 0.5 ? `no footage left ${name === 'left' ? 'after this' : 'before this'}` : `${more.toFixed(2)} s more ${name === 'left' ? 'after this' : 'before this'}`;
      const at = name === 'left' ? left.end - 1 / rate : right.start;
      showPicture(figure, entry, isFrozen(entry.clip) ? entry.clip.freeze : mediaTime(entry, Math.max(entry.start, at + 0.0001)));
    }
  }

  function setLoop(value) {
    const found = entries();
    playing = Boolean(value && found);
    box.classList.toggle('is-playing', playing);
    if (!playing) return loop();
    const [left, right] = found;
    loop({ from: Math.max(left.start, left.end - 1.5), to: Math.min(right.end, left.end + 1.5) });
  }
  function open(found) {
    pair = found.map(({ clip }) => clip.id);
    side = 'both';
    box.hidden = false;
    around.classList.add('with-cut');
    seek(found[1].start);
    render();
  }
  function close() {
    if (box.hidden) return;
    if (playing) setLoop(false);
    box.hidden = true;
    around.classList.remove('with-cut');
    pair = undefined;
    for (const video of box.querySelectorAll('video')) { video.removeAttribute('src'); video.load(); }
  }
  function nudge(by) {
    const found = entries();
    if (!found) return close();
    trim(side, found, by);
    render();
    // The loop goes on with the new cut, so the change is seen and heard at once.
    if (playing) setLoop(true);
  }

  box.addEventListener('click', ({ target }) => {
    const { side: wanted, by } = target.closest('button')?.dataset ?? {};
    if (wanted) { side = wanted; render(); }
    if (by) nudge(Number(by));
  });
  box.querySelector('#cut-view-play').addEventListener('click', () => setLoop(!playing));
  box.querySelector('#cut-view-close').addEventListener('click', close);
  const keys = { play: () => setLoop(!playing), stop: () => setLoop(false), 'previous-frame': () => nudge(-1), 'next-frame': () => nudge(1) };
  return {
    open, close, render,
    get opened() { return !box.hidden; },
    get cut() { return entries()?.[0].end; },
    command(name, event) {
      if (box.hidden || !keys[name] && !(event?.shiftKey && /^Arrow(Left|Right)$/.test(event.key))) return false;
      if (event?.shiftKey) nudge(event.key === 'ArrowLeft' ? -10 : 10); else keys[name]();
      return true;
    }
  };
}
