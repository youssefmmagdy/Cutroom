import { shapePoints, tracePoints } from './mask-shapes.js';

// The outline of a mask around 0, 0 for a picture of w by h.
export function maskPath(context, mask, w, h) {
  const { shape, width, height, round } = mask;
  const [rx, ry] = [width * w / 2, height * h / 2];
  const far = (w + h) * 4;
  context.beginPath();
  if (shape === 'split') context.rect(-far, -far, 2 * far, far);
  else if (shape === 'strip') context.rect(-far, -ry, 2 * far, 2 * ry);
  else if (shape === 'circle') context.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  else if (shape === 'box' || shape === 'pill') context.roundRect(-rx, -ry, 2 * rx, 2 * ry, (shape === 'pill' ? 1 : round) * Math.min(rx, ry));
  else if (shape === 'star') {
    for (let point = 0; point < 10; point++) {
      const [reach, angle] = [point % 2 ? 0.42 : 1, point * Math.PI / 5];
      context.lineTo(Math.sin(angle) * rx * reach, -Math.cos(angle) * ry * reach);
    }
    context.closePath();
  } else if (shape !== 'heart' && shapePoints(mask)) tracePoints(context, shapePoints(mask), rx, ry);
  else {
    context.moveTo(0, ry);
    context.bezierCurveTo(-rx * 0.35, ry * 0.62, -rx, ry * 0.2, -rx, -ry * 0.38);
    context.bezierCurveTo(-rx, -ry * 1.15, -rx * 0.18, -ry * 1.2, 0, -ry * 0.55);
    context.bezierCurveTo(rx * 0.18, -ry * 1.2, rx, -ry * 1.15, rx, -ry * 0.38);
    context.bezierCurveTo(rx, ry * 0.2, rx * 0.35, ry * 0.62, 0, ry);
  }
}
