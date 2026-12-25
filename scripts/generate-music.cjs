// Makes the music without instruments from code: beats on a frame drum (duff), claps, and voices.
// The voices are a model of the human voice: pulses like those of the vocal cords, shaped by the resonances of a mouth.
// Usage: node scripts/generate-music.cjs [name ...]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const rate = 48000;
const tau = Math.PI * 2;
let seed = 1;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}
const between = (low, high) => low + (high - low) * random();
const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const decay = (time, length) => Math.exp(-time / length);
const silence = (seconds) => new Float64Array(Math.ceil(seconds * rate));

function resonator(frequency, sharp) {
  const g = Math.tan(Math.PI * Math.min(0.45, frequency / rate));
  const k = 1 / sharp;
  const a = 1 / (1 + g * (g + k));
  let low = 0;
  let band = 0;
  return { step(input) {
    const v1 = (band + g * (input - low)) * a;
    const v2 = low + g * v1;
    band = 2 * v1 - band;
    low = 2 * v2 - low;
    this.low = v2;
    this.high = input - k * v1 - v2;
    return v1 * k;
  } };
}
function noise(seconds, kind, frequency, sharp, length) {
  const shape = resonator(frequency, sharp);
  const data = silence(seconds);
  for (let index = 0; index < data.length; index++) {
    const band = shape.step((random() * 2 - 1) * decay(index / rate, length));
    data[index] = kind === 'band' ? band : shape[kind];
  }
  return data;
}

// Two channels and a place in between them for each sound.
const stereo = (seconds) => ({ left: silence(seconds), right: silence(seconds) });
function put(target, source, at, level = 1, side = 0) {
  const start = Math.round(at * rate);
  const [left, right] = [level * Math.cos((side + 1) * Math.PI / 4), level * Math.sin((side + 1) * Math.PI / 4)];
  for (let index = Math.max(0, -start); index < source.length && start + index < target.left.length; index++) {
    target.left[start + index] += source[index] * left;
    target.right[start + index] += source[index] * right;
  }
}
// A hall: echoes that thin out and get darker. The two sides differ, which makes it wide.
function hall(target, seconds, level) {
  for (const [name, stretch] of [['left', 1], ['right', 1.037]]) {
    const dry = target[name];
    const wet = new Float64Array(dry.length);
    for (const delay of [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0713, 0.0797]) {
      const size = Math.round(delay * stretch * rate);
      const back = 10 ** (-3 * delay * stretch / seconds);
      const line = new Float64Array(size);
      let dark = 0;
      for (let index = 0, spot = 0; index < dry.length; index++) {
        const old = line[spot];
        dark += (old - dark) * 0.42;
        line[spot] = dry[index] + dark * back;
        wet[index] += old / 8;
        if (++spot === size) spot = 0;
      }
    }
    for (const size of [Math.round(241 * stretch), Math.round(613 * stretch)]) {
      const line = new Float64Array(size);
      for (let index = 0, spot = 0; index < wet.length; index++) {
        const old = line[spot];
        const now = wet[index] + old * 0.6;
        line[spot] = now;
        wet[index] = old - now * 0.6;
        if (++spot === size) spot = 0;
      }
    }
    for (let index = 0; index < dry.length; index++) dry[index] += wet[index] * level;
  }
  return target;
}

