// The menus of a right-click on the timeline: what is in them, when an entry can be used, and how they open and close.
import { icon } from './icons.js';

const item = (id, name, more = {}) => ({ id, name, ...more });
const several = 'Select two or more first. Hold Ctrl and click them.';
const recordings = 'Select two or more recordings of the same moment first. Hold Ctrl and click them.';
const locked = 'Its row is locked.';

// The parts of a look that can be pasted alone, for each kind of item.
export const lookParts = Object.freeze({ place: 'Position and size', color: 'Color', mask: 'Mask, blend and cutout', screen: 'Screen, border and shadow', movement: 'Animation', sound: 'Sound' });

const copying = [item('copy', 'Copy', { command: 'copy' }), item('cut', 'Cut', { command: 'cut' }), item('paste', 'Paste', { command: 'paste' }), item('duplicate', 'Duplicate', { command: 'duplicate' })];
const looks = [item('copy-look', 'Copy attributes', { command: 'copy-look' }), item('paste-look', 'Paste attributes', { command: 'paste-look' })];
const lookChoice = [looks[0], item('paste-look', 'Paste attributes', { items: [[item('paste-look', 'All of them', { command: 'paste-look' })], Object.entries(lookParts).map(([part, name]) => item(`paste-look:${part}`, name))] })];
const remove = item('delete', 'Delete', { command: 'delete' });
const cutting = [item('split', 'Split at the playhead', { command: 'split' }), item('remove-left', 'Delete left of the playhead', { command: 'remove-left' }), item('remove-right', 'Delete right of the playhead', { command: 'remove-right' })];
const together = [item('compound', 'Create compound clip', { command: 'compound' }), item('open-compound', 'Open compound clip'), item('undo-compound', 'Uncompound', { command: 'undo-compound' }),
  item('cameras', 'Create multi-camera clip'), item('switch-cameras', 'Switch cameras…'), item('save-preset', 'Save preset…'),
  item('group', 'Group', { command: 'group' }), item('ungroup', 'Ungroup or unlink', { command: 'ungroup' })];
const files = [item('show-source', 'Show in the source viewer', { command: 'show-source' }), item('find-card', 'Find in the library'), item('relink', 'Link to media…'), item('reveal', 'Open file location')];
const joining = [item('cut-here', 'Move the nearest edge to the playhead', { command: 'cut-here' }), item('join', 'Join with the clip beside it', { command: 'join' }), item('join-row', 'Join all running shots of this row')];
const range = item('range', 'Range', { items: [[item('range-around', 'Around the selection', { command: 'range-around' }), item('range-start', 'Starts at the playhead', { command: 'range-start' }), item('range-end', 'Ends at the playhead', { command: 'range-end' })],
  [item('range-clear', 'Remove the range', { command: 'range-clear' })]] });
const speedLines = item('speed-lines', 'Show variable speed animation');
const markClip = item('mark-clip', 'Marker on this clip at the playhead');
const listening = [item('transcript', 'Transcript'), item('make-sound', 'Generate audio', { items: [[item('sound-effects', 'Fitting sound effects with AI…'), item('sound-maker', 'Sound from a description…')]] })];

const apart = item('separate', 'Separate audio', { items: [[item('separate:voice', 'Keep only the voice'), item('separate:music', 'Keep only the music and sounds'), item('separate:both', 'Voice and music on two rows')], [item('separate:all', 'Back to the whole sound')]] });

