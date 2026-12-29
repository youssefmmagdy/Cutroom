// Makes the built-in sound effects from code, so there is nothing to license. The result is the same every time.
// Usage: node scripts/generate-sounds.cjs [name ...] [folder]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const rate = 48000;
const tau = Math.PI * 2;
let seed = 1;
// Mulberry32
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}
const between = (low, high) => low + (high - low) * random();
const note = (midi) => 440 * 2 ** ((midi - 69) / 12);
const mix = (from, to, part) => from + (to - from) * part;
const glide = (from, to, part) => from * (to / from) ** Math.min(1, Math.max(0, part));
const decay = (time, length) => Math.exp(-time / length);
const hump = (part, peak = 0.5, sharp = 2) => part <= 0 || part >= 1 ? 0 : (part < peak ? Math.sin(part / peak * Math.PI / 2) : Math.cos((part - peak) / (1 - peak) * Math.PI / 2)) ** sharp;

function make(seconds, sample) {
  const data = new Float64Array(Math.round(seconds * rate));
  for (let index = 0; index < data.length; index++) data[index] = sample(index / rate, index / data.length);
  return data;
}
// A tone whose pitch, a number or a function of time, may move.
function tone(seconds, pitch, level, shape = Math.sin) {
  let phase = 0;
  return make(seconds, (time, part) => {
    phase += (typeof pitch === 'function' ? pitch(time, part) : pitch) * tau / rate;
    return shape(phase) * level(time, part);
  });
}
const square = (phase) => Math.tanh(Math.sin(phase) * 6);
const saw = (phase) => { let sum = 0; for (let n = 1; n < 9; n++) sum += Math.sin(phase * n) / n; return sum * 0.6; };
const noise = (seconds, level = () => 1) => make(seconds, (time, part) => (random() * 2 - 1) * level(time, part));

// State variable filter with a moving cutoff.
function filter(data, kind, cutoff, sharp = 0.8) {
  let low = 0;
  let band = 0;
  const result = new Float64Array(data.length);
  for (let index = 0; index < data.length; index++) {
    const hertz = typeof cutoff === 'function' ? cutoff(index / rate, index / data.length) : cutoff;
    const g = Math.tan(Math.PI * Math.min(0.45, hertz / rate));
    const k = 1 / sharp;
    const v1 = (band + g * (data[index] - low)) / (1 + g * (g + k));
    const v2 = low + g * v1;
    band = 2 * v1 - band;
    low = 2 * v2 - low;
    result[index] = kind === 'low' ? v2 : kind === 'band' ? v1 * k : data[index] - k * v1 - v2;
  }
  return result;
}
function add(target, source, at = 0, level = 1) {
  const start = Math.round(at * rate);
  for (let index = 0; index < source.length && start + index < target.length; index++) if (start + index >= 0) target[start + index] += source[index] * level;
  return target;
}
const silence = (seconds) => new Float64Array(Math.round(seconds * rate));
const sum = (seconds, ...parts) => parts.reduce((target, [source, at, level]) => add(target, source, at, level), silence(seconds));
const drive = (data, amount) => data.map((value) => Math.tanh(value * amount));
const backwards = (data) => data.slice().reverse();

// A room: many short echoes that fade away, darker than the sound itself.
function room(data, seconds, level, extra = seconds) {
  const result = new Float64Array(data.length + Math.round(extra * rate));
  result.set(data);
  const wet = new Float64Array(result.length);
  for (const [delay, gain] of [[0.0297, 0.8], [0.0371, 0.78], [0.0411, 0.76], [0.0437, 0.74], [0.0533, 0.7], [0.0617, 0.68]]) {
    const size = Math.round(delay * rate);
    const back = 10 ** (-3 * delay / seconds);
    const line = new Float64Array(result.length);
    let dark = 0;
    for (let index = 0; index < line.length; index++) {
      const old = index >= size ? line[index - size] : 0;
      dark += (old - dark) * 0.55;
      line[index] = (index < data.length ? data[index] : 0) + dark * back;
      wet[index] += old * gain / 6;
    }
  }
  for (const size of [241, 577]) for (let index = wet.length - 1; index >= size; index--) wet[index] = wet[index] * 0.7 + wet[index - size] * 0.5;
  for (let index = 0; index < result.length; index++) result[index] += wet[index] * level;
  return result;
}

