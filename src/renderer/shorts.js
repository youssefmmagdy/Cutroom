// A part of a long video as a video of its own. As a short it is upright, fills the screen and has captions in a ready look.
import { applyCaptionLook, captionLooks, usualPlace } from './caption-looks.js';
import { cuesOf } from './caption-rhythm.js';
import { projectCaptionAppearance } from './caption-styles.js';
import { cutTimes, rest } from './cuts.js';
import { canvasSize, defaultTransform, evaluate, mainTrackId } from './project-model.js';
import { talkers, timelineWords } from './transcript.js';

// A part that starts or ends just beside a cut starts or ends on it. Otherwise a few frames of another shot would flash up.
const sliver = 0.2;
function onCuts(project, { start, end }) {
  const cuts = evaluate(project).entries.filter(({ track }) => track.id === mainTrackId).flatMap((entry) => [entry.start, entry.end]);
  const [first, last] = [cuts.find((cut) => cut > start && cut - start <= sliver), cuts.findLast((cut) => cut < end && end - cut <= sliver)];
  return { start: first ?? start, end: last ?? end };
}

// Everything outside the part goes, on locked tracks too. `through` names the clips that talk, as in cutTimes.
export function partOf(project, assets, range, { rate, through, name }) {
  const { start, end } = onCuts(project, range);
  const { duration, entries } = evaluate(project);
  // What is only seen for a moment at the edge of the part belongs to the rest of the video.
  const stray = new Set(entries.filter((entry) => entry.track.id !== mainTrackId && Math.min(end, entry.end) - Math.max(start, entry.start) < Math.min(0.3, (entry.end - entry.start) * 0.9)).map(({ clip }) => clip.id));
  const { markers, ...free } = { ...project, tracks: project.tracks.map((track) => ({ ...track, locked: false, clips: track.clips.filter(({ id }) => !stray.has(id)) })),
    captions: project.captions.filter((cue) => Math.min(end, cue.end) - Math.max(start, cue.start) >= Math.min(0.15, (cue.end - cue.start) * 0.9)) };
  const inside = (markers ?? []).filter(({ time }) => time >= start && time < end);
  const { next } = cutTimes({ ...free, ...(inside.length && { markers: inside }) }, assets, rest([{ start, end }], duration), { rate, through });
  return { ...next, name: name.slice(0, 100) };
}

// Clips that filled the wide picture fill the tall one. Stickers, logos and pictures in a corner keep their size.
function upright(project, assets) {
  const plain = ({ transform = {}, assetId }) => { const { x, y, scale } = { ...defaultTransform, ...transform }; return !x && !y && scale === 1 && assets.get(assetId)?.width > assets.get(assetId)?.height; };
  return { ...project, canvas: { ...project.canvas, mode: 'portrait' }, tracks: project.tracks.map((track) => track.kind !== 'video' ? track : { ...track,
    clips: track.clips.map((clip) => track.id === mainTrackId || plain(clip) ? { ...clip, transform: { ...defaultTransform, ...clip.transform, fit: 'fill' } } : clip) }) };
}

// `look` is one of the ready caption looks, "keep" for the captions as they are, or "none". Without it a video that has captions
// keeps them, and one without any gets them from `transcripts`, the words that were heard in its files.
export function shortOf(project, assets, range, { rate, through, name, look, transcripts = new Map(), tall = true }) {
  let next = partOf(project, assets, range, { rate, through, name });
  const [width, height] = canvasSize(next, assets);
  const turned = tall && width / height > 0.7;
  if (turned) next = upright(next, assets);
  const [w, h] = canvasSize(next, assets);
  const { entries, duration } = evaluate(next);
  if (look === 'none') return { ...next, captions: [] };
  const wanted = Object.hasOwn(captionLooks, look ?? '') ? look : next.captions.length || look === 'keep' ? undefined : 'punch';
  if (!next.captions.length) next = { ...next, captions: look === 'keep' ? [] : cuesOf(timelineWords(talkers(entries, assets), transcripts), 'lines', duration) };
  if (wanted) return applyCaptionLook(next, wanted, { aspect: w / h, duration });
  if (!turned) return next;
  const appearance = projectCaptionAppearance(next);
  const layout = usualPlace(appearance.layout, w / h);
  return { ...next, captionAppearance: { ...appearance, layout }, captionLayout: layout };
}