const menus = {
  video: [
    [...copying, ...lookChoice, remove],
    [item('edit', 'Edit', { items: [[...cutting, item('freeze', 'Freeze frame', { command: 'freeze' })], [item('reverse', 'Play backwards'), item('mirror', 'Mirror'), item('turn', 'Rotate by 90°'), item('crop', 'Crop…'), item('fill', 'Fill the frame')], joining] }),
      item('ai-edit', 'AI edit…'),
      item('ai-tools', 'More AI tools', { items: [[item('tool:cutout', 'Remove the background…'), item('tool:retouch', 'Touch up faces…'), item('tool:hide', 'Hide faces…'), item('tool:follow', 'Follow something…'), item('tool:keep', 'Keep a person in the frame…')],
        [item('tool:improve', 'Improve the picture…'), item('tool:match', 'Match the color of another clip…'), item('tool:smooth', 'Smooth slow motion…')]] }),
      item('shots', 'Split scenes'), item('zoom-ideas', 'Suggested zooms…'), ...listening, apart, item('extract', 'Extract audio', { command: 'extract' }), item('align', 'Sync video and audio')],
    [item('layout', 'Layout', { items: 'layouts' }), ...together],
    [item('export-chosen', 'Export selected clips…'), item('off', 'Deactivate clip', { command: 'off' }), item('trim', 'Trim clip…'), item('swap', 'Replace clip…'),
      item('restore', 'Restore LUT', { items: 'restore' }), ...files],
    [range, speedLines, markClip]
  ],
  item: [
    [...copying, ...looks, remove],
    [item('edit', 'Edit', { items: [cutting, joining] }), item('read-aloud', 'Read it aloud'), item('align', 'Sync video and audio')],
    together,
    [item('export-chosen', 'Export selected clips…'), item('off', 'Deactivate clip', { command: 'off' })],
    [speedLines, range, markClip]
  ],
  audio: [
    [...copying, ...looks, remove],
    [item('edit', 'Edit', { items: [cutting, [item('reverse', 'Play backwards')], joining] }), item('crossfade', 'Crossfade'), ...listening, apart, item('align', 'Sync video and audio'), item('on-beat', 'Cuts on the beat')],
    together,
    [item('export-chosen', 'Export selected clips…'), item('off', 'Deactivate clip', { command: 'off' }), item('trim', 'Trim clip…'), item('swap', 'Replace clip…'), ...files],
    [range, speedLines, markClip]
  ],
  caption: [
    [...copying, remove],
    [item('split', 'Split at the playhead', { command: 'split' }), item('read-aloud', 'Read it aloud')],
    [item('save-preset', 'Save preset…'), item('off', 'Deactivate clip', { command: 'off' })],
    [range]
  ],
  gap: [
    [item('paste', 'Paste', { command: 'paste' }), item('close-gap', 'Close this gap', { command: 'close-gap' }), item('close-all-gaps', 'Close all gaps', { command: 'close-all-gaps' })],
    [item('select-after', 'Select everything after the playhead', { command: 'select-after' }), item('marker', 'Add or remove a marker', { command: 'marker' })],
    [range, speedLines, markClip]
  ]
};

