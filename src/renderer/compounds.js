// Compound clips: several items of a timeline, drawn into one clip. What is inside stays in the project, so it can be opened,
// changed and taken apart again. `project.compounds` lists all of them, also those inside others:
// { id, name, assetId, length, project, stale }. A clip shows one through the file it was drawn into.
import { movedBlend } from './sound-blend.js';
import { onlyPart } from './cuts.js';
import { rowsOfAll, withRowsOfAll } from './timelines.js';
import { addTrack, adjustRipple, clipLength, evaluate, isFrozen, mainTrackId, roomFor, roundTime, withClips } from './project-model.js';

export const compoundLimit = 200;
export const compoundOf = (project, assetId) => assetId ? project.compounds?.find((entry) => entry.assetId === assetId) : undefined;
const mainOf = (project) => project.tracks.find(({ id }) => id === mainTrackId);
const ends = ({ end }) => end;
// How long the inside is. Captions count too, because it can hold nothing else.
export const insideLength = (inside) => Math.max(evaluate(inside).duration, ...inside.captions.map(ends));
export const filesOf = (clip) => [clip.assetId, clip.source?.assetId, ...(clip.cams ?? []).map(({ assetId }) => assetId)].filter(Boolean);

// The files that rows use, with everything inside their compound clips, and those compound clips. Without rows those of all timelines count.
export function carried(project, tracks = rowsOfAll(project)) {
  const items = new Set();
  const found = new Set();
  const look = (rows) => { for (const { clips } of rows) for (const id of clips.flatMap(filesOf)) {
    if (items.has(id)) continue;
    items.add(id);
    const entry = compoundOf(project, id);
    if (entry && !found.has(entry)) { found.add(entry); look(entry.project.tracks); }
  } };
  look(tracks);
  return { items, compounds: (project.compounds ?? []).filter((entry) => found.has(entry)) };
}

// The project without some files of its list. What a clip or a compound clip shows stays: `gone` holds the ones that went.
export function withoutFiles(project, ids) {
  const { items, compounds } = carried(project);
  const gone = new Set(ids.filter((id) => project.items.includes(id) && !items.has(id)));
  return { next: gone.size ? { ...project, items: project.items.filter((id) => !gone.has(id)), ...(project.compounds && { compounds }) } : project, gone };
}

export function nextName(project) {
  const names = new Set((project.compounds ?? []).map(({ name }) => name));
  let number = 1;
  while (names.has(`Compound clip ${number}`)) number++;
  return `Compound clip ${number}`;
}

// The project with the chosen items replaced by one clip. `picked` is what `pickOut` made of them, and `asset` the file it was
// drawn into. Rows that have nothing left on them go.
export function joinInto(project, { clips, captions, picked, asset, name }) {
  const made = { id: crypto.randomUUID(), assetId: asset.id, in: 0, out: roundTime(picked.end - picked.start), volume: 1, muted: false };
  const touched = (track) => track.clips.some(({ id }) => clips.has(id));
  const left = (track) => touched(track) ? { ...track, clips: track.clips.filter(({ id }) => !clips.has(id)) } : track;
  let next = { ...project, tracks: project.tracks.map((track) => track.id === mainTrackId && picked.together
    ? { ...track, clips: left(track).clips.toSpliced(track.clips.findIndex(({ id }) => clips.has(id)), 0, made) } : left(track)) };
  if (!picked.together) {
    const sound = asset.kind === 'audio';
    const kind = sound ? 'audio' : 'video';
    // It lies where the highest of its items was.
    const row = project.tracks.findIndex((track) => touched(track) && (sound || track.kind !== 'audio'));
    const home = next.tracks[row];
    const clip = { ...made, start: picked.start };
    if (home?.kind === kind && home.id !== mainTrackId && roomFor(home.clips, clip)) next = withClips(next, home.id, [...home.clips, clip]);
    else { const { next: wider, track } = addTrack(next, kind, sound && row < 0 ? undefined : Math.max(0, row)); next = withClips(wider, track.id, [clip]); }
  }
  const emptied = new Set(project.tracks.filter((track) => touched(track) && track.id !== mainTrackId).map(({ id }) => id));
  return { id: made.id, next: { ...next, tracks: next.tracks.filter((track) => track.clips.length || !emptied.has(track.id)), captions: project.captions.filter(({ id }) => !captions.has(id)),
    transitions: project.transitions.flatMap((edit) => {
      const [from, to] = [clips.has(edit.from), clips.has(edit.to)];
      return from && to ? [] : from ? [{ ...edit, from: made.id }] : to ? [{ ...edit, to: made.id }] : [edit];
    }),
    items: [...new Set([...project.items, asset.id])],
    compounds: compoundOf(project, asset.id) ? project.compounds : [...(project.compounds ?? []), { id: crypto.randomUUID(), name, assetId: asset.id, length: made.out, project: picked.project }] } };
}

