// The pictures under the looks on the cards of the library: the sea, or a frame of the person's own video.
// While a card plays, the sea moves. Its loops come from sea-pictures.cjs, each as one picture with all its frames in rows.
const loop = { across: 8, down: 6, width: 336, height: 210, rate: 15 };
const frames = loop.across * loop.down;
const choiceKey = 'card-pictures';
const photoNames = ['headland', 'surf', 'basalt'];
// A minute after the last card with a moving sea, its frames leave the memory.
const keptFor = 60000;

const sheet = (width, height, options) => Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', options);
async function load(name) {
  const image = new Image();
  image.src = `/sea/${name}.jpg`;
  await image.decode();
  return image;
}

export function createCardPictures({ width, height, sample }) {
  const photos = new Map();
  const loops = new Map();
  let choice = 'sea';
  let own;
  let leaving;
  let ready;
  try { if (localStorage.getItem(choiceKey) === 'mine') choice = 'mine'; } catch {}

  // Cuts a picture to the shape of a card.
  function fitted(source, from, options) {
    const context = sheet(width, height, options);
    const [w, h] = [source.naturalWidth || source.width, source.naturalHeight || source.height];
    const factor = Math.max(width / w, height / h);
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, (width - w * factor) / 2, (height - h * factor) * from, w * factor, h * factor);
    return context;
  }

  // The photos are as dark as the evening they show. They get the light and colors of the loops, or a card would change when it starts.
  function brightened(source) {
    const read = fitted(source, 0.5, { willReadFrequently: true });
    const picture = read.getImageData(0, 0, width, height);
    const { data } = picture;
    const light = Array.from({ length: 256 }, (_, value) => 255 * (value / 255) ** 0.8);
    for (let at = 0; at < data.length; at += 4) {
      const [r, g, b] = [light[data[at]], light[data[at + 1]], light[data[at + 2]]];
      const grey = 0.299 * r + 0.587 * g + 0.114 * b;
      for (const [index, value] of [r, g, b].entries()) data[at + index] = grey + (value - grey) * 1.15;
    }
    read.putImageData(picture, 0, 0);
    // A canvas that is read stays with the processor. The looks are drawn faster from one that does not.
    return fitted(read.canvas, 0).canvas;
  }

  // Before the first card is drawn. A photo that is missing leaves its cards dark, and the names still work.
  function prepare() {
    clearTimeout(leaving);
    const frame = sample();
    // Faces are in the upper part.
    own = frame && fitted(frame, 0.4).canvas;
    ready ??= Promise.all(photoNames.map(async (name) => photos.set(name, await load(name).then(brightened, () => sheet(width, height).canvas))));
    return ready;
  }

  // Reads the frames of a loop, once. Until they are there the photo stands still.
  function warm(...names) {
    if (choice === 'mine') return;
    clearTimeout(leaving);
    for (const name of names) {
      if (loops.has(name)) continue;
      const entry = { canvas: sheet(loop.width, loop.height).canvas };
      loops.set(name, entry);
      load(`${name}-loop`).then(createImageBitmap).then((all) => { if (loops.get(name) === entry) entry.all = all; else all.close(); }).catch(() => { loops.delete(name); });
    }
  }
  function letGo() {
    clearTimeout(leaving);
    leaving = setTimeout(() => { for (const { all } of loops.values()) all?.close(); loops.clear(); }, keptFor);
  }

  // The moment between two frames is a mix of both, so 15 frames a second look smooth.
  function moving(name, seconds) {
    const { canvas, all, shown } = loops.get(name) ?? {};
    if (!all) return null;
    const at = seconds * loop.rate % frames;
    if (shown === at) return canvas;
    const context = canvas.getContext('2d');
    const first = Math.floor(at);
    for (const [frame, share] of [[first, 1], [(first + 1) % frames, at - first]]) {
      context.globalAlpha = share;
      context.drawImage(all, frame % loop.across * loop.width, Math.floor(frame / loop.across) * loop.height, loop.width, loop.height, 0, 0, loop.width, loop.height);
    }
    loops.get(name).shown = at;
    return canvas;
  }

  // `seconds` is the time of the sea, or nothing for the photo. The person's own frame takes the place of the first picture.
  function picture(name, seconds, first = true) {
    const image = choice === 'mine' && first && own || choice === 'sea' && seconds !== undefined && moving(name, seconds) || photos.get(name);
    return image && { image, width: image.width, height: image.height };
  }

  return {
    prepare, warm, letGo, picture,
    get choice() { return choice; },
    choose(value) {
      choice = value;
      try { localStorage.setItem(choiceKey, value); } catch {}
    }
  };
}
