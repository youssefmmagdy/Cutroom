// The presets of the user: items of a timeline that were saved, as cards in the Templates tab.
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const clock = (seconds) => seconds < 10 ? `${seconds.toFixed(1)} s` : `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

function make(kind, className, text) {
  const element = document.createElement(kind);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  if (kind === 'button') element.type = 'button';
  return element;
}

// `pick()` gives what is selected as a small project with a name to begin with. `place(preset)` puts one onto the timeline.
export function createOwnPresets({ bridge, flash, message, sure, pick, place }) {
  const dialog = $('preset-dialog');
  let list = [];
  let shown;
  // What the window is open for: new items, or the preset that gets another name.
  let waiting;

  async function load() {
    try { list = await bridge.presets('list'); paint(); } catch (error) { flash(message(error), true); }
  }

  function ask(next, name) {
    waiting = next;
    $('preset-title').textContent = next.id ? 'Rename preset' : 'Save preset';
    $('preset-note').hidden = Boolean(next.id);
    $('preset-save').textContent = next.id ? 'Rename' : 'Save';
    $('preset-save').disabled = false;
    $('preset-name').value = name;
    dialog.showModal();
    $('preset-name').select();
  }

  function save() {
    const made = pick();
    if (made) ask({ project: made.project }, made.name);
  }

  $('preset-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const { id, project } = waiting;
    const name = $('preset-name').value.trim();
    if (!name) return;
    $('preset-save').disabled = true;
    try {
      list = id ? await bridge.presets('rename', id, name) : await bridge.presets('save', name, project);
      dialog.close();
      flash(id ? 'Renamed.' : `Saved “${name}”. You find it under Templates, in every project.`);
      paint();
    } catch (error) { flash(message(error), true); }
    finally { $('preset-save').disabled = false; }
  });

  async function add({ id, name }) {
    try { place(await bridge.presets('open', id)); } catch (error) { flash(message(error) || `“${name}” could not be opened.`, true); }
  }

  async function remove({ id, name }) {
    if (!await sure(`Delete “${name}”?`, 'Projects that use it stay as they are.')) return;
    try { list = await bridge.presets('remove', id); paint(); } catch (error) { flash(message(error), true); }
  }

  function card(preset) {
    const { name, picture, kind, text, length, count } = preset;
    const holder = make('div', 'look-card own-preset');
    const button = make('button', 'library-card');
    button.title = `${name} · ${count} ${count === 1 ? 'item' : 'items'}. Click to add it at the playhead`;
    const art = make('span', 'preset-art');
    if (picture) art.append(Object.assign(make('img'), { src: picture, alt: '', draggable: false }));
    else if (text) art.append(Object.assign(make('span', 'preset-text', text), { dir: 'auto' }));
    else art.innerHTML = `<i class="dynamic-icon">${icon(kind === 'audio' ? 'wave' : 'film')}</i>`;
    art.append(make('span', 'preset-time', clock(length)));
    button.append(art, Object.assign(make('strong', '', name), { dir: 'auto' }));
    button.addEventListener('click', () => add(preset));
    const tools = make('div', 'preset-tools');
    for (const [glyph, label, work] of [['edit', 'Rename', () => ask({ id: preset.id }, name)], ['trash', 'Delete', () => remove(preset)]]) {
      const tool = make('button', 'icon-button');
      tool.title = label;
      tool.setAttribute('aria-label', `${label} ${name}`);
      tool.innerHTML = `<i class="dynamic-icon">${icon(glyph)}</i>`;
      tool.addEventListener('click', work);
      tools.append(tool);
    }
    holder.append(button, tools);
    return holder;
  }

  function paint() {
    if (!shown?.isConnected) return;
    const grid = make('div', 'library-grid looks');
    grid.append(...list.map(card));
    shown.replaceChildren(make('h2', '', 'My presets'), list.length ? grid : make('p', '', 'Right-click something on the timeline and choose “Save preset”. It waits here for you, in every project.'));
  }

  // The part at the top of the Templates tab. It fills itself a moment later.
  function section() {
    shown = make('section', 'own-presets');
    requestAnimationFrame(() => { paint(); load(); });
    return [shown];
  }

  return { save, section };
}
