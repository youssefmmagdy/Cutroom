// The keyboard shortcuts: which key does what, and the window where they can be changed.
const $ = (id) => document.getElementById(id);
const place = 'shortcuts';

export const commands = {
  play: ['Playing', 'Play / pause', 'Space'], backward: ['Playing', 'Play backwards, press again for faster', 'J'], stop: ['Playing', 'Stop', 'K'], forward: ['Playing', 'Play, press again for faster', 'L'],
  'previous-frame': ['Playing', 'One frame back', 'Left'], 'next-frame': ['Playing', 'One frame on', 'Right'], 'previous-cut': ['Playing', 'Previous cut', 'Up'], 'next-cut': ['Playing', 'Next cut', 'Down'],
  start: ['Playing', 'Go to the start', 'Home'], end: ['Playing', 'Go to the end', 'End'],
  split: ['Cutting', 'Split at the playhead', 'Ctrl+B', 'S'], 'remove-left': ['Cutting', 'Remove what is left of the playhead', 'Q'], 'remove-right': ['Cutting', 'Remove what is right of the playhead', 'W'],
  'mark-in': ['Cutting', 'Start the clip at the playhead', 'I'], 'mark-out': ['Cutting', 'End the clip at the playhead', 'O'],
  'slip-back': ['Cutting', 'Show one frame earlier inside the clip', 'Alt+Left'], 'slip-on': ['Cutting', 'Show one frame later inside the clip', 'Alt+Right'],
  freeze: ['Cutting', 'Freeze the frame at the playhead', 'F'], 'close-gap': ['Cutting', 'Close the gap at the playhead', 'Shift+Delete'], 'close-all-gaps': ['Cutting', 'Close all gaps', ''], off: ['Cutting', 'Deactivate what is selected, or activate it again', 'V'],
  'source-insert': ['Source viewer', 'Insert the marked part at the playhead', ','], 'source-overwrite': ['Source viewer', 'Put the marked part in place of what is there', '.'],
  'source-top': ['Source viewer', 'Put the marked part on top of the picture', 'P'], 'source-fit': ['Source viewer', 'Fit the marked part into the gap or the range'], 'show-source': ['Source viewer', 'Show the file of the clip at the playhead', 'Shift+F'],
  'cut-here': ['Cutting', 'Move the nearest cut or edge to the playhead', 'E'], 'cut-view': ['Cutting', 'Show the two pictures at the nearest cut', 'T'], join: ['Cutting', 'Join clips that are one running shot', 'U'],
  extract: ['Cutting', 'Extract the audio of a video', 'Ctrl+Shift+S'], delete: ['Cutting', 'Remove what is selected', 'Delete', 'Backspace'],
  'select-all': ['Selecting', 'Select everything', 'Ctrl+A'], 'select-after': ['Selecting', 'Select everything after the playhead', 'A'],
  group: ['Selecting', 'Group what is selected', 'Ctrl+G'], ungroup: ['Selecting', 'Ungroup, or unlink sound from its picture', 'Ctrl+Shift+G'],
  compound: ['Selecting', 'Make a compound clip of what is selected', 'Alt+G'], 'undo-compound': ['Selecting', 'Uncompound', 'Alt+Shift+G'],
  cut: ['Copying', 'Cut', 'Ctrl+X'], copy: ['Copying', 'Copy', 'Ctrl+C'], paste: ['Copying', 'Paste', 'Ctrl+V'], duplicate: ['Copying', 'Duplicate', 'Ctrl+D'],
  'copy-look': ['Copying', 'Copy the attributes (the look) of a clip', 'Ctrl+Shift+C'], 'paste-look': ['Copying', 'Paste the attributes', 'Ctrl+Shift+V'],
  'previous-key': ['Marks', 'Previous keyframe', '['], 'next-key': ['Marks', 'Next keyframe', ']'], marker: ['Marks', 'Add or remove a marker', 'M'], record: ['Marks', 'Record your voice / stop', 'R'], 'record-screen': ['Project', 'Record the screen or the camera', 'Ctrl+Shift+R'],
  'range-start': ['Range', 'Start the range at the playhead', 'Shift+I'], 'range-end': ['Range', 'End the range at the playhead', 'Shift+O'], 'range-around': ['Range', 'Range around what is selected', 'Shift+X'], 'range-clear': ['Range', 'Remove the range', 'Alt+X'],
  guides: ['View', 'Show or hide the guides', 'G'], scopes: ['View', 'Show or hide the color scopes', 'Shift+V'], compare: ['View', 'Before and after: the picture without its color', 'Shift+D'], cameras: ['View', 'Show or hide the cameras of a multi-camera clip', 'Shift+C'],
  'zoom-in': ['View', 'Zoom in on the timeline', 'Ctrl+Plus', 'Ctrl+='], 'zoom-out': ['View', 'Zoom out of the timeline', 'Ctrl+-'], 'zoom-fit': ['View', 'Show the whole timeline', 'Shift+Z'],
  snap: ['View', 'Snapping on or off', 'N'], 'scrub-sound': ['View', 'Sound while scrubbing on or off', 'Shift+S'], fullscreen: ['View', 'Full screen preview', 'Ctrl+Shift+F'], 'second-screen': ['View', 'Preview on a second screen', 'Ctrl+Shift+P'],
  search: ['Project', 'Search for everything', 'Ctrl+K'], undo: ['Project', 'Undo', 'Ctrl+Z'], redo: ['Project', 'Redo', 'Ctrl+Shift+Z', 'Ctrl+Y'], edits: ['Project', 'Past edits', 'Ctrl+Shift+H'], 'keep-state': ['Project', 'Keep this state under a name'], import: ['Project', 'Import media', 'Ctrl+I'], save: ['Project', 'Save', 'Ctrl+S'], 'save-as': ['Project', 'Save as', 'Ctrl+Alt+S'],
  new: ['Project', 'New project', 'Ctrl+N'], open: ['Project', 'Open a project', 'Ctrl+O'], shortcuts: ['Project', 'Show this window', '?']
};
const usual = (id) => commands[id].slice(2);

