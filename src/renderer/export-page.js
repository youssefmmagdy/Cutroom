// Draws a project frame by frame in a window nobody sees, and encodes it on the graphics chip.
import { createPainter } from './picture-painter.js';
import { readCube } from './color-grade.js';
import { faceReach, loadFaces, loadLut, useFaces, useLuts } from './picture-chip.js';
import { captionPlacement, normalizeCaptionAppearance, projectCaptionAppearance, textKey, textMotion, textState } from './caption-styles.js';
import { keyTimes, textAt } from './keyframes.js';
import { createComposer } from './text-pieces.js';
import { drawnPart, hasWords, shapeParts, wholeShape } from './shape-items.js';
import { createShapePainter, readsRight, shapeBox, wordLook, wordSize } from './shape-layer.js';
import { barColor } from './text-layer.js';
import { drawnCaption } from './caption-second.js';
import { fitted, motionFilter, needsBox } from './text-moves.js';
import { createMovies } from './moving-pictures.js';
import { drawReview } from './review-copy.js';
import { clipSpeed, followShift, speedAt, evaluate, isFrozen, isLayerKind, isMoving, layerZoom, pictureGeometry, pictureGroups, shownCaptions, sourceAt, transformAt, transitionKinds, drawnTransitions } from './project-model.js';

const even = (number) => Math.max(2, Math.round(number / 2) * 2);
// Large enough to stay sharp while zoomed in, small enough to move through memory quickly.
const largestDecode = (width, height) => Math.max(2560, 1.5 * Math.max(width, height));

async function check(response) {
  if (!response.ok) throw new Error(await response.text() || 'The export stopped.');
  return response;
}

// Reads whole raw frames, one after another, from a decoder running outside this page.
async function frameReader(url, bytes, controller) {
  const reader = (await check(await fetch(url, { signal: controller.signal }))).body.getReader();
  let rest;
  return async () => {
    const frame = new Uint8Array(bytes);
    let filled = 0;
    while (filled < bytes) {
      if (!rest) {
        const { done, value } = await reader.read();
        if (done) return null;
        rest = value;
      }
      const size = Math.min(bytes - filled, rest.length);
      frame.set(rest.subarray(0, size), filled);
      filled += size;
      rest = size < rest.length ? rest.subarray(size) : null;
    }
    return frame;
  };
}

useLuts(async (key) => readCube(await (await check(await fetch(`lut/${key}`))).text()));
useFaces(async (key) => (await check(await fetch(`faces/${key}`))).arrayBuffer());
// Every LUT and every face is there before the first frame is drawn.
const prepare = ({ project }) => Promise.all(project.tracks.flatMap(({ clips, hidden }) => hidden ? [] : clips.filter(({ off }) => !off).flatMap(({ grade, face }) => [...(grade?.lut ? [loadLut(grade.lut.key)] : []), ...(face ? [loadFaces(face.key).then(() => { if (!faceReach(face.key)) throw new Error('The faces of a clip could not be loaded. Open the Face tab of the clip and set it again.'); })] : [])])));

// A `clear` scene has nothing behind its pictures.
// The box around the words, measured from the middle of what moves.
const fromMiddle = ({ area: { x0, y0, x1, y1 }, size }) => ({ x0: x0 - size.width / 2, y0: y0 - size.height / 2, x1: x1 - size.width / 2, y1: y1 - size.height / 2 });

