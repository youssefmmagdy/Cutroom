// More movements for texts: how they come and go, and what they do while they are shown.
// `at(motion, progress, part)` changes `motion` for a progress from 0 (away) to 1 (in place). `part` is the letter, word or line that
// moves: { index, count, side }, with `side` from -1 (first) to 1 (last). A text that moves as a whole is one part.
// Besides what older movements use, a motion may have:
//   high, skew      height and slant                     pivot   the point it turns around, from the middle, in parts of its size
//   clip            what is seen of it, as points from 0 to 1 over its box      across, down   a way in parts of its size
//   slot            the clip stays where it is while the text moves through it
//   fringe, light   red and blue edges, brightness       bar     a bar over the text: [left, top, right, bottom] from 0 to 1
import { landing } from './project-model.js';

const cap = (value) => Math.max(0, Math.min(1, value));
const slow = (progress) => 1 - (1 - cap(progress)) ** 3;
const even = (progress) => { const p = cap(progress); return p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; };
// Goes a little too far and comes back.
const over = (progress, more = 1.7) => { const back = cap(progress) - 1; return 1 + (more + 1) * back ** 3 + more * back ** 2; };
const spring = (progress, turns = 3) => progress >= 1 ? 1 : 1 - Math.cos(cap(progress) * Math.PI * 2 * turns) * (1 - cap(progress)) ** 2.2;
// Always the same number for the same part, so the preview and the export agree.
const chance = (index, more = 0) => { const value = Math.sin((index + 1) * 127.1 + more * 311.7) * 43758.5453; return value - Math.floor(value); };
const tick = (progress, length, rate = 15) => Math.floor(progress * length * rate + 0.0001);
const rect = (left, top, right, bottom) => [[left, top], [right, top], [right, bottom], [left, bottom]];
const show = (motion, progress, until = 0.35) => { motion.opacity *= cap(progress / until); };

const by = (level, overlap, order) => ({ by: level, overlap, ...(order && { order }) });
const wipe = (points) => (motion, p) => { if (p < 1) motion.clip = points(even(p)); };
const slot = (across, down) => (motion, p) => { if (p >= 1) return; const away = 1 - slow(p); Object.assign(motion, { across: across * away, down: down * away, slot: true, clip: rect(0, 0, 1, 1) }); };
// Bars from one side to the other as one line of points, joined by lines without width.
const slats = (count, open, upright) => {
  const points = Array.from({ length: count }, (_, index) => [index / count, (index + open) / count]).flatMap(([from, to]) => [[0, from], [1, from], [1, to], [0, to], [0, from]]);
  return upright ? points.map(([x, y]) => [y, x]) : points;
};
const circle = (size) => Array.from({ length: 48 }, (_, index) => [0.5 + Math.cos(index * Math.PI / 24) * size, 0.5 + Math.sin(index * Math.PI / 24) * size]);

