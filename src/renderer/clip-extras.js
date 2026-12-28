// Small steps with what is selected: switching it off, a range of time around it, and a project that holds nothing else.
import { cutTimes, joined, rest } from './cuts.js';
import { cleanRange, evaluate, mainTrackId, roundTime } from './project-model.js';

const turned = ({ off, ...item }, wish) => wish ? { ...item, off: true } : item;

// Switches the chosen items off, or on again when all of them are off. Items on locked rows stay as they are.
export function switchOff(project, clips, captions) {
  const chosen = [...project.tracks.flatMap((track) => track.locked ? [] : track.clips.filter(({ id }) => clips.has(id))), ...project.captions.filter(({ id }) => captions.has(id))];
  const off = chosen.some((item) => !item.off);
  const turn = (ids) => (item) => ids.has(item.id) ? turned(item, off) : item;
  return { off, count: chosen.length, next: { ...project, tracks: project.tracks.map((track) => track.locked ? track : { ...track, clips: track.clips.map(turn(clips)) }), captions: project.captions.map(turn(captions)) } };
}

// From the first moment of the chosen items to the last one.
export function spanOf(project, clips, captions) {
  const { entries, duration } = evaluate(project);
  const chosen = [...entries.filter(({ clip }) => clips.has(clip.id)), ...project.captions.filter(({ id }) => captions.has(id))];
  return chosen.length ? cleanRange({ start: Math.min(...chosen.map(({ start }) => start)), end: Math.max(...chosen.map(({ end }) => end)) }, duration) : undefined;
}

// The range with a new start or a new end. The other side stays where it is, as long as it is on the right side.
export function rangeWith(range, { start, end }, duration) {
  if (start !== undefined) return cleanRange({ start, end: range && range.end > start + 0.05 ? range.end : duration }, duration);
  return cleanRange({ start: range && range.start < end - 0.05 ? range.start : 0, end }, duration);
}

// Only the chosen items, for an export: nothing else is seen or heard, and the time without any of them is gone.
export function onlyChosen(project, assets, clips, captions, rate) {
  const { entries, duration } = evaluate(project);
  const chosen = [...entries.filter(({ clip }) => clips.has(clip.id)), ...project.captions.filter(({ id }) => captions.has(id))];
  const kept = joined(chosen.map(({ start, end }) => ({ start, end: Math.min(end, duration) })), 0.05);
  const { markers, range, ...plain } = project;
  const alone = { ...plain, captions: project.captions.filter(({ id }) => captions.has(id)).map((cue) => turned(cue, false)),
    tracks: project.tracks.map((track) => ({ ...track, locked: false, hidden: Boolean(track.hidden) && !track.clips.some(({ id }) => clips.has(id)), clips: track.clips.map((clip) => turned(clip, !clips.has(clip.id))) })) };
  return cutTimes(alone, assets, rest(kept, duration), { rate, through: new Set(entries.map(({ clip }) => clip.id)) }).next;
}

// The chosen items as a small project of their own that starts at 0. Main clips that lie next to each other stay the main
// video, others get a row of their own, each at its time. With `exact` it is as long as the chosen main clips, and what
// reaches past them is shorter. The answer is nothing when nothing is chosen, and `apart` when that is not possible.
export function pickOut(project, assets, clips, captions, { exact = false } = {}) {
  const { entries } = evaluate(project);
  const chosen = entries.filter(({ clip }) => clips.has(clip.id));
  const cues = project.captions.filter(({ id }) => captions.has(id));
  const all = [...chosen, ...cues];
  if (!all.length) return undefined;
  const row = entries.filter(({ track }) => track.id === mainTrackId);
  const main = chosen.filter(({ track }) => track.id === mainTrackId);
  const first = row.indexOf(main[0]);
  const together = main.length > 0 && main.every((entry, index) => row[first + index] === entry);
  if (exact && main.length && !together) return { apart: true };
  const start = together ? main[0].start : Math.min(...all.map((item) => item.start));
  const end = together && exact ? main.at(-1).end : Math.max(...all.map((item) => item.end));
  const tracks = project.tracks.flatMap((track) => {
    if (track.id === mainTrackId) return [...(main.length && !together ? [{ ...track, id: crypto.randomUUID(), name: 'Video', locked: false, clips: main.map(({ clip, start: at }) => ({ ...clip, start: at })) }] : []), { ...track, locked: false, clips: together ? track.clips : [] }];
    const left = track.clips.filter(({ id }) => clips.has(id));
    return left.length ? [{ ...track, locked: false, clips: left }] : [];
  });
  const { markers, range, transitions = [], ...plain } = project;
  const open = { ...plain, tracks, captions: cues, transitions: transitions.filter(({ from, to }) => clips.has(from) && clips.has(to)) };
  const { entries: left, duration } = evaluate(open);
  let next = open;
  if (duration > start) next = cutTimes(open, assets, rest([{ start, end: Math.min(end, duration) }], duration), { rate: 1e6, through: new Set(left.map(({ clip }) => clip.id)) }).next;
  else next = { ...open, captions: cues.map((cue) => ({ ...cue, start: roundTime(cue.start - start), end: roundTime(cue.end - start) })) };
  next = { ...next, tracks: next.tracks.map((track) => track.id === mainTrackId ? { ...track, clips: track.clips.filter(({ id }) => clips.has(id)) } : track) };
  const used = new Set(next.tracks.flatMap((track) => track.clips.flatMap((clip) => [clip.assetId, clip.source?.assetId]).filter(Boolean)));
  return { project: { ...next, rippleOthers: false, items: project.items.filter((id) => used.has(id)) }, start, end, together, shorter: all.filter((item) => item.start < start - 0.002 || item.end > end + 0.002).length };
}
