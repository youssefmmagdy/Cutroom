// Follows one spot of a video from frame to frame. It compares the look of the spot with every place nearby and takes the
// best match, so it needs no model and no connection.
const { base, ffmpeg, inputs, run } = require('./media.cjs');

const longest = 480;
const grid = 25;
const chunkSeconds = 3;
const pause = () => new Promise((resolve) => setImmediate(resolve));

// The middle of the spot counts most: its corners often show what lies behind it.
const weights = Float32Array.from({ length: grid * grid }, (_, index) => {
  const [x, y] = [index % grid, Math.floor(index / grid)].map((place) => place / (grid - 1) * 2 - 1);
  return Math.exp(-(x * x + y * y) * 1.1);
});
const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

async function readFrames(asset, from, count, fps, w, h, signal) {
  const frames = [];
  let frame = Buffer.allocUnsafe(w * h);
  let filled = 0;
  await run(ffmpeg, [...base, ...inputs, '-ss', Math.max(0, from).toFixed(6), '-i', asset.file, '-map', `0:${asset.videoIndex ?? 'v:0'}`, '-an',
    '-vf', `fps=${fps}:start_time=0,scale=${w}:${h}:flags=area,format=gray`, '-frames:v', String(count), '-f', 'rawvideo', 'pipe:1'], { quiet: true, signal, onOutput(chunk) {
    for (let at = 0; at < chunk.length;) {
      const size = Math.min(frame.length - filled, chunk.length - at);
      chunk.copy(frame, filled, at, at + size);
      at += size;
      filled += size;
      if (filled === frame.length) { frames.push(frame); frame = Buffer.allocUnsafe(w * h); filled = 0; }
    }
  } });
  return frames;
}

// A follower for one direction in time. `reach` is half the size of the spot in pixels.
function createFollower(w, h, reach) {
  const patch = new Float32Array(grid * grid);
  const original = new Float32Array(grid * grid);
  const recent = new Float32Array(grid * grid);
  const wanted = new Float32Array(grid * grid);
  const place = { x: 0, y: 0, scale: 1, vx: 0, vy: 0, lost: 0 };

  // Reads the look of a spot and makes it independent of light and contrast. Returns how much there is to see.
  function read(frame, x, y, scale, into) {
    const step = reach * scale * 2 / (grid - 1);
    let sum = 0;
    let at = 0;
    for (let row = 0; row < grid; row++) {
      const py = Math.max(0, Math.min(h - 1.001, y + (row - (grid - 1) / 2) * step));
      const top = py | 0;
      const fy = py - top;
      for (let column = 0; column < grid; column++) {
        const px = Math.max(0, Math.min(w - 1.001, x + (column - (grid - 1) / 2) * step));
        const left = px | 0;
        const fx = px - left;
        const spot = top * w + left;
        const value = (frame[spot] * (1 - fx) + frame[spot + 1] * fx) * (1 - fy) + (frame[spot + w] * (1 - fx) + frame[spot + w + 1] * fx) * fy;
        sum += value * weights[at];
        into[at++] = value;
      }
    }
    const middle = sum / totalWeight;
    let energy = 0;
    for (let index = 0; index < into.length; index++) { into[index] = (into[index] - middle) * weights[index]; energy += into[index] ** 2; }
    const size = Math.sqrt(energy) || 1;
    for (let index = 0; index < into.length; index++) into[index] /= size;
    return Math.sqrt(energy / into.length);
  }

  function combine() {
    let energy = 0;
    for (let index = 0; index < wanted.length; index++) { wanted[index] = original[index] + recent[index]; energy += wanted[index] ** 2; }
    const size = Math.sqrt(energy) || 1;
    for (let index = 0; index < wanted.length; index++) wanted[index] /= size;
  }

  function likeness(frame, x, y, scale) {
    read(frame, x, y, scale, patch);
    let sum = 0;
    for (let index = 0; index < patch.length; index++) sum += patch[index] * wanted[index];
    return sum;
  }

  return {
    place,
    start(frame, x, y) {
      Object.assign(place, { x, y });
      const seen = read(frame, x, y, 1, original);
      recent.set(original);
      combine();
      return seen;
    },
    next(frame) {
      const wide = Math.min(longest * 0.3, longest * 0.055 * 1.35 ** place.lost + Math.hypot(place.vx, place.vy) * 0.6);
      const [cx, cy] = [place.x + place.vx, place.y + place.vy];
      let best = { score: -1, x: cx, y: cy, scale: place.scale };
      const step = Math.max(2, wide / 14);
      for (let dy = -wide; dy <= wide; dy += step) for (let dx = -wide; dx <= wide; dx += step) {
        const [x, y] = [cx + dx, cy + dy];
        if (x < 0 || y < 0 || x > w - 1 || y > h - 1) continue;
        // Of two equal places the nearer one is right more often.
        const score = likeness(frame, x, y, place.scale) - 0.04 * Math.hypot(dx, dy) / wide;
        if (score > best.score) best = { score, x, y, scale: place.scale };
      }
      best.score = likeness(frame, best.x, best.y, best.scale);
      for (let move = step / 2; move > 0.06; move /= 2) {
        for (let turn = 0; turn < 3; turn++) {
          const before = best;
          for (const [dx, dy, grow] of [[move, 0, 1], [-move, 0, 1], [0, move, 1], [0, -move, 1], [0, 0, 1 + move * 0.02], [0, 0, 1 / (1 + move * 0.02)]]) {
            const spot = { x: before.x + dx, y: before.y + dy, scale: Math.max(0.25, Math.min(4, before.scale * grow)) };
            const score = likeness(frame, spot.x, spot.y, spot.scale);
            if (score > best.score) best = { ...spot, score };
          }
          if (best === before) break;
        }
      }
      if (best.score < 0.5 || best.x < 1 || best.y < 1 || best.x > w - 2 || best.y > h - 2) {
        place.lost++;
        place.vx = place.vy = 0;
        return false;
      }
      const jumped = place.lost > 0;
      place.vx = jumped ? 0 : best.x - place.x;
      place.vy = jumped ? 0 : best.y - place.y;
      Object.assign(place, { x: best.x, y: best.y, scale: best.scale, lost: 0 });
      if (best.score > 0.7) {
        read(frame, best.x, best.y, best.scale, patch);
        for (let index = 0; index < recent.length; index++) recent[index] = recent[index] * 0.88 + patch[index] * 0.12;
        combine();
      }
      return true;
    }
  };
}