const names = { ' ': 'Space', arrowleft: 'Left', arrowright: 'Right', arrowup: 'Up', arrowdown: 'Down', delete: 'Delete', backspace: 'Backspace', home: 'Home', end: 'End', pageup: 'Page Up', pagedown: 'Page Down', insert: 'Insert', '+': 'Plus' };
const signs = { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', Minus: '-', Equal: '=' };
// The name of a pressed key, such as Ctrl+Shift+Z, or '' for keys that cannot be a shortcut.
export function keyName({ key, code = '', ctrlKey, metaKey, altKey, shiftKey }) {
  let name = key;
  // Shortcuts follow the physical key when the keyboard layout is not Latin, such as Arabic.
  if (/^Key[A-Z]$/.test(code) && !/^[a-z]$/i.test(key)) name = code.slice(3);
  else if (/^Digit\d$/.test(code) && !/^[ -~]$/.test(key)) name = code.slice(5);
  else if (signs[code] && !/^[ -~]$/.test(key)) name = signs[code];
  name = names[name.toLowerCase()] ?? (/^F\d{1,2}$/.test(name) ? name : name.length === 1 ? name.toUpperCase() : '');
  if (!name) return '';
  // Signs such as ? already need Shift on many keyboards.
  const shifted = shiftKey && name !== 'Plus' && (name.length > 1 || /[A-Z]/.test(name));
  return `${ctrlKey || metaKey ? 'Ctrl+' : ''}${altKey ? 'Alt+' : ''}${shifted ? 'Shift+' : ''}${name}`;
}
const shown = (key) => key.replaceAll('+', ' ').replace(/\bLeft$/, '←').replace(/\bRight$/, '→').replace(/\bUp$/, '↑').replace(/\bDown$/, '↓').replace(/\bPlus$/, '+');

// Only real choices of the user are kept: a list of keys for a command that differs from the usual one.
export function cleanChoices(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, keys]) => Object.hasOwn(commands, id) && Array.isArray(keys) && keys.length < 4 && keys.every((key) => typeof key === 'string' && key && key.length < 30)));
}
// The keys of a command now. A key that the user gave to another command is not a usual one any more, also when a new version brings it.
export function keysFor(choices, id) {
  if (choices[id]) return choices[id];
  const taken = new Set(Object.values(choices).flat());
  return usual(id).filter((key) => !taken.has(key));
}
// A key does one thing, so it leaves the command that had it.
export function chooseKey(choices, id, key) {
  const next = { ...choices, [id]: [key] };
  const lost = Object.keys(commands).filter((other) => other !== id && (choices[other] ?? usual(other)).includes(key));
  for (const other of lost) next[other] = (choices[other] ?? usual(other)).filter((item) => item !== key);
  return { choices: next, lost };
}