function createScene({ job, project, assetList, fps, width, height }, clear = false) {
  const assets = new Map(assetList.map((asset) => [asset.id, asset]));
  const { visuals, titles } = evaluate(project);
  const [canvasWidth, canvasHeight] = [project.width, project.height];
  const transitions = drawnTransitions(project, assets);
  const defaults = projectCaptionAppearance(project);
  const texts = [...titles.map((title) => ({ item: title, appearance: normalizeCaptionAppearance(title.appearance) })),
    ...shownCaptions(project).map((cue) => { const appearance = cue.appearance ? normalizeCaptionAppearance(cue.appearance) : defaults; return { item: drawnCaption(cue, appearance, project.captionShow), appearance }; })];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const paint = createPainter(canvas, { smoothing: 'high', clear });
  const context = canvas.getContext('2d', { alpha: clear });
  const compose = createComposer();
  const paintShape = createShapePainter(width, height);
  // What a magnifier enlarges: the pictures under it, without the texts.
  const plain = texts.some(({ item }) => item.shape?.kind === 'magnifier') ? Object.assign(document.createElement('canvas'), { width, height }).getContext('2d') : undefined;
  let cover;
  let paintCover;
  const pictures = new Map();
  const openMovie = createMovies((id) => fetch(`render/${job}/image/${id}`).then(check).then((response) => response.arrayBuffer()));
  const drawings = new Map();
  // Floating point must not push a frame just before a cut that lands exactly on it.
  const timeAt = (frame) => frame / fps + 0.000001;

  function at(position) {
    const transition = transitions.filter(({ start, end }) => position >= start && position < end);
    const crossing = transition.filter(({ kind }) => transitionKinds[kind].overlap);
    const visible = visuals.filter((entry) => position >= entry.start && position < entry.end);
    const shown = visible.filter(({ track }) => !isLayerKind(track.kind) && !crossing.some(({ left }) => left.track.id === track.id));
    return { transition, visible, shown: [...shown, ...crossing.flatMap(({ left, right }) => [left, right])] };
  }

  // How long each picture is on screen, counting the extra footage that a transition borrows.
  function span(entry) {
    let { start, end } = entry;
    for (const edit of transitions) {
      if (!transitionKinds[edit.kind].overlap) continue;
      if (edit.left.clip.id === entry.clip.id) end = Math.max(end, edit.end);
      if (edit.right.clip.id === entry.clip.id) start = Math.min(start, edit.start);
    }
    return { start, end };
  }

  function decodeSize(entry, asset) {
    const zooms = visuals.filter(({ track, clip, start, end }) => track.kind === 'effect' && layerZoom(clip) && start < entry.end && end > entry.start);
    const closest = zooms.reduce((most, { clip }) => Math.max(most, layerZoom(clip).from, layerZoom(clip).to), 1);
    // The largest the picture gets: at its keyframes, and between them, where a curve can go past both.
    const { clip } = entry;
    const moments = clip.keys ? [...keyTimes(clip), ...Array.from({ length: 61 }, (_, step) => clip.in + (clip.out - clip.in) * step / 60)] : [clip.in];
    const largest = Math.max(...moments.map((moment) => { const g = pictureGeometry(transformAt(clip, moment), asset.width, asset.height, width, height); return Math.max(g.w / g.cw, g.h / g.ch); }));
    const factor = Math.min(1, closest * largest, largestDecode(width, height) / Math.max(asset.width, asset.height));
    return [even(asset.width * factor), even(asset.height * factor)];
  }

  function open(entry, frame) {
    const { clip } = entry;
    const asset = assets.get(clip.assetId);
    const controller = new AbortController();
    const picture = { controller, last: -1 };
    pictures.set(clip.id, picture);
    if (isMoving(clip, asset)) picture.movie = openMovie(asset.id);
    else if (asset.kind === 'image') {
      picture.ready = fetch(`render/${job}/image/${asset.id}`, { signal: controller.signal }).then(check).then((response) => response.blob())
        .then((blob) => createImageBitmap(blob)).then((image) => { picture.current = { image, width: image.width, height: image.height }; });
    } else {
      const [w, h] = decodeSize(entry, asset);
      const frozen = isFrozen(clip);
      const { start, end } = span(entry);
      picture.first = Math.max(frame, Math.ceil(start * fps - 0.00001));
      // A transition may ask for moments before the source begins. Its first frame stands still until then.
      if (!frozen) picture.first += Math.max(0, Math.ceil(-sourceAt(entry, picture.first / fps) / speedAt(clip, 0) * fps - 0.00001));
      const count = frozen ? 1 : Math.max(1, Math.ceil(end * fps - 0.00001) - picture.first);
      const format = asset.transparent ? 'RGBA' : 'NV12';
      const query = new URLSearchParams({ asset: asset.id, w, h, count, fps, speed: clipSpeed(clip), ...(clip.curve && { curve: JSON.stringify(clip.curve) }), format,
        time: frozen ? clip.freeze : Math.max(0, sourceAt(entry, picture.first / fps)) });
      const next = frameReader(`render/${job}/video?${query}`, format === 'NV12' ? w * h * 1.5 : w * h * 4, controller);
      picture.advance = async () => {
        const data = await (await next)();
        // A source can end a frame early; keep showing its last one.
        if (!data) return;
        const image = new VideoFrame(data, { format, codedWidth: w, codedHeight: h, timestamp: 0,
          ...(format === 'NV12' && { colorSpace: { matrix: 'bt709', primaries: 'bt709', transfer: 'bt709', fullRange: false } }) });
        picture.current?.image.close();
        picture.current = { image, width: w, height: h };
      };
      picture.frozen = frozen;
      next.catch(() => {});
    }
    picture.ready?.catch(() => {});
    return picture;
  }

  function release(id) {
    const picture = pictures.get(id);
    pictures.delete(id);
    picture.controller.abort();
    if (picture.movie) picture.movie.release();
    else picture.current?.image.close();
  }

  async function load(entry, frame) {
    const picture = pictures.get(entry.clip.id) ?? open(entry, frame);
    if (picture.movie) { picture.current = await picture.movie.show(entry.clip, entry.clip.freeze ?? sourceAt(entry, timeAt(frame))); return; }
    if (picture.ready) { await picture.ready; return; }
    const target = picture.frozen ? 0 : Math.max(0, frame - picture.first);
    while (picture.last < target) { await picture.advance(); picture.last++; }
    if (!picture.current) throw new Error(`${assets.get(entry.clip.assetId).name} could not be read.`);
  }

  // A text that grows is drawn at its largest size, so it stays sharp.
  const detailOf = ({ keys }, { layout }) => keys?.scale ? Math.max(1, Math.min(4, 7680 / Math.max(width, height), Math.max(...keys.scale.map(({ value }) => value)) / layout.scale)) : 1;

  function drawing(text, index, state) {
    const key = `${index}:${textKey(state)}`;
    if (!drawings.has(key)) {
      const { item, appearance } = text;
      const detail = detailOf(item, appearance);
      const work = fetch(`render/${job}/text`, { method: 'POST', body: JSON.stringify({ width: Math.round(width * detail), height: Math.round(height * detail), item, appearance: item.shape ? wordLook(appearance) : textAt({ ...item, appearance }, 0).appearance, state }) }).then(check)
        .then(async (response) => {
          const box = JSON.parse(response.headers.get('x-text-box') || 'null');
          return box && { ...box, detail, image: await createImageBitmap(await response.blob()) };
        });
      work.catch(() => {});
      drawings.set(key, work);
    }
    return drawings.get(key);
  }

  // Asks for the text of the next moments early, so frames rarely wait for it.
  function visibleTexts(position) {
    return texts.flatMap((text, index) => {
      const { item, appearance } = text;
      if (position < item.start || position >= item.end) return [];
      const state = textState(item, appearance, position - item.start);
      // A shape is drawn here. Only its words come from the page of the texts.
      if (item.shape) return [{ state, index, drawing: hasWords(item.shape) && (item.text.trim() || item.shape.kind === 'step') ? drawing(text, index, state) : undefined }];
      return state.shown || state.other ? [{ state, index, drawing: drawing(text, index, state) }] : [];
    });
  }

  async function draw(frame) {
    const position = timeAt(frame);
    const { transition, visible, shown } = at(position);
    const ahead = at(position + 1.2);
    for (const entry of ahead.shown) if (!pictures.has(entry.clip.id)) open(entry, Math.max(frame, Math.ceil(span(entry).start * fps - 0.00001)));
    visibleTexts(position + 0.6);
    await Promise.all(shown.map((entry) => load(entry, frame)));
    const scene = { backdrop: visible, position, transition, assets, width: canvasWidth, height: canvasHeight, background: project.background,
      pictureOf: ({ clip }) => pictures.get(clip.id)?.current, sourceTime: (entry) => sourceAt(entry, position) };
    const words = visibleTexts(position);
    const [lowest, ...higher] = pictureGroups(visible, words.flatMap(({ index }) => texts[index].item.row === undefined ? [] : [texts[index].item]));
    paint({ ...scene, visible: lowest.visible });
    context.resetTransform();
    plain?.drawImage(canvas, 0, 0);
    // Pictures above a text row go over that text.
    function coverUntil(row) {
      while (higher.length && higher[0].row > row) {
        if (!cover) {
          cover = document.createElement('canvas');
          Object.assign(cover, { width, height });
          paintCover = createPainter(cover, { smoothing: 'high', clear: true });
        }
        paintCover({ ...scene, visible: higher.shift().visible });
        context.drawImage(cover, 0, 0);
        plain?.drawImage(cover, 0, 0);
      }
    }
    for (const { state, drawing, index } of words) {
      coverUntil(texts[index].item.row ?? -1);
      const box = await drawing;
      const { item, appearance } = texts[index];
      if (!box && !item.shape) continue;
      const motion = textMotion(state);
      const shift = followShift(item.follow, position, { width: canvasWidth, height: canvasHeight, assets }, visible);
      const drawnLean = (appearance.layout.angle ?? 0) * Math.PI / 180;
      const { move } = textAt({ ...item, appearance }, position - item.start);
      const lean = move ? move.angle * Math.PI / 180 : drawnLean;
      const grow = move?.grow ?? 1;
      const unit = appearance.layout.scale / 100 * Math.min(width, height) / 100;
      const em = item.shape ? wordSize(appearance) * unit : box.em / box.detail;
      // Keyframes turn and enlarge a text around the point that holds its place, its own movements around its middle.
      const { horizontal, left, right } = captionPlacement(appearance.layout);
      const holdX = item.shape ? appearance.layout.x * width / 100 : { left, center: (left + 100 - right) / 2, right: 100 - right }[horizontal] * width / 100;
      const holdY = appearance.layout.y * height / 100;
      const [offX, offY] = item.shape ? [0, 0] : [box.centerX / box.detail - holdX, box.centerY / box.detail - holdY];
      const [middleX, middleY] = [offX * Math.cos(drawnLean) + offY * Math.sin(drawnLean), offY * Math.cos(drawnLean) - offX * Math.sin(drawnLean)];
      context.save();
      context.globalAlpha = motion.opacity * (move?.opacity ?? 1);
      context.imageSmoothingQuality = 'high';
      const filter = motionFilter(item.shape ? { blur: motion.blur } : motion, em * grow, 'px');
      if (filter) context.filter = filter;
      context.translate(holdX + (shift.x + (move?.x ?? 0)) * width, holdY + (shift.y + (move?.y ?? 0)) * height);
      context.rotate(lean);
      context.scale(grow, grow);
      context.translate(middleX, middleY);
      context.scale(shift.scale, shift.scale);
      context.rotate(-lean);
      const [w, h] = (item.shape && box?.ink || [0, 0]).map((size) => size / box?.detail / unit || 0);
      const drawn = item.shape && shapeParts(item.shape, drawnPart(wholeShape(item.shape), position - item.start, item.end - item.start),
        { words: { w, h }, em: wordSize(appearance), rightward: readsRight(item.text), scale: appearance.layout.scale / 100 });
      const cut = needsBox(motion) && (item.shape ? fitted(motion, shapeBox(drawn.bounds, wordSize(appearance))) : box.area && fitted(motion, fromMiddle(box)));
      // The bar stays where it is while the text moves.
      if (cut?.bar) {
        const [left, top, until, bottom] = cut.bar.map((value) => value * em);
        context.save();
        context.globalAlpha = move?.opacity ?? appearance.opacity ?? 1;
        context.filter = 'none';
        context.rotate(lean);
        context.fillStyle = barColor(appearance);
        context.fillRect(left, top, until - left, bottom - top);
        context.restore();
      }
      context.translate(motion.x * em, motion.y * em);
      context.rotate(lean);
      if (cut?.pivot) context.translate(cut.pivot[0] * em, cut.pivot[1] * em);
      context.rotate(motion.angle);
      if (motion.skew) context.transform(1, 0, motion.skew, 1, 0, 0);
      context.scale(motion.scale * motion.wide, motion.scale * (motion.high ?? 1));
      if (cut?.pivot) context.translate(-cut.pivot[0] * em, -cut.pivot[1] * em);
      if (cut) context.translate(cut.right * em, cut.down * em);
      if (cut?.clip) {
        context.beginPath();
        for (const [left, top] of cut.clip) context.lineTo(left * em, top * em);
        context.clip();
      }
      if (item.shape) {
        const alpha = context.globalAlpha * (item.keys?.opacity ? 1 : appearance.opacity ?? 1);
        context.globalAlpha = 1;
        context.filter = 'none';
        paintShape(context, drawn, { unit, em: wordSize(appearance) * unit, appearance, alpha, blur: motion.blur * em * grow, under: plain?.canvas });
        if (box && drawn.words) {
          context.globalAlpha = alpha * drawn.words;
          if (motion.blur) context.filter = `blur(${motion.blur * em * grow}px)`;
          context.rotate(-drawnLean);
          context.scale(1 / box.detail, 1 / box.detail);
          context.drawImage(box.image, box.x - box.centerX, box.y - box.centerY);
        }
      } else if (box.pieces) {
        // Letters, words or lines that move on their own.
        const { canvas: parts, x, y } = compose(box, appearance, state);
        context.globalAlpha *= item.keys?.opacity ? 1 : box.opacity;
        context.scale(1 / box.detail, 1 / box.detail);
        context.drawImage(parts, x, y);
      } else {
        context.rotate(-drawnLean);
        context.scale(1 / box.detail, 1 / box.detail);
        context.drawImage(box.image, box.x - box.centerX, box.y - box.centerY);
      }
      context.restore();
    }
    coverUntil(-1);
    const keep = new Set([...shown, ...ahead.shown].map(({ clip }) => clip.id));
    for (const id of pictures.keys()) if (!keep.has(id)) release(id);
    return canvas;
  }

  return { draw, close() { for (const id of [...pictures.keys()]) release(id); } };
}

