// What the search finds besides the settings, which it reads from the window: commands, the entries of the right-click menus and the library.
// And why something cannot be used right now. Nothing here needs a window, so the tests can ask it everything.
import { logs } from './camera-logs.js';
import { backgrounds } from './background-library.js';
import { captionLooks } from './caption-looks.js';
import { captionAnimations, captionExits, captionLoops } from './caption-styles.js';
import { hindrance, libraryMenuFor, menuEntries } from './clip-menu.js';
import { emojiGroups } from './emoji-library.js';
import { layouts } from './layout-library.js';
import { moves } from './moves.js';
import { clipLoops, clipMotions, effectPresets, filterPresets, transitionKinds } from './preset-library.js';
import { commands } from './shortcuts.js';
import { librarySounds, soundGroups } from './sound-library.js';
import { stickerGroups } from './sticker-library.js';
import { textTemplates, videoTemplates } from './templates.js';

// What the chips above the list show, and how much each kind counts among things that fit equally well.
export const sorts = Object.freeze({ tool: 'Tools', setting: 'Settings', library: 'Library', said: 'Said', place: 'Places' });
const weights = { command: 24, menu: 20, place: 16, setting: 14, transitions: 12, effects: 13, filters: 11, moves: 10, layouts: 9, texts: 9, templates: 9, card: 22, backgrounds: 6, looks: 8, animations: 8, choice: 7, sounds: 5, stickers: 3, emoji: 1 };
// What people need every day. It comes first when nothing is typed yet, and wins against rarer things that fit as well.
export const everyDay = Object.freeze(['command:split', 'command:import', 'menu:reverse', 'command:freeze', 'menu:crop', 'captions:auto', 'setting:speed-settings:Speed', 'menu:tool:cutout', 'setting:clip-audio-settings:Volume', 'text:text', 'command:undo', 'window:export', 'command:record', 'command:shortcuts']);
const usual = new Set(everyDay);
export const weightOf = (entry) => (weights[entry.kind] ?? 0) + (entry.sort === 'said' ? -260 : 0) + (usual.has(entry.id) ? 100 : 0);

// ---- Commands and menus

const selectFirst = 'Select something on the timeline first.';
const itemNames = { video: 'a video', audio: 'a sound', item: 'a text', caption: 'a caption', gap: 'an empty place' };
const oneOf = (names) => `${names.length > 1 ? `${names.slice(0, -1).join(', ')} or ` : ''}${names.at(-1)}`;
const timelineOnly = new Set(['play', 'backward', 'stop', 'forward', 'previous-frame', 'next-frame', 'previous-cut', 'next-cut', 'start', 'end', 'select-all', 'select-after', 'range-start', 'range-end', 'zoom-in', 'zoom-out', 'zoom-fit', 'fullscreen', 'compare', 'scopes', 'marker', 'cut-here']);
const chosenOnly = new Set(['delete', 'cut', 'copy', 'duplicate', 'copy-look', 'paste-look', 'group', 'ungroup', 'compound', 'off', 'range-around']);
const always = new Set(['new', 'open', 'shortcuts', 'search']);

// `now` says how things stand: { home, total, count, facts (of what is meant, or nothing), splits, holds, gap, undo, redo, source, cameras, own }.
// `own` tells whether something is selected, or `facts` are about the picture at the playhead.
export function whyNotCommand(id, now) {
  if (always.has(id)) return '';
  if (now.home) return 'Open a project first.';
  const { facts } = now;
  const nothing = now.total ? '' : 'There is nothing on the timeline yet.';
  if (id.startsWith('source-')) return now.source ? '' : 'Open a file in the source viewer first. Double-click it in the library.';
  if (id === 'undo') return now.undo ? '' : 'There is nothing to undo.';
  if (id === 'redo') return now.redo ? '' : 'There is nothing to do again.';
  if (id === 'paste') return now.paste ? '' : 'Copy something first.';
  if (['split', 'remove-left', 'remove-right'].includes(id)) return nothing || (now.splits ? '' : 'Put the playhead inside an unlocked clip first.');
  if (id === 'freeze') return nothing || (now.holds ? '' : 'Put the playhead on an unlocked video first.');
  if (id === 'close-gap') return nothing || (now.gap ? '' : 'Put the playhead in an empty space before an item.');
  if (id === 'range-clear') return now.range ? '' : 'There is no range.';
  if (id === 'cameras') return nothing || (now.cameras ? '' : 'There is no multi-camera clip yet. Select videos of the same moment and create one.');
  if (id === 'show-source') return nothing || (facts?.media ? facts.missing ? 'Its file is missing.' : '' : 'Put the playhead on a clip first.');
  if (id === 'cut-view') return nothing || (now.cuts ? '' : 'There is no cut yet. It is where two clips on the same row meet.');
  if (id === 'extract') return nothing || (facts?.kind === 'video' ? hindrance(id, facts) : 'Select a video with sound first.');
  if (['mark-in', 'mark-out', 'slip-back', 'slip-on', 'previous-key', 'next-key', 'join', 'undo-compound'].includes(id)) {
    if (!now.own || !facts || facts.kind === 'caption') return nothing || 'Select a clip first.';
    if (id === 'undo-compound' && !facts.compound) return 'Only for a compound clip.';
    return ['join', 'undo-compound'].includes(id) ? hindrance(id, facts) : facts.locked ? 'Its row is locked.' : '';
  }
  if (chosenOnly.has(id)) return nothing || (now.count ? facts ? hindrance(id, { ...facts, count: now.count }) : '' : selectFirst);
  return timelineOnly.has(id) ? nothing : '';
}

