// The cards of all caption looks: the ready-made ones in groups, and the ones that a person saved. A card plays its look on a few words.
import { applyCaptionLook, applyOwnLook, captionLook, captionLooks, ownLook, templateGroups } from './caption-looks.js';
import { rhythmOf } from './caption-rhythm.js';
import { drawnCaption } from './caption-second.js';
import { normalizeCaptionAppearance, projectCaptionAppearance } from './caption-styles.js';
import { cardFilter, drawWhenSeen } from './style-cards.js';
import { createTextBlock } from './text-layer.js';

const $ = (id) => document.getElementById(id);
const make = (tag, className, textContent = '') => Object.assign(document.createElement(tag), { className, textContent });
const mine = 'Mine';

// `presets` answers and changes what the person saved: list(), save(name, appearance, rhythm), remove(name).
export function createCaptionCards({ project, commit, aspect, duration, busy, playhead, seek, flash, message, chosen, presets }) {
  const grid = $('caption-looks');
  const wears = new Map();

  function lookCard({ name, detail, sample, sampleSecond, keys }, wear, apply) {
    const card = Object.assign(make('button', 'caption-look-card'), { type: 'button', title: detail });
    const stage = make('span', 'text-stage');
    const block = createTextBlock();
    const pieces = [...sample.matchAll(/\S+/g)];
    const length = 0.4 + pieces.length * 0.45;
    const cue = { text: sample, start: 0, end: length, ...(sampleSecond && { second: sampleSecond }), words: pieces.map((piece, index) => ({ from: piece.index, to: piece.index + piece[0].length, start: 0.1 + index * 0.45, end: 0.5 + index * 0.45 })) };
    // The words in capitals are the ones that matter in the example.
    const look = wear(1, keys ? { keywords: sample.match(/\p{Lu}{3,}/gu) ?? [] } : {});
    const item = drawnCaption(cue, look);
    const appearance = normalizeCaptionAppearance({ ...look, layout: { angle: look.layout.angle, scale: look.layout.scale * (sample.length > 6 ? 2.5 : 1.9), x: 50, y: 50, alignment: 5 } });
    // The second word is the one that is said on the still picture. A look that writes its words is nearly done there.
    const still = ['words', 'type', 'typeCursor'].includes(look.animation) ? length - 0.3 : Math.max(0.1 + 0.45 * Math.min(1, pieces.length - 1) + 0.2, look.inParts?.time ?? 0);
    let turn = 0;
    stage.append(block.element);
    drawWhenSeen(stage, () => block.paint(item, appearance, still));
    card.append(stage, make('small', '', name));
    const stop = () => { turn++; block.paint(item, appearance, still); };
    const play = () => {
      const own = ++turn;
      const from = performance.now();
      const step = (now) => {
        if (own !== turn) return;
        if (!card.isConnected) { stop(); return; }
        block.paint(item, appearance, Math.max(0, now - from) / 1000 % length);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    for (const start of ['pointerenter', 'focus']) card.addEventListener(start, play);
    for (const end of ['pointerleave', 'blur']) card.addEventListener(end, stop);
    card.addEventListener('click', () => {
      if (busy()) return;
      const current = project();
      const next = apply(current, { aspect: aspect(), duration: duration() });
      if (next.captions.length > 20000) { flash('That would be more than 20,000 captions. Choose a look with more words at once.', true); return; }
      chosen();
      commit(next);
      // Somebody who chooses a look wants to see it.
      const [first] = next.captions;
      const now = playhead();
      const shown = next.captions.find(({ start, end }) => now >= start && now < end);
      if (first && (!shown || now < shown.start + 0.4)) { const { start, end } = shown ?? first; seek(Math.min(end - 0.05, start + 0.45)); }
      const lonely = sampleSecond && next.captions.length && !next.captions.some(({ second }) => second);
      flash(current.captions.length ? `${name}: every caption has this look now.${lonely ? ' Add the second language under Translate in the captions panel.' : ''} Ctrl+Z brings the old one back.` : `${name}: your next captions get this look.`);
    });
    wears.set(card, { wear, style: look.style });
    return card;
  }

  const cards = Object.entries(captionLooks).map(([id, look]) => {
    const element = lookCard(look, (shape, now) => captionLook(id, shape, now), (current, where) => applyCaptionLook(current, id, where));
    element.value = id;
    return { element, group: look.group, words: `${look.name} ${look.detail} ${look.group}` };
  });
  grid.append(...cards.map(({ element }) => element));
  const filter = cardFilter(cards, { what: 'looks', groups: [mine, ...templateGroups] });
  grid.before(filter);

  // The look of the captions as they are now, kept under a name.
  const form = make('form', 'own-look-form');
  const field = Object.assign(make('input', 'sticker-search'), { type: 'text', maxLength: 40, placeholder: 'Name for the look of my captions' });
  field.setAttribute('aria-label', field.placeholder);
  const save = Object.assign(make('button', 'button secondary', 'Save'), { type: 'submit', disabled: true, title: 'Keeps the look of your captions as a card in Mine' });
  form.append(field, save);
  grid.before(form);
  for (const event of ['change', 'input']) form.addEventListener(event, (input) => input.stopPropagation());
  field.addEventListener('input', () => { save.disabled = !field.value.trim(); });
  let compared;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = field.value.trim();
    if (!name || busy()) return;
    save.disabled = true;
    try {
      const current = project();
      await presets.save(name, projectCaptionAppearance(current), rhythmOf(current.captions));
      field.value = '';
      [...filter.querySelectorAll('button')].find(({ textContent }) => textContent === mine)?.click();
      flash(`“${name}” is saved. You find it under ${mine} in every project.`);
    } catch (error) { flash(message(error), true); save.disabled = false; }
  });

  function showOwn(list) {
    for (const entry of cards.filter(({ group }) => group === mine)) { entry.element.remove(); wears.delete(entry.element.firstChild); cards.splice(cards.indexOf(entry), 1); }
    const own = list.map(({ name, appearance, rhythm }) => {
      const holder = make('div', 'own-preset');
      const wear = (shape, now) => ownLook(appearance, shape, now);
      const gone = Object.assign(make('button', 'preset-gone', '×'), { type: 'button', title: `Delete “${name}”` });
      gone.setAttribute('aria-label', gone.title);
      gone.addEventListener('click', async () => {
        if (busy()) return;
        try { await presets.remove(name); flash(`“${name}” is deleted. Your captions stay as they are.`); } catch (error) { flash(message(error), true); }
      });
      holder.append(lookCard({ name, detail: 'A look that you saved', sample: 'Your OWN look' }, wear, (current, where) => applyOwnLook(current, { appearance, rhythm }, where)), gone);
      return { element: holder, group: mine, words: `${name} ${mine}` };
    });
    cards.unshift(...own);
    grid.prepend(...own.map(({ element }) => element));
    compared = undefined;
    filter.querySelector('input').dispatchEvent(new Event('input'));
    render();
  }

  // There are many cards, so they are only compared when the look of the captions is another one.
  function render() {
    grid.inert = busy();
    const now = projectCaptionAppearance(project());
    const shape = aspect();
    const key = JSON.stringify([now, shape]);
    if (key === compared) return;
    compared = key;
    const own = JSON.stringify(now);
    for (const [card, { wear, style }] of wears) card.setAttribute('aria-pressed', String(style === now.style && JSON.stringify(wear(shape, now)) === own));
  }

  return { render, showOwn };
}
