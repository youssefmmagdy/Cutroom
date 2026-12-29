// Plays an edit of the AI back on the timeline, one row at a time, so the user can see what it did.
// The edit itself is already in the project. The replay only hides items until it reaches them, and moves the view.
import { titleName } from './shape-items.js';
import { layerPresets, mainTrackId, trackEntries } from './project-model.js';
import { icon } from './icons.js';

const mostStops = 40;
const captionRow = 'captions';
const kinds = { video: 'clip', title: 'text', audio: 'sound', filter: 'filter', effect: 'effect' };
const settings = { text: 'words', count: 'counting number', assetId: 'file', in: 'length', out: 'length', end: 'length', reveal: 'timing', volume: 'volume', muted: 'sound', tone: 'tone', balance: 'balance', sides: 'sides', soundBlend: 'crossfade', transform: 'place and size',
  appearance: 'look', preset: 'look', color: 'color', grade: 'color', mask: 'mask', speed: 'speed', curve: 'speed', keys: 'movement', enter: 'animation', leave: 'animation', repeat: 'animation',
  follow: 'following', face: 'faces', intensity: 'strength', zoom: 'zoom', blend: 'blending', cutout: 'background', fadeIn: 'fades', fadeOut: 'fades', group: 'group' };

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const short = (text) => { const line = text.split('\n')[0]; return line.length > 34 ? `${line.slice(0, 33)}…` : line; };
const clipAt = (id) => `[data-clip=${JSON.stringify(id)}]`;
const captionAt = (id) => `[data-caption=${JSON.stringify(id)}]`;

function itemsOf(project, assets) {
  const clips = project.tracks.flatMap((track) => trackEntries(track).map(({ clip, start, end }) => {
    const name = clip.shape ? titleName(clip) : clip.text ? `“${short(clip.text)}”` : layerPresets[track.kind]?.[clip.preset]?.name ?? assets.get(clip.assetId)?.name ?? '';
    return [clip.id, { id: clip.id, row: track.id, start, end, clip, name: `${kinds[track.kind] ?? 'item'} ${name}`.trim(), selector: clipAt(clip.id) }];
  }));
  const captions = project.captions.map((cue) => [cue.id, { id: cue.id, row: captionRow, start: cue.start, end: cue.end, clip: cue, name: `caption “${short(cue.text)}”`, selector: captionAt(cue.id) }]);
  return new Map([...clips, ...captions]);
}

function changedSettings(before, after) {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => !['start', 'by'].includes(key) && !same(before[key], after[key]));
  return [...new Set(names.map((key) => settings[key] ?? 'settings'))];
}

const listed = (words) => words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0];

// What one edit did, as steps in the order they are shown: row after row, and from left to right in each row.
// `created` holds the ids of the new items in the order the AI made them, which gives the order of the rows.
export function editSteps(before, after, assets, created = []) {
  const [old, now] = [itemsOf(before, assets), itemsOf(after, assets)];
  const steps = [];
  const moved = [];
  const step = (action, item, label) => ({ action, ids: [item.id], row: item.row, start: item.start, end: item.end, selector: item.selector, label });
  for (const item of now.values()) {
    const was = old.get(item.id);
    if (!was) {
      const whole = item.clip.assetId && [...old.values()].find(({ id, row, clip }) => row === item.row && clip.assetId === item.clip.assetId &&
        clip.in < item.clip.in && clip.out > item.clip.in && now.has(id) && now.get(id).clip.out <= item.clip.in);
      steps.push(step(whole ? 'cut' : 'add', item, `${whole ? 'Cuts' : 'Adds'} ${item.name}`));
      continue;
    }
    const changes = changedSettings(was.clip, item.clip);
    if (changes.length) steps.push(step('change', item, `Changes the ${listed(changes)} of ${item.name}`));
    else if (was.row !== item.row || Math.abs(was.start - item.start) > 0.001) moved.push(step('move', item, `Moves ${item.name}`));
  }
  for (const item of old.values()) if (!now.has(item.id)) steps.push(step('remove', item, `Takes out ${item.name}`));
  for (const cut of after.transitions) {
    const left = now.get(cut.from);
    if (left && !before.transitions.some((item) => same(item, cut))) {
      steps.push({ action: 'change', ids: [], row: mainTrackId, start: left.end, end: left.end, selector: `[data-cut=${JSON.stringify(cut.from)}]`, label: 'Sets a transition' });
    }
  }
  // Items that only made room for others are not worth a stop.
  if (!steps.length) steps.push(...moved);
  const order = new Map(created.map((id, index) => [id, index]));
  const first = new Map();
  for (const { row, ids } of steps) first.set(row, Math.min(first.get(row) ?? Infinity, ...ids.map((id) => order.get(id) ?? Infinity)));
  const rows = [...first.keys()].sort((a, b) => first.get(a) === first.get(b) ? 0 : first.get(a) - first.get(b));
  steps.sort((a, b) => rows.indexOf(a.row) - rows.indexOf(b.row) || a.start - b.start);

  const whole = (label) => steps.push({ action: 'project', ids: [], label });
  if (!same([before.canvas, before.fps], [after.canvas, after.fps])) whole('Changes the canvas');
  if (!same(before.captionAppearance, after.captionAppearance)) whole('Changes the look of the captions');
  if (!same(before.markers ?? [], after.markers ?? [])) whole('Sets markers');
  for (const track of after.tracks) {
    const was = before.tracks.find(({ id }) => id === track.id);
    const plain = ({ clips, ...rest }) => rest;
    if (was && !same(plain(was), plain(track))) steps.push({ action: 'track', ids: [], row: track.id, label: `Changes the row ${track.name ?? ''}`.trim() });
  }
  return steps;
}

