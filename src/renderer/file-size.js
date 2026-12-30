// How a video gets under a largest file size: how many bits it may use, and whether its picture has to become smaller for that.
import { exportSize, videoBitrate } from './project-model.js';

// One MB is a million bytes. Programs that count 1,048,576 for it take the file as well.
export const megabyte = 1e6;
export const readySizes = Object.freeze([10, 16, 25, 50, 100]);
export const cleanLimit = (value) => Number.isFinite(value) && value >= 0.1 && value <= 100000 ? value : undefined;

const steps = [2160, 1440, 1080, 900, 720, 540, 480, 360, 240];
// Under this many bits for each point the picture gets blocks. Twice the pictures a second do not need twice the bits.
const poor = 0.045;
const pictureRate = (fps) => 30 * Math.sqrt(fps / 30);

// `canvas` is [width, height]. `lowered` says that the picture is smaller than wanted, `tight` that it is not good even then.
export function sizePlan({ canvas, size, fps, seconds, limit, extra = 0 }) {
  const wanted = exportSize(canvas, size);
  // The frame of the file: a few bytes for every picture and every piece of sound.
  const room = Math.max(0, limit * megabyte * 0.985 - 6000 - extra - seconds * (fps * 14 + 47 * 10)) * 8 / Math.max(0.01, seconds);
  const audio = [192000, 128000, 96000, 64000, 32000].find((rate) => rate <= room * 0.12) ?? 24000;
  const free = room - audio * 1.03;
  const enough = ([width, height]) => free / (width * height * pictureRate(fps)) >= poor;
  const short = Math.min(...wanted);
  const smaller = steps.filter((step) => step < short).map((step) => exportSize(wanted, Math.round(step * Math.max(...wanted) / short)));
  const chosen = [wanted, ...smaller].find(enough) ?? smaller.at(-1) ?? wanted;
  const [width, height] = chosen;
  // More than this changes nothing that anybody sees.
  const most = videoBitrate({ width, height, fps, quality: 'high' }) * 4;
  return { width, height, wanted, audio, bitrate: Math.floor(Math.max(0, Math.min(most, free))), most, lowered: width < wanted[0], tight: !enough(chosen), possible: free > 20000 };
}