const airy = (seconds, from, top, to, peak, sharp = 1.6, power = 2) => filter(noise(seconds, (time, part) => hump(part, peak, power)), 'band',
  (time, part) => part < peak ? glide(from, top, part / peak) : glide(top, to, (part - peak) / (1 - peak)), sharp);
const strike = (partials, seconds) => partials.map(([hertz, level, length]) => [tone(seconds, hertz, (time) => level * decay(time, length) * Math.min(1, time * 2000)), 0, 1]);
const bell = (hertz, seconds, length, bright = 1) => sum(seconds, ...strike([[hertz, 1, length], [hertz * 2.01, 0.5 * bright, length * 0.6], [hertz * 3.02, 0.28 * bright, length * 0.4], [hertz * 5.4, 0.16 * bright, length * 0.2]], seconds));
const tap = (hertz, length, level = 1) => sum(length * 8, [filter(noise(length * 8, (time) => decay(time, length)), 'band', hertz, 2.5), 0, level], [tone(length * 8, hertz * 0.42, (time) => 0.35 * decay(time, length * 0.8)), 0, level]);
const kick = (seconds = 0.45, from = 160, to = 46) => tone(seconds, (time) => to + (from - to) * decay(time, 0.028), (time) => decay(time, seconds * 0.3) * Math.min(1, time * 900));
const snare = (level = 1) => sum(0.22, [filter(noise(0.22, (time) => decay(time, 0.055)), 'high', 1400), 0, 0.7 * level], [tone(0.22, (time) => 185 + 90 * decay(time, 0.012), (time) => decay(time, 0.05)), 0, 0.8 * level]);
const cymbal = (seconds, length) => {
  const metal = make(seconds, (time) => [2.1, 3.17, 4.23, 5.43, 6.79, 8.21].reduce((total, ratio) => total + square(time * tau * 517 * ratio), 0) / 6);
  return filter(sum(seconds, [metal, 0, 0.45], [noise(seconds), 0, 0.8]), 'high', 5200).map((value, index) => value * decay(index / rate, length) * Math.min(1, index / rate * 1500));
};
const boom = (seconds = 2.2) => sum(seconds, [tone(seconds, (time) => 34 + 62 * decay(time, 0.09), (time) => decay(time, seconds * 0.24) * Math.min(1, time * 500)), 0, 1],
  [filter(noise(0.5, (time) => decay(time, 0.07)), 'low', 900), 0, 0.7]);
const beep = (hertz, seconds, shape) => tone(seconds, hertz, (time) => Math.min(1, time * 400, (seconds - time) * 400), shape);
// Short grains at random moments: fire, vinyl, rain on something.
function grains(seconds, perSecond, grain) {
  const target = silence(seconds);
  for (let time = 0; time < seconds; time -= Math.log(1 - random()) / perSecond) add(target, grain(), time);
  return target;
}
const brown = (seconds) => { let value = 0; return make(seconds, () => (value = value * 0.997 + (random() * 2 - 1) * 0.06)); };
const drift = (speed) => { const [a, b, c] = [random() * tau, random() * tau, random() * tau]; return (time) => (Math.sin(time * speed + a) + Math.sin(time * speed * 0.57 + b) + Math.sin(time * speed * 1.63 + c)) / 3; };

