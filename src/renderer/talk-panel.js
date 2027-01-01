// Speech tools: the words of the video as text. Pieces are chosen in the text or found by themselves, and nothing goes
// before a person presses Cut.
import { joined, pausesIn } from './cuts.js';
import { speechOnTimeline } from './sound-mix.js';
import { audible, fillersIn, groupsOf, loudnessOf, paragraphs, pieceAround, repeatsIn, talks as talksUsually, textOf, timelineWords, unheard, wordless } from './transcript.js';
import { elapsedAt, sourceAfter } from './project-model.js';

const $ = (id) => document.getElementById(id);
const settingsKey = 'talk-settings';
const inSeconds = (seconds) => `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
const inMinutes = (seconds) => seconds < 90 ? `${Math.max(5, Math.ceil(seconds / 5) * 5)} s` : `${Math.round(seconds / 60)} min`;
const many = (count, one, more = `${one}s`) => `${count} ${count === 1 ? one : more}`;
const kinds = {
  pauses: ['Pauses', 'Silence that is longer than the time below'],
  fillers: ['Filler words', 'Um, uh, äh, امم and the like'],
  maybe: ['Empty words', 'Words like “you know” or “يعني” where they stand apart. Look at them before you cut'],
  repeats: ['Repeats', 'Earlier tries of a sentence that is said again. The last try stays'],
  sounds: ['Other sounds', 'Short sounds without a word: an um, a breath, a cough. Listen to them before you cut']
};

export function createTalkPanel({ bridge, now, cut, seek, flash, message, peaksOf, shade, makeVideo }) {
  const root = $('talk-tools');
  const page = $('talk-text');
  let open = false;
  let generation = 0;
  const transcripts = new Map();
  const runs = new Map();
  const talks = new Map();
  let language = 'auto';
  let entries = [];
  let regions = [];
  let tokens = [];
  let pauses = [];
  let found = {};
  let signature;
  let listening;
  let asking = 0;
  // What will be cut: names of words, sounds and pauses. They stay right while other parts of the video change.
  let marked = new Set();
  const spans = new Map();
  let current;

  const settings = { least: 0.7, keep: 0.35, relative: 20 };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(settingsKey))); } catch { /* The usual ones. */ }
  $('talk-least').value = settings.least;
  $('talk-keep').value = settings.keep;
  $('talk-relative').value = settings.relative;

  const sources = () => {
    const { allEntries, assets } = now();
    return [...new Set(audible(allEntries, assets).map(({ clip }) => clip.assetId))].map((id) => assets.get(id)).filter(({ id, soundKey }) => !soundKey && !id.startsWith('sound-'));
  };
  const talking = (asset, list) => talks.get(asset.id) ?? talksUsually(asset, list);

  const nameOf = (token) => `${token.clip}:${token.sound ? `s${Math.round(token.at * 100)}` : token.index}`;

  const median = (values) => {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };
  const peakAt = (time) => {
    const entry = entries.find((item) => time >= item.start - 0.01 && time < item.end);
    if (!entry) return 0;
    const peaks = peaksOf(entry.clip.assetId);
    if (!peaks?.length) return 255;
    const source = sourceAfter(entry.clip, time - entry.start);
    return peaks[Math.max(0, Math.min(peaks.length - 1, Math.floor(source * 100)))] ?? 0;
  };
  const relativeToSpeech = (pause) => {
    if (!settings.relative) return true;
    const speaking = [];
    for (const entry of entries) {
      for (const run of runs.get(entry.clip.assetId) ?? []) {
        const from = entry.start + elapsedAt(entry.clip, Math.max(run.start, entry.clip.in));
        const to = entry.start + elapsedAt(entry.clip, Math.min(run.end, entry.clip.out));
        for (let time = from; time <= to; time += 0.1) speaking.push(peakAt(time));
      }
    }
    const speech = median(speaking);
    if (!speech) return true;
    let quiet = 0;
    let count = 0;
    for (let time = pause.start; time <= pause.end; time += 0.05) { quiet += peakAt(time); count++; }
    return !count || quiet / count <= speech * settings.relative / 100;
  };

  function read() {
    const { allEntries, assets } = now();
    const list = sources();
    const chosen = new Set(list.filter((asset) => talking(asset, list)).map(({ id }) => id));
    entries = audible(allEntries, assets).filter(({ clip }) => chosen.has(clip.assetId));
    const words = timelineWords(entries, transcripts);
    const speech = joined(speechOnTimeline(entries, runs), 0.001);
    regions = joined(entries, 0.05);
    const sounds = transcripts.size ? wordless(speech, words, joined(entries.filter(({ clip }) => transcripts.has(clip.assetId)), 0.05)).map(({ start, end }) => {
      const home = entries.find((entry) => start >= entry.start - 0.01 && start < entry.end);
      return { text: '•', sound: true, start, end, clip: home?.clip.id, at: start - (home?.start ?? 0) };
    }) : [];
    tokens = [...words, ...sounds].sort((a, b) => a.start - b.start);
    for (const token of tokens) token.name = nameOf(token);
    // Sound that was not read yet is no pause, and without a voice there is nothing to shorten.
    const read = joined(entries.filter(({ clip }) => runs.get(clip.assetId)), 0.05);
    pauses = (speech.length ? pausesIn(speech, read, settings) : []).map((pause) => ({ ...pause, name: `pause:${pause.from.toFixed(2)}` }))
      .filter(relativeToSpeech);
    // The searches only look at words.
    const names = (list) => list.flatMap(({ first, last }) => words.slice(first, last + 1).map(nameOf));
    const fillers = fillersIn(words);
    const repeats = repeatsIn(words);
    found = { pauses: { names: pauses.filter(({ quiet }) => quiet <= 4).map(({ name }) => name), count: pauses.filter(({ quiet }) => quiet <= 4).length },
      fillers: { names: names(fillers.filter(({ sure }) => sure)), count: fillers.filter(({ sure }) => sure).length }, maybe: { names: names(fillers.filter(({ sure }) => !sure)), count: fillers.filter(({ sure }) => !sure).length },
      repeats: { names: names(repeats), count: repeats.length }, sounds: { names: sounds.map(nameOf), count: sounds.length } };
    const here = new Set([...tokens.map(({ name }) => name), ...pauses.map(({ name }) => name)]);
    marked = new Set([...marked].filter((name) => here.has(name)));
  }

  // The pieces of time that the marks stand for.
  function pieces() {
    const { total: duration } = now();
    const chosen = tokens.flatMap(({ name }, index) => marked.has(name) ? index : []);
    const loud = loudnessOf(entries, peaksOf);
    return [...pauses.filter(({ name }) => marked.has(name)), ...groupsOf(chosen).map(({ first, last }) => pieceAround(tokens, first, last, { loud, regions, duration, keep: settings.keep }))];
  }

  function paintMarks() {
    for (const [name, span] of spans) span.classList.toggle('goes', marked.has(name));
    for (const button of $('talk-found').children) {
      const { names } = found[button.dataset.kind];
      button.setAttribute('aria-pressed', String(names.length > 0 && names.every((name) => marked.has(name))));
    }
    const list = joined(pieces());
    const seconds = list.reduce((sum, { start, end }) => sum + end - start, 0);
    $('talk-foot').hidden = !list.length;
    $('talk-sum').textContent = list.length ? `${many(list.length, 'piece')} · ${inSeconds(seconds)} shorter` : '';
    shade(open ? list : []);
  }

  const reading = () => entries.some(({ clip }) => !runs.has(clip.assetId));

  function paintFound() {
    $('talk-found').replaceChildren(...Object.entries(kinds).flatMap(([kind, [name, detail]]) => {
      if (kind !== 'pauses' && !tokens.length) return [];
      const { count } = found[kind];
      if (!count && kind !== 'pauses' && kind !== 'fillers' && kind !== 'repeats') return [];
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.kind = kind;
      const wait = kind === 'pauses' && !count && reading();
      button.title = wait ? 'Cutroom is reading the sound' : detail;
      button.disabled = !count;
      const number = document.createElement('b');
      number.textContent = wait ? '…' : count;
      button.append(name, number);
      return [button];
    }));
  }

  function chip(classes, text, title) {
    const element = document.createElement('span');
    element.className = classes;
    element.textContent = text;
    element.title = title;
    return element;
  }

  function paintText() {
    spans.clear();
    current = undefined;
    const quiet = [...pauses];
    // Every pause stands after the word it follows.
    const after = (time) => { const list = []; while (quiet.length && quiet[0].from <= time + 0.02) { const pause = quiet.shift(); const span = chip('pause', inSeconds(pause.quiet), 'A pause. Click it to cut it, or to keep it'); span.dataset.name = pause.name; spans.set(pause.name, span); list.push(span, ' '); } return list; };
    if (!tokens.length) { page.replaceChildren(...after(Infinity)); return; }
    page.replaceChildren(...paragraphs(tokens).map(({ first, last }) => {
      const block = document.createElement('p');
      block.dir = 'auto';
      block.append(...(first ? [] : after(tokens[0].start - 0.03)));
      for (let index = first; index <= last; index++) {
        const token = tokens[index];
        const span = token.sound ? chip('sound', '•', 'A sound without a word. Click it to hear it') : document.createElement('span');
        if (!token.sound) span.textContent = token.text;
        span.dataset.name = token.name;
        span.dataset.at = index;
        spans.set(token.name, span);
        block.append(span, ' ', ...after(tokens[index + 1] ? tokens[index + 1].start - 0.03 : Infinity));
      }
      return block;
    }));
  }

  function paint() {
    const { allEntries, assets, total } = now();
    const list = sources();
    const files = list.filter((asset) => talking(asset, list));
    $('talk-empty').hidden = list.length > 0;
    $('talk-work').hidden = !list.length;
    $('talk-who').hidden = list.length < 2;
    $('talk-who-list').replaceChildren(...list.length < 2 ? [] : list.map((asset) => {
      const label = document.createElement('label');
      label.className = 'check-setting';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = talking(asset, list);
      box.addEventListener('change', () => { talks.set(asset.id, box.checked); update(true); listenForPauses(); });
      const name = document.createElement('span');
      name.textContent = asset.name;
      label.append(box, name);
      return label;
    }));
    const parts = unheard(entries, transcripts, assets);
    const missing = parts.reduce((sum, { from, to }) => sum + to - from, 0);
    $('talk-listen').hidden = !parts.length || Boolean(listening);
    $('talk-language').disabled = Boolean(listening);
    $('talk-listen').textContent = tokens.length ? 'Listen to the rest' : 'Write down what is said';
    $('talk-listen-note').textContent = missing && !listening ? `Everything stays on this computer. It takes about ${inMinutes(missing * 1.3)}, once for each video.` : '';
    if (!listening) $('talk-progress-text').textContent = '';
    page.hidden = !tokens.length && !pauses.length;
    $('talk-search').hidden = !tokens.length;
    $('talk-none').hidden = Boolean(parts.length || tokens.length || !files.length || !total || !allEntries.length);
    const text = JSON.stringify([tokens.map(({ name, start }) => [name, Math.round(start * 100)]), pauses.map(({ name, quiet }) => [name, quiet]), reading()]);
    if (text !== signature) { signature = text; paintFound(); keepSelection(paintText); }
    paintMarks();
    search();
    showTime();
  }

  function update(force) {
    if (!open && !force) return;
    if (force) signature = undefined;
    read();
    if (open) paint();
  }

  // Pauses come from the sound alone, so they are there without any wait for the words.
  async function listenForPauses() {
    const turn = ++asking;
    const { assets } = now();
    const list = sources();
    const wanted = list.filter((asset) => talking(asset, list));
    const known = await bridge.words(wanted.map(({ id }) => id), language).catch(() => []);
    if (turn !== asking) return;
    for (const [id, transcript] of known) transcripts.set(id, transcript);
    update();
    for (const { id } of wanted) {
      if (runs.has(id)) continue;
      try {
        const speech = await bridge.speech(id);
        if (turn !== asking) return;
        if (assets.get(id)) runs.set(id, speech);
      } catch {
        if (turn !== asking) return;
        runs.set(id, null);
        $('talk-problem').textContent = `The sound of ${assets.get(id)?.name ?? 'one file'} could not be read, so its pauses are not shown.`;
      }
      update();
    }
  }

  // With `only`, one file is heard instead of everything where somebody speaks.
  async function listen(only) {
    const { assets } = now();
    const parts = unheard(only ? entries.filter(({ clip }) => clip.assetId === only) : entries, transcripts, assets);
    if (!parts.length || listening) return;
    const turn = generation;
    listening = { started: Date.now() };
    $('talk-problem').textContent = '';
    paint();
    $('talk-progress-row').hidden = false;
    showProgress({ fraction: 0, phase: 'audio' });
    try {
      const result = await bridge.hear(parts, language);
      if (turn !== generation) return;
      for (const [id, transcript] of result.heard ?? []) transcripts.set(id, transcript);
      if (result.heard && !result.heard.some(([, { words }]) => words.length)) $('talk-problem').textContent = 'No words were heard in this video.';
    } catch (error) { if (turn === generation) $('talk-problem').textContent = message(error); }
    finally {
      listening = undefined;
      $('talk-progress-row').hidden = true;
      update(true);
    }
  }

  function showProgress({ fraction, phase }) {
    if (!listening) return;
    $('talk-progress').value = fraction;
    const passed = (Date.now() - listening.started) / 1000;
    const left = fraction > 0.2 && passed > 4 ? passed / fraction * (1 - fraction) : undefined;
    $('talk-progress-text').textContent = phase === 'audio' ? 'Preparing the sound…' : `Listening… ${Math.floor(fraction * 100)}%${left === undefined ? '' : `, about ${inMinutes(left)} left`}`;
  }

  function toggle(names) {
    const all = names.every((name) => marked.has(name));
    for (const name of names) if (all) marked.delete(name); else marked.add(name);
    paintMarks();
  }

  // The words that are selected in the text, as a range of tokens.
  function selection() {
    const chosen = getSelection();
    if (!chosen.rangeCount || chosen.isCollapsed) return undefined;
    const range = chosen.getRangeAt(0);
    if (!page.contains(range.commonAncestorContainer)) return undefined;
    let [first, last] = [];
    for (const span of page.querySelectorAll('[data-at]')) {
      if (!range.intersectsNode(span)) continue;
      // A selection that only touches the edge of a word leaves it out.
      const words = document.createRange();
      words.selectNodeContents(span);
      if (range.compareBoundaryPoints(Range.END_TO_START, words) >= 0 || range.compareBoundaryPoints(Range.START_TO_END, words) <= 0) continue;
      first ??= Number(span.dataset.at);
      last = Number(span.dataset.at);
    }
    return first === undefined ? undefined : { first, last };
  }

  // Words that somebody selected stay selected when the text is written again.
  function keepSelection(work) {
    const chosen = open && selection();
    const names = chosen && [chosen.first, chosen.last].map((index) => page.querySelector(`[data-at="${index}"]`).dataset.name);
    work();
    const [first, last] = names ? names.map((name) => spans.get(name)) : [];
    if (first && last) getSelection().setBaseAndExtent(first.firstChild, 0, last.firstChild, last.textContent.length);
    paintSelection();
  }

  function paintSelection() {
    const chosen = open && selection();
    $('talk-chosen').hidden = !chosen;
    if (!chosen) return;
    const { first, last } = chosen;
    const count = tokens.slice(first, last + 1).filter(({ sound }) => !sound).length;
    // A cut also takes the quiet beside the words, up to a breath.
    const piece = pieceOf(chosen);
    const [spoken, whole] = [tokens[last].end - tokens[first].start, piece.end - piece.start].map(inSeconds);
    $('talk-chosen-text').textContent = `${many(count, 'word')} · ${spoken}${piece.end - piece.start > tokens[last].end - tokens[first].start + 0.15 && spoken !== whole ? `, ${whole} with the pause` : ''}`;
  }

  const pieceOf = ({ first, last }) => pieceAround(tokens, first, last, { loud: loudnessOf(entries, peaksOf), regions, duration: now().total, keep: settings.keep });
  const through = () => new Set(entries.map(({ clip }) => clip.id));

  function run(ranges, done) {
    const locked = cut(ranges, through());
    if (!locked) return;
    marked.clear();
    getSelection().removeAllRanges();
    update(true);
    flash(locked.length ? `${done} Locked rows stayed as they were: ${locked.join(', ')}.` : done);
  }

  const chosenActions = {
    cut(range) {
      const piece = pieceOf(range);
      run([piece], `Cut ${inSeconds(piece.end - piece.start)}. Ctrl+Z brings it back.`);
    },
    keep(range) {
      const { first, last } = range;
      const { total: duration } = now();
      const [start, end] = [Math.max(0, tokens[first].start - 0.12), Math.min(duration, tokens[last].end + 0.2)];
      run([{ start: 0, end: start }, { start: end, end: duration }], `Kept ${inSeconds(end - start)}. Ctrl+Z brings the rest back.`);
    },
    video({ first, last }, words) {
      const said = tokens.slice(first, last + 1).filter(({ sound }) => !sound);
      makeVideo({ start: Math.max(0, tokens[first].start - 0.12), end: Math.min(now().total, tokens[last].end + 0.3) }, through(), textOf(said, 0, 7).replace(/[\s,;:.،؛]+$/u, '') || 'New video', words);
    },
    // Upright and with captions from the words that were heard.
    short(range) { chosenActions.video(range, transcripts); },
    copy({ first, last }) {
      navigator.clipboard.writeText(tokens.slice(first, last + 1).filter(({ sound }) => !sound).map(({ text }) => text).join(' ')).then(() => flash('Copied the text.'), () => flash('The text could not be copied.', true));
    }
  };

  // Marks every place with the text that is searched, and goes to the first one.
  let hits = [];
  function search(go) {
    const wanted = $('talk-find').value.trim().toLowerCase();
    for (const span of page.querySelectorAll('.hit')) span.classList.remove('hit');
    hits = [];
    if (wanted.length > 1) {
      const words = tokens.map(({ text }) => text.toLowerCase());
      for (let index = 0; index < words.length; index++) {
        let [text, last] = [words[index], index];
        while (text.length < wanted.length + words[index].length && last + 1 < words.length) text += ` ${words[++last]}`;
        const at = text.indexOf(wanted);
        if (at < 0 || at >= words[index].length) continue;
        let length = -1;
        let end = index;
        for (; end <= last; end++) { length += words[end].length + 1; if (length >= at + wanted.length) break; }
        hits.push({ first: index, last: Math.min(end, last) });
        for (let place = index; place <= Math.min(end, last); place++) spans.get(tokens[place].name)?.classList.add('hit');
      }
    }
    $('talk-hits').textContent = wanted.length > 1 ? many(hits.length, 'place') : '';
    $('talk-mark-hits').hidden = !hits.length;
    if (!go || !hits.length) return;
    const { time } = now();
    const next = hits.find(({ first }) => tokens[first].start > time + 0.05) ?? hits[0];
    seek(tokens[next.first].start);
    spans.get(tokens[next.first].name)?.scrollIntoView({ block: 'center' });
  }

  // The word that is heard now.
  function showTime() {
    if (!open || !tokens.length) return;
    const { time, playing } = now();
    let [low, high] = [0, tokens.length];
    while (low < high) { const middle = (low + high) >> 1; if (tokens[middle].start <= time + 0.02) low = middle + 1; else high = middle; }
    const token = tokens[low - 1];
    const span = token && time < token.end + 0.4 ? spans.get(token.name) : undefined;
    if (span === current) return;
    current?.classList.remove('now');
    current = span;
    span?.classList.add('now');
    if (span && playing) {
      const [box, view] = [span.getBoundingClientRect(), $('library-panel').getBoundingClientRect()];
      if (box.bottom > view.bottom - 70 || box.top < view.top + 40) span.scrollIntoView({ block: 'center' });
    }
  }

  page.addEventListener('click', ({ target }) => {
    const span = target.closest('[data-name]');
    if (!span || !getSelection().isCollapsed) return;
    if (span.classList.contains('pause') || span.classList.contains('goes')) { toggle([span.dataset.name]); }
    const token = tokens[span.dataset.at];
    const pause = pauses.find(({ name }) => name === span.dataset.name);
    if (token || pause) seek(token ? token.start : pause.from);
  });
  page.addEventListener('keydown', (event) => {
    const chosen = selection();
    if (!chosen) return;
    if (['Delete', 'Backspace'].includes(event.key)) { event.preventDefault(); event.stopPropagation(); chosenActions.cut(chosen); }
    else if (event.key === 'Escape') { event.stopPropagation(); getSelection().removeAllRanges(); }
    else if ((event.ctrlKey || event.metaKey) && ['c', 'a'].includes(event.key.toLowerCase())) event.stopPropagation();
  });
  document.addEventListener('selectionchange', () => { if (open) paintSelection(); });
  $('talk-found').addEventListener('click', ({ target }) => {
    const kind = target.closest('[data-kind]')?.dataset.kind;
    if (!kind) return;
    toggle(found[kind].names);
    // The first of them comes into view, so it can be checked.
    const first = found[kind].names.find((name) => marked.has(name));
    if (first) spans.get(first)?.scrollIntoView({ block: 'nearest' });
  });
  for (const button of $('talk-chosen').querySelectorAll('[data-talk]')) {
    // The selection stays while a button is pressed.
    button.addEventListener('pointerdown', (event) => event.preventDefault());
    button.addEventListener('click', () => { const chosen = selection(); if (chosen) chosenActions[button.dataset.talk](chosen); });
  }
  $('talk-mark').addEventListener('pointerdown', (event) => event.preventDefault());
  $('talk-mark').addEventListener('click', () => {
    const chosen = selection();
    if (!chosen) return;
    toggle(tokens.slice(chosen.first, chosen.last + 1).map(({ name }) => name));
    getSelection().removeAllRanges();
  });
  $('talk-cut').addEventListener('click', () => {
    const list = joined(pieces());
    if (list.length) run(list, `Cut ${many(list.length, 'piece')}. The video is ${inSeconds(list.reduce((sum, { start, end }) => sum + end - start, 0))} shorter. Ctrl+Z brings them back.`);
  });
  $('talk-clear').addEventListener('click', () => { marked.clear(); paintMarks(); });
  $('talk-listen').addEventListener('click', () => listen());
  $('talk-stop').addEventListener('click', () => bridge.cancelCaptions());
  $('talk-language').addEventListener('change', ({ target }) => { language = target.value; transcripts.clear(); update(true); listenForPauses(); });
  $('talk-find').addEventListener('input', () => search());
  $('talk-find').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); search(true); } });
  $('talk-mark-hits').addEventListener('click', () => toggle(hits.flatMap(({ first, last }) => tokens.slice(first, last + 1).map(({ name }) => name))));
  for (const [id, key, low, high] of [['talk-least', 'least', 0.3, 10], ['talk-keep', 'keep', 0.1, 2], ['talk-relative', 'relative', 5, 100]]) $(id).addEventListener('change', ({ target }) => {
    const value = Math.max(low, Math.min(high, target.valueAsNumber || settings[key]));
    const all = found.pauses?.names.length && found.pauses.names.every((name) => marked.has(name));
    settings[key] = value;
    target.value = value;
    localStorage.setItem(settingsKey, JSON.stringify(settings));
    read();
    if (all) for (const name of found.pauses.names) marked.add(name);
    signature = undefined;
    paint();
  });
  bridge?.onHearing(showProgress);

  return {
    update: () => update(),
    showTime,
    get busy() { return Boolean(listening); },
    show(visible) {
      open = visible;
      root.hidden = !visible;
      if (!visible) { shade([]); return; }
      language = $('talk-language').value;
      update(true);
      listenForPauses();
    },
    // Shows the words of one clip. When nobody has written them down yet, that starts at once.
    async openAt(id) {
      const { assetId } = now().allEntries.find(({ clip }) => clip.id === id)?.clip ?? {};
      if (!assetId) return;
      const turn = generation;
      const show = () => {
        const first = tokens.find(({ clip, sound }) => clip === id && !sound);
        if (first) spans.get(first.name)?.scrollIntoView({ block: 'center' });
      };
      talks.set(assetId, true);
      update(true);
      listenForPauses();
      const known = await bridge.words([assetId], language).catch(() => []);
      if (turn !== generation || !open) return;
      for (const [file, transcript] of known) transcripts.set(file, transcript);
      update(true);
      show();
      await listen(assetId);
      if (turn === generation && open) show();
    },
    // Another project was opened.
    reset() {
      generation++;
      for (const list of [transcripts, runs, talks, marked]) list.clear();
      signature = undefined;
      tokens = pauses = [];
      $('talk-problem').textContent = '';
      $('talk-find').value = '';
      if (open) { update(true); listenForPauses(); }
    }
  };
}