// Where a spot (`x`, `y` from 0 to 1, `size` as a part of the shorter side) is between two moments of a file, starting from
// what is there at `at`. Returns points of [time, x, y, size], and the moments where it was lost.
async function trackMotion(asset, { from, to, at, x, y, size = 0.16 }, { signal, advance = () => {} } = {}) {
  const factor = Math.min(1, longest / Math.max(asset.width, asset.height));
  const [w, h] = [asset.width, asset.height].map((side) => Math.max(16, 2 * Math.round(side * factor / 2)));
  const fps = Math.min(30, Math.max(8, Math.round((asset.fps || 30) * 1000) / 1000));
  const reach = Math.max(8, size * Math.min(w, h) / 2);
  const [first, last] = [Math.ceil((from - at) * fps), Math.floor((to - at) * fps)];
  const points = new Map([[0, [x, y, 1]]]);
  const lost = [];
  let done = 0;
  for (const way of [1, -1]) {
    const end = way > 0 ? last : -first;
    const follower = createFollower(w, h, reach);
    let ready = false;
    const step = Math.round(chunkSeconds * fps);
    loop: for (let block = 0; block <= end; block += step) {
      const count = Math.min(step, end - block + 1);
      const start = way > 0 ? block : -(block + count - 1);
      const frames = await readFrames(asset, at + (start - 0.02) / fps, count, fps, w, h, signal);
      if (way < 0) frames.reverse();
      for (const [index, frame] of frames.entries()) {
        const number = (block + index) * way;
        if (!ready) {
          ready = true;
          if (follower.start(frame, x * w, y * h) < 5) throw new Error('This spot is too plain to follow. Choose one with edges or a pattern.');
          continue;
        }
        if (follower.next(frame)) points.set(number, [follower.place.x / w, follower.place.y / h, follower.place.scale]);
        else if (follower.place.lost > fps) { lost.push(at + (number - way * follower.place.lost) / fps); break loop; }
        if (index % 6 === 0) { signal?.throwIfAborted(); await pause(); }
      }
      done += count;
      advance(Math.min(0.99, done / Math.max(1, last - first)));
    }
  }
  const path = [...points].sort((a, b) => a[0] - b[0]).map(([number, spot]) => [at + number / fps, ...spot]);
  return { path: thinned(smooth(path)), lost: lost.sort((a, b) => a - b) };
}

// Takes out the shiver of single frames.
function smooth(path) {
  const weights = [1, 2, 3, 2, 1];
  return path.map((point, index) => {
    const sums = [0, 0, 0];
    let total = 0;
    const span = Math.min(2, index, path.length - 1 - index);
    for (let shift = -span; shift <= span; shift++) {
      const weight = weights[shift + 2];
      total += weight;
      for (let part = 0; part < 3; part++) sums[part] += weight * path[index + shift][part + 1];
    }
    return [point[0], ...sums.map((sum) => sum / total)];
  });
}

// Leaves out points that lie on the line between their neighbors.
function thinned(path) {
  const keep = new Set([0, path.length - 1]);
  const stack = [[0, path.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let [worst, far] = [0.0012, -1];
    for (let index = a + 1; index < b; index++) {
      const part = (path[index][0] - path[a][0]) / (path[b][0] - path[a][0]);
      const off = [1, 2, 3].map((key) => Math.abs(path[index][key] - path[a][key] - part * (path[b][key] - path[a][key])));
      const error = Math.max(off[0], off[1], off[2] * 0.1);
      if (error > worst) [worst, far] = [error, index];
    }
    if (far >= 0) { keep.add(far); stack.push([a, far], [far, b]); }
  }
  return path.filter((_, index) => keep.has(index)).map((point) => point.map((value) => Number(value.toFixed(5))));
}

module.exports = { calmPath: (path) => thinned(smooth(path)), trackMotion };
