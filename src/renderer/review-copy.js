// What stands over the picture of a review copy: the time code, the name of the project, the date and an own text.
const two = (number) => String(number).padStart(2, '0');
// Hours, minutes, seconds and the picture within the second, as editing programs count.
export function timeCode(frame, fps) {
  const seconds = Math.floor(frame / fps);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60, Math.round(frame % fps)].map(two).join(':');
}

export function drawReview(context, { name = '', date = '', text = '' }, frame, fps) {
  const { width, height } = context.canvas;
  const size = Math.max(9, Math.round(Math.min(width, height) * 0.036));
  const gap = Math.round(size * 0.5);
  context.save();
  context.resetTransform();
  context.globalAlpha = 1;
  context.filter = 'none';
  context.globalCompositeOperation = 'source-over';
  context.textBaseline = 'middle';
  const label = (words, { right, bottom, font, middle }) => {
    if (!words) return;
    context.font = font;
    const wide = Math.min(context.measureText(words).width, width - 4 * gap);
    const tall = size * 1.7;
    const left = middle ? (width - wide) / 2 - gap : right ? width - wide - 3 * gap : gap;
    const top = bottom ? height - tall - gap : gap;
    context.fillStyle = 'rgba(0, 0, 0, 0.62)';
    context.fillRect(left, top, wide + 2 * gap, tall);
    context.fillStyle = '#ffffff';
    context.textAlign = 'left';
    context.direction = 'ltr';
    context.fillText(words, left + gap, top + tall / 2, wide);
  };
  const plain = `600 ${size}px "Segoe UI", sans-serif`;
  // On a narrow picture the name and the date stand below each other's side of the top, cut to what fits.
  const short = (words, share) => { context.font = plain; let cut = words; while (cut.length > 1 && context.measureText(cut).width > width * share) cut = cut.slice(0, -1); return cut === words ? words : `${cut.trimEnd()}…`; };
  label(short(name, 0.5), { font: plain });
  label(date, { right: true, font: plain });
  label(timeCode(frame, fps), { bottom: true, font: `600 ${size}px Consolas, monospace` });
  label(short(text, 0.55), { bottom: true, right: true, font: plain });
  context.restore();
}
