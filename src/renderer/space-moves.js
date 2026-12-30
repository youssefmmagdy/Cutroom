// Ready moves in space. Each one is a list of keyframes: [seconds from the start of the clip, value, way to the next one]. A time
// below zero counts from the end of the clip. A new move only needs a line here.
export const spaceMoves = Object.freeze({
  slowTurn: { name: 'Slow turn', keys: { 'space.turn': [[0, -28, 'smooth'], [-0.001, 28]] } },
  fromSide: { name: 'In from the side', keys: { 'space.turn': [[0, 72, 'slowEnd'], [1, 0]], x: [[0, 0.9, 'slowEnd'], [1, 0]] } },
  standUp: { name: 'Stand up', keys: { 'space.tilt': [[0, 70, 'slowEnd'], [0.9, 0]], y: [[0, 0.35, 'slowEnd'], [0.9, 0]] } },
  float: { name: 'Float', keys: { 'space.turn': [[0, -14, 'smooth'], [2, 14, 'smooth'], [4, -14]], 'space.tilt': [[0, 6, 'smooth'], [1.5, -5, 'smooth'], [4, 6]] } },
  tiltBack: { name: 'Lean back slowly', keys: { 'space.tilt': [[0, 0, 'smooth'], [-0.001, 38]] } },
  swing: { name: 'Swing in', keys: { 'space.turn': [[0, -60, 'slowEnd'], [0.6, 16, 'smooth'], [1, -6, 'smooth'], [1.35, 0]] } }
});

// The keyframes of a move for a clip whose picture is seen for `length` seconds. `sourceOf` gives the moment of the file, `rest` the value
// a property has now: places move from where the clip stands.
export function moveKeysOf(id, length, sourceOf, rest) {
  return Object.fromEntries(Object.entries(spaceMoves[id].keys).map(([name, points]) => {
    const least = Math.max(1, ...points.map(([at]) => at / Math.max(0.1, length)));
    const list = points.map(([at, value, ease]) => ({ time: sourceOf(at < 0 ? length + at : at / least), value: ['x', 'y'].includes(name) ? rest(name) + value : value, ...(ease && { ease }) }));
    list.sort((a, b) => a.time - b.time);
    return [name, list.filter((point, index) => !index || point.time > list[index - 1].time)];
  }));
}
