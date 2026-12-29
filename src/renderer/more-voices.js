// The second set of voices, as FFmpeg filters. Each keeps the length and the moment of every word, so that lips stay in step.

// FFmpeg's wobble starts with uncleared memory: a loud click, or a value that no encoder takes. So one wobble of silence goes
// in before the sound and is cut off right behind it. The wobble itself stands where it stood.
export function wobble(times, depth) {
  const one = Math.round(48000 / times);
  return `adelay=${one}S:all=1,vibrato=f=${times}:d=${depth},atrim=start_sample=${one},asetpts=PTS-STARTPTS`;
}

// Everything ends here. The encoder adds up to a quarter to sharp sounds, and nothing may come over 0.95.
const end = 'alimiter=limit=0.72:level=0';
// Several copies of the sound, each with its own filters, mixed again. The mix is as long as the first one, which is the sound
// itself with its level: what rings on or comes late makes nothing longer.
const layers = (own, ...others) => `asplit=${others.length + 1}[a0]${others.map((_, index) => `[b${index}]`).join('')};[a0]volume=${own}[c];${others.map((filters, index) => `[b${index}]${filters}[d${index}]`).join(';')}`
  + `;[c]${others.map((_, index) => `[d${index}]`).join('')}amix=inputs=${others.length + 1}:duration=first:normalize=0`;
// The same filters, cut where the sound ends. An echo would make the file longer than the picture.
export const kept = (filters) => layers(0, filters);
// The pitch changer keeps the last moment to itself, so silence goes in behind the sound. What stands in no mix needs `kept`.
export const pitched = (options) => `apad=pad_len=12000,rubberband=${options}`;
// Every piece of the voice gets the same phase again and again, which takes its melody away. The window makes it late by its length.
const flat = (size) => `afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=${size}:overlap=0.75`;
// A room is noise that dies away: `seconds` until it is silent, between two frequencies, `late` milliseconds behind the voice.
function space({ own, wet, seconds, low, high, late = 0, before = 'anull', more = '' }) {
  const ring = `aevalsrc='(random(0)*2-1)*exp(-6.9*t/${seconds})|(random(1)*2-1)*exp(-6.9*t/${seconds})':d=${seconds}:s=48000,highpass=f=${low},lowpass=f=${high}${more}${late ? `,adelay=${late}:all=1` : ''}`;
  return `${before},asplit[v][w];${ring}[r];[w][r]afir=irnorm=2:wet=${wet}:minp=1024[x];[v]volume=${own}[y];[y][x]amix=inputs=2:duration=first:normalize=0,${end}`;
}
// Noise of a device under the voice, as long as the voice.
const under = (noise, level, filters) => `${filters}[q];${noise},volume=${level}[n];[q][n]amix=inputs=2:duration=first:normalize=0,${end}`;
const squash = (threshold, ratio, makeup) => `acompressor=threshold=${threshold}:ratio=${ratio}:attack=4:release=120:makeup=${makeup}`;

