import { kept, moreVoices, pitched, voiceGroups, wobble } from './more-voices.js';
import { isToneCode, toneCode } from './sound-mix.js';

// What can be done to the sound of a clip: a name for the list and the FFmpeg filters that do it.
// The preview and the export play the same finished file.
const first = {
  even: ['Even volume', 'loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000'],
  clear: ['Clearer speech', 'highpass=f=90,equalizer=f=280:t=q:w=1:g=-3,equalizer=f=3200:t=q:w=1:g=5,acompressor=threshold=0.1:ratio=3:attack=8:release=160:makeup=1.6,alimiter=limit=0.94'],
  bass: ['More bass', 'bass=g=9:f=110,alimiter=limit=0.94'],
  deep: ['Deep', kept(pitched('pitch=0.8'))],
  giant: ['Giant', `${kept(pitched('pitch=0.62'))},bass=g=5,alimiter=limit=0.94`],
  high: ['High', kept(pitched('pitch=1.25'))],
  chipmunk: ['Chipmunk', kept(pitched('pitch=1.65'))],
  robot: ['Robot', "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75,volume=1.6,alimiter=limit=0.94"],
  alien: ['Alien', kept('afreqshift=shift=160,chorus=0.7:0.8:30|42:0.4|0.32:0.5|0.8:2|1.6,alimiter=limit=0.94')],
  whisper: ['Whisper', "afftfilt=real='hypot(re,im)*cos((random(0)*2-1)*6.28)':imag='hypot(re,im)*sin((random(1)*2-1)*6.28)':win_size=256:overlap=0.75,highpass=f=300,volume=1.8,alimiter=limit=0.94"],
  phone: ['Telephone', 'highpass=f=350,lowpass=f=3200,acompressor=threshold=0.08:ratio=5:makeup=2,alimiter=limit=0.94'],
  megaphone: ['Megaphone', kept('highpass=f=550,lowpass=f=3800,acrusher=bits=7:mix=0.4,volume=1.7,aecho=0.9:0.7:28:0.25,alimiter=limit=0.94')],
  radio: ['Old radio', 'highpass=f=420,lowpass=f=2600,acrusher=bits=6:mix=0.3,tremolo=f=5:d=0.18,volume=1.6,alimiter=limit=0.94'],
  echo: ['Echo', kept('aecho=0.85:0.8:280|560|840:0.38|0.2|0.1,alimiter=limit=0.94')],
  hall: ['Big hall', kept('aecho=0.8:0.75:37|61|97|151|223|311:0.34|0.29|0.24|0.19|0.14|0.1,alimiter=limit=0.94')],
  room: ['Small room', kept('aecho=0.85:0.8:11|19|31|47:0.3|0.24|0.17|0.11,alimiter=limit=0.94')],
  underwater: ['Underwater', `lowpass=f=520,lowpass=f=700,${wobble(3.2, 0.35)},volume=1.9,alimiter=limit=0.94`],
  tremble: ['Trembling', wobble(7, 0.6)],
  choir: ['Several voices', kept('chorus=0.6:0.9:45|60|75:0.4|0.36|0.3:0.25|0.4|0.3:2|2.3|1.6,alimiter=limit=0.94')]
};
// The limiter in the ones above turns the sound up to full volume again. Only what is over the line is pressed down here, so ordinary speech stays as it was.
const guard = 'alimiter=limit=0.88:level=0:latency=1';
export const voiceEffects = Object.freeze({ ...Object.fromEntries(Object.entries(first).map(([id, [name, filters]]) => [id, [name, `${filters},${guard}`]])), ...moreVoices });
// The heading over each voice in the list.
const firstOnes = { studio: ['even', 'clear', 'bass'], places: ['echo', 'hall', 'room', 'underwater'], devices: ['phone', 'megaphone', 'radio'] };
const voiceGroup = (id) => voiceGroups[moreVoices[id]?.[2] ?? Object.keys(firstOnes).find((group) => firstOnes[group].includes(id)) ?? 'people'];
// The list in the window: id, name and heading, one group after the other.
export const voiceChoices = Object.values(voiceGroups).flatMap((group) => Object.entries(voiceEffects).filter(([id]) => voiceGroup(id) === group).map(([id, [name]]) => [id, name, group]));

// Brings a clip to the loudness that social apps play at. It comes last, after everything that changes the loudness.
export const levelFilter = 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000';

// What the row of a clip adds, after everything of the clip itself.
export const rowVariant = (row) => [row?.even && 'roweven', toneCode(row?.tone).replace('t', 'r')];

// Which finished sound a clip plays. Empty for the sound as it is in the file.
export const soundVariant = (clip) => [clip.voice && 'clean', Object.hasOwn(voiceEffects, clip.voiceEffect ?? '') && clip.voiceEffect,
  toneCode(clip.tone), clip.level && 'level', ...rowVariant(clip.row)].filter(Boolean).join('-');
// These names become names of files, so only real ones pass.
export function isSoundVariant(variant) {
  if (typeof variant !== 'string' || !variant) return false;
  const parts = variant.split('-');
  for (const fits of [(part) => part === 'clean', (part) => Object.hasOwn(voiceEffects, part), (part) => isToneCode(part) && part[0] === 't', (part) => part === 'level', (part) => part === 'roweven', (part) => isToneCode(part) && part[0] === 'r']) if (parts.length && fits(parts[0])) parts.shift();
  return !parts.length;
}