// `facts` say what was clicked and what is selected. The answer is why an entry cannot be used now, or nothing when it can.
export function hindrance(id, facts) {
  const { kind, count = 0 } = facts;
  const [name, part] = id.split(':');
  const media = facts.media && !facts.missing && !facts.frozen;
  const free = facts.locked ? locked : '';
  const rules = {
    paste: () => facts.clipboard ? '' : 'Copy something first.',
    'paste-look': () => !facts.look ? 'Copy the attributes of another clip first.' : !facts.look.fits ? 'These attributes are from another kind of clip.' : part && !facts.look.parts.includes(part) ? 'The copied clip has none.' : free,
    'copy-look': () => '',
    split: () => free || (facts.inside ? '' : 'Put the playhead inside it first.'),
    'remove-left': () => rules.split(), 'remove-right': () => rules.split(),
    'cut-here': () => free, join: () => free || (facts.joins ? '' : 'The clip beside it is not the next part of the same shot.'), 'join-row': () => free,
    freeze: () => free || (!facts.video ? 'Only a running video has a frame to hold.' : facts.inside ? '' : 'Put the playhead inside it first.'),
    reverse: () => free || (media && facts.runs ? '' : 'Only a running clip can play backwards.'),
    mirror: () => free, turn: () => free, crop: () => free, fill: () => free,
    'ai-edit': () => '',
    'ai-tools': () => free,
    tool: () => free || (facts.missing ? 'Its file is missing.' : part === 'match' ? facts.others ? '' : 'There is no other video or photo whose color it could take.' : part === 'cutout' ? '' : ['improve', 'smooth'].includes(part) && !facts.video ? 'Only for a running video.' :
      part === 'keep' && !facts.video ? 'Only for a running video.' : part === 'follow' && facts.onMain ? 'For a picture, a sticker or a text on a row above the main video.' : ''),
    shots: () => free || (facts.shots ? '' : 'Only a running video has scenes.'),
    'zoom-ideas': () => free || (facts.zooms ? '' : 'Only for a screen that was recorded in Cutroom, with places where the pointer stayed.'),
    transcript: () => media && facts.sound ? facts.talks ? '' : 'Nobody speaks in a library sound.' : 'It has no sound.',
    'make-sound': () => '',
    extract: () => free || (!facts.sound || facts.frozen ? 'It has no sound.' : facts.missing ? 'Its file is missing.' : facts.muted ? 'Its sound is off already.' : ''),
    separate: () => free || (!facts.sound || facts.frozen ? 'It has no sound.' : facts.missing ? 'Its file is missing.' : facts.muted && kind === 'video' ? 'Its sound is off. Right-click the sound on its own row instead.' : ''),
    crossfade: () => free || (facts.sound ? '' : 'It has no sound.'),
    align: () => facts.recordings > 1 ? free : recordings,
    'on-beat': () => media && facts.sound ? '' : 'It has no sound.',
    'read-aloud': () => facts.spoken ? free : 'Only for a text.',
    compound: () => free || (facts.missing ? 'Its file is missing.' : ''),
    'open-compound': () => '', 'undo-compound': () => free, 'switch-cameras': () => '',
    cameras: () => facts.pictures > 1 ? free : 'Select two or more videos of the same moment first. Hold Ctrl and click them.',
    group: () => free || (count > 1 ? '' : several),
    ungroup: () => facts.grouped ? free : 'It is not in a group.',
    trim: () => free || (media && facts.runs ? '' : 'Only a running clip can be trimmed here.'),
    swap: () => free, off: () => free, cut: () => free, delete: () => free, duplicate: () => free,
    layout: () => part === 'all' ? '' : free,
    restore: () => free || (facts.missing ? 'Its file is missing.' : ''),
    relink: () => facts.missing ? '' : 'Its file is where it belongs.',
    reveal: () => facts.missing ? 'Its file is missing. Use “Link to media” first.' : facts.file ? '' : 'It comes with Cutroom and has no file of its own.',
    'range-around': () => count ? '' : 'Select something first.',
    'range-clear': () => facts.range ? '' : 'There is no range.',
    'close-gap': () => facts.gap ? '' : 'There is no gap here.',
    'close-all-gaps': () => facts.gap ? '' : 'There is no gap here.'
  };
  return kind && Object.hasOwn(rules, name) ? rules[name]() : '';
}

// Entries that are only there for some clips.
const wanted = { 'open-compound': 'compound', 'undo-compound': 'compound', 'switch-cameras': 'cameras', 'read-aloud': 'spoken', 'separate:all': 'separated' };
const instead = { cameras: 'cameras' };

