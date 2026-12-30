// Reads a color from the picture: a click on the preview, and the pixels around it as they are before a clip's own color.
import { createPainter } from './picture-painter.js';
import { logColor } from './camera-logs.js';
import { isLayerKind, layerLook, neutralColor } from './project-model.js';

// The middle nine points around a place { x, y } of a small square picture with three bytes for each point, with the normal colors
// of a camera's `log` when it has one. Points with four values, as a canvas gives them.
export function aroundSpot(bytes, { x, y }, log) {
  const size = Math.sqrt(bytes.length / 3);
  const normal = log && logColor(log);
  const [left, top] = [x, y].map((part) => Math.max(1, Math.min(size - 2, Math.floor(part * size))));
  return Uint8ClampedArray.from([-1, 0, 1].flatMap((down) => [-1, 0, 1].flatMap((across) => {
    const color = [0, 1, 2].map((channel) => bytes[((top + down) * size + left + across) * 3 + channel]);
    return [...(normal ? normal(color.map((value) => value / 255)).map((value) => value * 255) : color), 255];
  })));
}

const $ = (id) => document.getElementById(id);

// Waits for a click on the preview. Answers its place in parts of the picture, or nothing after Esc.
let stop = () => {};
export function pickPlace({ hint, status }) {
  stop();
  const sheet = $('color-pick');
  return new Promise((done) => {
    const end = (place) => {
      window.removeEventListener('keydown', escape, true);
      sheet.removeEventListener('pointerdown', press);
      sheet.hidden = true;
      stop = () => {};
      status('Ready');
      done(place);
    };
    const escape = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); end(); } };
    const press = (event) => {
      if (event.button) return;
      event.preventDefault();
      event.stopPropagation();
      const box = sheet.getBoundingClientRect();
      end({ x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height });
    };
    stop = end;
    sheet.hidden = false;
    window.addEventListener('keydown', escape, true);
    sheet.addEventListener('pointerdown', press);
    status(hint, true);
  });
}

// An item without what hides it or changes its color. `before` leaves out all of its color, otherwise only its grade goes. Normal
// colors for log footage always stay.
function bare({ clip, ...entry }, before) {
  const { mask, opacity, outline, blend, face, grade, color, masks, card, keys = {}, ...rest } = clip;
  const left = Object.fromEntries(Object.entries(keys).filter(([name]) => name !== 'opacity' && !/^(mask[2-8]?|card)\./.test(name) && !(before && name.startsWith('color.'))));
  return { ...entry, clip: { ...rest, ...(Object.keys(left).length && { keys: left }), ...(rest.transform && { transform: { ...rest.transform, opacity: 1 } }),
    ...(grade?.log && !isLayerKind(entry.track.kind) && { grade: { log: grade.log } }), ...(!before && color && { color: { ...color, sharpen: neutralColor.sharpen, vignette: 0, grain: 0 } }) } };
}

let canvas;
let paint;
// The pixels (red, green, blue, alpha) around a place of the canvas, in the picture that the color of `entry` works on. `scene` is
// what the preview draws.
export function pixelsAt(scene, entry, place, { before = false } = {}) {
  canvas ??= document.createElement('canvas');
  paint ??= createPainter(canvas, { smoothing: 'medium', clear: true });
  const factor = Math.min(1, 1600 / Math.max(scene.width, scene.height));
  Object.assign(canvas, { width: Math.round(scene.width * factor), height: Math.round(scene.height * factor) });
  const index = scene.visible.findIndex(({ clip }) => clip.id === entry.clip.id);
  if (index < 0) return undefined;
  const mine = scene.visible[index];
  const zooms = scene.visible.slice(0, index).filter((other) => { const look = other.track.kind === 'effect' && layerLook(other, scene.position); return look && (look.zoom || look.mirror) && !look.within; });
  const layer = isLayerKind(mine.track.kind);
  paint({ ...scene, transition: undefined, background: '#000000', backdrop: scene.visible, visible: [...zooms, ...(layer && before ? [] : [bare(mine, before)]), ...(layer ? scene.visible.slice(index + 1) : [])] });
  const reach = Math.max(3, Math.round(0.009 * Math.min(canvas.width, canvas.height)));
  const small = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  small.canvas.width = small.canvas.height = 2 * reach + 1;
  small.drawImage(canvas, reach - Math.round(place.x * canvas.width), reach - Math.round(place.y * canvas.height));
  return small.getImageData(0, 0, 2 * reach + 1, 2 * reach + 1).data;
}
