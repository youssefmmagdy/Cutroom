// Draws the inside of a compound clip into a file, so that it can be used like any other video or sound.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { audioStems, evaluate, isLayerKind, isShown, mainTrackId, shownCaptions } = require('../renderer/project-model.js');
const { insideLength } = require('../renderer/compounds.js');
const { safeName } = require('./clip-tools.cjs');
const { ffprobe, run } = require('./media.cjs');
const { renderClear, renderCompoundCopy, renderMovie } = require('./render.cjs');

const clipKeys = new Set(['id', 'assetId', 'in', 'out', 'start', 'volume', 'muted', 'group', 'by']);
const trackKeys = new Set(['id', 'kind', 'name', 'locked', 'hidden', 'muted', 'clips']);
const streamKeys = ['codec_type', 'codec_name', 'profile', 'codec_tag_string', 'width', 'height', 'pix_fmt', 'level',
  'color_range', 'color_space', 'color_transfer', 'color_primaries', 'chroma_location', 'field_order', 'sample_aspect_ratio',
  'display_aspect_ratio', 'r_frame_rate', 'avg_frame_rate', 'time_base', 'start_pts', 'start_time', 'sample_fmt', 'sample_rate', 'channels',
  'channel_layout', 'bits_per_sample', 'bits_per_raw_sample', 'extradata_hash'];

function copyableSequence(project, assets) {
  const [track] = project.tracks;
  if (project.tracks.length !== 1 || track.id !== mainTrackId || track.kind !== 'video' || track.locked || track.hidden || track.muted ||
      Object.keys(track).some((key) => !trackKeys.has(key)) || project.captions?.length || project.transitions?.length || !track.clips.length ||
      project.canvas?.mode !== 'custom') return;
  const [width, height] = [project.canvas.width, project.canvas.height];
  const entries = evaluate(project).entries;
  let end = 0;
  const sequence = [];
  for (const clip of track.clips) {
    const asset = assets.get(clip.assetId);
    const entry = entries.find((item) => item.clip.id === clip.id);
    if (!asset || asset.kind !== 'video' || asset.missing || !asset.file || !asset.accelerated || asset.hdr ||
        asset.width !== width || asset.height !== height || clip.in !== 0 || Math.abs(clip.out - asset.duration) > 0.000001 ||
        clip.volume !== undefined && clip.volume !== 1 || clip.muted || Object.keys(clip).some((key) => !clipKeys.has(key)) ||
        !entry || Math.abs(entry.start - end) > 0.000001) return;
    end = entry.end;
    sequence.push(asset);
  }
  return sequence;
}

async function streamLayout(asset) {
  const { streams = [] } = JSON.parse(await run(ffprobe, ['-v', 'error', '-show_streams', '-show_data_hash', 'sha256', '-of', 'json', asset.file]));
  const videos = streams.filter(({ codec_type }) => codec_type === 'video');
  const audio = streams.filter(({ codec_type }) => codec_type === 'audio');
  const video = videos[0];
  const standard = (value) => !value || value === 'unknown' || value === 'bt709';
  const matrix = video?.color_space === 'bt709' || standard(video?.color_space) && asset.matrix === 'bt709';
  if (videos.length !== 1 || audio.length > 1 || !['h264', 'hevc'].includes(video.codec_name) ||
      !matrix || video.color_range === 'pc' || !standard(video.color_primaries) || !standard(video.color_transfer) ||
      audio.some(({ codec_name }) => codec_name !== 'aac') || streams.length !== videos.length + audio.length) return;
  return { codec: video.codec_name, layout: JSON.stringify(streams.map((stream) => Object.fromEntries(streamKeys.filter((key) => stream[key] !== undefined).map((key) => [key, stream[key]])))) };
}

// A film fills the frame. Without a main video only the pictures themselves are drawn, and without any picture it is a sound.
function kindOfPart(project, assets) {
  const { entries } = evaluate(project);
  if (project.tracks.find(({ id }) => id === mainTrackId).clips.length) return 'mp4';
  if (shownCaptions(project).length || entries.some((entry) => isShown(entry) && entry.track.kind !== 'audio' && !isLayerKind(entry.track.kind))) return 'webm';
  if (audioStems(entries, assets).length) return 'wav';
  throw new Error('There is nothing to see or hear in it.');
}

// The same inside finds the same file again, whatever its name is.
async function drawPart({ name, project, assets, fps, folder, signal, advance, size = 'source' }) {
  const type = kindOfPart(project, assets);
  const { name: ignored, items, ...inside } = project;
  const contents = [fps, inside, items.map((id) => assets.get(id)?.fingerprint ?? id).sort()];
  const hash = createHash('sha256').update(JSON.stringify(size === 'source' ? [1, ...contents] : [1, 'preview', size, ...contents])).digest('hex').slice(0, 16);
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
  try {
    const sequence = size === 'source' && type === 'mp4' && copyableSequence(project, assets);
    const sources = sequence && [...new Map(sequence.map((asset) => [asset.file, asset])).values()];
    const layouts = sources && await Promise.all(sources.map(streamLayout));
    if (layouts?.[0]?.layout && layouts.every(({ layout }) => layout === layouts[0].layout)) {
      await renderCompoundCopy({ ...wanted, project, sequence, codec: layouts[0].codec });
    }
    else if (type === 'webm') await renderClear({ ...wanted, size });
    else await renderMovie({ ...wanted, size, format: type });
  }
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

module.exports = { copyableSequence, drawPart, kindOfPart, streamLayout, tidyParts };