// The sections of a menu with what holds true now: { id, name, key, why, checked, items }.
export function menuFor(facts, { restore = [], layouts = [] } = {}) {
  // Lists that depend on the clip that was clicked.
  const lists = { restore, layouts };
  const ready = (entry) => {
    if (wanted[entry.id] && !facts[wanted[entry.id]] || instead[entry.id] && facts[instead[entry.id]] ||
        entry.id === 'compound' && facts.compound && (facts.count ?? 0) < 2) return [];
    const items = (typeof entry.items === 'string' ? lists[entry.items].map((section) => section.map(({ id, name, checked }) => ({ id: `${entry.id}:${id}`, name, checked }))) : entry.items)?.map((section) => section.flatMap(ready)).filter((section) => section.length);
    const why = hindrance(entry.id, facts);
    const name = entry.id === 'off' && facts.off ? 'Activate clip' : entry.name;
    return [{ ...entry, name, why, ...(entry.id === 'speed-lines' && { checked: Boolean(facts.speedLines) }), ...(items && { items, why: why || (items.flat().every((inner) => inner.why) ? items.flat()[0]?.why ?? '' : '') }) }];
  };
  return menus[facts.kind].map((section) => section.flatMap(ready)).filter((section) => section.length);
}

// Every entry of all menus once, for the search: which kinds of items have it, the entries around it, and what a clip has to be for it.
export function menuEntries() {
  const all = new Map();
  const add = (kind, entry, around) => {
    if (Array.isArray(entry.items)) { for (const inner of entry.items.flat()) add(kind, inner, [...around, entry]); return; }
    if (!all.has(entry.id)) all.set(entry.id, { id: entry.id, name: entry.name, command: entry.command, list: entry.items, around, kinds: [], needs: wanted[entry.id] });
    all.get(entry.id).kinds.push(kind);
  };
  for (const [kind, sections] of Object.entries(menus)) for (const entry of sections.flat()) add(kind, entry, []);
  return [...all.values()];
}

// The menu of the files that are selected in the library.
const libraryMenu = [
  [item('media-watch', 'Open in the source viewer'), item('media-add', 'Add at the playhead')],
  [item('media-relink', 'Link to media…'), item('media-reveal', 'Open file location')],
  [item('media-remove', 'Remove from the project', { command: 'delete' })]
];
const libraryRules = {
  'media-watch': ({ count, missing }) => count > 1 ? 'Select only one file.' : missing ? 'Its file is missing. Use “Link to media” first.' : '',
  'media-add': ({ missing }) => missing ? 'Its file is missing. Use “Link to media” first.' : '',
  'media-relink': ({ count, missing }) => count > 1 ? 'Select only one file.' : missing ? '' : 'Its file is where it belongs.',
  'media-reveal': ({ count, missing, file }) => count > 1 ? 'Select only one file.' : missing ? 'Its file is missing. Use “Link to media” first.' : file ? '' : 'It comes with Cutroom and has no file of its own.',
  'media-remove': ({ inside, free }) => inside ? 'Go back to the whole video first.' : free ? '' : 'The timeline shows it. Delete its clips first.'
};
export const libraryMenuFor = (facts) => libraryMenu.map((section) => section.map((entry) => ({ ...entry, why: libraryRules[entry.id](facts) })));

const $ = (id) => document.getElementById(id);

