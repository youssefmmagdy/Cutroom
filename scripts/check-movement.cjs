// Measures every transition, animation and loop in the hidden app, for test/movement.test.cjs:
// node scripts/look.cjs scripts/check-movement.cjs seconds=170 out=<file.json>
const fs = require('node:fs');
const path = require('node:path');

// Runs in the window, so it can use nothing from here.
async function measure(sources) {
  const { transitionPainters } = await import('./picture-transitions.js');
  const { moreTransitions } = await import('./transition-library.js');
  const { moreLoops, moreMotions } = await import('./clip-movement.js');
  const { clipLoops, clipMotions } = await import('./preset-library.js');
  const { createPainter } = await import('./picture-painter.js');
  const { defaultTransform } = await import('./project-model.js');
  const canvas = (width, height, read = false) => Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: read });
  const photos = await Promise.all(sources.map((source) => createImageBitmap(new Blob([Uint8Array.from(atob(source), (letter) => letter.charCodeAt(0))]))));
  const fitted = (photo, width, height) => {
    const context = canvas(width, height);
    const factor = Math.max(width / photo.width, height / photo.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(photo, (width - photo.width * factor) / 2, (height - photo.height * factor) / 2, photo.width * factor, photo.height * factor);
    return context.canvas;
  };
  // Pictures are read from a canvas of their own: one that is read often is drawn slowly.
  const readers = new Map();
  const pixels = (source, width, height) => {
    const key = `${width}x${height}`;
    if (!readers.has(key)) readers.set(key, canvas(width, height, true));
    const reader = readers.get(key);
    reader.globalCompositeOperation = 'copy';
    reader.drawImage(source, 0, 0, width, height);
    return reader.getImageData(0, 0, width, height).data;
  };
  // Half as large step by step, so that every size ends in the same small picture.
  const steps = new Map();
  const small = (source) => {
    let picture = source;
    while (picture.width > 200) {
      const key = picture.width / 2;
      if (!steps.has(key)) steps.set(key, canvas(key, picture.height / 2));
      const step = steps.get(key);
      step.globalCompositeOperation = 'copy';
      step.drawImage(picture, 0, 0, key, picture.height / 2);
      picture = step.canvas;
    }
    return pixels(picture, 54, 96);
  };
  const apart = (a, b) => { let sum = 0; for (let index = 0; index < a.length; index++) sum += Math.abs(a[index] - b[index]); return sum / a.length; };
  const most = (a, b) => { let top = 0; for (let index = 0; index < a.length; index++) top = Math.max(top, Math.abs(a[index] - b[index])); return top; };
  const lowest = (data) => { let low = 255; for (let index = 3; index < data.length; index += 4) low = Math.min(low, data[index]); return low; };
  // The two that look most alike, by the moment that tells them apart best.
  const closest = (seen) => {
    const ids = Object.keys(seen);
    return ids.flatMap((id, index) => ids.slice(index + 1).map((other) => [Math.max(...seen[id].map((picture, moment) => apart(picture, seen[other][moment]))), id, other])).sort(([a], [b]) => a - b).slice(0, 12);
  };
  const breathe = () => new Promise((done) => { setTimeout(done); });
  const result = { took: {} };
  const began = performance.now();
  const passed = (name) => { result.took[name] = Math.round((performance.now() - began) / 1000); };

  // Transitions, on an upright picture.
  {
    const base = photos.map((photo) => fitted(photo, 540, 960));
    const enlarged = (width, height) => base.map((picture) => { const context = canvas(width, height); context.imageSmoothingQuality = 'high'; context.drawImage(picture, 0, 0, width, height); return context.canvas; });
    const sizes = { usual: base, full: enlarged(1080, 1920), large: enlarged(2160, 3840) };
    const targets = {};
    const draw = (id, size, at) => {
      const [from, to] = sizes[size];
      const context = targets[size] ??= canvas(from.width, from.height);
      context.reset();
      transitionPainters[id](context, from, to, at, from.width, from.height);
      return context.canvas;
    };
    const [first, second] = base.map((picture) => pixels(picture, 540, 960).slice());
    const seen = {};
    const looks = {};
    const ids = Object.keys(transitionPainters);
    for (const id of ids) {
      const read = (at) => pixels(draw(id, 'usual', at), 540, 960);
      const look = looks[id] = { fresh: Object.hasOwn(moreTransitions, id), start: most(read(0), first), end: most(read(1), second) };
      look.solid = Math.min(...[0.1, 0.5, 0.9].map((at) => lowest(read(at))));
      const once = read(0.35).slice();
      look.again = most(read(0.35), once);
      look.size = apart(small(draw(id, 'full', 0.35)), small(draw(id, 'large', 0.35)));
      seen[id] = [0.28, 0.5, 0.72].map((at) => small(draw(id, 'usual', at)).slice());
      await breathe();
    }
    passed('looks');
    // One after another in the same minute, so that other work of the computer slows all of them alike.
    const time = (id) => {
      const from = performance.now();
      for (const at of [0.3, 0.4, 0.5, 0.6]) draw(id, 'full', at);
      pixels(targets.full.canvas, 1, 1);
      return (performance.now() - from) / 4;
    };
    for (let round = 0; round < 3; round++) for (const id of ids) looks[id].time = Math.min(looks[id].time ?? Infinity, time(id));
    passed('times');
    result.transitions = { looks, closest: closest(seen) };
  }

  // Animations and loops of a clip, on an upright and a wide video.
  const kits = [[540, 960, 0], [960, 540, 1]].map(([width, height, index]) => {
    const context = canvas(width, height);
    return { width, height, context, paint: createPainter(context.canvas, { smoothing: 'medium' }), picture: fitted(photos[index], 1280, 720) };
  });
  const track = { id: 'v', kind: 'video' };
  const paint = ({ width, height, context, paint: draw, picture }, extra, time) => {
    const clip = { id: 'c', assetId: 'a', in: 0, out: 6, transform: { ...defaultTransform, scale: 0.96 }, ...extra };
    draw({ assets: new Map([['a', { id: 'a', kind: 'image', width: 1280, height: 720 }]]), width, height, position: time, visible: [{ track, clip, start: 0, end: 6 }], background: '#39424f',
      pictureOf: () => ({ image: picture, width: 1280, height: 720 }), sourceTime: () => 0 });
    return context.canvas;
  };
  const shapes = kits.map(({ width, height }) => [width / 5, height / 5]);
  const seenBy = (extra, time) => kits.map((kit, index) => pixels(paint(kit, extra, time), ...shapes[index]).slice());
  const still = seenBy({}, 2);
  const nothing = seenBy({ transform: { ...defaultTransform, opacity: 0 } }, 2);
  const both = (compare, a, b) => Math.max(...a.map((picture, index) => compare(picture, b[index])));
  for (const [list, table, more, extra, moments] of [
    ['animations', clipMotions, moreMotions, (kind) => ({ motionIn: { kind, duration: 1 }, motionOut: { kind, duration: 1 } }), [0.2, 0.45, 0.7]],
    ['loops', clipLoops, moreLoops, (kind) => ({ motionLoop: { kind, duration: 6 } }), [0.5, 1.6, 3.2, 4.7]]]) {
    const seen = {};
    const looks = {};
    for (const kind of Object.keys(table).filter((name) => name !== 'none')) {
      const clip = extra(kind);
      const pictures = moments.map((at) => seenBy(clip, at));
      seen[kind] = pictures.map(([, wide]) => wide);
      looks[kind] = { fresh: Object.hasOwn(more, kind), again: both(most, seenBy(clip, moments[1]), pictures[1]), moves: Math.max(...pictures.map((picture) => both(apart, picture, still))) };
      if (list === 'animations') {
        looks[kind].rest = both(most, seenBy(clip, 3), still);
        looks[kind].seen = both(apart, seenBy(clip, 0.7), nothing);
        // What comes in and goes out the same way is the same picture as far from both ends.
        looks[kind].back = both(apart, seenBy(clip, 5.5), seenBy(clip, 0.5));
      }
      await breathe();
    }
    passed(list);
    result[list] = { looks, closest: closest(seen) };
  }
  return result;
}

module.exports = async ({ js, options, root }) => {
  const sources = ['surf.jpg', 'headland.jpg'].map((name) => fs.readFileSync(path.join(root, 'assets/sample', name)).toString('base64'));
  fs.writeFileSync(options.out, JSON.stringify(await js(`return (${measure})(${JSON.stringify(sources)})`)));
};