// The skin of a frame drum rings in the tones of a circle. There are no jingles on it.
const circle = [[1, 1, 1], [1.59, 0.5, 0.62], [2.14, 0.32, 0.45], [2.3, 0.26, 0.4], [2.65, 0.2, 0.32], [2.92, 0.16, 0.28], [3.6, 0.1, 0.2]];
function skin(seconds, pitch, length, weights, bend) {
  const data = silence(seconds);
  for (const [index, [ratio, level, hold]] of circle.entries()) {
    let phase = 0;
    for (let at = 0; at < data.length; at++) {
      const time = at / rate;
      phase += tau * pitch * ratio * (1 + bend * decay(time, 0.03)) / rate;
      data[at] += Math.sin(phase) * level * weights[index] * decay(time, length * hold) * Math.min(1, time * 1400);
    }
  }
  return data;
}
const join = (...parts) => { const data = new Float64Array(Math.max(...parts.map(([part]) => part.length))); for (const [part, level] of parts) for (let index = 0; index < part.length; index++) data[index] += part[index] * level; return data; };
const strokes = {
  D: (size) => join([skin(0.9, 92 * size * between(0.99, 1.01), 0.3, [1, 0.6, 0.4, 0.3, 0.2, 0.1, 0.1], 0.16), 1], [noise(0.06, 'low', 700, 0.7, 0.012), 0.6]),
  T: (size) => join([skin(0.3, 128 * size * between(0.99, 1.01), 0.1, [0.12, 0.5, 1, 1, 0.9, 0.8, 0.7], 0.03), 0.7], [noise(0.12, 'band', 2900 * between(0.95, 1.05), 0.9, 0.016), 1.5]),
  k: (size) => join([skin(0.2, 134 * size * between(0.99, 1.01), 0.06, [0.08, 0.4, 0.8, 0.9, 0.9, 0.8, 0.7], 0.02), 0.45], [noise(0.08, 'band', 3500 * between(0.95, 1.05), 1, 0.009), 0.8]),
  // Hands and feet
  C: () => { const data = silence(0.25); for (let hand = 0; hand < 5; hand++) { const clap = noise(0.2, 'band', between(1100, 1900), 1.2, between(0.012, 0.03)); const start = Math.round(between(0, 0.022) * rate); for (let index = 0; index < clap.length && start + index < data.length; index++) data[start + index] += clap[index] * 0.7; } return data; },
  S: () => join([skin(0.4, 58, 0.12, [1, 0.3, 0.1, 0, 0, 0, 0], 0.5), 1.1], [noise(0.1, 'low', 380, 0.7, 0.03), 1]),
  // A mouth that plays the drum: b, ts and k
  b: () => join([skin(0.25, 62, 0.09, [1, 0.15, 0, 0, 0, 0, 0], 1.6), 1.1], [noise(0.05, 'band', 900, 0.8, 0.008), 0.6]),
  t: () => join([noise(0.09, 'high', 6200, 0.8, 0.018), 0.55]),
  s: () => join([noise(0.2, 'high', 5600, 0.8, 0.055), 0.45]),
  K: () => join([noise(0.18, 'band', 1900, 0.9, 0.035), 1.5], [noise(0.1, 'high', 4200, 0.8, 0.02), 0.4])
};
// Plays a line of sixteenths, such as "D.T...T.D...T...", with the small unevenness of hands.
const kits = new Map();
function hit(kind, size) {
  const name = `${kind}${size}`;
  if (!kits.has(name)) kits.set(name, Array.from({ length: 5 }, () => strokes[kind](size)));
  return kits.get(name)[Math.floor(random() * 5)];
}
function play(target, line, { bpm, from = 0, level = 1, size = 1, side = 0, loose = 0.004 }) {
  const step = 60 / bpm / 4;
  for (const [index, kind] of [...line.replace(/\s/g, '')].entries()) {
    if (kind === '.') continue;
    const accent = index % 16 === 0 ? 1.1 : index % 4 === 0 ? 1 : 0.86;
    put(target, hit(kind, size), from * 60 / bpm + index * step + between(-loose, loose), level * accent * between(0.88, 1.05), side);
  }
}