// `keyOf(command)` is the key that is shown beside an entry. `run(id)` does what it says.
export function createClipMenu({ keyOf, run }) {
  const [root, more] = [$('edit-menu'), $('edit-more')];
  let opened;
  let timer;
  let entries = new Map();

  function row(entry) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.edit = entry.id;
    button.disabled = Boolean(entry.why);
    if (entry.why) button.title = entry.why;
    button.setAttribute('role', entry.checked === undefined ? 'menuitem' : 'menuitemcheckbox');
    if (entry.checked !== undefined) button.setAttribute('aria-checked', String(entry.checked));
    const name = document.createElement('span');
    name.textContent = entry.name;
    button.append(name);
    const key = !entry.items && entry.command && keyOf(entry.command);
    if (key) button.append(Object.assign(document.createElement('kbd'), { textContent: key }));
    if (entry.items || entry.checked) button.insertAdjacentHTML('beforeend', `<i class="dynamic-icon ${entry.items ? 'more' : 'tick'}">${icon(entry.items ? 'chevron-right' : 'check')}</i>`);
    if (entry.items) { button.setAttribute('aria-haspopup', 'menu'); button.setAttribute('aria-expanded', 'false'); entries.set(button, entry.items); }
    return button;
  }

  function fill(menu, sections) {
    menu.replaceChildren(...sections.flatMap((section, index) => [...(index ? [document.createElement('hr')] : []), ...section.map(row)]));
  }

  // The whole menu stays inside the window.
  function place(menu, left, top) {
    menu.hidden = false;
    menu.scrollTop = 0;
    const { offsetWidth: width, offsetHeight: height } = menu;
    menu.style.left = `${Math.max(6, Math.min(left, innerWidth - width - 6))}px`;
    menu.style.top = `${Math.max(6, Math.min(top, innerHeight - height - 6))}px`;
    return width;
  }

  function closeMore() {
    clearTimeout(timer);
    opened?.setAttribute('aria-expanded', 'false');
    opened = undefined;
    more.hidden = true;
  }

  function openMore(button, focus = false) {
    clearTimeout(timer);
    if (opened !== button) {
      closeMore();
      opened = button;
      button.setAttribute('aria-expanded', 'true');
      fill(more, entries.get(button));
      const box = button.getBoundingClientRect();
      const width = place(more, box.right + 3, box.top - 6);
      if (box.right + 3 + width > innerWidth - 6) place(more, box.left - width - 3, box.top - 6);
    }
    if (focus) more.querySelector('button:not(:disabled)')?.focus();
  }

  function close() {
    if (root.hidden) return;
    closeMore();
    root.hidden = true;
    entries = new Map();
  }

  function open({ x, y, facts, restore, layouts, sections = menuFor(facts, { restore, layouts }) }) {
    closeMore();
    entries = new Map();
    fill(root, sections);
    place(root, x, y);
    root.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }

  function choose(event) {
    const button = event.target.closest('[data-edit]');
    if (!button || button.disabled) return;
    if (entries.has(button)) { openMore(button, event.detail === 0); return; }
    const { edit } = button.dataset;
    close();
    run(edit);
  }

  function keys(event) {
    const menu = event.currentTarget;
    const list = [...menu.querySelectorAll('button:not(:disabled)')];
    const at = list.indexOf(event.target);
    const go = (index) => list.at(((index % list.length) + list.length) % list.length)?.focus();
    const back = () => { const from = opened; closeMore(); from?.focus(); };
    const moves = { ArrowDown: () => go(at + 1), ArrowUp: () => go(at < 0 ? -1 : at - 1), Home: () => go(0), End: () => go(-1), Tab: close,
      ArrowRight: () => entries.has(event.target) && openMore(event.target, true), ArrowLeft: () => menu === more && back(),
      Enter: () => event.target.click(), ' ': () => event.target.click(), Escape: () => menu === more ? back() : close() };
    if (!moves[event.key]) return;
    event.preventDefault();
    event.stopPropagation();
    moves[event.key]();
  }

  // A menu inside the menu opens a moment after the pointer rests on its entry, so the way to it may cross other entries.
  function over(event) {
    const button = event.target.closest('[data-edit]');
    if (!button || event.pointerType === 'touch') return;
    if (!button.disabled) button.focus({ preventScroll: true });
    clearTimeout(timer);
    if (event.currentTarget === more || button === opened) return;
    timer = setTimeout(() => entries.has(button) && !button.disabled ? openMore(button) : closeMore(), opened ? 220 : 110);
  }

  for (const menu of [root, more]) {
    menu.addEventListener('click', choose);
    menu.addEventListener('keydown', keys);
    menu.addEventListener('pointerover', over);
    menu.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  root.addEventListener('scroll', closeMore, { passive: true });
  document.addEventListener('pointerdown', (event) => { if (!root.contains(event.target) && !more.contains(event.target)) close(); }, true);
  window.addEventListener('blur', close);
  window.addEventListener('resize', close);
  return { open, close, get opened() { return !root.hidden; } };
}