const effects = {
  // Moves
  'whoosh-fast': () => airy(0.24, 700, 6200, 2400, 0.45, 1.1),
  'whoosh-long': () => sum(1.3, [airy(1.3, 260, 3000, 420, 0.6, 1.2), 0, 1], [airy(1.3, 120, 700, 140, 0.62, 1), 0, 0.8]),
  'whoosh-deep': () => sum(0.9, [airy(0.9, 90, 620, 110, 0.5, 1.1), 0, 1.4], [tone(0.9, (time, part) => 52 + 48 * hump(part, 0.5), (time, part) => 0.35 * hump(part, 0.5)), 0, 1]),
  'whoosh-double': () => sum(0.62, [airy(0.28, 600, 4200, 1300, 0.45, 1.2), 0, 0.8], [airy(0.36, 500, 5200, 900, 0.45, 1.2), 0.24, 1]),
  swipe: () => airy(0.18, 2400, 8200, 5200, 0.35, 0.9, 1.5),
  spin: () => { const base = airy(1.1, 420, 2600, 520, 0.55, 1.6); return base.map((value, index) => { const part = index / base.length; return value * (0.35 + 0.65 * Math.abs(Math.sin(part * part * 26))); }); },
  // Hits
  boom: () => room(boom(2), 1.6, 0.5, 0.7),
  slam: () => room(sum(0.7, [kick(0.5, 190, 42), 0, 1], [drive(filter(noise(0.4, (time) => decay(time, 0.05)), 'low', 3200), 2), 0, 0.9], [sum(0.7, ...strike([[311, 0.3, 0.12], [467, 0.25, 0.1], [743, 0.2, 0.08], [1187, 0.14, 0.06]], 0.7)), 0, 0.8]), 1.1, 0.6, 0.6),
  punch: () => sum(0.32, [kick(0.3, 230, 60), 0, 1], [filter(noise(0.12, (time) => decay(time, 0.016)), 'band', 1300, 0.7), 0, 1.6], [airy(0.12, 500, 2500, 1500, 0.7, 1), 0, 0.25]),
  clap: () => room(sum(0.3, ...[0, 0.011, 0.023, 0.036].map((at, index) => [filter(noise(0.2, (time) => decay(time, index === 3 ? 0.045 : 0.006)), 'band', 1500, 1.1), at, 1])), 0.5, 0.35, 0.2),
  snap: () => room(sum(0.12, [filter(noise(0.1, (time) => decay(time, 0.007)), 'band', 2700, 2.6), 0, 1.5], [tone(0.1, 1750, (time) => 0.4 * decay(time, 0.009)), 0, 1]), 0.4, 0.4, 0.2),
  'drum-hit': () => room(sum(0.6, [kick(0.5), 0, 1], [snare(), 0, 0.8]), 0.7, 0.3, 0.3),
  crash: () => cymbal(2.4, 0.55),
  // Tension
  'reverse-cymbal': () => { const data = backwards(cymbal(1.8, 0.45)); const edge = rate * 0.012; return data.map((value, index) => value * Math.min(1, (data.length - index) / edge)); },
  'sub-drop': () => tone(1.9, (time, part) => glide(118, 27, part ** 0.7), (time, part) => Math.min(1, time * 60) * (1 - part) ** 1.2, (phase) => Math.tanh(Math.sin(phase) * 1.8)),
  'drum-roll': () => { const target = silence(2.6); let hand = 0; for (let time = 0; time < 2.2; time += 0.042 + between(-0.003, 0.003)) add(target, snare(), time, (0.25 + 0.6 * time / 2.2) * (hand++ % 2 ? 0.85 : 1)); add(target, kick(), 2.24, 1.2); add(target, snare(), 2.24, 1.1); return room(target, 0.5, 0.25, 0.3); },
  suspense: () => { const data = sum(4, ...[36, 43, 48, 49].map((midi, index) => [filter(tone(4, (time) => note(midi) * (1 + 0.004 * Math.sin(time * (2.1 + index * 0.7))), (time, part) => hump(part, 0.8, 1.4), saw), 'low', (time, part) => 180 + 900 * part, 1), 0, 0.4])); return room(data, 1.6, 0.4, 0.4); },
  heartbeat: () => { const beat = (level) => filter(kick(0.26, 88, 42), 'low', 170); const target = silence(3.4); for (let k = 0; k < 4; k++) { add(target, beat(), k * 0.86, 1); add(target, beat(), k * 0.86 + 0.27, 0.65); } return target; },
  // Interface
  send: () => sum(0.34, [airy(0.3, 900, 5200, 6400, 0.55, 1.5), 0, 0.7], [tone(0.2, (time) => glide(520, 1250, time / 0.16), (time, part) => 0.5 * hump(part, 0.3)), 0.02, 1]),
  notification: () => sum(1.1, [bell(note(83), 0.9, 0.16, 0.5), 0, 0.8], [bell(note(88), 0.95, 0.26, 0.5), 0.12, 1]),
  toggle: () => sum(0.13, [tap(2100, 0.004), 0, 0.8], [tap(3000, 0.004), 0.055, 1]),
  keyboard: () => { const target = silence(3.2); let time = 0.03; while (time < 3) { const wide = random() < 0.14; add(target, tap(wide ? 1250 : between(1900, 2900), wide ? 0.009 : 0.0055), time, between(0.55, 1)); add(target, tap(between(3200, 4200), 0.003), time + between(0.045, 0.075), 0.25); time += random() < 0.12 ? between(0.22, 0.36) : between(0.075, 0.16); } return target; },
  'phone-buzz': () => { const buzz = drive(filter(tone(0.42, 168, (time) => Math.min(1, time * 60, (0.42 - time) * 60) * (0.75 + 0.25 * Math.sin(time * tau * 23)), square), 'low', 1300), 1.4); return sum(1.35, [buzz, 0, 1], [buzz, 0.68, 1]); },
  'phone-ring': () => { const ring = tone(0.95, (time) => Math.floor(time * 24) % 2 ? 1046 : 1318, (time) => Math.min(1, time * 200, (0.95 - time) * 60), (phase) => Math.sin(phase) + 0.3 * Math.sin(phase * 2)); return room(sum(2.2, [ring, 0, 1], [ring, 1.2, 1]), 0.4, 0.25, 0.3); },
  doorbell: () => room(sum(2, [bell(note(76), 1.6, 0.42, 0.6), 0, 1], [bell(note(72), 1.5, 0.55, 0.6), 0.5, 1]), 0.9, 0.35, 0.4),
  wrong: () => { const buzz = filter(tone(0.24, 148, (time) => Math.min(1, time * 300, (0.24 - time) * 200), square), 'low', 1700); return sum(0.62, [buzz, 0, 1], [buzz, 0.33, 1]); },
  // Wins
  coin: () => sum(0.75, [beep(note(83), 0.075, square), 0, 0.6], [tone(0.65, note(88), (time) => decay(time, 0.15), square), 0.075, 0.6]),
  'level-up': () => sum(1.1, ...[72, 76, 79, 84, 88].map((midi, index) => [tone(index === 4 ? 0.7 : 0.16, note(midi), (time) => decay(time, index === 4 ? 0.2 : 0.07) * Math.min(1, time * 500), square), index * 0.075, 0.5])),
  cash: () => { const target = sum(1.5, [tap(900, 0.012), 0, 1], [tap(1600, 0.01), 0.06, 0.8], [bell(2093, 1.2, 0.34), 0.16, 0.9], [bell(2637, 1.2, 0.3), 0.165, 0.6]); for (let k = 0; k < 9; k++) add(target, bell(between(3800, 6200), 0.2, 0.03), 0.3 + between(0, 0.34), between(0.1, 0.28)); return target; },
  sparkle: () => { const target = silence(1.6); const scale = [84, 86, 88, 91, 93, 96, 98, 100, 103]; for (let k = 0; k < 16; k++) add(target, bell(note(scale[Math.min(8, Math.floor(k / 2 + between(0, 1.6)))]), 0.7, 0.13, 0.5), k * 0.05 + between(0, 0.015), between(0.35, 0.8)); return room(target, 1, 0.45, 0.4); },
  fanfare: () => { const brass = (midi, length) => filter(tone(length, (time) => note(midi) * (1 + 0.003 * Math.sin(time * 34)), (time) => Math.min(1, time * 40, (length - time) * 12), saw), 'low', (time) => 900 + 2600 * Math.min(1, time * 14), 0.9); const target = silence(1.7); for (const [at, length] of [[0, 0.12], [0.15, 0.12], [0.3, 0.12], [0.45, 1.1]]) for (const midi of length > 1 ? [60, 67, 72, 76] : [60, 64, 67]) add(target, brass(midi, length), at, 0.4); return room(target, 0.9, 0.35, 0.3); },
  // Fun
  boing: () => tone(0.85, (time) => 165 + 120 * decay(time, 0.3) * Math.sin(time * tau * (9 + time * 8)) + 90 * time, (time) => decay(time, 0.24) * Math.min(1, time * 400), (phase) => Math.sin(phase) + 0.45 * Math.sin(phase * 2) + 0.2 * Math.sin(phase * 3)),
  'slide-up': () => tone(0.6, (time, part) => glide(430, 1650, part ** 0.9) * (1 + 0.008 * Math.sin(time * 40)), (time) => Math.min(1, time * 60, (0.6 - time) * 40), (phase) => Math.sin(phase) + 0.12 * Math.sin(phase * 2)),
  'slide-down': () => tone(0.8, (time, part) => glide(1650, 330, part ** 0.9) * (1 + 0.008 * Math.sin(time * 40)), (time) => Math.min(1, time * 60, (0.8 - time) * 20), (phase) => Math.sin(phase) + 0.12 * Math.sin(phase * 2)),
  rimshot: () => room(sum(1.6, [snare(), 0, 0.8], [tone(0.4, (time) => 95 + 60 * decay(time, 0.03), (time) => decay(time, 0.1)), 0.17, 1], [kick(), 0.42, 0.8], [cymbal(1.1, 0.24), 0.42, 0.9]), 0.5, 0.25, 0.2),
  'record-scratch': () => { const speed = (part) => part < 0.42 ? Math.sin(part / 0.42 * Math.PI) : -1.25 * Math.sin((part - 0.42) / 0.58 * Math.PI); return sum(0.55, [filter(noise(0.5, (time, part) => Math.abs(speed(part)) ** 1.3), 'band', (time, part) => 350 + 3400 * Math.abs(speed(part)), 2.6), 0, 1.2], [tone(0.5, (time, part) => 90 + 760 * Math.abs(speed(part)), (time, part) => 0.35 * Math.abs(speed(part)), saw), 0, 1]); },
  bubble: () => sum(0.75, ...[0, 0.13, 0.22, 0.38, 0.5].map((at, index) => [tone(0.12, (time) => [420, 560, 380, 680, 520][index] * (1 + time * 9), (time) => decay(time, 0.03) * Math.min(1, time * 600)), at, [1, 0.7, 0.9, 0.6, 0.8][index]])),
  // Camera and machines
  shutter: () => sum(0.24, [tap(3400, 0.005), 0, 1], [filter(noise(0.05, (time) => decay(time, 0.013)), 'band', 5200, 1), 0.006, 0.7], [tap(2300, 0.007), 0.085, 0.9], [filter(noise(0.06, (time) => decay(time, 0.016)), 'band', 3800, 1), 0.09, 0.5]),
  'focus-beep': () => sum(0.28, [beep(2050, 0.06), 0, 1], [beep(2050, 0.06), 0.13, 1]),
  countdown: () => sum(3.7, ...[0, 1, 2].map((at) => [beep(880, 0.13), at, 0.8]), [beep(1760, 0.6), 3, 0.8]),
  censor: () => beep(1000, 1),
  glitch: () => { const target = silence(0.6); let time = 0; while (time < 0.55) { const length = between(0.012, 0.06); const kind = random(); const hertz = between(90, 2600); const piece = kind < 0.4 ? beep(hertz, length, square) : kind < 0.75 ? noise(length) : tone(length, (now) => hertz * (1 + now * 30), () => 1, saw); let held = 0; const step = Math.round(between(2, 18)); add(target, piece.map((value, index) => (index % step ? held : (held = Math.round(value * 5) / 5))), time, between(0.35, 0.9)); time += length + (random() < 0.35 ? between(0.01, 0.05) : 0); } return target; },
  static: () => filter(noise(1.2, (time) => Math.min(1, time * 80, (1.2 - time) * 80) * (0.7 + 0.3 * Math.sin(time * 31) * Math.sin(time * 87))), 'band', 3600, 0.6),
  'tape-stop': () => { let phase = 0; return filter(make(1.1, (time, part) => { phase += tau / rate * glide(1, 0.02, part ** 1.6); return [48, 55, 60, 64, 67].reduce((total, midi) => total + saw(phase * note(midi)), 0) * 0.25 * Math.min(1, time * 80) * (1 - part ** 6); }), 'low', (time, part) => glide(5200, 180, part)); },
  rewind: () => { const chirp = make(1.3, (time) => Math.sin(tau * (900 * time + 700 * time * time) + 5 * Math.sin(tau * 19 * time)) * (0.45 + 0.55 * Math.abs(Math.sin(tau * 9.5 * time)))); return sum(1.3, [filter(chirp, 'high', 700), 0, 0.5], [filter(noise(1.3), 'band', (time) => 2200 + 1500 * Math.sin(tau * 19 * time), 2), 0, 0.5]).map((value, index, { length }) => value * Math.min(1, index / rate * 60, (length - index) / rate * 60)); },
  radar: () => room(tone(0.5, (time) => 1180 - 60 * time, (time) => decay(time, 0.12) * Math.min(1, time * 300)), 1.8, 0.8, 1.3),
  'power-up': () => tone(1, (time, part) => glide(70, 940, part ** 1.4), (time, part) => Math.min(1, time * 20) * hump(part, 0.85, 1), (phase) => Math.sin(phase) + 0.35 * saw(phase * 1.005)),
  'power-down': () => tone(1.2, (time, part) => glide(820, 42, part ** 0.7), (time, part) => Math.min(1, time * 60) * (1 - part), (phase) => Math.sin(phase) + 0.35 * saw(phase * 1.005)),
  laser: () => tone(0.34, (time) => glide(3300, 160, time / 0.26), (time) => decay(time, 0.1) * Math.min(1, time * 800), (phase) => Math.sin(phase + 1.4 * Math.sin(phase * 0.5))),
  // Places
  rain: () => sum(10, [filter(filter(noise(10), 'high', 900), 'low', 8200), 0, 0.3], [grains(10, 260, () => tap(between(1800, 6500), between(0.0008, 0.003), between(0.05, 0.4))), 0, 0.8]),
  wind: () => { const [slow, wide] = [drift(0.9), drift(0.6)]; return filter(filter(noise(10), 'band', (time) => 420 + 260 * slow(time), 3.2).map((value, index) => value * (0.55 + 0.45 * wide(index / rate))), 'low', 1800); },
  waves: () => sum(12, [filter(noise(12, (time) => 0.12 + 0.88 * Math.max(0, Math.sin(time * tau / 6 - 1.1)) ** 2), 'low', (time) => 500 + 3200 * Math.max(0, Math.sin(time * tau / 6 - 1.1)) ** 1.5, 0.7), 0, 1], [brown(12), 0, 0.12]),
  fire: () => sum(10, [filter(brown(10), 'low', 420), 0, 0.6], [grains(10, 16, () => filter(noise(0.03, (time) => decay(time, between(0.001, 0.004))), 'band', between(1200, 5200), 1.4).map(((level) => (value) => value * level)(between(0.2, 1.4) ** 2))), 0, 1]),
  thunder: () => { const roll = [0, 0.5, 1.1, 1.9, 2.6].map((at) => [at, between(0.35, 0.9)]); const level = (time) => roll.reduce((total, [at, amount]) => total + (time > at ? amount * decay(time - at, 0.75) * Math.min(1, (time - at) * 12) : 0), 0); return room(sum(5, [filter(noise(5, level), 'low', (time) => 160 + 900 * decay(time, 0.35), 0.8), 0, 1.6], [filter(noise(0.4, (time) => decay(time, 0.06)), 'band', 1600, 0.6), 0, 0.7]), 2.2, 0.5, 1); },
  'water-drop': () => room(tone(0.16, (time) => 640 + 5200 * time, (time) => decay(time, 0.028) * Math.min(1, time * 500)), 1.3, 0.55, 0.9),
  clock: () => { const target = silence(4); for (let k = 0; k < 4; k++) { add(target, tap(2500, 0.006), k, 1); add(target, tap(1750, 0.007), k + 0.5, 0.8); } return room(target, 0.4, 0.2, 0); },
  crickets: () => { const chirp = (hertz) => tone(0.42, hertz, (time) => Math.max(0, Math.sin(time * tau * 26)) ** 2 * hump(time / 0.42, 0.5, 1)); const target = silence(8); for (const [hertz, gap, level, first] of [[4350, 0.92, 1, 0.1], [4710, 1.13, 0.45, 0.45], [4120, 1.37, 0.3, 0.7]]) for (let time = first; time < 7.6; time += gap * between(0.96, 1.05)) add(target, chirp(hertz), time, level); return target; },
  vinyl: () => sum(10, [filter(noise(10), 'band', 1400, 0.4), 0, 0.06], [brown(10), 0, 0.05], [grains(10, 11, () => tap(between(1500, 6000), between(0.0004, 0.0012), between(0.1, 1) ** 2)), 0, 1])
};
// These run for as long as a scene does, so their edges are soft.
const places = new Set(['rain', 'wind', 'waves', 'fire', 'vinyl', 'crickets']);
const more = require('./more-sounds.cjs')({ add, airy, backwards, beep, between, boom, brown, decay, drift, drive, filter, glide, grains, hump, kick, make, noise, random, rate, room, saw, silence, square, sum, tap, tau, tone });
for (const name of more.places) places.add(name);

