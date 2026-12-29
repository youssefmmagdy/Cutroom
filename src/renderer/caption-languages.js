// The second language in the captions panel: its text, which languages are shown, how the second line looks, and joining two captions.
import { captionShows, cleanSecond, cleanSecondLook, joinCaptions, languageNames, secondLimit, secondSizes, usualSecond } from './caption-second.js';
import { chooseFont, fillFonts } from './text-layer.js';

const $ = (id) => document.getElementById(id);
export const hasSecond = (captions) => captions.some(({ second }) => second);
export function languageOptions(select, { none, chosen } = {}) {
  select.replaceChildren(...(none ? [new Option(none, '')] : []), ...Object.entries(languageNames).map(([id, name]) => new Option(name, id)));
  if (chosen !== undefined) select.value = chosen;
}

const editor = `
  <label for="caption-second">Second language</label>
  <textarea id="caption-second" dir="auto" rows="1" maxlength="${secondLimit}" placeholder="No translation yet"></textarea>`;
const looks = `
  <summary><span class="fold-name">Second language</span></summary>
  <div class="clip-fields">
    <label>Place <select id="caption-second-place"><option value="below">Below the first</option><option value="above">Above the first</option></select></label>
    <label>Size (%) <input id="caption-second-size" type="number" min="${secondSizes[0]}" max="${secondSizes[1]}" step="5"></label>
    <label>Font <select id="caption-second-font"></select></label>
    <label>Color <input id="caption-second-color" type="color"></label>
    <label class="check-setting"><input id="caption-second-same" type="checkbox"> Color of the first line</label>
    <label class="check-setting"><input id="caption-second-bold" type="checkbox"> Bold</label>
  </div>`;

// The font of the second line when it has none of its own.
export const likeFirst = 'Like the first line';

// `look` answers how the chosen caption looks now, `cue` which caption is open. `replace` puts a changed caption in, `save` a changed look.
export function createCaptionLanguages({ project, commit, cue, look, busy, replace, draft, save, choose, flash }) {
  $('caption-text').insertAdjacentHTML('afterend', editor);
  $('caption-split').insertAdjacentHTML('afterend', '<button class="button secondary" id="caption-join" type="button" title="Makes one caption out of this one and the next, with the translations of both">Join with next</button>');
  $('caption-rhythm').insertAdjacentHTML('beforebegin', '<div class="caption-rhythm caption-show" id="caption-show" hidden><span id="caption-show-title">Languages in the video</span><div class="segments" role="group" aria-labelledby="caption-show-title"></div></div>');
  $('caption-srt').insertAdjacentHTML('afterend', '<select id="caption-srt-show" aria-label="Languages in the SRT file" title="Languages in the SRT file" hidden></select>');
  const fold = Object.assign(document.createElement('details'), { className: 'fold', id: 'caption-second-look', innerHTML: looks });
  fold.dataset.fold = 'caption-second';
  $('caption-look-sections').prepend(fold);
  const [text, place, size, font, color, same, bold] = ['', '-place', '-size', '-font', '-color', '-same', '-bold'].map((name) => $(`caption-second${name}`));
  const show = $('caption-show').querySelector('.segments');
  show.append(...Object.entries({ both: 'Both', first: 'First', second: 'Second' }).map(([value, name]) => Object.assign(document.createElement('button'), { type: 'button', value, textContent: name, title: captionShows[value] })));
  $('caption-srt-show').append(...Object.entries(captionShows).map(([id, name]) => new Option(name, id)));
  const showFont = (name) => { if (name) chooseFont(font, name); else { font.value = ''; font.dispatchEvent(new Event('fontshown')); } };
  const listFonts = (chosen) => { fillFonts(font); font.prepend(new Option(likeFirst, '')); showFont(chosen); };
  listFonts('');

  let session;
  const write = () => {
    const now = cue();
    if (!now || busy()) return;
    const next = cleanSecond(text.value);
    if (next === now.second) return;
    if (session?.id !== now.id) session = { id: now.id };
    const { second, ...rest } = now;
    replace({ ...rest, ...(next && { second: next }) }, session);
  };
  text.addEventListener('input', (event) => { if (!event.isComposing) write(); });
  text.addEventListener('compositionend', write);
  text.addEventListener('blur', () => { session = undefined; text.value = cue()?.second ?? ''; });

  show.addEventListener('click', ({ target }) => {
    const wanted = target.closest('button')?.value;
    const { captionShow = 'both', ...rest } = project();
    if (!wanted || busy() || wanted === captionShow) return;
    commit({ ...rest, ...(wanted !== 'both' && { captionShow: wanted }) });
    const without = project().captions.filter(({ second }) => !second).length;
    flash(`${captionShows[wanted]}, also in the export.${wanted === 'second' && without ? ` ${without} ${without === 1 ? 'caption has' : 'captions have'} no translation and ${without === 1 ? 'shows' : 'show'} the first language.` : ''}`);
  });

  const changed = (change) => { const next = { ...usualSecond, ...look().second, ...change }; return { second: cleanSecondLook(next) }; };
  place.addEventListener('change', () => save(changed({ place: place.value })));
  size.addEventListener('change', () => { if (Number.isFinite(size.valueAsNumber)) save(changed({ size: size.valueAsNumber })); });
  font.addEventListener('change', () => save(changed({ font: font.value || undefined })));
  color.addEventListener('input', () => draft(changed({ color: color.value })));
  color.addEventListener('change', () => save(changed({ color: color.value })));
  same.addEventListener('change', () => save(changed({ color: same.checked ? undefined : color.value })));
  bold.addEventListener('change', () => save(changed({ bold: bold.checked === look().bold ? undefined : bold.checked })));

  const following = () => { const now = cue(); return now && project().captions.filter(({ id, start }) => id !== now.id && start >= now.start).sort((a, b) => a.start - b.start)[0]; };
  $('caption-join').addEventListener('click', () => {
    const [now, next] = [cue(), following()];
    if (!now || !next || busy()) return;
    const joined = joinCaptions(now, next);
    if (joined.text.length > 1000 || joined.second?.length > secondLimit) { flash('Together they would be longer than 1,000 letters.', true); return; }
    commit({ ...project(), captions: project().captions.flatMap((item) => item.id === now.id ? [joined] : item.id === next.id ? [] : [item]) });
    choose(now.id);
    flash('Joined into one caption.');
  });

  return {
    refreshFonts() { listFonts(font.value); },
    render() {
      const { captions, captionShow = 'both' } = project();
      const two = hasSecond(captions);
      $('caption-show').hidden = $('caption-srt-show').hidden = !two;
      for (const button of show.children) { button.disabled = busy(); button.setAttribute('aria-pressed', String(button.value === captionShow)); }
      const now = cue();
      if (text !== document.activeElement || (now?.second ?? '') !== cleanSecond(text.value) && session?.id !== now?.id) text.value = now?.second ?? '';
      text.rows = now?.second ? 2 : 1;
      $('caption-join').disabled = !following();
    },
    paintLook(appearance) {
      const { place: at = 'below', size: percent = usualSecond.size, font: face = '', color: own, bold: heavy = appearance.bold } = appearance.second ?? {};
      place.value = at;
      if (size !== document.activeElement) size.value = percent;
      showFont(face);
      same.checked = !own;
      color.value = own ?? appearance.color;
      bold.checked = heavy;
    }
  };
}