const plainKeys = new Set(['id', 'assetId', 'in', 'out', 'start', 'group', 'by', 'muted', 'volume', 'preservePitch']);

// Puts the items of a compound clip back where the clip is, as far as the clip shows them. `apart(cue, captions)` finds room for a
// caption. The answer names the new items, and whether the clip had settings of its own that are gone now.
export function takeApart(project, assets, clipId, apart = (cue) => cue) {
  const { entries } = evaluate(project);
  const entry = entries.find(({ clip }) => clip.id === clipId);
  const compound = entry && compoundOf(project, entry.clip.assetId);
  if (!compound) return undefined;
  const { clip, track, start } = entry;
  const free = { ...compound.project, tracks: compound.project.tracks.map((row) => ({ ...row, locked: false })) };
  const part = isFrozen(clip) ? free : onlyPart(free, assets, clip.in, clip.out);
  const inner = mainOf(part).clips;
  const onMain = track.id === mainTrackId;
  if (onMain && !inner.length) return { problem: 'It has no main video of its own. Move it onto another row first.' };
  const [ids, groups] = [new Map(), new Map()];
  const renamed = (names, id) => { if (!names.has(id)) names.set(id, crypto.randomUUID()); return names.get(id); };
  const copy = (item) => ({ ...item, id: renamed(ids, item.id), ...(item.group && { group: renamed(groups, item.group) }) });
  const later = (item) => ({ ...copy(item), start: roundTime(item.start + start) });
  const film = inner.map(copy);
  let next = { ...project, items: [...new Set([...project.items, ...carried(project, part.tracks).items])] };
  if (onMain) {
    next = withClips(next, mainTrackId, track.clips.flatMap((one) => one === clip ? film : one));
    const longer = roundTime(film.reduce((sum, one) => sum + clipLength(one), 0) - clipLength(clip));
    if (Math.abs(longer) > 0.000002) next = adjustRipple(next, entry.end, longer) ?? next;
  } else next = withClips(next, track.id, track.clips.filter((one) => one !== clip));
  // Each row goes back onto the one it came from. Without room there it lies directly above or below the clip, in the same order.
  let above = next.tracks.findIndex(({ id }) => id === track.id);
  let below = above + 1;
  const put = (row, clips, under) => {
    const home = next.tracks.find(({ id }) => id === row.id);
    if (home?.kind === row.kind && home.id !== mainTrackId && !home.locked && clips.every((one) => roomFor(home.clips, one))) { next = withClips(next, home.id, [...home.clips, ...clips]); return; }
    next = { ...next, tracks: next.tracks.toSpliced(under ? below : above, 0, { ...row, id: home || row.id === mainTrackId ? crypto.randomUUID() : row.id, locked: false, clips }) };
    if (!under) above++;
    below++;
  };
  let under = false;
  for (const row of part.tracks) {
    if (row.id === mainTrackId) {
      under = true;
      if (onMain || !film.length) continue;
      let at = start;
      put({ ...row, name: 'Video' }, film.map((one) => { const placed = { ...one, start: roundTime(at) }; at += clipLength(one); return placed; }), false);
    } else if (row.clips.length) put(row, row.clips.map(later), under);
  }
  if (!onMain) next = { ...next, tracks: next.tracks.filter(({ id, clips }) => id !== track.id || clips.length) };
  const cues = [];
  for (const cue of part.captions) {
    const placed = apart({ ...copy(cue), start: roundTime(cue.start + start), end: roundTime(cue.end + start) }, next.captions);
    cues.push(placed.id);
    next = { ...next, captions: [...next.captions, placed].sort((a, b) => a.start - b.start) };
  }
  next = { ...next, tracks: next.tracks.map((row) => ({ ...row, clips: row.clips.map((one) => part.tracks.some(({ clips }) => clips.some(({ id }) => ids.get(id) === one.id)) ? movedBlend(one, ids) : one) })) };
  const [first, last] = [film[0]?.id, film.at(-1)?.id];
  next.transitions = [...project.transitions.map((edit) => ({ ...edit, ...(edit.from === clip.id && { from: last }), ...(edit.to === clip.id && { to: first }) })),
    ...part.transitions.map((edit) => ({ ...edit, from: ids.get(edit.from), to: ids.get(edit.to) }))];
  const lost = Object.entries(clip).some(([key, value]) => value !== undefined && !plainKeys.has(key)) || clip.muted || clip.volume !== 1;
  return { next, clips: new Set([...film, ...part.tracks.filter(({ id }) => id !== mainTrackId).flatMap(({ clips }) => clips.map(({ id }) => ({ id: ids.get(id) })))].map(({ id }) => id)), captions: new Set(cues), lost };
}

