// Makes src/renderer/font-list.js: which fonts can be loaded, from where, how to check them, and what their names look like.
// Only for the people who build Cutroom, in two steps. The folder must not lie in the repository.
// 1. node scripts/make-font-list.cjs <folder>                             loads the fonts from github.com/google/fonts at one commit
// 2. node scripts/look.cjs scripts/make-font-list.cjs fonts=<folder>      draws their names on a page nobody sees, and writes the list
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const commit = 'd50d12f162efc7bde4ce60f64b03949c56c9f317';
const source = `https://raw.githubusercontent.com/google/fonts/${commit}/`;
const wanted = {
  'Arabic, clear': ['Cairo', 'Tajawal', 'Almarai', 'IBM Plex Sans Arabic', 'Readex Pro', 'Alexandria', 'Noto Kufi Arabic', 'Vazirmatn', 'Rubik', 'Mada', 'Zain', 'Beiruti', 'Kufam', 'Changa', 'El Messiri', 'Harmattan'],
  'Arabic, for titles': ['Lalezar', 'Rakkas', 'Marhey', 'Baloo Bhaijaan 2', 'Lemonada', 'Reem Kufi', 'Jomhuria', 'Katibeh', 'Mirza', 'Handjet', 'Blaka', 'Qahiri', 'Playpen Sans Arabic', 'Badeen Display'],
  'Arabic, written': ['Amiri', 'Aref Ruqaa', 'Noto Naskh Arabic', 'Markazi Text', 'Scheherazade New', 'Lateef', 'Gulzar', 'Ruwudu'],
  'Known from social videos': ['Montserrat', 'Bebas Neue', 'Anton', 'Poppins', 'Bangers', 'Oswald', 'Archivo Black', 'Luckiest Guy', 'Permanent Marker', 'Righteous', 'Bungee', 'Titan One', 'Lilita One', 'Fredoka', 'Alfa Slab One', 'Passion One', 'Russo One', 'Bowlby One', 'Rubik Mono One', 'League Spartan'],
  'Clear and modern': ['Lato', 'Raleway', 'Nunito', 'Work Sans', 'DM Sans', 'Space Grotesk', 'Barlow Condensed', 'Teko', 'Fjalla One', 'Unbounded', 'Syne'],
  'Elegant': ['Playfair Display', 'Abril Fatface', 'DM Serif Display', 'Cinzel', 'Cormorant Garamond', 'Lora'],
  'Handwriting': ['Pacifico', 'Lobster', 'Caveat', 'Dancing Script', 'Great Vibes', 'Satisfy', 'Sacramento', 'Shadows Into Light', 'Indie Flower', 'Amatic SC', 'Kalam'],
  'Playful and special': ['Press Start 2P', 'Orbitron', 'Special Elite', 'VT323', 'Monoton', 'Creepster', 'Black Ops One', 'Chewy', 'Staatliches', 'Courier Prime']
};

