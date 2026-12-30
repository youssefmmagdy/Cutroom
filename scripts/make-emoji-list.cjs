// Turns Google's list of animated emoji into the short one that is in the app. Only for the people who build Cutroom:
// node scripts/make-emoji-list.cjs <api.json from https://googlefonts.github.io/noto-emoji-animation/data/api.json>
const fs = require('node:fs');
const path = require('node:path');

const { icons } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const tone = /^1f3f[b-f]$/;
const parts = ({ codepoint }) => codepoint.split('_');
const words = ({ tags }) => tags.join(' ').replaceAll(':', ' ').replace(/[^a-z0-9+ -]/gi, '').trim().split(/\s+/).map((word) => word.replaceAll('-', ' '));
// Google puts faces, hearts and hands into one group. Three are easier to look through.
function groupOf(icon) {
  const [group] = icon.categories;
  if (group === 'Flags') return 'Travel and places';
  if (group === 'People') return 'Hands and people';
  if (!group.startsWith('Smileys')) return group;
  const code = parseInt(parts(icon)[0], 16);
  const name = words(icon)[0];
  if (/^(star|glowing star|sparkles|electricity|collision|fight|hole|fire|100|party popper|confetti ball)$/.test(name)) return 'Activities and events';
  if (code >= 0x1f600 && code <= 0x1f64a || code >= 0x1f910 && code <= 0x1f917 && code !== 0x1f918 || /face|cat|monkey/.test(name)) return 'Faces';
  if (/heart|cupid|love letter|^kiss$/.test(name) && !/heart hands|anatomical/.test(name)) return 'Hearts';
  const known = icons.filter(({ categories }) => categories[0].startsWith('Smileys')).sort((a, b) => b.popularity - a.popularity);
  return known.indexOf(icon) < known.findIndex((other) => words(other)[0] === 'star') ? 'Faces' : 'Hands and people';
}
const sorted = icons.slice().sort((a, b) => b.popularity - a.popularity);
const toned = new Set(sorted.filter((icon) => tone.test(parts(icon)[1])).map((icon) => parts(icon)[0]));
const groups = {};
for (const icon of sorted) {
  const code = parts(icon);
  const tones = code.filter((part) => tone.test(part)).length;
  // The five skin tones of one emoji follow from the emoji itself. Only two hands of different tones need a line of their own.
  if (tones === 1) continue;
  (groups[groupOf(icon)] ??= []).push([icon.codepoint.replaceAll('_', '-'), ...words(icon)].join(',') + (!tones && toned.has(code[0]) ? ';' : ''));
}
const order = ['Faces', 'Hearts', 'Hands and people', 'Animals and nature', 'Food and drink', 'Activities and events', 'Travel and places', 'Objects', 'Symbols'];
const text = `// Made by scripts/make-emoji-list.cjs from Google's list of Noto Animated Emoji (CC BY 4.0), the most popular ones first.
// Each one: its code, its name and more words that find it. A semicolon says that it comes in five skin tones.
export const emojiList = {
${order.map((name) => `  ${/ /.test(name) ? `'${name}'` : name}: '${groups[name].join('|')}'`).join(',\n')}
};
`;
fs.writeFileSync(path.join(__dirname, '../src/renderer/emoji-list.js'), text);
console.log(Object.entries(groups).map(([name, list]) => `${name} ${list.length}`).join(', '), `${text.length} bytes`);
