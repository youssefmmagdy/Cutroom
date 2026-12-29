import { styleGroups } from './text-effects.js';
import { cardFilter, drawWhenSeen, groupedOptions } from './style-cards.js';
import { captionAnimations, captionExits, captionLayoutLimits, captionLoops, moveGroups, captionPositions, captionStyles,
  captionHighlight, normalizeCaptionAppearance, projectCaptionAppearance, strokeLimit, styleEveryCaption, wordMarks } from './caption-styles.js';
import { applyCaptionLook, captionLook, captionLooks } from './caption-looks.js';
import { inRhythm, rhythmOf, rhythms } from './caption-rhythm.js';
import { shiftedWords } from './project-model.js';
import { rewordCaption } from './transcript.js';
import { drawnCaption, splitSecond } from './caption-second.js';
import { createCaptionLanguages, hasSecond, languageOptions } from './caption-languages.js';
import { createCaptionTranslation } from './caption-translate.js';
import { findKeyWords } from './words.js';
import { createLookSections, createPartRows } from './text-look-panel.js';
import { chooseFont, createTextBlock, fillFonts, paintStyle } from './text-layer.js';

const $ = (id) => document.getElementById(id);

export function createCaptionPanel({ bridge, project, commit, commitCaptionInput, seek, flash, message, duration, canGenerate,
  parseTime, formatTime, updateInspector, updateTrack, aspect, guides, connect }) {
  const panel = $('caption-panel');
  const list = $('caption-list');
  const editor = $('caption-edit');
  const generateButton = $('caption-generate');
  const language = $('caption-language');
  const secondLanguage = $('caption-second-language');
  const progressBar = $('caption-progress');
  const overlay = $('caption-overlay');
  const frame = $('monitor-frame');
  const textInput = $('caption-text');
  const startInput = $('caption-start');
  const endInput = $('caption-end');
  const inputError = $('caption-input-error');
  const textMode = $('caption-text-mode');
  const appearanceMode = $('caption-appearance-mode');
  const appearanceControls = $('caption-appearance-controls');
  const stylePicker = $('caption-style');
  const fontPicker = $('caption-font');
  const colorPicker = $('caption-color');
  const bold = $('caption-bold');
  const italic = $('caption-italic');
  const highlight = $('caption-highlight');
  const highlightColor = $('caption-highlight-color');
  const keywords = $('caption-keywords');
  const rhythmButtons = $('caption-rhythm').querySelector('.segments');
  const accentOn = $('caption-accent-on');
  const accent = $('caption-accent');
  const accentScale = $('caption-accent-scale');
  const animation = $('caption-animation');
  const outline = $('caption-outline-color');
  const stroke = $('caption-stroke');
  const reveal = $('caption-reveal');
  const find = $('caption-find');
  const presetPicker = $('caption-presets');
  const presetName = $('caption-preset-name');
  const positionPicker = $('caption-position');
  const applyAll = $('caption-apply-all');
  applyAll.checked = localStorage.getItem('caption-apply-all') === 'true';
  applyAll.addEventListener('change', () => localStorage.setItem('caption-apply-all', applyAll.checked));
  const styleSample = $('caption-style-sample');
  const resetAppearance = $('caption-appearance-reset');
  const editDefaults = $('caption-track-defaults');
  const layoutControls = Object.entries(captionLayoutLimits).map(([key, [min, max]]) => {
    const input = $(`caption-${key}`);
    input.min = min;
    input.max = max;
    return { key, input, min, max, output: input.nextElementSibling };
  });
  stylePicker.append(...groupedOptions(captionStyles, { order: Object.keys(styleGroups) }));
  fillFonts(fontPicker);
  const [exit, loop, angle, spacing, opacity] = ['exit', 'loop', 'angle', 'spacing', 'opacity'].map((name) => $(`caption-${name}`));
  exit.append(...groupedOptions(captionExits, { groupOf: moveGroups.out }));
  loop.add(new Option('None', ''));
  loop.append(...groupedOptions(captionLoops, { groupOf: moveGroups.loop }));
  animation.append(...groupedOptions(captionAnimations, { groupOf: moveGroups.in }));
  for (const { label, alignment } of captionPositions) positionPicker.add(new Option(label, alignment));
  highlight.add(new Option('Like the others', ''));
  for (const [id, label] of Object.entries(wordMarks)) highlight.add(new Option(label, id));
  rhythmButtons.append(...Object.entries(rhythms).map(([id, { name, detail }]) => Object.assign(document.createElement('button'), { type: 'button', value: id, textContent: name, title: detail })));
  const lookCards = Object.entries(captionLooks).map(([id, look]) => ({ element: lookCard(id, look), group: look.group, words: `${look.name} ${look.detail} ${look.group}` }));
  $('caption-looks').append(...lookCards.map(({ element }) => element));
  $('caption-looks').before(cardFilter(lookCards, { what: 'looks', groups: ['Loud', 'Spoken word', 'Calm', 'Cards', 'Playful', 'Glow', 'Arabic'] }));
  const originalDefaults = normalizeCaptionAppearance();
  let cues;
  let selection = null;
  let editingCue;
  let inputSession;
  let activeLanguage;
  let defaults = originalDefaults;
  let available;
  let busy = false;
  let stopping = false;
  let drag;
  let draft;
  let previewTime = 0;
  const visibleCues = new Map();
  let presets = [];
  let writingPreset = false;

  // Shadow, glow, gradient, lines and the rest, folded in below the usual settings.
  const looks = { name: 'caption', now: () => draft ?? editingCue?.appearance ?? defaults, draft: (look) => previewAppearance(look), save: (look) => saveAppearance(look) };
  const paintLooks = createLookSections($('caption-look-sections'), looks);
  const partsFold = Object.assign(document.createElement('details'), { className: 'fold' });
  partsFold.dataset.fold = 'caption-parts';
  partsFold.innerHTML = '<summary><span class="fold-name">Movement by letter, word or line</span></summary><p class="layer-hint">Choose an animation under In, Out or Repeat first.</p>';
  const parts = Object.entries({ in: 'In', out: 'Out', loop: 'Repeat' }).map(([kind, name]) => {
    const rows = createPartRows(kind, looks);
    const box = document.createElement('div');
    box.append(Object.assign(document.createElement('h4'), { textContent: name }), rows.element);
    partsFold.append(box);
    return { box, render(look) { const value = { in: look.animation, out: look.exit, loop: look.loop }[kind]; box.hidden = !value || value === 'none'; rows.render(look); return !box.hidden; } };
  });
  $('caption-look-sections').append(partsFold);

  const languages = createCaptionLanguages({ project, commit, flash, cue: () => editingCue, look: () => draft ?? editingCue?.appearance ?? defaults, busy: () => busy,
    replace: (cue, group) => replaceCue(cue, undefined, group), draft: (change) => previewAppearance(change), save: (change) => saveAppearance(change, 'change'), choose: (id) => select(id, false) });
  const translation = createCaptionTranslation({ bridge, project, commit, flash, message, duration, connect, canHear: canGenerate,
    busy: () => busy, setBusy(value) { busy = value; stopping = false; render(); } });
  languageOptions(secondLanguage, { none: 'None', chosen: localStorage.getItem('caption-second-language') ?? '' });
  secondLanguage.addEventListener('change', () => localStorage.setItem('caption-second-language', secondLanguage.value));

  // A card that shows its look on a few words, and plays them while the pointer is on it.
  function lookCard(id, { name, detail, sample }) {
    const card = Object.assign(document.createElement('button'), { type: 'button', title: detail, value: id });
    const stage = Object.assign(document.createElement('span'), { className: 'text-stage' });
    const block = createTextBlock();
    const pieces = [...sample.matchAll(/\S+/g)];
    const length = 0.4 + pieces.length * 0.45;
    const item = { text: sample, start: 0, end: length, words: pieces.map((piece, index) => ({ from: piece.index, to: piece.index + piece[0].length, start: 0.1 + index * 0.45, end: 0.5 + index * 0.45 })) };
    const look = captionLook(id, 1);
    const appearance = normalizeCaptionAppearance({ ...look, layout: { scale: look.layout.scale * (sample.length > 6 ? 2.5 : 1.9), x: 50, y: 50, alignment: 5 } });
    // The second word is the one that is said on the still picture.
    const still = look.animation === 'words' ? length - 0.3 : 0.1 + 0.45 * Math.min(1, pieces.length - 1) + 0.2;
    let turn = 0;
    stage.append(block.element);
    drawWhenSeen(stage, () => block.paint(item, appearance, still));
    card.append(stage, Object.assign(document.createElement('small'), { textContent: name }));
    const stop = () => { turn++; block.paint(item, appearance, still); };
    const play = () => {
      const mine = ++turn;
      const from = performance.now();
      const step = (now) => {
        if (mine !== turn) return;
        if (!card.isConnected) { stop(); return; }
        block.paint(item, appearance, Math.max(0, now - from) / 1000 % length);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    for (const start of ['pointerenter', 'focus']) card.addEventListener(start, play);
    for (const end of ['pointerleave', 'blur']) card.addEventListener(end, stop);
    card.addEventListener('click', () => {
      if (busy) return;
      const current = project();
      const next = applyCaptionLook(current, id, { aspect: aspect(), duration: duration() });
      if (next.captions.length > 20000) { flash('That would be more than 20,000 captions. Choose a look with more words at once.', true); return; }
      draft = undefined;
      selection = null;
      commit(next);
      // Somebody who chooses a look wants to see it.
      const [first] = next.captions;
      const shown = next.captions.find(({ start, end }) => previewTime >= start && previewTime < end);
      if (first && (!shown || previewTime < shown.start + 0.4)) { const { start, end } = shown ?? first; seek(Math.min(end - 0.05, start + 0.45)); }
      flash(current.captions.length ? `${name}: every caption has this look now. Ctrl+Z brings the old one back.` : `${name}: your next captions get this look.`);
    });
    return card;
  }

  function feedback(text, error = false) {
    $('caption-message').textContent = text;
    $('caption-message').classList.toggle('error', error);
  }

  function setOpen(open) {
    panel.hidden = !open;
    $('caption-heading').hidden = !open;
    $('inspector-heading').hidden = open;
    panel.closest('aside').setAttribute('aria-labelledby', open ? 'caption-title' : 'inspector-title');
    overlay.classList.toggle('positionable', open);
    if (!open) endDrag();
    else loadPresets();
    updateInspector();
  }

  function setMode(appearance) {
    $('caption-content').hidden = appearance;
    $('caption-appearance').hidden = !appearance;
    textMode.setAttribute('aria-pressed', String(!appearance));
    appearanceMode.setAttribute('aria-pressed', String(appearance));
    panel.scrollTop = 0;
  }

  function select(id, jump) {
    endDrag();
    draft = undefined;
    inputSession = undefined;
    selection = id;
    render();
    updateTrack();
    if (editingCue) {
      if (jump) seek(editingCue.start);
      list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', container: 'nearest' });
    }
  }

  function render(live = false) {
    const current = project();
    defaults = projectCaptionAppearance(current);
    if (activeLanguage !== current.captionLanguage) {
      activeLanguage = current.captionLanguage;
      language.value = activeLanguage;
    }
    const enabled = canGenerate();
    if (available !== enabled && !current.captions.length && !busy) {
      feedback(enabled ? 'Generate captions from the enabled timeline audio.' : 'Add spoken audio to the timeline.');
    }
    available = enabled;
    generateButton.disabled = busy || !enabled;
    generateButton.textContent = current.captions.length ? 'Regenerate' : 'Generate';
    language.disabled = secondLanguage.disabled = busy;
    translation.paint();
    list.hidden = !current.captions.length;
    $('caption-search').hidden = $('caption-rhythm').hidden = list.hidden;
    find.disabled = $('caption-replace').disabled = busy;
    $('caption-actions').hidden = $('caption-translate').hidden = list.hidden;
    $('caption-srt').disabled = busy || !current.captions.some((cue) => cue.start < duration());
    if (cues !== current.captions) {
      cues = current.captions;
      if (!busy) feedback(cues.length ? `${cues.length} ${cues.length === 1 ? 'caption' : 'captions'}`
        : canGenerate() ? 'Generate captions from the enabled timeline audio.' : 'Add spoken audio to the timeline.');
      paintList();
      const rhythm = rhythmOf(cues);
      for (const button of rhythmButtons.children) button.setAttribute('aria-pressed', String(button.value === rhythm));
      $('caption-keywords-find').disabled = !cues.length;
    }
    for (const button of rhythmButtons.children) button.disabled = busy;
    const chosen = JSON.stringify(defaults);
    for (const card of $('caption-looks').children) {
      card.disabled = busy;
      card.setAttribute('aria-pressed', String(JSON.stringify(captionLook(card.value, aspect(), defaults)) === chosen));
    }
    const currentCue = cues.find((cue) => cue.id === selection);
    if (!currentCue) selection = null;
    editor.hidden = !currentCue || busy;
    for (const row of list.children) row.setAttribute('aria-pressed', String(row.dataset.cue === selection));
    if (currentCue && (currentCue.id !== editingCue?.id || !live && (currentCue.text !== editingCue.text ||
        currentCue.start !== editingCue.start || currentCue.end !== editingCue.end))) {
      textInput.value = currentCue.text;
      startInput.value = formatTime(currentCue.start);
      endInput.value = formatTime(currentCue.end);
      textInput.setSelectionRange(0, 0);
      clearInputErrors();
      inputSession = undefined;
    }
    editingCue = currentCue;
    $('caption-reveal-row').hidden = !currentCue?.text.includes('\n');
    if (reveal !== document.activeElement) reveal.value = currentCue?.reveal ?? 0;
    $('caption-appearance-title').textContent = editingCue ? 'Caption appearance' : 'Track defaults';
    editDefaults.hidden = !editingCue;
    appearanceControls.disabled = busy;
    $('caption-replace-all').disabled = busy || !find.value || !list.children.length;
    languages.render();
    paintControls();
    showTime(previewTime);
  }

  function paintList() {
    const rows = document.createDocumentFragment();
    for (const cue of cues) {
      if (find.value && !cue.text.includes(find.value) && !cue.second?.includes(find.value)) continue;
      const row = document.createElement('button');
      row.type = 'button';
      row.dataset.cue = cue.id;
      row.setAttribute('aria-pressed', String(selection === cue.id));
      const time = document.createElement('time');
      time.textContent = formatTime(cue.start);
      const label = document.createElement('span');
      label.dir = 'auto';
      label.textContent = cue.text;
      row.append(time, label);
      if (cue.second) label.append(Object.assign(document.createElement('small'), { dir: 'auto', textContent: cue.second }));
      rows.append(row);
    }
    const scrollTop = list.scrollTop;
    list.replaceChildren(rows);
    list.scrollTop = scrollTop;
  }

  function paintControls() {
    const appearance = draft ?? editingCue?.appearance ?? defaults;
    const { style, layout, font, color } = appearance;
    stylePicker.value = style;
    chooseFont(fontPicker, font);
    exit.value = appearance.exit ?? 'none';
    loop.value = appearance.loop?.kind ?? '';
    angle.value = layout.angle ?? 0;
    spacing.value = Math.round((appearance.spacing ?? 0) * 100);
    opacity.value = Math.round((appearance.opacity ?? 1) * 100);
    colorPicker.value = color;
    bold.checked = appearance.bold;
    italic.checked = appearance.italic;
    highlight.value = appearance.highlight ? appearance.highlightKind ?? 'color' : '';
    highlightColor.value = appearance.highlightColor ?? captionHighlight(color);
    highlightColor.disabled = !appearance.highlight && !appearance.keywords;
    if (keywords !== document.activeElement) keywords.value = (appearance.keywords ?? []).join(', ');
    accentOn.checked = Boolean(appearance.accent);
    accent.disabled = accentScale.disabled = !appearance.accent;
    if (appearance.accent) accent.value = appearance.accent;
    if (accentScale !== document.activeElement) accentScale.value = appearance.accentScale ?? 100;
    animation.value = appearance.animation;
    outline.value = appearance.outline ?? captionStyles[style].outline;
    stroke.value = Math.round((appearance.stroke ?? captionStyles[style].stroke) * 1000) / 10;
    const position = captionPositions.find(({ alignment }) => alignment === layout.alignment);
    positionPicker.value = layout.x === position.x && layout.y === position.y ? String(position.alignment) : '';
    paintStyle(styleSample, appearance);
    paintLooks(appearance);
    languages.paintLook(appearance);
    partsFold.querySelector('.layer-hint').hidden = parts.map((part) => part.render(appearance)).some(Boolean);
    for (const { key, input, min, max, output } of layoutControls) {
      input.value = layout[key];
      input.style.setProperty('--fill', `${(layout[key] - min) * 100 / (max - min)}%`);
      output.value = `${layout[key]}%`;
    }
    resetAppearance.textContent = editingCue ? 'Use track defaults' : 'Reset track defaults';
    resetAppearance.disabled = editingCue ? !editingCue.appearance : JSON.stringify(appearance) === JSON.stringify(originalDefaults);
  }

  // A whole look. What the old one had besides it goes away.
  const instead = (look) => ({ ...Object.fromEntries(Object.keys(editingCue?.appearance ?? defaults).map((key) => [key, undefined])), ...look });

  function previewAppearance(change) {
    draft = normalizeCaptionAppearance({ ...(draft ?? editingCue?.appearance ?? defaults), ...change });
    paintControls();
    showTime(previewTime);
  }

  function saveAppearance(change = {}, whole = false) {
    if (busy) return;
    const previous = editingCue?.appearance ?? defaults;
    const next = normalizeCaptionAppearance({ ...(draft ?? previous), ...change });
    draft = undefined;
    // `change` brings only this change to every caption.
    const every = applyAll.checked || whole === 'all' || whole === 'change';
    whole = whole !== 'change' && whole;
    if (JSON.stringify(previous) === JSON.stringify(next) && !(every && whole)) { paintControls(); showTime(previewTime); return; }
    if (every) commit(styleEveryCaption(project(), whole ? null : previous, next, aspect(), editingCue?.id));
    else if (editingCue) replaceCue({ ...editingCue, appearance: next });
    else commit({ ...project(), captionStyle: next.style, captionLayout: next.layout, captionAppearance: next });
  }

  function replaceCue(replacement, following, inputGroup) {
    const current = project();
    const captions = current.captions.map((cue) => cue.id === replacement.id ? replacement : cue);
    if (following) captions.push(following);
    captions.sort((a, b) => a.start - b.start);
    if (inputGroup) commitCaptionInput(captions, inputGroup);
    else commit({ ...current, captions });
  }

  function endDrag(save = false) {
    if (!drag) return;
    const { id } = drag;
    drag = null;
    guides.letGo();
    if (frame.hasPointerCapture(id)) frame.releasePointerCapture(id);
    overlay.classList.remove('dragging');
    if (save && draft) saveAppearance();
    else {
      draft = undefined;
      paintControls();
      showTime(previewTime);
    }
  }

  for (const { key, input } of layoutControls) {
    const change = () => ({ layout: { ...(draft ?? editingCue?.appearance ?? defaults).layout, [key]: input.valueAsNumber } });
    input.addEventListener('input', () => previewAppearance(change()));
    input.addEventListener('change', () => saveAppearance(change()));
  }
  resetAppearance.addEventListener('click', () => {
    if (!editingCue) { saveAppearance(instead(originalDefaults)); return; }
    const cue = { ...editingCue };
    delete cue.appearance;
    replaceCue(cue);
  });
  $('caption-copy-all').addEventListener('click', () => {
    saveAppearance({}, 'all');
    flash('All captions have this look now. Ctrl+Z brings the old looks back.');
  });
  editDefaults.addEventListener('click', () => select(null, false));
  overlay.addEventListener('pointerdown', (event) => {
    const target = event.target.closest('.caption-ink');
    if (!target || panel.hidden || busy || event.button !== 0 || drag) return;
    const { width, height } = frame.getBoundingClientRect();
    if (!width || !height) return;
    event.preventDefault();
    select(target.closest('[data-cue]').dataset.cue, false);
    seek(previewTime);
    const anchor = (editingCue?.appearance ?? defaults).layout;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, width, height, anchor, box: guides.boxOf(target.closest('[data-cue]'), frame) };
    frame.setPointerCapture(event.pointerId);
    overlay.classList.add('dragging');
  });
  document.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    if (!(event.buttons & 1)) { endDrag(); return; }
    const { x, y, width, height, anchor, box } = drag;
    const [right, down] = [(event.clientX - x) / width, (event.clientY - y) / height];
    const by = guides.snap({ left: box.left + right, right: box.right + right, top: box.top + down, bottom: box.bottom + down }, { width, height }, event.ctrlKey);
    previewAppearance({ layout: { ...anchor, x: anchor.x + 100 * (right + by.x), y: anchor.y + 100 * (down + by.y) } });
  });
  document.addEventListener('pointerup', (event) => { if (event.pointerId === drag?.id) endDrag(true); });
  document.addEventListener('pointercancel', (event) => { if (event.pointerId === drag?.id) endDrag(); });
  window.addEventListener('blur', () => endDrag());
  overlay.addEventListener('dblclick', (event) => event.stopPropagation());

  function showTime(time) {
    previewTime = time;
    const visible = project().captions.filter((cue) => !cue.off && time >= cue.start && time < cue.end);
    const activeIds = new Set(visible.map((cue) => cue.id));
    for (const [id, block] of visibleCues) {
      if (activeIds.has(id)) continue;
      block.element.remove();
      visibleCues.delete(id);
    }
    for (const [index, cue] of visible.entries()) {
      const editing = draft && (selection ? cue.id === selection : !cue.appearance);
      const appearance = editing ? draft : cue.appearance ?? defaults;
      let block = visibleCues.get(cue.id);
      if (!block) {
        block = createTextBlock();
        block.element.dataset.cue = cue.id;
        block.ink.title = 'Drag to move this caption';
        visibleCues.set(cue.id, block);
      }
      if (overlay.children[index] !== block.element) overlay.insertBefore(block.element, overlay.children[index] ?? null);
      block.paint(drawnCaption(cue, appearance, project().captionShow), appearance, time - cue.start);
    }
  }

  async function generate() {
    if (busy || !canGenerate()) return;
    const original = project();
    const selectedLanguage = language.value;
    const into = secondLanguage.value;
    busy = true;
    stopping = false;
    $('caption-progress-row').hidden = false;
    $('caption-cancel').disabled = false;
    progressBar.value = 0;
    render();
    feedback('Preparing timeline audio…');
    try {
      // Whether somebody can translate is known before the long work begins.
      const missing = into && await translation.ready(into);
      if (missing) { feedback(missing, true); return; }
      if (stopping) { feedback('Caption generation stopped.'); return; }
      const result = await bridge.generateCaptions(original, selectedLanguage);
      if (result.canceled) { feedback('Caption generation stopped.'); return; }
      if (!result.captions.length) { feedback('No speech was detected in the enabled audio.'); return; }
      // New captions keep the rhythm that the old ones had. Two languages need at least a short line.
      let rhythm = rhythmOf(project().captions) ?? 'lines';
      if (into && rhythms[rhythm]?.words) rhythm = 'short';
      let captions = rhythm === 'lines' ? result.captions : inRhythm(result.captions, rhythm, duration());
      let translated;
      if (into) {
        progressBar.value = 0;
        feedback('Translating…');
        translated = await translation.add(captions, into, (part) => { progressBar.value = part; if (!stopping) feedback(`Translating… ${Math.floor(part * 100)}%`); });
        ({ captions } = translated);
      }
      const current = project();
      if (current.tracks !== original.tracks) {
        feedback('The timeline changed. Generate again to caption the current edit.', true);
        return;
      }
      selection = captions[0].id;
      const { captionShow, captionSecond, ...rest } = current;
      commit({ ...rest, captions, captionLanguage: selectedLanguage, ...(hasSecond(captions) && { captionSecond: into, ...(captionShow === 'second' && { captionShow }) }) });
      if (!panel.hidden) select(selection, true);
      feedback(`${captions.length} ${captions.length === 1 ? 'caption' : 'captions'} generated.${translated ? ` ${translated.told}` : ''}`, Boolean(translated?.problem));
      flash('Captions generated.');
    } catch (error) { feedback(message(error), true); }
    finally {
      busy = false;
      stopping = false;
      $('caption-progress-row').hidden = true;
      render();
    }
  }

  function cancel() {
    if (!busy || stopping) return;
    stopping = true;
    $('caption-cancel').disabled = true;
    if (translation.working) { translation.stop(); return; }
    feedback('Stopping caption generation…');
    bridge.cancelCaptions().catch((error) => feedback(message(error), true));
  }

  function setProgress({ fraction, phase }) {
    if (!busy || stopping || translation.working) return;
    progressBar.value = Math.max(progressBar.value, fraction);
    feedback(phase === 'audio' ? 'Preparing timeline audio…' : `Transcribing speech… ${Math.floor(progressBar.value * 100)}%`);
  }

  generateButton.addEventListener('click', generate);
  stylePicker.addEventListener('change', () => {
    saveAppearance({ style: stylePicker.value, color: undefined, bold: undefined, font: undefined, accent: undefined,
      animation: undefined, stroke: undefined, outline: undefined, box: undefined });
  });
  fontPicker.addEventListener('change', () => saveAppearance({ font: fontPicker.value }));
  colorPicker.addEventListener('input', () => previewAppearance({ color: colorPicker.value }));
  colorPicker.addEventListener('change', () => saveAppearance({ color: colorPicker.value }));
  bold.addEventListener('change', () => saveAppearance({ bold: bold.checked }));
  italic.addEventListener('change', () => saveAppearance({ italic: italic.checked }));
  highlight.addEventListener('change', () => saveAppearance({ highlight: Boolean(highlight.value), highlightKind: highlight.value || undefined }));
  highlightColor.addEventListener('input', () => previewAppearance({ highlightColor: highlightColor.value }));
  highlightColor.addEventListener('change', () => saveAppearance({ highlightColor: highlightColor.value }));
  keywords.addEventListener('change', () => saveAppearance({ keywords: [keywords.value] }));
  $('caption-keywords-find').addEventListener('click', () => {
    const found = findKeyWords((editingCue ? [editingCue] : cues).map(({ text }) => text));
    if (!found.length) { flash('No word stands out here. Type the ones you want to see in color.'); return; }
    saveAppearance({ keywords: [...((draft ?? editingCue?.appearance ?? defaults).keywords ?? []), ...found] });
    flash(`${found.length} key ${found.length === 1 ? 'word' : 'words'} added. Change the list as you like.`);
  });
  rhythmButtons.addEventListener('click', (event) => {
    const wanted = event.target.closest('button')?.value;
    if (!wanted || busy) return;
    const current = project();
    if (rhythmOf(current.captions) === wanted) return;
    const captions = inRhythm(current.captions, wanted, duration(), current.captionShow);
    if (captions.length > 20000) { flash('That would be more than 20,000 captions. Choose more words at once.', true); return; }
    selection = captions.find(({ end }) => end > previewTime)?.id ?? null;
    commit({ ...current, captions });
    if (rhythmOf(captions) !== wanted && rhythms[wanted].words && captions.some(({ second }) => second)) { flash('Two languages need a little time to be read, so these captions stay short lines.'); return; }
    flash(`${rhythms[wanted].name}: ${captions.length} ${captions.length === 1 ? 'caption' : 'captions'}. Ctrl+Z brings the old ones back.`);
  });
  animation.addEventListener('change', () => saveAppearance({ animation: animation.value }));
  exit.addEventListener('change', () => saveAppearance({ exit: exit.value }));
  loop.addEventListener('change', () => saveAppearance({ loop: { kind: loop.value } }));
  angle.addEventListener('change', () => saveAppearance({ layout: { ...(draft ?? editingCue?.appearance ?? defaults).layout, angle: angle.valueAsNumber || 0 } }));
  spacing.addEventListener('change', () => saveAppearance({ spacing: (spacing.valueAsNumber || 0) / 100 }));
  opacity.addEventListener('change', () => saveAppearance({ opacity: (opacity.valueAsNumber || 100) / 100 }));
  accentOn.addEventListener('change', () => saveAppearance({ accent: accentOn.checked ? accent.value : null }));
  accent.addEventListener('input', () => previewAppearance({ accent: accent.value }));
  accent.addEventListener('change', () => saveAppearance({ accent: accent.value }));
  outline.addEventListener('input', () => previewAppearance({ outline: outline.value }));
  outline.addEventListener('change', () => saveAppearance({ outline: outline.value }));
  stroke.max = strokeLimit * 100;
  stroke.addEventListener('change', () => { if (Number.isFinite(stroke.valueAsNumber)) saveAppearance({ stroke: stroke.valueAsNumber / 100 }); });
  accentScale.addEventListener('change', () => { if (Number.isFinite(accentScale.valueAsNumber)) saveAppearance({ accentScale: accentScale.valueAsNumber }); });
  $('caption-style-all').addEventListener('click', () => {
    if (busy) return;
    const look = draft ?? editingCue?.appearance ?? defaults;
    const captions = project().captions.map(({ appearance, ...cue }) => cue);
    commit({ ...project(), captions, captionStyle: look.style, captionLayout: look.layout, captionAppearance: look });
    feedback('Every caption now uses this look.');
  });
  positionPicker.addEventListener('change', () => {
    const position = captionPositions.find(({ alignment }) => alignment === Number(positionPicker.value));
    if (!position) return;
    const { x, y, alignment } = position;
    saveAppearance({ layout: { ...(editingCue?.appearance ?? defaults).layout, x, y, alignment } });
  });
  $('caption-cancel').addEventListener('click', cancel);
  textMode.addEventListener('click', () => setMode(false));
  appearanceMode.addEventListener('click', () => setMode(true));
  $('caption-close').addEventListener('click', () => setOpen(false));
  list.addEventListener('click', (event) => {
    const row = event.target.closest('[data-cue]');
    if (row) select(row.dataset.cue, true);
  });
  find.addEventListener('input', () => {
    paintList();
    $('caption-replace-all').disabled = busy || !find.value || !list.children.length;
    feedback(find.value ? `${list.children.length} matching captions` : `${cues.length} captions`);
  });
  $('caption-search').addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy || !find.value) return;
    const current = project();
    const replacement = $('caption-replace').value;
    let count = 0;
    const captions = current.captions.map((cue) => {
      const [text, second] = [cue.text, cue.second].map((line) => line?.split(find.value).join(replacement).trim());
      if (text === cue.text && second === cue.second) return cue;
      count++;
      const { second: old, ...rest } = text === cue.text ? cue : rewordCaption(cue, text);
      return { ...rest, ...(second && { second }) };
    });
    if (captions.some((cue) => !cue.text || cue.text.length > 1000)) {
      feedback('Each caption must contain 1 to 1,000 characters after replacement.', true);
      return;
    }
    if (count) commit({ ...current, captions });
    feedback(count ? `Updated ${count} ${count === 1 ? 'caption' : 'captions'}.` : 'No caption text changed.');
  });

  function paintPresetButtons() {
    $('caption-preset-apply').disabled = $('caption-preset-remove').disabled = writingPreset || !presetPicker.value;
    $('caption-preset-save').disabled = writingPreset || !presetName.value.trim();
    $('caption-preset-save').textContent = presets.some(({ name }) => name === presetName.value.trim())
      ? 'Update preset' : 'Save appearance';
  }

  function paintPresets(name) {
    presetPicker.replaceChildren(new Option('Choose a preset', ''), ...presets.map((preset) => new Option(preset.name, preset.name)));
    presetPicker.value = presets.some((preset) => preset.name === name) ? name : '';
    paintPresetButtons();
  }

  async function loadPresets() {
    if (writingPreset) return;
    try {
      const result = await bridge.captionPresets('list');
      if (writingPreset) return;
      presets = result;
      paintPresets(presetPicker.value);
    } catch (error) { $('caption-preset-status').textContent = message(error); }
  }

  async function writePreset(action) {
    if (busy || writingPreset) return;
    const name = action === 'save' ? presetName.value.trim() : presetPicker.value;
    if (!name) return;
    writingPreset = true;
    paintPresetButtons();
    try {
      presets = await bridge.captionPresets(action, name, editingCue?.appearance ?? defaults);
      paintPresets(action === 'save' ? name : '');
      $('caption-preset-status').textContent = action === 'save' ? 'Preset saved.' : 'Preset deleted.';
    } catch (error) { $('caption-preset-status').textContent = message(error); }
    finally { writingPreset = false; paintPresetButtons(); }
  }

  presetName.addEventListener('input', paintPresetButtons);
  presetPicker.addEventListener('change', paintPresetButtons);
  $('caption-preset-save').addEventListener('click', () => writePreset('save'));
  $('caption-preset-remove').addEventListener('click', () => writePreset('remove'));
  $('caption-preset-apply').addEventListener('click', () => {
    const preset = presets.find(({ name }) => name === presetPicker.value);
    if (!preset) return;
    saveAppearance(instead(preset.appearance), true);
    $('caption-preset-status').textContent = applyAll.checked ? 'Preset applied to all captions.' : 'Preset applied.';
  });
  paintPresetButtons();
  function timingValues() {
    const start = startInput.value === formatTime(editingCue.start) ? editingCue.start : parseTime(startInput.value);
    const end = endInput.value === formatTime(editingCue.end) ? editingCue.end : parseTime(endInput.value);
    const limit = duration();
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= Math.min(end, limit) || end > limit + 0.005) return;
    return { start, end: Math.min(end, limit) };
  }

  function showInputError(field, invalid = false) {
    if (invalid) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', inputError.id);
    } else {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
    const error = textInput.hasAttribute('aria-invalid') ? 'Enter caption text.'
      : startInput.hasAttribute('aria-invalid') || endInput.hasAttribute('aria-invalid')
        ? 'Enter a start and end within the timeline, with the start first.' : '';
    if (inputError.textContent !== error) inputError.textContent = error;
    inputError.hidden = !error;
  }

  function clearInputErrors() {
    for (const field of [textInput, startInput, endInput]) showInputError(field);
  }

  function applyInput(field) {
    if (!editingCue || busy) return;
    const cue = editingCue;
    let change;
    if (field === textInput) {
      const text = textInput.value.trim();
      showInputError(textInput, !text);
      if (!text || text === cue.text) return;
      change = { text };
    } else {
      change = timingValues();
      if (!change) {
        showInputError(field, true);
        return;
      }
      showInputError(startInput);
      showInputError(endInput);
      if (cue.start === change.start && cue.end === change.end) return;
    }
    if (inputSession?.field !== field) inputSession = { field, cue };
    // The words keep the times they had before the typing started.
    const next = change.text !== undefined ? rewordCaption({ ...inputSession.cue, start: cue.start, end: cue.end }, change.text)
      : { ...cue, ...change, ...(cue.words && { words: shiftedWords(cue.words, change.start - cue.start, change.end - change.start) }) };
    const wasVisible = previewTime >= cue.start && previewTime < cue.end;
    replaceCue(next, undefined, inputSession);
    if (wasVisible && (previewTime < next.start || previewTime >= next.end)) seek(next.start);
  }

  reveal.addEventListener('change', () => {
    if (!editingCue || busy) return;
    const { reveal: previous, ...cue } = editingCue;
    const value = Math.min(cue.end - cue.start - 0.05, reveal.valueAsNumber || 0);
    replaceCue(value > 0 ? { ...cue, reveal: Math.round(value * 1000) / 1000 } : cue);
  });
  $('caption-reveal-here').addEventListener('click', () => {
    if (!editingCue || busy) return;
    const value = Math.round((previewTime - editingCue.start) * 1000) / 1000;
    if (value <= 0 || previewTime >= editingCue.end) { feedback('Move the playhead inside this caption first.', true); return; }
    replaceCue({ ...editingCue, reveal: value });
  });

  for (const field of [textInput, startInput, endInput]) {
    field.addEventListener('input', (event) => { if (!event.isComposing) applyInput(field); });
    field.addEventListener('compositionend', () => applyInput(field));
    field.addEventListener('blur', () => {
      inputSession = undefined;
      if (!editingCue || busy) return;
      if (field === textInput) {
        if (field.value !== editingCue.text) {
          const leading = field.value.length - field.value.trimStart().length;
          const { selectionStart, selectionEnd } = field;
          field.value = editingCue.text;
          field.setSelectionRange(Math.max(0, selectionStart - leading), Math.max(0, selectionEnd - leading));
        }
        showInputError(field);
      } else if (timingValues()) {
        field.value = formatTime(field === startInput ? editingCue.start : editingCue.end);
      }
    });
    if (field !== textInput) field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) field.blur();
    });
  }

  $('caption-split').addEventListener('click', () => {
    if (!editingCue || busy) return;
    const cue = { ...editingCue };
    if (project().captions.length >= 20000) { feedback('This project has reached its caption limit.', true); return; }
    const cursor = textInput.selectionStart;
    const first = textInput.value.slice(0, cursor).trim();
    const second = textInput.value.slice(cursor).trim();
    if (!first || !second) { feedback('Place the text cursor between the parts you want to split.', true); return; }
    // The second part starts with its first word, when that is known.
    const place = cue.text.length - second.length;
    const spoken = cue.words?.find(({ to }) => to > place);
    const estimate = cue.start + (spoken ? spoken.start : (cue.end - cue.start) * first.length / (first.length + second.length));
    const rounded = Math.round(estimate * 100) / 100;
    const boundary = rounded > cue.start && rounded < cue.end ? rounded : estimate;
    if (boundary <= cue.start || boundary >= cue.end) { feedback('Extend the caption before splitting it.', true); return; }
    const seconds = splitSecond(cue.second, place / cue.text.length);
    const following = { ...cue, id: crypto.randomUUID(), start: boundary, text: second, ...seconds[1] };
    if (cue.words) {
      following.words = shiftedWords(cue.words.filter(({ from }) => from >= place), boundary - cue.start, cue.end - boundary, place);
      cue.words = shiftedWords(cue.words.filter(({ to }) => to <= first.length), 0, boundary - cue.start);
    }
    selection = following.id;
    replaceCue({ ...cue, end: boundary, text: first, ...seconds[0] }, following);
    select(following.id, true);
    feedback('Caption split.');
  });
  $('caption-remove').addEventListener('click', () => {
    if (!selection || busy) return;
    const current = project();
    commit({ ...current, captions: current.captions.filter((cue) => cue.id !== selection) });
  });
  $('caption-import').addEventListener('click', async () => {
    try {
      const cues = await bridge.readSubtitles();
      if (!cues) return;
      const current = project();
      const captions = cues.map((cue) => ({ ...cue, id: crypto.randomUUID() }));
      commit({ ...current, captions });
      const late = captions.filter(({ start }) => start >= duration()).length;
      flash(`Loaded ${captions.length} ${captions.length === 1 ? 'caption' : 'captions'}.${current.captions.length ? ' Ctrl+Z brings back the old ones.' : ''}${late ? ` ${late} ${late === 1 ? 'starts' : 'start'} after the end of the video and will not show.` : ''}`);
    } catch (error) { feedback(message(error), true); }
  });
  $('caption-srt').addEventListener('click', async () => {
    try { if (await bridge.saveSubtitles(project(), $('caption-srt-show').hidden ? 'both' : $('caption-srt-show').value)) flash('SRT saved.'); }
    catch (error) { feedback(message(error), true); }
  });

  return {
    refreshFonts() { fillFonts(fontPicker); languages.refreshFonts(); },
    get opened() { return !panel.hidden; },
    get selection() { return selection; },
    get busy() { return busy; },
    render, showTime, setProgress, cancel,
    open(id) { setOpen(true); select(id, false); },
    close() { setOpen(false); },
    clearSelection() { if (selection) select(null, false); },
    reset() {
      endDrag();
      draft = undefined;
      selection = null;
      inputSession = undefined;
      clearInputErrors();
      activeLanguage = null;
      find.value = $('caption-replace').value = '';
      cues = undefined;
      setMode(false);
      if (busy) cancel();
      render();
    }
  };
}
