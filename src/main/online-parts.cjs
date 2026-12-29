// What the projects of this computer use of the parts that were loaded one by one, so that the rest can go.
const fs = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const { gunzip } = require('node:zlib');

const [unpack, wait] = [promisify(gunzip), promisify(setImmediate)];

// Looks at texts instead of single settings: it finds every place where a font or a file can stand, also those of later versions.
function createSearch(fontNames) {
  const safe = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Without any font here there is nothing to look for.
  const font = fontNames.length && new RegExp(`"(${fontNames.map(safe).join('|')})\\\\?"`, 'g');
  const emoji = /[^"\\/]+\.[\da-f_-]+\.[\da-f]{16}\.webp/gi;
  const found = { fonts: new Set(), emoji: new Set() };
  return {
    found,
    // An older version of a project asks for its fonts when it is opened again. A picture that is gone would be missing in it.
    read(text, old = false) {
      if (font && !old) for (const [, name] of text.matchAll(font)) found.fonts.add(name);
      for (const [name] of text.matchAll(emoji)) found.emoji.add(name.toLowerCase());
    }
  };
}

async function filesBelow(folder, kinds) {
  const entries = await fs.readdir(folder, { withFileTypes: true, recursive: true }).catch((error) => { if (error.code === 'ENOENT') return []; throw error; });
  return entries.filter((entry) => entry.isFile() && kinds.includes(path.extname(entry.name).toLowerCase())).map((entry) => path.join(entry.parentPath, entry.name));
}

// `projects` are files, `folders` hold projects, templates and settings, `versions` is the folder with the older copies, and `texts` is
// what is open now. A file that is there but cannot be read stops everything: what it uses is not known.
async function usedParts({ fontNames, projects = [], folders = [], versions, texts = [] }) {
  const search = createSearch(fontNames);
  for (const text of texts) search.read(text);
  const saved = [...projects, ...(await Promise.all(folders.map((folder) => filesBelow(folder, ['.cutroom', '.json'])))).flat()];
  const known = new Map(saved.map((file) => [path.resolve(file).toLowerCase(), file]));
  for (const file of known.values()) {
    try { search.read(await fs.readFile(file, 'utf8')); }
    catch (error) {
      if (['ENOENT', 'ENOTDIR'].includes(error.code)) continue;
      throw new Error(`Cutroom could not look into ${path.basename(file)}, so it removed nothing. Try again in a moment.`);
    }
  }
  for (const file of versions ? await filesBelow(versions, ['.gz']) : []) {
    // A copy that is damaged cannot be opened again either.
    const text = await fs.readFile(file).then(unpack).then(String, () => '');
    search.read(text, true);
    await wait();
  }
  return search.found;
}

module.exports = { usedParts };
