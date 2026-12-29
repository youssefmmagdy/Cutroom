// The user's own colors, font and logo, the same in every project.
import { hasWords } from './shape-items.js';
import { isSticker, normalizeCaptionAppearance, projectCaptionAppearance, validFont } from './caption-styles.js';
import { addTrack, canvasSize, defaultTransform, evaluate, mainTrackId, roomFor, withClips } from './project-model.js';

export const brandCorners = { topLeft: 'Top left', topRight: 'Top right', bottomLeft: 'Bottom left', bottomRight: 'Bottom right' };
export const brandLimits = { colors: 6, size: [8, 60], opacity: [10, 100] };
const logoFile = /^[a-f\d]{16}\/[^\\/:*?"<>|\u0000-\u001f]{1,80}\.(png|jpe?g|webp)$/i;

// `size` is the longer side of the logo in percent of the shorter side of the video, `opacity` is in percent too.
export function cleanBrand(brand) {
  const number = (value, [low, high], usual) => Number.isFinite(value) ? Math.max(low, Math.min(high, Math.round(value))) : usual;
  const colors = (Array.isArray(brand?.colors) ? brand.colors : []).filter((color) => typeof color === 'string' && /^#[a-f\d]{6}$/i.test(color)).map((color) => color.toLowerCase());
  return { colors: [...new Set(colors)].slice(0, brandLimits.colors), ...(validFont(brand?.font) && { font: brand.font }), ...(logoFile.test(brand?.logo ?? '') && { logo: brand.logo }),
    corner: Object.hasOwn(brandCorners, brand?.corner ?? '') ? brand.corner : 'topRight',
    size: number(brand?.size, brandLimits.size, 24), opacity: number(brand?.opacity, brandLimits.opacity, 100) };
}

export function logoPlace(asset, [width, height], { corner, size, opacity }) {
  const short = Math.min(width, height);
  const factor = short * size / 100 / Math.max(asset.width, asset.height);
  const [w, h] = [asset.width * factor, asset.height * factor];
  // The apps cover the upper and the lower end of an upright video.
  const [side, top, bottom] = height / width > 1.5 ? [short * 0.06, height * 0.08, height * 0.18] : Array(3).fill(short * 0.05);
  const round = (value) => Math.round(value * 10000) / 10000;
  return { x: round((corner.endsWith('Left') ? side + w / 2 : width - side - w / 2) / width - 0.5), y: round((corner.startsWith('top') ? top + h / 2 : height - bottom - h / 2) / height - 0.5),
    scale: round(Math.max(0.05, factor / Math.min(width / asset.width, height / asset.height))), opacity: opacity / 100 };
}

const isLogo = (assetId) => (clip) => clip.assetId === assetId;
export const hasLogo = (project, assetId) => project.tracks.some(({ id, clips }) => id !== mainTrackId && clips.some(isLogo(assetId)));

// The logo over the whole video, above every other picture. One that is there already is replaced, so its length fits again.
export function withLogo(project, assets, assetId, brand) {
  let next = { ...project, tracks: project.tracks.map((track) => track.id === mainTrackId || track.locked || !track.clips.some(isLogo(assetId)) ? track
    : { ...track, clips: track.clips.filter((clip) => !isLogo(assetId)(clip)) }) };
  const { duration, entries } = evaluate(next);
  if (!duration) return null;
  const clip = { id: crypto.randomUUID(), assetId, start: 0, in: 0, out: duration, volume: 1, transform: { ...defaultTransform, ...logoPlace(assets.get(assetId), canvasSize(next, assets), brand) } };
  const highest = Math.min(...entries.filter(({ track }) => track.kind === 'video').map(({ track }) => next.tracks.findIndex(({ id }) => id === track.id)));
  let track = next.tracks.find((lane, index) => lane.kind === 'video' && lane.id !== mainTrackId && !lane.locked && !lane.hidden && index < highest && roomFor(lane.clips, clip));
  if (!track) ({ next, track } = addTrack(next, 'video'));
  next = withClips({ ...next, items: [...new Set([...next.items ?? [], assetId])] }, track.id, [...track.clips, clip]);
  return { next, id: clip.id };
}

// The font goes to every text and caption. The first color marks what stands out: the spoken word, key words and second lines.
export function withBrandLook(project, { font, colors: [accent] }) {
  if (!font && !accent) return project;
  const branded = (appearance) => normalizeCaptionAppearance({ ...appearance, ...(font && { font }), ...(accent && { ...(appearance.accent && { accent }), highlightColor: accent }) });
  const look = branded(projectCaptionAppearance(project));
  return { ...project, captionAppearance: look, captionStyle: look.style, captionLayout: look.layout,
    captions: project.captions.map((cue) => cue.appearance ? { ...cue, appearance: branded(normalizeCaptionAppearance(cue.appearance)) } : cue),
    tracks: project.tracks.map((track) => track.kind !== 'title' || track.locked ? track : { ...track, clips: track.clips.map((clip) => (clip.shape ? !hasWords(clip.shape) : isSticker(clip.text)) ? clip
    : { ...clip, appearance: branded(normalizeCaptionAppearance(clip.appearance)) }) }) };
}
