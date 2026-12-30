// Dated copies of every project, so that an earlier state can be opened again: the last 20, and one for each day of two weeks.
// A copy that somebody kept under a name stays for good. Its file ends in -kept.gz.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const { gunzip, gzip } = require('node:zlib');

const [pack, unpack] = [promisify(gzip), promisify(gunzip)];
const latest = 20;
const days = 14;
// Saving happens after every change. Copies a few minutes apart reach back much further than the last 20 changes.
const pause = 3 * 60_000;
const hash = (text) => createHash('sha256').update(text).digest('hex');
const keyOf = (file) => hash(path.resolve(file).toLowerCase()).slice(0, 24);
const dayOf = (time) => new Date(time).toDateString();

function createVersions(folder, { now = Date.now } = {}) {
  const place = (key) => path.join(folder, key);
  let queue = Promise.resolve();

  async function files(key) {
    if (!/^[a-f\d]{24}$/.test(key)) throw new Error('Invalid request.');
    return (await fs.readdir(place(key)).catch(() => [])).map((name) => /^(\d{10,16})-([a-f\d]{12})(-kept)?\.gz$/.exec(name)).filter(Boolean)
      .map(([name, time, print, own]) => ({ id: name.slice(0, -3), name, time: Number(time), print, own: Boolean(own) })).sort((a, b) => b.time - a.time);
  }

  // Which copies stay: the newest ones, and the last one of each recent day.
  function kept(all) {
    const list = all.filter(({ own }) => !own);
    const seen = new Set(list.slice(0, latest).map(({ time }) => dayOf(time)));
    return all.filter(({ own }) => own).concat(list.filter(({ time }, index) => {
      if (index < latest) return true;
      if (now() - time > days * 86_400_000 || seen.has(dayOf(time))) return false;
      seen.add(dayOf(time));
      return true;
    }));
  }

  // Keeps a copy of what was just saved. `always` does not wait for the pause between copies. With a `title` it stays for good.
  function keep(file, data, always = false, title = '') {
    const work = queue.then(async () => {
      const key = keyOf(file);
      const list = await files(key);
      const print = hash(JSON.stringify(data.project)).slice(0, 12);
      const newest = list.find(({ own }) => !own);
      if (!title && (newest?.print === print || !always && newest && now() - newest.time < pause)) return false;
      await fs.mkdir(place(key), { recursive: true });
      const time = Math.max(now(), (list[0]?.time ?? 0) + 1);
      const name = `${time}-${print}${title ? '-kept' : ''}.gz`;
      const temporary = path.join(place(key), `${name}.new`);
      await fs.writeFile(temporary, await pack(JSON.stringify({ file, data, ...(title && { title }) })), { flush: true });
      await fs.rename(temporary, path.join(place(key), name));
      const all = [{ time, name, own: Boolean(title) }, ...list];
      const stay = new Set(kept(all));
      for (const old of all) if (!stay.has(old)) await fs.rm(path.join(place(key), old.name), { force: true }).catch(() => {});
      return true;
    });
    queue = work.catch(() => {});
    return work;
  }

  async function read(key, id) {
    const found = (await files(key)).find((item) => item.id === id);
    if (!found) throw new Error('This version is no longer here.');
    const { file, data, title } = JSON.parse(await unpack(await fs.readFile(path.join(place(key), found.name))));
    return { file, data, time: found.time, ...(title && { title: String(title).slice(0, 60) }) };
  }
  return { keep, keyOf, list: async (key) => (await files(key)).map(({ id, time }) => ({ id, time })), read };
}

module.exports = { createVersions };
