// The mixer: a volume for each track, live level meters, and how loud the video is compared with the export.
import { evaluate, isFrozen, isLayerKind, trackVolume } from './project-model.js';
import { highestValue } from './keyframes.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
// A meter goes from -48 dB to 0.
const depth = 48;
export const meterPart = (peak) => peak > 0 ? Math.max(0, Math.min(1, 1 + 20 * Math.log10(peak) / depth)) : 0;
const decibels = (value) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}`;

export function createMixer({ getProject, getAssets, preview, measure, setTrack, flash }) {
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
  like.checked = localStorage.getItem('preview-loudness') !== 'off';

  const audible = () => getProject().tracks.filter(({ kind, clips }) => kind === 'audio' || kind === 'video' && clips.some((clip) => getAssets().get(clip.assetId)?.hasAudio));

  function render() {
    if (panel.hidden) return;
    const focus = document.activeElement?.closest('#mixer-tracks') ? document.activeElement.dataset : null;
    meters = new Map();
    rows.replaceChildren(...audible().map((track) => {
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
      row.append(name, mute, slider, value, meter);
      return row;
    }));
    if (focus) rows.querySelector(focus.level ? `[data-level="${focus.level}"]` : `[data-mute="${focus.mute}"]`)?.focus();
    paintLoudness();
  }

  function paintLoudness() {
    const text = $('mixer-loudness');
    if (working) text.textContent = 'Measuring…';
    else if (!result) text.textContent = 'Not measured yet.';
    else if (!result.sound || result.measured === null) text.textContent = 'No sound to measure.';
    else text.textContent = `This project: ${decibels(result.measured)} LUFS. The export makes it ${Math.abs(result.gain).toFixed(1)} dB ${result.gain < 0 ? 'quieter' : 'louder'}, to −14 LUFS.`;
  }
  const apply = () => preview.setLoudness(like.checked && result?.sound ? result.gain : 0);

  // Measures again a moment after the sound of the project changed. It works in the background, on the same mix as the export.
  function projectChanged() {
    render();
    const { tracks } = getProject();
    const heard = evaluate({ tracks, transitions: [] }).entries.filter(({ track, clip }) => !track.muted && !clip.muted && !clip.off && !isFrozen(clip) && !isLayerKind(track.kind) && getAssets().get(clip.assetId)?.hasAudio && highestValue(clip, 'volume') > 0);
    const key = heard.length && JSON.stringify(heard.map(({ clip, track, start }) => [clip.assetId, clip.in, clip.out, start, clip.volume, clip.keys?.volume, clip.speed, clip.curve, clip.preservePitch, clip.fadeIn, clip.fadeOut, clip.voice, clip.voiceEffect, clip.tone, clip.level, trackVolume(track)]));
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
    if (open) { render(); projectChanged(); }
  }
  button.addEventListener('click', () => toggle(panel.hidden));
  // It stays open while somebody plays the video to watch the levels.
  document.addEventListener('pointerdown', (event) => { if (!panel.hidden && !event.target.closest('#mixer, #mixer-open, .transport-buttons')) toggle(false); });
  for (const part of [panel, button]) part.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) { event.stopPropagation(); toggle(false); button.focus(); } });
  like.addEventListener('change', () => { localStorage.setItem('preview-loudness', like.checked ? 'on' : 'off'); apply(); projectChanged(); });
  rows.addEventListener('input', ({ target }) => {
    if (!target.dataset.level) return;
    target.style.setProperty('--fill', `${target.value / 2}%`);
    target.nextElementSibling.textContent = `${target.value}%`;
    preview.setTrackVolume(target.dataset.level, target.valueAsNumber / 100);
  });
  const save = (id, change) => { try { setTrack(id, change); } catch (error) { flash(error.message, true); } };
  rows.addEventListener('change', ({ target }) => { if (target.dataset.level) save(target.dataset.level, { volume: target.valueAsNumber / 100 }); });
  rows.addEventListener('dblclick', ({ target }) => { if (target.dataset.level) save(target.dataset.level, { volume: 1 }); });
  rows.addEventListener('click', ({ target }) => {
    const id = target.closest('[data-mute]')?.dataset.mute;
    if (id) save(id, { muted: !getProject().tracks.find((track) => track.id === id).muted });
  });
  return { projectChanged, playing() { frame ??= requestAnimationFrame(draw); } };
}
