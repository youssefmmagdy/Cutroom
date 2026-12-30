// The list of suggested zooms for a recording of the screen. Nothing is added before the button is pressed.
import { icon } from './icons.js';
import { fillRange } from './setting-rows.js';
import { zoomLimits } from './zoom-ideas.js';

const clock = (time) => `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0')}`;

export function createZoomPanel({ addressOf, onAdd, onShow }) {
  const box = document.createElement('template');
  box.innerHTML = `<dialog id="zoom-ideas" aria-labelledby="zoom-ideas-title">
    <div class="dialog-heading"><span class="dialog-icon"><i class="dynamic-icon">${icon('sparkles')}</i></span><h2 id="zoom-ideas-title">Suggested zooms</h2>
      <button class="icon-button dialog-close" type="button" data-zoom="close" aria-label="Close"><i class="dynamic-icon">${icon('x')}</i></button></div>
    <p class="dialog-note">Here the pointer stayed at one place. Switch off what you do not want. Each zoom is an ordinary item that you can move or change later.</p>
    <ul class="zoom-list"></ul>
    <label class="zoom-strength"><span>Strength for all</span><input type="range" min="${zoomLimits.least * 100}" max="${zoomLimits.most * 100}" step="5" value="${zoomLimits.usual * 100}"><output></output></label>
    <div class="dialog-actions"><button type="button" class="button secondary" data-zoom="close">Not now</button><button type="button" class="button primary" data-zoom="add"></button></div>
  </dialog>`;
  const dialog = box.content.firstElementChild;
  document.body.append(dialog);
  const [list, range, add] = [dialog.querySelector('ul'), dialog.querySelector('input'), dialog.querySelector('[data-zoom=add]')];
  let ideas = [];
  let entry;
  let video;
  let turn = 0;

  const marked = () => ideas.filter((_, index) => list.children[index].querySelector('input').checked);
  function paint() {
    const count = marked().length;
    add.textContent = count === 1 ? 'Add 1 zoom' : `Add ${count} zooms`;
    add.disabled = !count;
    fillRange(range);
    dialog.querySelector('output').value = `${range.value}%`;
  }

  // The part of the picture that the zoom shows.
  async function draw() {
    const own = ++turn;
    if (!video) return;
    const strength = range.value / 100;
    for (const [index, idea] of ideas.entries()) {
      const moment = idea.source + Math.min(1, (idea.end - idea.start) / 2);
      if (Math.abs(video.currentTime - moment) > 0.02 || video.readyState < 2) {
        await new Promise((resolve) => { video.addEventListener('seeked', resolve, { once: true }); video.addEventListener('error', resolve, { once: true }); setTimeout(resolve, 4000); video.currentTime = moment; });
      }
      if (own !== turn || !video) return;
      const canvas = list.children[index].querySelector('canvas');
      const [w, h] = [video.videoWidth / strength, video.videoHeight / strength];
      const left = Math.min(video.videoWidth - w, Math.max(0, idea.x * video.videoWidth - w / 2));
      const top = Math.min(video.videoHeight - h, Math.max(0, idea.y * video.videoHeight - h / 2));
      canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
      canvas.getContext('2d').drawImage(video, left, top, w, h, 0, 0, canvas.width, canvas.height);
    }
  }

  function open(nextEntry, nextIdeas) {
    [entry, ideas] = [nextEntry, nextIdeas];
    list.replaceChildren(...ideas.map((idea, index) => {
      const item = document.createElement('li');
      item.innerHTML = '<label><input type="checkbox" checked><canvas width="192" height="108"></canvas><span><strong></strong><small></small></span></label><button type="button" class="button secondary">Show</button>';
      item.querySelector('strong').textContent = clock(idea.start);
      item.querySelector('small').textContent = `${(idea.end - idea.start).toFixed(1)} s`;
      item.querySelector('input').setAttribute('aria-label', `Zoom ${index + 1} at ${clock(idea.start)}`);
      item.querySelector('button').addEventListener('click', () => { dialog.close(); onShow(idea.start); });
      return item;
    }));
    video = document.createElement('video');
    Object.assign(video, { muted: true, preload: 'auto', src: addressOf(entry.clip.assetId) });
    paint();
    dialog.showModal();
    draw();
  }

  list.addEventListener('change', paint);
  range.addEventListener('input', paint);
  range.addEventListener('change', draw);
  dialog.addEventListener('click', ({ target }) => {
    const action = target.closest('[data-zoom]')?.dataset.zoom;
    if (action === 'add') onAdd(entry, marked(), range.value / 100);
    if (action) dialog.close();
  });
  dialog.addEventListener('close', () => { turn++; video?.removeAttribute('src'); video?.load(); video = undefined; });
  return { open };
}