// `name` is for coming, `gone` for leaving. Without `gone` it is no way to leave.
export const textMoves = {
  // Uncovered
  wipeRight: { group: 'Uncovered', name: 'Uncovered to the right', gone: 'Covered from the right', time: 0.7, at: wipe((e) => rect(0, 0, e, 1)) },
  wipeLeft: { group: 'Uncovered', name: 'Uncovered to the left', gone: 'Covered from the left', time: 0.7, at: wipe((e) => rect(1 - e, 0, 1, 1)) },
  wipeDown: { group: 'Uncovered', name: 'Uncovered downwards', gone: 'Covered from below', time: 0.6, at: wipe((e) => rect(0, 0, 1, e)) },
  wipeUp: { group: 'Uncovered', name: 'Uncovered upwards', gone: 'Covered from above', time: 0.6, at: wipe((e) => rect(0, 1 - e, 1, 1)) },
  openMiddle: { group: 'Uncovered', name: 'Curtain opens', gone: 'Curtain closes', time: 0.7, at: wipe((e) => rect(0.5 - e / 2, 0, 0.5 + e / 2, 1)) },
  openFlat: { group: 'Uncovered', name: 'Slit opens', gone: 'Slit closes', time: 0.6, at: wipe((e) => rect(0, 0.5 - e / 2, 1, 0.5 + e / 2)) },
  iris: { group: 'Uncovered', name: 'Circle opens', gone: 'Circle closes', time: 0.7, at: wipe((e) => circle(e * 0.75)) },
  diagonal: { group: 'Uncovered', name: 'Slanted uncover', gone: 'Slanted cover', time: 0.7, at: wipe((e) => [[0, 0], [e * 1.4, 0], [e * 1.4 - 0.4, 1], [0, 1]].map(([x, y]) => [Math.max(0, x), y])) },
  blinds: { group: 'Uncovered', name: 'Blinds', gone: 'Blinds close', time: 0.7, at: wipe((e) => slats(6, e)) },
  fence: { group: 'Uncovered', name: 'Upright blinds', gone: 'Upright blinds close', time: 0.7, at: wipe((e) => slats(10, e, true)) },
  uncoverLetters: { group: 'Uncovered', name: 'Letter by letter', gone: 'Covered by letter', time: 0.9, parts: by('letter', 0.3), at: wipe((e) => rect(0, 0, e, 1)) },
  // Out of a line
  slotUp: { group: 'Out of a line', name: 'Up from a line', gone: 'Down behind a line', time: 0.6, at: slot(0, 1) },
  slotDown: { group: 'Out of a line', name: 'Down from a line', gone: 'Up behind a line', time: 0.6, at: slot(0, -1) },
  slotRight: { group: 'Out of a line', name: 'Out of the left edge', gone: 'Into the left edge', time: 0.7, at: slot(-1, 0) },
  slotLeft: { group: 'Out of a line', name: 'Out of the right edge', gone: 'Into the right edge', time: 0.7, at: slot(1, 0) },
  slotLetters: { group: 'Out of a line', name: 'Letters rise up', gone: 'Letters sink down', time: 0.9, parts: by('letter', 0.8), at: slot(0, 1) },
  slotWords: { group: 'Out of a line', name: 'Words rise up', gone: 'Words sink down', time: 0.9, parts: by('word', 0.6), at: slot(0, 1) },
  slotLines: { group: 'Out of a line', name: 'Lines rise up', gone: 'Lines sink down', time: 0.9, parts: by('line', 0.5), at: slot(0, 1) },
  slotZip: { group: 'Out of a line', name: 'Zip', gone: 'Unzip', time: 0.9, parts: by('letter', 0.75), at(motion, p, { index }) { slot(0, index % 2 ? 1 : -1)(motion, p); } },
  // Letters
  wave: { group: 'Letters', name: 'Wave', gone: 'Wave away', time: 1, parts: by('letter', 0.82), at(motion, p) { motion.y += (1 - over(p, 3)) * 0.9; show(motion, p); } },
  cascade: { group: 'Letters', name: 'Falling letters', gone: 'Letters fly up', time: 1.1, parts: by('letter', 0.78), at(motion, p) { motion.y -= 1.7 * (1 - landing(cap(p))); show(motion, p, 0.2); } },
  scatter: { group: 'Letters', name: 'Fly together', gone: 'Fly apart', time: 1, parts: by('letter', 0.75, 'mixed'), at(motion, p, { index }) {
    const away = 1 - slow(p); motion.x += (chance(index) - 0.5) * 9 * away; motion.y += (chance(index, 1) - 0.5) * 7 * away; motion.angle += (chance(index, 2) - 0.5) * 6 * away; show(motion, p, 0.5); } },
  spiral: { group: 'Letters', name: 'Spiral', gone: 'Spiral away', time: 1.2, parts: by('letter', 0.85), at(motion, p) { const away = 1 - slow(p); motion.x += Math.cos(away * 7) * 3 * away; motion.y += Math.sin(away * 7) * 3 * away; motion.angle += away * 5; motion.scale *= 1 - 0.8 * away; show(motion, p); } },
  popcorn: { group: 'Letters', name: 'Popcorn', gone: 'Pop, pop, gone', time: 1, parts: by('letter', 0.7, 'mixed'), at(motion, p) { motion.scale *= Math.max(0.01, over(p, 4)); } },
  rubber: { group: 'Letters', name: 'Rubber letters', gone: 'Rubber letters out', time: 1.2, parts: by('letter', 0.85), at(motion, p) { const now = spring(p, 2); motion.high *= Math.max(0.02, now); motion.wide *= Math.max(0.3, 2 - now); motion.pivot = [0, 0.4]; show(motion, p, 0.1); } },
  focusLetters: { group: 'Letters', name: 'Into focus', gone: 'Out of focus', time: 1.1, parts: by('letter', 0.8, 'mixed'), at(motion, p) { motion.blur = 0.45 * (1 - cap(p)) ** 2; motion.opacity *= cap(p); } },
  closing: { group: 'Letters', name: 'Letters close up', gone: 'Letters drift apart', time: 0.8, parts: by('letter', 1), at(motion, p, { side }) { motion.x += side * 3.4 * (1 - slow(p)); motion.opacity *= cap(p * 1.3); } },
  unfold: { group: 'Letters', name: 'Out of the middle', gone: 'Into the middle', time: 0.7, parts: by('letter', 1), at(motion, p, { side, count }) { const away = 1 - over(p, 1.2); motion.x -= side * count * 0.24 * away; motion.scale *= 1 - 0.4 * cap(away); show(motion, p); } },
  turnLetters: { group: 'Letters', name: 'Turning letters', gone: 'Letters turn away', time: 1, parts: by('letter', 0.75), at(motion, p) { motion.wide *= Math.sin(slow(p) * Math.PI / 2 * 5) || 0.001; show(motion, p, 0.15); } },
  flipLetters: { group: 'Letters', name: 'Letters fold up', gone: 'Letters fold down', time: 1, parts: by('letter', 0.75), at(motion, p) { motion.high *= Math.max(0.01, over(p, 2.4)); motion.pivot = [0, 0.35]; motion.skew = 0.7 * (1 - slow(p)); show(motion, p, 0.15); } },
  frontLetters: { group: 'Letters', name: 'From the front', gone: 'To the front', time: 1, parts: by('letter', 0.75), at(motion, p) { const away = 1 - slow(p); motion.scale *= 1 + 4 * away; motion.blur = 0.12 * away; motion.opacity *= cap(p * 1.6); } },
  rolling: { group: 'Letters', name: 'Rolling letters', gone: 'Letters roll away', time: 1.2, parts: by('letter', 0.85), at(motion, p) { const away = 1 - slow(p); motion.x -= 5 * away; motion.angle -= 9 * away; show(motion, p); } },
  bubbles: { group: 'Letters', name: 'Rising bubbles', gone: 'Sinking bubbles', time: 1.5, parts: by('letter', 0.8, 'mixed'), at(motion, p, { index }) { const away = 1 - slow(p); motion.y += (1 + chance(index) * 2) * away; motion.x += Math.sin(p * 9 + index) * 0.2 * away; motion.scale *= 1 - 0.6 * away; motion.opacity *= cap(p); } },
  rain: { group: 'Letters', name: 'Rain', gone: 'Up like rain', time: 1.1, parts: by('letter', 0.72, 'mixed'), at(motion, p) { const away = 1 - slow(p); motion.y -= 5 * away; motion.high *= 1 + 1.5 * away; motion.opacity *= cap(p * 2); } },
  // Words and lines
  springWords: { group: 'Words and lines', name: 'Springing words', gone: 'Words shrink away', time: 1.1, parts: by('word', 0.6), at(motion, p) { motion.scale *= Math.max(0.01, spring(p, 1.6)); show(motion, p, 0.1); } },
  standUp: { group: 'Words and lines', name: 'Words stand up', gone: 'Words lie down', time: 1, parts: by('word', 0.55), at(motion, p) { motion.high *= Math.max(0.01, over(p, 2)); motion.pivot = [0, 0.5]; show(motion, p, 0.1); } },
  meet: { group: 'Words and lines', name: 'Meet in the middle', gone: 'Part from the middle', time: 0.8, parts: by('word', 1), at(motion, p, { side }) { const away = 1 - slow(p); motion.x += (side || -1) * 8 * away; motion.blur = 0.12 * away; show(motion, p, 0.5); } },
  slantLines: { group: 'Words and lines', name: 'Lines from both sides', gone: 'Lines to both sides', time: 0.8, parts: by('line', 0.8), at(motion, p, { index }) { const away = 1 - over(p, 1); const way = index % 2 ? 1 : -1; motion.x += way * 7 * away; motion.skew = way * 0.9 * away; show(motion, p, 0.4); } },
  heavyWords: { group: 'Words and lines', name: 'Heavy words', gone: 'Words jump away', time: 1.1, parts: by('word', 0.4), at(motion, p) {
    const fall = cap(p / 0.55); const flat = p > 0.55 ? Math.sin((p - 0.55) / 0.45 * Math.PI) * (1 - p) * 1.6 : 0; motion.y -= 4 * (1 - fall ** 2); motion.high *= 1 - flat; motion.wide *= 1 + flat * 0.6; motion.pivot = [0, 0.4]; show(motion, p, 0.2); } },
  stampWords: { group: 'Words and lines', name: 'Stamped words', gone: 'Words lift off', time: 1, parts: by('word', 0.15), at(motion, p) { const away = (1 - cap(p / 0.5)) ** 2; motion.scale *= 1 + 1.5 * away; motion.angle += 0.25 * away; show(motion, p, 0.25); } },
  dimWords: { group: 'Words and lines', name: 'Words light up', time: 1.2, parts: by('word', 0.4), at(motion, p) { motion.opacity *= 0.22 + 0.78 * cap(p); } },
  swayWords: { group: 'Words and lines', name: 'Words swing in', gone: 'Words swing out', time: 1.3, parts: by('word', 0.65), at(motion, p) { motion.angle += 1.5 * (1 - spring(p, 1.5)); motion.pivot = [0, -0.6]; show(motion, p, 0.2); } },
  // The whole text
  stamp: { group: 'The whole text', name: 'Stamp', gone: 'Lift off', time: 0.55, at(motion, p) {
    const hit = 0.45; const away = (1 - cap(p / hit)) ** 2; motion.scale *= 1 + 2.4 * away; motion.angle -= 0.3 * away;
    if (p > hit && p < 1) { const rest = 1 - (p - hit) / (1 - hit); motion.x += Math.sin(p * 60) * 0.1 * rest; motion.y += Math.cos(p * 47) * 0.1 * rest; } show(motion, p, 0.25); } },
  hinge: { group: 'The whole text', name: 'Hinge', gone: 'Falls off its hinge', time: 1.1, at(motion, p) { motion.angle += 1.45 * (1 - spring(p, 1.6)); motion.pivot = [-0.5, -0.5]; show(motion, p, 0.15); } },
  hangingSign: { group: 'The whole text', name: 'Hanging sign', gone: 'Swings away', time: 1.3, at(motion, p) { motion.angle += 0.7 * (1 - spring(p, 2.2)); motion.y -= 3 * (1 - slow(p * 2.5)); motion.pivot = [0, -1.6]; show(motion, p, 0.2); } },
  unroll: { group: 'The whole text', name: 'Unrolls downwards', gone: 'Rolls up', time: 0.6, at(motion, p) { motion.high *= Math.max(0.01, over(p, 1.4)); motion.pivot = [0, -0.5]; show(motion, p, 0.2); } },
  door: { group: 'The whole text', name: 'Opens like a door', gone: 'Closes like a door', time: 0.6, at(motion, p) { motion.wide *= Math.max(0.01, slow(p)); motion.skew = 0; motion.pivot = [-0.5, 0]; motion.high *= 1 + 0.25 * (1 - slow(p)); show(motion, p, 0.2); } },
  skid: { group: 'The whole text', name: 'Skids in', gone: 'Skids out', time: 0.9, at(motion, p) { const go = cap(p / 0.45); motion.x -= 9 * (1 - slow(go)); motion.skew = p < 0.45 ? -0.7 * go : 0.8 * Math.cos((p - 0.45) * 16) * (1 - (p - 0.45) / 0.55) ** 2 * 0.8; motion.pivot = [0, 0.5]; show(motion, p, 0.2); } },
  jelly: { group: 'The whole text', name: 'Jelly', gone: 'Jelly out', time: 0.9, at(motion, p) { const off = Math.cos(cap(p) * 16) * (1 - cap(p)) ** 2; motion.wide *= 1 + 0.5 * off; motion.high *= 1 - 0.5 * off; show(motion, p, 0.2); } },
  oldTv: { group: 'The whole text', name: 'Old TV on', gone: 'Old TV off', time: 0.5, at(motion, p) { const away = p < 1; motion.wide *= Math.max(0.02, slow(p / 0.45)); motion.high *= p < 0.45 ? 0.1 : 0.1 + 0.9 * slow((p - 0.45) / 0.55); if (away) motion.light = 1 + 2 * (1 - p); } },
  // Light and errors
  neonOn: { group: 'Light and errors', name: 'Neon switches on', gone: 'Neon switches off', time: 1.1, parts: by('letter', 0.55, 'mixed'), at(motion, p, { index }) { if (p < 1) motion.opacity *= p > 0.7 || chance(index, tick(p, 0.7)) > 0.55 && p > 0.1 ? 1 : 0.08; } },
  glitchIn: { group: 'Light and errors', name: 'Glitch', gone: 'Glitch away', time: 0.6, at(motion, p) {
    if (p >= 1) return; const step = tick(p, 0.6, 18); const strong = 1 - p * 0.7; motion.fringe = (chance(step) - 0.3) * 0.22 * strong; motion.x += (chance(step, 1) - 0.5) * 0.9 * strong; motion.skew = (chance(step, 2) - 0.5) * 0.7 * strong;
    const [from, tall] = [chance(step, 3) * 0.6, 0.15 + chance(step, 4) * 0.25]; if (step % 3 !== 2) motion.clip = [[0, 0], [1, 0], [1, from], [0, from], [0, from + tall], [1, from + tall], [1, 1], [0, 1]]; motion.opacity *= p < 0.12 ? 0 : 1; } },
  signal: { group: 'Light and errors', name: 'Bad signal', gone: 'Signal lost', time: 0.9, parts: by('word', 0.7, 'mixed'), at(motion, p, { index }) { if (p >= 1) return; const step = tick(p, 0.7); motion.opacity *= chance(index, step) < p + 0.15 ? 1 : 0; motion.y += (chance(index, step + 40) - 0.5) * 0.7 * (1 - p); motion.fringe = 0.09 * (1 - p); } },
  lightPass: { group: 'Light and errors', name: 'Light passes', gone: 'Light goes out', time: 1.2, parts: by('letter', 0.8), at(motion, p) { if (p < 1) { motion.light = 1 + 1.6 * Math.sin(cap(p) * Math.PI); motion.blur = 0.1 * (1 - p); motion.scale *= 1 + 0.22 * Math.sin(cap(p) * Math.PI); motion.opacity *= cap(p * 1.5); } } },
  barRight: { group: 'Light and errors', name: 'Highlight sweep', gone: 'Highlight sweep out', time: 0.8, at(motion, p) { if (p >= 1) return; const [to, from] = [even(p / 0.5), even((p - 0.5) / 0.5)]; motion.bar = [from, 0, to, 1]; motion.clip = rect(0, 0, from, 1); } },
  barLine: { group: 'Light and errors', name: 'Line, then text', gone: 'Text, then line', time: 0.9, at(motion, p) {
    if (p >= 1) return; const half = even(p / 0.4) / 2; const fade = cap((1 - p) / 0.2); motion.bar = [0.5 - half * fade, 0.95, 0.5 + half * fade, 1]; const away = 1 - slow((p - 0.35) / 0.65); Object.assign(motion, { down: away, slot: true, clip: rect(0, 0, 1, 0.95) }); } },
  barBlock: { group: 'Light and errors', name: 'Block opens', gone: 'Block closes', time: 0.8, at(motion, p) { if (p >= 1) return; if (p < 0.45) { const half = even(p / 0.45) / 2; motion.bar = [0.5 - half, 0, 0.5 + half, 1]; motion.opacity = 0; } else { const e = even((p - 0.45) / 0.55); motion.bar = [0, e, 1, 1]; motion.clip = rect(0, 0, 1, e); } } },
  // Typed. These change what is written and move nothing.
  typeCursor: { group: 'Typed', name: 'Typing with a cursor', gone: 'Deleted', typing: 'bar' },
  typeBlock: { group: 'Typed', name: 'Computer terminal', gone: 'Deleted, block', typing: 'block' },
  scramble: { group: 'Typed', name: 'Scramble', gone: 'Scramble away', time: 1, change: 'scramble' },
  decode: { group: 'Typed', name: 'Decoded', gone: 'Encoded', time: 1.1, change: 'decode' },
  splitFlap: { group: 'Typed', name: 'Departure board', gone: 'Board clears', time: 1.3, change: 'splitFlap' }
};

