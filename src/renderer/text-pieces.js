// The export draws every part of a text once, side by side on one sheet, and puts the parts together again for each frame.
import { bendFrom, corners } from './text-layers.js';
import { shadeFilter, shadeReach } from './text-looks.js';
import { pieceStates } from './text-parts.js';

// Lays the parts out beside each other on the text page. Answers what the export needs to move them.
export function layOutSheet(block, stage, appearance) {
  const { element, motion, layers } = block;
  const { style } = element;
  const wide = getComputedStyle(element).width;
  const em = parseFloat(getComputedStyle(motion).fontSize);
  const box = motion.getBoundingClientRect();
  const size = { width: parseFloat(getComputedStyle(motion).width) / em, height: parseFloat(getComputedStyle(motion).height) / em };
  const place = { em, centerX: box.left + box.width / 2, centerY: box.top + box.height / 2 };
  // Letters keep where they fall between two pixels, so they are as sharp as in one picture.
  const [offX, offY] = [box.left % 1, box.top % 1];
  Object.assign(style, { left: '0', top: '0', right: 'auto', width: wide, translate: '0 0', rotate: '0deg', opacity: 1 });
  motion.style.top = '';
  const from = motion.getBoundingClientRect();
  stage.style.overflow = 'visible';
  for (const holder of motion.querySelectorAll('.caption-pieces')) holder.style.filter = '';
  const room = 0.45;
  const widest = Math.max(4000, stage.clientWidth);
  let [x, y, row, right] = [0, 0, 0, 0];
  const pieces = layers.pieces.map(({ element: layer, box: area, levels, letters, area: straight, back, opacity = 1, bend }) => {
    const start = [area.x0 - room, area.y0 - room].map((value, axis) => (Math.floor(value * em + [offX, offY][axis]) - [offX, offY][axis]) / em);
    const [width, height] = [Math.ceil((area.x1 + room - start[0]) * em) + 1, Math.ceil((area.y1 + room - start[1]) * em) + 1];
    if (x + width > widest) { x = 0; y += row; row = 0; }
    Object.assign(layer.style, { transform: 'none', clipPath: '', opacity: 1, visibility: '', filter: '', left: `${x - start[0] * em - from.left}px`, top: `${y - start[1] * em - from.top}px` });
    const piece = { at: [x, y, width, height], from: start, levels, letters, back, opacity, box: area };
    if (letters) Object.assign(piece, { area: straight, bend: bend && { ...bend.plain } });
    x += width;
    right = Math.max(right, x);
    row = Math.max(row, height);
    return piece;
  });
  return { ...place, x: 0, y: 0, width: right, height: y + row, size, pieces, counts: layers.counts, shades: layers.shades, opacity: appearance.opacity ?? 1 };
}

// Puts the parts together for one moment. The answer is a picture and where its corner is, measured from the middle of the text.
export function createComposer() {
  const [letters, whole] = [0, 1].map(() => document.createElement('canvas').getContext('2d'));
  return ({ image, em, centerX, centerY, size, pieces, counts, shades }, look, state) => {
    const states = pieceStates(pieces, counts, look, state.split);
    const reach = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [index, { matrix: [a, b, c, d, e, f], blur }] of states.entries()) {
      const { from: [x, y], at: [, , width, height] } = pieces[index];
      for (const [px, py] of [[x, y], [x + width / em, y], [x, y + height / em], [x + width / em, y + height / em]]) {
        const [left, top] = [a * px + c * py + e, b * px + d * py + f];
        for (const [side, value] of [left - blur * 3, top - blur * 3, left + blur * 3, top + blur * 3].entries()) reach[side] = side < 2 ? Math.min(reach[side], value) : Math.max(reach[side], value);
      }
    }
    const [offX, offY] = [centerX - size.width / 2 * em, centerY - size.height / 2 * em].map((value) => value - Math.floor(value));
    const room = shadeReach(shades) * em;
    const left = Math.floor(reach[0] * em - room + offX) - offX;
    const top = Math.floor(reach[1] * em - room + offY) - offY;
    const [width, height] = [reach[2] * em + room - left, reach[3] * em + room - top].map((value) => Math.max(1, Math.min(8192, Math.ceil(value))));
    for (const context of [letters, whole]) Object.assign(context.canvas, { width, height });
    for (const [index, { matrix: [a, b, c, d, e, f], opacity, blur, reveal }] of states.entries()) {
      const piece = pieces[index];
      const context = piece.back ? whole : letters;
      if (opacity <= 0 || reveal && !reveal.length) continue;
      context.save();
      context.globalAlpha = opacity * piece.opacity;
      context.imageSmoothingQuality = 'high';
      if (blur) context.filter = `blur(${blur * em}px)`;
      context.setTransform(a, b, c, d, e * em - left, f * em - top);
      if (reveal) {
        context.beginPath();
        for (const [x, y] of corners({ area: piece.area, bend: piece.bend && bendFrom(piece.bend) }, reveal)) context.lineTo(x * em, y * em);
        context.clip();
      }
      const [x, y, wide, high] = piece.at;
      context.drawImage(image, x, y, wide, high, piece.from[0] * em, piece.from[1] * em, wide, high);
      context.restore();
    }
    whole.filter = shadeFilter(shades, em, 'px') || 'none';
    whole.drawImage(letters.canvas, 0, 0);
    return { canvas: whole.canvas, x: left - size.width / 2 * em, y: top - size.height / 2 * em };
  };
}
