// Puts a project and all its files into one folder, and finds files that were moved.
const { constants } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');

const exists = (file) => fs.access(file).then(() => true, () => false);

async function freeName(folder, name) {
  const { name: stem, ext } = path.parse(name);
  for (let number = 1; ; number++) {
    const file = path.join(folder, number === 1 ? name : `${stem} (${number})${ext}`);
    if (!await exists(file)) return file;
  }
}

// Copies the files into a new folder inside `parent`. `write` then saves the project next to them, with their new places.
async function packProject({ name, parent, assets, luts = [], write, advance = () => {}, signal }) {
  const folder = await freeName(parent, name);
  const media = path.join(folder, 'media');
  const own = [...assets].filter(([, asset]) => !asset.sampleKey && !asset.soundKey && !asset.shapeKey);
  const there = own.filter(([, asset]) => !asset.missing);
  let total = 0;
  const sizes = new Map();
  for (const [id, asset] of there) { const { size } = await fs.stat(asset.file); sizes.set(id, size); total += size; }
  const { bavail, bsize } = await fs.statfs(parent).catch(() => ({}));
  if (bavail !== undefined && bavail * bsize < total * 1.01 + 5e6) throw new Error('There is not enough space on this disk for the project and its files.');
  await fs.mkdir(media, { recursive: true });
  try {
    const moved = new Map(assets);
    const places = new Map();
    let done = 0;
    for (const [id, asset] of there) {
      if (signal?.aborted) throw new Error('Operation cancelled.');
      const from = path.resolve(asset.file).toLowerCase();
      if (!places.has(from)) {
        const file = await freeName(media, path.basename(asset.file));
        await fs.copyFile(asset.file, file, constants.COPYFILE_EXCL);
        places.set(from, file);
      }
      moved.set(id, { ...asset, file: places.get(from) });
      done += sizes.get(id);
      advance(total ? done / total : 1);
    }
    if (luts.length) await fs.mkdir(path.join(folder, 'luts'));
    for (const file of luts) await fs.copyFile(file, path.join(folder, 'luts', path.basename(file)));
    const project = path.join(folder, `${name}.cutroom`);
    await write(project, moved);
    return { folder, project, missing: own.filter(([, asset]) => asset.missing).map(([, asset]) => asset.name) };
  } catch (error) {
    await fs.rm(folder, { recursive: true, force: true }).catch(() => {}); // Only this new folder, which nobody else knows.
    throw error;
  }
}

const skipped = /^(?:[.$].*|node_modules|AppData|Windows|Program Files.*|System Volume Information)$/i;

// Looks through a folder and all folders inside it. Gives, for each wanted name, the places where it was found.
async function findFiles(folder, names, { limit = 300_000, longest = 60_000 } = {}) {
  const wanted = new Map(names.map((name) => [name.toLowerCase(), []]));
  const end = Date.now() + longest;
  let left = limit;
  const open = [folder];
  while (open.length && left > 0 && Date.now() < end) {
    const here = open.shift();
    for (const entry of await fs.readdir(here, { withFileTypes: true }).catch(() => [])) {
      left--;
      if (entry.isDirectory()) { if (!skipped.test(entry.name)) open.push(path.join(here, entry.name)); }
      else if (entry.isFile()) wanted.get(entry.name.toLowerCase())?.push(path.join(here, entry.name));
    }
  }
  return new Map(names.map((name) => [name, wanted.get(name.toLowerCase())]));
}

module.exports = { findFiles, packProject };
