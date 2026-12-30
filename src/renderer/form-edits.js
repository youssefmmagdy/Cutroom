// Ready looks, devices and moves in space as changes of a clip. The window and the AI both use them.
import { cardLooks, cardRest, cleanDevice, deviceRoom } from './devices.js';
import { moveKeysOf, spaceMoves } from './space-moves.js';
import { restValue, stillKeys } from './keyframes.js';
import { clipLength, defaultTransform, pictureGeometry, roundTime, sourceAfter } from './project-model.js';

const without = (clip, names) => { const next = stillKeys(clip, names); return { ...next, keys: next.keys }; };

// A ready look for a small picture. Only a round one crops, to the middle of the picture.
export function cardLook(clip, asset, id) {
  const { square, card } = cardLooks[id];
  const next = { ...without(clip, square ? ['card', 'left', 'right', 'top', 'bottom'] : ['card']), card: { ...cardRest, color: '#ffffff', shade: '#000000', ...card } };
  if (!square) return next;
  const { width: w, height: h } = asset;
  const [side, top] = [Math.max(0, (w - h) / w / 2), Math.max(0, (h - w) / h / 2)].map(roundTime);
  const transform = { ...defaultTransform, ...clip.transform, left: side, right: side, top, bottom: top };
  // A picture that fills the frame would be no small picture.
  if (transform.scale > 0.6 && !clip.keys?.scale) transform.scale = 0.45;
  return { ...next, transform };
}

// Puts a clip into a device. A clip that fills the frame gets smaller, so that the device can be seen.
export function deviceOn(clip, device, asset, canvas) {
  const made = cleanDevice(device);
  if (!made || clip.pin || clip.keys?.scale) return { device: made };
  const transform = { ...defaultTransform, ...clip.transform };
  const g = pictureGeometry(transform, asset.width, asset.height, canvas.width, canvas.height);
  const room = deviceRoom(made, g.w, g.h);
  const fits = Math.min(canvas.width * 0.92 / (g.w + room.left + room.right), canvas.height * 0.92 / (g.h + room.top + room.bottom));
  return { device: made, ...(fits < 1 && { transform: { ...transform, scale: roundTime(Math.max(0.05, transform.scale * fits)) } }) };
}

// A ready move takes the place of the keyframes that these values had.
export function spaceMoveOn({ clip }, id) {
  const names = Object.keys(spaceMoves[id].keys);
  const still = stillKeys(clip, ['space', ...names.filter((name) => !name.startsWith('space.'))]);
  const keys = moveKeysOf(id, clipLength(clip), (time) => roundTime(clip.freeze !== undefined ? clip.in + time : sourceAfter(clip, time)), (name) => restValue(still, name));
  return { space: undefined, keys: { ...still.keys, ...keys } };
}
