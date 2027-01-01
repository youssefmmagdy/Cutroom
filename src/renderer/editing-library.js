import { createAudioLibrary } from './audio-library.js';
import { icon } from './icons.js';
import { createTabStrip, rollSideways } from './tab-strip.js';
import { createLookCards } from './look-cards.js';
import { createStickerCards } from './sticker-cards.js';

const card = (id, name, detail, glyph) => ({ id, name, detail, glyph });
const library = {
  media: { title: 'Media library' },
  audio: { title: 'Audio library', heading: 'Clip audio', hint: 'Select a clip with sound to change its mix.',
    cards: [
      card('fade', 'Soft edges', 'Fade in and out', 'wave'),
      card('unfade', 'Clear fades', 'Remove both fades', 'x'),
      card('bed', 'Background level', 'Set volume to 25%', 'volume'),
      card('full', 'Full level', 'Set volume to 100%', 'volume')
    ] },
  text: { title: 'Text', looks: 'texts', hint: 'Click to add text at the playhead, or drag it to the timeline. Choose its style at the top right.',
    cards: [card('text', 'Add text', 'At the playhead', 'text'), card('brand', 'Brand kit', 'Your colors, font and logo', 'palette')] },
  templates: { title: 'Templates', looks: 'templates', hint: 'Choose one and your videos and photos become a finished video, with text and transitions. Every part stays yours to change, and you can add your own music. Mark some media first to use only those.' },
  layouts: { title: 'Layouts', looks: true, hint: 'Select two to nine clips or pictures on the timeline and click a layout. With nothing selected it takes the pictures at the playhead. Nothing is cut, and every picture stays a clip of its own.' },
  stickers: { title: 'Stickers', groups: true },
  transitions: { title: 'Transitions', looks: true, hint: 'Click one for the cut nearest to the playhead, or drag it onto a cut.' },
  moves: { title: 'Moves', looks: true, hint: 'What film and social editors are known for, in one click at the playhead. It plays once, and every part stays yours to change.' },
  captions: { title: 'Captions', hint: 'Generate from speech, add a cue, or style the caption track.',
    cards: [
      card('auto', 'Auto captions', 'Choose a language and generate', 'wave'),
      card('manual', 'Add caption', 'Insert at the playhead', 'plus'),
      card('appearance', 'Appearance', 'Style captions and save presets', 'sliders'),
      card('load-srt', 'Load SRT or VTT', 'Replace the captions with a file', 'plus'),
      card('srt', 'Save SRT', 'Export timed subtitles', 'export')
    ] },
  talk: { title: 'Speech' },
  check: { title: 'Check my video' },
  effects: { title: 'Effects', looks: true, hint: 'Click to add at the playhead, or drag to the timeline. An effect changes every video row below it.' },
  filters: { title: 'Filters', looks: true, hint: 'Click to add at the playhead, or drag to the timeline. Filters on separate rows stack.' },
  canvas: { title: 'Canvas', hint: 'Choose the shape of your preview and export.',
    cards: [
      card('source', 'Match source', 'Use the first source ratio', 'fit'),
      card('landscape', 'Landscape', '16:9', '=▭'),
      card('portrait', 'Vertical', '9:16', '=▯'),
      card('square', 'Square', '1:1', '=□'),
      card('social', 'Social portrait', '4:5', '=▯'),
      card('custom', 'Custom', 'Set width and height', 'sliders')
    ] }
};

// The cards that are no looks, by tab. The search finds them too.
export const libraryCards = library;

// `extra` can add a part of its own at the top of a tab, and `shown` can work on a tab once it is built.
export function createEditingLibrary({ change, apply, drag, sample, busy, own, frame, spacing, extra = {}, shown = {} }) {
  const lookCards = createLookCards({ apply, drag, sample, frame, spacing, busy });
  const stickerCards = createStickerCards({ apply, drag });
  const get = (id) => document.getElementById(id);
  const tablist = document.querySelector('.library-tabs');
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const content = get('library-panel');
  const tools = get('library-tools');
  let active = tabs[0];
  const audio = createAudioLibrary({ apply, drag, own, mix: () => showSection('audio', library.audio) });

  function makeCard(type, { id, name, detail, glyph }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'library-card';
    const art = document.createElement('span');
    art.className = 'library-art';
    art.setAttribute('aria-hidden', 'true');
    if (glyph.startsWith('=')) art.textContent = glyph.slice(1);
    else art.innerHTML = icon(glyph);
    const label = document.createElement('strong');
    label.textContent = name;
    button.append(art, label);
    if (detail) {
      const summary = document.createElement('small');
      summary.textContent = detail;
      button.append(summary);
    }
    if (type === 'text' && id === 'text') {
      button.draggable = true;
      button.dataset.card = `${type}:${id}`;
      button.addEventListener('dragstart', (event) => { drag(type, id, event.dataTransfer); });
    }
    button.addEventListener('click', () => apply(type, id));
    return button;
  }

  function showSection(type, { heading, hint, cards }) {
    const parts = [];
    if (heading) {
      const label = document.createElement('h2');
      label.textContent = heading;
      parts.push(label);
    }
    const description = note(hint);
    const grid = document.createElement('div');
    grid.className = 'library-grid';
    grid.append(...cards.map((entry) => makeCard(type, entry)));
    return [...parts, description, grid];
  }

  function note(text) {
    const description = document.createElement('p');
    description.textContent = text;
    return description;
  }

  // `again` draws the open tab anew.
  function select(tab, again) {
    if (tab === active && !again) return;
    active.setAttribute('aria-selected', 'false');
    active.tabIndex = -1;
    active = tab;
    active.setAttribute('aria-selected', 'true');
    active.tabIndex = 0;
    const type = tab.dataset.library;
    const { title, groups, looks, ...section } = library[type];
    audio.close();
    lookCards.stop();
    stickerCards.stop();
    content.setAttribute('aria-labelledby', tab.id);
    content.scrollTop = 0;
    get('media-title').textContent = title;
    get('library-sources').hidden = get('media-count').hidden = type !== 'media' && type !== 'audio';
    get('library-import-label').textContent = type === 'audio' ? 'Import audio' : 'Import media';
    tools.hidden = !section.cards && !groups && !looks;
    tools.replaceChildren(...extra[type]?.() ?? [], ...groups ? stickerCards.show() : looks ? [...section.cards ? showSection(type, section) : [note(section.hint)], ...lookCards.show(looks === true ? type : looks)] : section.cards ? showSection(type, section) : []);
    shown[type]?.(tools);
    change(type);
    if (type === 'audio') audio.open();
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    content.scrollTop = 0;
  }

  for (const tab of tabs) tab.addEventListener('click', () => select(tab));

  // The tabs and the groups stay in one row that scrolls sideways.
  createTabStrip(tablist);
  rollSideways(tablist.closest('.media-panel'), '.library-tabs, .look-groups');
  return { drag, stop: audio.stop, showOwnSounds: audio.setOwn, showAudio: audio.show, select: (type) => select(get('library-' + type)),
    // Draws the cards of an open tab anew, or with `order` the whole tab.
    redraw(type, order) { if (active.dataset.library === type) { if (order) select(active, true); else lookCards.repaint(); } } };
}
