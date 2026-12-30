// Translates the captions from their own panel: which way, how far it is, stop, and everything as one step of undo.
import { inRhythm, rhythmOf, rhythms } from './caption-rhythm.js';
import { arabicShare, languageNames } from './caption-second.js';
import { hasSecond, languageOptions } from './caption-languages.js';

const $ = (id) => document.getElementById(id);
const many = (count, one, more = `${one}s`) => `${count.toLocaleString('en')} ${count === 1 ? one : more}`;
const family = (model) => model.startsWith('claude') ? 'Claude' : 'ChatGPT';
const form = `
  <div class="clip-fields">
    <label>Into <select id="translate-language"></select></label>
    <label>Result <select id="translate-place"><option value="second">Second language</option><option value="replace">Instead of the captions</option></select></label>
  </div>
  <label class="translate-way" id="translate-way-row">With <select id="translate-way"></select></label>
  <p class="layer-hint" id="translate-hint"></p>
  <button type="button" class="button secondary" id="translate-go">Translate</button>
  <button type="button" class="text-button" id="translate-key" hidden>Connect Claude or ChatGPT</button>
  <button type="button" class="text-button" id="translate-download" hidden>Download the offline translator</button>
  <div class="caption-progress-row" id="translate-row" hidden><progress id="translate-progress" max="1" value="0" aria-label="Translation progress"></progress><button type="button" id="translate-stop" class="button secondary">Stop</button></div>`;

// Which captions the language is wanted for. Two languages cannot be read one word at a time, so those become short lines first.
export function captionsFor(project, to, place, duration) {
  let { captions } = project;
  const joined = place === 'second' && !hasSecond(captions) && project.captionShow !== 'first' && rhythms[rhythmOf(captions)]?.words > 0;
  if (joined) captions = inRhythm(captions, 'short', duration);
  // Another language starts from the beginning, and so does a click when everything is translated already.
  const keep = place === 'second' && project.captionSecond === to && captions.some(({ second }) => !second);
  return { captions, joined, wanted: captions.filter(({ text, second }) => text.trim() && !(keep && second)) };
}

// The captions with what came back. A caption that was changed or removed in the meantime stays as it is now.
export function withTranslations(captions, wanted, texts, place) {
  const found = new Map(wanted.flatMap(({ id, text }, index) => texts[index] ? [[id, { text, said: texts[index] }]] : []));
  let count = 0;
  const next = captions.map((cue) => {
    const { text, said } = found.get(cue.id) ?? {};
    if (!said || text !== cue.text) return cue;
    count++;
    if (place === 'second') return { ...cue, second: said };
    const { words, reveal, second, ...rest } = cue;
    return { ...rest, text: said };
  });
  return { captions: next, count };
}

