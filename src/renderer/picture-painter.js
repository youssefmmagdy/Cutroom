// Draws one moment of the timeline. The editor preview and the export both use this, so they always agree.
import { blurredBackgrounds, isNamedBackground } from './background-library.js';
import { paintBackground } from './background-painter.js';
import { colorFilterCss, svgFilter } from './canvas-filters.js';
import { jumpStrips, speckle, splitChannels } from './picture-effects.js';
import { effectPainters, movingEffects } from './effect-painters.js';
import { logColor } from './camera-logs.js';
import { developPicture, gradePicture, loadLut, touchFaces } from './picture-chip.js';
import { gradeWorks } from './color-tools.js';
import { transitionPainters } from './picture-transitions.js';
import { createRowTransitions } from './row-transitions.js';
import { fillMask } from './mask-draw.js';
import { paintedMask } from './mask-tools.js';
import { ontoQuad, perspective, pinnedQuad, pulledQuad, through, times, turnedBack } from './corners.js';
import { deviceRoom, drawDevice, screenPath } from './devices.js';
import { shade } from './picture-shader.js';
import { clipAt } from './keyframes.js';
import { pictureDrawn } from './magnifier.js';
import { moveLook } from './clip-looks.js';
import { blurSigma, chance, clipMotion, colorStages, followedMask, followShift, isLayerKind, masksAt, layerLook, mainTrackId, pictureGeometry, shutter, speedAt, transformAt, transitionKinds } from './project-model.js';

// Removes a green or blue screen: the more a point's screen color stands out from its other two, the clearer it gets.
// The green or blue light that the screen throws on the subject goes too.
function screenFilterUrl({ color, strength }) {
  return svgFilter(`screen ${color} ${strength}`, (node) => {
    const group = document.createDocumentFragment();
    const screen = color === 'green' ? 1 : 2;
    const others = [0, 1, 2].filter((channel) => channel !== screen);
    const force = 2 + 8 * strength;
    const matrix = (rows, result) => group.append(node('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', values: rows.map((row) => row.join(' ')).join(' '), result }));
    for (const [index, other] of others.entries()) {
      const unit = (channel) => [0, 1, 2, 3, 4].map((at) => Number(at === channel));
      matrix([unit(0), unit(1), unit(2), [0, 1, 2].map((at) => at === other ? force : at === screen ? -force : 0).concat(0, 1.4)], `keep${index}`);
      matrix([0, 1, 2].map((row) => row === screen ? unit(other) : [0, 0, 0, 0, 1]).concat([[0, 0, 0, 0, 1]]), `most${index}`);
    }
    group.append(node('feComposite', { in: 'keep0', in2: 'keep1', operator: 'over', result: 'keep' }),
      node('feBlend', { in: 'most0', in2: 'most1', mode: 'lighten', result: 'most' }),
      node('feBlend', { in: 'SourceGraphic', in2: 'most', mode: 'darken', result: 'clean' }),
      node('feComposite', { in: 'clean', in2: 'keep', operator: 'in', result: 'subject' }),
      node('feComposite', { in: 'subject', in2: 'SourceAlpha', operator: 'in' }));
    return group;
  });
}

// Darkens the edges of a w by h picture around 0, 0.
function darkEdges(context, w, h, strength) {
  context.scale(w / 2, h / 2);
  const edge = context.createRadialGradient(0, 0, 0.45, 0, 0, 1.42);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, `rgba(0,0,0,${strength})`);
  context.fillStyle = edge;
  context.fillRect(-1, -1, 2, 2);
}

// Gives everything on a canvas its curves, wheels and LUT.
function regrade(context, grade, amount = 1, shown = undefined) {
  const { canvas } = context;
  const { image } = gradePicture({ image: canvas, width: canvas.width, height: canvas.height }, grade, amount, shown);
  if (image === canvas) return;
  context.save();
  context.resetTransform();
  context.filter = 'none';
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'copy';
  context.drawImage(image, 0, 0);
  context.restore();
}

// What the color of a clip makes of a few pixels: from bytes of red, green and blue to numbers from 0 to 1.
export async function recolorPixels(bytes, { color, grade }) {
  const size = Math.sqrt(bytes.length / 3);
  if (grade?.lut) await loadLut(grade.lut.key);
  const plain = document.createElement('canvas').getContext('2d');
  Object.assign(plain.canvas, { width: size, height: size });
  const picture = plain.createImageData(size, size);
  const { log, ...finer } = grade ?? {};
  const normal = log && logColor(log);
  for (let index = 0; index < size * size; index++) {
    const point = [bytes[index * 3], bytes[index * 3 + 1], bytes[index * 3 + 2]];
    picture.data.set([...(normal ? normal(point.map((value) => value / 255)).map((value) => value * 255) : point), 255], index * 4);
  }
  plain.putImageData(picture, 0, 0);
  const colored = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  Object.assign(colored.canvas, { width: size, height: size });
  // Sharpening, dark edges and grain say nothing about the color.
  const [stage] = colorStages({ color: { ...color, sharpen: 0, vignette: 0, grain: 0 } });
  if (stage) colored.filter = colorFilterCss(stage);
  colored.drawImage(plain.canvas, 0, 0);
  if (gradeWorks(finer)) regrade(colored, finer);
  const { data } = colored.getImageData(0, 0, size, size);
  return Float32Array.from({ length: size * size * 3 }, (_, index) => data[Math.floor(index / 3) * 4 + index % 3] / 255);
}