// Rounds that repeat: `at` gets how far the round is, from 0 to 1.
const round = (phase) => Math.sin(phase * 2 * Math.PI);
const bump = (phase, from, long) => { const at = (phase - from) / long; return at > 0 && at < 1 ? Math.sin(at * Math.PI) : 0; };
// One part after another has its moment, then all of them rest.
const turnOf = (phase, { index, count }, wide = 2.5) => bump(phase, index / (count + wide), wide / (count + wide));
export const textLoops = {
  waveLetters: { group: 'Letters', name: 'Wave', time: 1.4, parts: by('letter', 0.91), at(motion, phase) { motion.y += round(phase) * 0.14; } },
  jumpOne: { group: 'Letters', name: 'One jumps after another', time: 1.8, parts: by('letter', 1), at(motion, phase, part) { motion.y -= turnOf(phase, part) * 0.5; } },
  ripple: { group: 'Letters', name: 'Ripple', time: 1.8, parts: by('letter', 1), at(motion, phase, part) { motion.scale *= 1 + turnOf(phase, part, 4) * 0.35; } },
  lightLetters: { group: 'Letters', name: 'Light passes', time: 1.8, parts: by('letter', 1), at(motion, phase, part) { motion.opacity *= 0.5 + 0.5 * turnOf(phase, part, 5); } },
  dance: { group: 'Letters', name: 'Dancing letters', time: 0.9, parts: by('letter', 1), at(motion, phase, { index }) { motion.angle += round(phase) * (index % 2 ? 0.22 : -0.22); motion.y += Math.abs(round(phase)) * -0.08; } },
  flipOne: { group: 'Letters', name: 'Letters flip in turn', time: 2.2, parts: by('letter', 1), at(motion, phase, { index, count }) { const at = cap((phase - index / (count + 3)) * (count + 3) / 3); motion.wide *= Math.cos(at * 2 * Math.PI) || 0.001; } },
  stretchLetters: { group: 'Letters', name: 'Equalizer', time: 1, parts: by('letter', 1), at(motion, phase, { index }) { motion.high *= 1 + 0.35 * round(phase + chance(index)) * (0.5 + chance(index, 1) / 2); motion.pivot = [0, 0.35]; } },
  drift: { group: 'Letters', name: 'Floating letters', time: 3, parts: by('letter', 1), at(motion, phase, { index }) { motion.x += round(phase + chance(index)) * 0.07; motion.y += round(phase + chance(index, 1)) * 0.13; motion.angle += round(phase + chance(index, 2)) * 0.09; } },
  nervous: { group: 'Letters', name: 'Nervous letters', time: 1, parts: by('letter', 1), at(motion, phase, { index }) { const step = tick(phase, 1, 12); motion.x += (chance(index, step) - 0.5) * 0.09; motion.y += (chance(index, step + 20) - 0.5) * 0.11; motion.angle += (chance(index, step + 40) - 0.5) * 0.12; } },
  accordion: { group: 'Letters', name: 'Accordion', time: 2, parts: by('letter', 1), at(motion, phase, { side, count }) { motion.x += side * count * 0.035 * (1 - Math.cos(phase * 2 * Math.PI)) / 2; } },
  brokenNeon: { group: 'Letters', name: 'Broken neon', time: 2.5, parts: by('letter', 1), at(motion, phase, { index, count }) { const step = tick(phase, 2.5, 16); if (index === Math.floor(count * 0.6) || index === Math.floor(count * 0.2) && phase > 0.6) motion.opacity *= chance(7, step) > 0.45 ? 1 : 0.15; } },
  wordBeat: { group: 'Words', name: 'Word by word', time: 1.8, parts: by('word', 1), at(motion, phase, part) { motion.scale *= 1 + turnOf(phase, part, 0.6) * 0.2; } },
  wordWave: { group: 'Words', name: 'Boats on water', time: 2.4, parts: by('word', 0.72), at(motion, phase) { motion.y += round(phase) * 0.12; motion.angle += round(phase + 0.25) * 0.07; } },
  wordBlink: { group: 'Words', name: 'Blinking in turn', time: 1.2, parts: by('word', 1), at(motion, phase, { index }) { motion.opacity *= (phase < 0.5) === (index % 2 === 0) ? 1 : 0.25; } },
  glitchLoop: { group: 'The whole text', name: 'Glitch', time: 2, at(motion, phase) { const step = tick(phase, 2, 14); if (phase > 0.3 && phase < 0.42 || phase > 0.72 && phase < 0.8) { motion.fringe = (chance(step) - 0.4) * 0.2; motion.x += (chance(step, 1) - 0.5) * 0.35; motion.skew = (chance(step, 2) - 0.5) * 0.4; } } },
  jellyLoop: { group: 'The whole text', name: 'Jelly', time: 0.9, at(motion, phase) { motion.wide *= 1 + round(phase) * 0.08; motion.high *= 1 - round(phase) * 0.1; } },
  ball: { group: 'The whole text', name: 'Rubber ball', time: 0.8, at(motion, phase) { const up = 4 * phase * (1 - phase); motion.y -= up * 0.55; const flat = cap(1 - up * 5); motion.high *= 1 - flat * 0.22; motion.wide *= 1 + flat * 0.14; motion.pivot = [0, 0.45]; } },
  grass: { group: 'The whole text', name: 'In the wind', time: 2.2, at(motion, phase) { motion.skew = round(phase) * 0.22 + round(phase * 2) * 0.05; motion.pivot = [0, 0.4]; } },
  circles: { group: 'The whole text', name: 'Small circles', time: 1.6, at(motion, phase) { motion.x += Math.cos(phase * 2 * Math.PI) * 0.14; motion.y += Math.sin(phase * 2 * Math.PI) * 0.14; } },
  signSwing: { group: 'The whole text', name: 'Hanging sign', time: 2, at(motion, phase) { motion.angle += round(phase) * 0.07; motion.pivot = [0, -1.4]; } },
  focusLoop: { group: 'The whole text', name: 'In and out of focus', time: 2.6, at(motion, phase) { motion.blur = 0.13 * bump(phase, 0.35, 0.5); } }
};

