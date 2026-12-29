// Draws what a clip's movement does to its picture itself: openings, pieces, liquid, broken signals, turns in space.
// The clip already stands on a canvas of the whole frame. Here the picture is taken from there and put back changed.
import { shade } from './picture-shader.js';
import { drawingHelp, transitionCode } from './transition-shaders.js';

// `second(at)` is the clip and `first(at)` is nothing, with `at` from 0 to 1 over the clip, not over the frame. `size` and `ratio`
// belong to the clip too, so everything written for transitions works here. Outside of the clip there is nothing.
const place = `
#define ALONE
vec4 none_(vec2 at) { return vec4(0); }
vec4 clip_(vec2 at) { if (min(at.x, at.y) < 0. || max(at.x, at.y) > 1.) return vec4(0); vec2 spot = middle + turn(lean) * ((at - .5) * side) / size; return min(spot.x, spot.y) < 0. || max(spot.x, spot.y) > 1. ? vec4(0) : first(spot); }
vec2 inside_(vec2 at) { return (turn(-lean) * ((at - middle) * size)) / side + .5; }
#undef ratio
#define ratio (side.x / side.y)
#define size side
`;

const cards = 'vec2 uv; float t;';
const own = {
  whipIn: 'float k = pow(1. - p, 3.); return pulled(1., at + vec2(1.4 * k, 0), vec2(.55 * k, 0));',
  rushIn: 'float k = pow(1. - p, 2.5); return zoomed(1., at, 1. + 2.4 * k, .7 * k) * min(1., p * 5.);',
  standUp: `${cards} float a = 1.52 * pow(1. - p, 1.7); float on = sheet(mid(at), vec3(0, .5 - .5 * cos(a), .5 * sin(a)), vec3(1, 0, 0), vec3(0, cos(a), -sin(a)), uv, t); return dark(second(uv), .6 * sin(a)) * on;`,
  hanging: `${cards} float a = 1.5 * exp(-3.6 * p) * cos(p * 13.) * (1. - p); float on = sheet(mid(at), vec3(0, -.5 + .5 * cos(a), .5 * sin(a)), vec3(1, 0, 0), vec3(0, cos(a), sin(a)), uv, t); return dark(second(uv), .55 * max(a, 0.)) * on * min(1., p * 5.);`,
  doorSwing: `${cards} float a = 1.5 * pow(1. - p, 1.8); vec3 u = yaw(a); float on = sheet(mid(at), vec3(-.5 * ratio, 0, 0) + u * ratio * .5, u, vec3(0, 1, 0), uv, t); return dark(second(uv), .65 * sin(a)) * on;`,
  farAway: `${cards} float k = pow(1. - p, 2.); float on = sheet(mid(at), vec3(.5 * k * ratio, -.5 * k, 14. * k), yaw(5. * k), vec3(0, 1, 0), uv, t); if (cos(5. * k) < 0.) uv.x = 1. - uv.x; return dark(second(uv), .5 * abs(sin(5. * k))) * on * min(1., p * 4.);`,
  unfold: `float a = (1. - part(.3, 1.)) * PI * .5, c = max(cos(a), .001), x = abs(at.x - .5), w = 1. / 6.; if (x < w) return second(at) * part(0., .25); float d = (x - w) / c; if (d > 2. * w || c < .01) return vec4(0); float y = .5 + (at.y - .5) * (1. + sin(a) * d * .9 * (at.x < .5 ? 1. : -1.));
    return dark(second(vec2(.5 + sign(at.x - .5) * (w + d), y)), .6 * sin(a) * (at.x < .5 ? 1. : .6));`,
  circleOpen: 'return show(wipe(length(mid(at)) / corner, .008), at);',
  starOpen: 'vec2 q = mid(at); float s = 2. * PI / 5., b = abs(mod(atan(q.x, -q.y) + 1.2 * (1. - eased) + s * .5, s) - s * .5); vec2 u = vec2(cos(b), sin(b)) * length(q), i = .45 * vec2(cos(s * .5), sin(s * .5)), n = vec2(i.y, 1. - i.x); return show(wipe(dot(u, n) / i.y / corner * .45, .006), at);',
  heartOpen: 'vec2 q = mid(at) * 1.05 - vec2(0, .04 * least); float r = length(q); return show(wipe(length(vec2(q.x, -q.y - .62 * sqrt(abs(q.x) * r))) / (corner * 1.15), .006), at);',
  middleOpen: 'return show(wipe(abs(at.x - .5) * 2., .006), at);',
  clockOpen: 'vec2 q = mid(at); return show(wipe(atan(-q.x, q.y) / (2. * PI) + .5, .004), at);',
  blindsIn: 'float n = ratio > 1. ? 10. : 7.; return show(wipe(.8 * fract(at.x * n) + .2 * at.x, .01), at);',
  slicesIn: 'float n = 9., i = floor(at.y * n), way = mod(i, 2.) * 2. - 1., k = 1. - ease(p * 1.5 - .5 * i / (n - 1.)); return second(vec2(at.x + way * k * 1.05, at.y));',
  tilesIn: `vec2 n = ratio > 1. ? vec2(6. , floor(6. / ratio + .5)) : vec2(floor(6. * ratio + .5), 6.); n = max(n, vec2(1)); vec2 id = floor(at * n), f = fract(at * n) - .5; float w = clamp(p * 1.7 - .7 * (.6 * chance(id + 3.) + .4 * (id.x / n.x + id.y / n.y) * .5), 0., 1.), s = w <= 0. ? 0. : 1. - pow(1. - w, 3.) * cos(w * 7.); f /= max(s, .001);
    return max(abs(f.x), abs(f.y)) > .5 ? vec4(0) : second((id + .5 + f) / n);`,
  sand: 'vec2 id = floor(mid(at) * 170.); float n = arrive(p, .65 * at.x + .35 * noise(mid(at) * 7.), .5), k = pow(1. - n, 2.); vec2 o = (vec2(chance(id), chance(id + 41.)) - .5) * k * .7 + vec2(-.22, .12) * k; return second(at + o) * step(chance(id + 9.), n * 1.05) * (n > 0. ? 1. : 0.);',
  waveIn: 'float k = pow(1. - p, 1.6); vec2 to = at + vec2(.16 * sin(at.y * 13. + p * 17.), .07 * sin(at.x * ratio * 11. - p * 13.)) * k; return second(to) * min(1., p * 4.);',
  flashOn: 'float k = pow(1. - p, 2.); return paint(second(.5 + (at - .5) / (1. + .08 * k)), vec3(1), k) * min(1., p * 12.);',
  scanIn: 'float d = (at.y - mix(-.04, 1.06, p)); vec4 c = second(at); return light(c * (1. - edge(d)), vec3(.25, 1., .85) * (.9 * exp(-abs(d) * 34.) + smoothstep(.006, .002, abs(d))) * step(d, .006)) + vec4(.25, 1., .85, 1.) * .5 * exp(-abs(d) * 60.) * c.a * step(0., d);',
  burnIn: 'float n = clouds(mid(at) * 3.4) * .75 + .25 * at.x, d = p * 1.12 - .04 - n; vec4 c = second(at); vec3 hot = mix(vec3(1., .75, .25), vec3(1., .25, .02), smoothstep(0., .045, d)); vec4 r = paint(dark(c, .9 * smoothstep(.13, .04, d)), hot, smoothstep(.06, .01, d)); return r * smoothstep(0., .006, d);',
  pixelsIn: 'float cell = .2 * pow(1. - p, 1.5) * least; vec2 to = cell < .003 ? at : back((floor(mid(at) / cell) + .5) * cell); return second(cell < .003 ? at : clamp(to, .002, .998)) * step(chance(floor(mid(at) / max(cell, .003)) + 3.), p * 4.) * step(max(abs(at.x - .5), abs(at.y - .5)), .5);',
  colorsMeet: 'float k = pow(1. - p, 2.) * .4; vec4 r = second(at + vec2(k, k * .25)), g = second(at + vec2(0, -k * .55)), b = second(at + vec2(-k, k * .25)); return vec4(r.r, g.g, b.b, max(r.a, max(g.a, b.a))) * min(1., p * 5.);',
  // Around and around: `p` counts the rounds.
  swaySpace: `${cards} float a = .55 * sin(2. * PI * p); float on = sheet(mid(at), vec3(0, 0, .12 * abs(sin(a))), yaw(a), vec3(0, 1, 0), uv, t); return light(dark(second(uv), .5 * max(a, 0.) * uv.x), vec3(.12) * max(-a, 0.) * uv.x) * on;`,
  nod: `${cards} float a = .5 * sin(2. * PI * p); float on = sheet(mid(at), vec3(0, 0, .1 * abs(sin(a))), vec3(1, 0, 0), pitch(a), uv, t); return dark(second(uv), .4 * max(a, 0.) + .1 * max(-a, 0.)) * on;`,
  wobbleSpace: `${cards} float a = .4 * sin(2. * PI * p), b = .4 * cos(2. * PI * p); vec3 u = yaw(a); float on = sheet(mid(at), vec3(0, 0, .16), u, vec3(-sin(a) * sin(b), cos(b), cos(a) * sin(b)), uv, t); return light(dark(second(uv), .3 * max(b, 0.)), vec3(.35) * exp(-pow((uv.x - uv.y * .4 - .3 - a * 1.6) * 5., 2.))) * on;`,
  spinSpace: `${cards} float a = 2. * PI * p; float on = sheet(mid(at), vec3(0, 0, .55 * ratio * abs(sin(a))), yaw(a), vec3(0, 1, 0), uv, t); if (cos(a) < 0.) uv.x = 1. - uv.x; return dark(second(uv), .6 * abs(sin(a))) * on;`,
  orbit: `${cards} float a = .3 * p; sheet(mid(at), vec3(0, 0, -.1 - .75 * abs(sin(a)) * ratio), yaw(a), vec3(0, 1, 0), uv, t); return second(uv);`,
  cloth: 'float x = at.x * ratio, w = sin(x * 8. - 2. * PI * p), v = sin(x * 5. + at.y * 4. - 4. * PI * p); vec2 to = at + vec2(.012 * v, .035 * w + .012 * v) * (.35 + .65 * at.x); return light(dark(second(to), .22 * max(-w, 0.)), vec3(.13) * max(w, 0.));',
  underWater: 'float t = 2. * PI * p; vec2 q = mid(at); vec2 to = at + vec2(sin(q.y * 9. + t) + .6 * sin(q.y * 17. - 2. * t + q.x * 5.), .8 * sin(q.x * 10. - t) + .5 * sin(q.x * 15. + 2. * t)) * .011; return light(second(to), vec3(.05, .12, .14) * smoothstep(.55, 1., sin(q.x * 13. + 3. * sin(q.y * 7. + t)) * sin(q.y * 11. + 2. * sin(q.x * 6. - t)) * 1.6));',
  rubber: 'vec2 q = mid(at); float r = length(q) / least; return second(back(q * (1. - .75 * sin(2. * PI * p) * exp(-r * r * 9.))));',
  shine: 'vec2 q = mid(at); float m = (ratio + .45) * .5 + .25, d = dot(q, vec2(1., .45)) - mix(-m, m, min(1., fract(p) * 1.7)); return light(second(at), vec3(1., .98, .92) * (.75 * exp(-d * d * 260.) + .4 * exp(-pow(d + .13, 2.) * 1400.)));',
  glowPulse: 'float k = .5 - .5 * cos(2. * PI * p), spin = chance(at * 917.) * .7; vec4 c = second(at); vec3 g = vec3(0); for (int i = 0; i < 18; i++) { float a = float(i) * 2.39996 + spin, r = sqrt((float(i) + .5) / 18.); vec4 s = second(at + vec2(cos(a), sin(a)) * r * .09 / vec2(ratio, 1.)); g += s.rgb * smoothstep(.3, .9, max(s.r, max(s.g, s.b))); } return light(c, g / 18. * 1.1 * k);',
  glitchLoop: 'float f = fract(p), beat = floor(p * 12.), k = step(f, .34); float band = floor(at.y * 11. + chance(vec2(beat, 1.)) * 5.), hit = step(.5, chance(vec2(band, beat))) * k; vec2 to = at + vec2((chance(vec2(band, beat + 2.)) - .5) * .22 * hit, 0); return split(1., to, vec2(.022 * k * (.4 + chance(vec2(beat, 7.))), 0));',
  colorBeat: 'float k = .05 * exp(-fract(p) * 5.); vec4 r = second(at + vec2(k, 0)), c = second(at), b = second(at - vec2(k, 0)); return vec4(r.r, c.g, b.b, max(c.a, max(r.a, b.a)));',
  scanLoop: 'float bar = fract(at.y - p); return light(dark(second(at + vec2(.006 * smoothstep(.12, 0., bar), 0)), .2 + .2 * sin(at.y * 520.)), vec3(.2, .24, .26) * smoothstep(.16, 0., bar));',
  echo: 'vec2 o = vec2(cos(2. * PI * p), sin(2. * PI * p)) * .055 / vec2(ratio, 1.); return .5 * second(at) + .25 * second(at + o) + .25 * second(at - o);'
};
// These come from the transitions. `half` takes only the second half of one, `back` runs it backward.
const borrowed = { spinBlur: ['spinZoom', 'half'], cubeIn: ['cube'], pageIn: ['pageTurn', 'back'], unroll: ['rollUp', 'back'], softEdge: ['softWipe'], slantEdge: ['slantWipe'], waveFill: ['waveWipe'], zigzagEdge: ['zigzag'],
  brushIn: ['brush'], splashIn: ['splash'], pinwheelIn: ['pinwheel'], stripesIn: ['stripes'], columnsIn: ['columns'], checkerIn: ['checker'], honeycombIn: ['honeycomb'], dotsIn: ['dots'], puzzleIn: ['puzzle'],
  glassIn: ['prism', 'half'], swirlIn: ['swirl', 'half'], dropIn: ['waterDrop'], meltIn: ['melt', 'back'], smearIn: ['smear', 'half'], bottleIn: ['bottle', 'back'], smokeIn: ['smoke'], inkIn: ['ink'], bubblesIn: ['bubbles'],
  sparksIn: ['glitter'], neonIn: ['neonLine'], dreamIn: ['overexpose', 'half'], glitchIn: ['tornLines', 'half'], noiseIn: ['static', 'half'], hologramIn: ['hologram', 'half'], screenOn: ['switchedOff', 'half'], runningPixels: ['sortedPixels', 'half'] };
