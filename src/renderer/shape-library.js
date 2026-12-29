// Drawn stickers: marks, arrows, bubbles and plain shapes. Each one becomes a picture with a clear background,
// so it can be moved, resized, turned, masked and animated like any other picture.
import { drawingGroups, moreDrawings } from './shape-drawings.js';

const pen = (width, path) => (color) => `<g fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${path}</g>`;
const solid = (path) => (color) => `<g fill="${color}">${path}</g>`;
const outlined = (path) => (color) => `<g fill="${color}" stroke="#17131f" stroke-width="14" stroke-linejoin="round">${path}</g>`;

const rays = (count, inner, outer, middle = 300) => Array.from({ length: count }, (_, index) => {
  const angle = index * 2 * Math.PI / count;
  const [x, y] = [Math.cos(angle), Math.sin(angle)];
  return `<path d="M${(middle + x * inner).toFixed(0)} ${(middle + y * inner).toFixed(0)}L${(middle + x * outer).toFixed(0)} ${(middle + y * outer).toFixed(0)}"/>`;
}).join('');
const burst = (points, outer, inner) => Array.from({ length: points * 2 }, (_, index) => {
  const angle = index * Math.PI / points;
  const reach = index % 2 ? inner : outer;
  return `${(300 + Math.cos(angle) * reach).toFixed(0)} ${(300 + Math.sin(angle) * reach).toFixed(0)}`;
}).join(' ');

const drawings = {
  ring: ['Hand-drawn circle', 600, 420, pen(17, '<path d="M330 32C160 14 34 90 28 208c-6 116 122 186 284 182 158-4 262-82 260-190C570 96 446 24 268 44 200 52 150 72 118 100"/>')],
  curve: ['Curved arrow', 600, 460, pen(20, '<path d="M40 70c190-60 400 30 440 290"/><path d="M388 294c36 26 66 58 96 108 10-54 30-96 74-138"/>')],
  arrow: ['Arrow', 640, 260, pen(24, '<path d="M30 140c170-22 360-22 560-8"/><path d="M480 34c36 40 72 70 118 98-52 22-90 52-122 94"/>')],
  down: ['Arrow down', 260, 560, pen(24, '<path d="M126 30c16 150 16 310 4 486"/><path d="M34 404c36 36 66 72 96 118 22-52 52-90 94-122"/>')],
  underline: ['Underline', 700, 130, pen(20, '<path d="M24 60c220-32 430-38 652-28"/><path d="M110 104c160-20 320-24 470-16"/>')],
  wave: ['Wavy line', 700, 120, pen(18, '<path d="M20 64c36-54 74-54 110 0s74 54 110 0 74-54 110 0 74 54 110 0 74-54 110 0 74 54 110 0"/>')],
  cross: ['Cross out', 480, 480, pen(30, '<path d="M56 60c120 110 250 236 368 364"/><path d="M426 50C310 170 180 300 58 430"/>')],
  tick: ['Check mark', 540, 460, pen(34, '<path d="M44 252c56 44 100 92 142 158C260 260 360 140 498 44"/>')],
  sketchBox: ['Hand-drawn box', 640, 420, pen(16, '<path d="M36 44c190-14 380-16 566-6 8 116 6 222-2 340-190 14-376 14-562 4C28 268 28 160 36 44Z"/><path d="M28 62c200-12 380-12 590-4"/>')],
  shine: ['Attention lines', 600, 600, pen(22, rays(14, 190, 280))],
  badge: ['Starburst', 600, 600, solid(`<polygon points="${burst(18, 290, 236)}"/>`)],
  bubble: ['Speech bubble', 640, 520, outlined('<path d="M110 30h420c50 0 84 34 84 84v196c0 50-34 84-84 84H300l-130 100 22-100h-82c-50 0-84-34-84-84V114c0-50 34-84 84-84Z"/>')],
  thought: ['Thought bubble', 640, 560, outlined('<path d="M190 380C90 390 20 320 50 236 0 150 90 70 176 104 220 10 380 10 420 92c100-30 190 50 156 142 40 90-50 170-140 146-60 60-190 60-246 0Z"/><circle cx="150" cy="456" r="32"/><circle cx="82" cy="518" r="18"/>')],
  tape: ['Label', 640, 190, solid('<path d="M20 26l600-10-12 158-576 4Z"/>')],
  disc: ['Circle', 500, 500, solid('<circle cx="250" cy="250" r="240"/>')],
  square: ['Rounded square', 500, 500, solid('<rect x="10" y="10" width="480" height="480" rx="70"/>')],
  bar: ['Bar', 800, 160, solid('<rect x="6" y="6" width="788" height="148" rx="28"/>')],
  triangle: ['Triangle', 520, 460, solid('<path d="M260 12 508 448H12Z"/>')],
  heart: ['Heart', 560, 500, solid('<path d="M280 486C120 366 14 268 14 156 14 72 78 14 150 14c56 0 104 32 130 82 26-50 74-82 130-82 72 0 136 58 136 142 0 112-106 210-266 330Z"/>')],
  star: ['Star', 560, 540, solid('<path d="m280 12 82 172 188 24-138 130 36 188-168-92-168 92 36-188L10 208l188-24Z"/>')],
  frame: ['Rounded frame', 720, 720, (color) => `<rect x="16" y="16" width="688" height="688" rx="60" fill="none" stroke="${color}" stroke-width="28"/>`],
  focus: ['Focus corners', 640, 640, pen(24, '<path d="M24 170V24h146M470 24h146v146M616 470v146H470M170 616H24V470"/>')],
  ...moreDrawings
};
const inks = { red: '#ff3b3f', yellow: '#ffd83d', white: '#ffffff', green: '#7be36b', blue: '#3f8cff', black: '#17131f' };

// The drawing is made when it is needed: with every color there are hundreds.
export const shapes = Object.fromEntries(Object.entries(drawings).flatMap(([id, [name, width, height, draw]]) =>
  Object.entries(inks).map(([ink, color]) => [`${id}-${ink}`, { name: `${name}, ${ink}`, width, height, ink,
    get svg() { return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${draw(color)}</svg>`; } }])));
// The marks by what they are, those of the first list too.
const firstOnes = { arrows: ['arrow', 'curve', 'down'], lines: ['ring', 'underline', 'wave', 'sketchBox', 'focus', 'frame'], signs: ['tick', 'cross', 'shine', 'badge'], labels: ['bubble', 'thought', 'tape'], plain: ['disc', 'square', 'bar', 'triangle', 'heart', 'star'] };
export const shapeGroups = Object.entries(drawingGroups).map(([id, name]) => ({ name, marks: [...firstOnes[id] ?? [], ...Object.keys(moreDrawings).filter((mark) => moreDrawings[mark][4] === name)] }));
export const shapeNames = Object.fromEntries(Object.entries(drawings).map(([id, [name]]) => [id, name]));
export const shapeInks = inks;
