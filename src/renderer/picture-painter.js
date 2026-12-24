// Draws one moment of the timeline. The editor preview and the export both use this, so they always agree.
import { blurSigma, colorMatrix, colorStages, isLayerKind, layerLook, pictureGeometry, transformAt, transitionKinds } from './project-model.js';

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


// Finds the picture for an entry with `pictureOf(entry)`, which returns { image, width, height } or nothing yet.
export function createPainter(canvas, { smoothing = 'low' } = {}) {
  const context = canvas.getContext('2d', { alpha: false });
  const alternate = document.createElement('canvas');
  const alternateContext = alternate.getContext('2d', { alpha: false });

  function matchAlternate() {
    if (alternate.width === canvas.width && alternate.height === canvas.height) return;
    alternate.width = canvas.width;
    alternate.height = canvas.height;
  }

  return function paint({ visible, position, transition, assets, width, height, background = '#000000', pictureOf, sourceTime }) {
    const looks = new Map(visible.filter(({ track }) => isLayerKind(track.kind)).map((entry) => [entry, layerLook(entry, position)]));
    // A zoom above plain pictures is applied while drawing them, which keeps all the detail the source has.
    const views = new Map();
    let view = { zoom: 1, x: 0, y: 0 };
    for (const [index, entry] of visible.entries()) {
      const look = looks.get(entry);
      if (look?.zoom && !visible.slice(index + 1).some((below) => {
        const effect = looks.get(below);
        return effect && !effect.color && !effect.zoom;
      })) {
        const { zoom } = look;
        view = { zoom: view.zoom * zoom, x: view.x + view.zoom * width * look.x * (1 - zoom), y: view.y + view.zoom * height * look.y * (1 - zoom) };
        looks.set(entry, null);
      } else views.set(entry, view);
    }
    context.resetTransform();
    context.filter = 'none';
    context.globalAlpha = 1;
    context.fillStyle = background === 'blur' ? '#000' : background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (background === 'blur') softBackground();
    context.scale(canvas.width / width, canvas.height / height);

    // The lowest picture, enlarged to fill the frame, blurred and darkened.
    function softBackground() {
      const entry = visible.findLast(({ track }) => !isLayerKind(track.kind));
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
      target.save();
      target.transform(zoom, 0, 0, zoom, x, y);
      target.translate(g.x, g.y);
      target.rotate(g.angle);
      target.scale(g.flipX ? -1 : 1, g.flipY ? -1 : 1);
      target.globalAlpha = g.opacity;
      target.imageSmoothingQuality = smoothing;
      if (stages.length) target.filter = stages.map(colorFilterCss).join(' ');
      target.drawImage(picture.image, g.sx * scale.x, g.sy * scale.y, g.cw * scale.x, g.ch * scale.y, -g.w / 2, -g.h / 2, g.w, g.h);
      target.restore();
    }

    // Filter and effect layers rework everything already drawn beneath them.
    function adjust(entry) {
      const look = looks.get(entry);
      if (!look) return;
      context.save();
      context.resetTransform();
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
      matchAlternate();
      alternateContext.resetTransform();
      alternateContext.globalAlpha = 1;
      alternateContext.filter = 'none';
      alternateContext.drawImage(canvas, 0, 0);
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
      context.drawImage(alternate, 0, 0);
      context.restore();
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
        matchAlternate();
        alternateContext.resetTransform();
        alternateContext.globalAlpha = 1;
        alternateContext.filter = 'none';
        alternateContext.drawImage(canvas, 0, 0);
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
        context.fillRect(0, 0, width, height);
      }
      context.globalAlpha = 1;
    }
  };
}