// Which parts move, from what the user chose and what the movement brings along. `all` moves the whole text in any case.
function partsOf(kind, own) {
  if (own?.by) return own.by === 'all' ? { ...own, by: undefined } : { ...own, time: own.time ?? kind?.time };
  return kind?.parts ? { ...kind.parts, time: own?.time ?? kind.time } : own;
}
const chosen = new WeakMap();
export function partsIn(look) {
  if (!chosen.has(look)) chosen.set(look, { in: partsOf(textMoves[look.animation], look.inParts), out: partsOf(textMoves[look.exit], look.outParts), loop: partsOf(textLoops[look.loop?.kind], look.loopParts) });
  return chosen.get(look);
}
export const movesInParts = (look) => { const { in: come, out, loop } = partsIn(look); return Boolean(look.animation !== 'none' && come?.by || look.exit && out?.by || look.loop && loop?.by); };

// Letters that take the place of others for a while, from the same script, so the line keeps its direction.
const alphabets = ['ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz', '0123456789', 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي', '٠١٢٣٤٥٦٧٨٩'].map((list) => [...list]);
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
// The text while its letters still change. It keeps its length, so every word stays at its place in the text.
export function changedText(text, kind, progress, elapsed) {
  if (progress >= 1) return text;
  const step = Math.floor(elapsed * 15 + 0.0001);
  let index = 0;
  return [...graphemes.segment(text)].map(({ segment }) => {
    const at = index++;
    const list = segment.length === 1 && alphabets.find((letters) => letters.includes(segment));
    if (!list) return segment;
    const until = 0.15 + 0.85 * (kind === 'scramble' ? chance(at) : at / Math.max(1, text.length - 1)) * 0.98;
    if (progress >= until) return segment;
    if (kind === 'decode') return (/[\u0600-\u06ff]/.test(segment) ? '٠١' : '01')[chance(at, step) < 0.5 ? 0 : 1];
    if (kind === 'splitFlap') return list[(list.indexOf(segment) + 400 - Math.ceil((until - progress) * 18)) % list.length];
    return list[Math.floor(chance(at, step) * list.length)];
  }).join('');
}

// How much of the box around the text belongs to it when it is cut: shadows and outlines stay, but a text comes out right at its line.
const roomOf = ({ slot: tight, bar }, near) => tight ? 0.16 + 0.5 * near : bar ? 0.3 : 0.7;
// The same movement in font sizes for a box { x0, y0, x1, y1 }: its own way, the point it turns around and the points of the cut.
export function fitted(motion, { x0, y0, x1, y1 }) {
  const room = roomOf(motion, 1 - Math.min(1, Math.abs(motion.across ?? 0) + Math.abs(motion.down ?? 0)) ** 0.25);
  const [wide, high] = [x1 - x0 + 2 * room, y1 - y0 + 2 * room];
  const [right, down] = [(motion.across ?? 0) * wide, (motion.down ?? 0) * high];
  const spot = ([x, y]) => [x0 - room + x * wide, y0 - room + y * high];
  return { right, down, pivot: motion.pivot ? [(x0 + x1) / 2 + motion.pivot[0] * (x1 - x0), (y0 + y1) / 2 + motion.pivot[1] * (y1 - y0)] : undefined,
    clip: motion.clip?.map(spot).map(([x, y]) => motion.slot ? [x - right, y - down] : [x, y]),
    bar: motion.bar && [...spot(motion.bar.slice(0, 2)), ...spot(motion.bar.slice(2))] };
}
export const needsBox = ({ clip, pivot, bar, across, down }) => Boolean(clip || pivot || bar || across || down);
export const motionFilter = ({ blur, fringe, light }, size = 1, unit = 'em') => [blur && `blur(${blur * size}${unit})`, light && light !== 1 && `brightness(${light})`,
  fringe && `drop-shadow(${-fringe * size}${unit} 0 0 #ff2a5fcc) drop-shadow(${fringe * size}${unit} 0 0 #19e3ffcc)`].filter(Boolean).join(' ');
