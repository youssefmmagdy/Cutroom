// Voice and music of a clip, apart. The new sounds are linked to the picture they came from, and remember their file.
import { inStep, place, tidyRow } from './arrange.js';
import { soundPart } from './cameras.js';
import { cleanWork, evaluate, withClips, workClip, workRange } from './project-model.js';

// What each choice needs: one new sound or two. Nothing at all brings the whole sound back.
export const separateChoices = Object.freeze({ voice: ['voice'], music: ['music'], both: ['voice', 'music'], all: [undefined] });

// The work for each sound that a choice makes out of a clip. Changes of the picture have nothing to do with it.
export const separateWork = (clip, keep) => separateChoices[keep].map((only) => cleanWork({ reverse: clip.work?.reverse, only }));

// `parts` are { work, copy } in the order of separateWork, and `copy` is the finished file. A sound changes in its place. A video keeps
// its picture, and its sound goes to a row of its own. When voice and music were apart already, the other one goes first, so nothing
// is heard twice. Answers the ids of the sounds.
export function withSeparated(before, id, parts, wanted) {
  const { entries } = evaluate(before);
  const entry = entries.find((one) => one.clip.id === id);
  if (!entry) return { next: before, ids: [] };
  const { clip, track, start } = entry;
  const partners = clip.work?.only ? entries.filter((other) => other.track.kind === 'audio' && !other.track.locked && other.clip.work?.only && other.clip.work.only !== clip.work.only && inStep(entry, other)) : [];
  const project = partners.reduce((now, { clip: gone, track: row }) => tidyRow(withClips(now, row.id, now.tracks.find((lane) => lane.id === row.id).clips.filter((item) => item.id !== gone.id)), row.id), before);
  // A clip that was trimmed meanwhile still uses the part that the files were made from.
  const range = wanted ?? workRange(clip);
  const picture = track.kind === 'video';
  const group = clip.group ?? (picture || parts.length > 1 ? crypto.randomUUID() : undefined);
  const sound = { ...soundPart(clip), start, ...(group && { group }) };
  const made = parts.map(({ work, copy }, index) => ({ ...workClip(sound, work, copy, range), id: picture || index ? crypto.randomUUID() : id }));
  const items = [...new Set([...project.items, ...parts.flatMap(({ copy }) => copy?.id ?? [])])];
  let next = withClips({ ...project, items }, track.id, project.tracks.find((lane) => lane.id === track.id).clips.map((item) => item.id !== id ? item : picture ? { ...item, muted: true, group } : made[0]));
  next = place(next, made.slice(picture ? 0 : 1).map((item) => ({ clip: item, track: { id: '', kind: 'audio' } })));
  return { next, ids: made.map((item) => item.id) };
}