export function createCaptionTranslation({ bridge, project, commit, flash, message, duration, canHear, busy, setBusy, connect }) {
  $('caption-translate').insertAdjacentHTML('beforeend', form);
  const [language, place, way, hint, go, row, bar] = ['language', 'place', 'way', 'hint', 'go', 'row', 'progress'].map((name) => $(`translate-${name}`));
  languageOptions(language, { chosen: localStorage.getItem('translate-language') ?? 'en' });
  let ways = { ai: [], speech: false, offline: {} };
  let working;
  let advance;
  let shown;
  bridge?.onTranslate(({ done, total, fraction }) => advance?.(fraction ?? done / total, done, total));

  async function refresh() { try { ways = await bridge.translate('ways'); } catch {} paint(); }
  const spoken = () => { const captions = project().captions.filter(({ text }) => text.trim()); return captions.length && canHear() && captions.filter(({ words }) => words?.length).length >= captions.length / 2; };
  const sourceOf = (captions) => arabicShare(captions.map(({ text }) => text).join(' ')) > 0.5 ? 'ar' : ['de', 'en'].includes(project().captionLanguage) ? project().captionLanguage : 'en';
  // Whether the offline translator is ready for two languages, or could be after a download.
  function offline(from, to) {
    const wanted = [from, to].filter((id) => id !== 'en').map((id) => ways.offline[id]);
    return from === to || wanted.includes(undefined) ? undefined : wanted.every(Boolean) ? 'ready' : 'missing';
  }
  // Every way for this language, the best one first.
  function waysFor(to, captions = project().captions, heard = spoken()) {
    const from = sourceOf(captions);
    const wished = localStorage.getItem('claude-model');
    const model = ways.ai.includes(wished) ? wished : ways.ai[0];
    return [...(model ? [{ id: 'ai', name: `${family(model)}, best`, service: family(model), model }] : []),
      ...(to === 'en' && ways.speech && heard && from !== 'en' ? [{ id: 'speech', name: 'Speech recognition, on this computer' }] : []),
      ...(offline(from, to) === 'ready' ? [{ id: 'offline', name: 'Offline translator, on this computer', from }] : [])];
  }
  const nothing = (to) => `${languageNames[to]} needs a translator. Connect Claude or ChatGPT with your own API key in the AI chat: they understand dialect best, above all Egyptian Arabic.${ways.offline[to] === false || to === 'en' && ways.offline.ar === false ? ' Or download the offline translator: it is free and needs no internet, but it makes mistakes in Egyptian Arabic.' : ''}${to === 'en' && !ways.speech ? ' For speech, the download “Captions, best quality” can also translate into English without internet.' : ''} You can also type every translation yourself.`;
  const about = { ai: ({ service }, count) => `${many(count, 'caption goes', 'captions go')} to ${service}, paid with your API key.`, speech: (_way, count) => `Listens to the video again and writes ${many(count, 'caption')} in English. Nothing leaves this computer. Claude or ChatGPT understand dialect better.`,
    offline: ({ from }, count) => `${many(count, 'caption')}, translated on this computer. ${from === 'ar' ? 'Good for standard Arabic, but Egyptian Arabic has mistakes, so read it through. Claude or ChatGPT understand it better.' : 'Claude or ChatGPT translate more freely, the way people speak.'}` };

  function paint() {
    if (working || $('caption-translate').hidden || !$('caption-translate').open) return;
    const now = project();
    const { joined, wanted } = captionsFor(now, language.value, place.value, duration());
    const list = waysFor(language.value);
    const names = list.map(({ id, name }) => `${id} ${name}`).join();
    if (names !== shown) { shown = names; way.replaceChildren(...list.map(({ id, name }) => new Option(name, id))); }
    const chosen = list.find(({ id }) => id === way.value) ?? list[0];
    $('translate-way-row').hidden = list.length < 2;
    $('translate-key').hidden = Boolean(ways.ai.length);
    $('translate-download').hidden = offline(sourceOf(now.captions), language.value) !== 'missing';
    go.disabled = !chosen || busy();
    const all = place.value === 'second' && now.captionSecond === language.value && now.captions.every(({ second }) => second);
    go.textContent = all ? 'Translate all again' : 'Translate';
    hint.textContent = chosen ? `${about[chosen.id](chosen, wanted.length)}${joined ? ' One or two words are too short for two languages, so your captions become short lines.' : ''}` : nothing(language.value);
  }

  // Asks for the translation of these captions. The answer is { texts, stopped, problem, cost }.
  async function fetchTexts({ to, chosen, wanted, tell }) {
    advance = tell;
    working = true;
    try {
      return await bridge.translate('run', { way: chosen.id, to, from: chosen.from, model: chosen.model, lines: wanted.map(({ text, start, end }) => ({ text, start, end })), ...(chosen.id === 'speech' && { project: project() }) });
    } finally { advance = undefined; working = false; }
  }
  const told = ({ stopped, problem, cost }, count, wanted) => `${count ? `${many(count, 'caption')} translated${cost >= 0.005 ? ` for about $${cost.toFixed(2)}` : ''}.` : stopped ? 'Translation stopped.' : 'Nothing could be translated.'}${stopped && count ? ' Stopped before the end.' : ''}${problem ? ` ${problem}` : ''}${!stopped && count < wanted ? ` ${many(wanted - count, 'caption is', 'captions are')} still missing. Press Translate again for ${wanted - count === 1 ? 'it' : 'them'}.` : ''}`;

  async function run() {
    if (busy() || working) return;
    const [to, where] = [language.value, place.value];
    const chosen = waysFor(to).find(({ id }) => id === way.value);
    if (!chosen) { paint(); return; }
    const before = project();
    const { captions, joined, wanted } = captionsFor(before, to, where, duration());
    if (!wanted.length) return;
    setBusy(true);
    bar.value = 0;
    row.hidden = false;
    $('translate-stop').disabled = false;
    hint.textContent = 'Translating…';
    try {
      const result = await fetchTexts({ to, chosen, wanted, tell(part, done, total) { bar.value = part; hint.textContent = total ? `Translated ${done} of ${many(total, 'caption')}…` : `Listening… ${Math.floor(part * 100)}%`; } });
      const current = project();
      if (joined && current.captions !== before.captions) { flash('The captions were changed in the meantime, so nothing was translated. Try again.', true); return; }
      const { captions: next, count } = withTranslations(joined ? captions : current.captions, wanted, result.texts, where);
      if (count) {
        const { captionShow, captionSecond, ...rest } = current;
        commit({ ...rest, captions: next, ...(where === 'second' ? { captionSecond: to, ...(captionShow === 'second' && { captionShow }) } : { ...(captionShow && { captionShow }), ...(captionSecond && { captionSecond }) }) });
      }
      flash(`${told(result, count, wanted.length)}${count ? ' Ctrl+Z takes it back.' : ''}`, Boolean(result.problem) || !count && !result.stopped);
    } catch (error) { flash(message(error), true); }
    finally { row.hidden = true; setBusy(false); paint(); }
  }

  go.addEventListener('click', run);
  $('translate-stop').addEventListener('click', stop);
  $('translate-key').addEventListener('click', () => connect());
  $('translate-download').addEventListener('click', () => bridge.translate('get', { from: sourceOf(project().captions), to: language.value }));
  $('downloads-dialog').addEventListener('close', refresh);
  language.addEventListener('change', () => { localStorage.setItem('translate-language', language.value); paint(); });
  for (const field of [place, way]) field.addEventListener('change', paint);
  $('caption-translate').addEventListener('toggle', () => { if ($('caption-translate').open) { paint(); refresh(); } });
  window.addEventListener('focus', () => { if ($('caption-translate').open && !$('caption-panel').hidden) refresh(); });
  function stop() { if (!working) return; $('translate-stop').disabled = true; bridge.translate('stop'); }

  return { paint, stop, get working() { return Boolean(working); },
    // For captions that are just being made. Without a way the answer says what is missing, before any work starts.
    async ready(to) { await refresh(); return waysFor(to, [], true)[0] || (to === 'en' && ways.speech) ? undefined : nothing(to); },
    async add(captions, to, tell) {
      const [chosen] = waysFor(to, captions, true);
      if (!chosen) return { captions, told: sourceOf(captions) === to ? `They are in ${languageNames[to]} already.` : nothing(to) };
      const wanted = captions.filter(({ text }) => text.trim());
      try {
        const result = await fetchTexts({ to, chosen, wanted, tell });
        const { captions: next, count } = withTranslations(captions, wanted, result.texts, 'second');
        return { captions: next, told: told(result, count, wanted.length), problem: result.problem };
      } catch (error) { return { captions, told: message(error), problem: true }; }
    } };
}
