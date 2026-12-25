// Which of the 478 points of a found face are kept, and what they outline.
const parts = {
  oval: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  leftEye: [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466],
  rightEye: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  lips: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185],
  mouth: [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191],
  leftBrow: [276, 283, 282, 295, 285, 336, 296, 334, 293, 300],
  rightBrow: [46, 53, 52, 65, 55, 107, 66, 105, 63, 70],
  cheeks: [425, 205],
  nose: [4]
};

export const facePoints = Object.values(parts).flat();

// Where the points of each part begin and end in the kept list.
export const faceParts = {};
let at = 0;
for (const [name, points] of Object.entries(parts)) faceParts[name] = [at, at += points.length];

// Opens a file of found faces: { from, fps, count, faces: [{ first, last, points }] }. A face has [x, y] in 1/16000 of the picture for each point and frame.
export function readFaces(buffer) {
  const view = new DataView(buffer);
  const size = view.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  if (head.version !== 1 || head.points !== facePoints.length) throw new Error('These faces were found by another version.');
  let place = 4 + size + size % 2;
  return { from: head.from, fps: head.fps, count: head.count, faces: head.faces.map(([first, last]) => {
    const points = new Int16Array(buffer, place, (last - first + 1) * head.points * 2);
    place += points.byteLength;
    return { first, last, points };
  }) };
}

// The faces at a moment of the file, each a list of x, y, x, y… from 0 to 1. `hold` keeps a face that is lost where it was, for this many seconds.
export function facesAt(found, time, hold = 0) {
  const spare = 1 + hold * found.fps;
  const at = (time - found.from) * found.fps;
  return found.faces.flatMap(({ first, last, points }) => {
    if (at < first - spare || at > last + spare) return [];
    const place = Math.max(first, Math.min(last, at)) - first;
    const [low, part] = [Math.floor(place), place % 1];
    const size = facePoints.length * 2;
    const high = Math.min(last - first, low + 1);
    return [Float32Array.from({ length: size }, (_, index) => (points[low * size + index] * (1 - part) + points[high * size + index] * part) / 16000)];
  });
}
