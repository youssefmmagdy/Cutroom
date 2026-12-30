// Several timelines in one project. The open one lies in the fields of the project itself, as if it were the only one. The others
// lie complete in `project.timelines`, in the order of their tabs: { id, name, time, zoom, tracks, captions, … }. The open one has only
// its place and its name there: { id, name, open: true }. A project with one timeline has no such list.
import { canvasSize, clipLength, cropInto, defaultTransform, evaluate, followedMask, followedSpot, headSpot, isLayerKind, mainTrackId, makeTrack, pictureGeometry, quarterOf, roundTime } from './project-model.js';
import { captionStyles, normalizeCaptionAppearance, projectCaptionAppearance, textArea } from './caption-styles.js';

export const timelineLimit = 30;
export const timelineFormats = Object.freeze({ portrait: '9:16', landscape: '16:9', square: '1:1', social: '4:5' });

// These belong to the whole project, everything else to one timeline.
const shared = new Set(['name', 'items', 'itemInfo', 'folders', 'compounds', 'timelines']);
const own = new Set(['id', 'name', 'open', 'time', 'zoom']);
const pick = (value, wanted) => Object.fromEntries(Object.entries(value).filter(([key, item]) => item !== undefined && wanted(key)));
export const contentOf = (project) => pick(project, (key) => !shared.has(key));
const commonOf = (project) => pick(project, (key) => shared.has(key) && key !== 'timelines');
const insideOf = (entry) => pick(entry, (key) => !own.has(key));

export const timelinesOf = (project) => project.timelines ?? [];
export const openTimelineId = (project) => project.timelines?.find(({ open }) => open)?.id;
export const closedTimelines = (project) => timelinesOf(project).filter(({ open }) => !open);
// The project with only the open timeline.
export function alone(project) { const { timelines, ...rest } = project; return rest; }

// Each timeline as a project of its own, with all files and compound clips.
export const everyTimeline = (project) => project.timelines
  ? project.timelines.map((entry) => ({ id: entry.id, name: entry.name, open: Boolean(entry.open), project: entry.open ? alone(project) : { ...commonOf(project), ...insideOf(entry) } }))
  : [{ id: undefined, name: project.name, open: true, project }];
export const rowsOfAll = (project) => project.timelines ? [...project.tracks, ...closedTimelines(project).flatMap(({ tracks }) => tracks)] : project.tracks;

// Changes the rows of every timeline.
export function withRowsOfAll(project, change) {
  return { ...project, tracks: change(project.tracks), ...(project.timelines && { timelines: project.timelines.map((entry) => entry.open ? entry : { ...entry, tracks: change(entry.tracks) }) }) };
}

function build(project, list, content) {
  return { ...commonOf(project), ...content, ...(list.length > 1 && { timelines: list }) };
}

// Opens another timeline. `view` is where the one that closes was: its playhead and its zoom.
export function openedTimeline(project, id, { time, zoom } = {}) {
  const wanted = closedTimelines(project).find((entry) => entry.id === id);
  if (!wanted) return project;
  return build(project, project.timelines.map((entry) => entry.open ? { id: entry.id, name: entry.name, ...(time > 0 && { time: roundTime(time) }), ...(zoom !== undefined && { zoom }), ...contentOf(project) }
    : entry === wanted ? { id: entry.id, name: entry.name, open: true } : entry), insideOf(wanted));
}
export const viewOf = (project, id) => { const { time = 0, zoom } = closedTimelines(project).find((entry) => entry.id === id) ?? {}; return { time, zoom }; };

export const cleanTimelineName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
export function freeTimelineName(project, wanted = 'Timeline') {
  const names = new Set(timelinesOf(project).map(({ name }) => name));
  if (!project.timelines) names.add('Timeline 1');
  if (wanted !== 'Timeline' && !names.has(wanted)) return wanted;
  let number = 2;
  while (names.has(`${wanted} ${number}`)) number++;
  return `${wanted} ${number}`;
}