// The resonances of the mouth for each vowel: pitch, sharpness and strength.
const vowels = {
  oo: [[320, 5, 1], [800, 8, 0.3], [2250, 14, 0.035], [3200, 16, 0.012]],
  oh: [[480, 6, 1], [860, 9, 0.55], [2450, 16, 0.07], [3300, 18, 0.03]],
  ah: [[690, 7, 1], [1130, 10, 0.62], [2500, 17, 0.17], [3350, 18, 0.09]],
  mm: [[260, 3.5, 1], [980, 9, 0.07], [2150, 13, 0.02], [3000, 15, 0.006]]
};
// One singer. Notes are [beat, length in beats, pitch]. The pitch slides from note to note and is never perfectly still.
function sing(seconds, notes, { bpm, vowel, off, high, late }) {
  const data = silence(seconds);
  const beat = 60 / bpm;
  const mouth = vowels[vowel].map(([frequency, sharp, level]) => ({ filter: resonator(frequency * (high ? 1.16 : 1) * between(0.97, 1.03), sharp), level }));
  const [sway, start, turn] = [between(4.9, 5.7), random() * tau, random() * tau];
  let [phase, pitch, loud, wander, breath] = [0, 0, 0, 0, 0];
  let next = 0;
  let note;
  for (let index = 0; index < data.length; index++) {
    const time = index / rate - late;
    while (next < notes.length && time >= notes[next][0] * beat) note = notes[next++];
    if (!note) continue;
    const since = time - note[0] * beat;
    const left = note[1] * beat - since;
    const follows = next < notes.length && notes[next][0] - note[0] - note[1] < 0.01;
    const goal = left <= 0 ? 0 : left < 0.11 ? (follows ? 0.62 : 0.2) : 1 - 0.18 * Math.min(1, since / 2.5);
    loud += (goal - loud) * (goal > loud ? 0.00042 : 0.00028);
    if (loud < 1e-5 && left <= 0) { pitch = 0; continue; }
    const wanted = hertz(note[2]) * off;
    pitch = pitch ? pitch + (wanted - pitch) * 0.0007 : wanted * 0.975;
    wander += (random() * 2 - 1) * 0.00006 - wander * 0.0002;
    const shake = 0.0052 * Math.min(1, Math.max(0, since - 0.25) * 2) * Math.sin(time * tau * sway + start + 0.6 * Math.sin(time * 0.9 + turn));
    phase += pitch * (1 + shake + wander) / rate;
    phase -= Math.floor(phase);
    // The vocal cords open slowly and shut fast.
    const pulse = phase < 0.42 ? Math.sin(phase / 0.42 * Math.PI) * 0.36 : phase < 0.6 ? -Math.sin((phase - 0.42) / 0.18 * Math.PI / 2) : 0;
    breath += ((random() * 2 - 1) - breath) * 0.5;
    const air = pulse + 0.07 + breath * 0.045 * (phase < 0.6 ? 1 : 0.4);
    let sound = 0;
    for (const { filter, level } of mouth) sound += filter.step(air) * level;
    data[index] = sound * loud;
  }
  return data;
}
// A few singers on one line, each a little off in pitch, time and place.
function choir(target, notes, { bpm, vowel = 'oo', singers = 3, level = 1, side = 0, high = false, wide = 0.5 }) {
  const seconds = Math.min(target.left.length / rate, (notes.at(-1)[0] + notes.at(-1)[1]) * 60 / bpm + 1.5);
  for (let singer = 0; singer < singers; singer++) {
    const spread = singers > 1 ? singer / (singers - 1) * 2 - 1 : 0;
    put(target, sing(seconds, notes, { bpm, vowel, high, off: 2 ** ((spread * 7 + between(-2, 2)) / 1200), late: between(0.004, 0.05) }), 0, level / Math.sqrt(singers), Math.max(-1, Math.min(1, side + spread * wide)));
  }
}

const shift = (notes, beats, pitch = 0) => notes.map(([at, length, midi]) => [at + beats, length, midi + pitch]);
// Turns chords into one line for each voice: every chord lasts `beats`, and a voice that keeps its tone holds it.
function parts(chords, beats, from = 0) {
  return chords[0].map((_, voice) => chords.reduce((notes, chord, index) => {
    const last = notes.at(-1);
    if (last && last[2] === chord[voice] && last[1] < beats * 2) last[1] += beats;
    else notes.push([from + index * beats, beats, chord[voice]]);
    return notes;
  }, []));
}
const repeat = (line, count) => Array(count).fill(line).join('');
const times = (list, count) => Array(count).fill(list).flat();

// A beat of bars, with a lighter start, a fuller middle and a turn at the end of every eight bars.
function beatTrack({ bpm, bars, main, more, turn, extra, size = 1, room = 0.9, wet = 0.22 }) {
  const beats = main.length / 4;
  const track = stereo((bars * beats + 1) * 60 / bpm + 1.5);
  for (let bar = 0; bar < bars; bar++) {
    const from = bar * beats;
    play(track, bar % 8 === 7 ? turn : bar >= 4 && bar % 2 ? more : main, { bpm, from, size });
    if (extra && bar >= 4 && bar < bars - 1) for (const [line, options] of extra) play(track, line, { bpm, from, ...options });
  }
  play(track, 'D', { bpm, from: bars * beats, level: 1.15, size });
  return hall(track, room, wet);
}

