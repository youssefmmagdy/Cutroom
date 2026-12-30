// The export window, and the list of exports that run while the editing goes on.
import { icon } from './icons.js';
import { chaptersOf } from './chapters.js';
import { chapterMarks } from './markers.js';
import { goalOf } from './loudness-goals.js';
import { captionWays, exportKinds, flavorOf, rawBytes } from './export-kinds.js';
import { about, cleanSettings, createPresetStore, fileNames, readyPresets } from './export-presets.js';
import { cleanLimit, readySizes, sizePlan } from './file-size.js';
import { lostParts, untested } from './handover-notes.js';
import { partNames, soundPartOf, soundRows } from './sound-rows.js';
import { audioStems, canvasSize, evaluate, exportBytes, exportSize, gifShape, longestGif, projectRate } from './project-model.js';

const $ = (id) => document.getElementById(id);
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
// `setSoundPart` keeps what a person says about a sound row in the project.
export function createExportPanel({ bridge, message, flash, chime, ready, current, setSoundPart }) {
  const store = createPresetStore(localStorage);
  // The presets that are ticked for several files.
  const ticked = new Set();
  let editing;
  let able;
  let scene;
  let sending = false;
  let touched = false;
  let chapters;
  let list = [];
  const field = (name) => $(`export-${name}`);
  const kind = () => exportKinds[field('format').value];
  const soundOnly = () => Boolean(kind().sound);
  const several = () => ticked.size > 0;
  // The ticked timelines when they are not just the open one. Each becomes a whole video of its own.
  let films = new Set();
  const chosenFilms = () => (scene.timelines ?? []).filter(({ id }) => films.has(id));
  const otherFilms = () => scene.timelines?.length > 1 && !(films.size === 1 && chosenFilms()[0]?.open);
  function paintFilms() {
    field('timelines').hidden = !(scene.timelines?.length > 1);
    field('timelines').replaceChildren(...(scene.timelines ?? []).map(({ id, name, project }) => {
      const label = document.createElement('label');
      const empty = !evaluate(project).duration;
      const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: films.has(id), disabled: empty });
      box.dataset.timeline = id;
      box.addEventListener('change', () => { if (box.checked) films.add(id); else films.delete(id); paint(); });
      label.append(box, Object.assign(document.createElement('span'), { textContent: empty ? `${name} (empty)` : name }));
      return label;
    }));
  }
  const limitNow = () => field('limit').value === 'own' ? cleanLimit(Number(field('limit-own').value.trim().replace(',', '.') || NaN)) : cleanLimit(Number(field('limit').value));
  const large = () => Math.min(...canvasSize(scene.project, scene.assets)) >= 2160 && scene.entries.some(({ clip }) => Math.min(scene.assets.get(clip.assetId)?.width ?? 0, scene.assets.get(clip.assetId)?.height ?? 0) >= 2160);
  // What a preset says, for this project: YouTube takes 4K when there is any.
  const suited = (preset) => preset.id === 'youtube' && large() ? { ...preset, size: '2160' } : preset;

  function settings() {
    const fps = Number(field('fps').value);
    return cleanSettings({ format: field('format').value, flavor: field('flavor').value, size: field('size').value, quality: field('quality').value, limit: limitNow(), captions: field('captions').value,
      loudness: field('loudness').checked, review: field('review').value, ...(fps !== projectRate(scene.project, scene.assets) && { fps }) });
  }
  const showRow = (name, shown) => { field(name).closest('label').hidden = !shown; };
  // The steps of a format, and what can be done with captions in it.
  function fillChoices(flavor = field('flavor').value, captions = field('captions').value) {
    const format = field('format').value;
    const { flavors } = kind();
    if (flavors && field('flavor').dataset.of !== format) {
      field('flavor').replaceChildren(...['proxy', 'lt', '422', 'hq', '4444', 'lb', 'sq', 'prores', 'webm', 'png'].filter((key) => flavors[key]).map((key) => new Option(flavors[key], key)));
      field('flavor').dataset.of = format;
    }
    if (flavors) field('flavor').value = flavorOf(format, flavor);
    const ways = captionWays(format, flavors && field('flavor').value);
    for (const option of field('captions').options) option.hidden = option.disabled = !ways.includes(option.value);
    field('captions').value = ways.includes(captions) ? captions : ways[0] ?? 'burn';
  }
  function apply(preset) {
    const { format, flavor, size, quality, limit, captions, loudness, review, fps } = cleanSettings(preset);
    const option = [...field('format').options].find(({ value }) => value === format);
    field('format').value = option.disabled ? 'mp4' : format;
    field('size').value = size;
    field('quality').value = quality;
    field('loudness').checked = loudness;
    field('review').value = review ?? '';
    field('fps').value = fps ?? projectRate(scene.project, scene.assets);
    field('limit').value = !limit ? '' : readySizes.includes(limit) ? String(limit) : 'own';
    field('limit-own').value = field('limit').value === 'own' ? limit : '';
    fillChoices(flavor, captions);
  }

  function presetOptions(value = field('preset').value) {
    const group = (label, list) => { const element = document.createElement('optgroup'); element.label = label; element.append(...list.map(({ id, name }) => new Option(name, id))); return element; };
    const own = store.list();
    field('preset').replaceChildren(new Option('My own settings', 'own'), group('Ready', Object.entries(readyPresets).map(([id, { name }]) => ({ id, name }))), ...(own.length ? [group('My presets', own)] : []));
    field('preset').value = store.find(value) ? value : 'own';
  }
  function paintPresets() {
    const all = [...Object.keys(readyPresets), ...store.list().map(({ id }) => id)].map((id) => suited(store.find(id)));
    for (const id of ticked) if (!all.some((one) => one.id === id)) ticked.delete(id);
    field('preset-list').replaceChildren(...all.map((preset) => {
      const row = document.createElement('li');
      row.dataset.preset = preset.id;
      const label = document.createElement('label');
      const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: ticked.has(preset.id) });
      box.addEventListener('change', () => { if (box.checked) ticked.add(preset.id); else ticked.delete(preset.id); paint(); });
      const name = editing === preset.id ? Object.assign(document.createElement('input'), { value: preset.name, maxLength: 60 }) : document.createElement('strong');
      if (editing === preset.id) {
        name.setAttribute('aria-label', 'New name');
        let done = false;
        const finish = (keep) => {
          if (done) return;
          done = true;
          editing = undefined;
          try { if (keep && name.value !== preset.name) store.rename(preset.id, name.value); } catch (error) { flash(message(error), true); }
          presetOptions(); paintPresets();
        };
        name.addEventListener('input', (event) => event.stopPropagation());
        name.addEventListener('blur', () => finish(true));
        name.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); finish(true); } else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(false); } });
        requestAnimationFrame(() => { name.focus(); name.select(); });
      } else name.textContent = preset.name;
      const detail = document.createElement('span');
      detail.textContent = about(cleanSettings(preset));
      label.append(box, name, detail);
      row.append(label);
      if (preset.id.startsWith('own-')) row.append(button('save', `Give “${preset.name}” the settings above`, () => { store.change(preset.id, settings()); field('preset').value = preset.id; paintPresets(); flash(`Changed “${preset.name}”.`); }),
        button('edit', `Rename “${preset.name}”`, () => { editing = preset.id; paintPresets(); }), button('trash', `Remove “${preset.name}”`, () => { store.remove(preset.id); presetOptions(); paintPresets(); paint(); }));
      return row;
    }));
  }
  function savePreset() {
    try {
      const id = store.save(field('preset-name').value, settings());
      field('preset-name').value = '';
      presetOptions(id);
      paintPresets();
      flash(`Saved the preset “${store.find(id).name}”.`);
    } catch (error) { flash(message(error), true); }
  }

  // The rows of a project with their part, for the separate sounds.
  function paintSounds() {
    const rows = soundRows(scene.project, scene.assets);
    const heading = document.createElement('p');
    heading.className = 'setting-note';
    heading.textContent = 'Three files of the same length. Is every row in the right one?';
    field('sounds').replaceChildren(heading, ...rows.map((track) => {
      const label = document.createElement('label');
      const select = document.createElement('select');
      select.dataset.row = track.id;
      select.append(...Object.entries(partNames).map(([value, name]) => new Option(name, value)));
      select.value = soundPartOf(track, scene.assets);
      select.addEventListener('change', () => {
        setSoundPart(track.id, select.value);
        scene.project = { ...scene.project, tracks: scene.project.tracks.map((one) => one.id === track.id ? { ...one, soundPart: select.value } : one) };
      });
      const name = document.createElement('span');
      name.textContent = track.name;
      label.append(name, select);
      return label;
    }));
  }
  function mediaBytes() {
    const used = new Set(scene.entries.filter(({ clip }) => !clip.off).map(({ clip }) => clip.assetId));
    return [...used].reduce((sum, id) => sum + (able?.sizes?.[id] ?? 0), 0);
  }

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

  // How large a file becomes. `plan` is there when it has a limit.
  function weigh({ format, flavor, size, quality, limit, fps }, seconds, canvas, project) {
    const gif = format === 'gif' && gifShape(quality, canvas);
    const [width, height] = exportSize(canvas, gif ? gif.size : format === 'review' ? '720' : size);
    const details = { width, height, fps: gif ? gif.fps : fps ?? projectRate(project, scene.assets), quality: format === 'review' ? 'small' : quality, format, flavor, seconds };
    if (exportKinds[format].handover) return { width, height, bytes: 0 };
    if (exportKinds[format].raw) return { width, height, bytes: rawBytes(details) };
    if (format === 'parts') return { width, height, bytes: 3 * exportBytes({ ...details, format: 'wav' }) };
    const bytes = exportBytes(details) * (format === 'av1' ? 0.55 : 1);
    if (!limit || format !== 'mp4') return { width, height, bytes, gif };
    const plan = sizePlan({ canvas, size, fps: details.fps, seconds, limit });
    return { width: plan.width, height: plan.height, bytes: Math.min(limit * 1e6, seconds * (plan.bitrate + plan.audio) / 8), plan };
  }

  function paint() {
    const { project, assets, entries, total } = scene;
    const now = settings();
    const { format } = now;
    const { raw, handover, button: made } = kind();
    const sound = soundOnly();
    const many = several();
    const canvas = canvasSize(project, assets);
    const part = field('part').value === 'all' ? { from: 0, to: total } : typedRange();
    const seconds = part ? part.to - part.from : 0;
    const typed = field('limit').value === 'own';
    const wrongLimit = !many && format === 'mp4' && typed && !limitNow();
    const { width, height, bytes, gif, plan } = weigh(now, seconds, canvas, project);
    const film = !sound && !handover && format !== 'gif';
    for (const row of document.querySelectorAll('.export-one')) row.hidden = many;
    showRow('preset', !many);
    if (!many) {
      showRow('flavor', Boolean(kind().flavors));
      field('flavor-name').textContent = format === 'clear' ? 'File' : 'Kind';
      showRow('size', film && format !== 'review');
      showRow('quality', format === 'gif' || ['mp4', 'hevc', 'av1'].includes(format) && !(limitNow() && format === 'mp4'));
      showRow('limit', format === 'mp4');
      showRow('captions', (film || format === 'gif') && project.captions.some((cue) => !cue.off && cue.start < total));
      showRow('review', format === 'review');
      showRow('fps', film);
    }
    field('limit-own').hidden = !typed;
    showRow('part', !handover || many);
    field('times').hidden = field('part').value === 'all' || handover && !many;
    field('sounds').hidden = many || format !== 'parts';
    field('handover').hidden = many || !handover;
    field('loudness-row').hidden = many || format === 'gif' || handover;
    field('more').hidden = many || format === 'gif' || handover;
    const { goal, target } = goalOf(project);
    field('loudness-name').textContent = target === undefined ? 'Keep the loudness, with a limit for the peaks' : `Set the loudness for ${{ social: 'social media', podcast: 'a podcast', tv: 'TV' }[goal]}`;
    field('loudness-row').title = target === undefined ? 'The project has no loudness goal. You choose one in the mixer' : `One steady change of level, aimed at ${target} LUFS. You choose the goal in the mixer`;
    const long = !many && gif && part && seconds > longestGif + 0.01;
    const notes = [];
    if (many) {
      const all = [...ticked].map((id) => suited(store.find(id)));
      const each = part ? all.map((one) => weigh(cleanSettings(one), seconds, canvas, project)) : [];
      field('summary').textContent = part ? `${all.length} ${all.length === 1 ? 'file' : 'files'} · ${clock(seconds)} · about ${inWords(each.reduce((sum, one) => sum + one.bytes, 0))} together` : 'Type two times, such as 0:05 and 0:12.5.';
      notes.push('The ticked presets count now, not the settings above. The files go into one folder and are made one after another.');
      each.forEach((one, index) => { if (one.plan) notes.push(...limitNotes(one.plan, all[index].limit, `“${all[index].name}”: `)); });
      field('submit').disabled = sending || !part || each.some(({ plan }) => plan && !plan.possible);
      field('submit-label').textContent = all.length === 1 ? 'Save 1 file' : `Save ${all.length} files`;
    } else {
      field('summary').textContent = handover ? `${clock(total)} · ${field('media').checked ? `about ${inWords(mediaBytes())} of media` : 'without the media'}` : !part ? `Type two times, such as 0:05 and 0:12.5. The video is ${clock(total)} long.`
        : `${clock(seconds)} · ${sound ? 'sound only' : `${width} × ${height}`} · ${plan && bytes > now.limit * 0.9e6 ? `at most ${now.limit} MB` : `about ${inWords(bytes)}`}`;
      field('submit').disabled = sending || !handover && !part || Boolean(long) || wrongLimit || Boolean(plan && !plan.possible) || !sound && !handover && !entries.length;
      field('submit-label').textContent = `Save ${format === 'clear' && now.flavor !== 'prores' ? { webm: 'WebM', png: 'pictures' }[now.flavor] : made}`;
    }
    const footage = entries.map(({ clip }) => assets.get(clip.assetId)).filter((asset) => asset?.width && !asset.missing);
    const largest = footage.reduce((best, asset) => asset.width * asset.height > (best?.width ?? 0) * (best?.height ?? 0) ? asset : best, null);
    const preset = readyPresets[field('preset').value];
    if (!many) {
      if (gif) notes.push(long ? `A GIF can be ${longestGif} seconds long at most. Choose a part of the video.` : 'A GIF has no sound and only 256 colors. It plays by itself and starts over. Keep it short, because the file grows quickly.');
      if (wrongLimit) notes.push('Type the largest size in MB, such as 20.');
      if (plan) notes.push(...limitNotes(plan, now.limit));
      if (film && largest && width * height > largest.width * largest.height * 1.2) notes.push(`Your largest picture is ${largest.width} × ${largest.height}. This size makes the file bigger, not sharper.`);
      if (film && preset?.upright && canvas[1] / canvas[0] <= 1.7) notes.push(`${preset.name} shows upright 9:16 videos. Yours is ${canvas[0]} × ${canvas[1]}. You can change the canvas under the preview.`);
      if (format === 'hevc') notes.push('HEVC files are smaller. Some older computers and websites do not play them.');
      if (format === 'av1') notes.push('AV1 files are the smallest. Phones and computers from before about 2021 often do not play them.');
      if (format === 'review') notes.push('A small file with the time code, the name of the project, the date and your text over the picture. The project stays as it is.');
      if (raw && format !== 'clear') notes.push('A large file with nearly the whole quality, for more work in another program. Most phones and websites do not play it.');
      if (format === 'clear') notes.push('The background of the project is left out. Everything without a picture stays see-through.');
      if (field('captions').value === 'track' && !field('captions').closest('label').hidden) notes.push('The player shows the captions when they are switched on there. Many apps for short videos leave such a track out.');
    }
    field('note').textContent = notes.join(' ');
    field('note').hidden = !notes.length;
    if (!many && handover) {
      const lost = lostParts(project, assets, format);
      field('lost').textContent = `${lost.length ? `This does not come along: ${lost.join('; ')}. A text file beside it says so too.` : 'Everything on this timeline comes along.'} ${untested}`;
      field('media-name').textContent = `Copy the used files into the folder (${inWords(mediaBytes())})`;
    }
    if (otherFilms()) {
      const wanted = many ? [...ticked].map((id) => cleanSettings(suited(store.find(id)))) : [now];
      const each = chosenFilms().flatMap(({ project: film }) => wanted.map((one) => weigh(one, evaluate(film).duration, canvasSize(film, assets), film)));
      showRow('part', false);
      field('times').hidden = field('sounds').hidden = true;
      field('summary').textContent = each.length ? `${each.length} ${each.length === 1 ? 'file' : 'files'}${handover ? '' : ` · about ${inWords(each.reduce((sum, one) => sum + one.bytes, 0))} together`}` : 'Tick at least one timeline.';
      field('note').textContent = 'Each ticked timeline becomes a whole video of its own, named after it.';
      field('note').hidden = false;
      field('submit').disabled = sending || !each.length || wrongLimit || each.some((one) => one.plan && !one.plan.possible);
      field('submit-label').textContent = each.length === 1 ? 'Save 1 file' : `Save ${each.length} files`;
    }
    chapters = otherFilms() || many || sound || handover || gif || !part ? undefined : chaptersOf(chapterMarks(project), part.to, part.from);
    field('chapters').hidden = !chapters?.list.length;
    if (chapters?.list.length) field('chapters').firstElementChild.textContent = chapters.problems[0] ?? `${chapters.list.length} chapters for the description on YouTube.`;
  }
  function limitNotes(plan, limit, before = '') {
    if (!plan.possible) return [`${before}This is too long for ${limit} MB. Choose a larger size or a shorter part.`];
    return [...(plan.lowered ? [`${before}The picture becomes ${plan.width} × ${plan.height} instead of ${plan.wanted.join(' × ')}, so it ${plan.tight ? 'fits into' : 'stays clear within'} ${limit} MB.`] : []),
      ...(plan.tight ? [`${before}It will look rough. A larger file or a shorter part helps.`] : [])];
  }

  // `change` can give another scene, such as one with only the selected clips.
  function open(change = (scene) => scene) {
    if (!ready()) return;
    scene = change(current());
    if (!scene.entries.length) return;
    const { project, assets, entries, selectedClips, markers, total } = scene;
    const canvas = canvasSize(project, assets);
    field('name').textContent = scene.title ?? project.name;
    ticked.clear();
    films = new Set((scene.timelines ?? []).filter(({ open }) => open).map(({ id }) => id));
    paintFilms();
    editing = undefined;
    for (const option of field('size').options) {
      const [width, height] = exportSize(canvas, option.value);
      option.text = `${{ source: 'Canvas', 2160: '4K', 1080: '1080p', 720: '720p' }[option.value]} (${width} × ${height})`;
    }
    const silent = !audioStems(evaluate(project).entries, assets).length;
    for (const option of field('format').options) if (exportKinds[option.value].sound) option.disabled = silent;
    const { last } = store;
    presetOptions(last?.preset);
    apply(last ?? {});
    if (field('preset').value !== 'own') apply(suited(store.find(field('preset').value)));
    paintPresets();
    paintSounds();
    field('presets').open = field('more').open = false;
    const parts = [...field('part').options];
    parts.find(({ value }) => value === 'selected').disabled = !entries.some(({ clip }) => selectedClips.has(clip.id));
    parts.find(({ value }) => value === 'marks').disabled = !markers.length;
    parts.find(({ value }) => value === 'range').disabled = !scene.range;
    field('part').value = scene.range ? 'range' : 'all';
    const { from, to } = range();
    [field('from').value, field('to').value] = [clock(from), clock(to)];
    paint();
    $('export-dialog').showModal();
    // What this computer can do and how large the files are comes a moment later.
    bridge.exportAbilities(project).then((news) => {
      able = news;
      const option = [...field('format').options].find(({ value }) => value === 'av1');
      option.hidden = option.disabled = !news.av1;
      if (scene !== opening) return;
      if (news.av1 && last?.format === 'av1' && field('format').value === 'mp4' && !touched) apply(last);
      paint();
    }, () => {});
    const opening = scene;
    touched = false;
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
    touched = true;
    if (target.closest('#export-presets, #export-sounds, #export-timelines')) return;
    if (target === field('preset')) { if (store.find(target.value)) apply(suited(store.find(target.value))); }
    else if (['size', 'quality', 'format', 'flavor', 'loudness', 'limit', 'limit-own', 'captions', 'review', 'fps'].some((name) => target === field(name))) field('preset').value = 'own';
    if (target === field('format') || target === field('flavor')) fillChoices();
    if (target === field('limit') && target.value === 'own') { field('limit-own').hidden = false; field('limit-own').focus(); }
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
    const { handover } = kind();
    const part = otherFilms() || field('part').value === 'all' || handover && !several() ? undefined : typedRange();
    // The Enter key sends the form too, even when the button is grey.
    if (sending || part === null || field('submit').disabled) return;
    const now = settings();
    const optionsOf = (chosen) => ({ ...chosen, fps: chosen.fps ?? projectRate(scene.project, scene.assets), range: part });
    sending = true;
    paint();
    try {
      let result;
      if (otherFilms()) {
        const chosen = several() ? [...ticked].map((id) => suited(store.find(id))) : [undefined];
        const wanted = chosenFilms().flatMap(({ name, project }) => fileNames(`${scene.project.name} - ${name}`, chosen.map((preset) => preset ?? {})).map((full, index) => ({ project,
          name: chosen[index] ? full : `${scene.project.name} - ${name}`, options: { ...(chosen[index] ? cleanSettings(chosen[index]) : now), fps: (chosen[index] ? cleanSettings(chosen[index]) : now).fps ?? projectRate(project, scene.assets), ...(handover && !several() && { media: field('media').checked, compare: field('compare').checked }) } })));
        result = await bridge.exportSeveral(scene.project, wanted);
      } else if (several()) {
        const chosen = [...ticked].map((id) => suited(store.find(id)));
        const names = fileNames(scene.project.name, chosen);
        result = await bridge.exportSeveral(scene.project, chosen.map((preset, index) => ({ name: names[index], options: optionsOf(cleanSettings(preset)) })));
      } else {
        result = await bridge.export(scene.project, { ...optionsOf(now), ...(handover && { media: field('media').checked, compare: field('compare').checked }) });
        if (!result.canceled) store.last = { ...now, preset: field('preset').value };
      }
      if (result.canceled) return;
      $('export-dialog').close();
      flash(result.count ? `Exporting ${result.count} files. You can keep editing: they show the project as it is now.` : `Exporting ${result.name}. You can keep editing: the file shows the project as it is now.`);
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
  $('export-preset-save').addEventListener('click', savePreset);
  $('export-preset-name').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); savePreset(); } });
  $('export-cancel').addEventListener('click', () => $('export-dialog').close());
  $('export-chip').addEventListener('click', () => toggle($('export-list').hidden));
  $('export-clear').addEventListener('click', () => bridge.exports('clear'));
  document.addEventListener('pointerdown', (event) => { if (!event.target.closest('.export-control')) toggle(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !$('export-list').hidden) { toggle(false); $('export-chip').focus(); } });
  return { open, show, get busy() { return list.some(({ state }) => ['waiting', 'running'].includes(state)); } };
}
