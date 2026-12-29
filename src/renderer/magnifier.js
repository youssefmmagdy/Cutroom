// The magnifier shows the pictures under it larger. It never enlarges texts and other shapes.
// The painter of the pictures tells here that it has drawn, so every lens on the preview follows the video.
let base;
const lenses = new Set();
export function pictureDrawn(canvas) {
  if (canvas.id === 'video') base = canvas;
  for (const draw of lenses) draw();
}
export function watchPicture(draw) {
  lenses.add(draw);
  return () => lenses.delete(draw);
}
// The canvases that lie under this text on the preview, lowest first: the main one, and those of pictures between text rows.
export const picturesUnder = (element) => !base?.isConnected ? [] : [base, ...[...element.parentElement?.querySelectorAll(':scope > .picture-cover') ?? []]
  .filter((cover) => Number(cover.style.zIndex) < Number(element.style.zIndex)).sort((a, b) => a.style.zIndex - b.style.zIndex)];

// Draws the pictures around the middle of the lens, which is where this context starts. `x` and `y` say which part of the picture
// that is, `wide` and `high` how large the whole picture is here. The picture stays upright when the lens turns.
export function paintLens(context, pictures, { d, unit, x, y, wide, high, zoom, angle }) {
  context.save();
  context.save();
  context.scale(unit, unit);
  const shape = new Path2D(d);
  context.clip(shape);
  context.restore();
  context.rotate(-angle);
  context.scale(zoom, zoom);
  context.imageSmoothingQuality = 'high';
  for (const picture of pictures) if (picture.width) context.drawImage(picture, -x * wide, -y * high, wide, high);
  context.restore();
}
