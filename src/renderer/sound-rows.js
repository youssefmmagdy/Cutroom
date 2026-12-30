// Which row holds voices, which one music and which one effects. Cutroom makes a good guess, and the person can correct it:
// a corrected row keeps it as `soundPart`.
export const partNames = Object.freeze({ voice: 'Voice', music: 'Music', effects: 'Effects' });
export const cleanSoundPart = (value) => Object.hasOwn(partNames, value ?? '') ? value : undefined;

const hints = [
  ['music', /music|song|nasheed|beat|track ?bed|background|موسيقى|نشيد|أنشودة|musik/i],
  ['effects', /effect|sfx|foley|whoosh|click|hit|ambien|room|sound ?fx|مؤثر|effekt/i],
  ['voice', /voice|speech|speak|narrat|dialog|vocal|\bmic\b|record|recitation|interview|صوت|تعليق|stimme|sprach/i]
];

export function soundPartOf(track, assets) {
  if (cleanSoundPart(track.soundPart)) return track.soundPart;
  // What was filmed is nearly always somebody who talks.
  if (track.kind === 'video') return 'voice';
  const named = hints.find(([, words]) => words.test(track.name ?? ''));
  if (named) return named[0];
  const files = track.clips.map((clip) => ({ clip, asset: assets.get(clip.assetId) })).filter(({ asset }) => asset);
  if (files.some(({ clip, asset }) => clip.voice || asset.kind === 'video')) return 'voice';
  const byName = files.map(({ asset }) => hints.find(([, words]) => words.test(asset.name ?? ''))?.[0]).filter(Boolean);
  if (byName.length) return byName.toSorted((a, b) => byName.filter((part) => part === b).length - byName.filter((part) => part === a).length)[0];
  if (files.length && files.every(({ asset }) => asset.soundKey)) return files.some(({ asset }) => asset.duration > 25) ? 'music' : 'effects';
  return files.some(({ asset }) => asset.duration > 25) ? 'music' : 'effects';
}
// The rows that can be heard at all.
export const soundRows = (project, assets) => project.tracks.filter(({ kind, muted, clips }) => ['video', 'audio'].includes(kind) && !muted && clips.some((clip) => !clip.muted && assets.get(clip.assetId)?.hasAudio));
