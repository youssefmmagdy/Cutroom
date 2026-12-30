// The animated emoji that are on this computer. A file is named after its content, so a project keeps its picture when Google draws it anew.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { animatedEmoji } = require('../renderer/emoji-library.js');
const { readMoving } = require('../renderer/moving-pictures.js');
const { filesIn, keepFile, loadFile, sizeOfFiles } = require('./online-files.cjs');

const source = 'https://fonts.gstatic.com/s/e/notoemoji/latest/';
const named = /^(.+)\.([\da-f-]+)\.[\da-f]{16}\.webp$/;
// The name that a person sees, without the code and the number of the content. Also for the copies in a packed project.
const shownName = (name) => name.replace(named, '$1');

const isEmojiFile = (file) => named.test(path.basename(file));

function createEmoji({ folder, fetch, url = source }) {
  const work = new Map();
  let known;
  async function files() {
    if (known) return known;
    const found = new Map();
    const names = (await filesIn(folder)).filter((name) => named.test(name));
    const dated = await Promise.all(names.map(async (name) => [name, (await fs.stat(path.join(folder, name)).catch(() => ({ mtimeMs: 0 }))).mtimeMs]));
    for (const [name] of dated.sort((a, b) => a[1] - b[1])) found.set(named.exec(name)[2], name);
    return known = found;
  }

  async function load(code) {
    const name = animatedEmoji.get(code);
    const data = await loadFile(`${url}${code.replaceAll('-', '_')}/512.webp`, { fetch, most: 3e6, what: 'this emoji' });
    let picture;
    try { picture = readMoving(data); } catch {}
    const { kind, width, height, ends = [] } = picture ?? {};
    if (kind !== 'webp' || width !== height || width < 64 || width > 1024 || ends.length > 1000) throw new Error('This emoji did not arrive as an animated picture, so Cutroom did not keep it. Try again later.');
    const file = `${name.replace(/[<>:"/\\|?*]/g, '')}.${code}.${createHash('sha256').update(data).digest('hex').slice(0, 16)}.webp`;
    await keepFile(path.join(folder, file), data);
    (await files()).set(code, file);
    return file;
  }

  return {
    codes: async () => [...(await files()).keys()],
    // The place of an emoji. It is loaded first when it is not here yet.
    async get(code) {
      if (!animatedEmoji.has(code ?? '')) throw new Error('This emoji is not in the library.');
      const here = (await files()).get(code);
      if (here && await fs.access(path.join(folder, here)).then(() => true, () => false)) return path.join(folder, here);
      if (!work.has(code)) work.set(code, load(code).finally(() => work.delete(code)));
      return path.join(folder, await work.get(code));
    },
    async find(code) { const name = (await files()).get(code); return name && path.join(folder, name); },
    async usage() { const names = (await filesIn(folder)).filter((name) => named.test(name)); return { count: names.length, bytes: await sizeOfFiles(folder, names) }; },
    // Removes the files whose names no project holds.
    async clean(used) {
      const gone = (await filesIn(folder)).filter((name) => named.test(name) && !used.has(name.toLowerCase()));
      const bytes = await sizeOfFiles(folder, gone);
      for (const name of gone) await fs.rm(path.join(folder, name), { force: true });
      known = undefined;
      return { count: gone.length, bytes };
    }
  };
}

module.exports = { createEmoji, isEmojiFile, shownName };
