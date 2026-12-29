// The export window, and the list of exports that run while the editing goes on.
import { icon } from './icons.js';
import { chaptersOf } from './chapters.js';
import { goalOf } from './loudness-goals.js';
import { audioStems, canvasSize, evaluate, exportBytes, exportSize, gifShape, longestGif, projectRate } from './project-model.js';

const $ = (id) => document.getElementById(id);
const upright = { size: '1080', quality: 'high', format: 'mp4', loudness: true };
// What each place takes. The frame rate is always the one of the project.
const presets = {
  reels: { ...upright, name: 'Instagram Reels' }, tiktok: { ...upright, name: 'TikTok' }, shorts: { ...upright, name: 'YouTube Shorts' },
  youtube: { ...upright, name: 'YouTube' }
};

const clock = (seconds) => `${Math.floor(seconds / 60)}:${(Math.floor(seconds * 100 + 0.0001) / 100 % 60).toFixed(2).padStart(5, '0')}`;
// Reads 75, 1:15 and 1:02:03.5 as seconds.
export function readClock(text) {
  const parts = String(text).trim().split(':');
  if (parts.length > 3 || !parts.every((part, index) => (index === parts.length - 1 ? /^\d+(?:[.,]\d+)?$/ : /^\d+$/).test(part))) return NaN;
  return parts.reduce((sum, part) => sum * 60 + Number(part.replace(',', '.')), 0);
}
const inWords = (bytes) => bytes >= 995e6 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`;
const timeLeft = (seconds) => seconds < 60 ? 'less than a minute left' : `about ${Math.round(seconds / 60)} min left`;

// `ready` says whether the project can be exported now, and tells the user why when it cannot.
export function createExportPanel({ bridge, message, flash, chime, ready, current }) {
  let scene;
  let sending = false;
  let chapters;
  let list = [];
  const field = (name) => $(`export-${name}`);
  const soundOnly = () => ['wav', 'mp3'].includes(field('format').value);

  function range() {
    const { total, entries, selectedClips, markers, time } = scene;
    const part = field('part').value;
    if (part === 'range') return { from: scene.range.start, to: scene.range.end };
    if (part === 'selected') {
      const chosen = entries.filter(({ clip }) => selectedClips.has(clip.id));
      return { from: Math.min(...chosen.map(({ start }) => start)), to: Math.min(total, Math.max(...chosen.map(({ end }) => end))) };
    }
    if (part === 'marks') return { from: markers.filter((mark) => mark <= time).at(-1) ?? 0, to: markers.find((mark) => mark > time) ?? total };
    return { from: 0, to: total };
  }

  // Typed times may reach over the end; the part then stops there.
  function typedRange() {
    const [from, to] = ['from', 'to'].map((name) => readClock(field(name).value));
    return from >= 0 && to > from && from < scene.total ? { from, to: Math.min(to, scene.total) } : null;
  }

  function paint() {
    const { project, assets, entries, total } = scene;
    const sound = soundOnly();
    for (const row of document.querySelectorAll('.export-picture')) row.hidden = sound;
    field('caption-row').hidden = sound || !project.captions.some((cue) => cue.start < total);
    field('times').hidden = field('part').value === 'all';
    const canvas = canvasSize(project, assets);
    const format = field('format').value;
    const gif = format === 'gif' && gifShape(field('quality').value, canvas);
    for (const name of ['size', 'fps', 'loudness']) if (gif || name === 'loudness') field(name).closest('label').hidden = Boolean(gif);
    const [width, height] = exportSize(canvas, gif ? gif.size : field('size').value);
    const part = field('part').value === 'all' ? { from: 0, to: total } : typedRange();
    const { goal, target } = goalOf(project);
    field('loudness-name').textContent = target === undefined ? 'Keep the loudness, with a limit for the peaks' : `Set the loudness for ${{ social: 'social media', podcast: 'a podcast', tv: 'TV' }[goal]}`;
    field('loudness-row').title = target === undefined ? 'The project has no loudness goal. You choose one in the mixer' : `One steady change of level, aimed at ${target} LUFS. You choose the goal in the mixer`;
    const long = gif && part && part.to - part.from > longestGif + 0.01;
    const details = { width, height, fps: gif ? gif.fps : Number(field('fps').value), quality: field('quality').value, format };
    field('summary').textContent = part ? `${clock(part.to - part.from)} · ${sound ? 'sound only' : `${width} × ${height}`} · about ${inWords(exportBytes({ ...details, seconds: part.to - part.from }))}`
      : `Type two times, such as 0:05 and 0:12.5. The video is ${clock(total)} long.`;
    field('submit').disabled = sending || !part || Boolean(long);
    field('submit-label').textContent = { wav: 'Save WAV', mp3: 'Save MP3', gif: 'Save GIF' }[format] ?? 'Save MP4';
    const footage = entries.map(({ clip }) => assets.get(clip.assetId)).filter((asset) => asset?.width && !asset.missing);
    const largest = footage.reduce((best, asset) => asset.width * asset.height > (best?.width ?? 0) * (best?.height ?? 0) ? asset : best, null);
    const preset = presets[field('preset').value];
    const tall = canvas[1] / canvas[0] > 1.7;
    const notes = [];
    if (gif) notes.push(long ? `A GIF can be ${longestGif} seconds long at most. Choose a part of the video.` : 'A GIF has no sound and only 256 colors. It plays by itself and starts over. Keep it short, because the file grows quickly.');
    if (!sound && largest && width * height > largest.width * largest.height * 1.2) notes.push(`Your largest picture is ${largest.width} × ${largest.height}. This size makes the file bigger, not sharper.`);
    if (!sound && preset && preset !== presets.youtube && !tall) notes.push(`${preset.name} shows upright 9:16 videos. Yours is ${canvas[0]} × ${canvas[1]}. You can change the canvas under the preview.`);
    if (format === 'hevc') notes.push('HEVC files are smaller. Some older computers and websites do not play them.');
    field('note').textContent = notes.join(' ');
    field('note').hidden = !notes.length;
    chapters = sound || gif || !part ? undefined : chaptersOf(project.markers ?? [], part.to, part.from);
    field('chapters').hidden = !chapters?.list.length;
    if (chapters?.list.length) field('chapters').firstElementChild.textContent = chapters.problems[0] ?? `${chapters.list.length} chapters for the description on YouTube.`;
  }

  // `change` can give another scene, such as one with only the selected clips.
  function open(change = (scene) => scene) {
    if (!ready()) return;
    scene = change(current());
    if (!scene.entries.length) return;
    const { project, assets, entries, selectedClips, markers, total } = scene;
    const canvas = canvasSize(project, assets);
    field('name').textContent = scene.title ?? project.name;
    field('preset').value = 'own';
    for (const option of field('size').options) {
      const [width, height] = exportSize(canvas, option.value);
      option.text = `${{ source: 'Canvas', 2160: '4K', 1080: '1080p', 720: '720p' }[option.value]} (${width} × ${height})`;
    }
    field('size').value = 'source';
    field('format').value = 'mp4';
    field('fps').value = projectRate(project, assets);
    const silent = !audioStems(evaluate(project).entries, assets).length;
    for (const option of field('format').options) if (['wav', 'mp3'].includes(option.value)) option.disabled = silent;
    const parts = [...field('part').options];
    parts.find(({ value }) => value === 'selected').disabled = !entries.some(({ clip }) => selectedClips.has(clip.id));
    parts.find(({ value }) => value === 'marks').disabled = !markers.length;
    parts.find(({ value }) => value === 'range').disabled = !scene.range;
    field('part').value = scene.range ? 'range' : 'all';
    const { from, to } = range();
    [field('from').value, field('to').value] = [clock(from), clock(to)];
    field('captions').checked = true;
    paint();
    $('export-dialog').showModal();
    // What the check finds comes a moment later. It never stands in the way of an export.
    field('check').hidden = true;
    const opened = scene;
    opened.check().then(({ problems, tips }) => {
      if (scene !== opened || !problems && !tips) return;
      field('check').firstElementChild.textContent = `The check found ${[problems && `${problems} ${problems === 1 ? 'problem' : 'problems'}`, tips && `${tips} ${tips === 1 ? 'idea' : 'ideas'}`].filter(Boolean).join(' and ')}.`;
      field('check').hidden = false;
    }, () => {});
  }

  function choose(event) {
    const { target } = event;
    if (target === field('preset') && presets[target.value]) {
      const { size, quality, format, loudness } = presets[target.value];
      const { project, assets, entries } = scene;
      const large = Math.min(...canvasSize(project, assets)) >= 2160 && entries.some(({ clip }) => Math.min(assets.get(clip.assetId)?.width ?? 0, assets.get(clip.assetId)?.height ?? 0) >= 2160);
      field('size').value = target.value === 'youtube' && large ? '2160' : size;
      field('quality').value = quality;
      field('format').value = format;
      field('loudness').checked = loudness;
    } else if (['size', 'quality', 'format', 'loudness'].some((name) => target === field(name))) field('preset').value = 'own';
    if (target === field('part') && target.value !== 'typed') {
      const { from, to } = range();
      [field('from').value, field('to').value] = [clock(from), clock(to)];
    }
    if (target === field('from') || target === field('to')) field('part').value = 'typed';
    paint();
  }

  field('check').querySelector('button').addEventListener('click', () => { $('export-dialog').close(); scene.showCheck(); });

  field('chapters').querySelector('button').addEventListener('click', async ({ currentTarget }) => {
    try { await navigator.clipboard.writeText(chapters.text); currentTarget.textContent = 'Copied'; } catch { flash('The chapters could not be copied.', true); }
    setTimeout(() => { currentTarget.textContent = 'Copy them'; }, 1500);
  });

  async function send(event) {
    event.preventDefault();
    const part = field('part').value === 'all' ? undefined : typedRange();
    if (sending || part === null) return;
    sending = true;
    paint();
    try {
      const result = await bridge.export(scene.project, {
        size: field('size').value, fps: Number(field('fps').value), quality: field('quality').value, format: field('format').value,
        captions: field('captions').checked, loudness: field('loudness').checked, range: part
      });
      if (result.canceled) return;
      $('export-dialog').close();
      flash(`Exporting ${result.name}. You can keep editing: the file shows the project as it is now.`);
    } catch (error) { flash(message(error), true); }
    finally { sending = false; paint(); }
  }

  const button = (name, label, work) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'icon-button';
    element.title = label;
    element.setAttribute('aria-label', label);
    element.innerHTML = `<i class="dynamic-icon">${icon(name)}</i>`;
    element.addEventListener('click', work);
    return element;
  };

  function row(item) {
    const element = document.createElement('li');
    element.className = `export-item ${item.state}`;
    const text = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = name.title = item.name;
    const detail = document.createElement('span');
    detail.textContent = { waiting: 'Waiting for the one before it', done: 'Saved', failed: item.error,
      running: `${Math.floor(item.fraction * 100)}%${item.left ? ` · ${timeLeft(item.left)}` : ''}` }[item.state];
    text.append(name, detail);
    if (item.state === 'running') {
      const bar = document.createElement('progress');
      bar.max = 1;
      bar.value = item.fraction;
      bar.setAttribute('aria-label', `Exporting ${item.name}`);
      text.append(bar);
    }
    element.append(text);
    if (item.state === 'done') element.append(button('folder', `Show ${item.name} in its folder`, () => bridge.reveal(item.file)));
    else if (item.state !== 'failed') element.append(button('x', `Stop exporting ${item.name}`, () => bridge.exports('cancel', item.id)));
    return element;
  }

  function show(next) {
    const before = new Map(list.map((item) => [item.id, item.state]));
    list = next;
    for (const item of list) {
      if (before.get(item.id) === item.state || !before.has(item.id) && ['waiting', 'running'].includes(item.state)) continue;
      if (item.state === 'done') { flash(`Saved ${item.name}.`); chime(); }
      if (item.state === 'failed') flash(`${item.name} was not exported. ${item.error}`, true);
    }
    const active = list.filter(({ state }) => ['waiting', 'running'].includes(state));
    const running = active.find(({ state }) => state === 'running');
    $('export-chip').parentElement.hidden = !list.length;
    if (!list.length) toggle(false);
    $('export-chip-label').textContent = active.length ? `Exporting ${Math.floor((running?.fraction ?? 0) * 100)}%${active.length > 1 ? ` (1 of ${active.length})` : ''}`
      : list.at(-1)?.state === 'failed' ? 'Export failed' : 'Export finished';
    $('export-chip').style.setProperty('--done', active.length ? running?.fraction ?? 0 : 1);
    $('export-chip').classList.toggle('failed', !active.length && list.at(-1)?.state === 'failed');
    $('export-clear').hidden = active.length === list.length;
    // The rows stay while only a number changes, so a button is never replaced under the pointer.
    const rows = $('export-items');
    // What is still to do comes first, then the newest file.
    const shown = [...active, ...list.filter((item) => !active.includes(item)).reverse()];
    const shape = shown.map(({ id, state }) => id + state).join();
    if (rows.dataset.shape !== shape) { rows.dataset.shape = shape; rows.replaceChildren(...shown.map(row)); return; }
    shown.forEach((item, index) => {
      if (item.state !== 'running') return;
      const fresh = row(item);
      rows.children[index].querySelector('span').textContent = fresh.querySelector('span').textContent;
      rows.children[index].querySelector('progress').value = item.fraction;
    });
  }

  function toggle(shown) {
    $('export-list').hidden = !shown;
    $('export-chip').setAttribute('aria-expanded', String(shown));
  }

  $('export').addEventListener('click', () => open());
  $('export-form').addEventListener('submit', send);
  $('export-form').addEventListener('input', choose);
  $('export-cancel').addEventListener('click', () => $('export-dialog').close());
  $('export-chip').addEventListener('click', () => toggle($('export-list').hidden));
  $('export-clear').addEventListener('click', () => bridge.exports('clear'));
  document.addEventListener('pointerdown', (event) => { if (!event.target.closest('.export-control')) toggle(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !$('export-list').hidden) { toggle(false); $('export-chip').focus(); } });
  return { open, show, get busy() { return list.some(({ state }) => ['waiting', 'running'].includes(state)); } };
}
