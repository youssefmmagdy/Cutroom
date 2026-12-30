// How a row looks beside its clips, and copies of a whole row.
import { mainTrackId, trackEntries } from './project-model.js';
import { cleanMarkColor } from './mark-colors.js';
import { movedBlend } from './sound-blend.js';

export const rowSizes = Object.freeze({ small: 'Small', usual: 'Usual', large: 'Large' });
export const cleanRowLook = ({ color, size }) => ({ ...(cleanMarkColor(color) && { color }), ...(['small', 'large'].includes(size) && { size }) });

// Changes rows: { name, color, size }. Without `id` all of them.
export function changeRows(project, id, changes) {
  return { ...project, tracks: project.tracks.map((track) => {
    if (id && track.id !== id) return track;
    const { color, size, ...rest } = { ...track, ...changes };
    return { ...rest, name: String(changes.name ?? track.name).replace(/\s+/g, ' ').trim().slice(0, 60) || track.name, ...cleanRowLook({ color, size }) };
  }) };
}

// A copy of a row with its clips lies directly above it. The main row becomes an ordinary one with the same pictures.
export function duplicateRow(project, id) {
  const at = project.tracks.findIndex((track) => track.id === id);
  const track = project.tracks[at];
  if (!track) return undefined;
  const ids = new Map(track.clips.map((clip) => [clip.id, crypto.randomUUID()]));
  const together = new Map();
  for (const { group } of track.clips) if (group) together.set(group, [...(together.get(group) ?? []), group]);
  const groups = new Map([...together].filter(([, list]) => list.length > 1).map(([group]) => [group, crypto.randomUUID()]));
  const clips = trackEntries(track).map(({ clip, start }) => { const { group, ...rest } = clip; return movedBlend({ ...rest, id: ids.get(clip.id), start, ...(groups.has(group) && { group: groups.get(group) }) }, ids); });
  const copy = { ...track, id: crypto.randomUUID(), name: `${track.id === mainTrackId ? 'Main video' : track.name} copy`.slice(0, 60), locked: false, clips };
  const transitions = project.transitions.flatMap((edit) => ids.has(edit.from) && ids.has(edit.to) ? [{ ...edit, from: ids.get(edit.from), to: ids.get(edit.to) }] : []);
  return { id: copy.id, clips: new Set(ids.values()), next: { ...project, tracks: project.tracks.toSpliced(at, 0, copy), transitions: [...project.transitions, ...transitions] } };
}