export const voiceGroups = Object.freeze({ studio: 'Studio', people: 'Characters', places: 'Places', devices: 'Devices' });
export const moreVoices = {
  // Studio
  warm: ['Warm', `highpass=f=60,equalizer=f=190:t=q:w=0.9:g=4.5,equalizer=f=3400:t=q:w=1:g=-3,treble=g=-4:f=7000,asoftclip=type=tanh:threshold=0.9,volume=0.8,${end}`, 'studio'],
  bright: ['Bright', `highpass=f=90,equalizer=f=3800:t=q:w=0.9:g=4,treble=g=8:f=6500,volume=0.8,${end}`, 'studio'],
  host: ['Radio host', `highpass=f=55,equalizer=f=115:t=q:w=1:g=6,equalizer=f=420:t=q:w=1:g=-4,equalizer=f=4600:t=q:w=1:g=5,${squash(0.06, 6, 3)},${end}`, 'studio'],
  thin: ['Less boom', `highpass=f=150,equalizer=f=230:t=q:w=0.8:g=-8,equalizer=f=500:t=q:w=1:g=-2,volume=1.25,${end}`, 'studio'],
  wide: ['Wide', `${layers(0.75, `${pitched('pitch=1.006')},adelay=11:all=1,pan=stereo|c0=0.6*c0|c1=0*c1`, `${pitched('pitch=0.994')},adelay=17:all=1,pan=stereo|c0=0*c0|c1=0.6*c1`)},${end}`, 'studio'],
  soft: ['Softer S', `deesser=i=0.8:m=0.8:f=0.3,equalizer=f=7200:t=q:w=0.6:g=-10,${end}`, 'studio'],
  strong: ['Strong and close', `highpass=f=80,${squash(0.02, 9, 5)},equalizer=f=2500:t=q:w=1:g=2,${end}`, 'studio'],
  // Characters
  monster: ['Monster', `${layers(0, `${pitched('pitch=0.66')},volume=0.9`, `${pitched('pitch=0.5')},volume=0.7`)},asoftclip=type=atan:threshold=0.5,bass=g=4:f=120,tremolo=f=27:d=0.35,volume=1.8,${end}`, 'people'],
  baby: ['Small child', `${kept(pitched('pitch=1.42'))},highpass=f=220,equalizer=f=3200:t=q:w=1:g=3,volume=0.85,${end}`, 'people'],
  ghost: ['Ghost', space({ own: 0.6, wet: 0.7, seconds: 2.6, low: 500, high: 5200, late: 30, before: `${kept(pitched('pitch=1.08'))},${wobble(1.6, 0.4)},highpass=f=350` }), 'people'],
  helium: ['Helium', `${kept(`apad=pad_len=12000,asetrate=48000*1.42,aresample=48000,${pitched('tempo=0.70422535:pitch=0.78:formant=preserved')}`)},highpass=f=160,volume=0.85,${end}`, 'people'],
  twins: ['Two voices', `${layers(0, `${pitched('pitch=0.93')},pan=stereo|c0=1.1*c0|c1=0.35*c1`, `${pitched('pitch=1.08')},adelay=16:all=1,pan=stereo|c0=0.35*c0|c1=1.1*c1`)},${end}`, 'people'],
  below: ['Octave below', `${layers(0.65, `${pitched('pitch=0.5')},volume=0.75`)},${end}`, 'people'],
  machine: ['Heavy robot', `apad=pad_len=960,${flat(1024)},atrim=start_sample=960,asetpts=PTS-STARTPTS,lowpass=f=4200,volume=4.5,${end}`, 'people'],
  metal: ['Metal voice', `${kept('tremolo=f=46:d=0.96,aecho=0.8:0.7:6|13:0.5|0.35,highpass=f=180,volume=2')},${end}`, 'people'],
  cyborg: ['Half robot', `${layers(0.55, `${flat(512)},volume=1.6`)},flanger=delay=3:depth=2:regen=40:speed=0.4,volume=2,${end}`, 'people'],
  dizzy: ['Dizzy', `${wobble(1.1, 0.95)},${wobble(0.6, 0.8)},volume=0.9,${end}`, 'people'],
  // Places
  cave: ['Cave', space({ own: 0.7, wet: 0.38, seconds: 2.4, low: 120, high: 2200, late: 60 }), 'places'],
  church: ['Church', space({ own: 0.75, wet: 0.6, seconds: 4.5, low: 220, high: 7000, late: 28 }), 'places'],
  stadium: ['Stadium', space({ own: 0.9, wet: 0.55, seconds: 2.2, low: 300, high: 3600, late: 90, before: `highpass=f=260,lowpass=f=5200,${squash(0.08, 4, 1.6)},${layers(0.8, 'adelay=190:all=1,volume=0.5', 'adelay=410:all=1,volume=0.35')}` }), 'places'],
  bathroom: ['Bathroom', space({ own: 0.65, wet: 0.7, seconds: 0.75, low: 500, high: 9000, more: ',equalizer=f=1300:t=q:w=3:g=8,equalizer=f=2700:t=q:w=3:g=6' }), 'places'],
  tunnel: ['Tunnel', space({ own: 0.6, wet: 0.4, seconds: 1.5, low: 140, high: 1700, late: 12, more: ',aecho=0.8:0.9:9|18|27:0.7|0.5|0.35' }), 'places'],
  door: ['Behind a door', space({ own: 1.1, wet: 0.35, seconds: 0.5, low: 110, high: 480, late: 8, before: 'highpass=f=150,lowpass=f=420,lowpass=f=420,equalizer=f=260:t=q:w=1.5:g=6,volume=0.6' }), 'places'],
  station: ['Station speaker', space({ own: 1.1, wet: 0.6, seconds: 2.8, low: 600, high: 3200, late: 110, before: `highpass=f=480,lowpass=f=3300,${squash(0.07, 6, 2)},acrusher=bits=8:mix=0.35` }), 'places'],
  canyon: ['Mountains', `${layers(0.85, 'lowpass=f=3800,adelay=520:all=1,volume=0.42', 'lowpass=f=2400,adelay=1040:all=1,volume=0.24', 'lowpass=f=1500,adelay=1560:all=1,volume=0.14')},${end}`, 'places'],
  far: ['Far away', space({ own: 0.75, wet: 0.65, seconds: 1.4, low: 420, high: 2600, late: 20, before: 'highpass=f=380,lowpass=f=2900' }), 'places'],
  // Devices
  walkie: ['Walkie-talkie', under("anoisesrc=color=white:amplitude=0.05:seed=7:sample_rate=48000,highpass=f=1200,lowpass=f=4200", 0.5, `highpass=f=520,lowpass=f=2700,${squash(0.03, 12, 4)},volume=3,asoftclip=type=hard:threshold=0.5,acrusher=bits=6:mix=0.4,volume=0.75`), 'devices'],
  intercom: ['Intercom', `${kept('highpass=f=420,lowpass=f=3400,equalizer=f=1050:t=q:w=3:g=9,aecho=0.8:0.7:7|15|24:0.35|0.25|0.15,volume=1.6')},${end}`, 'devices'],
  television: ['Television', `highpass=f=230,lowpass=f=6200,equalizer=f=780:t=q:w=1.6:g=6,equalizer=f=2400:t=q:w=2:g=-5,${squash(0.1, 4, 1.4)},${end}`, 'devices'],
  gramophone: ['Gramophone', under("aevalsrc='(gt(random(0),0.9997)*(random(1)*2-1)*1.4+(random(2)*2-1)*0.02)':s=48000,highpass=f=700", 0.7, `highpass=f=330,lowpass=f=2900,equalizer=f=1500:t=q:w=2:g=6,${wobble(0.75, 0.3)},asoftclip=type=tanh:threshold=0.6`), 'devices'],
  cassette: ['Cassette', under('anoisesrc=color=pink:amplitude=0.06:seed=3:sample_rate=48000,highpass=f=2500', 0.6, `highpass=f=70,lowpass=f=6800,equalizer=f=120:t=q:w=1:g=3,${wobble(0.9, 0.16)},${wobble(6.5, 0.05)},asoftclip=type=tanh:threshold=0.55`), 'devices'],
  earphone: ['From an earphone', `highpass=f=1700,highpass=f=1300,lowpass=f=9000,equalizer=f=4200:t=q:w=2:g=6,volume=2,${end}`, 'devices'],
  helmet: ['In a helmet', `${kept('highpass=f=120,lowpass=f=2100,aecho=0.8:0.8:3|5|8:0.6|0.45|0.3,equalizer=f=430:t=q:w=2:g=6,volume=0.8')},${end}`, 'devices'],
  answering: ['Answering machine', `highpass=f=300,lowpass=f=3000,acrusher=samples=7:bits=6:mix=0.75,${squash(0.08, 5, 1.6)},${end}`, 'devices']
};
