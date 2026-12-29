// Items of a timeline that a person saved for all projects. Each preset is a small project file with a picture beside it.
const { randomBytes } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { evaluate } = require('../renderer/project-model.js');

const most = 300;
const validId = (id) => typeof id === 'string' && /^[a-z0-9]{8,10}-[a-f0-9]{8}$/.test(id);

function cleanName(value) {
  const name = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!name || name.length > 60) throw new Error('Enter a name of up to 60 characters.');
  return name;
}

// The moment that shows most of what is in it, as near to the middle as possible. Without a picture there is none.
function bestMoment(project) {
  const { entries, duration } = evaluate(project);
  const seen = [...entries.filter(({ track, clip }) => track.kind !== 'audio' && !track.hidden && !clip.off), ...project.captions.filter(({ off }) => !off)];
  if (!duration || !seen.length) return undefined;
  let best;
  for (let step = 1; step < 20; step++) {
    const time = duration * step / 20;
    // Just after its start or before its end, an item can still be coming or going.
    const score = seen.filter(({ start, end }) => time >= start + Math.min(0.5, (end - start) / 3) && time <= end - Math.min(0.3, (end - start) / 4)).length - Math.abs(step - 10) / 100;
    if (!best || score > best.score) best = { time, score };
  }
  return best.time;
}

// The part of a picture where something is: everything that is not the color of its corner, with some room around it and
// not narrower than a card. `pixels` has four values for each pixel. The answer is nothing when that is nearly all of it.
function busyPart(pixels, { width, height }, shape = 1.6) {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = (y * width + x) * 4;
    if (Math.abs(pixels[at] - pixels[0]) + Math.abs(pixels[at + 1] - pixels[1]) + Math.abs(pixels[at + 2] - pixels[2]) < 48) continue;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  if (right < 0) return undefined;
  const room = 0.06 * Math.max(width, height);
  let [wide, tall] = [right - left + 1 + 2 * room, bottom - top + 1 + 2 * room];
  [wide, tall] = [Math.min(width, Math.max(wide, tall * shape)), Math.min(height, Math.max(tall, wide / shape))].map(Math.round);
  if (wide * tall > 0.8 * width * height) return undefined;
  const place = (middle, size, whole) => Math.round(Math.max(0, Math.min(whole - size, middle - size / 2)));
  return { x: place((left + right) / 2, wide, width), y: place((top + bottom) / 2, tall, height), width: wide, height: tall };
}

// `write` saves a project file, `read` opens one, and `draw` makes a small picture of one moment.
function createOwnPresets({ folder, write, read, draw }) {
  const place = (id, type) => {
    if (!validId(id)) throw new Error('This preset is not there any more.');
    return path.join(folder, `${id}.${type}`);
  };
  const names = async () => (await fs.readdir(folder).catch(() => [])).flatMap((file) => file.endsWith('.json') && validId(file.slice(0, -5)) ? [file.slice(0, -5)] : []);

  async function about(id) {
    const { project } = JSON.parse(await fs.readFile(place(id, 'json'), 'utf8'));
    const { entries, duration } = evaluate(project);
    const picture = await fs.access(place(id, 'jpg')).then(() => `cutroom://presets/${id}`, () => null);
    const { captions } = project;
    return { id, name: project.name, count: entries.length + captions.length, length: Math.max(duration, ...captions.map(({ end }) => end)), picture,
      kind: !entries.length ? 'caption' : entries.every(({ track }) => track.kind === 'audio') ? 'audio' : 'picture', ...(!picture && captions.length && { text: captions[0].text.slice(0, 80) }) };
  }

  // The newest come first. A file that cannot be read is left out.
  const list = async () => (await Promise.all((await names()).sort().reverse().map((id) => about(id).catch(() => null)))).filter(Boolean);

  async function save(name, project) {
    const label = cleanName(name);
    if ((await names()).length >= most) throw new Error('Delete a preset before you save another.');
    await fs.mkdir(folder, { recursive: true });
    const id = `${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`;
    const time = bestMoment(project);
    // Without a picture the preset is still worth keeping.
    if (time !== undefined) await draw(project, time, place(id, 'jpg')).catch(() => {});
    await write({ ...project, name: label }, place(id, 'json'));
    return id;
  }

  async function rename(id, name) {
    const label = cleanName(name);
    const { project, registry } = await read(place(id, 'json'));
    await write({ ...project, name: label }, place(id, 'json'), registry);
  }

  async function remove(id) {
    await fs.rm(place(id, 'json'), { force: true });
    await fs.rm(place(id, 'jpg'), { force: true });
  }

  const open = (id) => read(place(id, 'json')).catch((error) => { throw error.code === 'ENOENT' ? new Error('This preset is not there any more.') : error; });
  return { list, save, open, rename, remove, pictureOf: (id) => place(id, 'jpg') };
}

module.exports = { bestMoment, busyPart, cleanName, createOwnPresets, validId };