export const lookKinds = [...Object.keys(own), ...Object.keys(borrowed)];

const written = new Map();
function codeOf(kind) {
  if (written.has(kind)) return written.get(kind);
  const [name, way] = borrowed[kind] ?? [];
  const code = `${place}
#define first ${way === 'back' ? 'clip_' : 'none_'}
#define second ${way === 'back' ? 'none_' : 'clip_'}
#define p ${way === 'back' ? '(1. - progress)' : way === 'half' ? '(.5 + .5 * progress)' : 'progress'}
${drawingHelp}
vec4 draw_(vec2 at) { ground = max(first(at).a, second(at).a); ${own[kind] ?? transitionCode[name]} }
vec4 look(vec2 at) { return draw_(inside_(at))${way === 'half' ? ' * min(1., progress * 6.)' : ''}; }`;
  written.set(kind, code);
  return code;
}

// Changes the clip that stands on `context`. `box` says where: { x, y, w, h } in pixels, around its middle, and its angle.
export function moveLook(context, looks, { x, y, w, h, angle }) {
  const { width, height } = context.canvas;
  if (!angle) {
    // Of a clip that is larger than the frame only the part inside is there.
    const [left, right, top, bottom] = [Math.max(0, x - w / 2), Math.min(width, x + w / 2), Math.max(0, y - h / 2), Math.min(height, y + h / 2)];
    [x, y, w, h] = [(left + right) / 2, (top + bottom) / 2, right - left, bottom - top];
  }
  if (!(w >= 1 && h >= 1)) return;
  for (const { kind, at, round } of looks) {
    if (shade(context, `clip ${kind}`, codeOf(kind), [context.canvas], { progress: at, middle: [x / width, y / height], side: [w, h], lean: angle })) continue;
    if (round) continue;
    // Without a graphics chip the clip only fades.
    context.save();
    context.resetTransform();
    context.globalCompositeOperation = 'destination-in';
    context.fillStyle = `rgba(0,0,0,${Math.min(1, Math.max(0, at))})`;
    context.fillRect(0, 0, width, height);
    context.restore();
  }
}