const music = {
  // Only drums, hands or a mouth
  'beat-duff': () => beatTrack({ bpm: 84, bars: 14, main: 'D.....T.D...T...', more: 'D.....T.D.k.T.k.', turn: 'D.T...T.D.kkT.kk', extra: [['....k.......k...', { level: 0.4, size: 1.25, side: 0.5 }]] }),
  'beat-lively': () => beatTrack({ bpm: 108, bars: 24, main: 'D.T...T.D...T...', more: 'D.Tk..T.D.k.Tkk.', turn: 'D.T.kkT.D.T.TkTk', extra: [['..k.k.k...k.k.k.', { level: 0.42, size: 1.3, side: 0.55 }], ['D.......D.......', { level: 0.5, size: 0.8, side: -0.4 }]] }),
  'beat-fast': () => beatTrack({ bpm: 132, bars: 30, main: 'D..T..T.D..T..T.', more: 'D.kT.kT.D.kT.kT.', turn: 'D..T..T.DkkTkkTk', extra: [['....C.......C...', { level: 0.55, side: 0.3 }], ['..k...k...k...k.', { level: 0.4, size: 1.3, side: -0.55 }]] }),
  'beat-khaleeji': () => beatTrack({ bpm: 96, bars: 20, main: 'D..D..T.D..D..T.', more: 'D.kD.kT.D.kD.kTk', turn: 'D..D..T.TkTkT.T.', extra: [['C..C..C.C..C..C.', { level: 0.42, side: 0.35 }], ['k.kk.kk.k.kk.kk.', { level: 0.34, size: 1.3, side: -0.5 }]] }),
  'beat-epic': () => { const bpm = 90; const track = stereo(20 * 4 * 60 / bpm + 4); for (let bar = 0; bar < 20; bar++) { const from = bar * 4; const line = bar % 4 === 3 ? 'D.....D.D.D.DDDD' : 'D.....D.D.......'; for (const [size, side, level] of bar < 4 ? [[0.62, 0, 1]] : [[0.62, -0.3, 1], [0.7, 0.35, 0.8], [0.52, 0, 0.8]]) play(track, line, { bpm, from, size, side, level, loose: 0.009 }); if (bar >= 8) play(track, bar % 4 === 3 ? '....T.....T.T.TT' : '....T.......T..k', { bpm, from, level: 0.5, size: 0.85 }); } for (const size of [0.62, 0.52]) play(track, 'D', { bpm, from: 80, size, level: 1.2 }); return hall(track, 2.4, 0.5); },
  'beat-claps': () => { const bpm = 100; const track = stereo(22 * 4 * 60 / bpm + 2.5); for (let bar = 0; bar < 22; bar++) { const from = bar * 4; play(track, 'S.S.C...S.S.C...', { bpm, from, loose: 0.007 }); play(track, 'S.S.C...S.S.C...', { bpm, from, level: 0.7, side: 0.4, loose: 0.012 }); if (bar >= 4) play(track, bar % 4 === 3 ? '........C.C.C.CC' : '......C.......C.', { bpm, from, level: 0.45, side: -0.5 }); } play(track, 'C', { bpm, from: 88, level: 1.2 }); return hall(track, 1.1, 0.35); },
  'beat-mouth': () => { const bpm = 94; const track = stereo(21 * 4 * 60 / bpm + 2); for (let bar = 0; bar < 21; bar++) { const from = bar * 4; play(track, bar % 4 === 3 ? 'b...K..bb.b.K.KK' : bar % 2 ? 'b..bK..b..b.K...' : 'b...K..b..b.K...', { bpm, from }); if (bar >= 2) play(track, 't.t.t.s.t.t.t.st', { bpm, from, level: 0.75, side: 0.25 }); } play(track, 'b', { bpm, from: 84 }); return hall(track, 0.5, 0.16); },

  // Only voices
  'voices-calm': () => {
    const bpm = 72;
    const track = stereo(64 * 60 / bpm + 3);
    const one = [[38, 50, 57, 65], [34, 50, 58, 65], [41, 48, 57, 65], [36, 48, 55, 64]];
    const two = [[38, 50, 57, 65], [43, 50, 58, 62], [45, 49, 57, 64], [38, 50, 57, 62]];
    for (const [voice, notes] of parts([...one, ...two, ...one, ...two], 4).entries()) choir(track, notes, { bpm, vowel: voice === 0 ? 'mm' : 'oo', level: [0.9, 0.6, 0.5, 0.42][voice], side: [0, -0.35, 0.35, 0.1][voice], high: voice === 3 });
    const tune = [[0, 3, 69], [3, 1, 67], [4, 3, 65], [7, 1, 67], [8, 2, 69], [10, 2, 72], [12, 4, 67], [16, 3, 69], [19, 1, 70], [20, 2, 70], [22, 2, 67], [24, 2, 69], [26, 2, 64], [28, 4, 62]];
    choir(track, shift(tune, 16), { bpm, vowel: 'oo', singers: 2, level: 0.62, high: true, wide: 0.2 });
    choir(track, shift(tune, 32, -12), { bpm, vowel: 'ah', singers: 3, level: 0.6, wide: 0.3 });
    choir(track, shift(tune.slice(7), 32), { bpm, vowel: 'oo', singers: 2, level: 0.5, high: true, wide: 0.4 });
    return hall(track, 2.8, 0.75);
  },
  'voices-hopeful': () => {
    const bpm = 84;
    const track = stereo(72 * 60 / bpm + 3);
    const round = [[43, 50, 59, 67], [38, 50, 57, 66], [40, 52, 59, 67], [36, 52, 60, 67]];
    for (const [voice, notes] of parts([...times(round, 4), [43, 50, 59, 67], [43, 50, 59, 67]], 4).entries()) choir(track, notes, { bpm, vowel: voice === 0 ? 'mm' : 'oh', level: [0.85, 0.5, 0.42, 0.34][voice], side: [0, -0.4, 0.4, 0][voice], high: voice === 3 });
    const tune = [[0, 1.5, 59], [1.5, 0.5, 62], [2, 2, 67], [4, 1.5, 66], [5.5, 0.5, 64], [6, 2, 62], [8, 1.5, 64], [9.5, 0.5, 66], [10, 2, 67], [12, 2, 64], [14, 2, 62]];
    const reply = [[0, 2, 71], [2, 1, 69], [3, 1, 67], [4, 3, 69], [7, 1, 66], [8, 2, 67], [10, 1, 66], [11, 1, 64], [12, 2, 64], [14, 2, 66]];
    choir(track, shift(tune, 16), { bpm, vowel: 'ah', singers: 2, level: 0.55, wide: 0.2 });
    choir(track, shift(reply, 32), { bpm, vowel: 'ah', singers: 3, level: 0.5, high: true, wide: 0.4 });
    choir(track, [...shift(tune, 48), [64, 6, 67]], { bpm, vowel: 'ah', singers: 3, level: 0.6, wide: 0.4 });
    choir(track, [...shift(reply, 48), [64, 6, 71]], { bpm, vowel: 'oo', singers: 2, level: 0.42, high: true, wide: 0.6 });
    return hall(track, 2.2, 0.6);
  },
  'voices-deep': () => {
    const bpm = 60;
    const track = stereo(56 * 60 / bpm + 3.5);
    const hold = (pitch) => Array.from({ length: 7 }, (_, index) => [index * 8 + (pitch % 5) * 0.6, 7.2, pitch]).filter(([at]) => at < 55);
    for (const [pitch, level] of [[38, 1], [45, 0.62], [50, 0.42]]) choir(track, hold(pitch), { bpm, vowel: 'mm', singers: 4, level, wide: 0.7 });
    const tune = [[0, 3, 57], [3, 1, 58], [4, 4, 57], [8, 2, 55], [10, 2, 54], [12, 4, 51], [16, 2, 50], [18, 2, 51], [20, 2, 54], [22, 2, 55], [24, 3, 57], [27, 1, 55], [28, 2, 54], [30, 2, 51], [32, 6, 50]];
    choir(track, shift(tune, 8), { bpm, vowel: 'oh', singers: 3, level: 0.75, wide: 0.35 });
    choir(track, [[46, 8, 50]], { bpm, vowel: 'oh', singers: 2, level: 0.5 });
    return hall(track, 3.4, 0.85);
  },

  // Voices with a duff. The first two keep the tempo and the length of the music they stand in for in templates.
  'nasheed-upbeat': () => {
    const bpm = 117;
    const track = stereo(112 * 60 / bpm + 2.5);
    const round = [[38, 50, 57, 66], [45, 52, 57, 64], [47, 50, 59, 66], [43, 50, 59, 62]];
    for (const [voice, notes] of parts(times(round, 7), 4).entries()) choir(track, voice < 1 ? notes : notes.filter(([at]) => at >= 16), { bpm, vowel: voice === 0 ? 'mm' : 'oh', singers: 2, level: [0.8, 0.36, 0.32, 0.26][voice], side: [0, -0.5, 0.5, 0][voice], high: voice === 3 });
    const tune = [[0, 1.5, 66], [1.5, 0.5, 64], [2, 2, 62], [4, 1, 64], [5, 1, 66], [6, 2, 64], [8, 1.5, 62], [9.5, 0.5, 59], [10, 2, 62], [12, 1, 59], [13, 1, 62], [14, 1.5, 62]];
    const reply = [[0, 2, 69], [2, 1, 66], [3, 1, 69], [4, 1.5, 69], [5.5, 0.5, 71], [6, 2, 69], [8, 1.5, 66], [9.5, 0.5, 64], [10, 2, 62], [12, 1, 64], [13, 1, 62], [14, 1.5, 62]];
    choir(track, [...shift(tune, 16), ...shift(tune, 32)], { bpm, vowel: 'oh', level: 0.62, wide: 0.4 });
    choir(track, [...shift(reply, 48), ...shift(reply, 64)], { bpm, vowel: 'ah', level: 0.58, high: true, wide: 0.5 });
    choir(track, [...shift(tune, 80), ...shift(tune, 96)], { bpm, vowel: 'ah', singers: 4, level: 0.66, wide: 0.6 });
    choir(track, [...shift(tune, 80, 12), ...shift(tune, 96, 12)], { bpm, vowel: 'oo', singers: 2, level: 0.3, high: true, wide: 0.6 });
    for (let bar = 0; bar < 28; bar++) {
      const from = bar * 4;
      play(track, bar % 8 === 7 ? 'D.T.kkT.D.T.TkTk' : bar % 2 ? 'D.Tk..T.D.k.Tk..' : 'D.T...T.D...T...', { bpm, from, level: 0.62 });
      if (bar >= 8) play(track, '....C.......C...', { bpm, from, level: 0.42, side: 0.25 });
    }
    play(track, 'D', { bpm, from: 112, level: 0.8 });
    return hall(track, 1.5, 0.4);
  },
  'nasheed-calm': () => {
    const bpm = 84;
    const track = stereo(72 * 60 / bpm + 3);
    const round = [[45, 52, 57, 60], [41, 53, 57, 60], [48, 52, 55, 60], [43, 50, 55, 59]];
    for (const [voice, notes] of parts([...times(round, 4), [45, 52, 57, 60], [45, 52, 57, 60]], 4).entries()) choir(track, notes, { bpm, vowel: voice === 0 ? 'mm' : 'oo', level: [0.8, 0.5, 0.45, 0.4][voice], side: [0, -0.4, 0.4, 0.1][voice] });
    const tune = [[0, 3, 64], [3, 1, 62], [4, 3, 60], [7, 1, 62], [8, 2, 64], [10, 2, 67], [12, 4, 62]];
    const reply = [[0, 3, 69], [3, 1, 67], [4, 2, 65], [6, 2, 64], [8, 3, 64], [11, 1, 62], [12, 2, 59], [14, 2, 62]];
    choir(track, shift(tune, 16), { bpm, vowel: 'oh', singers: 2, level: 0.6, wide: 0.2 });
    choir(track, shift(reply, 32), { bpm, vowel: 'ah', singers: 3, level: 0.52, high: true, wide: 0.4 });
    choir(track, [...shift(tune, 48), [64, 7, 57]], { bpm, vowel: 'ah', singers: 3, level: 0.6, wide: 0.4 });
    for (let bar = 2; bar < 17; bar++) play(track, bar % 4 === 3 ? 'D.....T.D.k.T.k.' : 'D.....T.D...T...', { bpm, from: bar * 4, level: bar < 4 ? 0.36 : 0.5 });
    play(track, 'D', { bpm, from: 68, level: 0.55 });
    return hall(track, 2.1, 0.55);
  },
  'nasheed-epic': () => {
    const bpm = 90;
    const track = stereo(80 * 60 / bpm + 4);
    for (const [pitch, level] of [[38, 0.9], [45, 0.5]]) choir(track, Array.from({ length: 10 }, (_, index) => [index * 8, 7.5, pitch]), { bpm, vowel: 'mm', singers: 3, level, wide: 0.6 });
    const call = [[0, 1.5, 62], [1.5, 0.5, 63], [2, 2, 62], [4, 1, 60], [5, 1, 58], [6, 2, 57], [8, 1.5, 58], [9.5, 0.5, 60], [10, 2, 62], [12, 1, 60], [13, 1, 58], [14, 2, 57]];
    const answer = [[0, 1, 57], [1, 1, 58], [2, 2, 62], [4, 1, 65], [5, 1, 63], [6, 2, 62], [8, 1, 63], [9, 1, 62], [10, 2, 60], [12, 1, 58], [13, 1, 60], [14, 2, 62]];
    choir(track, shift(call, 16), { bpm, vowel: 'oh', singers: 4, level: 0.7, wide: 0.5 });
    choir(track, shift(answer, 32), { bpm, vowel: 'oh', singers: 4, level: 0.7, wide: 0.5 });
    for (const from of [48, 64]) {
      choir(track, shift(from === 48 ? call : answer, from), { bpm, vowel: 'ah', singers: 5, level: 0.75, wide: 0.7 });
      choir(track, shift(from === 48 ? call : answer, from, -12), { bpm, vowel: 'oh', singers: 3, level: 0.6, wide: 0.4 });
    }
    for (let bar = 2; bar < 20; bar++) for (const [size, side, level] of [[0.62, -0.2, 0.62], [0.52, 0.2, 0.5]]) play(track, bar % 4 === 3 ? 'D.....D.D.D.DDDD' : 'D.....D.D.......', { bpm, from: bar * 4, size, side, level, loose: 0.008 });
    for (let bar = 8; bar < 20; bar++) play(track, '....T.......T..k', { bpm, from: bar * 4, level: 0.32, size: 0.85 });
    play(track, 'D', { bpm, from: 80, size: 0.55, level: 0.9 });
    return hall(track, 2.6, 0.6);
  }
};

