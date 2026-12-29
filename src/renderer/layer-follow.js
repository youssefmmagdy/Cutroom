// The mask of a filter, an effect or an adjustment layer can follow something in a picture beneath it. This file finds what
// there is to follow, and the way of a found face. How the mask then moves is worked out by followedMask() in project-model.js.
import { facesAt, faceParts } from './face-points.js';
import { isFrozen, isLayerKind, mediaTime, neutralColor, recordingOf, sourceAt, sourceSpot, spotOnCanvas } from './project-model.js';

// How much more of a recording is looked through on both sides of a layer, and how long a gap between two pieces can be.
const [spare, gap] = [10, 5];
const followable = ({ track, clip }, assets) => { const asset = assets.get(clip.assetId); return track.kind === 'video' && asset && !asset.missing && !clip.follow && (asset.kind === 'image' || !isFrozen(clip)); };

// The uppermost picture beneath a layer at a place of the canvas, with that place in the picture. `shown` is on screen now, the top one first.
export function pictureBeneath(shown, layer, place, time, scene) {
  for (const entry of shown.slice(shown.indexOf(layer) + 1)) {
    if (!followable(entry, scene.assets)) continue;
    const spot = sourceSpot(entry, place, time, scene, shown, layer);
    if (spot.inside && spot.x > 0 && spot.x < 1 && spot.y > 0 && spot.y < 1) return { entry, spot };
  }
}

// The file to look through and the part of it that lies beneath the layer, over cuts too as long as little is missing between the pieces.
export function rangeBeneath(entries, layer, target, assets) {
  const recording = recordingOf(target.clip);
  // The recording of a copy can be gone from this computer. The copy then stands for itself.
  const asset = assets.get(recording.assetId);
  const own = !asset || asset.missing;
  const place = own ? { assetId: target.clip.assetId, at: (time) => time } : recording;
  const pieces = entries.filter((entry) => followable(entry, assets) && (own ? entry.clip.assetId : recordingOf(entry.clip).assetId) === place.assetId && entry.start < layer.end && entry.end > layer.start).map((entry) => {
    const { at } = own ? place : recordingOf(entry.clip);
    const edges = [Math.max(entry.start, layer.start), Math.min(entry.end, layer.end)].map((time) => sourceAt(entry, time));
    return { entry, range: [Math.max(entry.clip.in, edges[0] - spare), Math.min(entry.clip.out, edges[1] + spare)].map(at).sort((one, other) => one - other) };
  });
  let [from, to] = pieces.find(({ entry }) => entry === target || entry.clip.id === target.clip.id).range;
  for (let grown = true; grown;) {
    grown = false;
    for (const { range: [first, last] } of pieces) if (first <= to + gap && last >= from - gap && (first < from || last > to)) { [from, to] = [Math.min(from, first), Math.max(to, last)]; grown = true; }
  }
  return { assetId: place.assetId, at: place.at, from: Math.max(0, from), to };
}

// What a layer keeps about the thing it follows. `path` is in times of the recording, and the thing is where the mask is now.
export function followOf({ assetId, path, resize }, spot, target, layer, time, shown, scene) {
  return { assetId, base: spotOnCanvas(target, spot, time, scene, shown, layer), resize, path };
}

// Whether the picture that a layer follows is beneath all of it.
export function alwaysBeneath(entries, layer, assetId) {
  const pieces = entries.slice(entries.indexOf(layer) + 1).filter(({ clip, track }) => track.kind === 'video' && [clip.assetId, recordingOf(clip).assetId].includes(assetId)).sort((one, other) => one.start - other.start);
  let reached = layer.start;
  for (const { start, end } of pieces) if (start <= reached + 0.001) reached = Math.max(reached, end);
  return reached >= layer.end - 0.001;
}

// The middle, width and height of the outline of a face, in parts of the picture.
function boxOf(face) {
  const [from, to] = faceParts.oval;
  const [across, down] = [0, 1].map((side) => { const values = Array.from({ length: to - from }, (_, index) => face[(from + index) * 2 + side]); return [Math.min(...values), Math.max(...values)]; });
  return { x: (across[0] + across[1]) / 2, y: (down[0] + down[1]) / 2, width: across[1] - across[0], height: down[1] - down[0] };
}
const largest = (boxes) => boxes.reduce((best, box) => box.width * box.height > (best ? best.width * best.height : 0) ? box : best, undefined);

// The way of the largest face at `moment` through the part of a file that was looked through: { box, path, lost }. Without a face at
// that moment it is the one that is seen next to it in time.
export function faceWay(found, moment, still) {
  const last = found.from + (found.count - 1) / found.fps;
  const boxes = (time) => facesAt(found, time).map(boxOf);
  if (still) { const box = largest(boxes(found.from)); return box && { box, moment: 0, path: [[0, box.x, box.y, box.height], [1e6, box.x, box.y, box.height]], lost: [] }; }
  // A path has room for 6000 points.
  const step = Math.max(1, Math.ceil(found.count / 5500)) / found.fps;
  const now = Math.max(found.from, Math.min(last, moment));
  let [start, box] = [now, largest(boxes(now))];
  for (let away = step; !box && (now - away >= found.from || now + away <= last); away += step)
    for (const time of [now - away, now + away]) if (!box && time >= found.from && time <= last && (box = largest(boxes(time)))) start = time;
  if (!box) return undefined;
  const point = (time, { x, y, height }) => [time, x, y, height].map((value) => Math.round(value * 1e5) / 1e5);
  const lost = [];
  const walk = (by) => {
    const points = [];
    let [seen, before] = [start, box];
    for (let count = 1, time = start + by; time >= found.from - 0.0001 && time <= last + 0.0001; time = start + ++count * by) {
      // The same face is near the place where it was, and about as large. The longer it was away, the farther it can have gone, but
      // never so far that the light jumps to somebody else.
      const reach = before.height * Math.min(1.2, 0.5 + Math.abs(time - seen) * 0.7);
      const near = boxes(time).map((next) => ({ next, far: Math.hypot(next.x - before.x, next.y - before.y) }))
        .filter(({ next, far }) => far < reach && next.height < before.height * 1.6 && next.height > before.height / 1.6).sort((one, other) => one.far - other.far)[0];
      if (!near) continue;
      if (Math.abs(time - seen) > 0.5) lost.push([Math.min(seen, time), Math.max(seen, time)]);
      [seen, before] = [time, near.next];
      points.push(point(time, before));
    }
    const edge = by < 0 ? found.from : last;
    if (Math.abs(edge - seen) > 0.5) lost.push([Math.min(seen, edge), Math.max(seen, edge)]);
    return points;
  };
  return { box, moment: start, path: [...walk(-step).reverse(), point(start, box), ...walk(step)], lost };
}

// The layer that brightens a face: its own light in a soft oval around it. `size` is what one part of the picture is on the canvas.
export function brightLayer(box, base, asset, zoom, { width, height }, path, assetId) {
  const [across, down] = [box.width * asset.width * zoom * 1.45 / width, box.height * asset.height * zoom * 1.4 / height];
  return { preset: 'adjust', intensity: 1, color: { ...neutralColor, light: 1.24, saturation: 1.04 },
    mask: { shape: 'circle', x: base.x - 0.5, y: base.y - 0.5, width: across, height: down, angle: 0, feather: Math.max(0.05, Math.min(1, 1.1 * down * height / 1.4 / Math.min(width, height))), round: 0, invert: false,
      follow: { assetId, base, resize: true, path } } };
}
