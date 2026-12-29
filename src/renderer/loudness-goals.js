// How loud a finished video should be, and how high its loudest moment may go.
export const loudnessGoals = Object.freeze({ social: ['Social apps', -14], podcast: ['Podcast', -16], tv: ['TV', -23], none: ['As it is'] });
export const usualPeak = -1;
export const peakLimits = Object.freeze([-9, -0.5]);

// Stored as { goal, peak }, without what is usual: -14 LUFS and -1 dB.
export function cleanLoudness(value) {
  const goal = Object.hasOwn(loudnessGoals, value?.goal ?? '') && value.goal !== 'social' ? value.goal : undefined;
  const peak = Number.isFinite(value?.peak) ? Math.round(Math.max(peakLimits[0], Math.min(peakLimits[1], value.peak)) * 10) / 10 : usualPeak;
  return goal || peak !== usualPeak ? { ...(goal && { goal }), ...(peak !== usualPeak && { peak }) } : undefined;
}
export const goalOf = (project) => { const { goal = 'social', peak = usualPeak } = cleanLoudness(project?.loudness) ?? {}; return { goal, peak, target: loudnessGoals[goal][1] }; };

// What the export is told. A project without a setting of its own is finished exactly as in older versions, and so is one that
// is exported without a goal.
export function loudnessWish(project, wanted = true) {
  const own = cleanLoudness(project?.loudness);
  const { target, peak } = goalOf(project);
  if (!wanted) return own?.peak === undefined ? {} : { peakLimit: peak };
  return { loudnessTarget: target, ...(own && { peakLimit: peak }) };
}
