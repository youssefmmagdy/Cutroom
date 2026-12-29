// Crossfades: the sound of two touching clips runs over into each other, out of the hidden material beyond the cut.
// Both sound engines get finished stems from here: a little longer than the clip, with a curve at the side that blends.
import { clipLength, continues, elapsedAt, isFrozen, roundTime, sourceAfter } from './project-model.js';

export const blendLimits = Object.freeze([0.02, 2]);
// Without hidden material a cut gets a short fade instead.
const least = 0.02;
const shortFade = 0.08;
// Videos often have a little less sound than pictures.
const slack = 0.05;

export const cleanBlend = (blend) => typeof blend?.to === 'string' && /^[a-f0-9-]{1,48}$/.test(blend.to) && Number.isFinite(blend.duration)
  ? { to: blend.to, duration: roundTime(Math.max(blendLimits[0], Math.min(blendLimits[1], blend.duration))) } : undefined;
// Copies of clips blend into copies of their neighbours. `ids` maps old ids to new ones.
export const movedBlend = (clip, ids) => clip.soundBlend ? { ...clip, soundBlend: ids.has(clip.soundBlend.to) ? { ...clip.soundBlend, to: ids.get(clip.soundBlend.to) } : undefined } : clip;

export const assetSound = (clip, assets) => { const asset = assets.get(clip.assetId); return Boolean(asset?.hasAudio && !asset.missing && !isFrozen(clip) && !clip.muted); };

// The clip that starts where this one ends, on the same row.
export const nextTouching = (entries, entry) => entries.find((other) => other.track.id === entry.track.id && other.clip.id !== entry.clip.id && Math.abs(other.start - entry.end) < 0.002);
export const blendLimit = (left, right) => left && right ? Math.max(0, Math.min(blendLimits[1], left.end - left.start, right.end - right.start)) : 0;

// The transitions that blend sound, by the clip on their left: { to, duration }. Sound on a row of its own follows the transition of its picture.
export function soundTransitions(entries, transitions) {
  const found = new Map();
  for (const { from, to, duration, sound } of transitions ?? []) if (sound) {
    found.set(from, { to, duration });
    const [a, b] = [from, to].map((id) => entries.find(({ clip }) => clip.id === id)?.clip.group);
    if (a && b && a !== b) for (const left of entries) if (left.clip.group === a && left.track.kind === 'audio') {
      const right = nextTouching(entries, left);
      if (right?.clip.group === b) found.set(left.clip.id, { to: right.clip.id, duration });
    }
  }
  return found;
}

const after = ({ clip }, asset) => Math.max(0, elapsedAt(clip, asset.duration - (asset.kind === 'video' ? slack : 0)) - clipLength(clip));
const before = ({ clip }) => Math.max(0, -elapsedAt(clip, 0));

// A transition of the picture comes before a blend of the clip itself. What the blends do to each clip: { lead, tail, blendIn, blendOut }. `heard` tells whether an entry makes a sound, `goesOn` whether
// a sound simply runs on over the cut: that stays untouched. A fade that was set by hand at the cut stays too.
export function blendsOf(entries, transitions, assets, heard, goesOn) {
  const found = new Map();
  const drawn = soundTransitions(entries, transitions);
  const lefts = entries.filter(({ clip }) => clip.soundBlend || drawn.has(clip.id));
  const set = (entry, value) => found.set(entry.clip.id, { ...found.get(entry.clip.id), ...value });
  for (const left of lefts) {
    const right = nextTouching(entries, left);
    const wish = [drawn.get(left.clip.id), left.clip.soundBlend].find((blend) => blend && blend.to === right?.clip.id);
    const length = wish && Math.min(wish.duration, blendLimit(left, right));
    if (!length || goesOn(left, right) || left.clip.fadeOut || right.clip.fadeIn) continue;
    const [first, second] = [heard(left), heard(right)];
    if (!first && !second) continue;
    const half = length / 2;
    const tail = first ? Math.min(half, after(left, assets.get(left.clip.assetId))) : half;
    const lead = second ? Math.min(half, before(right)) : half;
    // One recording that goes on with another volume or tone is the same sound twice, and that adds up evenly in a straight line.
    const straight = continues(left, right);
    const curve = tail + lead < least ? { length: Math.min(half, shortFade), straight: true, cut: true } : { length: tail + lead, straight };
    if (first) set(left, { tail: curve.cut ? 0 : tail, blendOut: { length: curve.length, straight: curve.straight } });
    if (second) set(right, { lead: curve.cut ? 0 : lead, blendIn: { length: curve.length, straight: curve.straight } });
  }
  return found;
}

// A stem with its hidden material.
export function longer(stem, { lead = 0, tail = 0, blendIn, blendOut }) {
  const length = clipLength(stem);
  return { ...stem, start: Math.max(0, stem.start - lead), in: lead ? roundTime(Math.max(0, sourceAfter(stem, -lead))) : stem.in, out: tail ? roundTime(sourceAfter(stem, length + tail)) : stem.out,
    ...(blendIn && { blendIn }), ...(blendOut && { blendOut }) };
}

const curveAt = ({ straight }, part) => { const p = Math.max(0, Math.min(1, part)); return straight ? p : Math.sin(p * Math.PI / 2); };
export const blendGain = (clip, elapsed) => (clip.blendIn ? curveAt(clip.blendIn, elapsed / clip.blendIn.length) : 1) *
  (clip.blendOut ? curveAt(clip.blendOut, (clipLength(clip) - elapsed) / clip.blendOut.length) : 1);
// The same for FFmpeg, for a stem of that many samples.
export const blendFilters = ({ blendIn, blendOut }, samples, rate = 48000) => [[blendIn, 'in'], [blendOut, 'out']].flatMap(([blend, side]) => {
  if (!blend) return [];
  const count = Math.max(1, Math.round(blend.length * rate));
  return [`afade=t=${side}:${side === 'out' ? `ss=${Math.max(0, samples - count)}:` : ''}ns=${count}:curve=${blend.straight ? 'tri' : 'qsin'}`];
});
