// Makes music as long as the video. Which bars go or come twice is decided in `sound-tools.cjs`; here it becomes clips.
import { clipLength, elapsedAt, evaluate, isFrozen, mainTrackId, roundTime, speedLimits } from './project-model.js';
import { nextTouching } from './sound-blend.js';
import { valueNow } from './keyframes.js';

// Up to here nobody hears that the pitch goes along (a quarter of a halftone), and the beats stay exact.
const pitchRoom = 0.015;

// Pieces that were fitted before belong together, so they are fitted again as one.
function chainOf(entries, chosen) {
  const chain = [chosen];
  const goesTo = (left, right) => right && right.clip.assetId === left.clip.assetId && left.clip.soundBlend?.to === right.clip.id;
  for (let next = nextTouching(entries, chosen); goesTo(chain.at(-1), next); next = nextTouching(entries, next)) chain.push(next);
  for (let before; (before = entries.find((entry) => entry.track.id === chosen.track.id && Math.abs(entry.end - chain[0].start) < 0.002 && goesTo(entry, chain[0])));) chain.unshift(before);
  return chain;
}

// What the music has to become: { chain, start, end, wish: { from, length } } or { problem }.
export function musicWish(project, assets, id, range) {
  const { entries } = evaluate(project);
  const chosen = entries.find(({ clip }) => clip.id === id);
  const asset = assets.get(chosen?.clip.assetId);
  if (!asset?.hasAudio || asset.missing || isFrozen(chosen.clip)) return { problem: 'Choose the music first.' };
  if (chosen.track.kind !== 'audio') return { problem: 'Only music on a sound row can be fitted. Detach the sound of this clip first.' };
  if (chosen.track.locked) return { problem: 'This row is locked.' };
  const chain = chainOf(entries, chosen);
  const first = chain[0].clip;
  if (chain.some(({ clip }) => clip.curve)) return { problem: 'This music has a speed curve. Reset it first.' };
  const others = entries.filter((entry) => !chain.includes(entry));
  const main = others.filter(({ track }) => track.id === mainTrackId);
  const start = range ? range.start : chain[0].start;
  let end = range ? range.end : Math.max(0, ...(main.length ? main : others.filter(({ clip }) => !clip.off)).map((entry) => entry.end));
  // Another sound on the row stays where it is.
  const row = others.filter(({ track }) => track.id === chosen.track.id);
  if (row.some((entry) => entry.start <= start + 0.002 && entry.end > start + 0.002)) return { problem: 'Another sound lies there on this row.' };
  const stop = Math.min(...row.filter((entry) => entry.start > start).map((entry) => entry.start));
  const blocked = stop < end;
  if (blocked) end = stop;
  if (!(end - start >= 1)) return { problem: range ? 'The range is too short for music.' : 'The music starts at the end of the video. Move it to where it should begin.' };
  const speed = first.speed ?? 1;
  return { chain, start, end, speed, blocked, wish: { from: first.in, length: roundTime((end - start) * speed) } };
}

export function withMusic(project, assets, { chain, start, end, speed }, plan) {
  const { clip: first, track: { id: row } } = chain[0];
  const last = chain.at(-1).clip;
  // Rounded down, so the ending never needs more than the music has.
  const pace = Math.floor(Math.max(speedLimits[0], Math.min(speedLimits[1], speed * plan.speed)) * 1e4 + 1e-3) / 1e4;
  const { id, soundBlend, fadeIn, fadeOut, keys, speed: before, group, preservePitch, ...plain } = first;
  const asset = assets.get(first.assetId);
  const clips = [];
  let at = start;
  for (const [index, piece] of plan.pieces.entries()) {
    const final = index === plan.pieces.length - 1;
    const from = roundTime(piece.in);
    const out = roundTime(final ? Math.min(asset.duration, from + (end - at) * pace) : piece.out);
    clips.push({ ...plain, id: index ? crypto.randomUUID() : id, start: roundTime(at), in: from, out, ...(pace !== 1 && { speed: pace }), ...(pace !== 1 && (preservePitch === false || Math.abs(pace - 1) <= pitchRoom) && { preservePitch: false }), ...(!index && group && { group }) });
    at = roundTime(at + (out - from) / pace);
  }
  for (const [index, clip] of clips.entries()) if (clips[index + 1]) clip.soundBlend = { to: clips[index + 1].id, duration: plan.pieces[index].same ? 0.02 : plan.join };
  if (fadeIn) clips[0].fadeIn = Math.min(fadeIn, clipLength(clips[0]));
  const calm = plan.faded ? Math.max(last.fadeOut ?? 0, Math.min(3, (end - start) / 4)) : last.fadeOut;
  if (calm) clips.at(-1).fadeOut = roundTime(Math.min(calm, clipLength(clips.at(-1)) - (clips[0] === clips.at(-1) ? clips[0].fadeIn ?? 0 : 0)));
  // Changes of the volume stay at their places in the video.
  if (chain.some(({ clip }) => clip.keys?.volume)) {
    const moment = start - chain[0].start;
    const points = [...new Set(chain.flatMap(({ clip, start: begin }) => (clip.keys?.volume ?? []).filter(({ time }) => time >= clip.in && time <= clip.out).map(({ time }) => Math.round((begin + elapsedAt(clip, time) + moment) * 1000) / 1000)))].sort((a, b) => a - b);
    const loud = (time) => { const entry = chain.findLast((item) => item.start + moment <= time + 0.001) ?? chain[0]; return valueNow(entry.clip, 'volume', Math.min(entry.clip.out, entry.clip.in + (time - moment - entry.start) * (entry.clip.speed ?? 1))); };
    for (const clip of clips) {
      const until = clip.start + clipLength(clip);
      const times = [clip.start, ...points.filter((time) => time > clip.start + 0.005 && time < until - 0.005), until];
      clip.keys = { volume: times.map((time) => ({ time: roundTime(Math.min(clip.out, clip.in + (time - clip.start) * pace)), value: loud(time) })) };
    }
  }
  const gone = new Set(chain.map(({ clip }) => clip.id));
  return { ...project, tracks: project.tracks.map((track) => track.id === row ? { ...track, clips: [...track.clips.filter((clip) => !gone.has(clip.id)), ...clips].sort((a, b) => a.start - b.start) } : track) };
}

const bars = (count) => `${count} whole ${count === 1 ? 'bar' : 'bars'}`;
// Says in a sentence what was done.
export function fitNote(plan, { blocked } = {}) {
  const pace = Math.round(Math.abs(plan.speed - 1) * 1000) / 10;
  const where = blocked ? ' It ends where the next sound on its row begins.' : '';
  if (!plan.steady) return `No steady beat was found, so the music plays from its beginning and fades out at the end.${where}`;
  const done = !plan.bars || plan.pieces.length < 2 ? '' : plan.bars < 0 ? `${bars(-plan.bars)} ${plan.bars === -1 ? 'was' : 'were'} taken out of the middle. ` : `${bars(plan.bars)} ${plan.bars === 1 ? 'comes' : 'come'} twice in the middle. `;
  return `The music fits. ${done}${pace >= 0.1 ? `It plays ${pace} % ${plan.speed > 1 ? 'faster' : 'slower'}. ` : ''}${plan.faded ? 'It fades out at the end, because its own ending does not fit into this length.' : ''}${where}`.trim();
}
export const noFit = 'No steady beat was found and the music is shorter than the video, so it cannot be made longer without a jump that is heard.';
