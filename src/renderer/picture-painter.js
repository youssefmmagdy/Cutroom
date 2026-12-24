// Draws one moment of the timeline. The editor preview and the export both use this, so they always agree.
import { blurSigma, chance, clipMotion, colorMatrix, colorStages, isLayerKind, layerLook, pictureGeometry, transformAt, transitionKinds } from './project-model.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
let colorFilterHost;
const colorFilterIds = new Map();

// Canvas filters can only reach a channel mix or a tone curve through an SVG filter in the document.
function svgFilter(key, build) {
  if (!colorFilterIds.has(key)) {
    if (!colorFilterHost) {
      colorFilterHost = document.createElementNS(svgNamespace, 'svg');
      colorFilterHost.setAttribute('aria-hidden', 'true');
      colorFilterHost.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      document.body.append(colorFilterHost);
    }
    const id = `clip-color-${colorFilterIds.size}`;
    const filter = document.createElementNS(svgNamespace, 'filter');
    filter.id = id;
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    filter.append(build((name, attributes) => {
      const node = document.createElementNS(svgNamespace, name);
      for (const [attribute, value] of Object.entries(attributes)) node.setAttribute(attribute, value);
      return node;
    }));
    colorFilterHost.append(filter);
    colorFilterIds.set(key, id);
  }
  return `url(#${colorFilterIds.get(key)})`;
}

function colorFilterUrl(color) {
  const values = colorMatrix(color).map((row) => [...row, 0, 0].join(' ')).concat('0 0 0 1 0').join(' ');
  return svgFilter(values, (node) => node('feColorMatrix', { type: 'matrix', values }));
}

function lightFilterUrl(light) {
  return svgFilter(`light ${light}`, (node) => {
    const transfer = node('feComponentTransfer', {});
    for (const channel of ['R', 'G', 'B'])
      transfer.append(node(`feFunc${channel}`, { type: 'gamma', amplitude: 1, exponent: 1 / light, offset: 0 }));
    return transfer;
  });
}

// One color pass as CSS filter functions. `light` lifts or lowers the middle tones and leaves black and white alone.
function colorFilterCss(color) {
  const { brightness, contrast, saturation, warmth, light = 1, matrix } = color;
  const mix = warmth !== 0 || matrix ? colorFilterUrl(color) : saturation !== 1 ? `saturate(${saturation})` : '';
  return `${mix} contrast(${contrast}) brightness(${brightness}) ${light === 1 ? '' : lightFilterUrl(light)}`.trim();
}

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

// The outline of a mask around 0, 0 for a picture of w by h.
function maskPath(context, { shape, width, height, round }, w, h) {
  const [rx, ry] = [width * w / 2, height * h / 2];
  const far = (w + h) * 4;
  context.beginPath();
  if (shape === 'split') context.rect(-far, -far, 2 * far, far);
  else if (shape === 'strip') context.rect(-far, -ry, 2 * far, 2 * ry);
  else if (shape === 'circle') context.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  else if (shape === 'box') context.roundRect(-rx, -ry, 2 * rx, 2 * ry, round * Math.min(rx, ry));
  else if (shape === 'star') {
    for (let point = 0; point < 10; point++) {
      const [reach, angle] = [point % 2 ? 0.42 : 1, point * Math.PI / 5];
      context.lineTo(Math.sin(angle) * rx * reach, -Math.cos(angle) * ry * reach);
    }
    context.closePath();
  } else {
    context.moveTo(0, ry);
    context.bezierCurveTo(-rx * 0.35, ry * 0.62, -rx, ry * 0.2, -rx, -ry * 0.38);
    context.bezierCurveTo(-rx, -ry * 1.15, -rx * 0.18, -ry * 1.2, 0, -ry * 0.55);
    context.bezierCurveTo(rx * 0.18, -ry * 1.2, rx, -ry * 1.15, rx, -ry * 0.38);
    context.bezierCurveTo(rx, ry * 0.2, rx * 0.35, ry * 0.62, 0, ry);
  }
}

