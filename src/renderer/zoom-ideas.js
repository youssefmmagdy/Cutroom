// Where a zoom would help in a recording of the screen. The pointer tells it: it moved somewhere and stayed in that area, so somebody
// clicks, types or explains something there. Nothing here touches the window.
import { addTrack, clipLength, elapsedAt, mainTrackId, onFrame, recordingOf, roomFor, roundTime, spotOnCanvas, trackEntries, withClips } from './project-model.js';

const shape = { near: 0.07, travel: 0.12, stay: 1.2, ahead: 0.35, shortest: 2.2, longest: 6, join: 2, space: 1.5, each: 8 };
export const zoomLimits = Object.freeze({ least: 1.2, most: 2.5, usual: 1.6 });

const middle = (points, axis) => { const all = points.map((point) => point[axis]).sort((a, b) => a - b); return all[Math.floor(all.length / 2)]; };
const inside = ([, x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1;

// `points` are [time, x, y] with places from 0 to 1. The answer is a list of { time, length, x, y } in the times of the recording.
export function zoomIdeas(points, length) {
  const stays = [];
  let [from, last] = [0, undefined];
  const end = (until) => {
    const own = points.slice(from, until);
    if (own.length < 3 || own.at(-1)[0] - own[0][0] < shape.stay) return;
    const [x, y] = [middle(own, 1), middle(own, 2)];
    // Where the pointer lay from the beginning nobody went to show something.
    const came = last ? Math.hypot(x - last.x, y - last.y) >= shape.travel || own[0][0] - last.until > shape.join : own[0][0] > 0.5;
    stays.push({ from: own[0][0], until: own.at(-1)[0], x, y, came });
    last = { x, y, until: own.at(-1)[0] };
  };
  for (let index = 0; index < points.length; index++) {
    const [time, x, y] = points[index];
    const [, startX, startY] = points[from];
    const away = !inside(points[index]) || Math.hypot(x - startX, y - startY) > shape.near || time - (points[index - 1]?.[0] ?? time) > 2;
    if (!away) continue;
    end(index);
    from = index;
  }
  end(points.length);
  const joined = [];
  for (const stay of stays.filter(({ x, y }) => inside([0, x, y]))) {
    const before = joined.at(-1);
    if (before && stay.from - before.until < shape.join && Math.hypot(stay.x - before.x, stay.y - before.y) < shape.travel * 1.5) {
      const [a, b] = [before.until - before.from, stay.until - stay.from];
      Object.assign(before, { x: (before.x * a + stay.x * b) / (a + b), y: (before.y * a + stay.y * b) / (a + b), until: stay.until, came: before.came || stay.came });
    } else joined.push({ ...stay });
  }
  const ideas = joined.filter(({ came }) => came).flatMap(({ from: start, until, x, y }) => {
    const time = Math.max(1, start - shape.ahead);
    const span = Math.min(shape.longest, Math.max(shape.shortest, until - time), length - 0.3 - time);
    return span < 1.5 ? [] : [{ time: roundTime(time), length: roundTime(span), x: roundTime(x), y: roundTime(y), weight: Math.min(until - start, shape.longest) }];
  });
  // Calm: the places where somebody stayed longest win, and between two zooms the whole picture is seen again.
  const kept = [];
  const most = Math.max(1, Math.round(length / shape.each));
  for (const idea of ideas.toSorted((a, b) => b.weight - a.weight || a.time - b.time)) {
    if (kept.length >= most) break;
    if (kept.every((other) => idea.time >= other.time + other.length + shape.space || other.time >= idea.time + idea.length + shape.space)) kept.push(idea);
  }
  return kept.sort((a, b) => a.time - b.time).map(({ weight, ...idea }) => idea);
}

// What a project keeps about the zooms of a recording: [time, length, x, y].
export const spotsOf = (ideas) => ideas.map(({ time, length, x, y }) => [time, length, x, y]);
const ideaOf = ([time, length, x, y]) => ({ time, length, x, y });

// The ideas for a file that are seen in one clip, with their times on the timeline.
export function ideasIn(project, entry) {
  const recording = recordingOf(entry.clip);
  const spots = project.itemInfo?.[recording.assetId]?.spots ?? [];
  if (entry.clip.freeze || entry.clip.work?.reverse) return [];
  const { clip } = entry;
  const offset = recording.at(0);
  return spots.map(ideaOf).flatMap((idea) => {
    const [from, until] = [Math.max(clip.in, idea.time - offset), Math.min(clip.out, idea.time + idea.length - offset)];
    if (until - from < 1) return [];
    return [{ ...idea, start: roundTime(entry.start + elapsedAt(clip, from)), end: roundTime(Math.min(entry.start + clipLength(clip), entry.start + elapsedAt(clip, until))), source: from }];
  });
}
export const hasIdeas = (project, entry) => Boolean(entry && project.itemInfo?.[recordingOf(entry.clip).assetId]?.spots?.length);

// Adds the zooms right above the row of the recording, so a camera picture that lies higher keeps its size and its place.
export function addZooms(project, entry, ideas, strength, scene, rate) {
  const to = Math.min(zoomLimits.most, Math.max(zoomLimits.least, strength));
  const entries = project.tracks.flatMap(trackEntries);
  const clips = ideas.map((idea) => {
    const start = onFrame(idea.start, rate);
    const length = Math.max(1, onFrame(idea.end, rate) - start);
    const ramp = roundTime(Math.min(0.6, length / 4));
    const spot = spotOnCanvas(entries.find(({ clip }) => clip.id === entry.clip.id), [idea.x, idea.y, 1], idea.start, scene, entries, entries.find(({ clip }) => clip.id === entry.clip.id));
    // A place at the edge is shown as far as the picture goes: the zoom never leaves it.
    const [x, y] = [spot.x, spot.y].map((value) => roundTime(Math.min(1, Math.max(0, (value * to - 0.5) / (to - 1)))));
    return { id: crypto.randomUUID(), start, in: 0, out: roundTime(length), preset: 'zoom', intensity: 1, zoom: { from: 1, to, x, y, ramp, release: ramp } };
  });
  const free = (track) => track?.kind === 'effect' && !track.locked && !track.hidden && clips.every((clip) => roomFor(track.clips, clip));
  const at = project.tracks.findIndex(({ id }) => id === entry.track.id);
  const { next, track } = free(project.tracks[at - 1]) ? { next: project, track: project.tracks[at - 1] } : addTrack(project, 'effect', at);
  return { next: withClips(next, track.id, [...track.clips, ...clips].sort((a, b) => a.start - b.start)), ids: clips.map(({ id }) => id) };
}