// Puts a new timeline behind the open one and opens it.
function inserted(project, name, content, view) {
  const list = project.timelines ?? [{ id: crypto.randomUUID(), name: 'Timeline 1', open: true }];
  if (list.length >= timelineLimit) return { problem: `A project can have ${timelineLimit} timelines.` };
  const id = crypto.randomUUID();
  const at = list.findIndex(({ open }) => open);
  return { id, next: openedTimeline({ ...project, timelines: list.toSpliced(at + 1, 0, { id, name: freeTimelineName(project, cleanTimelineName(name) || undefined), ...content }) }, id, view) };
}

// An empty one looks like the open one: the same format, pictures a second and look of the captions.
export function addTimeline(project, name, view) {
  const { markers, range, ...content } = contentOf(project);
  return inserted(project, name, { ...content, tracks: [{ ...makeTrack(mainTrackId, 'video', 'Main video') }], captions: [], transitions: [] }, view);
}
export function copyTimeline(project, view, { name, change = (same) => same } = {}) {
  const { name: from } = timelinesOf(project).find(({ open }) => open) ?? { name: 'Timeline 1' };
  return inserted(project, name ?? `${from} copy`, structuredClone(contentOf(change(alone(project)))), { ...view });
}
export function renameTimeline(project, id, name) {
  const clean = cleanTimelineName(name);
  return clean ? { ...project, timelines: project.timelines.map((entry) => entry.id === id ? { ...entry, name: clean } : entry) } : project;
}
export function moveTimeline(project, id, to) {
  const from = project.timelines.findIndex((entry) => entry.id === id);
  const list = project.timelines.toSpliced(from, 1);
  return { ...project, timelines: list.toSpliced(Math.max(0, Math.min(list.length, to)), 0, project.timelines[from]) };
}
// Without the open one its neighbour opens. With one left the project is an ordinary one again.
export function removeTimeline(project, id) {
  if (!project.timelines) return project;
  const at = project.timelines.findIndex((entry) => entry.id === id);
  if (at < 0) return project;
  const next = project.timelines[at].open ? openedTimeline(project, (project.timelines[at + 1] ?? project.timelines[at - 1]).id) : project;
  return build(next, next.timelines.filter((entry) => entry.id !== id), contentOf(next));
}

const between = (value, low, high) => Math.max(low, Math.min(high, value));
const within = (value, low, high) => low > high ? (low + high) / 2 : between(value, low, high);

// Which part of a file is seen at a moment, as parts of its picture, and where that part lies on the canvas.
function seen(transform, asset, width, height) {
  const g = pictureGeometry(transform, asset.width, asset.height, width, height);
  const [w, h] = [g.w / width, g.h / height];
  const [x, y] = [g.x / width - w / 2, g.y / height - h / 2];
  const side = (from, size, first, last, flip) => {
    const [a, b] = [between(-from / size, 0, 1), between((1 - from) / size, 0, 1)];
    const [low, high] = flip ? [1 - b, 1 - a] : [a, b];
    return [first + low * (1 - first - last), first + high * (1 - first - last)];
  };
  const t = { ...defaultTransform, ...transform };
  return { x, y, w, h, across: side(x, w, t.left, t.right, g.flipX), down: side(y, h, t.top, t.bottom, g.flipY) };
}

// The place of a picture on the canvas of the other format, as { x, y, w, h } from 0 to 1. Bands above each other become columns
// beside each other when an upright video becomes a wide one, and the other way around.
function boxFor({ x, y, w, h }, turned) {
  const [left, top] = [Math.max(0, x), Math.max(0, y)];
  const box = { x: left, y: top, w: Math.min(1, x + w) - left, h: Math.min(1, y + h) - top };
  const [wide, high] = [box.w > 0.97, box.h > 0.97];
  if (wide && high) return { x: 0, y: 0, w: 1, h: 1 };
  if (!wide && !high) return undefined;
  return turned ? { x: box.y, y: box.x, w: box.h, h: box.w } : box;
}

const placeKeys = ['x', 'y', 'scale', 'tall', 'left', 'right', 'top', 'bottom'];

