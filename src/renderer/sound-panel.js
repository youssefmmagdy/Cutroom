// The sound tools of the inspector that came with the sound rows: running over into the next sound.
import { assetSound, blendLimit, blendLimits, nextTouching, soundTransitions } from './sound-blend.js';
import { fitNote, musicWish, noFit, withMusic } from './music-fit.js';
import { roomPlaces, withRoom } from './room-tone.js';
import { fillRange } from './setting-rows.js';
import { balanceName, cleanBalance, cleanSides, sideKinds } from './sound-sides.js';

const $ = (id) => document.getElementById(id);
const usualBlend = 0.5;

export function createSoundPanel({ getProject, getEntries, getEntry, getAssets, change, commit, flash, preview, bridge, status, message, addAsset, getRange }) {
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
    $('fill-row').hidden = !asset?.hasAudio || Boolean(asset.soundKey);
    $('fit-part').hidden = track.kind !== 'audio';
    const range = getRange();
    $('fit-music').textContent = range ? 'Fit to the range' : 'Fit to the video';
    $('fit-note').textContent = `For music: it becomes as long as the ${range ? 'range' : 'video'}. Whole bars in the middle go or come twice, and the beginning and the ending stay.`;
    $('fit-music').disabled = $('fill-room').disabled = working || asset?.missing;
    $('fit-music').disabled ||= track.locked;
    const next = partner(entry);
    const drawn = next && soundTransitions(getEntries(), getProject().transitions).get(entry.clip.id);
    $('blend-row').hidden = !next;
    if (next && !blend.matches(':active')) {
      blend.max = Math.max(0.05, Math.floor(blendLimit(entry, next) * 20) / 20);
      blend.value = drawn?.duration ?? (entry.clip.soundBlend?.to === next.clip.id ? entry.clip.soundBlend.duration : 0);
      blend.disabled = entry.track.locked || Boolean(drawn);
      $('blend-row').title = drawn ? 'The transition between these clips blends their sound. Click its sign on the cut to change it' : 'The sound runs over into the next clip on this row';
      paintBlend();
    }
  }

  blend.addEventListener('input', paintBlend);
  blend.addEventListener('change', () => {
    const entry = getEntry();
    const next = partner(entry);
    if (next) change(entry.clip, { soundBlend: blend.valueAsNumber >= blendLimits[0] ? { to: next.clip.id, duration: blend.valueAsNumber } : undefined, ...(blend.valueAsNumber && entry.clip.fadeOut && { fadeOut: 0 }) });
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
      ? { ...clip, ...(wanted.has(clip.id) && { soundBlend: wanted.get(clip.id), ...(clip.fadeOut && { fadeOut: 0 }) }), ...(starts.has(clip.id) && clip.fadeIn && { fadeIn: 0 }) } : clip) })) });
    flash(wanted.size === 1 ? 'The sound runs over into the next clip. Change how long under Sound.' : `${wanted.size} crossfades were added.`);
  }

  // Both need a moment to listen. `plan` says what is wanted now, and it has to be the same when the listening is done.
  let working = false;
  async function listen(text, plan, work) {
    const wanted = plan();
    if (wanted.problem) return flash(wanted.problem, true);
    const buttons = [$('fit-music'), $('fill-room')];
    working = true;
    for (const button of buttons) button.disabled = true;
    status(text, true);
    try {
      const found = await work.listen(wanted);
      const now = plan();
      if (JSON.stringify(now) !== JSON.stringify(wanted)) return flash('The project was changed meanwhile. Press it once more.', true);
      work.done(now, found);
    } catch (error) { flash(message(error), true); }
    finally { working = false; status('Ready'); for (const button of buttons) button.disabled = false; }
  }
  $('fill-room').addEventListener('click', () => {
    const id = getEntry()?.clip.id;
    const assetId = getEntry()?.clip.assetId;
    listen('Listening for a quiet place…', () => { const plan = roomPlaces(getProject(), getAssets(), id); return plan.problem || plan.places.length ? plan : { problem: 'This recording has no silent places between its clips.' }; }, {
      listen: ({ variant }) => bridge.roomTone(assetId, variant),
      done(plan, room) {
        if (!room) return flash('No quiet piece was found in this recording. Nobody may speak for at least half a second, and the room must be heard.', true);
        addAsset(room);
        commit(withRoom(getProject(), getAssets(), plan, room), id);
        flash(`${plan.places.length === 1 ? 'One place was' : `${plan.places.length} places were`} filled with room tone.`);
      }
    });
  });
  $('fit-music').addEventListener('click', () => {
    const id = getEntry()?.clip.id;
    const assetId = getEntry()?.clip.assetId;
    listen('Listening for the bars…', () => musicWish(getProject(), getAssets(), id, getRange()), {
      listen: ({ wish }) => bridge.fitMusic(assetId, wish),
      done(wanted, plan) {
        if (!plan.pieces.length) return flash(noFit, true);
        commit(withMusic(getProject(), getAssets(), wanted, plan), wanted.chain[0].clip.id);
        flash(fitNote(plan, wanted));
      }
    });
  });
  return { render, crossfade };
}
