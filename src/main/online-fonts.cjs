// The fonts of Google Fonts that are on this computer. Every file is checked against the list in the app before it is used.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { fontSource } = require('../renderer/font-list.js');
const { onlineFonts } = require('../renderer/font-library.js');
const { filesIn, keepFile, loadFile, sizeOfFiles } = require('./online-files.cjs');

function createFonts({ folder, fetch, url = fontSource, list = onlineFonts }) {
  const sizes = new Map([...list.values()].flatMap(({ files }) => files.map(({ file, size }) => [file, size])));
  const work = new Map();
  const whole = async ({ file, size }) => (await fs.stat(path.join(folder, file)).catch(() => null))?.size === size;
  const there = async (font) => (await Promise.all(font.files.map(whole))).every(Boolean);

  async function load(font, advance) {
    let done = 0;
    for (const file of font.files) {
      if (!await whole(file)) {
        const data = await loadFile(url + file.place.split('/').map(encodeURIComponent).join('/'), { fetch, most: file.size, what: `the font ${font.name}`, advance: (part) => advance((done + part * file.size) / font.size) });
        if (createHash('sha256').update(data).digest('hex') !== file.sha256) throw new Error(`The font ${font.name} arrived damaged, so Cutroom did not keep it. Try again.`);
        await keepFile(path.join(folder, file.file), data);
      }
      done += file.size;
      advance(done / font.size);
    }
  }

  return {
    names: async () => (await Promise.all([...list.values()].map(async (font) => await there(font) && font.name))).filter(Boolean),
    async get(name, advance = () => {}) {
      const font = list.get(name);
      if (!font) throw new Error('This font is not in the library.');
      if (!work.has(name)) work.set(name, load(font, advance).finally(() => work.delete(name)));
      await work.get(name);
      return name;
    },
    // The place of a file for the pages that draw texts.
    fileOf(file) { if (!sizes.has(file)) throw new Error('Invalid request.'); return path.join(folder, file); },
    async usage() { const names = (await filesIn(folder)).filter((file) => sizes.has(file)); return { count: (await this.names()).length, bytes: await sizeOfFiles(folder, names) }; },
    // Removes every font that is not in `used`.
    async clean(used) {
      const gone = (await this.names()).filter((name) => !used.has(name));
      const files = gone.flatMap((name) => list.get(name).files.map(({ file }) => file));
      const bytes = await sizeOfFiles(folder, files);
      for (const file of files) await fs.rm(path.join(folder, file), { force: true });
      return { count: gone.length, bytes, names: gone };
    }
  };
}

module.exports = { createFonts };
