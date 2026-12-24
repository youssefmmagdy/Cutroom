import { createTextBlock } from './text-layer.js';

const stage = document.getElementById('stage');

// Puts one caption or title on the page. Returns the whole pixels it covers and what an entrance animation moves around.
window.drawText = async ({ width, height, item, appearance, state }) => {
  stage.style.width = `${width}px`;
  stage.style.height = `${height}px`;
  await document.fonts.load(`700 20px "${appearance.font}"`, item.text).catch(() => {});
  const block = createTextBlock();
  block.paintState(item, appearance, { ...state, entering: 1 });
  stage.replaceChildren(block.element);
  const { ink, motion } = block;
  const boxes = [...ink.getClientRects(), ...[...ink.children].flatMap((run) => [...run.getClientRects()])]
    .filter((box) => box.width && box.height);
  if (!boxes.length) return null;
  const em = parseFloat(getComputedStyle(motion).fontSize);
  // Leave room for outlines, shadows and letters that reach outside their line.
  const margin = Math.ceil(parseFloat(getComputedStyle(ink).fontSize) * 0.9);
  const x = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.left)) - margin));
  const y = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.top)) - margin));
  const right = Math.min(width, Math.ceil(Math.max(...boxes.map((box) => box.right)) + margin));
  const bottom = Math.min(height, Math.ceil(Math.max(...boxes.map((box) => box.bottom)) + margin));
  if (right <= x || bottom <= y) return null;
  const box = motion.getBoundingClientRect();
  return { x, y, width: right - x, height: bottom - y, em, centerX: box.left + box.width / 2, centerY: box.top + box.height / 2 };
};
