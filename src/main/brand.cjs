// Keeps the brand kit on this computer: the user's colors, font and logo.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { cleanBrand } = require('../renderer/brand.js');

const logoTypes = ['png', 'svg', 'jpg', 'jpeg', 'webp'];

// The size an SVG asks for, made large enough to stay sharp.
function drawingSize(svg) {
  const tag = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? '';
  const view = /\bviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(tag);
  const side = (name) => Number(new RegExp(`\\s${name}\\s*=\\s*["']\\s*([\\d.]+)(?:px)?\\s*["']`, 'i').exec(tag)?.[1]);
  const [width, height] = view ? [Number(view[1]), Number(view[2])] : [side('width'), side('height')];
  if (!(width > 0 && height > 0)) return { width: 1024, height: 1024 };
  const factor = 1024 / Math.max(width, height);
  return { width: Math.max(16, Math.round(width * factor)), height: Math.max(16, Math.round(height * factor)) };
}

// `write` saves a text file, `draw` makes a PNG from an SVG.
function createBrand({ file, folder, write, draw }) {
  let last = Promise.resolve();
  const inTurn = (work) => { const result = last.then(work); last = result.catch(() => {}); return result; };
  const place = (logo) => path.join(folder, ...logo.split('/'));

  async function read() {
    let saved;
    try { saved = JSON.parse(await fs.readFile(file, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
    const { logo, ...brand } = cleanBrand(saved);
    return logo && await fs.access(place(logo)).then(() => true, () => false) ? { ...brand, logo } : brand;
  }
  async function save(change) {
    const brand = cleanBrand({ ...await read(), ...change });
    await write(file, JSON.stringify(brand));
    return brand;
  }

  // The picture is copied, so the logo stays when the original is moved or deleted.
  async function keep(source) {
    const type = path.extname(source).slice(1).toLowerCase();
    if (!logoTypes.includes(type)) throw new Error('Choose a PNG, SVG, JPG or WebP picture.');
    if ((await fs.stat(source)).size > 30e6) throw new Error('This picture is larger than 30 MB.');
    const content = await fs.readFile(source);
    const name = path.basename(source, path.extname(source)).replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').trim().slice(0, 60) || 'Logo';
    const logo = `${createHash('sha256').update(content).digest('hex').slice(0, 16)}/${name}.${type === 'svg' ? 'png' : type}`;
    await fs.mkdir(path.dirname(place(logo)), { recursive: true });
    await fs.writeFile(place(logo), type === 'svg' ? await draw({ svg: content.toString('utf8'), ...drawingSize(content.toString('utf8')) }) : content);
    return logo;
  }

  return { read: () => inTurn(read), save: (change) => inTurn(() => save(change)), keep: (source) => inTurn(() => keep(source)),
    logoPath: async () => { const { logo } = await inTurn(read); return logo && place(logo); }, place };
}

module.exports = { createBrand, drawingSize, logoTypes };