async function load(folder) {
  let total = 0;
  const get = async (place) => {
    const kept = path.join(folder, place.replaceAll('/', '~'));
    if (fs.existsSync(kept)) return fs.readFileSync(kept);
    let answer;
    for (let turn = 0; !answer; turn++) answer = await fetch(source + place.split('/').map(encodeURIComponent).join('/')).catch((error) => { if (turn > 3) throw error; });
    if (!answer.ok) return null;
    const data = Buffer.from(await answer.arrayBuffer());
    total += data.length;
    fs.writeFileSync(kept, data);
    return data;
  };
  const waiting = Object.entries(wanted).flatMap(([group, names]) => names.map((name) => [group, name]));
  const found = waiting.map(() => undefined);
  const one = async ([group, name]) => {
    const plain = name.toLowerCase().replaceAll(' ', '');
    let about;
    let license;
    for (license of ['ofl', 'apache']) if (about = await get(`${license}/${plain}/METADATA.pb`)) break;
    if (!about) return console.log(`No ${name}`);
    const text = about.toString('utf8');
    const faces = [...text.matchAll(/fonts \{([^}]*)\}/g)].map(([, part]) => ({ style: /style: "(\w+)"/.exec(part)[1], weight: Number(/weight: (\d+)/.exec(part)[1]), file: /filename: "([^"]+)"/.exec(part)[1] })).filter(({ style }) => style === 'normal');
    const reach = /axes \{\s*tag: "wght"\s*min_value: ([\d.]+)\s*max_value: ([\d.]+)/.exec(text);
    const near = (weight) => faces.reduce((best, face) => Math.abs(face.weight - weight) < Math.abs(best.weight - weight) ? face : best);
    // One file with every weight, or the normal and the bold one. A font with a single weight serves for all.
    const chosen = reach ? [{ ...faces[0], weight: `${Number(reach[1])} ${Number(reach[2])}` }] : near(400) === near(700) ? [{ ...near(400), weight: '100 900' }] : [near(400), near(700)];
    const files = [];
    for (const { file, weight } of chosen) {
      const place = `${license}/${plain}/${file}`;
      const data = await get(place);
      if (!data) return console.log(`No file ${place}`);
      files.push({ place, weight: String(weight), size: data.length, sha256: createHash('sha256').update(data).digest('hex') });
    }
    return { name, group, license, arabic: /subsets: "arabic"/.test(text), files };
  };
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < waiting.length) { const at = next++; found[at] = await one(waiting[at]); } }));
  const list = found.filter(Boolean);
  fs.writeFileSync(path.join(folder, 'list.json'), JSON.stringify(list));
  const size = ({ files }) => files.reduce((sum, file) => sum + file.size, 0);
  console.log(`${list.length} fonts, ${list.filter(({ arabic }) => arabic).length} of them Arabic, ${(list.reduce((sum, font) => sum + size(font), 0) / 1e6).toFixed(1)} MB, ${(total / 1e6).toFixed(1)} MB loaded now`);
  console.log(list.filter((font) => size(font) > 600e3).map((font) => `${font.name} ${Math.round(size(font) / 1000)} KB`).join(', '));
}