async function encoderSettings(width, height, fps, bitrate) {
  for (const hardwareAcceleration of ['prefer-hardware', 'no-preference', 'prefer-software']) {
    for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.42e034', 'avc1.42e02a']) {
      const config = { codec, width, height, framerate: fps, bitrate, bitrateMode: 'variable', hardwareAcceleration, latencyMode: 'quality', avc: { format: 'annexb' } };
      const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({}));
      if (supported) return config;
    }
  }
  throw new Error('This computer cannot encode video at this size. Try 1080p.');
}

window.renderVideo = async (settings) => {
  await prepare(settings);
  const { job, fps, width, height, first, last, bitrate, review } = settings;
  const scene = createScene(settings);
  let failure;
  let waiting = [];
  let bytes = 0;
  let sending = Promise.resolve();
  function send(frame) {
    // Plain bytes: the app cannot always read a Blob that a hidden page sends.
    const body = new Uint8Array(bytes);
    let filled = 0;
    for (const part of waiting) { body.set(part, filled); filled += part.length; }
    waiting = [];
    bytes = 0;
    sending = sending.then(() => fetch(`render/${job}/out?frame=${frame}`, { method: 'POST', body })).then(check);
    sending.catch((error) => { failure ??= error; });
  }
  const encoder = new VideoEncoder({
    output(chunk) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      waiting.push(data);
      bytes += data.length;
    },
    error(error) { failure ??= error; }
  });
  try {
    encoder.configure(await encoderSettings(width, height, fps, bitrate));
    for (let frame = first; frame < last; frame++) {
      const canvas = await scene.draw(frame);
      if (failure) throw failure;
      if (review) drawReview(canvas.getContext('2d'), review, frame, fps);
      const image = new VideoFrame(canvas, { timestamp: Math.round((frame - first) * 1e6 / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(image, { keyFrame: (frame - first) % (fps * 2) === 0 });
      image.close();
      while (encoder.encodeQueueSize > 4 && !failure) await new Promise((resolve) => encoder.addEventListener('dequeue', resolve, { once: true }));
      if (bytes > 1_000_000 || frame % 15 === 0) send(frame);
    }
    await encoder.flush();
    send(last);
    await sending;
    if (failure) throw failure;
  } finally {
    scene.close();
    if (encoder.state !== 'closed') encoder.close();
  }
};

// Gives clear points beside a picture the color of its edge. Without that the edge gets darker when the picture is packed.
function spreadColor(pixels, width, height, reach = 16) {
  const run = (start, step, count) => {
    for (let at = start, left = 0, color = 0, n = 0; n < count; n++, at += step) {
      const pixel = pixels[at];
      if (pixel >>> 24) { color = pixel & 0xffffff; left = reach; } else if (left && !pixel) { pixels[at] = color; left--; } else if (pixel) left = 0;
    }
  };
  for (let y = 0; y < height; y++) { run(y * width, 1, width); run(y * width + width - 1, -1, width); }
  for (let x = 0; x < width; x++) { run(x, width, height); run((height - 1) * width + x, -width, height); }
}

// The pictures alone. They go out as plain pixels, because the encoder of this page knows nothing see-through.
// `solid` pictures have their background. They are for formats that FFmpeg makes from the untouched pixels.
window.renderClear = async (settings) => {
  await prepare(settings);
  const { job, first, last, width, height } = settings;
  const { solid } = settings;
  const scene = createScene(settings, !solid);
  // Reading a canvas again and again makes the page keep it outside the graphics chip, and everything slow. A frame is read without that.
  const pixelsOf = async (canvas) => {
    if (!solid) return canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const image = new VideoFrame(canvas, { timestamp: 0, alpha: 'discard' });
    const data = new Uint8Array(width * height * 4);
    try { await image.copyTo(data, { format: 'RGBA', layout: [{ offset: 0, stride: width * 4 }] }); } finally { image.close(); }
    return data;
  };
  let failure;
  let sending = Promise.resolve();
  try {
    for (let frame = first; frame < last; frame++) {
      const canvas = await scene.draw(frame);
      const data = await pixelsOf(canvas);
      if (!solid) spreadColor(new Uint32Array(data.buffer), width, height);
      await sending;
      if (failure) throw failure;
      sending = fetch(`render/${job}/out?frame=${frame + 1}`, { method: 'POST', body: data }).then(check);
      sending.catch((error) => { failure ??= error; });
    }
    await sending;
  } finally { scene.close(); }
};

window.renderPicture = async (settings) => {
  await prepare(settings);
  const scene = createScene(settings);
  try {
    const canvas = await scene.draw(settings.first);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, settings.type, settings.quality));
    const body = new Uint8Array(await blob.arrayBuffer());
    await check(await fetch(`render/${settings.job}/out?frame=0`, { method: 'POST', body }));
  } finally { scene.close(); }
};