const needs = { compound: 'Only for a compound clip.', cameras: 'Only for a multi-camera clip.', spoken: 'Only for a text or a caption.', separated: 'Its voice and music are together already.' };
const instead = { compound: ['compound', 'It is a compound clip already.'], cameras: ['cameras', 'It is a multi-camera clip already.'] };
export function whyNotMenu(entry, now) {
  if (now.home) return 'Open a project first.';
  const { facts } = now;
  if (entry.free) return now.total ? '' : 'There is nothing on the timeline yet.';
  if (entry.library) return now.files?.count ? libraryMenuFor(now.files).flat().find(({ id }) => id === entry.action).why : 'Select a file in the library first.';
  if (!facts || !entry.kinds.includes(facts.kind)) return `Select ${oneOf(entry.kinds.filter((kind) => kind !== 'gap').map((kind) => itemNames[kind]))} first.`;
  if (entry.needs && !facts[entry.needs]) return needs[entry.needs];
  const [taken, reason] = instead[entry.action] ?? [];
  if (taken && facts[taken]) return reason;
  return [...entry.around, entry.action].map((id) => hindrance(id, facts)).find(Boolean) ?? '';
}

export function toolEntries() {
  const menu = menuEntries();
  const called = Map.groupBy(menu.filter(({ command }) => command), ({ command }) => command);
  const list = Object.entries(commands).map(([id, [group, name]]) => ({ id: `command:${id}`, kind: 'command', sort: 'tool', action: id, command: id, name, where: group, inMenu: called.has(id), others: [...new Set((called.get(id) ?? []).map((entry) => entry.name))].filter((other) => other !== name && other !== 'All of them') }));
  const own = menu.filter(({ command }) => !command).flatMap(({ id, name, around, kinds, needs: need, list: many }) => {
    const entry = (action, label, path) => ({ id: `menu:${action}`, kind: 'menu', sort: 'tool', action, name: label, where: path.length ? path.join(' › ') : 'Right-click', kinds, needs: need, around: around.map((one) => one.id), inMenu: true, free: action === 'speed-lines' });
    const path = around.map((one) => one.name);
    if (many === 'layouts') return [{ ...entry('layout:next', 'Next place for every picture', [name]), more: 'layout' }, entry('layout:all', 'All layouts…', [name])];
    if (many === 'restore') return [entry('restore:none', 'No LUT', [name]), ...Object.entries(logs).map(([key, label]) => entry(`restore:${key}`, `${name}: ${label.name ?? label}`, ['Color']))];
    // "Color" alone says nothing here.
    return [entry(id, id.startsWith('paste-look:') ? `Paste only: ${name}` : name, path)];
  });
  const files = libraryMenuFor({ count: 1 }).flat().map(({ id, name }) => ({ id: `menu:${id}`, kind: 'menu', sort: 'tool', action: id, name, where: 'A file in the library', library: true }));
  return [...list, ...own, ...files];
}

// ---- Library

const nameOf = (value) => Array.isArray(value) ? value[0] : value.name ?? value.label ?? value;
const withoutNone = (table) => Object.entries(table).filter(([id]) => id && id !== 'none');