// A clip on another canvas. `face` is the middle of a head in its file, if one was found.
function framedClip(clip, asset, [width, height], [wide, high], main, face) {
  const transform = { ...defaultTransform, ...clip.transform };
  const first = { ...transform, ...Object.fromEntries(placeKeys.flatMap((key) => clip.keys?.[key]?.length ? [[key, clip.keys[key][0].value]] : [])) };
  const special = clip.corners || clip.space || clip.pin || clip.device || clip.card;
  const quarter = quarterOf(transform.angle);
  const level = Math.abs(transform.angle % 90) < 0.01;
  const before = seen(first, asset, width, height);
  // A film that shows bars above or below fills the canvas now, a small picture stays a small one.
  const large = main && Math.max(before.w, before.h) > 0.97 ? { x: 0, y: 0, w: 1, h: 1 } : undefined;
  const box = special ? undefined : (level && !(quarter % 2) ? boxFor(before, width > height !== wide > high) : undefined) ?? large;
  if (!box) {
    // The same size beside the shorter side, and as far inside as before.
    const [old, next] = [pictureGeometry(first, asset.width, asset.height, width, height), pictureGeometry(first, asset.width, asset.height, wide, high)];
    const factor = Math.min(old.w / Math.min(width, height) * Math.min(wide, high) / next.w, wide / next.w, high / next.h);
    const inside = (at, size, limit, was) => Math.abs(at) + was / 2 > 0.502 ? at : within(at, size / limit / 2 - 0.5, 0.5 - size / limit / 2);
    const scale = (value) => roundTime(between(value * factor, 0.05, 4));
    const x = (value) => roundTime(inside(value, next.w * factor, wide, old.w / width));
    const y = (value) => roundTime(inside(value, next.h * factor, high, old.h / height));
    return { ...clip, transform: { ...transform, scale: scale(transform.scale), x: x(transform.x), y: y(transform.y) }, ...(clip.keys && { keys: Object.fromEntries(Object.entries(clip.keys)
      .map(([key, points]) => [key, ({ scale, x, y })[key] ? points.map((point) => ({ ...point, value: ({ scale, x, y })[key](point.value) })) : points])) }) };
  }
  const sideways = quarter % 2;
  const lean = transform.angle * Math.PI / 180;
  const [along, over] = [Math.abs(Math.cos(lean)), Math.abs(Math.sin(lean))];
  const [long, tall] = [box.w * wide * along + box.h * high * over, box.w * wide * over + box.h * high * along];
  // The middle of what was seen counts, unless the whole side was seen: there heads are where they usually are.
  const usual = headSpot(quarter);
  const kept = { x: Math.min(1, long / tall / (asset.width / asset.height)), y: Math.min(1, asset.width / asset.height / (long / tall)) };
  const middle = ([from, to], usualSpot) => sideways || to - from > 0.97 ? usualSpot : from + (to - from) * (usualSpot === 0.5 ? 0.5 : usualSpot);
  const focus = face && !quarter ? { x: face.x, y: face.y + 0.1 * kept.y } : { x: middle(before.across, usual.x), y: middle(before.down, usual.y) };
  const full = box.w === 1 && box.h === 1;
  // Whole points of the file are cut away, so a picture that only fits could leave a thin line at the edge.
  const crop = { ...cropInto(asset, long, tall, wide, high, focus), ...(full && !lean && { fit: 'fill', scale: 1 }) };
  const place = { x: roundTime(box.x + box.w / 2 - 0.5), y: roundTime(box.y + box.h / 2 - 0.5) };
  const { keys = {} } = clip;
  // A zoom goes on from the new size, and never lets the canvas show beside the picture.
  const start = first.scale || 1;
  const zoom = (value) => Math.max(1, value / start);
  const moved = {};
  if (keys.scale && full) {
    moved.scale = keys.scale.map((point) => ({ ...point, value: roundTime(between(crop.scale * zoom(point.value), 0.05, 4)) }));
    const room = (time) => { const next = keys.scale.findIndex((point) => point.time >= time); const [a, b] = [keys.scale.at(next < 1 ? next : next - 1), keys.scale.at(next)];
      return (Math.min(zoom(a.value), zoom(b.value)) - 1) / 2; };
    for (const axis of ['x', 'y']) if (keys[axis]) {
      const points = keys[axis].map((point) => ({ ...point, value: roundTime(between(point.value, -room(point.time), room(point.time))) }));
      if (points.some(({ value }) => value)) moved[axis] = points;
    }
  }
  const kinds = Object.fromEntries(Object.entries(keys).filter(([key]) => !placeKeys.includes(key)));
  const next = { ...clip, transform: { ...defaultTransform, ...place, ...crop, angle: transform.angle, opacity: transform.opacity, flipX: transform.flipX, flipY: transform.flipY } };
  delete next.keys;
  // Masks are parts of the cut picture, so they move and grow with the new cut.
  const [a, b] = [first, next.transform].map((t) => ({ x: t.left + (1 - t.left - t.right) / 2, y: t.top + (1 - t.top - t.bottom) / 2, w: 1 - t.left - t.right, h: 1 - t.top - t.bottom }));
  const on = { x: (value) => roundTime(between(((value * a.w * (transform.flipX ? -1 : 1) + a.x - b.x) / b.w) * (transform.flipX ? -1 : 1), -1, 1)), y: (value) => roundTime(between(((value * a.h * (transform.flipY ? -1 : 1) + a.y - b.y) / b.h) * (transform.flipY ? -1 : 1), -1, 1)),
    width: (value) => roundTime(between(value * a.w / b.w, 0.02, 3)), height: (value) => roundTime(between(value * a.h / b.h, 0.02, 3)) };
  const mask = (one) => ({ ...one, ...Object.fromEntries(Object.entries(on).map(([key, change]) => [key, change(one[key])])) });
  if (clip.mask) next.mask = mask(clip.mask);
  if (clip.masks) next.masks = clip.masks.map(mask);
  const others = Object.fromEntries(Object.entries(kinds).map(([key, points]) => { const change = /^mask\d?\./.test(key) && on[key.split('.')[1]]; return [key, change ? points.map((point) => ({ ...point, value: change(point.value) })) : points]; }));
  if (Object.keys({ ...others, ...moved }).length) next.keys = { ...others, ...moved };
  return next;
}