// The inside of a compound clip as the project that is open. All media of the project can be used in it.
export const openedInside = (project, { project: inside }) => ({ ...inside, name: project.name, items: project.items, ...(project.compounds && { compounds: project.compounds }) });

const content = ({ name, items, compounds, folders, timelines, ...rest }) => rest;

// The project after the inside of a compound clip was changed. Until it is drawn again its clips show how it was.
export function withInside(project, id, open) {
  const compounds = open.compounds ?? project.compounds;
  const entry = compounds?.find((one) => one.id === id);
  if (!entry) return project;
  const merged = { ...project, name: open.name, items: [...new Set([...project.items, ...open.items])], compounds };
  const inside = { ...content(open), name: entry.name };
  inside.items = [...carried(merged, inside.tracks).items];
  if (JSON.stringify(content(entry.project)) === JSON.stringify(content(inside)))
    return compounds === project.compounds && merged.items.length === project.items.length && open.name === project.name ? project : merged;
  return { ...merged, compounds: compounds.map((one) => one === entry ? { ...entry, project: inside, stale: true } : one) };
}

// The compound clip that has to be drawn next: its inside was changed or its file is gone. Those inside others come first.
export function nextStale(project, assets) {
  if (!project.compounds) return undefined;
  const old = carried(project).compounds.filter(({ stale, assetId }) => stale || !assets.has(assetId) || assets.get(assetId).missing);
  return old.find((entry) => !carried(project, entry.project.tracks).compounds.some((inner) => inner !== entry && old.includes(inner))) ?? old[0];
}

// The project after a compound clip was drawn again: everything that showed the old file shows the new one. `before` is the inside
// that was drawn; when it was changed meanwhile, the project stays as it is.
export function redrawn(project, id, before, asset) {
  const entry = project.compounds?.find((one) => one.id === id);
  if (!entry || entry.project !== before && JSON.stringify(entry.project) !== JSON.stringify(before)) return project;
  const { assetId: old, length: was } = entry;
  const { stale, ...rest } = entry;
  const length = roundTime(insideLength(before));
  const fitted = (clip, others) => {
    // A clip that went up to the end still does. Another one keeps its part, as far as there is one.
    const out = was === undefined || clip.out > was - 0.002 || clip.out > length ? length : clip.out;
    const next = { ...clip, ...(clip.cams && { cams: renamed(clip.cams) }), assetId: asset.id, in: clip.in < out - 0.05 ? clip.in : Math.max(0, roundTime(out - (clip.out - clip.in))), out };
    return others && !roomFor(others, next) ? { ...next, out: Math.min(clip.out, length) } : next;
  };
  // It can also be one of the cameras of a multi-camera clip.
  const renamed = (cams) => cams.map((cam) => cam.assetId === old ? { ...cam, assetId: asset.id } : cam);
  const uses = (clip) => clip.assetId === old || clip.cams?.some(({ assetId }) => assetId === old);
  const shown = (tracks) => tracks.map((track) => !track.clips.some(uses) ? track
    : { ...track, clips: track.clips.map((clip) => clip.assetId === old ? fitted(clip, track.id !== mainTrackId && track.clips.filter((other) => other !== clip)) : uses(clip) ? { ...clip, cams: renamed(clip.cams) } : clip) });
  const items = (list) => old === asset.id ? list : [...new Set(list.map((item) => item === old ? asset.id : item))];
  // One that lies inside this one keeps the old picture of it. Otherwise the two would draw each other for ever.
  const inside = new Set(carried(project, before.tracks).compounds);
  const compounds = project.compounds.map((one) => {
    if (one === entry) return { ...rest, assetId: asset.id, length };
    const tracks = inside.has(one) ? one.project.tracks : shown(one.project.tracks);
    return old === asset.id || tracks.every((track, index) => track === one.project.tracks[index]) ? one : { ...one, stale: true, project: { ...one.project, tracks, items: items(one.project.items) } };
  });
  const next = { ...withRowsOfAll(project, shown), items: items(project.items), compounds };
  // One that was pasted into itself keeps its older file inside.
  return { ...next, items: [...new Set([...next.items, ...carried(next).items])] };
}

// Brings the compound clips that new clips need into a project. One that is there already is not added again.
export function withCompounds(project, clips, compounds = []) {
  const { items, compounds: wanted } = carried({ compounds }, [{ clips }]);
  const missing = wanted.filter(({ assetId }) => !compoundOf(project, assetId));
  if (!missing.length) return project;
  const taken = new Set((project.compounds ?? []).map(({ id }) => id));
  return { ...project, items: [...new Set([...project.items, ...items])], compounds: [...(project.compounds ?? []), ...missing.map((entry) => taken.has(entry.id) ? { ...entry, id: crypto.randomUUID() } : entry)] };
}
