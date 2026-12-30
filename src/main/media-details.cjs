// What a person wants to know about a file of the library, read from the file itself.
const path = require('node:path');
const { ffprobe, inputs, run } = require('./media.cjs');

// [bytes, last change] of every file, as they were when the project was opened.
const factsOf = (assets) => Object.fromEntries([...assets].flatMap(([id, { revision, missing }]) => revision && !missing ? [[id, revision.split(':').map(Number)]] : []));

const lengthOf = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;
// In words how a file is another one than the one from before.
function differences(original, asset) {
  const found = [];
  if (asset.kind !== original.kind) found.push(`it is ${{ video: 'a video', image: 'a picture', audio: 'a sound' }[asset.kind]}`);
  else if (asset.kind !== 'image' && Math.abs(asset.duration - original.duration) > 0.1) found.push(`it is ${lengthOf(asset.duration)} long instead of ${lengthOf(original.duration)}`);
  if (original.width && asset.kind !== 'audio' && (asset.width !== original.width || asset.height !== original.height)) found.push(`its picture is ${asset.width} × ${asset.height} instead of ${original.width} × ${original.height}`);
  return found;
}

const codings = { h264: 'H.264', hevc: 'HEVC (H.265)', av1: 'AV1', vp9: 'VP9', vp8: 'VP8', prores: 'ProRes', dnxhd: 'DNxHD', mjpeg: 'JPEG', png: 'PNG', webp: 'WebP', gif: 'GIF', aac: 'AAC', mp3: 'MP3', opus: 'Opus', vorbis: 'Vorbis', flac: 'FLAC', ac3: 'AC-3' };
const coding = (name) => codings[name] ?? (name?.startsWith('pcm') ? 'PCM' : name?.toUpperCase()) ?? '';

// Phones save fewer pictures when it is dark. The times in the first seconds show it.
async function changingRate(asset) {
  const out = String(await run(ffprobe, ['-v', 'error', ...inputs, '-select_streams', String(asset.videoIndex), '-read_intervals', '%+8', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', asset.file]));
  const times = out.split(/\s+/).map((line) => parseFloat(line)).filter(Number.isFinite).sort((a, b) => a - b);
  const gaps = times.slice(2, -2).map((time, index) => time - times[index + 1]).filter((gap) => gap > 0.0005).sort((a, b) => a - b);
  if (gaps.length < 8) return undefined;
  const [short, long] = [gaps[Math.floor(gaps.length * 0.02)], gaps[Math.floor(gaps.length * 0.98)]];
  return long > short * 1.3 ? [1 / long, 1 / short].map((rate) => Math.round(rate)) : undefined;
}

async function detailsOf(asset) {
  const { streams = [] } = JSON.parse(await run(ffprobe, ['-v', 'error', ...inputs, '-show_entries', 'stream=index,codec_type,codec_name,channels,bit_rate,pix_fmt', '-of', 'json', asset.file]));
  const [video, audio] = [asset.videoIndex, asset.audioIndex].map((index) => streams.find((stream) => stream.index === index));
  const [size, changed] = asset.revision.split(':').map(Number);
  const rates = asset.kind === 'video' ? await changingRate(asset).catch(() => undefined) : undefined;
  return { size, changed, folder: asset.sampleKey || asset.soundKey || asset.shapeKey ? '' : path.dirname(asset.file), ...(video && { picture: coding(video.codec_name) }), ...(audio && { sound: coding(audio.codec_name), channels: audio.channels }), ...(rates && { rates }), ...(asset.hdr && { hdr: asset.hdr }) };
}

module.exports = { detailsOf, differences, factsOf };