// Runs in the page: draws a name, follows the edges of its letters, and keeps the points that matter. 64 units are the size of the font.
async function trace({ name, arabic, files }) {
  const [file] = files;
  const face = new FontFace('To trace', Uint8Array.from(atob(file.data), (letter) => letter.charCodeAt(0)).buffer, { weight: file.weight });
  document.fonts.add(await face.load());
  const zoom = 4;
  const font = `${file.weight.includes(' ') ? 600 : file.weight} ${64 * zoom}px "To trace", "Segoe UI"`;
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  context.font = font;
  const parts = arabic ? [name, 'مرحبا'] : [name];
  const widths = parts.map((part) => context.measureText(part).width);
  const gap = 26 * zoom;
  const [w, h] = [Math.ceil(widths.reduce((a, b) => a + b, 0) + gap * parts.length + 60 * zoom), 190 * zoom];
  Object.assign(context.canvas, { width: w, height: h });
  context.font = font;
  let left = 30 * zoom;
  for (const [index, part] of parts.entries()) { context.fillText(part, left, 110 * zoom); left += widths[index] + gap; }
  document.fonts.delete(face);
  const { data } = context.getImageData(0, 0, w, h);
  const at = (x, y) => data[(y * w + x) * 4 + 3] / 255;
  // Each cell of four points gives a piece of an edge, with the darker side always on the same hand.
  const next = new Map();
  const cut = (x1, y1, x2, y2) => { const [a, b] = [at(x1, y1), at(x2, y2)]; const part = (0.5 - a) / (b - a); return [x1 + (x2 - x1) * part, y1 + (y2 - y1) * part]; };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const corners = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
    const inside = corners.map(([cx, cy]) => at(cx, cy) >= 0.5);
    const crossed = [0, 1, 2, 3].filter((side) => inside[side] !== inside[(side + 1) % 4]);
    if (!crossed.length) continue;
    const key = (side) => side === 0 ? `h${x},${y}` : side === 2 ? `h${x},${y + 1}` : side === 1 ? `v${x + 1},${y}` : `v${x},${y}`;
    const enter = crossed.filter((side) => inside[side]);
    const leave = crossed.filter((side) => !inside[side]);
    for (const [index, side] of enter.entries()) next.set(key(side), { to: key(leave[index]), point: cut(...corners[side], ...corners[(side + 1) % 4]) });
  }
  const simpler = (points, by) => {
    if (points.length < 3) return points;
    const [[ax, ay], [bx, by2]] = [points[0], points.at(-1)];
    const length = Math.hypot(bx - ax, by2 - ay) || 1;
    let [far, most] = [0, 0];
    for (let index = 1; index < points.length - 1; index++) {
      const [px, py] = points[index];
      const away = length === 1 && ax === bx ? Math.hypot(px - ax, py - ay) : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by2 - ay)) / length;
      if (away > most) [far, most] = [index, away];
    }
    return most <= by ? [points[0], points.at(-1)] : [...simpler(points.slice(0, far + 1), by).slice(0, -1), ...simpler(points.slice(far), by)];
  };
  const loops = [];
  while (next.size) {
    const points = [];
    let key = next.keys().next().value;
    while (next.has(key)) { const { to, point } = next.get(key); next.delete(key); points.push(point.map((value) => value / zoom)); key = to; }
    if (points.length < 8) continue;
    const middle = points.length >> 1;
    loops.push([...simpler(points.slice(0, middle + 1), 0.45).slice(0, -1), ...simpler([...points.slice(middle), points[0]], 0.45).slice(0, -1)].map((point) => point.map(Math.round)));
  }
  const all = loops.flat();
  const [x0, y0, x1, y1] = [Math.min(...all.map(([x]) => x)), Math.min(...all.map(([, y]) => y)), Math.max(...all.map(([x]) => x)), Math.max(...all.map(([, y]) => y))];
  let [px, py] = [0, 0];
  const step = ([x, y]) => { const text = `${x - px}${y - py < 0 ? '' : ' '}${y - py}`; [px, py] = [x, y]; return text; };
  const join = (steps) => steps.reduce((text, one) => text + (text && !one.startsWith('-') ? ' ' : '') + one, '');
  const drawn = loops.map((points) => { points = points.map(([x, y]) => [x - x0, y - y0]); const start = points[0]; const text = `m${step(start)}l${join(points.slice(1).map(step))}z`; [px, py] = start; return text; }).join('');
  return { box: [x1 - x0, y1 - y0, 110 - y0], drawn };
}

// The second step, run by scripts/look.cjs.
module.exports = async ({ js, options }) => {
  const list = JSON.parse(fs.readFileSync(path.join(options.fonts, 'list.json'), 'utf8'));
  const lines = [];
  for (const font of list) {
    const files = [{ ...font.files[0], data: fs.readFileSync(path.join(options.fonts, font.files[0].place.replaceAll('/', '~'))).toString('base64') }];
    const { box, drawn } = await js(`return (${trace})(${JSON.stringify({ ...font, files })})`);
    lines.push({ ...font, box, drawn });
  }
  const text = `// Made by scripts/make-font-list.cjs from github.com/google/fonts. Each line is one font: its name, whether it has Arabic letters,
// its files (place, weight, size, SHA-256), the size of the drawing of its name, and that drawing.
export const fontSource = '${source}';
export const fontList = {
${Object.keys(wanted).map((group) => `  '${group}': [\n${lines.filter((font) => font.group === group).map(({ name, arabic, files, box, drawn }) =>
    `    ['${name}', ${Number(arabic)}, [${files.map(({ place, weight, size, sha256 }) => `['${place}', '${weight}', ${size}, '${sha256}']`).join(', ')}], [${box}], '${drawn}']`).join(',\n')}\n  ]`).join(',\n')}
};
`;
  fs.writeFileSync(path.join(__dirname, '../src/renderer/font-list.js'), text);
  console.log(`${lines.length} fonts, ${text.length} bytes, the longest drawings: ${lines.sort((a, b) => b.drawn.length - a.drawn.length).slice(0, 6).map(({ name, drawn }) => `${name} ${drawn.length}`).join(', ')}, middle ${lines[lines.length >> 1].drawn.length}`);
};

if (require.main === module) load(path.resolve(process.argv[2]));