// A text stays inside the picture: its longest word has room, its lines do not run over the edge.
export function textInside(text, look, aspect) {
  let next = look;
  for (let turn = 0; turn < 12; turn++) {
    const { layout } = next;
    const area = textArea(text, next, aspect);
    const size = captionStyles[next.style].size * layout.scale * Math.min(1, 1 / aspect);
    const word = Math.max(...text.split(/\s+/).map((one) => [...one].length)) * size * 0.58;
    const [left, right] = [area.left, 100 - area.right];
    const room = 100 - 2 * Math.max(4, Math.min(left, right));
    if (word <= Math.max(room, area.right - area.left) + 0.01 && word <= 92 && area.bottom - area.top <= 90 || layout.scale <= 30) break;
    next = { ...next, layout: { ...layout, scale: Math.max(30, Math.round(layout.scale * 0.9)) } };
  }
  const { layout } = next;
  const { left, right, top, bottom } = textArea(text, next, aspect);
  const shift = (from, to) => from < 3 ? Math.ceil(3 - from) : to > 97 ? Math.floor(97 - to) : 0;
  const [x, y] = [right - left < 92 ? Math.round(between(layout.x + shift(left, right), 4, 96) * 10) / 10 : 50, Math.round(between(layout.y + (bottom - top < 94 ? shift(top, bottom) : 0), 3, 97) * 10) / 10];
  return x === layout.x && y === layout.y && next === look ? look : { ...next, layout: { ...next.layout, x, y } };
}

// Something that follows a spot of the video keeps its place beside that spot.
function follower(clip, track, entry, before, after) {
  const time = Math.min(entry.end - 0.001, Math.max(entry.start, (entry.start + entry.end) / 2));
  const active = (evaluated) => evaluated.visuals.filter((one) => time >= one.start && time < one.end);
  const [old, next] = [before, after].map((scene) => {
    const entries = active(scene);
    const self = entries.find((one) => one.clip.id === clip.id);
    if (clip.follow) return followedSpot(clip.follow, time, scene, entries, self);
    const mask = self && followedMask(clip.mask, time, scene, entries, self);
    return mask && { x: mask.x - clip.mask.x + clip.mask.follow.base.x, y: mask.y - clip.mask.y + clip.mask.follow.base.y, size: mask.width / clip.mask.width * clip.mask.follow.base.size };
  });
  if (!old || !next) return clip;
  const [dx, dy, grown] = [next.x - old.x, next.y - old.y, next.size / old.size];
  const base = (from) => ({ x: from.x + dx, y: from.y + dy, size: from.size * grown });
  if (isLayerKind(track.kind)) return { ...clip, mask: { ...clip.mask, x: clip.mask.x + dx, y: clip.mask.y + dy, follow: { ...clip.mask.follow, base: base(clip.mask.follow.base) } } };
  const moved = { ...clip, follow: { ...clip.follow, base: base(clip.follow.base) } };
  if (track.kind === 'title') { const look = normalizeCaptionAppearance(clip.appearance); return { ...moved, appearance: { ...look, layout: { ...look.layout, x: between(look.layout.x + dx * 100, 4, 96), y: between(look.layout.y + dy * 100, 3, 97) } } }; }
  return { ...moved, transform: { ...defaultTransform, ...clip.transform, x: roundTime((clip.transform?.x ?? 0) + dx), y: roundTime((clip.transform?.y ?? 0) + dy) } };
}

