// The sound tools of the inspector that came with the sound rows: running over into the next sound.
import { assetSound, blendLimit, blendLimits, nextTouching, soundTransitions } from './sound-blend.js';
import { fillRange } from './setting-rows.js';
import { balanceName, cleanBalance, cleanSides, sideKinds } from './sound-sides.js';

const $ = (id) => document.getElementById(id);
const usualBlend = 0.5;

export function createSoundPanel({ getProject, getEntries, getEntry, getAssets, change, commit, flash, preview }) {
  const blend = $('sound-blend');
  const paintBlend = () => { fillRange(blend); blend.nextElementSibling.textContent = `${blend.valueAsNumber.toFixed(2)} s`; };

  const [balance, sides] = [$('sound-balance'), $('sound-sides')];
  sides.append(...Object.entries(sideKinds).map(([id, name]) => new Option(name, id)));
  const paintBalance = () => { fillRange(balance); balance.nextElementSibling.textContent = balanceName(balance.value / 100); };

  // The next clip on the row, when both have a sound that can run over.
  const partner = (entry) => {
    const assets = getAssets();
    const next = entry && nextTouching(getEntries(), entry);
    return next && [entry, next].every(({ clip }) => assetSound(clip, assets)) ? next : undefined;
  };

  function render(entry, asset) {
    const { clip, track } = entry;
    $('sides-row').hidden = !asset?.hasAudio;
    balance.disabled = sides.disabled = track.locked || asset?.missing;
    if (!balance.matches(':active')) { balance.value = Math.round((clip.balance ?? 0) * 100); paintBalance(); }
    sides.value = clip.sides ?? '';
    const next = partner(entry);
    const drawn = next && soundTransitions(getEntries(), getProject().transitions).get(entry.clip.id);
    $('blend-row').hidden = !next;
    if (next && !blend.matches(':active')) {
      blend.max = Math.max(0.05, Math.floor(blendLimit(entry, next) * 20) / 20);
      blend.value = drawn?.duration ?? (entry.clip.blend?.to === next.clip.id ? entry.clip.blend.duration : 0);
      blend.disabled = entry.track.locked || Boolean(drawn);
      $('blend-row').title = drawn ? 'The transition between these clips blends their sound. Click its sign on the cut to change it' : 'The sound runs over into the next clip on this row';
      paintBlend();
    }
  }

  blend.addEventListener('input', paintBlend);
  blend.addEventListener('change', () => {
    const entry = getEntry();
    const next = partner(entry);
    if (next) change(entry.clip, { blend: blend.valueAsNumber >= blendLimits[0] ? { to: next.clip.id, duration: blend.valueAsNumber } : undefined, ...(blend.valueAsNumber && entry.clip.fadeOut && { fadeOut: 0 }) });
  });

  balance.addEventListener('input', () => { paintBalance(); preview.setBalance(getEntry()?.clip.id, { balance: balance.value / 100 }); });
  balance.addEventListener('change', () => { const entry = getEntry(); if (entry) change(entry.clip, { balance: cleanBalance(balance.value / 100) }); });
  balance.addEventListener('dblclick', () => { balance.value = 0; balance.dispatchEvent(new Event('input')); balance.dispatchEvent(new Event('change')); });
  sides.addEventListener('change', () => { const entry = getEntry(); if (entry) change(entry.clip, { sides: cleanSides(sides.value) }); });

  // Every chosen sound runs over into the chosen one after it. A single clip runs over into its neighbour.
  function crossfade(ids) {
    const entries = getEntries();
    const wanted = new Map(entries.filter(({ clip, track }) => ids.has(clip.id) && !track.locked).flatMap((entry) => {
      const next = partner(entry);
      return next && (ids.size === 1 || ids.has(next.clip.id)) ? [[entry.clip.id, { to: next.clip.id, duration: Math.min(usualBlend, blendLimit(entry, next)) }]] : [];
    }));
    if (!wanted.size) return flash('A crossfade needs two clips with sound that touch each other on one row.', true);
    const project = getProject();
    const starts = new Set([...wanted.values()].map(({ to }) => to));
    commit({ ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.map((clip) => wanted.has(clip.id) || starts.has(clip.id)
      ? { ...clip, ...(wanted.has(clip.id) && { blend: wanted.get(clip.id), ...(clip.fadeOut && { fadeOut: 0 }) }), ...(starts.has(clip.id) && clip.fadeIn && { fadeIn: 0 }) } : clip) })) });
    flash(wanted.size === 1 ? 'The sound runs over into the next clip. Change how long under Sound.' : `${wanted.size} crossfades were added.`);
  }
  return { render, crossfade };
}
