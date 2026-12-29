// The second set of built-in sounds, made from the same few pieces as the first one in generate-sounds.cjs. Only things and noises: no music.
module.exports = ({ add, airy, backwards, beep, between, boom, brown, decay, drift, drive, filter, glide, grains, hump, kick, make, noise, random, rate, room, saw, silence, square, sum, tap, tau, tone }) => {
  const soft = (time, seconds, open = 0.01, close = 0.03) => Math.min(1, time / open, Math.max(0, seconds - time) / close);
  // The same strength on average, so that the parts of a sound can be weighed against each other.
  const even = (data) => { const mean = Math.sqrt(data.reduce((total, value) => total + value * value, 0) / data.length); return data.map((value) => value / mean); };
  const deep = (seconds, top) => even(filter(filter(brown(seconds), 'high', 55), 'low', top));
  // Something hard that is hit: tones of its own that die away, each with [hertz, level, seconds].
  const struck = (seconds, tones, level = 1) => tones.reduce((target, [hertz, loud, length]) => add(target, tone(seconds, hertz, (time) => loud * level * decay(time, length) * Math.min(1, time * 3000))), silence(seconds));
  const burst = (seconds, length, kind, hertz, sharp) => filter(noise(seconds, (time) => decay(time, length)), kind, hertz, sharp);
  const shaped = (data, level) => data.map((value, index) => value * level(index / rate, index / data.length));
  const repeat = (seconds, times, make) => times.reduce((target, [at, level], index) => add(target, make(index), at, level), silence(seconds));
  // A tube or a tunnel: the sound comes back after a very short time, again and again.
  const comb = (data, hertz, back = 0.8, dark = 0.4) => {
    const size = Math.round(rate / hertz);
    const result = new Float64Array(data.length);
    let low = 0;
    for (let index = 0; index < data.length; index++) {
      low += ((index >= size ? result[index - size] : 0) - low) * (1 - dark);
      result[index] = data[index] + low * back;
    }
    return result;
  };
  // Skin on a thing: it holds and slips many times a second.
  const rub = (seconds, slips, hertz, sharp, level) => {
    let phase = 0;
    let edge = 0;
    const jerks = make(seconds, (time, part) => {
      phase += slips(time, part) * (1 + 0.12 * (random() - 0.5)) / rate;
      if (phase >= 1) { phase -= 1; edge = 0.6 + 0.8 * random(); }
      edge *= 0.985;
      return edge * (random() * 0.5 + 0.5) * level(time, part);
    });
    return hertz.reduce((target, one, index) => add(target, filter(jerks, 'band', one, sharp), 0, 1 / (1 + index * 0.4)), silence(seconds));
  };
  // Pistons: one push for every `hertz`, uneven like the real thing, in a body that rings.
  const engine = (seconds, hertz, body, rough = 0.15, level = () => 1) => {
    let phase = 0;
    let push = 0;
    let force = 1;
    const pushes = make(seconds, (time, part) => {
      phase += (typeof hertz === 'function' ? hertz(time, part) : hertz) / rate;
      if (phase >= 1) { phase -= 1; push = 1; force = 1 + rough * (random() * 2 - 1); }
      push *= 0.9955;
      return (push * force * (0.75 + 0.5 * random()) - 0.1) * level(time, part);
    });
    return body.reduce((target, [one, loud, sharp]) => add(target, filter(pushes, 'band', one, sharp), 0, 2 * loud), filter(filter(pushes, 'high', 45), 'low', 240).map((value) => value * 0.4));
  };
  const drop = (hertz, level = 1) => tone(0.09, (time) => hertz * (1 + time * 11), (time) => level * decay(time, 0.018) * Math.min(1, time * 900));
  const crackle = (low, high) => () => burst(0.02, between(0.0006, 0.003), 'band', between(low, high), 1.6).map(((level) => (value) => value * level)(between(0.15, 1.2) ** 2));
  const latch = (level = 1) => sum(0.16, [tap(1300, 0.005), 0, level], [struck(0.14, [[2380, 0.3, 0.02], [3710, 0.2, 0.012]]), 0, level], [tap(620, 0.012), 0.012, level]);
  const step = (kind) => kind === 'wood' ? sum(0.3, [struck(0.28, [[118, 1, 0.04], [236, 0.5, 0.03], [410, 0.25, 0.018]]), 0, 1], [burst(0.1, 0.008, 'band', 1500, 1), 0, 0.5], [burst(0.12, 0.012, 'band', 900, 1), 0.07, 0.3])
    : kind === 'snow' ? shaped(grains(0.34, 900, crackle(1400, 4200)), (time, part) => hump(part, 0.35, 1.2))
      : shaped(grains(0.3, 420, () => tap(between(900, 5200), between(0.001, 0.005), between(0.1, 0.8))), (time, part) => hump(part, 0.22, 1.1));

  const effects = {
    // Moves
    'whoosh-air': () => airy(0.9, 220, 1300, 260, 0.45, 0.6, 2.4),
    'whoosh-rise': () => airy(0.8, 300, 7600, 9000, 0.93, 1.3, 1.8),
    'whoosh-sharp': () => airy(0.32, 2600, 9600, 3600, 0.4, 7, 1.6),
    'whoosh-rumble': () => room(sum(1.5, [even(airy(1.5, 110, 640, 90, 0.42, 0.8)), 0, 1], [shaped(deep(1.5, 190), (time, part) => hump(part, 0.42)), 0, 1], [even(airy(1.1, 500, 2600, 300, 0.45, 1)), 0.1, 0.6]), 1.2, 0.35, 0.7),
    'whoosh-triple': () => sum(0.86, ...[0, 0.24, 0.48].map((at, index) => [airy(0.34, 700 + index * 350, 3200 + index * 1700, 1200, 0.42, 1.3), at, 0.65 + index * 0.18])),
    'whoosh-flutter': () => { const base = airy(0.95, 900, 3400, 1100, 0.55, 0.9); return base.map((value, index) => value * Math.max(0, Math.sin((index / rate) ** 0.8 * tau * 24)) ** 3); },
    'pass-by': () => { const near = (time) => 1 / (1 + ((time - 0.85) / 0.17) ** 2); const pitch = (time) => 1 - 0.17 * Math.tanh((time - 0.85) * 9); return sum(1.8, [filter(tone(1.8, (time) => 108 * pitch(time), (time) => near(time), saw), 'low', (time) => 300 + 2600 * near(time)), 0, 0.7], [filter(noise(1.8, near), 'band', (time) => 1100 * pitch(time), 0.6), 0, 1.3]); },
    'swipe-soft': () => airy(0.36, 500, 1500, 420, 0.3, 0.8, 1.3),
    'suck-in': () => shaped(filter(noise(0.75), 'band', (time, part) => 280 + 3600 * part ** 3, 1.2), (time, part) => part ** 3.2 * Math.min(1, (0.75 - time) * 260)),
    'whoosh-tunnel': () => comb(airy(1.2, 260, 2600, 320, 0.5, 0.7), 146, 0.93, 0.25),
    'whip': () => room(sum(0.5, [airy(0.22, 900, 7000, 9000, 0.96, 2), 0, 0.3], [burst(0.1, 0.006, 'band', 3000, 0.6), 0.21, 4], [burst(0.2, 0.02, 'band', 2200, 0.8), 0.212, 1]), 0.7, 0.3, 0.3),
    // Hits
    'explosion': () => { const blast = drive(sum(2.6, [filter(noise(2.6, (time) => decay(time, 0.42) * Math.min(1, time * 900)), 'low', (time) => 700 + 6500 * decay(time, 0.2)), 0, 2.6], [boom(2), 0, 0.5], [grains(2.4, 60, crackle(500, 3000)).map((value, index) => value * decay(index / rate, 0.6)), 0.15, 0.9]), 1.7); return room(blast, 1.6, 0.4, 0.5); },
    'hit-wood': () => room(sum(0.3, [struck(0.3, [[412, 1, 0.028], [866, 0.55, 0.02], [1490, 0.3, 0.012]]), 0, 1], [burst(0.05, 0.003, 'band', 2600, 1), 0, 0.9]), 0.4, 0.2, 0.2),
    'hit-metal': () => room(struck(1.6, [[523, 0.7, 0.35], [1391, 1, 0.5], [2277, 0.7, 0.34], [3418, 0.55, 0.24], [4903, 0.35, 0.12], [6710, 0.25, 0.07]]), 0.9, 0.25, 0.4),
    'hit-stone': () => sum(0.6, [struck(0.2, [[190, 1, 0.022], [540, 0.6, 0.012]]), 0, 1], [burst(0.12, 0.01, 'band', 1300, 0.8), 0, 1.3], [tap(1100, 0.007), 0.19, 0.45], [tap(1500, 0.005), 0.29, 0.26], [tap(1300, 0.004), 0.35, 0.14]),
    'hit-double': () => room(sum(0.9, [kick(0.4, 120, 44), 0, 0.85], [kick(0.5, 130, 40), 0.26, 1.1], [burst(0.1, 0.02, 'low', 900), 0, 0.5], [burst(0.1, 0.02, 'low', 900), 0.26, 0.7]), 1.1, 0.45, 0.5),
    'glass-clink': () => struck(1.1, [[2487, 1, 0.24], [4236, 0.55, 0.15], [6884, 0.4, 0.08], [2511, 0.6, 0.2], [9120, 0.2, 0.03]]),
    'glass-break': () => { const target = sum(1.5, [burst(0.2, 0.014, 'high', 2500), 0, 1.6], [struck(0.3, [[1830, 0.7, 0.03], [3270, 0.8, 0.03]]), 0, 1]); for (let k = 0; k < 46; k++) add(target, struck(0.16, [[between(2600, 9500), 1, between(0.008, 0.04)], [between(5000, 12000), 0.6, 0.012]]), 0.015 + 1.1 * random() ** 2.2, between(0.12, 0.6)); return room(target, 0.5, 0.15, 0.2); },
    'stamp-down': () => sum(0.34, [struck(0.2, [[96, 1, 0.035], [205, 0.5, 0.02]]), 0.03, 1.2], [burst(0.12, 0.012, 'band', 700, 0.8), 0.03, 0.9], [tap(2100, 0.004), 0, 0.35], [burst(0.1, 0.02, 'high', 3200), 0.19, 0.13]),
    slap: () => room(sum(0.16, [burst(0.15, 0.011, 'band', 1050, 0.8), 0, 1.6], [burst(0.06, 0.003, 'high', 2600), 0, 1]), 0.45, 0.4, 0.25),
    crack: () => sum(0.42, ...[[0, 1], [0.021, 0.5], [0.058, 0.8], [0.13, 0.3]].map(([at, level]) => [sum(0.09, [burst(0.08, 0.0035, 'band', 2300, 1), 0, 1.5], [struck(0.08, [[640, 0.7, 0.012]]), 0, 1]), at, level])),
    // Tension
    'riser-short': () => sum(0.9, [shaped(filter(noise(0.9), 'band', (time, part) => 240 * 26 ** part, 1.2), (time, part) => part ** 1.7 * Math.min(1, (0.9 - time) * 90)), 0, 1], [tone(0.9, (time, part) => 90 * 6 ** part, (time, part) => 0.3 * part ** 2 * Math.min(1, (0.9 - time) * 90), saw), 0, 0.8]),
    'riser-long': () => sum(4, [shaped(filter(noise(4), 'band', (time, part) => 160 * 40 ** part, 1), (time, part) => part ** 1.8 * Math.min(1, (4 - time) * 60)), 0, 1], [tone(4, (time, part) => (55 + 330 * part ** 2) * (1 + 0.006 * Math.sin(time * 31)), (time, part) => 0.32 * part ** 1.5 * Math.min(1, (4 - time) * 60), saw), 0, 0.7]),
    'riser-pulse': () => { const target = silence(3); for (let time = 0, gap = 0.36; time < 2.93; time += gap, gap = Math.max(0.035, gap * 0.87)) add(target, sum(0.12, [kick(0.12, 90 + time * 60, 60 + time * 45), 0, 1], [burst(0.05, 0.006, 'band', 900 + 1500 * time, 1), 0, 0.8]), time, 0.25 + 0.75 * time / 3); return target; },
    'earthquake': () => { const slow = drift(9); return sum(4, [shaped(deep(4, 150), (time, part) => hump(part, 0.45, 1) * (0.7 + 0.5 * slow(time))), 0, 0.5], [shaped(even(grains(4, 34, () => tap(between(190, 900), between(0.006, 0.02), between(0.1, 0.6)))), (time, part) => hump(part, 0.5, 1.4)), 0, 0.8]); },
    'dark-room': () => { const [a, b] = [drift(0.8), drift(1.3)]; return sum(6, [even(filter(noise(6), 'band', (time) => 155 + 50 * a(time), 7)), 0, 1], [shaped(even(filter(noise(6), 'band', (time) => 720 + 280 * b(time), 9)), (time) => 1 + b(time)), 0, 0.3]); },
    'ear-ringing': () => sum(3.4, [tone(3.4, 6350, (time, part) => 0.7 * Math.min(1, time * 14) * (1 - part) ** 1.4), 0, 1], [tone(3.4, 6391, (time, part) => 0.3 * Math.min(1, time * 14) * (1 - part) ** 1.4), 0, 1], [filter(noise(3.4, (time) => decay(time, 0.5)), 'low', 300), 0, 0.7]),
    'heartbeat-fast': () => { const target = silence(3); for (let k = 0; k < 7; k++) { const at = k * 0.42; add(target, filter(kick(0.18, 104, 50), 'low', 210), at, 0.75 + k * 0.04); add(target, filter(kick(0.15, 96, 48), 'low', 200), at + 0.15, 0.5 + k * 0.03); } return target; },
    'metal-scrape': () => room(rub(1.5, (time, part) => 170 + 260 * part + 40 * Math.sin(time * 17), [1730, 2890, 4370], 14, (time, part) => hump(part, 0.6, 0.9)), 1, 0.35, 0.5),
    // Phone and buttons
    'click-soft': () => tap(780, 0.006),
    'click-mouse': () => sum(0.17, [tap(3100, 0.0022), 0, 1], [tap(1400, 0.004), 0.001, 0.5], [tap(3900, 0.0018), 0.088, 0.62], [tap(1900, 0.003), 0.089, 0.25]),
    'click-double': () => sum(0.33, ...[0, 0.07, 0.155, 0.222].map((at, index) => [tap(index % 2 ? 3900 : 3000, 0.002), at, index % 2 ? 0.55 : 1])),
    'key-enter': () => sum(0.24, [tap(1150, 0.007), 0, 1], [struck(0.12, [[238, 0.7, 0.02]]), 0.002, 1], [tap(3300, 0.0025), 0.003, 0.5], [tap(1900, 0.004), 0.105, 0.42]),
    'screen-tap': () => sum(0.1, [struck(0.09, [[312, 1, 0.009], [905, 0.25, 0.005]]), 0, 1], [burst(0.02, 0.0012, 'high', 4000), 0, 0.25]),
    'ping-soft': () => tone(0.5, 1174, (time) => decay(time, 0.09) * Math.min(1, time * 160)),
    'ping-double': () => sum(0.5, ...[0, 0.14].map((at) => [tone(0.3, (time) => 1568 - 90 * decay(time, 0.01), (time) => decay(time, 0.055) * Math.min(1, time * 500), (phase) => Math.sin(phase) + 0.25 * Math.sin(phase * 3)), at, at ? 1 : 0.75])),
    'ping-wood': () => room(sum(0.4, [struck(0.2, [[840, 1, 0.03], [2350, 0.3, 0.012]]), 0, 1], [struck(0.2, [[840, 1, 0.03], [2350, 0.3, 0.012]]), 0.1, 0.8]), 0.4, 0.25, 0.2),
    'error-low': () => sum(0.42, ...[0, 0.15].map((at) => [filter(tone(0.2, 116, (time) => soft(time, 0.2, 0.004, 0.09), square), 'low', 700), at, 1])),
    'phone-lock': () => sum(0.12, [tap(2600, 0.003), 0, 0.8], [struck(0.1, [[1240, 0.5, 0.012], [420, 0.7, 0.012]]), 0.022, 1]),
    'phone-unlock': () => sum(0.24, [tap(1500, 0.004), 0, 0.7], [airy(0.16, 1800, 5200, 6500, 0.6, 1.6), 0.03, 0.35], [tap(3500, 0.0025), 0.13, 0.9]),
    screenshot: () => sum(0.42, [burst(0.1, 0.009, 'band', 4200, 0.8), 0, 1.3], [tap(2500, 0.005), 0.05, 0.8], [airy(0.26, 3600, 7000, 2600, 0.3, 1), 0.1, 0.3]),
    'phone-buzz-short': () => shaped(drive(filter(tone(0.28, 182, () => 1, square), 'low', 900), 1.2), (time) => soft(time, 0.28, 0.015, 0.05)),
    'line-busy': () => sum(2.2, ...[0, 0.75, 1.5].map((at) => [filter(tone(0.38, 425, (time) => soft(time, 0.38, 0.008, 0.012), (phase) => Math.sin(phase) + 0.2 * Math.sin(phase * 3)), 'low', 2400), at, 1])),
    'scan-beep': () => beep(2730, 0.11, (phase) => Math.tanh(Math.sin(phase) * 2.5)),
    // Fun
    'pop-cork': () => sum(0.55, [tone(0.09, (time) => 290 + 3200 * time, (time) => decay(time, 0.02) * Math.min(1, time * 1500)), 0, 1.2], [shaped(filter(noise(0.5), 'high', 3400), (time) => decay(time, 0.13)), 0.015, 0.3], [shaped(grains(0.5, 160, () => drop(between(2600, 5200), 0.3)), (time) => decay(time, 0.2)), 0.05, 0.5]),
    'pop-tiny': () => tone(0.07, (time) => 1250 + 9000 * time, (time) => decay(time, 0.009) * Math.min(1, time * 2200)),
    'pop-triple': () => sum(0.38, ...[[0, 520], [0.1, 690], [0.19, 910]].map(([at, hertz]) => [tone(0.1, (time) => hertz * (1 + 9 * time), (time) => decay(time, 0.016) * Math.min(1, time * 1200)), at, 1])),
    'balloon-pop': () => room(sum(0.2, [burst(0.18, 0.012, 'low', 5200), 0, 2], [kick(0.12, 260, 90), 0, 0.7], [burst(0.03, 0.002, 'high', 3000), 0, 1.4]), 0.5, 0.4, 0.35),
    'balloon-squeak': () => tone(0.6, (time) => 720 + 260 * Math.sin(time * 21) + 420 * time + 60 * Math.sin(time * 190), (time, part) => hump(part, 0.4, 0.7) * (0.7 + 0.3 * Math.sin(time * 310)), (phase) => Math.tanh(1.8 * Math.sin(phase) + 0.9 * Math.sin(phase * 2 + 0.6))),
    'spring-door': () => tone(1.3, (time) => 96 + 34 * Math.sin(time * tau * 23) * decay(time, 0.5) - 14 * time, (time) => decay(time, 0.36) * Math.min(1, time * 600), (phase) => Math.tanh(2.6 * Math.sin(phase)) + 0.4 * Math.sin(phase * 5)),
    'bubble-one': () => tone(0.16, (time) => 330 + 2300 * time, (time) => decay(time, 0.035) * Math.min(1, time * 260)),
    zap: () => sum(0.36, [tone(0.34, (time) => 2100 * decay(time, 0.11) + 130, (time) => decay(time, 0.12) * Math.min(1, time * 900), square), 0, 0.5], [grains(0.3, 320, crackle(2500, 9000)).map((value, index) => value * decay(index / rate, 0.1)), 0, 1]),
    // Paper and things
    'page-turn': () => sum(0.62, [shaped(filter(noise(0.6), 'band', (time, part) => 2600 + 3400 * part, 0.6), (time, part) => hump(part, 0.62, 2.4) * (0.75 + 0.25 * Math.sin(time * 330))), 0, 0.7], [shaped(grains(0.6, 260, crackle(1800, 7500)), (time, part) => hump(part, 0.55, 1.2)), 0, 0.8], [tap(900, 0.008), 0.5, 0.35]),
    'paper-crumple': () => { const hands = drift(26); return shaped(grains(1.5, 420, crackle(1300, 8800)), (time, part) => hump(part, 0.4, 0.7) * Math.max(0.08, 0.5 + 0.8 * hands(time)) ** 1.5); },
    'paper-tear': () => shaped(grains(0.75, 1500, crackle(1700, 7800)), (time, part) => (0.35 + 0.65 * part) * soft(time, 0.75, 0.03, 0.04)),
    'tape-pull': () => shaped(comb(rub(0.85, (time, part) => 420 + 900 * part, [2300, 5200], 1.2, () => 1), 910, 0.5), (time) => soft(time, 0.85, 0.02, 0.015)),
    'zip-open': () => { const target = silence(0.62); for (let time = 0.01; time < 0.58;) { add(target, tap(between(3000, 3700) + 3400 * time, 0.0022), time, 0.55 + 0.5 * random()); time += 1 / (62 + 230 * hump(time / 0.6, 0.55, 1)); } return sum(0.62, [target, 0, 1], [airy(0.6, 1700, 4800, 5600, 0.7, 1.2), 0, 0.25]); },
    'zip-close': () => { const target = silence(0.55); for (let time = 0.01; time < 0.5;) { add(target, tap(between(2300, 2900) + 700 * (0.5 - time), 0.0028), time, 0.6 + 0.4 * random()); time += 1 / (190 - 210 * time); } add(target, tap(1900, 0.006), 0.505, 1.3); return target; },
    scissors: () => room(repeat(0.95, [[0, 1], [0.46, 0.9]], () => sum(0.36, [shaped(filter(noise(0.22), 'band', (time, part) => 5200 + 2600 * part, 2.4), (time, part) => part ** 1.3 * Math.min(1, (0.22 - time) * 300)), 0, 0.6], [struck(0.14, [[4180, 0.8, 0.02], [6240, 0.6, 0.014], [2210, 0.3, 0.012]]), 0.215, 1])), 0.25, 0.12, 0.1),
    pencil: () => { const target = silence(1.9); let time = 0.02; while (time < 1.75) { const long = between(0.07, 0.19); add(target, shaped(filter(noise(long), 'band', between(2300, 3900), 1), (at, part) => hump(part, 0.4, 0.8) * (0.7 + 0.3 * Math.sin(at * 700))), time, between(0.5, 1)); add(target, tap(1100, 0.004), time, 0.25); time += long + between(0.02, 0.07); } return target; },
    coins: () => { const target = silence(1.15); for (let k = 0; k < 15; k++) { const hertz = between(3300, 5600); add(target, struck(0.3, [[hertz, 1, 0.05], [hertz * 1.53, 0.7, 0.035], [hertz * 2.19, 0.4, 0.02]]), 0.8 * random() ** 1.3, between(0.3, 1)); } return target; },
    keys: () => { const target = silence(1.3); for (let k = 0; k < 30; k++) { const hertz = between(4600, 9200); const wave = Math.floor(k / 10) * 0.38; add(target, struck(0.16, [[hertz, 1, 0.022], [hertz * 1.37, 0.6, 0.016]]), wave + 0.26 * random(), between(0.2, 0.9)); } return target; },
    'box-open': () => sum(0.95, [rub(0.5, (time, part) => 60 + 120 * part, [520, 1150], 1.4, (time, part) => hump(part, 0.6, 0.8)), 0, 1.2], [sum(0.3, [struck(0.2, [[148, 1, 0.03], [390, 0.4, 0.018]]), 0, 1], [burst(0.12, 0.018, 'band', 900, 0.7), 0, 1]), 0.56, 0.9]),
    'match-strike': () => sum(1.3, [shaped(filter(noise(0.2), 'band', 3600, 0.8), (time, part) => hump(part, 0.6, 0.8) * (0.6 + 0.4 * random())), 0, 0.8], [shaped(filter(noise(1.1), 'band', (time) => 900 + 3800 * decay(time, 0.12), 0.6), (time) => Math.min(1, time * 25) * (0.22 + decay(time, 0.16)) * soft(time, 1.1, 0.01, 0.5)), 0.18, 1.2]),
    lighter: () => sum(0.75, ...[0, 0.3].map((at) => [sum(0.2, [grains(0.05, 620, crackle(3200, 8200)), 0, 1.4], [tap(2700, 0.004), 0.05, 0.8]), at, 0.9]), [shaped(filter(noise(0.36), 'low', 900), (time, part) => hump(part, 0.12, 0.9)), 0.36, 0.7]),
    'bottle-open': () => sum(1.7, [struck(0.2, [[2900, 0.7, 0.03], [4730, 0.5, 0.02]]), 0, 1], [tone(0.08, (time) => 300 + 2200 * time, (time) => decay(time, 0.014)), 0.01, 0.9], [filter(noise(1.6, (time) => decay(time, 0.35)), 'high', 4800), 0.02, 0.8], [shaped(grains(1.5, 170, () => drop(between(2400, 5200), between(0.05, 0.3))), (time) => decay(time, 0.7)), 0.15, 0.7]),
    'spray-can': () => shaped(filter(noise(0.85), 'high', 3400), (time) => soft(time, 0.85, 0.018, 0.06) * (0.9 + 0.1 * random())),
    chopping: () => repeat(1.35, [[0, 0.9], [0.21, 0.8], [0.41, 1], [0.62, 0.85], [0.83, 0.95], [1.04, 1]], () => sum(0.18, [struck(0.16, [[between(270, 310), 1, 0.024], [620, 0.45, 0.014]]), 0, 1], [burst(0.04, 0.003, 'band', 3400, 1), 0, 0.9])),
    'cloth-rustle': () => { const hands = drift(15); return shaped(filter(filter(noise(1.1), 'band', 1500, 0.5), 'low', 3200), (time, part) => hump(part, 0.45, 0.8) * Math.max(0.1, 0.45 + 0.9 * hands(time)) ** 2); },
    // Doors and steps
    'door-close': () => room(sum(0.55, [struck(0.4, [[104, 0.8, 0.05], [215, 1, 0.04], [390, 0.7, 0.025]]), 0.05, 0.8], [burst(0.2, 0.022, 'band', 760, 0.6), 0.05, 2.4], [latch(1), 0, 0.9], [latch(1), 0.16, 1.2]), 0.5, 0.25, 0.35),
    'door-creak': () => room(rub(1.7, (time, part) => 34 + 62 * hump(part, 0.55, 1) + 12 * Math.sin(time * 13), [610, 1240, 2160], 11, (time, part) => hump(part, 0.5, 0.5)), 0.7, 0.3, 0.3),
    'door-lock': () => sum(0.75, [grains(0.24, 70, () => tap(between(2600, 5200), 0.003, between(0.2, 0.6))), 0, 1], [latch(0.75), 0.3, 1], [latch(1), 0.52, 1.1]),
    'steps-wood': () => room(repeat(2.5, [[0, 0.9], [0.6, 1], [1.21, 0.85], [1.8, 1]], () => step('wood')), 0.5, 0.25, 0.1),
    'steps-gravel': () => repeat(2.5, [[0, 0.9], [0.58, 1], [1.17, 0.9], [1.76, 1]], () => step('gravel')),
    'steps-snow': () => filter(repeat(2.7, [[0, 0.9], [0.66, 1], [1.33, 0.85], [2, 1]], () => step('snow')), 'low', 4200),
    'steps-run': () => room(repeat(1.9, Array.from({ length: 7 }, (_, index) => [index * 0.255, index % 2 ? 1 : 0.8]), () => sum(0.16, [struck(0.14, [[92, 1, 0.024], [188, 0.5, 0.016]]), 0, 1], [burst(0.08, 0.009, 'band', 1900, 0.7), 0, 0.8])), 0.35, 0.2, 0.1),
    // Machines and engines
    'switch-heavy': () => room(sum(0.3, [struck(0.2, [[210, 1, 0.028], [760, 0.6, 0.02], [1720, 0.4, 0.016]]), 0.02, 1.2], [tap(2400, 0.005), 0, 0.6], [burst(0.1, 0.008, 'band', 1200, 0.8), 0.02, 1]), 0.8, 0.4, 0.5),
    ratchet: () => { const target = silence(0.95); for (let k = 0; k < 17; k++) add(target, sum(0.05, [tap(2050, 0.0032), 0, 1], [struck(0.05, [[940, 0.5, 0.008]]), 0, 1]), k * 0.052 + between(0, 0.004), between(0.75, 1)); return target; },
    servo: () => sum(0.85, [tone(0.8, (time, part) => 340 + 420 * hump(part, 0.45, 0.7), (time) => soft(time, 0.8, 0.03, 0.05) * 0.5, (phase) => saw(phase) * (0.7 + 0.3 * Math.sin(phase * 0.125))), 0, 1], [tap(1500, 0.005), 0, 0.6], [tap(1200, 0.006), 0.78, 0.8]),
    drill: () => sum(1.6, [tone(1.6, (time) => 640 * Math.min(1, time * 6 + 0.15) * Math.min(1, (1.6 - time) * 5 + 0.2), (time) => soft(time, 1.6, 0.03, 0.08), (phase) => square(phase) * 0.5 + saw(phase * 2.01) * 0.6), 0, 0.6], [filter(noise(1.6, (time) => soft(time, 1.6, 0.1, 0.2)), 'band', 3300, 0.8), 0, 0.5]),
    'engine-start': () => { const crank = engine(1, 11, [[210, 0.9, 3], [620, 0.5, 4], [1450, 0.2, 5]], 0.3, (time) => soft(time, 1, 0.02, 0.08)); const run = engine(2.1, (time) => 26 + 58 * Math.exp(-(((time - 0.35) / 0.3) ** 2)) + 3 * decay(time, 0.6), [[118, 1, 2], [330, 0.6, 2], [820, 0.28, 1.6]], 0.25, (time) => soft(time, 2.1, 0.05, 0.7)); return sum(3.05, [crank, 0, 0.55], [run, 0.95, 1.2]); },
    'engine-idle': () => { const wander = drift(3); return engine(5, (time) => 27 + 0.8 * wander(time), [[150, 0.6, 2.4], [390, 1, 2.4], [980, 0.8, 2], [2700, 0.4, 1]], 0.3); },
    motorcycle: () => engine(2.6, (time, part) => 32 + 96 * hump(part, 0.42, 1.3), [[170, 1, 2], [480, 0.9, 1.6], [1300, 0.5, 1.2], [2600, 0.22, 1]], 0.35, (time, part) => soft(time, 2.6, 0.08, 0.7) * (0.55 + 0.45 * hump(part, 0.42, 1))),
    'helicopter': () => { const far = drift(0.8); const turn = (time, late = 0) => Math.max(0, Math.sin(time * tau * 11.2 - late)); return sum(5, [even(shaped(filter(noise(5), 'low', 330), (time) => (0.05 + turn(time) ** 6) * (1 + 0.2 * far(time)))), 0, 1], [even(shaped(filter(noise(5), 'band', 1500, 0.7), (time) => 0.25 + turn(time, 0.5) ** 4)), 0, 0.45]); },
    'plane-cabin': () => sum(6, [deep(6, 380), 0, 0.3], [even(filter(filter(noise(6), 'high', 300), 'low', 2600)), 0, 0.9], [tone(6, (time) => 172 + 0.6 * Math.sin(time * 1.3), () => 0.25, saw), 0, 1]),
    'train': () => { const target = even(filter(noise(5.6), 'band', 420, 0.6)).map((value) => value * 0.2); for (let time = 0.1; time < 5.3; time += 1.12) for (const [at, level] of [[0, 1], [0.13, 0.85], [0.5, 0.9], [0.63, 0.75]]) add(target, sum(0.24, [struck(0.2, [[128, 1, 0.04], [420, 0.7, 0.025], [980, 0.4, 0.012]]), 0, 1], [burst(0.1, 0.012, 'band', 1900, 0.8), 0, 1.2]), time + at, 1.3 * level); return target; },
    'fan': () => shaped(sum(5, [even(filter(noise(5), 'band', 620, 0.5)), 0, 1], [tone(5, 118, () => 0.3, saw), 0, 1]), (time) => 0.8 + 0.2 * Math.sin(time * tau * 7.5)),
    vacuum: () => sum(2.8, [tone(2.8, (time) => 392 * Math.min(1, 0.25 + time * 2.4) * Math.min(1, 0.3 + (2.8 - time) * 1.8), (time) => 0.3 * soft(time, 2.8, 0.1, 0.25), saw), 0, 1], [filter(noise(2.8, (time) => soft(time, 2.8, 0.35, 0.4)), 'band', 1900, 0.4), 0, 0.9]),
    printer: () => { const target = silence(2.1); for (const row of [0, 0.68, 1.36]) { add(target, shaped(drive(filter(noise(0.5), 'band', 3100, 2), 1.4), (time) => soft(time, 0.5, 0.01, 0.02) * (Math.sin(time * tau * 74) > -0.2 ? 1 : 0.12)), row, 0.7); add(target, tone(0.13, 270, (time) => 0.4 * soft(time, 0.13, 0.01, 0.02), square), row + 0.52, 0.8); } return target; },
    // Cameras and screens
    'shutter-burst': () => repeat(0.95, Array.from({ length: 7 }, (_, index) => [index * 0.115, 1]), () => sum(0.12, [tap(3300, 0.004), 0, 1], [burst(0.04, 0.009, 'band', 4600, 1), 0.004, 0.6], [tap(2100, 0.005), 0.05, 0.7])),
    'flash-charge': () => sum(1.7, [tone(1.7, (time, part) => 2300 + 7200 * (1 - (1 - part) ** 2.2), (time) => 0.5 * soft(time, 1.7, 0.06, 0.25)), 0, 1], [tap(2600, 0.004), 0, 1]),
    'film-projector': () => sum(3.2, [repeat(3.2, Array.from({ length: 70 }, (_, index) => [index / 22.4 + between(0, 0.004), between(0.7, 1)]), (index) => tap(index % 2 ? 1700 : 1250, 0.006)), 0, 1], [filter(noise(3.2), 'band', 700, 0.6), 0, 0.05], [tone(3.2, 97, () => 0.02, saw), 0, 1]),
    'glitch-short': () => { const target = silence(0.26); for (let time = 0; time < 0.22;) { const long = between(0.008, 0.035); add(target, random() < 0.5 ? beep(between(400, 5200), long, square) : filter(noise(long), 'band', between(900, 7000), 2), time, between(0.5, 1)); time += long + (random() < 0.3 ? 0.012 : 0); } return target; },
    'glitch-stutter': () => { const piece = drive(filter(noise(0.028), 'band', 1900, 1.5), 2); const target = silence(0.85); for (let k = 0; k < 16; k++) add(target, sum(0.03, [piece, 0, 1], [beep(180 + (k % 4) * 90, 0.028, square), 0, 0.5]), k * (k < 9 ? 0.058 : 0.04) + (k < 9 ? 0 : 0.16), 1); return target; },
    'signal-lost': () => sum(1.1, [tone(1.1, (time) => 960 - 760 * Math.max(0, time - 0.35), (time) => soft(time, 0.75, 0.01, 0.1) * (0.6 + 0.4 * Math.sign(Math.sin(time * tau * (9 + 30 * time)))), (phase) => Math.tanh(2 * Math.sin(phase))), 0, 0.5], [filter(noise(1.1, (time) => Math.min(1, time * 1.6) ** 2 * soft(time, 1.1, 0.01, 0.12)), 'band', 3000, 0.5), 0, 0.9]),
    'computer-scan': () => tone(1.6, (time) => 780 + 420 * Math.sin(time * tau * 1.25 - 1.57), (time) => soft(time, 1.6, 0.05, 0.12) * (0.35 + 0.65 * Math.max(0, Math.sin(time * tau * 24)) ** 0.6), (phase) => Math.sin(phase) + 0.3 * Math.sin(phase * 2)),
    // Games and the future
    'laser-heavy': () => sum(0.8, [tone(0.75, (time) => 1500 * decay(time, 0.13) + 58, (time) => decay(time, 0.2) * Math.min(1, time * 700), (phase) => Math.tanh(3 * Math.sin(phase + 0.8 * Math.sin(phase * 1.5)))), 0, 1], [burst(0.6, 0.12, 'low', 1300), 0, 0.8]),
    'laser-burst': () => repeat(0.62, [[0, 1], [0.13, 0.95], [0.26, 0.9]], () => tone(0.2, (time) => glide(4300, 420, time / 0.14), (time) => decay(time, 0.045) * Math.min(1, time * 1000), (phase) => Math.tanh(1.6 * Math.sin(phase)))),
    'energy-charge': () => sum(1.7, [tone(1.7, (time, part) => 70 * 13 ** part, (time, part) => (0.25 + 0.75 * part) * soft(time, 1.7, 0.05, 0.03) * (0.65 + 0.35 * Math.sin(time * tau * (6 + 26 * part))), (phase) => Math.sin(phase + 2.2 * Math.sin(phase * 1.01))), 0, 0.8], [filter(noise(1.7, (time, part) => part ** 3 * soft(time, 1.7, 0.05, 0.03)), 'high', 4000), 0, 0.4]),
    teleport: () => room(tone(0.95, (time) => 240 + 2300 * Math.abs(Math.sin(time * tau * (3 + 13 * time))) * (1 - time * 0.6), (time, part) => hump(part, 0.3, 0.8), (phase) => Math.sin(phase + 1.1 * Math.sin(phase * 0.505))), 1.1, 0.6, 0.6),
    'force-field': () => { const wander = drift(5); return sum(2.4, [tone(2.4, (time) => 176 + 5 * wander(time), (time) => soft(time, 2.4, 0.12, 0.3), (phase) => Math.tanh(2.2 * Math.sin(phase) + 1.4 * Math.sin(phase * 1.02 + 1))), 0, 0.4], [shaped(even(filter(noise(2.4), 'band', (time) => 2300 + 1500 * Math.sin(time * 9), 7)), (time) => soft(time, 2.4, 0.12, 0.3)), 0, 0.6]); },
    'electric-sparks': () => { const target = silence(1.5); for (const [at, long, level] of [[0, 0.2, 1], [0.34, 0.07, 0.7], [0.5, 0.34, 1], [1.05, 0.12, 0.8], [1.27, 0.08, 0.5]]) add(target, shaped(sum(long, [grains(long, 900, crackle(2200, 9500)), 0, 1], [drive(filter(tone(long, 100, () => 1, square), 'high', 900), 3), 0, 0.35]), (time) => soft(time, long, 0.002, 0.02)), at, level); return target; },
    'mains-hum': () => sum(4, [tone(4, 100, () => 0.6, (phase) => Math.tanh(2.4 * Math.sin(phase)) + 0.35 * Math.sin(phase * 3) + 0.2 * Math.sin(phase * 7)), 0, 1], [filter(noise(4), 'high', 5200), 0, 0.03]),
    'radio-search': () => { const [a, b] = [drift(5), drift(9)]; return sum(2.3, [filter(noise(2.3), 'band', (time) => 1900 + 900 * a(time), 0.8), 0, 0.7], [tone(2.3, (time) => 1300 + 1100 * a(time * 1.7), (time) => 0.45 * Math.max(0, b(time)) ** 0.7), 0, 1], [tone(2.3, (time) => 420 + 260 * b(time), (time) => 0.35 * Math.max(0, -b(time))), 0, 1]); },
    // Alarms and clocks
    'alarm-clock': () => sum(2, ...[0, 1].flatMap((start) => [0, 0.125, 0.25, 0.375].map((at) => [beep(2048, 0.07, (phase) => Math.tanh(3 * Math.sin(phase))), start + at, 1]))),
    siren: () => tone(3.6, (time) => 960 + 330 * Math.sin(time * tau / 1.8 - 1.57), (time) => soft(time, 3.6, 0.08, 0.25), (phase) => Math.tanh(1.7 * Math.sin(phase)) + 0.15 * Math.sin(phase * 3)),
    'alarm-red': () => repeat(2.4, [[0, 1], [0.8, 1], [1.6, 1]], () => filter(tone(0.56, (time, part) => 330 + 210 * part, (time) => soft(time, 0.56, 0.015, 0.05), saw), 'low', 2600)),
    'truck-reverse': () => repeat(2.5, [[0, 1], [0.95, 1], [1.9, 1]], () => tone(0.46, 1210, (time) => soft(time, 0.46, 0.006, 0.02), (phase) => Math.tanh(2 * Math.sin(phase)))),
    'car-horn': () => room(filter(sum(0.62, [tone(0.6, 415, (time) => soft(time, 0.6, 0.012, 0.05), square), 0, 0.6], [tone(0.6, 498, (time) => soft(time, 0.6, 0.012, 0.05), square), 0, 0.6]), 'low', 3400), 0.7, 0.2, 0.3),
    'bicycle-bell': () => { const ring = () => { const target = silence(0.62); for (let k = 0; k < 9; k++) add(target, struck(0.5, [[2790, 1, 0.12], [5480, 0.45, 0.06], [8300, 0.2, 0.03]]), k * 0.036, 0.6 + 0.4 * (k % 2)); return target; }; return repeat(1.3, [[0, 1], [0.42, 1]], ring); },
    'referee-whistle': () => sum(0.9, [tone(0.85, (time) => 2870 + 70 * Math.sin(time * tau * 37), (time) => soft(time, 0.85, 0.02, 0.05) * (0.7 + 0.3 * Math.sin(time * tau * 37))), 0, 1], [tone(0.85, (time) => 3120 + 80 * Math.sin(time * tau * 37 + 1), (time) => 0.6 * soft(time, 0.85, 0.02, 0.05) * (0.7 + 0.3 * Math.sin(time * tau * 37 + 1))), 0, 1], [filter(noise(0.85, (time) => soft(time, 0.85, 0.02, 0.05)), 'band', 3200, 2), 0, 0.35]),
    'clock-tower': () => room(repeat(3.1, [[0, 1], [1, 0.85], [2, 1]], (index) => sum(0.3, [struck(0.3, [[index % 2 ? 330 : 395, 1, 0.03], [1120, 0.4, 0.02]]), 0, 1], [tap(1700, 0.006), 0, 0.8])), 1.6, 0.7, 0.5),
    stopwatch: () => repeat(2, Array.from({ length: 10 }, (_, index) => [index * 0.2, index % 2 ? 0.75 : 1]), (index) => tap(index % 2 ? 4700 : 5400, 0.0025)),
    'wind-up': () => { const target = silence(1.5); for (const start of [0, 0.52, 1.02]) for (let k = 0; k < 9; k++) add(target, sum(0.03, [tap(2900 + k * 70, 0.002), 0, 1], [tap(1300, 0.004), 0.002, 0.4]), start + k * (0.044 - k * 0.0012), 0.55 + k * 0.05); return target; },
    // Water, fire and weather
    'splash': () => sum(1.3, [shaped(filter(noise(1.3), 'band', (time) => 900 + 3200 * decay(time, 0.25), 0.5), (time) => Math.min(1, time * 60) * decay(time, 0.2)), 0, 3], [kick(0.25, 170, 60), 0, 0.35], [shaped(grains(1.2, 85, () => drop(between(700, 2600), between(0.1, 0.5))), (time) => decay(time, 0.45)), 0.1, 1]),
    pouring: () => sum(2.8, [grains(2.7, 75, () => drop(between(480, 1150) * between(0.85, 1.2), between(0.15, 0.7))), 0, 0.8], [filter(noise(2.8), 'band', (time) => 1100 + 700 * time, 1), 0, 0.28]).map((value, index, all) => value * soft(index / rate, all.length / rate, 0.08, 0.35)),
    dripping: () => { const target = silence(6); for (const [at, hertz, level] of [[0.1, 900, 1], [1.05, 1240, 0.6], [1.9, 860, 0.9], [3.2, 1400, 0.5], [3.75, 940, 1], [5, 1150, 0.7]]) add(target, tone(0.12, (time) => hertz + 4600 * time, (time) => decay(time, 0.022) * Math.min(1, time * 600)), at, level); return room(target, 2.2, 0.8, 0.8); },
    'stream': () => { const wander = drift(1.6); return sum(7, [even(grains(7, 95, () => drop(between(350, 1900), between(0.05, 0.6)))), 0, 1], [even(filter(noise(7), 'band', (time) => 1200 + 300 * wander(time), 0.6)), 0, 0.5]); },
    'boiling': () => sum(5, [even(grains(5, 48, () => drop(between(170, 560), between(0.2, 1)))), 0, 1], [even(filter(noise(5), 'low', 700)), 0, 0.2]),
    frying: () => { const heat = drift(2.2); return sum(5, [filter(noise(5), 'high', 3800).map((value, index) => value * (0.18 + 0.05 * heat(index / rate))), 0, 1], [grains(5, 130, crackle(2600, 9000)), 0, 0.9]); },
    steam: () => shaped(filter(noise(1.5), 'band', (time) => 5200 - 1400 * time, 0.7), (time) => Math.min(1, time * 14) * decay(time, 0.42) * soft(time, 1.5, 0.01, 0.2)),
    'diving-deep': () => { const [a, b] = [drift(0.7), drift(1.4)]; return sum(6, [even(filter(filter(noise(6), 'low', (time) => 300 + 90 * a(time)), 'high', 90)), 0, 0.25], [shaped(even(grains(6, 9, () => drop(between(280, 720), between(0.1, 0.6)))), (time) => Math.max(0, 0.5 + b(time))), 0, 1]); },
    'rain-soft': () => sum(6, [filter(filter(noise(6), 'high', 2200), 'low', 6500), 0, 0.12], [grains(6, 55, () => tap(between(2400, 7200), between(0.0006, 0.002), between(0.05, 0.6))), 0, 0.8]),
    'rain-roof': () => sum(6, [grains(6, 130, () => struck(0.06, [[between(900, 1500), between(0.1, 0.7), 0.012], [between(2300, 3900), between(0.1, 0.6), 0.008]])), 0, 1], [even(filter(filter(noise(6), 'high', 1500), 'low', 6000)), 0, 0.05]),
    'wind-howl': () => { const [a, b] = [drift(0.8), drift(1.3)]; return sum(6, [shaped(even(filter(noise(6), 'band', (time) => 640 + 210 * a(time), 16)), (time) => 0.6 + 0.4 * b(time)), 0, 1], [shaped(even(filter(noise(6), 'band', (time) => 980 + 260 * a(time + 0.4), 20)), (time) => 0.4 + 0.4 * a(time)), 0, 0.6], [even(filter(noise(6), 'band', 420, 0.5)), 0, 0.18]); },
    'thunder-near': () => { const crash = shaped(filter(noise(3.2), 'low', (time) => 520 + 7600 * decay(time, 0.12)), (time) => decay(time, 0.1) * 1.6 + (time > 0.09 ? 0.75 * decay(time - 0.09, 0.6) * (0.6 + 0.4 * Math.sin(time * 41) * Math.sin(time * 23)) : 0)); return room(sum(3.2, [drive(crash, 2.2), 0, 1], [shaped(deep(3.2, 260), (time) => decay(time, 1)), 0.05, 0.35]), 1.8, 0.4, 0.8); }
  };
  // These run for as long as a scene does, so their edges are soft.
  const places = ['dark-room', 'engine-idle', 'helicopter', 'plane-cabin', 'train', 'fan', 'film-projector', 'mains-hum', 'dripping', 'stream', 'boiling', 'frying', 'diving-deep', 'rain-soft', 'rain-roof', 'wind-howl'];
  return { effects, places };
};
