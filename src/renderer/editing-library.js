import { icon } from './icons.js';
import { createLookCards } from './look-cards.js';
import { soundGroups, sounds, soundUrl } from './sound-library.js';
import { shapeInks, shapes } from './shape-library.js';
import { stickerGroups } from './sticker-library.js';
import { normalizeCaptionAppearance } from './caption-styles.js';
import { paintStyle } from './text-layer.js';

const readable = (name) => name[0].toUpperCase() + name.slice(1);
const card = (id, name, detail, glyph) => ({ id, name, detail, glyph });
const library = {
  media: { title: 'Media library' },
  audio: { title: 'Audio library', sounds: Object.entries(soundGroups).map(([group, name]) => ({ group, name,
    cards: Object.entries(sounds).filter(([, sound]) => sound.group === group)
      .map(([id, sound]) => ({ ...card(id, sound.name, sound.detail, sound.music ? 'wave' : 'volume'), listen: soundUrl(id) })) })),
    heading: 'Clip audio', hint: 'Select a clip with sound to change its mix.',
    cards: [
      card('fade', 'Soft edges', 'Fade in and out', 'wave'),
      card('unfade', 'Clear fades', 'Remove both fades', 'x'),
      card('bed', 'Background level', 'Set volume to 25%', 'volume'),
      card('full', 'Full level', 'Set volume to 100%', 'volume')
    ] },
  text: { title: 'Text', looks: 'texts', hint: 'Click to add text at the playhead, or drag it to the timeline. Choose its style at the top right.',
    cards: [card('text', 'Add text', 'At the playhead', 'text')] },
  templates: { title: 'Templates', looks: 'templates', hint: 'Choose one and your videos and photos become a finished video, with music, text and transitions. Every part stays yours to change. Mark some media first to use only those.' },
  stickers: { title: 'Stickers', groups: stickerGroups },
  transitions: { title: 'Transitions', looks: true, hint: 'Click one for the cut nearest to the playhead, or drag it onto a cut.' },
  captions: { title: 'Captions', hint: 'Generate from speech, add a cue, or style the caption track.',
    cards: [
      card('auto', 'Auto captions', 'Choose a language and generate', 'wave'),
      card('manual', 'Add caption', 'Insert at the playhead', 'plus'),
      card('appearance', 'Appearance', 'Style captions and save presets', 'sliders'),
      card('load-srt', 'Load SRT or VTT', 'Replace the captions with a file', 'plus'),
      card('srt', 'Save SRT', 'Export timed subtitles', 'export')
    ] },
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

export function createEditingLibrary({ change, apply, drag, sample, own, plain }) {
  const lookCards = createLookCards({ apply, drag, sample });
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

  function makeCard(type, { id, name, detail, glyph, listen: url, remove }) {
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
    if (url || type === 'text') {
      button.draggable = true;
      button.addEventListener('dragstart', (event) => { listening?.pause(); drag(url ? 'sounds' : type, id, event.dataTransfer); });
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
    if (remove) {
      const away = document.createElement('button');
      away.type = 'button';
      away.className = 'sound-remove';
      away.title = `Remove ${name} from your sounds. Projects that use it keep it.`;
      away.setAttribute('aria-label', away.title);
      away.innerHTML = `<i class="dynamic-icon">${icon('x')}</i>`;
      away.addEventListener('click', () => { listening?.pause(); remove(); });
      holder.append(away);
    }
    return holder;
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

  // Sound effects and music in groups, with the sounds a person keeps for all projects on top.
  let soundGroup = 'all';
  let showOwn = () => {};
  function showSounds(groups, section) {
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'sticker-search';
    search.placeholder = 'Search sounds';
    search.setAttribute('aria-label', 'Search sounds');
    const chips = document.createElement('div');
    chips.className = 'look-groups';
    const nothing = note('No sound has this name.');
    const part = (group, name, ...content) => {
      const element = document.createElement('section');
      element.className = 'sound-group';
      element.dataset.group = group;
      const heading = document.createElement('h2');
      heading.textContent = name;
      element.append(heading, ...content);
      return element;
    };
    const fill = (grid, cards) => grid.replaceChildren(...cards.map((entry) => {
      const made = makeCard('sounds', entry);
      if (sounds[entry.id]?.instruments) made.dataset.instruments = '';
      made.dataset.search = `${entry.name} ${entry.detail}`.toLowerCase();
      return made;
    }));
    const gridOf = (cards) => {
      const grid = document.createElement('div');
      grid.className = 'library-grid';
      fill(grid, cards);
      return grid;
    };

    const mine = gridOf([]);
    const about = note('');
    const row = (...content) => {
      const element = document.createElement('div');
      element.className = 'own-sounds';
      element.append(...content);
      return element;
    };
    const button = (label, work) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'button secondary';
      element.textContent = label;
      element.addEventListener('click', async () => {
        const list = await work();
        if (list) showMine(list);
      });
      return element;
    };
    const buttons = row(button('Add sounds', () => own.add(false)), button('Keep selected', own.keep));
    buttons.lastChild.title = 'Keep the audio files you selected above for all projects';
    const halal = gridOf([]);
    const halalButtons = row(button('Add halal tracks', () => own.add(true)));
    const cardsOf = (list, glyph) => list.map(({ key, name, duration }) => ({ ...card(`mine-${key}`, name, duration < 1 ? 'Under a second' : `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}`, glyph),
        listen: soundUrl(`mine-${key}`), remove: async () => { const left = await own.remove(key); if (left) showMine(left); } }));
    const showMine = (list) => {
      const others = list.filter((sound) => !sound.halal);
      about.textContent = others.length ? 'Ready in every project.' : 'Sound files you add here are ready in every project.';
      fill(mine, cardsOf(others, 'volume'));
      fill(halal, cardsOf(list.filter((sound) => sound.halal), 'wave'));
      paint();
    };

    const only = document.createElement('label');
    only.className = 'check-setting no-instruments';
    only.title = 'Hides sounds with musical instruments. Templates then come without music, and the AI chat uses only your halal tracks.';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = plain.get();
    box.addEventListener('change', () => {
      plain.set(box.checked);
      if (box.checked && soundGroup === 'music') soundGroup = 'halal';
      listening?.pause();
      paint();
    });
    only.append(box, ' No instruments, also in templates and AI chat');
    const parts = [part('mine', 'Your sounds', about, buttons, mine), ...groups.map(({ group, name, cards }) => part(group, name,
      ...group === 'halal' ? [note('Your own nasheeds and vocal backgrounds, ready in every project. Check that you may use them in your videos.'), halalButtons, halal] : [gridOf(cards)])),
      part('mix', section.heading, ...showSection('audio', { ...section, heading: '' }))];
    const paint = () => {
      const wanted = search.value.trim().toLowerCase();
      let any = false;
      for (const element of parts) {
        const { group } = element.dataset;
        const cards = [...element.querySelectorAll('.sound-card')];
        for (const entry of cards) entry.hidden = !entry.dataset.search.includes(wanted) || box.checked && 'instruments' in entry.dataset;
        const none = !cards.some((entry) => !entry.hidden);
        element.hidden = wanted ? none : soundGroup !== 'all' && soundGroup !== group || group !== 'mine' && cards.length > 0 && none;
        any ||= !element.hidden;
      }
      about.hidden = buttons.hidden = halalButtons.hidden = Boolean(wanted);
      chips.hidden = Boolean(wanted);
      nothing.hidden = any;
      for (const chip of chips.children) {
        chip.setAttribute('aria-pressed', String(chip.dataset.group === soundGroup));
        chip.hidden = box.checked && chip.dataset.group === 'music';
      }
    };
    for (const [group, name] of [['all', 'All'], ['mine', 'Yours'], ...groups.map((entry) => [entry.group, entry.name])]) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = name;
      chip.dataset.group = group;
      chip.addEventListener('click', () => { soundGroup = group; paint(); });
      chips.append(chip);
    }
    search.addEventListener('input', paint);
    showOwn = showMine;
    showMine([]);
    own.list().then(showMine, () => {});
    return [note('Click to listen. Press + to add at the playhead, or drag it to the timeline.'), search, only, chips, nothing, ...parts];
  }

  // Many small buttons in groups, with a search over all of them.
  function showStickers(groups) {
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'sticker-search';
    search.placeholder = 'Search stickers';
    search.setAttribute('aria-label', 'Search stickers');
    const jumps = document.createElement('div');
    jumps.className = 'sticker-jumps';
    const nothing = document.createElement('p');
    nothing.textContent = 'No sticker has this name.';
    nothing.hidden = true;
    const parts = groups.map(({ name, icon, items, wide }) => {
      const part = document.createElement('section');
      const heading = document.createElement('h2');
      heading.textContent = name;
      const grid = document.createElement('div');
      grid.className = `sticker-grid${wide ? ' wide' : ''}`;
      grid.append(...items.map((item) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'sticker caption-look';
        button.title = item.name;
        button.dataset.search = item.name.toLowerCase();
        button.draggable = true;
        if (item.shape) {
          button.className = 'sticker shape-sticker';
          button.dataset.ink = item.ink;
          button.innerHTML = shapes[item.shape].svg;
        } else {
          const ink = document.createElement('span');
          ink.className = 'caption-ink';
          ink.textContent = item.text;
          button.append(ink);
          paintStyle(button, normalizeCaptionAppearance(item.look));
          if (item.look.loop) button.dataset.loop = item.look.loop.kind;
        }
        button.addEventListener('click', () => apply('stickers', item.id));
        button.addEventListener('dragstart', (event) => drag('stickers', item.id, event.dataTransfer));
        return button;
      }));
      part.append(heading, ...(items[0].shape ? [inkChoice(grid)] : []), grid);
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.textContent = icon ?? items[0].text;
      jump.title = name;
      jump.setAttribute('aria-label', name);
      jump.addEventListener('click', () => part.scrollIntoView({ block: 'start' }));
      jumps.append(jump);
      return part;
    });
    search.addEventListener('input', () => {
      const wanted = search.value.trim().toLowerCase();
      for (const part of parts) {
        let found = 0;
        for (const button of part.querySelectorAll('.sticker')) {
          button.hidden = !button.dataset.search.includes(wanted);
          if (!button.hidden) found++;
        }
        part.hidden = !found;
      }
      jumps.hidden = Boolean(wanted);
      nothing.hidden = parts.some((part) => !part.hidden);
    });
    return [search, jumps, nothing, ...parts];
  }

  // Drawn stickers come in a few colors. One row of dots chooses which of them is shown.
  function inkChoice(grid) {
    const row = document.createElement('div');
    row.className = 'ink-choice';
    const choose = (ink) => {
      grid.dataset.ink = ink;
      for (const dot of row.children) dot.setAttribute('aria-pressed', String(dot.dataset.ink === ink));
    };
    row.append(...Object.entries(shapeInks).map(([ink, color]) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.dataset.ink = ink;
      dot.title = readable(ink);
      dot.setAttribute('aria-label', dot.title);
      dot.style.background = color;
      dot.addEventListener('click', () => choose(ink));
      return dot;
    }));
    choose('red');
    return row;
  }

  function select(tab) {
    if (tab === active) return;
    active.setAttribute('aria-selected', 'false');
    active.tabIndex = -1;
    active = tab;
    active.setAttribute('aria-selected', 'true');
    active.tabIndex = 0;
    const type = tab.dataset.library;
    const { title, sounds: soundParts, groups, looks, ...section } = library[type];
    listening?.pause();
    lookCards.stop();
    content.setAttribute('aria-labelledby', tab.id);
    content.scrollTop = 0;
    get('media-title').textContent = title;
    get('library-sources').hidden = get('media-count').hidden = type !== 'media' && type !== 'audio';
    get('library-import-label').textContent = type === 'audio' ? 'Import audio' : 'Import media';
    tools.hidden = !section.cards && !groups && !looks;
    tools.replaceChildren(...soundParts ? showSounds(soundParts, section) : groups ? showStickers(groups) : looks ? [...section.cards ? showSection(type, section) : [note(section.hint)], ...lookCards.show(looks === true ? type : looks)] : section.cards ? showSection(type, section) : []);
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
  return { stop: () => listening?.pause(), showOwnSounds: (list) => showOwn(list), select: (type) => select(get('library-' + type)) };
}