// Finds the picture for an entry with `pictureOf(entry)`, which returns { image, width, height } or nothing yet.
// A `clear` painter leaves everything around its pictures transparent, for pictures that lie above text.
export function createPainter(canvas, { smoothing = 'low', clear = false } = {}) {
  const context = canvas.getContext('2d', { alpha: clear });
  const alternate = document.createElement('canvas');
  const alternateContext = alternate.getContext('2d', { alpha: clear });
  let leaving;
  let rowTransition;

  let cutting;
  let before;
  let mixing;
  let squares;
  let shape;
  let around;
  let shadows;
  let devices;
  let developed;

  function keepSheet() {
    shape ??= document.createElement('canvas').getContext('2d');
    if (shape.canvas.width !== canvas.width || shape.canvas.height !== canvas.height) Object.assign(shape.canvas, { width: canvas.width, height: canvas.height });
    shape.clearRect(0, 0, canvas.width, canvas.height);
    shape.drawImage(cutting.canvas, 0, 0);
  }

  function matchAlternate() {
    if (alternate.width === canvas.width && alternate.height === canvas.height) return;
    alternate.width = canvas.width;
    alternate.height = canvas.height;
  }

  // Keeps what is drawn so far in the second canvas.
  function keepCopy() {
    matchAlternate();
    alternateContext.resetTransform();
    alternateContext.globalAlpha = 1;
    alternateContext.filter = 'none';
    if (clear) alternateContext.clearRect(0, 0, canvas.width, canvas.height);
    alternateContext.drawImage(canvas, 0, 0);
  }

  // `plain` leaves out every color setting, grade and filter. `pick` shows only what one chosen color of a clip reaches. Both are
  // for the preview.
  return function paint({ visible, backdrop = visible, position, transition: crossing, assets, width, height, background = '#000000', pictureOf, sourceTime, part = 1, plain = false, pick }) {
    if (plain) visible = visible.filter(({ track }) => track.kind !== 'filter');
    // Filters above the clip would color what is looked at.
    if (pick) { const from = visible.findIndex(({ clip }) => clip.id === pick.id); visible = visible.filter(({ track }, index) => track.kind !== 'filter' || index >= from); }
    const shownPick = ({ clip }) => pick?.id === clip.id && clip.grade?.picks?.[pick.index] ? pick.index : undefined;
    const looks = new Map(visible.filter(({ track }) => isLayerKind(track.kind)).map((entry) => [entry, lookOf(entry)]));
    // A layer whose mask follows something rests while that is not on screen.
    function lookOf(entry) {
      const look = layerLook(entry, position);
      const { mask: wanted } = look?.within ?? {};
      if (!wanted?.follow && !wanted?.list) return look;
      const now = (one) => one.follow ? followedMask(one, position, { width, height, assets }, backdrop, backdrop.find(({ clip }) => clip.id === entry.clip.id)) : one;
      const mask = wanted.follow ? paintedMask([now(wanted)]) : paintedMask(wanted.list.map(now));
      if (!mask && wanted.list?.every(({ off }) => off)) return { ...look, within: { ...look.within, mask } };
      return mask && { ...look, within: { ...look.within, mask } };
    }
    // A zoom above plain pictures is applied while drawing them, which keeps all the detail the source has.
    const views = new Map();
    let view = { zoom: 1, x: 0, y: 0 };
    for (const [index, entry] of visible.entries()) {
      const look = looks.get(entry);
      if (look?.zoom && !look.within && !visible.slice(index + 1).some((below) => {
        const effect = looks.get(below);
        return effect && (effect.within || effect.film || effect.color?.vignette || effect.color?.grain || !effect.color && !effect.zoom && !effect.grade);
      })) {
        const { zoom } = look;
        view = { zoom: view.zoom * zoom, x: view.x + view.zoom * width * look.x * (1 - zoom), y: view.y + view.zoom * height * look.y * (1 - zoom) };
        looks.set(entry, null);
      } else views.set(entry, view);
    }
    context.resetTransform();
    context.filter = 'none';
    context.globalAlpha = 1;
    if (clear) context.clearRect(0, 0, canvas.width, canvas.height);
    else {
      const blurred = blurredBackgrounds[background];
      const drawn = !blurred && isNamedBackground(background);
      context.fillStyle = blurred || drawn ? '#000' : background;
      context.fillRect(0, 0, canvas.width, canvas.height);
      if (blurred) softBackground(blurred);
      if (drawn) paintBackground(context, background, canvas.width, canvas.height, position);
    }
    context.scale(canvas.width / width, canvas.height / height);

    // The lowest picture, enlarged to fill the frame, blurred and darkened.
    function softBackground({ sigma: soft, light }) {
      const entry = backdrop.findLast(({ track }) => !isLayerKind(track.kind));
      const picture = entry && normalPicture(entry);
      if (!picture) return;
      const sigma = canvas.height * soft;
      const factor = Math.max((canvas.width + sigma * 5) / picture.width, (canvas.height + sigma * 5) / picture.height);
      const [w, h] = [picture.width * factor, picture.height * factor];
      context.filter = `blur(${sigma}px) brightness(${light})`;
      context.drawImage(picture.image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      context.filter = 'none';
    }

    // Where a clip is `later` seconds from now.
    function placeOf(entry, later = 0) {
      const { clip } = entry;
      const { width: w, height: h } = assets.get(clip.assetId);
      const source = sourceTime(entry);
      const then = clip.freeze ?? source + later * speedAt(clip, source);
      const now = clipAt(clip, source + later * speedAt(clip, source));
      const g = pictureGeometry(transformAt(now), w, h, width, height);
      if (clip.follow) {
        const shift = followShift(clip.follow, position + later, { width, height, assets }, backdrop, backdrop.find((other) => other.clip.id === clip.id));
        Object.assign(g, { x: g.x + shift.x * width, y: g.y + shift.y * height, w: g.w * shift.scale, h: g.h * shift.scale });
      }
      return { g, color: now.color, mask: masksAt(now, then), motion: clipMotion(clip, position + later - entry.start, entry.end - position - later), ...formOf(entry, now, g, later) };
    }

    // The four corners, the edge and the device of a clip. An ordinary picture has none of these. `quad` is around the middle of the clip,
    // `pinned` is on the canvas.
    function formOf(entry, { corners, space, card, device, pin }, g, later) {
      if (!corners && !space && !card && !device && !pin) return undefined;
      const on = pin && pinnedQuad(pin, position + later, { width, height, assets }, backdrop, backdrop.find(({ clip }) => clip.id === entry.clip.id));
      const pinned = on?.map(([x, y], index) => { const name = ['tl', 'tr', 'br', 'bl'][index]; return [x + (corners?.[`${name}x`] ?? 0) * g.w, y + (corners?.[`${name}y`] ?? 0) * g.h]; });
      return { card, device, pinned, quad: pinned ? undefined : pulledQuad(g.w, g.h, corners, space), light: pinned && pin.light };
    }

    function layer(entry, target) {
      if (!pictureOf(entry)) return;
      const { clip } = entry;
      const moments = clip.motionBlur ? momentsOf(entry) : [];
      if (moments.length < 2) return stamp(entry, target, placeOf(entry));
      // Each moment adds its share. The sum needs finer steps than the picture itself has.
      mixing ??= document.createElement('canvas').getContext('2d', { colorType: 'float16' });
      if (mixing.canvas.width !== canvas.width || mixing.canvas.height !== canvas.height) Object.assign(mixing.canvas, { width: canvas.width, height: canvas.height });
      mixing.resetTransform();
      mixing.clearRect(0, 0, canvas.width, canvas.height);
      mixing.setTransform(target.getTransform());
      for (const later of moments) stamp(entry, mixing, placeOf(entry, later), 1 / moments.length);
      target.save();
      target.resetTransform();
      target.globalCompositeOperation = clip.blend ?? 'source-over';
      target.drawImage(mixing.canvas, 0, 0);
      target.restore();
    }

    // The picture of a clip. Log footage gets its normal colors here, so everything after this works on a normal picture. The graphics
    // chip cannot read the canvas it draws on, so with `apart` the picture is on another one.
    function normalPicture(entry, apart = false) {
      const { log } = !plain && entry.clip.grade || {};
      const picture = pictureOf(entry);
      if (!log || !picture) return picture;
      const normal = developPicture(picture, log);
      if (!apart) return normal;
      developed ??= document.createElement('canvas').getContext('2d');
      const { width: w, height: h } = normal;
      if (developed.canvas.width !== w || developed.canvas.height !== h) Object.assign(developed.canvas, { width: w, height: h });
      developed.globalCompositeOperation = 'copy';
      developed.drawImage(normal.image, 0, 0);
      return { ...normal, image: developed.canvas };
    }

    // The moments a moving clip is drawn at: more of them the farther it goes, none while it stands still.
    function momentsOf(entry) {
      const open = shutter * entry.clip.motionBlur;
      const [first, last] = [Math.max(-open / 2, entry.start - position), Math.min(open / 2, entry.end - 0.0001 - position)];
      const corners = [first, (first + last) / 2, last].map((later) => {
        const { g, motion, pinned } = placeOf(entry, later);
        if (pinned) return pinned;
        const angle = g.angle + motion.angle;
        return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([right, down]) => {
          const [x, y] = [right * g.w / 2 * motion.scale * motion.wide, down * g.h / 2 * motion.scale * motion.tall];
          return [g.x + motion.x * width + x * Math.cos(angle) - y * Math.sin(angle), g.y + motion.y * height + x * Math.sin(angle) + y * Math.cos(angle)];
        });
      });
      const way = Math.max(...corners[0].map((_, corner) => [0, 1].reduce((sum, part) =>
        sum + Math.hypot(corners[part + 1][corner][0] - corners[part][corner][0], corners[part + 1][corner][1] - corners[part][corner][1]), 0)));
      const count = Math.min(32, Math.ceil(way / Math.min(width, height) / 0.006));
      return Array.from({ length: count }, (_, index) => first + (last - first) * (index + 0.5) / count);
    }

    function stamp(entry, target, { g, color, mask, motion, quad, pinned, card, device, light }, share = 1) {
      const { clip } = entry;
      const asset = assets.get(clip.assetId);
      const { log, ...finer } = !plain && clip.grade || {};
      const shown = shownPick(entry);
      const graded = gradeWorks(finer, shown);
      const picture = clip.face ? touchFaces(normalPicture(entry, true), clip.face, clip.freeze ?? sourceTime(entry)) : normalPicture(entry);
      const stages = plain ? [] : colorStages({ color });
      const { zoom, x, y } = views.get(entry) ?? view;
      const scale = { x: picture.width / asset.width, y: picture.height / asset.height };
      if (Math.min(Math.abs(motion.scale), Math.abs(motion.wide), Math.abs(motion.tall)) < 0.001) return;
      target.save();
      target.transform(zoom, 0, 0, zoom, x, y);
      target.translate(g.x + motion.x * width, g.y + motion.y * height);
      target.rotate(g.angle + motion.angle);
      target.scale(motion.scale * motion.wide, motion.scale * motion.tall);
      function draw(onto) {
        onto.scale(g.flipX ? -1 : 1, g.flipY ? -1 : 1);
        onto.imageSmoothingQuality = smoothing;
        const filters = [...(clip.key ? [screenFilterUrl(clip.key)] : []), ...stages.map((color) => colorFilterCss(color, canvas.height, part)),
          ...(motion.blur > 0.001 ? [`blur(${(motion.blur * 0.06 * canvas.height).toFixed(2)}px)`] : [])];
        if (filters.length) onto.filter = filters.join(' ');
        onto.drawImage(picture.image, g.sx * scale.x, g.sy * scale.y, g.cw * scale.x, g.ch * scale.y, -g.w / 2, -g.h / 2, g.w, g.h);
      }
      target.globalAlpha = g.opacity * motion.opacity * share;
      target.globalCompositeOperation = share < 1 ? 'lighter' : clip.blend ?? 'source-over';
      const { vignette = 0, grain = 0 } = stages[0] ?? {};
      const form = quad || pinned || card || device;
      if (mask || vignette || grain || graded || clip.outline || motion.looks || form) {
        // The picture is finished on a canvas of its own first: darker edges and grain stay on it, and a mask cuts only it.
        cutting ??= document.createElement('canvas').getContext('2d');
        const sheet = cutting.canvas;
        if (sheet.width !== canvas.width || sheet.height !== canvas.height) Object.assign(sheet, { width: canvas.width, height: canvas.height });
        cutting.resetTransform();
        cutting.clearRect(0, 0, sheet.width, sheet.height);
        // A picture in perspective is finished flat first, about as large as it is going to be.
        const flat = quad || pinned ? flatPlace() : undefined;
        cutting.setTransform(flat?.matrix ?? target.getTransform());
        const unit = flat?.scale ?? zoom * motion.scale * canvas.height / height;
        cutting.save();
        draw(cutting);
        cutting.restore();
        if (graded) regrade(cutting, finer, 1, shown);
        if (vignette || grain) finish(vignette, grain);
        if (mask?.effect) disguise(unit);
        else if (mask) cutOut(unit);
        if (card || device) dress(unit);
        if (flat) stand(flat);
        if (light) shine(light);
        if (clip.outline) surround(clip.outline);
        if (card?.shadow > 0) castShadow(card);
        if (motion.looks) moveLook(cutting, motion.looks, boxOf(target.getTransform()));
        target.resetTransform();
        target.drawImage(sheet, 0, 0);
      } else draw(target);
      target.restore();

      // Room for a picture lying flat, and where its corners go from there.
      function flatPlace() {
        const room = deviceRoom(device, g.w, g.h);
        const edge = (card?.border ?? 0) * 0.1 * Math.min(g.w, g.h) + 2;
        const [w, h] = [2 * (Math.max(room.left, room.right) + edge) + g.w, 2 * (Math.max(room.top, room.bottom) + edge) + g.h];
        const whole = new DOMMatrix([canvas.width / width, 0, 0, canvas.height / height, 0, 0]).multiply(new DOMMatrix([zoom, 0, 0, zoom, x, y]));
        const matrix = pinned ? whole : target.getTransform();
        const goal = (pinned ?? quad).map(([px, py]) => { const spot = matrix.transformPoint(new DOMPoint(px, py)); return [spot.x, spot.y]; });
        const side = (a, b) => Math.hypot(goal[a][0] - goal[b][0], goal[a][1] - goal[b][1]);
        const scale = Math.max(0.001, Math.min(canvas.width / w, canvas.height / h, Math.max(Math.max(side(0, 1), side(2, 3)) / g.w, Math.max(side(1, 2), side(3, 0)) / g.h)));
        return { scale, goal, matrix: new DOMMatrix([scale, 0, 0, scale, canvas.width / 2, canvas.height / 2]) };
      }

      function stand({ scale, goal }) {
        const [w, h] = [g.w * scale, g.h * scale];
        const back = turnedBack(ontoQuad([(canvas.width - w) / 2, (canvas.height - h) / 2, w, h], goal));
        // What lies in front of the eye has a positive depth.
        const middle = through(ontoQuad([0, 0, 1, 1], goal), [0.5, 0.5]);
        const sign = Math.sign(back[6] * middle[0] + back[7] * middle[1] + back[8]) || 1;
        const rows = back.map((value) => value * sign);
        if (rows.every(Number.isFinite) && shade(cutting, 'perspective', perspective, [cutting.canvas], { one_: rows.slice(0, 3), two_: rows.slice(3, 6), three_: rows.slice(6) })) return;
        // Without a graphics chip the picture leans as well as a flat drawing can.
        keepSheet();
        cutting.save();
        cutting.resetTransform();
        cutting.clearRect(0, 0, canvas.width, canvas.height);
        const [a, b, , d] = goal;
        cutting.setTransform(new DOMMatrix([(b[0] - a[0]) / w, (b[1] - a[1]) / w, (d[0] - a[0]) / h, (d[1] - a[1]) / h, a[0], a[1]]).translate(-(canvas.width - w) / 2, -(canvas.height - h) / 2));
        cutting.drawImage(shape.canvas, 0, 0);
        cutting.restore();
      }

      // Rounded corners, a border and a device belong to the picture itself and lean with it.
      function dress(unit) {
        const least = Math.min(g.w, g.h);
        const room = deviceRoom(device, g.w, g.h);
        const round = Math.max(room.round, (card?.round ?? 0) * least / 2);
        const border = (card?.border ?? 0) * 0.1 * least;
        const masked = mask && !mask.effect;
        cutting.save();
        cutting.fillStyle = '#000';
        if (round) { cutting.globalCompositeOperation = 'destination-in'; screenPath(cutting, device, g.w, g.h, round); cutting.fill(); }
        // Behind another shape than the picture itself the border goes along that shape.
        if (border && masked) surround({ kind: 'line', color: card.color ?? '#ffffff' }, border * unit);
        cutting.globalCompositeOperation = 'destination-over';
        // Half a point more, so that nothing shines through between the two.
        const slack = 0.5 / unit;
        if (border && !masked) {
          if (device) { const { left, right, top, bottom } = room; cutting.beginPath(); cutting.roundRect(-g.w / 2 - left - border, -g.h / 2 - top - border, g.w + left + right + 2 * border, g.h + top + bottom + 2 * border, round + left + border); drawDeviceBehind(); }
          else { cutting.beginPath(); cutting.roundRect(-g.w / 2 - border, -g.h / 2 - border, g.w + 2 * border, g.h + 2 * border, round ? round + border : 0); if (round > slack) cutting.roundRect(-g.w / 2 + slack, -g.h / 2 + slack, g.w - 2 * slack, g.h - 2 * slack, round - slack); else cutting.rect(-g.w / 2 + slack, -g.h / 2 + slack, g.w - 2 * slack, g.h - 2 * slack); }
          cutting.fillStyle = card.color ?? '#ffffff';
          cutting.fill(device ? 'nonzero' : 'evenodd');
        } else if (device) drawDeviceBehind();
        if (device) { cutting.globalCompositeOperation = 'source-over'; drawDevice(cutting, device, g.w, g.h, true); }
        cutting.restore();

        // The device is put together on a sheet of its own, because its parts lie on each other but all behind the picture.
        function drawDeviceBehind() {
          const spot = cutting.getTransform();
          const key = [device.kind, device.color, g.w, g.h, canvas.width, canvas.height, spot.a, spot.b, spot.c, spot.d, spot.e, spot.f].join();
          devices ??= document.createElement('canvas').getContext('2d');
          if (devices.key !== key) {
            if (devices.canvas.width !== canvas.width || devices.canvas.height !== canvas.height) Object.assign(devices.canvas, { width: canvas.width, height: canvas.height });
            devices.reset();
            devices.setTransform(spot);
            drawDevice(devices, device, g.w, g.h);
            devices.key = key;
          }
          cutting.save();
          cutting.resetTransform();
          cutting.drawImage(devices.canvas, 0, 0);
          cutting.restore();
        }
      }

      // A little of the light that the real screen shows, such as a lamp or a window.
      function shine(light) {
        keepSheet();
        cutting.save();
        cutting.resetTransform();
        cutting.globalCompositeOperation = 'screen';
        cutting.globalAlpha = light * 0.6;
        cutting.drawImage(canvas, 0, 0);
        cutting.globalAlpha = 1;
        cutting.globalCompositeOperation = 'destination-in';
        cutting.drawImage(shape.canvas, 0, 0);
        cutting.restore();
      }

      function castShadow({ shadow, distance, soft, direction, shade: dark = '#000000' }) {
        const { width: w, height: h } = canvas;
        const least = Math.min(g.w, g.h) * zoom * Math.abs(motion.scale) * h / height;
        const blur = soft * 0.12 * least;
        // A very soft shadow has nothing fine in it, so a small one is enough.
        const small = blur > 12 ? 4 : blur > 5 ? 2 : 1;
        shadows ??= document.createElement('canvas').getContext('2d');
        const [sw, sh] = [Math.ceil(w / small), Math.ceil(h / small)];
        if (shadows.canvas.width !== sw || shadows.canvas.height !== sh) Object.assign(shadows.canvas, { width: sw, height: sh });
        shadows.globalCompositeOperation = 'copy';
        shadows.filter = blur > 0.05 ? `blur(${(blur / small).toFixed(2)}px)` : 'none';
        shadows.drawImage(cutting.canvas, 0, 0, w / small, h / small);
        shadows.filter = 'none';
        shadows.globalCompositeOperation = 'source-in';
        shadows.fillStyle = dark;
        shadows.fillRect(0, 0, sw, sh);
        const angle = direction * Math.PI / 180;
        cutting.save();
        cutting.resetTransform();
        cutting.globalCompositeOperation = 'destination-over';
        cutting.globalAlpha = shadow;
        cutting.drawImage(shadows.canvas, Math.cos(angle) * distance * 0.2 * least, Math.sin(angle) * distance * 0.2 * least, sw * small, sh * small);
        cutting.restore();
      }

      // Where the clip stands in pixels, with some room for a line around it.
      function boxOf({ a, b, c, d, e, f }) {
        const room = clip.outline ? 0.05 * Math.min(canvas.width, canvas.height) : 0;
        return { x: e, y: f, w: g.w * Math.hypot(a, b) + 2 * room, h: g.h * Math.hypot(c, d) + 2 * room, angle: Math.abs(b) < 1e-6 && a > 0 ? 0 : Math.atan2(b, a) };
      }

      function finish(vignette, grain) {
        cutting.save();
        cutting.globalCompositeOperation = 'source-atop';
        if (vignette) {
          cutting.save();
          darkEdges(cutting, g.w, g.h, vignette);
          cutting.restore();
        }
        if (grain) {
          // Grain mixes with the picture through a copy, because it must not fill clear parts.
          keepSheet();
          cutting.resetTransform();
          speckle(cutting, canvas.width, canvas.height, Math.floor(position * 18 + 0.0001), 0.4 * grain, 'overlay', 540, part);
          cutting.globalCompositeOperation = 'destination-in';
          cutting.drawImage(shape.canvas, 0, 0);
        }
        cutting.restore();
      }

      // Draws a line or a glow behind the picture, around what can be seen of it.
      function surround({ kind, color, size }, given) {
        keepSheet();
        const { width: w, height: h } = canvas;
        around ??= document.createElement('canvas').getContext('2d');
        if (around.canvas.width !== w || around.canvas.height !== h) Object.assign(around.canvas, { width: w, height: h });
        around.globalCompositeOperation = 'copy';
        around.drawImage(shape.canvas, 0, 0);
        around.globalCompositeOperation = 'source-in';
        around.fillStyle = color;
        around.fillRect(0, 0, w, h);
        cutting.save();
        cutting.resetTransform();
        cutting.globalCompositeOperation = 'destination-over';
        const wide = given ?? Math.min(w, h) * (kind === 'glow' ? 0.05 : 0.022) * size * zoom * motion.scale;
        if (kind === 'glow') {
          for (const [soft, times] of [[0.35, 2], [1, 2]]) {
            cutting.filter = `blur(${(wide * soft).toFixed(2)}px)`;
            for (let turn = 0; turn < times; turn++) cutting.drawImage(around.canvas, 0, 0);
          }
        } else {
          const steps = Math.max(12, Math.min(48, Math.ceil(wide * 2.5)));
          for (let step = 0; step < steps; step++) cutting.drawImage(around.canvas, Math.cos(step / steps * Math.PI * 2) * wide, Math.sin(step / steps * Math.PI * 2) * wide);
        }
        cutting.restore();
      }

      // The part under the mask becomes blurred or made of large squares, the rest stays as it is.
      function disguise(unit) {
        keepSheet();
        const { width: w, height: h } = canvas;
        cutting.save();
        cutting.resetTransform();
        cutting.clearRect(0, 0, w, h);
        if (mask.effect === 'blur') {
          cutting.filter = `blur(${((0.006 + 0.05 * mask.strength) * Math.min(w, h)).toFixed(2)}px)`;
          cutting.drawImage(shape.canvas, 0, 0);
        } else {
          squares ??= document.createElement('canvas').getContext('2d');
          const cell = Math.min(w, h) * (0.01 + 0.08 * mask.strength);
          const [across, down] = [Math.ceil(w / cell), Math.ceil(h / cell)];
          Object.assign(squares.canvas, { width: across, height: down });
          squares.imageSmoothingQuality = 'high';
          squares.drawImage(shape.canvas, 0, 0, w, h, 0, 0, w / cell, h / cell);
          cutting.imageSmoothingEnabled = false;
          cutting.drawImage(squares.canvas, 0, 0, across * cell, down * cell);
        }
        cutting.restore();
        cutOut(unit);
        cutting.save();
        cutting.resetTransform();
        cutting.globalCompositeOperation = 'destination-over';
        cutting.drawImage(shape.canvas, 0, 0);
        cutting.restore();
      }

      function cutOut(unit) {
        cutting.save();
        cutting.globalCompositeOperation = mask.invert ? 'destination-out' : 'destination-in';
        fillMask(cutting, mask, g.w, g.h, unit);
        cutting.restore();
      }
    }

    // Filter and effect layers rework everything already drawn beneath them.
    function adjust(entry) {
      const look = looks.get(entry);
      if (!look) return;
      const overlaid = look.color?.vignette || look.color?.grain || look.wash || look.camcorder || look.vignette || look.glitch || look.film || look.paint && !movingEffects.has(look.paint);
      if (look.within) keepBefore();
      if (clear && overlaid) keepCopy();
      change(look, shownPick(entry));
      if (look.within) mixBack(look.within);
      if (!clear || !overlaid) return;
      // Only the pictures change, not the free space around them.
      context.save();
      context.resetTransform();
      context.globalCompositeOperation = 'destination-in';
      context.drawImage(alternate, 0, 0);
      context.restore();
    }

    // The picture as it was before an effect that works on a part of it, or only half.
    function keepBefore() {
      before ??= document.createElement('canvas').getContext('2d');
      if (before.canvas.width !== canvas.width || before.canvas.height !== canvas.height) Object.assign(before.canvas, { width: canvas.width, height: canvas.height });
      before.reset();
      before.drawImage(canvas, 0, 0);
    }

    // Puts the earlier picture back outside the mask, and the rest of it where the effect is see-through.
    function mixBack({ mask, opacity }) {
      cutting ??= document.createElement('canvas').getContext('2d');
      if (cutting.canvas.width !== canvas.width || cutting.canvas.height !== canvas.height) Object.assign(cutting.canvas, { width: canvas.width, height: canvas.height });
      const { width: w, height: h } = canvas;
      // First a sheet that is as solid as the effect is strong at each place.
      cutting.reset();
      cutting.globalAlpha = opacity;
      if (!mask) cutting.fillRect(0, 0, w, h);
      else {
        if (mask.invert) { cutting.fillRect(0, 0, w, h); cutting.globalCompositeOperation = 'destination-out'; cutting.globalAlpha = 1; }
        cutting.translate(w / 2, h / 2);
        fillMask(cutting, mask, w, h, 1);
        cutting.resetTransform();
        cutting.filter = 'none';
        cutting.globalAlpha = 1;
      }
      before.globalCompositeOperation = 'destination-out';
      before.drawImage(cutting.canvas, 0, 0);
      cutting.globalAlpha = 1;
      cutting.globalCompositeOperation = 'source-in';
      cutting.drawImage(canvas, 0, 0);
      // Both parts together make a whole again, so a soft edge does not get darker.
      context.save();
      context.resetTransform();
      context.filter = 'none';
      context.globalAlpha = 1;
      context.globalCompositeOperation = 'copy';
      context.drawImage(before.canvas, 0, 0);
      context.globalCompositeOperation = 'lighter';
      context.drawImage(cutting.canvas, 0, 0);
      context.restore();
    }

    function change(look, shown) {
      context.save();
      context.resetTransform();
      const { width: w, height: h } = canvas;
      if (look.wash) {
        context.globalAlpha = look.amount;
        context.fillStyle = look.wash;
        context.fillRect(0, 0, w, h);
        context.restore();
        return;
      }
      if (look.camcorder) {
        camcorder(look.elapsed, w, h);
        context.restore();
        return;
      }
      if (look.vignette) {
        const radius = Math.hypot(canvas.width, canvas.height) / 2;
        const shade = context.createRadialGradient(canvas.width / 2, canvas.height / 2, 0, canvas.width / 2, canvas.height / 2, radius);
        for (let step = 0; step <= 16; step++) {
          const distance = step / 16;
          const keep = Math.cos(Math.min(Math.PI / 2, look.vignette * distance)) ** 4;
          shade.addColorStop(distance, `rgba(0,0,0,${(1 - keep).toFixed(4)})`);
        }
        context.fillStyle = shade;
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.restore();
        return;
      }
      keepCopy();
      if (look.paint) {
        if (movingEffects.has(look.paint) && clear) context.clearRect(0, 0, w, h);
        effectPainters[look.paint](context, alternate, { w, h, part, ...look });
        context.restore();
        return;
      }
      if (look.glitch) {
        glitch(look, w, h);
        context.restore();
        return;
      }
      if (look.color) context.filter = colorFilterCss(look.color, h, part);
      if (look.blur) context.filter = `blur(${blurSigma(look, canvas.height)}px)`;
      if (look.zoom || look.mirror) {
        const zoom = look.zoom ?? 1;
        const x = canvas.width * (look.x ?? 0.5);
        const y = canvas.height * (look.y ?? 0.5);
        context.translate(x, y);
        context.scale(look.mirror ? -zoom : zoom, zoom);
        context.translate(-x, -y);
      }
      if (clear) context.globalCompositeOperation = 'copy';
      context.drawImage(alternate, 0, 0);
      if (look.grade && gradeWorks(look.grade, shown)) regrade(context, look.grade, look.amount, shown);
      if (look.film) film(look, w, h);
      if (look.color?.vignette || look.color?.grain) {
        context.resetTransform();
        context.filter = 'none';
        context.globalCompositeOperation = 'source-over';
        if (look.color.vignette) {
          context.save();
          context.translate(w / 2, h / 2);
          darkEdges(context, w, h, look.color.vignette);
          context.restore();
        }
        if (look.color.grain) speckle(context, w, h, Math.floor(position * 18 + 0.0001), 0.4 * look.color.grain, 'overlay', 540, part);
      }
      context.restore();
    }

    // Red and blue slide apart, and a few strips of the picture jump sideways. Some beats stay calm.
    function glitch({ glitch: force, beat }, w, h) {
      const strength = force * (0.35 + 0.65 * chance(beat));
      splitChannels(context, alternate, w, h, Math.round(w * 0.014 * strength) * (chance(beat + 0.3) < 0.5 ? -1 : 1));
      jumpStrips(context, alternate, w, h, beat, force, strength);
    }

    function film({ film: force, beat }, w, h) {
      context.filter = 'none';
      const size = h / 540;
      speckle(context, w, h, beat, 0.26 * force, 'overlay', 540, part);
      context.globalAlpha = 0.09 * force * chance(beat + 0.8);
      context.fillStyle = '#000';
      context.fillRect(0, 0, w, h);
      const edge = context.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
      edge.addColorStop(0, 'rgba(20,10,0,0)');
      edge.addColorStop(1, 'rgba(20,10,0,.6)');
      context.globalAlpha = force;
      context.fillStyle = edge;
      context.fillRect(0, 0, w, h);
      if (chance(beat + 0.1) < 0.3) {
        context.globalAlpha = 0.3 * force;
        context.fillStyle = '#fff4dd';
        context.fillRect(w * chance(beat + 0.6), 0, Math.max(1, size), h);
      }
    }

    function camcorder(elapsed, w, h) {
      const unit = Math.min(w, h) / 100;
      context.fillStyle = 'rgba(0,0,0,.11)';
      const gap = Math.max(3, unit * 0.5);
      for (let y = 0; y < h; y += gap) context.fillRect(0, y, w, gap / 2);
      context.strokeStyle = context.fillStyle = '#fff';
      context.globalAlpha = 0.9;
      context.lineWidth = unit * 0.5;
      const [side, arm] = [unit * 6, unit * 9];
      for (const [x, y, right, down] of [[side, side, 1, 1], [w - side, side, -1, 1], [side, h - side, 1, -1], [w - side, h - side, -1, -1]]) {
        context.beginPath();
        context.moveTo(x + arm * right, y);
        context.lineTo(x, y);
        context.lineTo(x, y + arm * down);
        context.stroke();
      }
      context.font = `600 ${unit * 4.2}px Consolas, monospace`;
      context.textBaseline = 'middle';
      context.fillText('REC', side + unit * 9, side + unit * 6);
      const two = (value) => String(Math.floor(value)).padStart(2, '0');
      context.textAlign = 'right';
      context.fillText(`${two(elapsed / 3600)}:${two(elapsed / 60 % 60)}:${two(elapsed % 60)}`, w - side - unit * 4, side + unit * 6);
      if (elapsed % 1 < 0.6) {
        context.fillStyle = '#ff3b30';
        context.beginPath();
        context.arc(side + unit * 6, side + unit * 6, unit * 1.6, 0, Math.PI * 2);
        context.fill();
      }
    }

    // One transition for each row at most, at one moment.
    const crossings = [crossing].flat().filter(Boolean);
    for (const entry of visible.slice().reverse()) {
      if (isLayerKind(entry.track.kind)) {
        adjust(entry);
        continue;
      }
      const transition = crossings.find(({ left }) => left.track.id === entry.track.id);
      if (!transition) {
        layer(entry, context);
        continue;
      }
      view = views.get(entry) ?? view;
      const progress = Math.min(1, Math.max(0, (position - transition.start) / transition.duration));
      if (entry.track.id !== mainTrackId) {
        rowTransition ??= createRowTransitions();
        rowTransition({ context, canvas, transition, entry, progress, places: [transition.left, transition.right].map((one) => placeOf(one)), view, layer, width, height });
        continue;
      }
      if (transitionKinds[transition.kind].overlap) {
        keepCopy();
        alternateContext.scale(canvas.width / width, canvas.height / height);
        layer(transition.right, alternateContext);
        const eased = progress * progress * (3 - 2 * progress);
        if (transition.kind === 'slide') {
          context.save();
          context.translate(-width * eased, 0);
          layer(transition.left, context);
          context.restore();
          context.drawImage(alternate, width * (1 - eased), 0, width, height);
        } else if (transitionPainters[transition.kind]) {
          layer(transition.left, context);
          leaving ??= document.createElement('canvas').getContext('2d', { alpha: clear });
          if (leaving.canvas.width !== canvas.width || leaving.canvas.height !== canvas.height) Object.assign(leaving.canvas, { width: canvas.width, height: canvas.height });
          if (clear) leaving.clearRect(0, 0, canvas.width, canvas.height);
          leaving.drawImage(canvas, 0, 0);
          context.save();
          context.resetTransform();
          context.clearRect(0, 0, canvas.width, canvas.height);
          transitionPainters[transition.kind](context, leaving.canvas, alternate, progress, canvas.width, canvas.height);
          context.restore();
        } else {
          layer(transition.left, context);
          if (transition.kind === 'dissolve') {
            context.globalAlpha = progress;
            context.drawImage(alternate, 0, 0, width, height);
          } else {
            context.save();
            context.beginPath();
            context.rect(width * (1 - eased), 0, width * eased, height);
            context.clip();
            context.drawImage(alternate, 0, 0, width, height);
            context.restore();
          }
        }
      } else {
        layer(entry, context);
        context.globalAlpha = 1 - Math.abs(progress * 2 - 1);
        context.fillStyle = transition.kind === 'white' ? '#fff' : '#000';
        if (clear) context.globalCompositeOperation = 'source-atop';
        context.fillRect(0, 0, width, height);
        context.globalCompositeOperation = 'source-over';
      }
      context.globalAlpha = 1;
    }
    pictureDrawn(canvas);
  };
}
