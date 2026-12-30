// Puts a recording on the timeline: the screen at the end of the main row, the camera as a small picture above it, the sounds on rows
// of their own. Everything is linked and whole: nothing is cut. Nothing here touches the window.
import { cardLooks } from './devices.js';
import { freeRow } from './source-edits.js';
import { addTrack, canvasSize, clipLength, cropInto, defaultTransform, mainTrackId, roundTime, trackEntries, withClips } from './project-model.js';

const size = 0.3;
const edge = 0.035;

export function landRecording(project, assets, parts, newClip, look = 'circle') {
  const first = parts.screen ?? parts.camera ?? parts.microphone ?? parts.computer;
  const group = crypto.randomUUID();
  const all = Object.values(parts);
  let next = { ...project, items: [...new Set([...project.items, ...all.map(({ id }) => id)])] };
  const base = (asset) => ({ ...newClip(asset, next), ...(all.length > 1 && { group, take: group }) });
  const main = next.tracks.find(({ id }) => id === mainTrackId);
  const picture = first.kind === 'video';
  const start = roundTime(trackEntries(main).at(-1)?.end ?? 0);
  const clips = { };
  const put = (track, clip) => { next = withClips(next, track.id, [...next.tracks.find(({ id }) => id === track.id).clips, clip]); };
  if (picture) { clips.first = base(first); put(main, clips.first); }
  const length = clips.first ? clipLength(clips.first) : first.duration;
  const above = (asset) => ({ ...base(asset), out: roundTime(Math.min(asset.duration, length)), start });
  if (parts.camera && first !== parts.camera) {
    const clip = above(parts.camera);
    const [width, height] = canvasSize(next, assets);
    const side = Math.min(width, height) * size;
    const { square, card } = cardLooks[look];
    const wide = square ? side : side * parts.camera.width / parts.camera.height;
    clip.transform = { ...defaultTransform, ...cropInto(parts.camera, wide, side, width, height, { x: 0.5, y: 0.5 }),
      x: roundTime(0.5 - (wide / 2 + edge * Math.min(width, height)) / width), y: roundTime(0.5 - (side / 2 + edge * Math.min(width, height)) / height) };
    clip.card = { ...card };
    const row = freeRow(next, 'video', clip);
    next = row.next;
    put(row.track, clip);
  }
  for (const name of ['microphone', 'computer']) if (parts[name]) {
    const clip = above(parts[name]);
    const row = next.tracks.find((track) => track.kind === 'audio' && !track.locked && !track.hidden && !track.muted && trackEntries(track).every((entry) => entry.end <= start + 0.002));
    const made = row ? { next, track: row } : addTrack(next, 'audio');
    next = made.next;
    put(made.track, clip);
    clips.first ??= clip;
  }
  return { next, id: clips.first.id, at: start };
}