export function createShortcuts() {
  let choices = {};
  try { choices = cleanChoices(JSON.parse(localStorage.getItem(place))); } catch {}
  let waiting;
  let note = '';
  const keysOf = (id) => keysFor(choices, id);
  const label = (id) => keysOf(id).map(shown).join(' or ');

  // Buttons and menus show the key that works now.
  function paintLabels() {
    for (const item of document.querySelectorAll('[data-command]')) {
      const text = label(item.dataset.command);
      const kbd = item.querySelector('kbd');
      if (kbd) { kbd.textContent = shown(keysOf(item.dataset.command)[0] ?? ''); kbd.hidden = !text; }
      else item.title = `${item.title.replace(/ \(.*\)$/, '')}${text ? ` (${text})` : ''}`;
    }
  }

  function render() {
    const sections = Map.groupBy(Object.keys(commands), (id) => commands[id][0]);
    $('shortcuts-keys').replaceChildren(...[...sections].flatMap(([name, ids]) => {
      const heading = document.createElement('h3');
      heading.textContent = name;
      const list = document.createElement('dl');
      list.className = 'shortcuts-list';
      list.append(...ids.map((id) => {
        const row = document.createElement('div');
        const term = document.createElement('dt');
        term.textContent = commands[id][1];
        const value = document.createElement('dd');
        const change = document.createElement('button');
        change.type = 'button';
        change.className = 'key-choice';
        change.dataset.change = id;
        change.title = 'Click, then press another key';
        change.setAttribute('aria-label', `${commands[id][1]}: ${label(id) || 'no key'}. Change`);
        const keys = waiting === id ? ['Press a key…'] : keysOf(id).map(shown);
        for (const key of keys.length ? keys : ['None']) { const kbd = document.createElement('kbd'); kbd.textContent = key; change.append(kbd); }
        change.classList.toggle('waiting', waiting === id);
        value.append(change);
        if (choices[id]) {
          const back = document.createElement('button');
          back.type = 'button';
          back.className = 'key-back';
          back.dataset.back = id;
          back.textContent = 'Reset';
          value.append(back);
        }
        row.append(term, value);
        return row;
      }));
      return [heading, list];
    }));
    $('shortcuts-reset').disabled = !Object.keys(choices).length;
    $('shortcuts-note').textContent = note || 'Click a key to change it. Esc stops.';
  }

  function keep(next) {
    choices = Object.fromEntries(Object.entries(next).filter(([id, keys]) => keys.join() !== usual(id).join()));
    if (Object.keys(choices).length) localStorage.setItem(place, JSON.stringify(choices)); else localStorage.removeItem(place);
    waiting = undefined;
    render();
    paintLabels();
  }
  function choose(id, keys) {
    let result = { ...choices };
    const lost = [];
    result[id] = [];
    for (const key of keys) {
      const step = chooseKey(result, id, key);
      lost.push(...step.lost);
      result = step.choices;
    }
    result[id] = keys;
    note = lost.length ? `“${commands[lost[0]][1]}” used that key before${(result[lost[0]] ?? []).length ? '' : ' and has none now'}.` : '';
    keep(result);
  }

  $('shortcuts-keys').addEventListener('click', (event) => {
    const { change, back } = event.target.closest('button')?.dataset ?? {};
    if (back) choose(back, usual(back));
    else if (change) { waiting = waiting === change ? undefined : change; note = ''; render(); $('shortcuts-keys').querySelector(`[data-change="${change}"]`).focus(); }
  });
  $('shortcuts-reset').addEventListener('click', () => { note = 'All keys are back to the usual ones.'; keep({}); });
  $('shortcuts-dialog').addEventListener('close', () => { waiting = undefined; });
  window.addEventListener('keydown', (event) => {
    if (!waiting || !$('shortcuts-dialog').open) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === 'Escape') { waiting = undefined; render(); return; }
    const key = keyName(event);
    if (key) choose(waiting, [key]);
  }, true);
  paintLabels();

  return {
    label, paint: paintLabels,
    // The key that a menu shows beside an entry.
    key: (id) => shown(keysOf(id)[0] ?? ''),
    open() { note = ''; waiting = undefined; render(); $('shortcuts-dialog').showModal(); },
    commandFor(event) { const key = keyName(event); return key && Object.keys(commands).find((id) => keysOf(id).includes(key)); }
  };
}
