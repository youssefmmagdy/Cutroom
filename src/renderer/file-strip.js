// The pictures and the sound of a file, side by side over its length.
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function paintStrip(canvas, asset, art, [from, to]) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  const context = canvas.getContext('2d');
  const { strip: frames, peaks } = art ?? {};
  const pictures = frames?.image?.naturalWidth;
  if (pictures) {
    const { image, count } = frames;
    const wide = image.naturalWidth / count;
    const tile = canvas.height * wide / image.naturalHeight;
    for (let x = 0; x < canvas.width; x += tile) {
      const time = from + (x + tile / 2) / canvas.width * (to - from);
      context.drawImage(image, clamp(Math.floor(time / asset.duration * count), 0, count - 1) * wide, 0, wide, image.naturalHeight, x, 0, tile, canvas.height);
    }
  }
  if (!peaks?.length) return;
  // Under the frames the sound is a low band, alone it fills the strip.
  const tall = pictures ? canvas.height * 0.36 : canvas.height;
  if (pictures) { context.fillStyle = '#10140fb8'; context.fillRect(0, canvas.height - tall, canvas.width, tall); }
  const loudest = Math.max(1, peaks.reduce((most, value) => Math.max(most, value), 0));
  const perSecond = peaks.length / asset.duration;
  const bar = Math.max(2, Math.round(2 * devicePixelRatio));
  context.fillStyle = pictures ? '#c6e59b' : '#7bc5d1';
  for (let x = 0; x < canvas.width; x += bar) {
    const [first, last] = [x, x + bar].map((place) => (from + place / canvas.width * (to - from)) * perSecond);
    let value = 0;
    for (let index = Math.max(0, Math.floor(first)); index <= Math.min(peaks.length - 1, Math.floor(last)); index++) value = Math.max(value, peaks[index]);
    const scaled = value / loudest * tall * 0.86;
    const high = scaled > 0 ? Math.max(devicePixelRatio * 2, scaled) : devicePixelRatio;
    context.fillRect(x, canvas.height - tall / 2 - high / 2, bar - Math.max(1, devicePixelRatio / 2), high);
  }
}
