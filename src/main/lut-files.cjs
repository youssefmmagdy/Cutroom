// The LUT files a person has added. Each is kept once, named after what is in it, so a project only has to know that name.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { readCube, validLutKey, writeCube } = require('../renderer/color-grade.js');

const largest = 40_000_000;

module.exports = (folder) => {
  const fileOf = (key) => path.join(folder, `${key}.cube`);

  async function save({ title, size, data }) {
    const name = String(title || 'LUT').replace(/\s+/g, ' ').trim().slice(0, 80) || 'LUT';
    const text = writeCube({ title: name, size, data });
    const key = createHash('sha256').update(text).digest('hex').slice(0, 16);
    await fs.mkdir(folder, { recursive: true });
    await fs.writeFile(fileOf(key), text, { flag: 'wx' }).catch((error) => { if (error.code !== 'EEXIST') throw error; });
    return { key, name };
  }

  async function add(file) {
    const { size } = await fs.stat(file);
    if (size > largest) throw new Error('This LUT file is too large.');
    const lut = readCube(await fs.readFile(file, 'utf8'));
    return save({ ...lut, title: path.basename(file, path.extname(file)) });
  }

  async function read(key) {
    if (!validLutKey(key)) throw new Error('Invalid request.');
    const { size, data } = readCube(await fs.readFile(fileOf(key), 'utf8'));
    return { size, data };
  }

  async function list() {
    const files = await fs.readdir(folder).catch(() => []);
    const found = await Promise.all(files.filter((file) => /^[a-f\d]{16}\.cube$/.test(file)).map(async (file) => {
      const handle = await fs.open(path.join(folder, file)).catch(() => null);
      if (!handle) return null;
      try {
        const { buffer, bytesRead } = await handle.read(Buffer.alloc(400), 0, 400, 0);
        return { key: file.slice(0, 16), name: /^TITLE "([^"\n]*)"/.exec(buffer.toString('utf8', 0, bytesRead))?.[1] || 'LUT' };
      } finally { await handle.close(); }
    }));
    return found.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  }

  // Takes over the LUT files that came with a packed project.
  async function take(from) {
    for (const name of await fs.readdir(from).catch(() => [])) {
      const key = /^([a-f\d]{16})\.cube$/.exec(name)?.[1];
      if (!key || (await fs.stat(path.join(from, name))).size > largest) continue;
      const text = await fs.readFile(path.join(from, name), 'utf8');
      if (createHash('sha256').update(text).digest('hex').slice(0, 16) !== key) continue;
      await fs.mkdir(folder, { recursive: true });
      await fs.writeFile(fileOf(key), text, { flag: 'wx' }).catch((error) => { if (error.code !== 'EEXIST') throw error; });
    }
  }

  return { add, fileOf, list, read, save, take };
};
