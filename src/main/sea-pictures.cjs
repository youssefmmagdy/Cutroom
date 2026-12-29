// The sea on the cards of the library: the photos that come with Cutroom, and short loops made of its sample videos.
// A loop is one picture with all its small frames in rows. FFmpeg makes it when the first card moves, and it is kept.
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { base, ffmpeg, run } = require('./media.cjs');

const videos = { headland: 'Golden headland.mp4', surf: 'Atlantic surf.mp4', basalt: 'Basalt coast.mp4' };
// The window reads the same numbers in card-pictures.js.
const loop = { across: 8, down: 6, width: 336, height: 210, rate: 15, blend: 12 };
const work = new Map();

async function makeLoop(name, folder, cache) {
  const file = path.join(cache, `sea-${name}-1.jpg`);
  if (await fs.access(file).then(() => true, () => false)) return file;
  const { across, down, width, height, rate, blend } = loop;
  const count = across * down;
  const temp = `${file}.${randomUUID()}.jpg`;
  // The end fades into what comes before the beginning, so the sea never jumps. The clips are darker than the photos of a phone
  // and would leave little to see of an effect on a small card.
  const graph = [`[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase:flags=area,crop=${width}:${height},fps=${rate},eq=gamma=1.25:saturation=1.15,split[one][two]`,
    `[one]trim=start_frame=${blend}:end_frame=${blend + count},setpts=PTS-STARTPTS[main]`, `[two]trim=start_frame=0:end_frame=${blend},setpts=PTS-STARTPTS[lead]`,
    `[main][lead]xfade=transition=fade:duration=${blend / rate}:offset=${(count - blend) / rate},trim=end_frame=${count},tile=${across}x${down}`].join(';');
  try {
    await run(ffmpeg, [...base, '-filter_complex_threads', '2', '-threads', '4', '-t', String((count + blend + 2) / rate), '-i', path.join(folder, videos[name]), '-filter_complex', graph, '-frames:v', '1', '-q:v', '4', '-update', '1', temp], { quiet: true });
    await fs.rename(temp, file);
    return file;
  } finally {
    await fs.rm(temp, { force: true }).catch(() => {});
  }
}

// The file for a name like `headland.jpg` or `headland-loop.jpg`, or nothing for any other.
async function seaPicture(wanted, folder, cache) {
  const [, name, moving] = /^(\w+?)(-loop)?\.jpg$/.exec(wanted) ?? [];
  if (!Object.hasOwn(videos, name ?? '')) return null;
  if (!moving) return path.join(folder, `${name}.jpg`);
  if (!work.has(name)) work.set(name, makeLoop(name, folder, cache).finally(() => work.delete(name)));
  return work.get(name);
}

module.exports = { loop, seaPicture };
