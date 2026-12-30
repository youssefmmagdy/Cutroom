// Finds the way of a screen in a shot: each of its four corners is followed by itself, then the four ways are put together.
import { isFlat, smoothPath } from './corners.js';

const at = (path, time) => {
  if (time < path[0][0] - 0.02 || time > path.at(-1)[0] + 0.02) return undefined;
  const next = path.findIndex(([moment]) => moment >= time);
  if (next <= 0) return (next ? path.at(-1) : path[0]).slice(1, 3);
  const [a, b] = [path[next - 1], path[next]];
  const part = (time - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * part, a[2] + (b[2] - a[2]) * part];
};
// Where a missing corner is, when the three others moved from `old` to `now` as one flat thing.
function fourth(old, now, gone) {
  const [i, j, k] = [0, 1, 2, 3].filter((index) => index !== gone);
  const [ux, uy, vx, vy] = [old[j][0] - old[i][0], old[j][1] - old[i][1], old[k][0] - old[i][0], old[k][1] - old[i][1]];
  const area = ux * vy - uy * vx;
  const [dx, dy] = [old[gone][0] - old[i][0], old[gone][1] - old[i][1]];
  const [s, t] = [(dx * vy - dy * vx) / area, (ux * dy - uy * dx) / area];
  return [0, 1].map((side) => now[i][side] + s * (now[j][side] - now[i][side]) + t * (now[k][side] - now[i][side]));
}

// `ways` are four lists of [time, x, y, size]. Gives { path, lost }: lost are the times [from, to] in which fewer than three corners were
// seen, where the picture waits.
export function screenPath(ways, from, to, fps = 30) {
  const count = Math.max(1, Math.round((to - from) * fps));
  const moments = Array.from({ length: count + 1 }, (_, index) => from + (to - from) * index / count);
  const seen = moments.map((time) => ways.map((way) => at(way, time)));
  const whole = seen.findIndex((corners) => corners.every(Boolean) && isFlat(corners));
  if (whole < 0) throw new Error('The four corners could not be found together. Put them on the corners of the screen and try again.');
  const path = [];
  const gaps = new Set();
  for (const way of [1, -1]) {
    let last = seen[whole];
    for (let index = whole + (way < 0 ? -1 : 0); index >= 0 && index <= count; index += way) {
      const corners = [...seen[index]];
      const gone = [0, 1, 2, 3].filter((corner) => !corners[corner]);
      if (gone.length === 1) corners[gone[0]] = fourth(last, corners, gone[0]);
      if (gone.length > 1 || !isFlat(corners)) { gaps.add(index); path.push([moments[index], ...last.flat()]); continue; }
      last = corners;
      path.push([moments[index], ...corners.flat()]);
    }
  }
  path.sort((a, b) => a[0] - b[0]);
  const lost = [];
  for (const index of [...gaps].sort((a, b) => a - b)) if (lost.length && moments[index] - lost.at(-1)[1] < 1.5 / fps) lost.at(-1)[1] = moments[index]; else lost.push([moments[index], moments[index]]);
  return { path: thinned(smoothPath(path)), lost };
}

// Leaves out moments that lie on the way between their neighbours.
function thinned(path) {
  const keep = new Set([0, path.length - 1]);
  const stack = [[0, path.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let [worst, far] = [0.0004, -1];
    for (let index = a + 1; index < b; index++) {
      const part = (path[index][0] - path[a][0]) / (path[b][0] - path[a][0]);
      const error = Math.max(...path[index].slice(1).map((value, side) => Math.abs(value - path[a][side + 1] - part * (path[b][side + 1] - path[a][side + 1]))));
      if (error > worst) [worst, far] = [error, index];
    }
    if (far >= 0) { keep.add(far); stack.push([a, far], [far, b]); }
  }
  return path.filter((_, index) => keep.has(index)).map((point) => point.map((value) => Number(value.toFixed(5))));
}