// The open timeline in another format. `faces` knows where heads are in the files, by the id of the clip: { x, y } from 0 to 1.
// The first timeline stays as it is: this gives the project for a copy.
export function inFormat(project, assets, mode, faces = new Map()) {
  const old = canvasSize(project, assets);
  let next = { ...project, canvas: { ...project.canvas, mode } };
  const size = canvasSize(next, assets);
  const aspect = size[0] / size[1];
  next.tracks = project.tracks.map((track) => track.kind === 'video' ? { ...track, clips: track.clips.map((clip) => {
    const asset = assets.get(clip.assetId);
    return asset?.width && asset.height && !clip.follow ? framedClip(clip, asset, old, size, track.id === mainTrackId, faces.get(clip.id)) : clip;
  }) } : track);
  const scene = (one, [width, height]) => ({ ...evaluate(one), width, height, assets });
  const [before, after] = [scene(project, old), scene(next, size)];
  const entries = new Map(before.entries.map((entry) => [entry.clip.id, entry]));
  next.tracks = next.tracks.map((track) => ({ ...track, clips: track.clips.map((clip) => {
    const entry = entries.get(clip.id);
    const made = entry && (clip.follow || isLayerKind(track.kind) && clip.mask?.follow) ? follower(clip, track, entry, before, after) : clip;
    if (track.kind !== 'title' || !made.text?.trim()) return made;
    const look = normalizeCaptionAppearance(made.appearance);
    const fitted = textInside(made.text, look, aspect);
    return fitted === look ? made : { ...made, appearance: normalizeCaptionAppearance(fitted) };
  }) }));
  // All captions keep one size, the one that the longest of them needs.
  const words = (cue) => cue.second ? `${cue.text}\n${cue.second}` : cue.text;
  const usual = projectCaptionAppearance(project);
  const plain = project.captions.filter((cue) => !cue.appearance);
  let common = usual;
  for (const cue of plain) common = textInside(words(cue), common, aspect);
  if (common !== usual) { const look = normalizeCaptionAppearance(common); Object.assign(next, { captionLayout: look.layout, captionAppearance: look }); }
  next.captions = project.captions.map((cue) => {
    if (!cue.appearance) return cue;
    const look = normalizeCaptionAppearance(cue.appearance);
    const fitted = textInside(words(cue), look, aspect);
    return fitted === look ? cue : { ...cue, appearance: normalizeCaptionAppearance(fitted) };
  });
  return next;
}

// The clips in whose files heads are looked for, the long ones first: { id, assetId, from, to }.
export function facesToFind(project, assets, most = 24) {
  return evaluate(project).entries.filter(({ clip, track }) => track.kind === 'video' && !clip.off && assets.get(clip.assetId)?.kind === 'video' && !assets.get(clip.assetId).missing)
    .toSorted((a, b) => clipLength(b.clip) - clipLength(a.clip)).slice(0, most).map(({ clip }) => {
      const at = clip.freeze ?? clip.in + (clip.out - clip.in) * 0.4;
      const { duration } = assets.get(clip.assetId);
      const from = roundTime(between(at, 0, Math.max(0, duration - 0.3)));
      return { id: clip.id, assetId: clip.assetId, from, to: roundTime(Math.min(duration, from + 0.3)) };
    });
}