// `tabs` are the tabs of the library with their plain cards, and `ink` is the color that drawn stickers have now. `item` is what applyLibraryItem() takes.
export function libraryEntries({ ink = 'red', tabs = {} } = {}) {
  const table = (type, all, title) => Object.entries(all).map(([id, item]) => ({ id: `${type}:${id}`, kind: type, sort: 'library', name: item.name, where: item.group && item.group !== 'All' ? `${title} · ${item.group}` : title, more: `${id.replace(/([a-z])([A-Z])/g, '$1 $2')} ${item.detail ?? ''}`, item: [type, id] }));
  const marks = new Set();
  const looks = stickerGroups.flatMap(({ kind, name: group, items }) => items.filter(({ id }) => !marks.has(id) && marks.add(id)).map((sticker) => ({ id: `stickers:${sticker.id}`, kind: 'stickers', sort: 'library', name: sticker.name || sticker.text, where: `Sticker · ${group}`,
    more: `${kind} ${sticker.text ?? ''}`, sign: kind === 'Emoji' ? sticker.text : '', item: ['stickers', sticker.mark ? `shape-${sticker.mark}-${ink}` : sticker.id] })));
  // An animation is chosen for the selected item: a picture has its own ones, and a text too.
  const animations = new Map();
  for (const [holder, part, all] of [['video', 'in', clipMotions], ['video', 'out', clipMotions], ['video', 'loop', clipLoops], ['title', 'in', captionAnimations], ['title', 'out', captionExits], ['title', 'loop', captionLoops]]) {
    for (const [id, value] of withoutNone(all)) {
      const name = nameOf(value);
      const key = `animations:${part}:${name}`;
      if (!animations.has(key)) animations.set(key, { id: key, kind: 'animations', sort: 'library', name, where: `Animation · ${{ in: 'In', out: 'Out', loop: 'Loop' }[part]}`, more: 'movement motion', part, choices: {} });
      animations.get(key).choices[holder] ??= id;
    }
  }
  const cards = Object.entries(tabs).flatMap(([type, { title, cards: own = [] }]) => own.map(({ id, name, detail }) => ({ id: `${type}:${id}`, kind: 'card', sort: 'library', name, where: type === 'audio' ? 'Clip audio' : title, more: detail, item: [type, id] })));
  return [...cards, ...table('looks', captionLooks, 'Caption look'), ...table('backgrounds', backgrounds, 'Background'), ...table('transitions', transitionKinds, 'Transition'), ...table('effects', effectPresets, 'Effect'), ...table('filters', filterPresets, 'Filter'), ...table('moves', moves, 'Move'),
    ...table('texts', textTemplates, 'Text template'), ...table('templates', videoTemplates, 'Video template'), ...table('layouts', layouts, 'Layout'), ...animations.values(), ...looks,
    ...librarySounds.map(([id, sound]) => ({ id: `sounds:${id}`, kind: 'sounds', sort: 'library', name: sound.name, where: `Sound · ${soundGroups[sound.group]}`, more: `${sound.detail ?? ''} effect`, item: ['sounds', id] })),
    ...emojiGroups.flatMap(({ name: group, items }) => items.map(({ code, name, words }) => ({ id: `emoji:${code}`, kind: 'emoji', sort: 'library', name, where: `Animated emoji · ${group}`, more: words, item: ['emoji', code] })))];
}

export function whyNotLibrary(entry, now) {
  if (now.home) return 'Open a project first.';
  if (entry.kind === 'transitions') return now.cuts ? '' : 'A transition goes between two clips that touch. Split a clip or add another one first.';
  if (entry.kind === 'layouts') return now.pictures > 1 ? '' : 'Select two or more pictures on the timeline first.';
  if (entry.kind === 'animations') {
    const names = { video: 'a video', title: 'a text' };
    const holders = Object.keys(entry.choices);
    return holders.some((holder) => now.holders?.[holder]) ? '' : `Select ${oneOf(holders.map((holder) => names[holder]))} first.`;
  }
  if (entry.item?.[0] === 'audio') return now.facts?.sound && !now.facts.locked ? '' : 'Select an unlocked clip with sound first.';
  if (['captions:manual', 'captions:auto'].includes(entry.id)) return now.total ? '' : 'There is nothing on the timeline yet.';
  if (entry.kind === 'moves') return now.total ? '' : 'There is nothing on the timeline yet.';
  return '';
}
