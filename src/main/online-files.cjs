// Small files that are loaded one at a time when they are wanted, such as animated emoji and fonts. Each request goes to one fixed
// address and says nothing about the person or the project.
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const patience = 30000;

// The whole file, or a mistake in plain words. `advance` hears how much is there, from 0 to 1.
async function loadFile(address, { fetch, most, what, advance = () => {}, time = patience }) {
  const away = () => new Error(`Cutroom could not load ${what}. Check the internet connection and try again. What was loaded before works without internet.`);
  const stop = new AbortController();
  let timer;
  const wait = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), time); };
  try {
    wait();
    const answer = await fetch(address, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => { throw away(); });
    if (!answer.ok || !answer.body) throw new Error(`Cutroom could not load ${what}. The other side answered with ${answer.status}. Try again later.`);
    const large = () => { stop.abort(); return new Error(`Cutroom did not load ${what}, because the file is larger than expected.`); };
    const size = Number(answer.headers.get('content-length')) || 0;
    if (size > most) throw large();
    const parts = [];
    let have = 0;
    const reader = answer.body.getReader();
    for (;;) {
      const { done, value } = await reader.read().catch(() => { throw away(); });
      if (done) break;
      wait();
      have += value.length;
      if (have > most) throw large();
      parts.push(value);
      if (size) advance(Math.min(1, have / size));
    }
    if (size && have < size) throw away();
    return Buffer.concat(parts);
  } finally { clearTimeout(timer); }
}

// Never leaves half a file behind.
async function keepFile(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.part`;
  try {
    await fs.writeFile(temp, data, { flush: true });
    await fs.rename(temp, file);
  } catch (error) {
    if (error.code === 'ENOSPC') throw new Error('The disk is full. Make room and try again.');
    throw error;
  } finally { await fs.rm(temp, { force: true }).catch(() => {}); }
}

const filesIn = (folder) => fs.readdir(folder).catch(() => []);
async function sizeOfFiles(folder, names) {
  const sizes = await Promise.all(names.map((name) => fs.stat(path.join(folder, name)).then(({ size }) => size, () => 0)));
  return sizes.reduce((sum, size) => sum + size, 0);
}

module.exports = { filesIn, keepFile, loadFile, sizeOfFiles };
