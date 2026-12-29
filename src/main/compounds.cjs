// Draws the inside of a compound clip into a file, so that it can be used like any other video or sound.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { audioStems, evaluate, isLayerKind, isShown, mainTrackId, shownCaptions } = require('../renderer/project-model.js');
const { insideLength } = require('../renderer/compounds.js');
const { safeName } = require('./clip-tools.cjs');
const { renderClear, renderMovie } = require('./render.cjs');

// A film fills the frame. Without a main video only the pictures themselves are drawn, and without any picture it is a sound.
function kindOfPart(project, assets) {
  const { entries } = evaluate(project);
  if (project.tracks.find(({ id }) => id === mainTrackId).clips.length) return 'mp4';
  if (shownCaptions(project).length || entries.some((entry) => isShown(entry) && entry.track.kind !== 'audio' && !isLayerKind(entry.track.kind))) return 'webm';
  if (audioStems(entries, assets).length) return 'wav';
  throw new Error('There is nothing to see or hear in it.');
}

// The same inside finds the same file again, whatever its name is.
async function drawPart({ name, project, assets, fps, folder, signal, advance }) {
  const type = kindOfPart(project, assets);
  const { name: ignored, items, ...inside } = project;
  const hash = createHash('sha256').update(JSON.stringify([1, fps, inside, items.map((id) => assets.get(id)?.fingerprint ?? id).sort()])).digest('hex').slice(0, 16);
  const place = path.join(folder, hash);
  const made = (await fs.readdir(place).catch(() => [])).find((file) => file.endsWith(`.${type}`) && !file.startsWith('.'));
  if (made) {
    const now = new Date();
    await fs.utimes(place, now, now).catch(() => {});
    return path.join(place, made);
  }
  await fs.mkdir(place, { recursive: true });
  const destination = path.join(place, `${safeName(name)}.${type}`);
  const part = insideLength(project);
  const { tracks, captions, transitions, captionStyle, captionLayout, captionAppearance, canvas } = inside;
  const wanted = { tracks, captions, transitions, captionStyle, captionLayout, captionAppearance, canvas, assets, fps, part, destination, signal, advance };
  try { if (type === 'webm') await renderClear(wanted); else await renderMovie({ ...wanted, size: 'source', format: type }); }
  catch (error) { await fs.rmdir(place).catch(() => {}); throw error; }
  return destination;
}

// Every change of an inside leaves a file behind. They can all be drawn again, so only the newest ones stay, up to `limit` bytes.
async function tidyParts(folder, limit = 5e9) {
  const places = await Promise.all((await fs.readdir(folder).catch(() => [])).filter((name) => /^[a-f0-9]{16}$/.test(name)).map(async (name) => {
    const place = path.join(folder, name);
    const files = await fs.readdir(place);
    const stats = await Promise.all(files.map((file) => fs.stat(path.join(place, file))));
    return { place, used: (await fs.stat(place)).mtimeMs, size: stats.reduce((sum, { size }) => sum + size, 0) };
  }));
  let left = limit;
  for (const { place, size } of places.sort((a, b) => b.used - a.used)) {
    left -= size;
    if (left < 0) await fs.rm(place, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { drawPart, kindOfPart, tidyParts };
