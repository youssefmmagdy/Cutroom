import { icon } from './icons.js';
import { captionStyles, titlePresets } from './caption-styles.js';
import { effectPresets, filterPresets, transitionKinds } from './project-model.js';
import { sounds, soundUrl } from './sound-library.js';

export const stickers = {
  star: { name: 'Star', text: '★', color: '#ffd866' },
  heart: { name: 'Heart', text: '♥', color: '#ff829a' },
  arrow: { name: 'Arrow', text: '➜', color: '#d5f887' },
  check: { name: 'Check mark', text: '✓', color: '#9bf0bd' },
  sparkle: { name: 'Sparkle', text: '✦', color: '#cbb4ff' },
  alert: { name: 'Exclamation', text: '!', color: '#ffab76' }
};


const card = (id, name, detail, glyph, color) => ({ id, name, detail, glyph, color });
const library = {
  media: { title: 'Media library' },
  audio: { title: 'Audio library', sections: [true, false].map((music) => ({ heading: music ? 'Music' : 'Sound effects',
    hint: 'Click to listen. Press + to add at the playhead.',
    cards: Object.entries(sounds).filter(([, sound]) => Boolean(sound.music) === music)
      .map(([id, { name, detail }]) => ({ ...card(id, name, detail, music ? 'wave' : 'volume'), listen: soundUrl(id) })) })).reverse(),
    heading: 'Clip audio', hint: 'Select a clip with sound to change its mix.',
    cards: [
      card('fade', 'Soft edges', 'Fade in and out', 'wave'),
      card('unfade', 'Clear fades', 'Remove both fades', 'x'),
      card('bed', 'Background level', 'Set volume to 25%', 'volume'),
      card('full', 'Full level', 'Set volume to 100%', 'volume')
    ] },
  text: { title: 'Text templates', hint: 'Add an editable title at the playhead.',
    cards: Object.entries(titlePresets).map(([id, { label, text }]) => card(id, label, text, '=Aa')) },
  stickers: { title: 'Stickers', hint: 'Add a symbol at the playhead. Move, scale, or recolor it in the title editor.',
    cards: Object.entries(stickers).map(([id, { name, text, color }]) => card(id, name, '', '=' + text, color)) },
  transitions: { title: 'Transitions', hint: 'Select the outgoing clip on the main track, or move the playhead near a cut.',
    cards: Object.entries(transitionKinds).map(([id, { name, detail, overlap }]) => card(id, name, detail, overlap ? 'transition' : '=◐')) },
  captions: { title: 'Captions', hint: 'Generate from speech, add a cue, or style the caption track.',
    cards: [
      card('auto', 'Auto captions', 'Choose a language and generate', 'wave'),
      card('manual', 'Add caption', 'Insert at the playhead', 'plus'),
      card('appearance', 'Appearance', 'Style captions and save presets', 'sliders'),
      card('srt', 'Save SRT', 'Export timed subtitles', 'export')
    ] },
  effects: { title: 'Effects', hint: 'Adds an effect layer at the playhead. It changes every video track below it while it runs.',
    cards: Object.entries(effectPresets).map(([id, { name, detail, glyph }]) => card(id, name, detail, glyph)) },
  filters: { title: 'Filters', hint: 'Adds a filter layer at the playhead. Overlapping filters on separate tracks stack, like CapCut.',
    cards: Object.entries(filterPresets).map(([id, { name, detail, swatch }]) => card(id, name, detail, '=◉', swatch)) },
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

export function createEditingLibrary({ change, apply, drag }) {
  const get = (id) => document.getElementById(id);
  const tablist = document.querySelector('.library-tabs');
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const content = get('library-panel');
  const tools = get('library-tools');
  let active = tabs[0];

  let listening;

  function listen(url) {
    const again = listening?.src === url && !listening.paused;
    listening?.pause();
    if (again) return;
    listening = new Audio(url);
    listening.volume = 0.7;
    listening.play().catch(() => {});
  }

  function makeCard(type, { id, name, detail, glyph, color, listen: url }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'library-card';
    const art = document.createElement('span');
    art.className = 'library-art';
    art.setAttribute('aria-hidden', 'true');
    if (glyph.startsWith('=')) art.textContent = glyph.slice(1);
    else art.innerHTML = icon(glyph);
    if (color) art.style.color = color;
    if (type === 'text') art.style.color = captionStyles[titlePresets[id].appearance.style].color;
    const label = document.createElement('strong');
    label.textContent = name;
    button.append(art, label);
    if (detail) {
      const summary = document.createElement('small');
      summary.textContent = detail;
      button.append(summary);
    }
    if (['text', 'stickers', 'filters', 'effects', 'sounds'].includes(type)) {
      button.draggable = true;
      button.addEventListener('dragstart', (event) => { listening?.pause(); drag(type, id, event.dataTransfer); });
    }
    button.addEventListener('click', () => url ? listen(url) : apply(type, id));
    if (!url) return button;
    button.title = `Listen to ${name}`;
    const holder = document.createElement('div');
    holder.className = 'sound-card';
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'media-add';
    add.title = `Add ${name} at the playhead`;
    add.setAttribute('aria-label', add.title);
    add.innerHTML = `<i class="dynamic-icon">${icon('plus')}</i>`;
    add.addEventListener('click', () => { listening?.pause(); apply('sounds', id); });
    holder.append(button, add);
    return holder;
  }

  function showSection(type, { heading, hint, cards }) {
    const parts = [];
    if (heading) {
      const label = document.createElement('h2');
      label.textContent = heading;
      parts.push(label);
    }
    const description = document.createElement('p');
    description.textContent = hint;
    const grid = document.createElement('div');
    grid.className = 'library-grid';
    grid.append(...cards.map((entry) => makeCard(type, entry)));
    return [...parts, description, grid];
  }

  function select(tab) {
    if (tab === active) return;
    active.setAttribute('aria-selected', 'false');
    active.tabIndex = -1;
    active = tab;
    active.setAttribute('aria-selected', 'true');
    active.tabIndex = 0;
    const type = tab.dataset.library;
    const { title, sections = [], ...own } = library[type];
    listening?.pause();
    content.setAttribute('aria-labelledby', tab.id);
    content.scrollTop = 0;
    get('media-title').textContent = title;
    get('library-sources').hidden = get('media-count').hidden = type !== 'media' && type !== 'audio';
    get('library-import-label').textContent = type === 'audio' ? 'Import audio' : 'Import media';
    tools.hidden = !own.cards;
    tools.replaceChildren(...own.cards ? [...sections, own].flatMap((section) => showSection(type, section)) : []);
    change(type);
    content.scrollTop = 0;
  }

  for (const tab of tabs) tab.addEventListener('click', () => select(tab));
  tablist.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(active);
    const next = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length,
      Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(tabs[next]);
    tabs[next].focus();
  });
  return { stop: () => listening?.pause(), select: (type) => select(get('library-' + type)) };
}
