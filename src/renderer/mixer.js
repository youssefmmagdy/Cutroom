// The mixer: a volume for each track, live level meters, and how loud the video is compared with the export.
import { audioStems, evaluate, trackVolume } from './project-model.js';
import { goalOf, loudnessGoals } from './loudness-goals.js';
import { fillRange } from './setting-rows.js';
import { bandLimit, cleanTone, toneBands, toneTools } from './sound-mix.js';
import { balanceName, cleanBalance } from './sound-sides.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
// A meter goes from -48 dB to 0.
const depth = 48;
export const meterPart = (peak) => peak > 0 ? Math.max(0, Math.min(1, 1 + 20 * Math.log10(peak) / depth)) : 0;
const signed = (value) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}`;

export function createMixer({ getProject, getAssets, preview, measure, setTrack, setRowSound, setGoal, solo, flash }) {
  const panel = $('mixer');
  const button = $('mixer-open');
  const rows = $('mixer-tracks');
  const like = $('mixer-like-export');
  let meters = new Map();
  let frame;
  let measuredKey;
  let result;
  let timer;
  let working = false;
  // The row whose balance and tone are open.
  let opened;
  $('mixer-goal').append(...Object.entries(loudnessGoals).map(([id, [name, target]]) => new Option(target ? `${name} (${String(target).replace('-', '−')})` : name, id)));
  like.checked = localStorage.getItem('preview-loudness') !== 'off';

  const audible = () => getProject().tracks.filter(({ kind, clips }) => kind === 'audio' || kind === 'video' && clips.some((clip) => getAssets().get(clip.assetId)?.hasAudio));

  function render() {
    if (panel.hidden) return;
    const { goal, peak } = goalOf(getProject());
    $('mixer-goal').value = goal;
    if (document.activeElement !== $('mixer-peak')) $('mixer-peak').value = peak;
    // The row that had the focus gets it back.
    const [was] = Object.entries(document.activeElement?.closest('#mixer-tracks') ? document.activeElement.dataset : {}).filter(([key]) => key !== 'step');
    const focus = was && `[data-${was[0]}="${was[1]}"]`;
    meters = new Map();
    rows.replaceChildren(...audible().flatMap((track) => {
      const row = document.createElement('div');
      row.className = 'mixer-row';
      const name = document.createElement('span');
      name.textContent = name.title = track.name;
      const mute = document.createElement('button');
      mute.type = 'button';
      mute.className = 'icon-button';
      mute.dataset.mute = track.id;
      mute.title = track.muted ? 'Unmute track' : 'Mute track';
      mute.setAttribute('aria-label', `${mute.title} — ${track.name}`);
      mute.setAttribute('aria-pressed', String(track.muted));
      mute.innerHTML = `<i class="dynamic-icon">${icon(track.muted ? 'volume-off' : 'volume')}</i>`;
      const slider = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 200, step: 1, value: Math.round(trackVolume(track) * 100), disabled: track.muted, title: 'Double-click for 100%' });
      slider.dataset.level = track.id;
      slider.setAttribute('aria-label', `Volume of ${track.name}`);
      slider.style.setProperty('--fill', `${slider.value / 2}%`);
      const value = document.createElement('output');
      value.textContent = `${slider.value}%`;
      const meter = document.createElement('span');
      meter.className = 'level-meter';
      meter.append(document.createElement('b'));
      meters.set(track.id, meter);
      const alone = document.createElement('button');
      alone.type = 'button';
      alone.className = 'icon-button';
      alone.dataset.solo = track.id;
      alone.setAttribute('aria-label', `Solo — ${track.name}`);
      alone.innerHTML = `<i class="dynamic-icon">${icon('headphones')}</i>`;
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'icon-button';
      more.dataset.more = track.id;
      more.title = 'Balance and tone of this row';
      more.setAttribute('aria-label', `${more.title} — ${track.name}`);
      more.setAttribute('aria-expanded', String(opened === track.id));
      more.classList.toggle('is-used', Boolean(track.balance || track.tone || track.even));
      more.innerHTML = `<i class="dynamic-icon">${icon('sliders')}</i>`;
      row.append(name, alone, mute, slider, value, meter, more);
      return opened === track.id ? [row, details(track)] : [row];
    }));
    if (focus) rows.querySelector(focus)?.focus();
    solo.render();
    paintLoudness();
  }

  // The balance, the even volume and the tone of one row.
  function details(track) {
    const box = document.createElement('fieldset');
    box.className = 'mixer-details';
    box.disabled = busy;
    box.setAttribute('aria-label', `Balance and tone of ${track.name}`);
    const line = (text, key, low, high, step, value) => {
      const label = Object.assign(document.createElement('label'), { className: 'mixer-line', textContent: text });
      const slider = Object.assign(document.createElement('input'), { type: 'range', min: low, max: high, step, value });
      slider.dataset.sound = key;
      slider.title = 'Double-click to reset';
      label.append(slider, document.createElement('output'));
      paintLine(slider);
      return label;
    };
    const even = Object.assign(document.createElement('label'), { className: 'check-setting', title: 'Brings every recording in this row to the same level, and quiet and loud parts closer together' });
    const check = Object.assign(document.createElement('input'), { type: 'checkbox', checked: Boolean(track.even) });
    check.dataset.sound = 'level';
    even.append(check, ' Even volume');
    box.append(line('Balance', 'balance', -100, 100, 1, (track.balance ?? 0) * 100), even,
      ...Object.entries(toneBands).map(([key, [name]]) => line(name, key, -bandLimit, bandLimit, 1, track.tone?.[key] ?? 0)),
      ...Object.entries(toneTools).map(([key, name]) => line(name, key, 0, 100, 10, (track.tone?.[key] ?? 0) * 100)));
    return box;
  }
  function paintLine(slider) {
    const { sound } = slider.dataset;
    fillRange(slider);
    slider.nextElementSibling.textContent = sound === 'balance' ? balanceName(slider.value / 100) : sound in toneBands ? `${slider.valueAsNumber > 0 ? '+' : ''}${slider.value} dB` : `${slider.value}%`;
  }
  let busy = false;
  // A new tone is made ready first, for every recording in the row, so nothing plays without it.
  async function changeRow(change) {
    busy = true;
    rows.querySelector('.mixer-details').disabled = true;
    try { await setRowSound(opened, change); } catch (error) { flash(error.message, true); }
    busy = false;
    render();
  }

  function paintLoudness() {
    const text = $('mixer-loudness');
    if (working) text.textContent = 'Measuring…';
    else if (!result) text.textContent = 'Not measured yet.';
    else if (!result.sound || result.measured === null) text.textContent = 'No sound to measure.';
    else text.textContent = `This project has ${signed(result.measured)} LUFS. ${goalOf(getProject()).target ? `The export makes it ${Math.abs(result.gain).toFixed(1)} dB ${result.gain < 0 ? 'quieter' : 'louder'}.` : 'The export keeps it.'}`;
    const { target, peak } = goalOf(getProject());
    const { after } = result?.sound && !working ? result : {};
    $('mixer-result').hidden = !after || !Number.isFinite(after.loudness);
    if ($('mixer-result').hidden) return;
    const show = (id, value, good, hint) => { $(id).textContent = value; $(id).classList.toggle('is-off', !good); $(id).parentElement.title = hint; };
    show('mixer-lufs', `${signed(after.loudness)} LUFS`, !target || Math.abs(after.loudness - target) <= 0.5, target ? `The goal is ${signed(target)} LUFS` : 'How loud the finished video is');
    show('mixer-range', `${after.range.toFixed(1)} LU`, true, 'How far quiet and loud parts lie apart. Speech for phones is often under 8');
    show('mixer-top', `${signed(after.peak)} dB`, after.peak <= peak + 0.05, `The limit is ${signed(peak)} dB`);
  }
  const apply = () => preview.setLoudness(like.checked && result?.sound ? result.gain : 0, like.checked ? goalOf(getProject()).peak : undefined);

  // Measures again a moment after the sound of the project changed. It works in the background, on the same mix as the export.
  function projectChanged() {
    render();
    const { tracks, transitions, loudness } = getProject();
    const stems = audioStems(evaluate({ tracks }).entries, getAssets(), transitions);
    const key = stems.length && JSON.stringify([loudness, stems.map((stem) => [stem.assetId, stem.in, stem.out, stem.start, stem.volume, stem.keys?.volume, stem.speed, stem.curve, stem.preservePitch, stem.fadeIn, stem.fadeOut, stem.voice, stem.voiceEffect, stem.tone, stem.level,
      stem.loud, stem.balance, stem.sides, stem.rowBalance, stem.row, stem.blendIn, stem.blendOut])]);
    if (key === measuredKey) return;
    clearTimeout(timer);
    if (!key) { measuredKey = key; result = undefined; working = false; apply(); paintLoudness(); return; }
    if (!like.checked && panel.hidden) return;
    timer = setTimeout(async () => {
      measuredKey = key;
      working = true;
      paintLoudness();
      const found = await measure(getProject()).catch(() => undefined);
      if (measuredKey !== key) return;
      working = false;
      result = found;
      if (!found) measuredKey = undefined;
      apply();
      paintLoudness();
    }, 1200);
  }

  function draw() {
    const levels = preview.levels();
    const show = (meter, peak) => {
      const old = Number(meter.dataset.part) || 0;
      // It rises at once and falls slowly, so the eye can follow.
      const part = Math.max(meterPart(peak), old - 0.025);
      meter.dataset.part = part;
      meter.firstChild.style.scale = `${part} 1`;
      meter.classList.toggle('is-over', peak >= 0.99);
    };
    show($('master-meter'), levels.master);
    for (const [id, meter] of meters) show(meter, levels.tracks.get(id) ?? 0);
    const active = levels.playing || [$('master-meter'), ...meters.values()].some((meter) => Number(meter.dataset.part) > 0);
    frame = active ? requestAnimationFrame(draw) : undefined;
  }

  function toggle(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) { panel.style.maxHeight = `${Math.max(200, button.getBoundingClientRect().top - 16)}px`; render(); projectChanged(); }
  }
  button.addEventListener('click', () => toggle(panel.hidden));
  // It stays open while somebody plays the video to watch the levels.
  document.addEventListener('pointerdown', (event) => { if (!panel.hidden && !event.target.closest('#mixer, #mixer-open, .transport-buttons')) toggle(false); });
  for (const part of [panel, button]) part.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) { event.stopPropagation(); toggle(false); button.focus(); } });
  like.addEventListener('change', () => { localStorage.setItem('preview-loudness', like.checked ? 'on' : 'off'); apply(); projectChanged(); });
  rows.addEventListener('input', ({ target }) => {
    if (target.dataset.sound && target.type === 'range') { paintLine(target); if (target.dataset.sound === 'balance') preview.setTrackBalance(opened, target.value / 100); return; }
    if (!target.dataset.level) return;
    target.style.setProperty('--fill', `${target.value / 2}%`);
    target.nextElementSibling.textContent = `${target.value}%`;
    preview.setTrackVolume(target.dataset.level, target.valueAsNumber / 100);
  });
  const save = (id, change) => { try { setTrack(id, change); } catch (error) { flash(error.message, true); } };
  const toneNow = () => cleanTone(Object.fromEntries([...rows.querySelectorAll('.mixer-details [type=range]')].filter(({ dataset }) => dataset.sound !== 'balance').map(({ dataset, valueAsNumber }) => [dataset.sound, dataset.sound in toneBands ? valueAsNumber : valueAsNumber / 100])));
  rows.addEventListener('change', ({ target }) => {
    const { sound } = target.dataset;
    if (sound === 'balance') save(opened, { balance: cleanBalance(target.value / 100) });
    else if (sound === 'level') changeRow({ even: target.checked || undefined });
    else if (sound) changeRow({ tone: toneNow() });
  });
  rows.addEventListener('change', ({ target }) => { if (target.dataset.level) save(target.dataset.level, { volume: target.valueAsNumber / 100 }); });
  rows.addEventListener('dblclick', ({ target }) => { if (target.dataset.sound && target.type === 'range') { target.value = 0; paintLine(target); target.dispatchEvent(new Event('change', { bubbles: true })); } });
  rows.addEventListener('dblclick', ({ target }) => { if (target.dataset.level) save(target.dataset.level, { volume: 1 }); });
  rows.addEventListener('click', ({ target }) => {
    const { solo: alone, more } = target.closest('[data-solo], [data-more]')?.dataset ?? {};
    if (alone) return solo.toggle(alone);
    if (more) { opened = opened === more ? undefined : more; return render(); }
    const id = target.closest('[data-mute]')?.dataset.mute;
    if (id) save(id, { muted: !getProject().tracks.find((track) => track.id === id).muted });
  });
  $('mixer-goal').addEventListener('change', ({ target }) => setGoal({ goal: target.value }));
  $('mixer-peak').addEventListener('change', ({ target }) => { if (Number.isFinite(target.valueAsNumber)) setGoal({ peak: target.valueAsNumber }); render(); });
  return { projectChanged, playing() { frame ??= requestAnimationFrame(draw); } };
}
