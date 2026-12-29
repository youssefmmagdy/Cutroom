// The small cutting tools in the right-click menu and the Audio panel: shots, cuts on the beat, another file for a clip,
// and two recordings that are lined up by their sound.
import { cameraLimit, fileOf, makeCameras, shareClock } from './cameras.js';
import { cutsToBeats, lineUp, soundShift, splitAtShots, swapHindrance, swapMedia, ToolProblem } from './cut-tools.js';
import { icon } from './icons.js';
import { clipLength, elapsedAt, isFrozen, mainTrackId } from './project-model.js';

const $ = (id) => document.getElementById(id);
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// `now()` gives the project and what is selected. `apply(next, id, together)` makes a change that can be undone, and selects what is named.
export function createCutMenu({ bridge, now, apply, flash, message, status, longWork, artOf, importMore }) {
  let swapped;

  const chosen = () => { const { allEntries, selectedClips } = now(); return allEntries.filter(({ clip }) => selectedClips.has(clip.id)); };
  const present = (clip) => { const asset = now().assets.get(clip.assetId); return asset && !asset.missing ? asset : undefined; };
  const shotClips = () => chosen().filter(({ clip, track }) => track.kind === 'video' && !track.locked && !isFrozen(clip) && present(clip)?.kind === 'video');

  // The first one stays where it is: on the main video, then on another picture row, then a sound.
  // The main row first, then the pictures and the sounds. Rows count from the main one outwards, as their names do.
  const rank = ({ track, start }) => {
    const rows = now().project.tracks.map(({ id }) => id);
    return (track.id === mainTrackId ? 0 : track.kind === 'video' ? 1e8 : 2e8) + Math.abs(rows.indexOf(track.id) - rows.indexOf(mainTrackId)) * 1e5 + start;
  };
  // The recordings among the selected clips. Sound that was taken out of a video counts as its video.
  function recordings() {
    const files = new Map();
    for (const entry of chosen()) {
      if (!present(entry.clip)?.hasAudio || isFrozen(entry.clip)) continue;
      const other = files.get(entry.clip.assetId);
      if (other && other.track.kind === entry.track.kind) return undefined;
      if (!other || entry.track.kind === 'video') files.set(entry.clip.assetId, entry);
    }
    return files.size > 1 ? [...files.values()].sort((a, b) => rank(a) - rank(b)) : undefined;
  }

  // Whether an entry of the right-click menu makes sense for what is selected.
  function offers(action, id) {
    const entry = now().allEntries.find(({ clip }) => clip.id === id);
    if (action === 'shots') return Boolean(entry) && shotClips().length > 0;
    if (action === 'align') return Boolean(entry && recordings());
    if (action === 'swap') return Boolean(entry && entry.clip.assetId && !entry.track.locked);
    return true;
  }

  async function split() {
    const clips = shotClips();
    if (!clips.length) return flash('Select a video on the timeline first.', true);
    const shots = await longWork(clips[0].clip.id, 'Looking for shot changes…', async () => {
      const found = new Map();
      for (const { clip } of clips) found.set(clip.assetId, [...new Set([...found.get(clip.assetId) ?? [], ...await bridge.shots(clip.assetId, clip.in, clip.out)])].sort((a, b) => a - b));
      return found;
    });
    if (!shots) return;
    const { project, assets, rate } = now();
    const { next, count, full } = splitAtShots(project, assets, clips.map(({ clip }) => clip.id), shots, rate);
    if (!next) return flash(full ? 'This project has reached its clip limit.' : 'No shot change was found here.', true);
    apply(next);
    flash(`Split at ${count} shot ${count === 1 ? 'change' : 'changes'}.${full ? ' Then the clip limit was reached.' : ''} Ctrl+Z puts the pieces together again.`);
  }

  // `id` is the music. Its beats decide where the cuts of the main video go.
  async function toBeats(id) {
    const entry = now().allEntries.find(({ clip }) => clip.id === id);
    if (!entry) return;
    const button = $('cuts-to-beats');
    button.disabled = true;
    status('Listening for the beats…', true);
    try {
      const beats = await bridge.beats(entry.clip.assetId);
      const { project, assets, allEntries, rate } = now();
      const music = allEntries.find(({ clip }) => clip.id === id);
      if (!music) return;
      const placed = beats.filter((beat) => beat >= music.clip.in && beat <= music.clip.out).map((beat) => music.start + elapsedAt(music.clip, beat));
      if (placed.length < 2) return flash('No steady beat was found in this sound.', true);
      const { next, cuts, joined, moved, there, stuck } = cutsToBeats(project, assets, placed, { rate });
      if (!cuts) return flash(joined ? 'These pieces run on from one to the next, so moving a cut would change nothing you can see.' : 'There is only one clip on the main track, so there is no cut to move.', true);
      const short = stuck ? ` ${stuck} could not move, because a clip beside ${stuck === 1 ? 'it' : 'them'} has no more footage.` : '';
      if (!next) return flash(there ? `${there === cuts ? 'Every cut is' : 'The cuts near a beat are'} on the beat already.${short}` : `No cut is close enough to a beat.${short}`, !there);
      apply(next);
      flash(`${moved} of ${cuts} ${cuts === 1 ? 'cut' : 'cuts'} moved onto the beat. The video is as long as before.${short}`);
    } catch (error) { flash(message(error), true); }
    finally { status('Ready'); button.disabled = false; }
  }

  const waveOf = async (id) => artOf(id)?.peaks?.length ? artOf(id).peaks : (await bridge.artwork(id)).peaks;
  // Compares the sound of files, each one read only once.
  function listener() {
    const waves = new Map();
    const wave = (id) => { if (!waves.has(id)) waves.set(id, waveOf(id)); return waves.get(id); };
    return async (first, second) => {
      if (![first, second].every((id) => now().assets.get(id)?.hasAudio)) return undefined;
      const both = await Promise.all([wave(first), wave(second)]);
      // The line at the bottom is drawn before the work starts.
      await new Promise((resolve) => { setTimeout(resolve, 30); });
      return both.every((list) => list?.length) ? soundShift(...both) : undefined;
    };
  }
  let comparing = false;
  async function compared(work) {
    if (comparing) return;
    comparing = true;
    status('Comparing the sound…', true);
    try { await work(); }
    catch (error) { flash(error instanceof ToolProblem ? error.message : message(error), true); }
    finally { comparing = false; status('Ready'); }
  }

  const align = () => compared(async () => {
    const list = recordings();
    if (!list) return flash('Select two or more recordings of the same moment, such as a video and the sound of a microphone.', true);
    const { shifts, how } = await shareClock(list, listener());
    const [first, ...rest] = list;
    const heard = rest.filter(({ clip }) => how.get(fileOf(clip)) === 'sound');
    if (!heard.length) return flash(`No common sound was found in ${rest.length > 1 ? 'these recordings' : 'these two'}. They need to be recordings of the same moment.`, true);
    const { assets } = now();
    let { project: next } = now();
    let last;
    for (const { clip } of heard) { last = lineUp(next, assets, first.clip.id, clip.id, -shifts.get(fileOf(clip))); ({ next } = last); }
    apply(next, last.id, list.map(({ clip }) => clip.id));
    const lost = rest.length - heard.length;
    if (lost) return flash(`${heard.length} of ${rest.length} lined up. In the ${lost > 1 ? 'others' : 'other one'} no common sound was found.`, true);
    if (heard.length > 1) return flash(`All ${list.length} recordings are lined up. Only the first video is heard, and sounds of their own replace it.`);
    flash(!last.sound ? 'Lined up. The second video is on its own row, without its sound. Remove parts of it to switch between the two.'
      : last.covers ? 'Lined up. This sound replaces the sound of the video, and both are linked.' : 'Lined up and linked. The video keeps its own sound where this one has none.');
  });

  // The videos and the microphones that become one multi-camera clip.
  function cameraClips() {
    const there = chosen().filter(({ clip }) => present(clip) && !isFrozen(clip)).sort((a, b) => rank(a) - rank(b));
    const pictures = there.filter(({ clip, track }) => track.kind === 'video' && present(clip).kind === 'video');
    const files = new Set(pictures.map(({ clip }) => fileOf(clip)));
    return { pictures, sounds: there.filter(({ clip, track }) => track.kind === 'audio' && !files.has(fileOf(clip))), count: files.size };
  }
  // Answers whether it was made.
  async function cameras() {
    let made;
    await compared(async () => {
      const { pictures, sounds, count } = cameraClips();
      if (count < 2) throw new ToolProblem('Select two or more videos of the same moment first. Hold Ctrl and click them.');
      if (count > cameraLimit) throw new ToolProblem(`A multi-camera clip has room for ${cameraLimit} cameras.`);
      const ids = (list) => list.map(({ clip }) => clip.id);
      const again = (list) => { const { allEntries } = now(); return list.map((id) => { const entry = allEntries.find(({ clip }) => clip.id === id); if (!entry) throw new ToolProblem('These clips were changed in the meantime. Try it again.'); return entry; }); };
      const [first, others] = [ids(pictures), ids(sounds)];
      const { shifts, how } = await shareClock([...pictures, ...sounds], listener());
      const { project, assets } = now();
      made = makeCameras(project, assets, { pictures: again(first), sounds: again(others), shifts });
      apply(made.next, made.id);
      const unheard = made.cams.flatMap(({ assetId }, index) => ['place', 'start'].includes(how.get(assetId)) ? [{ number: index + 1, how: how.get(assetId) }] : []);
      const names = unheard.map(({ number }) => number).join(' and ');
      flash(unheard.length ? `One clip out of ${count} cameras. No common sound was found for camera ${names}, so ${unheard.length > 1 ? 'they were' : 'it was'} ${unheard.every((one) => one.how === 'place') ? 'taken as it lay on the timeline' : 'started together with the first one'}. The arrows on its picture move it by single frames.`
        : `One clip out of ${count} cameras, lined up by their sound. Play the video and press 1 to ${count}, or click a camera, to switch.`, Boolean(unheard.length));
    });
    return Boolean(made);
  }

  function swapCard(asset, entry) {
    const hindrance = swapHindrance(entry, asset);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'media-card swap-card';
    card.dataset.swap = asset.id;
    card.disabled = Boolean(hindrance);
    card.title = hindrance || asset.name;
    const cover = document.createElement('span');
    cover.className = `media-card-cover${asset.kind === 'audio' ? ' audio-cover' : ''}`;
    cover.innerHTML = `<i class="dynamic-icon">${icon(asset.kind === 'audio' ? 'wave' : 'film')}</i>`;
    const picture = artOf(asset.id)?.cover;
    if (picture) cover.prepend(Object.assign(document.createElement('img'), { src: picture, alt: '', draggable: false }));
    cover.append(Object.assign(document.createElement('span'), { className: 'media-card-time', textContent: hindrance ? hindrance.split(':')[0].replace(/\.$/, '') : asset.kind === 'image' ? 'Still' : clock(asset.duration) }));
    card.append(cover, Object.assign(document.createElement('span'), { className: 'media-card-name', textContent: asset.name }));
    return card;
  }

  function fill() {
    const { project, assets, allEntries } = now();
    const entry = allEntries.find(({ clip }) => clip.id === swapped);
    if (!entry) { $('swap-dialog').close(); return; }
    const sound = entry.track.kind === 'audio';
    const files = project.items.map((id) => assets.get(id)).filter((asset) => asset && asset.id !== entry.clip.assetId && (sound ? asset.hasAudio : asset.kind !== 'audio'));
    files.sort((a, b) => Boolean(swapHindrance(entry, a)) - Boolean(swapHindrance(entry, b)));
    $('swap-note').textContent = files.length ? `Its place, its length (${Number(clipLength(entry.clip).toFixed(1))} s), its look and its movement stay.` : `There is no other ${sound ? 'sound' : 'video or photo'} in this project yet.`;
    $('swap-files').replaceChildren(...files.map((asset) => swapCard(asset, entry)));
  }

  function openSwap(id) {
    const entry = now().allEntries.find(({ clip }) => clip.id === id);
    if (!entry?.clip.assetId) return flash('Select a video, a photo or a sound on the timeline first.', true);
    if (entry.track.locked) return flash('This track is locked.', true);
    swapped = id;
    fill();
    $('swap-dialog').showModal();
  }
  $('swap-files').addEventListener('click', (event) => {
    const { swap } = event.target.closest('[data-swap]')?.dataset ?? {};
    if (!swap) return;
    const { project, assets, allEntries } = now();
    const asset = assets.get(swap);
    try {
      const next = swapMedia(project, assets, swapped, asset);
      $('swap-dialog').close();
      apply(next, swapped);
      const { clip } = allEntries.find((entry) => entry.clip.id === swapped);
      const spare = asset.kind !== 'image' && asset.duration - (clip.out - clip.in) > 0.1;
      flash(`Replaced with ${asset.name}.${spare ? ' Alt+← and Alt+→ choose another part of it.' : ''}`);
    } catch (error) { flash(error instanceof ToolProblem ? error.message : message(error), true); }
  });
  $('swap-import').addEventListener('click', async () => { await importMore(); if ($('swap-dialog').open) fill(); });

  return { offers, split, toBeats, align, cameras, openSwap };
}
