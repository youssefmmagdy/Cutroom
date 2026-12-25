// The sounds a person keeps for all their projects. Each lies in a folder named after what is in it, next to a note about it.
const { createHash, randomUUID } = require('node:crypto');
const { createReadStream } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');

const largest = 200_000_000;
const note = 'about.json';
const validKey = (key) => typeof key === 'string' && /^[a-f0-9]{16}$/.test(key);

async function keyOf(file) {
  const hash = createHash('sha256');
  for await (const part of createReadStream(file)) hash.update(part);
  return hash.digest('hex').slice(0, 16);
}

module.exports = (folder) => {
  async function read(key) {
    if (!validKey(key)) throw new Error('This sound is not in your sounds.');
    const place = path.join(folder, key);
    const name = (await fs.readdir(place).catch(() => [])).find((entry) => entry !== note);
    if (!name) throw new Error('This sound is not in your sounds.');
    const about = await fs.readFile(path.join(place, note), 'utf8').then(JSON.parse).catch(() => ({}));
    return { key, name: path.basename(name, path.extname(name)), duration: Number.isFinite(about?.duration) ? about.duration : 0, hidden: about?.hidden === true, halal: about?.halal === true, file: path.join(place, name) };
  }

  const write = (key, about) => fs.writeFile(path.join(folder, key, note), JSON.stringify(about));

  async function list() {
    const keys = (await fs.readdir(folder).catch(() => [])).filter(validKey);
    const found = await Promise.all(keys.map((key) => read(key).catch(() => null)));
    return found.filter((sound) => sound && !sound.hidden).map(({ key, name, duration, halal }) => ({ key, name, duration, halal }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  // `halal` marks music that the person says has no instruments. It stays marked when the same file is added again.
  async function add(file, inspect, halal = false) {
    if ((await fs.stat(file)).size > largest) throw new Error('This sound is too large. Import it into the project instead.');
    const { kind, hasAudio, duration } = await inspect(file);
    if (kind !== 'audio' || !hasAudio) throw new Error('This is not a sound file.');
    const key = await keyOf(file);
    const known = await read(key).catch(() => null);
    if (!known) {
      // Copied under another name first, so a copy that stops halfway is never taken for the sound.
      const draft = path.join(folder, `new-${randomUUID()}`);
      await fs.mkdir(draft, { recursive: true });
      try {
        await fs.copyFile(file, path.join(draft, path.basename(file)));
        await fs.rename(draft, path.join(folder, key));
      } finally { await fs.rm(draft, { recursive: true, force: true }); }
    }
    await write(key, { duration, halal: halal || Boolean(known?.halal && !known.hidden) });
    return key;
  }

  // The file stays, because projects may use it.
  async function remove(key) {
    const { duration } = await read(key);
    await write(key, { duration, hidden: true });
  }

  return { add, list, read, remove };
};
