// Fills the silent places of a recording with the sound of its room, on a row of its own.
import { addTrack, audioGain, clipFades, evaluate, isFrozen, roundTime, sourceAt, trackVolume, volumeLimit } from './project-model.js';
import { assetSound } from './sound-blend.js';
import { valueNow } from './keyframes.js';
import { soundVariant } from './voice-effects.js';

const least = 0.04;
const edge = 0.02;
// Long places are filled with several pieces that run over into each other.
const over = 1;
const roomName = /^Room tone ([a-f\d]{8})[a-f\d]*\.wav$/;
const fromRoom = (asset, room) => { const [one, other] = [asset, room].map((file) => roomName.exec(file?.name ?? '')?.[1]); return Boolean(one) && one === other; };

const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
// Without the fades at the edges, which are places to fill.
const loudness = (entry, time) => { const { clip, track, start } = entry; return track.muted || clip.muted || clip.off || isFrozen(clip) ? 0 : valueNow(clip, 'volume', sourceAt(entry, time)) * trackVolume(track) * audioGain({ ...clip, soundBlend: undefined }, time - start); };

// Where the recording of a clip is silent: { variant, places: [{ start, end, fadeIn, fadeOut }], volume, … } or { problem }.
export function roomPlaces(project, assets, id) {
  const { entries } = evaluate(project);
  const chosen = entries.find(({ clip }) => clip.id === id);
  if (!chosen || !assetSound(chosen.clip, assets)) return { problem: 'Choose a clip with a voice first.' };
  const row = entries.filter(({ track }) => track.id === chosen.track.id).sort((a, b) => a.start - b.start);
  const sounds = (entry) => assetSound(entry.clip, assets) && !entry.clip.off && !entry.track.muted && (entry.clip.volume > 0 || entry.clip.keys?.volume);
  const own = row.filter((entry) => entry.clip.assetId === chosen.clip.assetId && sounds(entry));
  if (!own.length) return { problem: 'This clip makes no sound.' };
  const [from, to] = [own[0].start, Math.max(...own.map(({ end }) => end))];
  // What is heard on the row, without places that were turned down to nothing.
  const heard = [];
  const levels = [];
  for (const entry of row) {
    if (!sounds(entry) || entry.end <= from || entry.start >= to) continue;
    const { fadeIn, fadeOut } = clipFades(entry.clip);
    let [start, end] = [entry.start + (entry.start > from + 0.002 ? fadeIn : 0), entry.end - (entry.end < to - 0.002 ? fadeOut : 0)];
    if (entry.clip.keys?.volume) {
      const step = 0.02;
      let begin;
      for (let time = start; time < end; time += step) {
        const loud = loudness({ ...entry, clip: { ...entry.clip, fadeIn: 0, fadeOut: 0 } }, time) > 0.02;
        if (loud && begin === undefined) begin = time;
        if (!loud && begin !== undefined) { heard.push({ start: begin, end: time, fadeOut: 0.1, fadeIn: begin > start ? 0.1 : 0 }); begin = undefined; }
      }
      if (begin !== undefined) heard.push({ start: begin, end, fadeIn: begin > start ? 0.1 : fadeIn, fadeOut });
    } else if (end > start) heard.push({ start, end, fadeIn, fadeOut });
    if (entry.clip.assetId === chosen.clip.assetId) for (let part = 1; part < 10; part++) { const value = loudness({ ...entry, clip: { ...entry.clip, fadeIn: 0, fadeOut: 0 } }, entry.start + (entry.end - entry.start) * part / 10); if (value > 0.02) levels.push(value); }
  }
  const places = [];
  let [at, fade] = [from, 0];
  for (const piece of heard) {
    if (piece.start - at >= least) places.push({ start: at, end: piece.start, fadeIn: Math.max(edge, fade), fadeOut: Math.max(edge, piece.fadeIn) });
    if (piece.end > at) [at, fade] = [piece.end, piece.fadeOut];
  }
  if (to - at >= least) places.push({ start: at, end: to, fadeIn: Math.max(edge, fade), fadeOut: edge });
  // Beside a hard edge the room starts a moment earlier, so the recording does not end in silence.
  const filled = places.map((place) => ({ ...place, start: roundTime(Math.max(0, place.start - (place.fadeIn === edge ? edge : 0))), end: roundTime(place.end + (place.fadeOut === edge && place.end < to - 0.002 ? edge : 0)) }));
  const { clip, track } = chosen;
  return { variant: soundVariant({ ...clip, row: { tone: track.tone, even: track.even } }), places: filled, volume: Math.min(volumeLimit, roundTime(levels.length ? median(levels) : 1)),
    seconds: filled.reduce((sum, { start, end }) => sum + end - start, 0), look: { ...(clip.balance && { balance: clip.balance }), ...(clip.sides && { sides: clip.sides }) }, rowLook: track.balance ? { balance: track.balance } : {}, row: chosen.track.id };
}

// The project with the room in all of these places. Room that was laid for the same recording before is replaced.
export function withRoom(project, assets, { places, volume, look, rowLook }, room) {
  const old = (clip) => clip.assetId === room.id || fromRoom(assets.get(clip.assetId), room);
  const isRoomRow = (track) => track.kind === 'audio' && track.clips.length > 0 && track.clips.every(old);
  const kept = project.tracks.find((track) => isRoomRow(track) && !track.locked);
  let next = { ...project, items: [...new Set([...project.items, room.id])], tracks: project.tracks.map((track) => track.kind === 'audio' && !track.locked && track.clips.some(old) ? { ...track, clips: track.clips.filter((clip) => !old(clip)) } : track) };
  let id = kept?.id;
  if (!id) { const made = addTrack(next, 'audio'); id = made.track.id; next = { ...made.next, tracks: made.next.tracks.map((track) => track.id === id ? { ...track, name: 'Room tone' } : track) }; }
  const usable = room.duration - 2 * over;
  let shift = 0;
  const clips = places.flatMap(({ start, end, fadeIn, fadeOut }) => {
    const length = end - start;
    const count = Math.max(1, Math.ceil(length / usable));
    const ids = Array.from({ length: count }, () => crypto.randomUUID());
    // Every place takes another part of the room, so nothing repeats itself.
    const from = count === 1 ? over + shift % Math.max(0.001, usable - length) : over;
    shift += length + 1.7;
    return ids.map((key, index) => {
      const part = index < count - 1 ? usable : length - usable * (count - 1);
      return { id: key, assetId: room.id, start: roundTime(start + index * usable), in: roundTime(from), out: roundTime(from + part), volume, muted: false, ...look,
        ...(index === 0 && { fadeIn: roundTime(Math.min(fadeIn, length / 2)) }), ...(index === count - 1 && { fadeOut: roundTime(Math.min(fadeOut, length / 2)) }), ...(index < count - 1 && { soundBlend: { to: ids[index + 1], duration: over } }) };
    });
  });
  return { ...next, tracks: next.tracks.map((track) => track.id === id ? { ...track, ...rowLook, clips } : track) };
}
