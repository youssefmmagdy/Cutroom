// Finished pictures that a person kept to compare other pictures with, in every project: a picture and a file with its name each.
const { randomBytes } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { cleanName, validId } = require('./own-presets.cjs');

const most = 100;

// `draw(project, time, file)` makes the picture of one moment.
function createReferences({ folder, draw }) {
  const place = (id, type) => {
    if (!validId(id)) throw new Error('This reference picture is not there any more.');
    return path.join(folder, `${id}.${type}`);
  };
  // The newest come first. One without its picture is left out.
  async function list() {
    const files = new Set(await fs.readdir(folder).catch(() => []));
    const ids = [...files].filter((file) => file.endsWith('.json') && validId(file.slice(0, -5)) && files.has(`${file.slice(0, -5)}.jpg`)).map((file) => file.slice(0, -5)).sort().reverse();
    return (await Promise.all(ids.map(async (id) => ({ id, name: cleanName(JSON.parse(await fs.readFile(place(id, 'json'), 'utf8')).name), picture: `cutroom://references/${id}` })).map((made) => made.catch(() => null)))).filter(Boolean);
  }
  const write = (id, name) => fs.writeFile(place(id, 'json'), JSON.stringify({ name }));
  async function save(name, project, time) {
    const label = cleanName(name);
    if ((await list()).length >= most) throw new Error('Delete a reference picture before you keep another.');
    await fs.mkdir(folder, { recursive: true });
    const id = `${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`;
    await draw(project, time, place(id, 'jpg'));
    await write(id, label);
    return id;
  }
  async function rename(id, name) {
    const label = cleanName(name);
    await fs.access(place(id, 'jpg')).catch(() => { throw new Error('This reference picture is not there any more.'); });
    await write(id, label);
  }
  async function remove(id) {
    await fs.rm(place(id, 'json'), { force: true });
    await fs.rm(place(id, 'jpg'), { force: true });
  }
  return { list, save, rename, remove, pictureOf: (id) => place(id, 'jpg') };
}

module.exports = { createReferences };
