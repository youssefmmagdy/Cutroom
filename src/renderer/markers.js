// The markers of a timeline: those on the ruler, and those on clips. A marker on a clip lies in the clip itself, at a moment of its
// file, so it moves, stays and goes with it. Everything here takes a project and gives a new one or an answer.
import { cleanMarkers, elapsedAt, evaluate, roundTime, sourceAfter } from './project-model.js';
import { plainText } from './media-library.js';

const known = new WeakMap();
// Every marker in order, with its place on the timeline. `key` names it, `clip` is there when it lies on one.
export function allMarks(project) {
  const before = known.get(project.tracks);
  if (before && before.markers === project.markers) return before.list;
  const own = (project.markers ?? []).map((mark) => ({ ...mark, key: `t${mark.time}` }));
  const onClips = !project.tracks.some(({ clips }) => clips.some(({ marks }) => marks)) ? [] : evaluate(project).entries.flatMap(({ clip, start }) => (clip.marks ?? []).filter(({ time }) => time >= clip.in - 0.0005 && time < clip.out)
    .map((mark) => ({ ...mark, time: roundTime(start + elapsedAt(clip, mark.time)), key: `${clip.id} ${mark.time}`, clip: clip.id, at: mark.time })));
  const list = onClips.length ? [...own, ...onClips].sort((a, b) => a.time - b.time) : own;
  known.set(project.tracks, { markers: project.markers, list });
  return list;
}

export function withMarkers(project, markers) {
  const { markers: old, ...rest } = project;
  const next = cleanMarkers(markers);
  return next.length ? { ...rest, markers: next } : rest;
}
function withClipMarks(project, id, change) {
  return { ...project, tracks: project.tracks.map((track) => track.clips.some((clip) => clip.id === id) ? { ...track, clips: track.clips.map((clip) => {
    if (clip.id !== id) return clip;
    const { marks: old = [], ...rest } = clip;
    const marks = cleanMarkers(change(old)).slice(0, 200);
    return marks.length ? { ...rest, marks } : rest;
  }) } : track) };
}

// Changes one marker: { name, color, note, length, time }. An empty value takes one away.
export function changeMark(project, mark, changes) {
  const { time, ...more } = changes;
  if (mark.clip) return withClipMarks(project, mark.clip, (marks) => marks.map((one) => one.time === mark.at ? { ...one, ...more } : one));
  return withMarkers(project, (project.markers ?? []).map((one) => one.time === mark.time ? { ...one, ...changes } : one));
}
export function removeMark(project, mark) {
  if (mark.clip) return withClipMarks(project, mark.clip, (marks) => marks.filter((one) => one.time !== mark.at));
  return withMarkers(project, (project.markers ?? []).filter((one) => one.time !== mark.time));
}

// The clip under a moment that a marker can be put on: the chosen one, or else the highest picture.
export function clipUnder(project, time, chosen = new Set()) {
  const under = evaluate(project).entries.filter(({ track, start, end }) => !track.locked && time >= start - 0.0005 && time < end);
  return under.find(({ clip }) => chosen.has(clip.id)) ?? under.find(({ track }) => track.kind === 'video') ?? under[0];
}
export function markOnClip(project, entry, time, more = {}) {
  const at = roundTime(sourceAfter(entry.clip, Math.max(0, time - entry.start)));
  return withClipMarks(project, entry.clip.id, (marks) => [...marks, { ...more, time: Math.min(at, entry.clip.out - 0.001) }]);
}
// Puts a marker of the ruler onto a clip, or the other way around.
export function toggleOnClip(project, mark, chosen) {
  const { key, clip, at, time, ...more } = mark;
  if (clip) return withMarkers(removeMark(project, mark), [...(project.markers ?? []), { ...more, time }]);
  const entry = clipUnder(project, time, chosen);
  return entry ? markOnClip(removeMark(project, mark), entry, time, more) : project;
}

// The marks that a search finds. Beats are no markers that anyone wrote.
export function findMarks(project, search = '', color) {
  const words = plainText(search).split(/\s+/).filter(Boolean);
  return allMarks(project).filter((mark) => !mark.beat && (!color || mark.color === color) && words.every((word) => plainText(`${mark.name ?? ''} ${mark.note ?? ''}`).includes(word)));
}
// The markers that become chapters: all with a name, or only those of one color.
export const chapterMarks = (project) => project.chapterColor ? allMarks(project).filter(({ color }) => color === project.chapterColor) : allMarks(project);
