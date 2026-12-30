// The card of a layout: the canvas of the project with its places, numbered in the order in which they are filled.
import { boxesOf } from './layouts.js';

const inks = ['#d5f887', '#8fb8ff', '#ffb27d', '#c9a6ff', '#7fe0c3', '#ff9db5', '#f5df6d', '#9fd0f0', '#d9c0a5'];

function outline(context, { shape, w, h, round = 0 }) {
  const far = 4000;
  context.beginPath();
  if (shape === 'split') context.rect(-far, -far, 2 * far, far);
  else if (shape === 'strip') context.rect(-far, -h / 2, 2 * far, h);
  else if (shape === 'circle') context.ellipse(0, 0, w / 2, h / 2, 0, 0, 7);
  else if (shape === 'heart') {
    context.moveTo(0, h / 2);
    for (const side of [-1, 1]) {
      context.moveTo(0, h / 2);
      context.bezierCurveTo(side * w * 0.175, h * 0.31, side * w / 2, h * 0.1, side * w / 2, -h * 0.19);
      context.bezierCurveTo(side * w / 2, -h * 0.575, side * w * 0.09, -h * 0.6, 0, -h * 0.275);
    }
  } else context.roundRect(-w / 2, -h / 2, w, h, round * Math.min(w, h) / 2);
}

export function drawLayout(target, id, [width, height], spacing) {
  const context = target.getContext('2d');
  const { width: across, height: down } = target;
  // The sizes below are meant for a card of 224 points.
  const unit = across / 224;
  context.resetTransform();
  context.clearRect(0, 0, across, down);
  const room = 0.88;
  const scale = Math.min(across * room / width, down * room / height);
  const [w, h] = [width * scale, height * scale];
  context.save();
  context.translate((across - w) / 2, (down - h) / 2);
  context.beginPath();
  context.roundRect(0, 0, w, h, 6 * unit);
  context.fillStyle = '#0d0f0b';
  context.fill();
  context.clip();
  const names = [];
  boxesOf(id, w, h, spacing).forEach((box, index) => {
    const { mask } = box;
    context.save();
    context.translate(box.x, box.y);
    context.rotate(box.tilt * Math.PI / 180);
    if (mask) {
      context.save();
      context.translate(mask.x, mask.y);
      context.rotate(mask.angle * Math.PI / 180);
      outline(context, mask);
      context.restore();
      context.clip();
    }
    context.fillStyle = inks[index % inks.length];
    context.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
    // Where places lie over each other, their edges have to be seen.
    context.strokeStyle = '#0d0f0b59';
    context.lineWidth = 3 * unit;
    context.strokeRect(-box.w / 2, -box.h / 2, box.w, box.h);
    context.restore();
    names.push([box, index]);
  });
  context.fillStyle = '#11140e';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const [box, index] of names) {
    context.font = `600 ${Math.max(18 * unit, Math.min(44 * unit, Math.min(box.w, box.h) * 0.42))}px "Segoe UI", sans-serif`;
    context.fillText(String(index + 1), ...middleSeen(box, w, h));
  }
  context.restore();
}

// The middle of what is seen of a place: a slanted edge or the edge of the canvas takes a part of it away.
function middleSeen({ x, y, w, h, mask }, width, height) {
  if (!mask || !['split', 'strip'].includes(mask.shape)) return [x, y];
  let [sumX, sumY, count] = [0, 0, 0];
  const turn = -mask.angle * Math.PI / 180;
  for (let row = 0.5; row < 24; row++) for (let column = 0.5; column < 24; column++) {
    const spot = [x - w / 2 + w * column / 24, y - h / 2 + h * row / 24];
    if (spot[0] < 0 || spot[1] < 0 || spot[0] > width || spot[1] > height) continue;
    const [dx, dy] = [spot[0] - x - mask.x, spot[1] - y - mask.y];
    const along = dx * Math.sin(turn) + dy * Math.cos(turn);
    if (mask.shape === 'split' ? along > 0 : Math.abs(along) > mask.h / 2) continue;
    [sumX, sumY, count] = [sumX + spot[0], sumY + spot[1], count + 1];
  }
  return count ? [sumX / count, sumY / count] : [x, y];
}
