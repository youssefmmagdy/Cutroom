import { isSticker } from './caption-styles.js';
import { createTextBlock, reachFont } from './text-layer.js';
import { shadeReach } from './text-looks.js';
import { layOutSheet } from './text-pieces.js';

const stage = document.getElementById('stage');

// Puts one caption or title on the page. Returns the whole pixels it covers and what an entrance animation moves around.
window.drawText = async ({ width, height, item, appearance, state }) => {
  stage.style.width = `${width}px`;
  stage.style.height = `${height}px`;
  await reachFont(appearance.font);
  if (appearance.second?.font) await reachFont(appearance.second.font);
  await Promise.all([appearance.font, ...(appearance.second?.font ? [appearance.second.font] : []), 'Noto Sans Arabic'].map((font) => document.fonts.load(`700 20px "${font}"`, item.text || 'a').catch(() => {})));
  // A sticker is drawn in the middle of the page and put in its place afterwards. At the edge a part of it would be
  // missing when it moves into the picture.
  const { layout } = appearance;
  const middle = (isSticker(item.text) || Boolean(item.shape)) && layout.alignment === 5;
  const by = middle ? { x: (layout.x - 50) * width / 100, y: (layout.y - 50) * height / 100 } : undefined;
  const block = createTextBlock();
  stage.style.overflow = '';
  stage.replaceChildren(block.element);
  block.paintState(item, middle ? { ...appearance, layout: { ...layout, x: 50, y: 50 } } : appearance, { ...state, entering: 1, turn: undefined });
  const around = item.shape ? undefined : block.area();
  if (state.split && block.layers?.pieces) return { ...layOutSheet(block, stage, appearance), area: around };
  const { ink, motion, layers, bounds } = block;
  const boxes = [...bounds.getClientRects(), ...bounds === ink ? [...ink.children].flatMap((run) => [...run.getClientRects()]) : [],
    // A drawing behind the text can reach further the longer the text is.
    ...[...block.element.querySelectorAll('.caption-bubble path')].map((path) => path.getBoundingClientRect())]
    .filter((box) => box.width && box.height);
  if (!boxes.length) return null;
  const em = parseFloat(getComputedStyle(motion).fontSize);
  // Leave room for outlines, shadows and letters that reach outside their line.
  const margin = Math.ceil(parseFloat(getComputedStyle(ink).fontSize) * (0.9 + shadeReach(layers?.shades ?? [])));
  const x = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.left)) - margin));
  const y = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.top)) - margin));
  const right = Math.min(width, Math.ceil(Math.max(...boxes.map((box) => box.right)) + margin));
  const bottom = Math.min(height, Math.ceil(Math.max(...boxes.map((box) => box.bottom)) + margin));
  if (right <= x || bottom <= y) return null;
  const box = motion.getBoundingClientRect();
  const style = getComputedStyle(motion);
  return { x, y, width: right - x, height: bottom - y, em, centerX: box.left + box.width / 2, centerY: box.top + box.height / 2, by,
    ...(around && { area: around, size: { width: parseFloat(style.width) / em, height: parseFloat(style.height) / em } }), ...(item.shape && { ink: [ink.offsetWidth, ink.offsetHeight] }) };
};

window.drawGraphic = async ({ svg, width, height }) => {
  stage.style.width = `${width}px`;
  stage.style.height = `${height}px`;
  const image = new Image(width, height);
  image.style.display = 'block';
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode().catch(() => { throw new Error('This drawing could not be read. Check that the SVG is complete.'); });
  stage.replaceChildren(image);
  return { x: 0, y: 0, width, height };
};