function write(name, folder) {
  seed = [...name].reduce((total, letter) => Math.imul(total, 31) + letter.charCodeAt(0), 7);
  // The new ones leave out what small speakers cannot play and only makes them quiet.
  const data = effects[name] ? effects[name]() : filter(more.effects[name](), 'high', 45, 0.7);
  const [open, close] = places.has(name) ? [0.25, 0.5] : [0.0008, 0.02];
  let mean = 0;
  for (const value of data) mean += value / data.length;
  let peak = 0;
  for (let index = 0; index < data.length; index++) {
    data[index] = (data[index] - mean) * Math.min(1, index / rate / open, (data.length - 1 - index) / rate / close);
    peak = Math.max(peak, Math.abs(data[index]));
  }
  if (!(peak > 0)) throw new Error(`${name} is silent.`);
  const ffmpeg = path.join(__dirname, '../vendor/ffmpeg/ffmpeg.exe');
  const file = path.join(folder, `${name}.${effects[name] ? 'flac' : 'ogg'}`);
  const raw = path.join(os.tmpdir(), `cutroom-${process.pid}-${name}.pcm`);
  const save = (level) => {
    const pcm = Buffer.alloc(data.length * 2);
    data.forEach((value, index) => pcm.writeInt16LE(Math.round(value / peak * level * 32767), index * 2));
    fs.writeFileSync(raw, pcm);
    const made = spawnSync(ffmpeg, ['-v', 'error', '-y', '-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', raw,
      '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', ...(effects[name] ? [] : ['-c:a', 'libopus', '-b:a', '96k']), file], { windowsHide: true });
    if (made.status !== 0) throw new Error(`${name}: ${made.stderr}`);
  };
  try {
    save(0.501);
    // Opus changes the highest peak a little, so it is measured and set again.
    let level = 0.501;
    for (let turn = 0; !effects[name] && turn < 4; turn++) {
      const { stdout } = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-f', 's16le', '-ac', '1', 'pipe:1'], { windowsHide: true, maxBuffer: 1e8 });
      let high = 1;
      for (let at = 0; at < stdout.length; at += 2) high = Math.max(high, Math.abs(stdout.readInt16LE(at)));
      if (Math.abs(high / 32767 - 0.501) < 0.008) break;
      level = Math.min(0.98, level * 0.501 / (high / 32767));
      save(level);
    }
  } finally { fs.rmSync(raw, { force: true }); }
  return data.length / rate;
}

module.exports = { effects: Object.keys(effects), moreEffects: Object.keys(more.effects) };
if (require.main === module) {
  // A folder with a slash in its name takes the sounds instead of the app.
  const folder = process.argv.slice(2).find((word) => /[\\/]/.test(word)) ?? path.join(__dirname, '../assets/sounds');
  const names = process.argv.slice(2).filter((word) => word !== folder);
  for (const name of names.length ? names : [...Object.keys(effects), ...Object.keys(more.effects)]) {
    if (!Object.hasOwn(effects, name) && !Object.hasOwn(more.effects, name)) throw new Error(`There is no sound "${name}".`);
    console.log(name, write(name, folder).toFixed(2));
  }
}
