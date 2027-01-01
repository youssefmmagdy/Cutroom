// The film strips and sound waves on the clips of the timeline. Each is painted for the part in view and a little around it,
// in short turns, and kept for a while when its clip goes out of view.
import { valueNow } from './keyframes.js';
import { clipLength, isFrozen, sourceAfter } from './project-model.js';

// How high the frames of a clip are: its sound lies in a band under them.
export const framesHeight = (clip, asset) => asset?.hasAudio && !isFrozen(clip) ? 44 : 64;

// The loudest moment of a source, once for each list of peaks.
const loudest = new WeakMap();
// Draws the part of a wave between `from` and `to`, in pixels of the clip. There are a hundred values for each second.
function drawWave({ canvas, peaks, clip, asset, width, selected, independent, grow = 0 }, from, to) {
  const pixels = Math.round((to - from) * devicePixelRatio);
  if (!peaks.length || width < 2 || pixels < 1) return;
  if (!loudest.has(peaks)) loudest.set(peaks, Math.max(1, peaks.reduce((max, value) => Math.max(max, value), 0)));
  canvas.width = pixels;
  canvas.height = Math.round((independent ? 28 + Math.max(0, grow) : 19) * devicePixelRatio);
  const ctx = canvas.getContext('2d', plain);
  const { height } = canvas;
  const step = Math.max(1, Math.round(2 * devicePixelRatio));
  const length = clipLength(clip);
  const perSecond = peaks.length / asset.duration;
  const place = (x) => sourceAfter(clip, Math.min(length, (from + x / devicePixelRatio) / width * length));
  ctx.fillStyle = independent ? '#7bc5d1' : selected ? '#a9c784' : '#819e71';
  // Bars start at steps of the clip, so they stay where they are while the timeline scrolls.
  for (let x = -(Math.round(from * devicePixelRatio) % step), time = place(x); x < pixels; x += step) {
    const next = place(x + step);
    let value = 0;
    const last = Math.min(peaks.length - 1, Math.max(Math.floor(time * perSecond), Math.ceil(next * perSecond) - 1));
    for (let index = Math.max(0, Math.floor(time * perSecond)); index <= last; index++) value = Math.max(value, peaks[index]);
    const scaled = value / loudest.get(peaks) * height * 0.8 * valueNow(clip, 'volume', time);
    const amplitude = scaled > 0 ? Math.max(devicePixelRatio * 2, Math.min(height * 0.96, scaled)) : devicePixelRatio;
    ctx.fillRect(x, (height - amplitude) / 2, Math.max(1, step - Math.max(1, Math.round(devicePixelRatio / 2))), amplitude);
    time = next;
  }
}

// Fills a clip with small frames from the part of the source it shows.
function drawFilmstrip({ canvas, strip: { image, count }, clip, asset, width, under, grow = 0 }, from, to) {
  const pixels = Math.round((to - from) * devicePixelRatio);
  const tall = framesHeight(clip, asset) + Math.max(0, grow);
  const height = Math.round(tall * devicePixelRatio);
  if (pixels < 1 || !image.naturalWidth) return;
  canvas.width = pixels;
  canvas.height = height;
  const context = canvas.getContext('2d', plain);
  const frame = image.naturalWidth / count;
  const across = pixels / (to - from);
  const length = clipLength(clip);
  const tile = tall * frame / image.naturalHeight * across;
  const before = from * across;
  for (let place = Math.floor(before / tile) * tile; place < before + pixels; place += tile) {
    const time = clip.freeze ?? sourceAfter(clip, (place + tile / 2) / (width * across) * length);
    const index = Math.min(count - 1, Math.max(0, Math.floor(time / asset.duration * count)));
    context.drawImage(image, index * frame, 0, frame, image.naturalHeight, place - before, 0, tile, height);
  }
  // A tenth of the color of the clip shines through. As an opacity in the style sheet it would cost a layer for each clip.
  context.globalAlpha = 0.1;
  context.fillStyle = under;
  context.fillRect(0, 0, pixels, height);
}

// Hundreds of small canvases on the graphics chip make every frame slow. These lie in the picture of the page.
const plain = { willReadFrequently: true };
const painters = { wave: drawWave, strip: drawFilmstrip };
// About 48 MB of pictures of clips that are out of view.
const kept = 12_000_000;

export function createArt() {
  // Painted canvases without a clip, the oldest first.
  const spare = new Map();
  const names = new WeakMap();
  let size = 0;
  let count = 0;
  const nameOf = (object) => { if (!names.has(object)) names.set(object, ++count); return names.get(object); };
  // Everything that decides what a picture looks like, without where the clip is.
  const keyOf = (part) => [part.kind, nameOf(part.strip?.image ?? part.peaks), nameOf(part.clip), part.width, part.selected, part.independent, part.under, framesHeight(part.clip, part.asset), part.grow, devicePixelRatio].join();

  function place(part) {
    const [from, to] = part.drawn;
    // The border of a clip takes a pixel on both sides, and the frames are fitted between them.
    const size = (x) => part.kind === 'strip' ? `${x / part.width * 100}%` : `${x}px`;
    part.canvas.style.left = size(from);
    part.canvas.style.width = size(to - from);
  }

  // Puts the picture of a clip that leaves the page aside.
  function park(part) {
    if (!part?.ready || spare.has(part.key)) return;
    spare.set(part.key, part);
    size += part.canvas.width * part.canvas.height;
    for (const [key, { canvas }] of spare) {
      if (size <= kept) break;
      spare.delete(key);
      size -= canvas.width * canvas.height;
    }
  }

  return {
    // The picture of one clip. The one from `old` stays, stretched, until the new one is painted.
    part(values, old) {
      const part = { ...values };
      part.key = keyOf(part);
      const found = old?.key === part.key ? old : spare.get(part.key);
      if (found) {
        if (found !== old) {
          spare.delete(part.key);
          size -= found.canvas.width * found.canvas.height;
          park(old);
        }
        return Object.assign(part, { canvas: found.canvas, drawn: found.drawn, ready: found.ready });
      }
      part.canvas = old?.canvas ?? document.createElement('canvas');
      if (old?.drawn) {
        part.drawn = old.drawn.map((x) => x / old.width * part.width);
        place(part);
      }
      return part;
    },
    park,
    // Whether the part between `left` and `right` still has to be painted.
    lacks: (part, left, right) => !(part.ready && part.drawn[0] <= left && part.drawn[1] >= right),
    paint(part, from, to) {
      part.drawn = [from, to];
      part.ready = true;
      painters[part.kind](part, from, to);
      place(part);
    },
    get spare() { return { count: spare.size, size }; }
  };
}
