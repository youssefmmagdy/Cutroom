// The numbers behind the sound tools: the tone of a clip, music that steps back for speech, and the volume line.
import { cropKeys, keyLimit, restValue } from './keyframes.js';
import { clipLength, elapsedAt, roundTime, sourceAfter, volumeLimit } from './project-model.js';

// Five bands of an equalizer, in decibels, and two tools that go from 0 to 1.
export const toneBands = Object.freeze({ bass: ['Bass', 100, 0.8], warmth: ['Warmth', 300, 1], middle: ['Middle', 1000, 1], clarity: ['Clarity', 3500, 1], air: ['Air', 10000, 0.8] });
export const toneTools = Object.freeze({ even: 'More even', soften: 'Softer S' });
export const bandLimit = 12;
const steps = 10;

export function cleanTone(tone) {
  if (!tone || typeof tone !== 'object') return undefined;
  const part = (key, low, high, grain) => Number.isFinite(tone[key]) ? Math.round(Math.max(low, Math.min(high, tone[key])) * grain) / grain : 0;
  const clean = { ...Object.fromEntries(Object.keys(toneBands).map((key) => [key, part(key, -bandLimit, bandLimit, 1)])), ...Object.fromEntries(Object.keys(toneTools).map((key) => [key, part(key, 0, 1, steps)])) };
  const used = Object.fromEntries(Object.entries(clean).filter(([, value]) => value));
  return Object.keys(used).length ? used : undefined;
}

// A tone as a short word for the name of its file: two digits for each of the seven values.
export function toneCode(tone) {
  const clean = cleanTone(tone);
  if (!clean) return '';
  const digits = [...Object.keys(toneBands).map((key) => (clean[key] ?? 0) + bandLimit), ...Object.keys(toneTools).map((key) => Math.round((clean[key] ?? 0) * steps))];
  return `t${digits.map((value) => String(value).padStart(2, '0')).join('')}`;
}
// The tone of a whole row has its own letter: r.
export const isToneCode = (code) => /^[tr]\d{14}$/.test(code);

// The FFmpeg filters for it. Only the high part of the sound is held back for a softer S, so the voice itself stays.
export function toneFilters(code) {
  const values = code.slice(1).match(/\d\d/g).map(Number);
  const bands = Object.values(toneBands).flatMap(([, frequency, width], index) => values[index] === bandLimit ? [] : [`equalizer=f=${frequency}:t=q:w=${width}:g=${values[index] - bandLimit}`]);
  const [even, soften] = values.slice(5).map((value) => value / steps);
  const level = (decibels) => (10 ** (decibels / 20)).toFixed(4);
  return [...bands,
    ...(soften ? [`acrossover=split=4800:order=8th[low][high];[high]acompressor=threshold=${level(-20 - 16 * soften)}:ratio=${(1.5 + 5 * soften).toFixed(1)}:attack=1:release=60:knee=2[soft];[low][soft]amix=inputs=2:normalize=0`] : []),
    ...(even ? [`acompressor=threshold=${level(-14 - 16 * even)}:ratio=${(1.5 + 3.5 * even).toFixed(1)}:attack=8:release=180:knee=4:makeup=${level(8 * even)}`] : []),
    'alimiter=limit=0.94:level=0:latency=1'].join(',');
}

// Where somebody speaks on the timeline. `runs` gives the speech of a source, in its own seconds.
export function speechOnTimeline(entries, runs) {
  return entries.flatMap(({ clip, start, end }) => (runs.get(clip.assetId) ?? []).filter((run) => run.end > clip.in && run.start < clip.out).map((run) => {
    const [from, to] = [start + elapsedAt(clip, Math.max(run.start, clip.in)), start + elapsedAt(clip, Math.min(run.end, clip.out))].sort((a, b) => a - b);
    return { start: Math.max(start, from), end: Math.min(end, to) };
  })).sort((a, b) => a.start - b.start);
}

// Volume keyframes that lower a clip while somebody speaks: down in the `fade` seconds before, up again after it.
// Short pauses stay low, because music that keeps coming and going is tiring.
export function lowerUnder(clip, start, speech, { to = 0.25, fade = 0.3, pause = 1.2 } = {}) {
  const length = clipLength(clip);
  const normal = restValue(clip, 'volume');
  const low = Math.max(0, Math.min(volumeLimit, normal * to));
  let spans;
  for (let gap = Math.max(pause, 2 * fade + 0.2); ; gap *= 1.5) {
    spans = [];
    for (const run of speech) {
      const [from, until] = [run.start - start, run.end - start + 0.1];
      if (until + fade <= 0 || from - fade >= length) continue;
      const last = spans.at(-1);
      if (last && from - last[1] < gap) last[1] = Math.max(last[1], until);
      else spans.push([from, until]);
    }
    if (spans.length * 4 <= keyLimit) break;
  }
  if (!spans.length) return undefined;
  const points = spans.flatMap(([from, until]) => [{ time: from - fade, value: normal, ease: 'smooth' }, { time: from, value: low }, { time: until, value: low, ease: 'smooth' }, { time: until + fade, value: normal }]);
  // Whole seconds of the clip are kept, and turned into moments of its source.
  const { volume } = cropKeys({ volume: points }, 0, length);
  const placed = volume.map((point) => ({ ...point, time: roundTime(Math.max(clip.in, Math.min(clip.out, sourceAfter(clip, point.time)))), value: roundTime(point.value) }));
  return placed.filter(({ time }, index) => !index || time > placed[index - 1].time);
}

// Height of a volume on the line over a clip, from 0 at the bottom to 1 at the top. Up to 100% has most of the room, and
// quiet volumes get more of it than loud ones, because music under speech lives there.
export const heightOf = (volume) => volume <= 1 ? Math.sqrt(volume) * 0.7 : 0.7 + (volume - 1) / (volumeLimit - 1) * 0.3;
export const volumeAt = (height) => Math.max(0, Math.min(volumeLimit, height <= 0.7 ? (Math.max(0, height) / 0.7) ** 2 : 1 + (height - 0.7) / 0.3 * (volumeLimit - 1)));
