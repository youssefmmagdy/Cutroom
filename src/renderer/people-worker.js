// Tells people from what is behind them in single pictures. A few of these take turns, so the graphics chip never waits.
const side = 256;
let segmenter;

// How much each point of a 256 by 256 picture belongs to a person, from 0 to 255, and the box around it. Small stray spots are left out.
function personIn(canvas) {
  const result = segmenter.segment(canvas);
  const behind = result.confidenceMasks[0].getAsFloat32Array();
  const mask = Uint8Array.from(behind, (value) => Math.round(255 * (1 - value)));
  result.close();
  const seen = new Uint8Array(mask.length);
  const spots = [];
  const stack = [];
  for (let first = 0; first < mask.length; first++) {
    if (seen[first] || mask[first] < 100) continue;
    const spot = [];
    stack.push(first);
    seen[first] = 1;
    while (stack.length) {
      const at = stack.pop();
      spot.push(at);
      const x = at % side;
      for (const near of [x ? at - 1 : -1, x < side - 1 ? at + 1 : -1, at - side, at + side]) {
        if (near < 0 || near >= mask.length || seen[near] || mask[near] < 100) continue;
        seen[near] = 1;
        stack.push(near);
      }
    }
    spots.push(spot);
  }
  const largest = Math.max(0, ...spots.map((spot) => spot.length));
  let box;
  for (const spot of spots) for (const at of spot) {
    if (spot.length < largest * 0.04) { mask[at] = 0; continue; }
    const [x, y] = [at % side, Math.floor(at / side)];
    box ??= [x, y, x, y];
    box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
  }
  return { mask, box: largest > 60 && [box[0] / side, box[1] / side, (box[2] + 1) / side, (box[3] + 1) / side] };
}

let whole;
const small = new OffscreenCanvas(side, side).getContext('2d', { alpha: false, willReadFrequently: true });
small.imageSmoothingQuality = 'high';

const actions = {
  async start({ folder }) {
    const { FilesetResolver, ImageSegmenter } = await import('./vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(folder);
    const make = (delegate) => ImageSegmenter.createFromOptions(files, { runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false,
      baseOptions: { modelAssetPath: `${folder}/selfie_multiclass_256x256.tflite`, delegate } });
    // The graphics chip is much faster. Without a usable one the processor does the work.
    segmenter = await make('GPU').catch(() => make('CPU'));
    return [{}];
  },
  look({ pixels, width, height }) {
    if (whole?.canvas.width !== width || whole.canvas.height !== height) whole = new OffscreenCanvas(width, height).getContext('2d', { alpha: false, willReadFrequently: true });
    whole.putImageData(new ImageData(pixels, width, height), 0, 0);
    small.drawImage(whole.canvas, 0, 0, side, side);
    const wide = personIn(small.canvas);
    const colors = small.getImageData(0, 0, side, side).data;
    // A second, closer look at the person alone gives a finer edge.
    let near;
    let box;
    if (wide.box) {
      const [left, top, right, bottom] = wide.box;
      const [w, h] = [right - left, bottom - top];
      box = [Math.max(0, left - w * 0.12), Math.max(0, top - h * 0.12), Math.min(1, right + w * 0.12), Math.min(1, bottom + h * 0.12)];
      if ((box[2] - box[0]) * (box[3] - box[1]) < 0.85) {
        small.drawImage(whole.canvas, box[0] * width, box[1] * height, (box[2] - box[0]) * width, (box[3] - box[1]) * height, 0, 0, side, side);
        near = personIn(small.canvas).mask;
      }
    }
    return [{ pixels, wide: wide.mask, near, box, found: Boolean(wide.box), colors }, [pixels.buffer, wide.mask.buffer, colors.buffer, ...(near ? [near.buffer] : [])]];
  }
};

onmessage = async ({ data }) => {
  try {
    const [result, moved = []] = await actions[data.action](data);
    postMessage({ id: data.id, result }, moved);
  } catch (error) { postMessage({ id: data.id, error: error.message }); }
};