function write(name, folder) {
  seed = [...name].reduce((total, letter) => Math.imul(total, 31) + letter.charCodeAt(0), 11);
  const { left, right } = music[name]();
  // The quiet rumble below hearing goes, the loudness is the same for all, and peaks are rounded off.
  for (const side of [left, right]) { const cut = resonator(32, 0.7); for (let index = 0; index < side.length; index++) { cut.step(side[index]); side[index] = cut.high; } }
  let power = 0;
  for (let index = 0; index < left.length; index++) power += (left[index] ** 2 + right[index] ** 2) / 2;
  const gain = 10 ** ((name.startsWith('beat-') ? -21 : -22) / 20) / Math.sqrt(power / left.length);
  if (!Number.isFinite(gain)) throw new Error(`${name} is silent.`);
  const pcm = Buffer.alloc(left.length * 4);
  const edge = 1.4 * rate;
  for (let index = 0; index < left.length; index++) {
    const fade = Math.min(1, index / 200, (left.length - 1 - index) / edge);
    for (const [at, side] of [left, right].entries()) pcm.writeInt16LE(Math.round(Math.tanh(side[index] * gain * 1.5) / 1.5 * fade * 32767), index * 4 + at * 2);
  }
  const raw = path.join(os.tmpdir(), `cutroom-${process.pid}-${name}.pcm`);
  fs.writeFileSync(raw, pcm);
  try {
    const made = spawnSync(path.join(__dirname, '../vendor/ffmpeg/ffmpeg.exe'), ['-v', 'error', '-y', '-f', 's16le', '-ar', String(rate), '-ac', '2', '-i', raw,
      '-map_metadata', '-1', '-c:a', 'aac', '-b:a', '160k', '-fflags', '+bitexact', '-flags:a', '+bitexact', path.join(folder, `${name}.m4a`)], { windowsHide: true });
    if (made.status !== 0) throw new Error(`${name}: ${made.stderr}`);
  } finally { fs.rmSync(raw, { force: true }); }
  return left.length / rate;
}

module.exports = { music: Object.keys(music) };
if (require.main === module) {
  const names = process.argv.slice(2);
  for (const name of names.length ? names : Object.keys(music)) {
    if (!Object.hasOwn(music, name)) throw new Error(`There is no music "${name}".`);
    console.log(name, write(name, path.join(__dirname, '../assets/sounds')).toFixed(2));
  }
}