// Film grain: one small tile of noise, moved to a new place on every beat.
let grain;
function grainTile() {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = grain.height = 256;
  const context = grain.getContext('2d');
  const noise = context.createImageData(256, 256);
  let seed = 7;
  for (let at = 0; at < noise.data.length; at += 4) {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    noise.data[at] = noise.data[at + 1] = noise.data[at + 2] = seed >>> 24;
    noise.data[at + 3] = 255;
  }
  context.putImageData(noise, 0, 0);
  return grain;
}

const oneChannel = (row) => svgFilter(`channel ${row}`, (node) => node('feColorMatrix', { type: 'matrix',
  values: [0, 1, 2].map((index) => [0, 1, 2].map((other) => Number(index === row && other === row)).concat(0, 0).join(' ')).concat('0 0 0 1 0').join(' ') }));

// Finds the picture for an entry with `pictureOf(entry)`, which returns { image, width, height } or nothing yet.
// A `clear` painter leaves everything around its pictures transparent, for pictures that lie above text.
export function createPainter(canvas, { smoothing = 'low', clear = false } = {}) {
  const context = canvas.getContext('2d', { alpha: clear });
  const alternate = document.createElement('canvas');
  const alternateContext = alternate.getContext('2d', { alpha: clear });

  let cutting;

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

  return function paint({ visible, backdrop = visible, position, transition, assets, width, height, background = '#000000', pictureOf, sourceTime }) {
    const looks = new Map(visible.filter(({ track }) => isLayerKind(track.kind)).map((entry) => [entry, layerLook(entry, position)]));
    // A zoom above plain pictures is applied while drawing them, which keeps all the detail the source has.
    const views = new Map();
    let view = { zoom: 1, x: 0, y: 0 };
    for (const [index, entry] of visible.entries()) {
      const look = looks.get(entry);
      if (look?.zoom && !visible.slice(index + 1).some((below) => {
        const effect = looks.get(below);
        return effect && (effect.film || !effect.color && !effect.zoom);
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
      context.fillStyle = background === 'blur' ? '#000' : background;
      context.fillRect(0, 0, canvas.width, canvas.height);
      if (background === 'blur') softBackground();
    }
    context.scale(canvas.width / width, canvas.height / height);

    // The lowest picture, enlarged to fill the frame, blurred and darkened.
    function softBackground() {
      const entry = backdrop.findLast(({ track }) => !isLayerKind(track.kind));
      const picture = entry && pictureOf(entry);
      if (!picture) return;
      const sigma = canvas.height * 0.022;
      const factor = Math.max((canvas.width + sigma * 5) / picture.width, (canvas.height + sigma * 5) / picture.height);
      const [w, h] = [picture.width * factor, picture.height * factor];
      context.filter = `blur(${sigma}px) brightness(0.72)`;
      context.drawImage(picture.image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      context.filter = 'none';
    }

    function layer(entry, target) {
      const picture = pictureOf(entry);
      if (!picture) return;
      const { clip } = entry;
      const asset = assets.get(clip.assetId);
      const g = pictureGeometry(transformAt(clip, sourceTime(entry)), asset.width, asset.height, width, height);
      const stages = colorStages(clip);
      const { zoom, x, y } = views.get(entry) ?? view;
      const scale = { x: picture.width / asset.width, y: picture.height / asset.height };
      const motion = clipMotion(clip, position - entry.start, entry.end - position);
      if (motion.scale < 0.001) return;
      target.save();
      target.transform(zoom, 0, 0, zoom, x, y);
      target.translate(g.x + motion.x * width, g.y + motion.y * height);
      target.rotate(g.angle + motion.angle);
      target.scale(motion.scale, motion.scale);
      function draw(onto) {
        onto.scale(g.flipX ? -1 : 1, g.flipY ? -1 : 1);
        onto.imageSmoothingQuality = smoothing;
        const filters = [...(clip.key ? [screenFilterUrl(clip.key)] : []), ...stages.map(colorFilterCss)];
        if (filters.length) onto.filter = filters.join(' ');
        onto.drawImage(picture.image, g.sx * scale.x, g.sy * scale.y, g.cw * scale.x, g.ch * scale.y, -g.w / 2, -g.h / 2, g.w, g.h);
      }
      target.globalAlpha = g.opacity * motion.opacity;
      target.globalCompositeOperation = clip.blend ?? 'source-over';
      if (clip.mask) {
        // The picture is cut to its shape on a canvas of its own first.
        const { mask } = clip;
        cutting ??= document.createElement('canvas').getContext('2d');
        const sheet = cutting.canvas;
        if (sheet.width !== canvas.width || sheet.height !== canvas.height) Object.assign(sheet, { width: canvas.width, height: canvas.height });
        cutting.resetTransform();
        cutting.clearRect(0, 0, sheet.width, sheet.height);
        cutting.setTransform(target.getTransform());
        cutting.save();
        draw(cutting);
        cutting.restore();
        cutting.save();
        cutting.globalCompositeOperation = mask.invert ? 'destination-out' : 'destination-in';
        const soft = mask.feather * 0.15 * Math.min(g.w, g.h) * zoom * motion.scale * canvas.height / height;
        if (soft > 0.05) cutting.filter = `blur(${soft}px)`;
        cutting.translate(mask.x * g.w, mask.y * g.h);
        cutting.rotate(mask.angle * Math.PI / 180);
        maskPath(cutting, mask, g.w, g.h);
        cutting.fill();
        cutting.restore();
        target.resetTransform();
        target.drawImage(sheet, 0, 0);
      } else draw(target);
      target.restore();
    }

    // Filter and effect layers rework everything already drawn beneath them.
    function adjust(entry) {
      const look = looks.get(entry);
      if (!look) return;
      const overlaid = look.wash || look.camcorder || look.vignette || look.glitch || look.film;
      if (clear && overlaid) keepCopy();
      change(look);
      if (!clear || !overlaid) return;
      // Only the pictures change, not the free space around them.
      context.save();
      context.resetTransform();
      context.globalCompositeOperation = 'destination-in';
      context.drawImage(alternate, 0, 0);
      context.restore();
    }

    function change(look) {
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
      if (look.glitch) {
        glitch(look, w, h);
        context.restore();
        return;
      }
      if (look.color) context.filter = colorFilterCss(look.color);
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
      if (look.film) film(look, w, h);
      context.restore();
    }

    // Red and blue slide apart, and a few strips of the picture jump sideways. Some beats stay calm.
    function glitch({ glitch: force, beat }, w, h) {
      const strength = force * (0.35 + 0.65 * chance(beat));
      const shift = Math.round(w * 0.014 * strength) * (chance(beat + 0.3) < 0.5 ? -1 : 1);
      context.fillStyle = '#000';
      context.fillRect(0, 0, w, h);
      context.globalCompositeOperation = 'lighter';
      for (const [row, x] of [[0, shift], [1, 0], [2, -shift]]) {
        context.filter = oneChannel(row);
        context.drawImage(alternate, x - Math.abs(shift), 0, w + 2 * Math.abs(shift), h);
      }
      context.filter = 'none';
      context.globalCompositeOperation = 'source-over';
      for (let strip = 0; strip < 7; strip++) {
        const seed = beat * 11 + strip;
        if (chance(seed + 0.5) > 0.35 + 0.5 * force) continue;
        const top = Math.floor(chance(seed) * h);
        const tall = Math.max(2, Math.min(h - top, Math.round(h * (0.01 + 0.06 * chance(seed + 0.2)))));
        context.drawImage(alternate, 0, top, w, tall, Math.round((chance(seed + 0.7) - 0.5) * w * 0.16 * strength), top, w, tall);
      }
    }

    function film({ film: force, beat }, w, h) {
      context.filter = 'none';
      const size = h / 540;
      context.save();
      context.globalCompositeOperation = 'overlay';
      context.globalAlpha = 0.26 * force;
      context.scale(size, size);
      context.translate(-256 * chance(beat), -256 * chance(beat + 0.4));
      context.fillStyle = context.createPattern(grainTile(), 'repeat');
      context.fillRect(0, 0, w / size + 256, h / size + 256);
      context.restore();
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

    for (const entry of visible.slice().reverse()) {
      if (isLayerKind(entry.track.kind)) {
        adjust(entry);
        continue;
      }
      if (!transition || entry.track.id !== transition.left.track.id) {
        layer(entry, context);
        continue;
      }
      view = views.get(entry) ?? view;
      const progress = Math.min(1, Math.max(0, (position - transition.start) / transition.duration));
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
  };
}