// A long list is shown in groups, so the replay of sixty captions does not take a minute.
export function replayStops(steps, most = mostStops) {
  const size = Math.ceil(steps.length / most);
  const stops = [];
  for (const step of steps) {
    const last = stops.at(-1);
    if (last && last.steps.length < size && last.row === step.row && last.action === step.action && step.start !== undefined) last.steps.push(step);
    else stops.push({ ...step, steps: [step] });
  }
  return stops;
}

// How long each of this many stops lasts, in milliseconds. A whole edit takes about 16 seconds at most.
export const stopTime = (count) => Math.round(Math.min(1300, Math.max(330, 16000 / Math.max(1, count))));

export function createAiReplay({ getTime, seek, follow, exists }) {
  const $ = (id) => document.getElementById(id);
  const bar = $('ai-replay');
  const switches = [...document.querySelectorAll('[data-ai-watch]')];
  const sheet = new CSSStyleSheet();
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const pointer = document.createElement('div');
  pointer.className = 'ai-pointer';
  pointer.hidden = true;
  pointer.setAttribute('aria-hidden', 'true');
  pointer.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 2l15 9-7 1.6L8.6 19 4 2Z"/></svg><span dir="auto"></span>';
  document.body.append(pointer);

  let on = localStorage.getItem('ai-watch') !== 'off';
  let queue = [];
  let unseen = new Set();
  let shown = 0;
  let current;
  let turn = 0;
  let running = false;
  // Where the user's own playhead waits while the replay moves it.
  let home = null;
  let touched = -Infinity;

  function paintSwitches() {
    for (const button of switches) {
      button.setAttribute('aria-pressed', String(on));
      button.classList.toggle('is-on', on);
      button.title = on ? 'The timeline shows each AI edit step by step. Click to turn this off' : 'AI edits land without a replay. Click to watch them step by step';
      const label = button.querySelector('span');
      if (label) label.textContent = on ? 'Watch AI edits: on' : 'Watch AI edits: off';
    }
  }

  const paintCount = () => { $('ai-replay-text').textContent = `AI edit ${shown} of ${shown + queue.length}`; };

  function paintSheet(stop) {
    current = stop;
    const hidden = [...unseen].flatMap((id) => [clipAt(id), captionAt(id)]);
    const now = (stop?.steps ?? []).map(({ selector }) => selector).filter(Boolean);
    const row = stop?.row && (stop.row === captionRow ? '#caption-lane, #caption-track' : `[data-lane=${JSON.stringify(stop.row)}], [data-track=${JSON.stringify(stop.row)}]`);
    sheet.replaceSync([
      hidden.length ? `:is(${hidden.join()}) { visibility: hidden; }` : '',
      row ? `:is(${row}) { background-color: var(--ai-row); }` : '',
      now.length ? `:is(${now.join()}) { outline: 2px solid var(--ai); outline-offset: 1px; z-index: 5; animation: ai-land 260ms ease-out; }` : ''
    ].join('\n'));
  }

  // The rows scroll inside the timeline, below its ruler.
  function showRow(element) {
    const scroller = $('timeline-scroll');
    const [box, place] = [scroller.getBoundingClientRect(), element.getBoundingClientRect()];
    const top = box.top + $('ruler').offsetHeight;
    const bottom = box.top + scroller.clientHeight;
    if (place.top < top) scroller.scrollTop -= top - place.top + 6;
    else if (place.bottom > bottom) scroller.scrollTop += Math.min(place.bottom - bottom + 6, place.top - top);
  }

  function pointAt(stop) {
    const lane = stop.row && (stop.row === captionRow ? $('caption-lane') : document.querySelector(`[data-lane=${JSON.stringify(stop.row)}]`));
    if (lane) showRow(lane);
    const item = stop.selector && stop.action !== 'remove' ? document.querySelector(stop.selector) : null;
    const area = $('timeline-scroll').getBoundingClientRect();
    const left = area.left + $('tracks').offsetWidth;
    const target = (item ?? lane)?.getBoundingClientRect();
    // Something that was taken out has no place of its own any more, but the playhead stands there.
    const x = item ? target.left + Math.min(target.width / 2, 40) : stop.start === undefined ? left + 24 : $('playhead').getBoundingClientRect().left;
    const y = target?.height ? target.top + target.height / 2 : area.top + 40;
    const place = [Math.min(area.right - 24, Math.max(left + 4, x)), Math.min(area.bottom - 20, Math.max(area.top + 8, y))];
    const label = pointer.querySelector('span');
    label.textContent = stop.steps.length > 1 ? `${stop.label} and ${stop.steps.length - 1} more` : stop.label;
    pointer.hidden = false;
    pointer.classList.toggle('to-left', place[0] + label.offsetWidth + 40 > innerWidth);
    // On the lowest row the words go above the pointer, so they never cover Skip in the status bar.
    pointer.classList.toggle('above', place[1] + 17 + label.offsetHeight > area.bottom);
    pointer.style.translate = `${place[0]}px ${place[1]}px`;
  }

  const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

  async function run() {
    const mine = ++turn;
    running = true;
    home ??= getTime();
    while (queue.length) {
      const time = Math.min(stopTime(queue.length), queue[0].time);
      const stop = queue.shift();
      // The user may have undone or removed it while it waited.
      const there = stop.steps.filter(({ ids, action }) => action === 'remove' || !ids.length || ids.some(exists));
      if (!there.length) { for (const { ids } of stop.steps) for (const id of ids) unseen.delete(id); continue; }
      const now = { ...stop, ...there[0], steps: there };
      if (now.start !== undefined) {
        seek(Math.min(now.start + 1, (now.start + now.end) / 2));
        follow();
      }
      shown++;
      paintCount();
      bar.hidden = false;
      paintSheet({ row: now.row, steps: [] });
      pointAt(now);
      await wait(time * 0.35);
      if (mine !== turn) return;
      for (const { ids } of stop.steps) for (const id of ids) unseen.delete(id);
      paintSheet(now);
      await wait(time * (queue.length ? 0.65 : 1.2));
      if (mine !== turn) return;
    }
    end(true);
  }

  // Shows everything at once. The playhead goes back to the user's place, unless the user is moving it right now.
  function end(back) {
    turn++;
    const place = home;
    const was = running;
    queue = [];
    unseen = new Set();
    shown = 0;
    running = false;
    home = null;
    current = undefined;
    sheet.replaceSync('');
    pointer.hidden = bar.hidden = true;
    if (was && back && place !== null) { seek(place); follow(); }
  }

  const typing = () => document.activeElement?.matches('textarea, input:not([type=range], [type=checkbox], [type=color]), [contenteditable]') && !document.activeElement.closest('#claude-chat');
  const userIsBusy = () => performance.now() - touched < 3000 || typing();

  // Plays the steps. An edit that the user asked to see is shown even while the switch is off.
  function show(steps, asked = false) {
    const stops = replayStops(steps.filter(({ ids, action }) => action === 'remove' || !ids.length || ids.some(exists)));
    if (!stops.length || !asked && (!on || document.hidden || userIsBusy() || document.querySelector('dialog[open]'))) return false;
    if (asked) end(true);
    queue.push(...stops.map((stop) => ({ ...stop, time: stopTime(stops.length) })));
    for (const { action, steps: list } of stops) if (action === 'add') for (const { ids } of list) for (const id of ids) unseen.add(id);
    if (!running) run(); else { paintCount(); paintSheet(current); }
    return true;
  }

  function set(value) {
    on = value;
    localStorage.setItem('ai-watch', on ? 'on' : 'off');
    paintSwitches();
    if (!on) end(true);
  }

  // Whoever touches the editor gets it back at once, at the place where the replay is.
  function touch(event) {
    if (!event.isTrusted || event.target.closest?.('#claude-chat, #ai-replay, [data-ai-watch], dialog')) return;
    touched = performance.now();
    if (running) end(false);
  }
  for (const type of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(type, touch, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) end(true); });
  for (const button of switches) button.addEventListener('click', () => set(!on));
  $('ai-replay-skip').addEventListener('click', () => end(true));
  $('ai-replay-off').addEventListener('click', () => set(false));
  bar.querySelector('i').innerHTML = icon('eye');
  paintSwitches();

  return { show, stop: () => end(true), drop: () => end(false), get home() { return home; } };
}
