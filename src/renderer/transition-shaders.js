// Transitions that the graphics chip draws. Each one is the inside of `vec4 look(vec2 at)`: `p` runs from 0 to 1 and `eased` is the
// same with a soft start and end. At 0 it gives the first picture and at 1 the second one, both exactly.
// clip-looks.js uses many of them too, for clips that come in out of nothing.
import { shade } from './picture-shader.js';

export const drawingHelp = `
#define rush sin(PI * p)
#define eased ease(p)
// Lengths are counted in heights of the picture, from its middle.
#define least min(ratio, 1.)
#define corner (length(vec2(ratio, 1.)) * .5)
float ease(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
float part(float from, float to) { return ease((p - from) / (to - from)); }
vec2 mid(vec2 at) { return (at - .5) * vec2(ratio, 1.); }
vec2 back(vec2 q) { return q / vec2(ratio, 1.) + .5; }
// Where 'order' is low the second picture comes early. 'soft' is how wide the edge is. pass() goes evenly, wipe() starts and ends softly.
float arrive(float time, float order, float soft) { return clamp((time * (1. + soft) - clamp(order, 0., 1.)) / soft, 0., 1.); }
float pass(float order, float soft) { return arrive(p, order, soft); }
float wipe(float order, float soft) { return arrive(eased, order, soft); }
vec4 pic(float which, vec2 at) { return which < .5 ? first(at) : second(at); }
vec4 show(float amount, vec2 at) { return amount <= 0. ? first(at) : amount >= 1. ? second(at) : mix(first(at), second(at), amount); }
// The pictures one after the other: the first until the middle, then the second one.
#define now step(.5, p)
vec4 over(vec4 top, vec4 under) { return top + under * (1. - top.a); }
// Dark or light on a picture, without filling see-through places.
vec4 dark(vec4 c, float amount) { return vec4(c.rgb * (1. - clamp(amount, 0., 1.)), c.a); }
vec4 light(vec4 c, vec3 add) { return vec4(min(c.rgb + add * c.a, vec3(c.a)), c.a); }
vec4 paint(vec4 c, vec3 color, float amount) { return vec4(mix(c.rgb, color * c.a, amount), c.a); }
// 'ground' says where there is a picture at all: a color covers only that.
float ground;
vec4 cover(vec4 c, vec3 color, float amount) { return mix(c, vec4(color, 1.) * ground, amount); }
// A soft, darker copy of the second picture for the space behind things that eased away.
vec4 blurred(float which, vec2 at, float reach) { vec4 sum = vec4(0); float spin = chance(at * 917.) * .6; for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996 + spin; sum += pic(which, at + vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / 14.) * reach / vec2(ratio, 1.)); } return sum / 14.; }
vec4 soft(vec2 at, float reach) { float w = part(.35, .65); return w <= 0. ? blurred(0., at, reach) : w >= 1. ? blurred(1., at, reach) : mix(blurred(0., at, reach), blurred(1., at, reach), w); }
#ifdef ALONE
vec4 behind(vec2 at) { return vec4(0); }
#else
vec4 behind(vec2 at) { vec4 c = soft(at, .16); return vec4(c.rgb * .38, c.a); }
#endif
float edge(float inside) { return clamp(inside * size.y + .5, 0., 1.); }
// Distance to the edge of a card with round corners, below 0 inside.
float card(vec2 q, vec2 half_, float round_) { vec2 d = abs(q) - half_ + round_; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - round_; }
// A flat picture in a room: 'c' is its middle, 'u' and 'v' its two directions. Gives how much of this point it covers, where on
// it and how far away. Something at depth 0 without a eased fills the picture exactly.
const float eye = 1.9;
float sheet(vec2 q, vec3 c, vec3 u, vec3 v, out vec2 uv, out float far) {
  vec3 ray = vec3(q, eye), start = vec3(0, 0, -eye), n = cross(u, v); float s = dot(ray, n);
  uv = vec2(0); far = 1e3; if (abs(s) < 1e-4) return 0.; float t = dot(c - start, n) / s; if (t < .02) return 0.; far = t;
  vec3 h = start + ray * t - c; uv = vec2(dot(h, u) / ratio, dot(h, v)) + .5;
  vec2 inside = min(uv, 1. - uv) * vec2(ratio, 1.) / t; return edge(min(inside.x, inside.y) * abs(s) / length(ray) + step(.9999, 1. - abs(t - 1.)) * 1e-4); }
vec3 yaw(float a) { return vec3(cos(a), 0, sin(a)); }
vec3 pitch(float a) { return vec3(0, cos(a), sin(a)); }
vec3 bright(float i) { i = mod(i, 6.); return i < .5 ? vec3(1., .83, .23) : i < 1.5 ? vec3(1., .35, .48) : i < 2.5 ? vec3(.36, .42, 1.) : i < 3.5 ? vec3(.13, .78, .66) : i < 4.5 ? vec3(1., .55, .2) : vec3(.62, .36, .95); }
float line(float order, float from, float to) { float f = min(fwidth(order), .02) + 1e-4, l = part(from, to) * (1. + 2. * f) - f; return clamp((l - min(order, 1.)) / f + .5, 0., 1.); }
// Colored panels that cross the picture one after the other, with the second picture behind the last one.
vec4 panels(vec2 at, float order, float color, int count) { vec4 c = first(at); float gap = .5 / float(count);
  for (int i = 0; i < count; i++) c = cover(c, bright(color + float(i)), line(order, float(i) * gap, float(i) * gap + .5));
  return mix(c, second(at), line(order, .5, 1.)); }
// The size a shape must have to touch this point, for shapes that grow out of the middle.
float ball(vec2 q, vec2 c, float r) { float k = r * r - dot(c, c), b = dot(q, c); return (sqrt(max(b * b + dot(q, q) * k, 0.)) - b) / k; }
float sides(vec2 q, float count, float start) { float a = atan(q.y, q.x) + start, s = 2. * PI / count; return length(q) * cos(a - s * floor(a / s + .5)); }
// A net of triangles with equal sides: which one, and how far from its edge.
vec4 tri(vec2 g) { g = vec2(g.x - g.y * .57735, g.y * 1.1547); vec2 c = floor(g), f = g - c; float up = step(1., f.x + f.y); vec2 l = up > .5 ? 1. - f : f; return vec4(c * 2. + up, 3. * min(min(l.x, l.y), 1. - l.x - l.y), up); }
vec2 spun(vec2 q, float a) { return turn(-a) * q; }
vec4 split(float which, vec2 at, vec2 shift) { vec4 c = pic(which, at); return vec4(pic(which, at + shift).r, c.g, pic(which, at - shift).b, c.a); }
// The picture drawn along a way, as a lens sees it while the shutter is open.
vec4 pulled(float which, vec2 at, vec2 way) { vec4 sum = vec4(0); for (int i = 0; i < 20; i++) sum += pic(which, at + way * ((float(i) + .5) / 20. - .5)); return sum / 20.; }
vec4 zoomed(float which, vec2 at, float scale, float way) { vec4 sum = vec4(0); for (int i = 0; i < 20; i++) sum += pic(which, .5 + (at - .5) / (scale * (1. + way * (float(i) / 20.)))); return sum / 20.; }
`;

export const transitionCode = {
  // Basic
  grain: 'return show(pass(chance(floor(mid(at) * 420.) + 300.), .08), at);',
  brightFirst: 'return show(pass(1.02 - luma(first(at).rgb) * .8 - .2 * luma(second(at).rgb), .28), at);',
  clouds: 'return show(pass((clouds(mid(at) * 3.2 + 4.) - .2) / .6, .16), at);',
  throughColor: 'vec3 c = mix(vec3(.4, .27, 1.), vec3(1., .42, .6), clamp(at.y + .25 * (at.x - .5), 0., 1.)); return paint(pic(now, at), c, ease(1. - abs(2. * p - 1.)));',
  throughGrey: 'vec4 c = show(part(.3, .7), at); return paint(c, vec3(luma(c.rgb)) * (1. - .2 * rush) + .02, ease(min(p, 1. - p) * 3.));',
  slideOver: 'float x = 1. - eased; float d = at.x - x; if (d >= 0.) return second(vec2(d, at.y)); return dark(first(at + vec2(.3 * eased, 0)), .35 * eased + .5 * exp(d * ratio * 26.) * min(1., p * 12.));',
  slideAway: 'float y = at.y + eased; if (y < 1.) return first(vec2(at.x, y)); return dark(second(.5 + (at - .5) * (.72 + .28 * eased)), .6 * (1. - eased) + .5 * exp((1. - y) * 24.) * (1. - eased));',
  splitSlide: 'float s = at.y < .5 ? 1. : -1., x = at.x + s * eased; return x >= 0. && x < 1. ? first(vec2(x, at.y)) : second(vec2(x - s, at.y));',
  columns: 'float n = ratio > 1. ? 8. : 5., i = floor(at.x * n), s = mod(i, 2.) < .5 ? 1. : -1., y = at.y + s * ease(p * 1.3 - .3 * i / (n - 1.)); return y >= 0. && y < 1. ? first(vec2(at.x, y)) : second(vec2(at.x, y - s));',
  staggered: 'float n = ratio > 1. ? 6. : 9., i = floor(at.y * n), x = at.x + ease(p * 1.7 - .7 * i / (n - 1.)); return x < 1. ? first(vec2(x, at.y)) : second(vec2(x - 1., at.y));',
  softWipe: 'return show(wipe(at.x, .6), at);',
  slantWipe: 'return show(wipe(dot(mid(at), normalize(vec2(1., .55))) / dot(vec2(ratio, 1.), normalize(vec2(1., .55))) + .5, .012), at);',
  fan: 'vec2 q = vec2(at.x * ratio, 1.02 - at.y); return show(wipe(1. - atan(q.y, q.x) / (PI * .5), .012), at);',
  middleOut: 'return show(wipe(abs(at.x - .5) * 2., .25), at);',
  dropBounce: `float x = p / .92, b = x < .4 ? x * x / .16 : x < .75 ? 1. - .22 * (1. - pow((x - .575) / .175, 2.)) : x < 1. ? 1. - .06 * (1. - pow((x - .875) / .125, 2.)) : 1.;
    float y = at.y - b; return y < 0. ? second(vec2(at.x, y + 1.)) : first(vec2(at.x, y));`,

  // Camera
  flyThrough: `float e = p * p, s = 1. + 7. * e; vec2 q = at - .5; float r = length(mid(at)); vec4 b = second(.5 + q / (.45 + .55 * eased));
    float open = smoothstep(0., .22, r - (p * 1.45 - .42) * corner * 1.1); return mix(b, zoomed(0., at, s, .35 * p), open * (1. - part(.86, 1.)));`,
  dolly: 'float v = 1. - abs(2. * p - 1.), k = v * v; vec2 q = at - .5; float r = length(mid(at)) / corner; vec2 to = .5 + q * (1. - .88 * k * smoothstep(.0, .9, r)); return mix(first(to), second(to), part(.38, .62));',
  warpSpeed: `float v = 1. - abs(2. * p - 1.), k = v * v; vec2 q = mid(at); float r = length(q), a = atan(q.y, q.x) / (2. * PI) + .5; vec4 c = zoomed(now, at, now < .5 ? 1. + 1.6 * k : 1. + .9 * k, .9 * k);
    float ray = 0.; for (float i = 0.; i < 3.; i++) { float n = 60. + 50. * i, id = floor(a * n), z = fract(chance(vec2(id, i)) + p * 2.4), w = abs(fract(a * n) - .5) * r * 12.; ray += smoothstep(.55, 0., w) * smoothstep(.0, .12, r / corner - z * z) * smoothstep(.75, .0, r / corner - z * z) * step(.45, chance(vec2(id, i + 9.))); }
    return light(dark(c, .55 * k), vec3(.62, .82, 1.) * ray * min(1., v * 1.6) + vec3(.8, .9, 1.) * pow(v, 8.) * smoothstep(.5, 0., r / corner));`,
  snapZoom: `float a = now < .5 ? p * 2. : 2. - 2. * p, s = floor(a * 3.), f = a * 3. - s, z = 1. + .55 * (s + ease(f * 2.4)); if (a >= 1.) z = 2.65;
    return zoomed(now, at, z, .22 * smoothstep(.42, 0., f) * step(.001, f));`,
  spinZoom: `float v = 1. - abs(2. * p - 1.), k = v * v * v; vec4 sum = vec4(0); for (int i = 0; i < 20; i++) { float f = (float(i) + chance(at * 731.)) / 20. - .5; vec2 q = spun(mid(at), PI * (eased - now) * 1.5 + f * .9 * k) / (1. + 1.5 * k + .5 * f * k); sum += pic(now, back(q)); } return sum / 20.;`,
  wheel: `float a = eased * PI * .5; vec2 c = vec2(-ratio, 1.) * .5, q = spun(mid(at) - c, -a); vec4 one = first(back(q + c)), two = second(back(spun(q, PI * .5) + c)); float d = q.y; return dark(mix(one, two, edge(d)), .45 * exp(-abs(d) * 40.) * min(1., 8. * min(p, 1. - p)));`,
  orbit: `float f = now < .5 ? p * 2. : 2. - 2. * p, a = (now < .5 ? 1. : -1.) * 1.3 * f * f; vec4 sum = vec4(0); vec2 uv; float t, spin_ = chance(at * 731.); for (int i = 0; i < 18; i++) { float b = a + .28 * f * f * ((float(i) + spin_) / 18. - .5); sheet(mid(at), vec3(0, 0, .1 * f), yaw(b), vec3(0, 1, 0), uv, t); sum += pic(now, uv); }
    return dark(sum / 18., .35 * f * f);`,
  popIn: `float e = 1. - pow(1. - min(p * 1.05, 1.), 2.2) * cos(p * 5.8); vec2 q = mid(at); float s = max(e * step(.001, p), .0005), d = card(q, vec2(ratio, 1.) * .5 * s, .09 * least * (1. - ease(p * 2. - 1.)));
    return mix(dark(first(.5 + (at - .5) / (1. + .12 * eased)), (.35 + .4 * exp(-max(d, 0.) * 14.)) * min(1., p * 4.)), second(back(q / s)), max(edge(-d), step(.97, p)));`,
  filmStrip: `float v = 1. - abs(2. * p - 1.), z = 1. + .32 * ease(v * 3.), m = ease(p) * 4.; vec2 q = (at - .5) * z + .5; float gap = .06 * ease(v * 3.), y = q.y * 1. + m * (1. + gap), i = floor(y / (1. + gap)), f = y - i * (1. + gap); vec3 film = vec3(.05, .045, .05);
    float n = i < .5 ? 0. : i > 3.5 ? 1. : mod(i, 2.); vec4 c = pic(n, vec2(q.x, f)); if (v > 0.) c = mix(c, pulled(n, vec2(q.x, clamp(f, 0., 1.)), vec2(0, .1 * rush * rush)), ease(v * 2.));
    float hole = card(vec2(abs(q.x - .5) - .555, (fract(y * 9.) - .5) / 9. * 1. / ratio * 1.) * vec2(ratio, 1.), vec2(.018, .022) * vec2(ratio, 1.) , .006);
    float out_ = max(max(-q.x, q.x - 1.) * 40., max(f - 1., 0.) * 40.); return cover(c, mix(film, vec3(.92), edge(-hole) * step(1., max(-q.x, q.x - 1.) * 40. + 1.)), step(1e-5, out_));`,
  stutter: `float i = floor(p * 9.), f = fract(p * 9.); float n = i < .5 ? 0. : i > 7.5 ? 1. : mod(i, 2.); if (p >= 1.) return second(at); float z = i < .5 || i > 7.5 ? 0. : .06 + .3 * chance(vec2(i, 3.)); vec2 o = (vec2(chance(vec2(i, 1.)), chance(vec2(i, 2.))) - .5) * z;
    return light(pic(n, .5 + o + (at - .5) / (1. + z * (1. + .25 * f))), vec3(.35) * step(.001, z) * smoothstep(.35, 0., f));`,
  blink: `float v = 1. - abs(2. * p - 1.), o = 1. - v * v * v * 1.04; vec2 q = mid(at) / vec2(ratio, 1.); float lid = .5 * o * 1.75 * sqrt(max(0., 1.02 - pow(q.x * 1.7, 2.))) - .03 * v; float d = abs(q.y) - lid;
    return dark(blurred(now, at, .05 * v), smoothstep(-.12, .01, d) * min(1., v * 6.));`,

  // Shapes that open
  triangle: `vec2 q = mid(at) - vec2(0, .05); return show(wipe(sides(q, 3., -PI * .5) / (corner * 1.05), .008), at);`,
  flower: 'vec2 q = mid(at); float a = atan(q.y, q.x) + .8 * eased; return show(wipe(length(q) / (.62 + .38 * abs(cos(a * 3.))) / (corner / .62) * 1., .006), at);',
  plus: 'vec2 q = abs(mid(at)); return show(wipe(min(max(q.x * .36, q.y), max(q.x, q.y * .36)) * 2. / max(least, .36 * max(ratio, 1.)), .008), at);',
  eye: 'vec2 q = mid(at); float g = max(ball(q, vec2(0, .75), 1.), ball(q, vec2(0, -.75), 1.)); return show(wipe(g / (max(ratio * .5 / .66, corner / .3)), .006), at);',
  burst: 'vec2 q = mid(at); float a = atan(q.y, q.x) * 18. / (2. * PI) + eased, k = abs(fract(a) - .5) * 2.; return show(wipe(length(q) * (1. + .85 * k) / (corner * 1.85), .006), at);',

  // Shapes that repeat
  stripes: 'float d = dot(mid(at), vec2(.7071)), t = fract(d * 7.); return show(wipe(.25 * clamp(d / (ratio + 1.) * 1.4142 + .5, 0., 1.) + .75 * abs(t - .5) * 2., .02), at);',
  checker: 'vec2 g = mid(at) * 6. / least + 40.; vec2 l = abs(fract(g) - .5) * 2.; float odd = mod(floor(g.x) + floor(g.y), 2.); return show(arrive(p, .5 * odd + .5 * max(l.x, l.y), .012), at);',
  honeycomb: `vec2 g = mid(at) * 7. / least, s = vec2(1., 1.7320508), a = mod(g, s) - s * .5, b = mod(g + s * .5, s) - s * .5, l = dot(a, a) < dot(b, b) ? a : b, id = g - l; float d = max(abs(l.x), dot(abs(l), vec2(.5, .8660254))) * 2.;
    float w = wipe(.62 * length(id) * least / 7. / (corner * 1.12) + .38 * d, .03); return light(show(step(.5, w), at), vec3(.55) * smoothstep(.0, .5, w) * smoothstep(1., .5, w));`,
  triangles: `vec4 g = tri(mid(at) * 5. / least + 60.); return show(wipe(.45 * (1. - at.y) + .3 * chance(g.xy) + .25 * (1. - g.z), .02), at);`,
  dots: 'vec2 g = spun(mid(at), .6) * 13. / least; return show(wipe(.5 * at.x + .5 * length(fract(g) - .5) / .7072, .02), at);',
  diamonds: 'vec2 g = mid(at) * vec2(6., 3.6) / least; vec2 l = abs(fract(g + .5) - .5); float a = l.x + l.y, b = 1. - a; return show(wipe(.5 * abs(at.y - .5) * 2. + .5 * min(a, b) * 2., .02), at);',
  zigzag: 'float z = abs(fract(at.y * (ratio > 1. ? 5. : 7.)) - .5) * .5; return show(wipe((at.x + z) / 1.25, .006), at);',
  waveWipe: 'float w = .12 * sin(at.x * ratio * 7. + p * 9.) + .04 * sin(at.x * ratio * 17. - p * 7.); return show(wipe((1. - at.y + w + .16) / 1.32, .006), at);',
  pinwheel: 'vec2 q = mid(at); return show(wipe(fract(atan(q.y, q.x) / (2. * PI) * 4. - length(q) * 1.5 / least + 9.), .01), at);',
  rings: 'vec2 q = mid(at); float a = atan(q.x, -q.y) / (2. * PI) + .5, i = floor(length(q) * 9. / least); return show(wipe(mod(i, 2.) < .5 ? a : 1. - a, .006), at);',
  sunburst: 'vec2 q = mid(at); float a = atan(q.y, q.x) / (2. * PI) * 14. + .25; return show(wipe(.7 * abs(fract(a) - .5) * 2. + .3 * (1. - length(q) / corner), .02), at);',
  brush: `vec2 q = spun(mid(at), .14); float n = ratio > 1. ? 5. : 7., high = ratio * .14 + .99, y = (q.y / high + .5) * n + .35 * (noise(vec2(q.x * 2.4, 2.)) - .5), i = clamp(floor(y), 0., n - 1.), x = (q.x / (ratio * .99 + .14) + .5); x = mod(i, 2.) < .5 ? x : 1. - x;
    float bristle = noise(vec2(q.x * 3., q.y * 150.)) * .3 + noise(vec2(3., q.y * 46.)) * .2; return show(wipe((i + (x + bristle) / 1.5) / n * .7 + .3 * (x + bristle) / 1.5, .012), at);`,
  tornPaper: `vec2 q = mid(at); float n = (clouds(vec2(at.y * 5., 3.)) - .5) * .2 + (noise(vec2(at.y * 60., 9.)) - .5) * .012, m = (clouds(vec2(at.y * 6., 8.)) - .5) * .1 + (noise(vec2(at.y * 90., 4.)) - .5) * .02;
    float w = .035 * least + .02, x = mix(ratio + .3, -.3, eased) + (at.y - .5) * .22, d = at.x * ratio - x - n; vec4 paper = vec4(vec3(.97, .965, .95) * (.9 + .1 * noise(mid(at) * 130.)), 1.) * ground;
    vec4 f = dark(first(at), 0.), s = dark(second(at), .5 * exp(-max(d - w - m, 0.) * 22.) * step(.001, p) * (1. - eased)); return mix(f, mix(paper, s, edge(d - w - m)), edge(d));`,
  puzzle: `vec2 g = mid(at) * 4. / least + 20.5, id = floor(g), f = fract(g) - .5, piece = id; for (int i = 0; i < 4; i++) { vec2 s = i == 0 ? vec2(1, 0) : i == 1 ? vec2(-1, 0) : i == 2 ? vec2(0, 1) : vec2(0, -1); float way = step(.5, chance(id * 2. + s)) * 2. - 1.; if (way * (s.x + s.y) < 0. && length(f - s * .39) < .145) piece = id + s; }
    float w = wipe(.8 * chance(piece + 7.) + .2 * (1. - at.y), .12); vec2 c = back((piece - 20.) * least / 4.); vec4 b = second(c + (at - c) * (1. - .5 * (1. - w))); return light(mix(first(at), b, smoothstep(0., .25, w)), vec3(.28) * smoothstep(.0, .3, w) * smoothstep(1., .5, w));`,
  splash: `vec2 q = mid(at); float n = 1., wob = (noise(q * 9. + 3.) - .5) * .05; for (float i = 0.; i < 20.; i++) { vec2 c = (vec2(chance(vec2(i, 1.)), chance(vec2(i, 2.))) - .5) * vec2(ratio, 1.) * .95; float s = .03 + i / 20. * .8, r = (length(q - c) + wob) / (.3 + .16 * chance(vec2(i, 3.))) / sqrt(max(ratio, 1.)); n = min(n, s + .42 * r * r + .04 * step(.03, r)); }
    float w = wipe(n, .012); return light(show(w, at), vec3(.5) * smoothstep(.1, .5, w) * smoothstep(.9, .5, w));`,
  snake: 'vec2 c = ratio > 1. ? vec2(10., 6.) : vec2(6., 10.), g = floor(at * c), f = fract(at * c); bool odd = mod(g.y, 2.) > .5; float x = odd ? c.x - 1. - g.x + 1. - f.x : g.x + f.x; return show(arrive(p, (g.y * c.x + x) / (c.x * c.y), .012), at);',
  bars: 'float n = ratio > 1. ? 18. : 11., i = floor(at.x * n); return show(wipe((1. - at.y) * .5 + .5 * chance(vec2(i, 5.)), .004), at);',
  envelope: `vec2 q = mid(at), h = vec2(ratio, 1.) * .5; vec2 e = h - abs(q); float k = e.x / h.x < e.y / h.y ? 0. : 1.; float late = k * .3, a = ease(p * 1.3 - late) * PI * .5, c = max(cos(a), 1e-3), side = k < .5 ? e.x : e.y;
    float d = side / c, other = k < .5 ? abs(q.y) / h.y : abs(q.x) / h.x, full = k < .5 ? d / h.x : d / h.y; vec2 to = k < .5 ? vec2(sign(q.x) * (h.x - d), q.y) : vec2(q.x, sign(q.y) * (h.y - d)); bool on = full + other <= 1.0001 && full <= 1.;
    if (p <= 0.) return first(at); if (a >= PI * .5) on = false; vec4 under = dark(second(at), .45 * (1. - eased)); return on ? dark(first(back(to)), .55 * sin(a)) : under;`,

  // Liquid
  waterDrop: `vec2 q = mid(at); float r = length(q), d = r - p * 1.5 * corner, w = exp(-d * d * 70.) * min(1., 5. * min(p, 1. - p)); vec2 way = q / max(r, 1e-3); float s = sin(d * 46.) * w; vec2 to = at - way * s * .045 / vec2(ratio, 1.);
    return light(mix(second(to), first(to), smoothstep(-.03, .05, d)), vec3(.5) * max(s, 0.) * max(s, 0.) - vec3(.12) * max(-s, 0.));`,
  swirl: 'vec2 q = mid(at); float r = length(q) / corner, a = 7. * rush * rush * pow(max(0., 1. - r), 2.) * (p < .5 ? 1. : 1.); vec2 to = back(spun(q, a)); return mix(first(to), second(to), part(.25, .75));',
  smear: 'float x = 1. - clamp(p * 2., 0., 1.), y = 1. - clamp(p * 2. - 1., 0., 1.); vec2 a = vec2(min(at.x, x), at.y), b = vec2(max(at.x, y), at.y); float j = (chance(vec2(floor(at.y * 260.), 1.)) - .5) * .02 * rush; a.y += j; b.y += j; return mix(first(a), second(b), part(.42, .58));',
  stretch: 'float b = eased, k = 1. + 5. * rush * rush; if (at.x >= b) { float x = (at.x - b) / max(1. - b, 1e-4); return first(vec2(1. - pow(max(1. - x, 0.), k), at.y)); } return second(vec2(pow(max(at.x / b, 0.), k), at.y));',
  melt: `float n = noise(vec2(at.x * ratio * 9., 1.)) * .7 + noise(vec2(at.x * ratio * 26., 5.)) * .3, m = max(0., (eased * 1.75 - .75 * n)), y = at.y - m; vec4 b = second(at); if (y > 0.) return dark(first(vec2(at.x, y * (1. - .0))), 0.);
    return dark(b, .45 * exp(y * 40.) * (1. - eased));`,
  bulge: 'vec2 q = mid(at); float r = length(q) / least; vec2 to = back(q * (1. - .93 * rush * rush * exp(-r * r * 5.))); return mix(first(to), second(to), part(.35, .65));',
  pinch: 'vec2 q = mid(at); float r = length(q) / least; vec2 to = back(q * (1. + 5. * rush * rush * exp(-r * r * 6.))); return mix(first(to), second(to), part(.35, .65));',
  prism: `vec4 g = tri(mid(at) * 3. / least + 30.); vec2 o = vec2(chance(g.xy), chance(g.yx + 50.)) - .5; float k = rush * rush, n = chance(g.xy + 9.); vec2 to = at + o * k * .5, s = o * .06 * k; float w = part(.5 * n, .5 * n + .5); w = smoothstep(.35, .65, w);
    return light(mix(split(0., to, s), split(1., to, s), w), vec3(.2) * k * (chance(g.xy + 4.) - .3) + vec3(.35) * k * smoothstep(.05, 0., g.z));`,
  ribbedGlass: 'float n = ratio > 1. ? 26. : 15., x = fract(at.x * n) - .5, k = ease(min(p, 1. - p) * 3.2); vec2 to = vec2(at.x - x / n * (1. + 9. * k) * k, at.y); vec4 c = mix(pulled(0., to, vec2(.05 * k, 0)), pulled(1., to, vec2(.05 * k, 0)), wipe(at.x * .4 + .3, .5)); return light(dark(c, .25 * k * smoothstep(.3, .5, x)), vec3(.14) * k * smoothstep(.42, .2, abs(x + .28)));',
  heat: 'float k = rush; vec2 q = mid(at) * vec2(7., 4.) ; vec2 o = vec2(noise(q + vec2(0, p * 9.)) - .5, noise(q + vec2(7., p * 12.)) - .5) * k * vec2(.16, .1) * (.4 + .9 * at.y); float n = clouds(mid(at) * 2.6 + vec2(0, p * 1.6)); return light(show(wipe((1. - at.y) * .55 + .45 * n, .35), at + o), vec3(.34, .13, .02) * k * smoothstep(.3, .9, n + .3 * at.y));',
  morph: 'float a = luma(first(at).rgb), b = luma(second(at).rgb); vec2 way = vec2(.0, 1.) * .55; vec4 one = first(at + (b - .5) * way * p * 1.2 + (a - .5) * way * p * .6), two = second(at - (a - .5) * way * (1. - p) * 1.2 - (b - .5) * way * (1. - p) * .6); return mix(one, two, eased);',
  tunnel: `vec2 q = mid(at); float r = length(q), a = atan(q.y, q.x) / PI; vec2 t = vec2(a + p, .22 / (r + .03) + p * 3.); float k = ease(min(p, 1. - p) * 5.); vec4 c = mix(mix(first(at), first(t), k), mix(second(at), second(t), k), part(.42, .58)); return dark(c, k * smoothstep(.28, 0., r));`,
  ink: `vec2 q = mid(at) * 2.4; vec2 o = vec2(clouds(q + 3.), clouds(q + 11.)); float n = clouds(q + o * 2.6 + vec2(0, .3 * p)), r = length(mid(at)) / corner; n = clamp((n - .25) / .5, 0., 1.) * .5 + r * .5; float a = arrive(clamp(eased * 1.35, 0., 1.), n, .05), b = arrive(clamp(eased * 1.35 - .35, 0., 1.), n, .22); return mix(cover(first(at), mix(vec3(.03, .05, .22), vec3(.2, .16, .75), clamp((o.y - .2) * 1.7, 0., 1.)), a), second(at), b);`,
  flag: `float x = at.x * ratio, f = mix(-.35, ratio + .35, p), k = exp(-pow((x - f) * 2.6, 2.)) * min(1., 6. * min(p, 1. - p)), w = sin((x - f) * 15. + at.y * 2.); vec2 to = at + vec2(.02 * w, .055 * w) * k; vec4 c = mix(second(to), first(to), smoothstep(-.02, .02, x - f + .02 * w)); return light(dark(c, .5 * k * max(-w, 0.)), vec3(.4) * k * max(w, 0.));`,
  kaleidoscope: `vec2 q = mid(at); float r = length(q), s = PI / 4., a = atan(q.y, q.x) + p * 2.4, k = ease(min(p, 1. - p) * 3.2); float b = abs(mod(a, 2. * s) - s) ; vec2 to = back(vec2(cos(b), sin(b)) * r * (1. + .4 * k) + vec2(.1, .05) * k); to = mix(at, to, k); return mix(first(to), second(to), part(.38, .62));`,
  bubbles: `vec2 q = mid(at); float f = 1.25 - 1.5 * p; float n = arrive(eased, 1. - at.y + (noise(vec2(at.x * ratio * 5., 2. + p)) - .5) * .12, .01); vec4 c = mix(first(at), second(at), n); for (float i = 0.; i < 26.; i++) { float r = (.035 + .11 * chance(vec2(i, 1.))) * least * 1.3; vec2 o = vec2((chance(vec2(i, 2.)) - .5) * ratio * 1.05 + .03 * sin(p * 9. + i), .5 + r * 1.2 + .5 * chance(vec2(i, 3.)) - p * (2.2 + .9 * chance(vec2(i, 4.)))); vec2 d = q - o; float l = length(d) / r; if (l < 1.) { vec4 b = second(back(o + d * (.55 + .8 * l * l))); c = mix(c, light(b, vec3(.9) * (smoothstep(.72, 1., l) * .45 + smoothstep(.2, .0, length(d / r + vec2(.42, .42))))), clamp((1. - l) * r * size.y, 0., 1.)); } } return p <= 0. ? first(at) : p >= 1. ? second(at) : c;`,
  marble: 'vec2 q = mid(at) * 2.; vec2 o = vec2(clouds(q + 2. + p), clouds(q + 9.)) - .5, u = vec2(clouds(q + o * 5. + 4.), clouds(q + o * 5. + 13. - p)) - .5; vec2 to = at + u * 1.5 * rush * rush; return mix(first(to), second(to), smoothstep(-.12, .12, u.x * step(.0001, rush) * .9 * rush + (p - .5) * 1.4 * 1.));',
  blackHole: 'vec2 q = mid(at); float r = length(q), s = max(1. - eased * 1.02, 0.); vec2 to = back(spun(q, -5. * p * p * exp(-r * 2.)) / max(s * mix(1., clamp(r * 2.2 / corner, .25, 1.), rush), 1e-3)); vec2 i = min(to, 1. - to) * vec2(ratio, 1.) * s; vec4 b = dark(second(at), .55 * (1. - eased)); return s < .02 ? second(at) : mix(b, dark(first(to), .6 * p * (1. - smoothstep(0., .5, r))), edge(min(i.x, i.y)));',
  bottle: 'float y0 = eased, fall = part(.25, 1.), pinch_ = part(0., .55); float w = mix(1., .06, pinch_ * smoothstep(-.2, 1., at.y)); vec2 to = vec2((at.x - mix(.5, .5, 0.)) / w + .5, (at.y - fall * 1.02) / max(1. - fall * .6, .05)); vec2 i = min(to, 1. - to); vec4 b = dark(second(at), .4 * (1. - eased)); return p <= 0. ? first(at) : mix(b, first(to), edge(i.y) * edge(i.x * w * ratio));',
  smoke: `vec2 q = mid(at) * 2.2; vec2 o = vec2(clouds(q + vec2(0, p * 1.4)), clouds(q + 7.)); float n = clouds(q + o * 2. + vec2(0, 1.6 * p)), k = rush * rush * rush, a = smoothstep(1.05 - .8 * k, 1.5 - .85 * k, n + .1); return cover(show(part(.35, .65), at + (o - .5) * .1 * k), mix(vec3(.62, .66, .75), vec3(1.), n), a);`,

  // In space
  pageTurn: `vec2 dir = normalize(vec2(1., .42)), q = mid(at); float R = .13 * least, reach = dot(vec2(ratio, 1.) * .5, dir), L = mix(reach, -reach - PI * R, ease(p * .96 + .04 * p)), x = dot(q, dir) - L; vec4 b = second(at);
    if (x > R) return dark(b, .5 * exp(-(x - R) * 9.) * (1. - part(.8, 1.))); float w = x > 0. ? asin(min(x / R, 1.)) : 0.; vec2 top = back(q + dir * (x > 0. ? (PI - w) * R - x : PI * R - 2. * x)); vec2 i = min(top, 1. - top) * vec2(ratio, 1.); float on = edge(min(i.x, i.y));
    vec4 low = x > 0. ? first(back(q + dir * (w * R - x))) : first(at); vec2 j = min(back(q + dir * (w * R - x)), 1. - back(q + dir * (w * R - x))); if (x > 0. && min(j.x, j.y) < 0.) low = b; low = dark(low, .45 * exp(min(x, 0.) * 5.) * (x > 0. ? x / R : 1.) + .0);
    vec4 paper = first(top); paper = vec4(mix(paper.rgb, vec3(.95) * paper.a, .72), paper.a); paper = dark(paper, x > 0. ? .32 * (1. - cos(w)) + .1 : .1 * exp(x * 8.)); return mix(low, paper, on);`,
  book: `vec2 q = mid(at), uv; float a = eased * PI, t; bool right = q.x > 0.; vec4 c = right ? second(at) : first(at); float s = sin(a); c = dark(c, .4 * (right ? 1. - eased : eased) * step(.001, s));
    float on = sheet(q, vec3(0), vec3(cos(a), 0, -s), vec3(0, 1, 0), uv, t); if (a > PI * .5) uv.x = uv.x; vec4 leaf = a < PI * .5 ? first(uv) : second(vec2(1. - uv.x, uv.y)); c = mix(c, dark(leaf, .4 * s), on * step(.5, uv.x)); return dark(c, .35 * exp(-abs(q.x) * 30.) * s);`,
  cube: `vec2 q = mid(at), uv; float a = eased * PI * .5, t, h = ratio * .5; vec3 C = vec3(0, 0, h + .55 * rush); vec4 c = behind(at); vec3 n = vec3(sin(a), 0, cos(a)); float on = sheet(q, C - n * h, vec3(n.z, 0, -n.x), vec3(0, 1, 0), uv, t); vec4 f = dark(first(uv), .55 * sin(a)); if (n.z * (eye + C.z) - h < 0.) on = 0.; c = mix(c, f, on);
    a -= PI * .5; n = vec3(sin(a), 0, cos(a)); on = sheet(q, C - n * h, vec3(n.z, 0, -n.x), vec3(0, 1, 0), uv, t); if (n.z * (eye + C.z) - h < 0.) on = 0.; return mix(c, dark(second(uv), .55 * -sin(a)), on);`,
  room: `vec2 q = mid(at), uv; float a = eased * PI * .5, t, s, h = ratio * .5; vec4 c = vec4(0, 0, 0, 1) * ground; vec3 C = vec3(0, 0, -h + .25 * rush), n = vec3(-sin(a), 0, cos(a)); float on = sheet(q, C + n * h, vec3(n.z, 0, -n.x), vec3(0, 1, 0), uv, t); c = mix(behind(at), dark(first(uv), .6 * eased), on);
    a -= PI * .5; n = vec3(-sin(a), 0, cos(a)); on = sheet(q, C + n * h, vec3(n.z, 0, -n.x), vec3(0, 1, 0), uv, s); return mix(c, dark(second(uv), .6 * (1. - eased)), on * step(s, t + .001));`,
  doorsOpen: `vec2 q = mid(at), uv; float a = eased * PI * .56, t; vec4 c = dark(second(.5 + (at - .5) * (1.25 - .25 * eased)), .6 * (1. - eased)); float s = q.x < 0. ? -1. : 1.; vec3 u = vec3(cos(a), 0, -s * -sin(a)); float on = sheet(q, vec3(s * ratio * .5, 0, 0) - s * u * ratio * .5, u, vec3(0, 1, 0), uv, t); on *= s < 0. ? step(uv.x, .5) : step(.5, uv.x); return mix(c, dark(first(uv), .7 * sin(a)), on);`,
  carousel: `vec2 q = mid(at), uv; float t, R = ratio * .5 * 1.7320508 * 1.12, z = R + 1.1 * ease(min(p, 1. - p) * 3.4), a = eased * PI, best = 1e3; vec4 c = behind(at), front = c; float k = 0.; for (int i = 0; i < 6; i++) { float b = a - float(i) * PI / 3.; vec3 n = vec3(sin(b), 0, cos(b)); float on = sheet(q, vec3(0, 0, z) - n * R, vec3(n.z, 0, -n.x), vec3(0, 1, 0), uv, t);
    if (on > 0. && t < best) { float w = i == 0 ? 0. : i == 3 ? 1. : mod(float(i), 2.); vec4 f = n.z < 0. ? dark(pic(w, uv), .72) : dark(pic(w, uv), .45 * abs(sin(b))); c = mix(c, f, on); if (on > .5) best = t; } } return c;`,
  swap: `vec2 q = mid(at), uv; float t, s, k = rush * rush; vec4 c = behind(at); vec4 one, two; float i = sheet(q, vec3(-.6 * ratio * k, 0, .9 * eased), yaw(.55 * k), vec3(0, 1, 0), uv, t); one = dark(first(uv), .5 * eased); float j = sheet(q, vec3(.6 * ratio * k, 0, .9 * (1. - eased)), yaw(-.55 * k), vec3(0, 1, 0), uv, s); two = dark(second(uv), .5 * (1. - eased));
    return p < .5 ? mix(mix(c, two, j), one, i) : mix(mix(c, one, i), two, j);`,
  accordion: `float n = ratio > 1. ? 8. : 5., a = eased * PI * .5, w = max(cos(a), .001), x = at.x / w; vec4 b = dark(second(at), .5 * (1. - eased)); if (x > 1.) return dark(b, .5 * exp(-(at.x - w) * ratio * 14.) * (1. - eased)); float i = floor(x * n), f = fract(x * n), s = mod(i, 2.); float z = (s < .5 ? f : 1. - f) * sin(a) * ratio / n * .55; float y = .5 + (at.y - .5) * (1. + z); vec2 e = vec2(y, 1. - y);
    return mix(b, light(dark(first(vec2(x, y)), sin(a) * (s < .5 ? .5 : .12)), vec3(.06) * sin(a) * s), edge(min(e.x, e.y) + step(z, 1e-5)));`,
  topple: `vec2 q = mid(at), uv; float a = ease(p * 1.05) * p * PI * .56, t; float on = sheet(q, vec3(0, .5 - .5 * cos(a), .5 * sin(a)), vec3(1, 0, 0), vec3(0, cos(a), -sin(a)), uv, t); if (a > PI * .5) on = 0.; return mix(dark(second(.5 + (at - .5) / (1.18 - .18 * eased)), .5 * (1. - eased)), dark(first(uv), .7 * sin(a)), on);`,
  rollUp: `float R = .05, y = at.y - mix(1., -.12, eased); vec4 b = second(at); if (y > R) return dark(b, .5 * exp(-(y - R) * 16.) * (1. - part(.85, 1.))); if (y < -R) return dark(first(at), .4 * exp((y + R) * 26.)); float w = y / R, h = asin(w); vec4 c = first(vec2(at.x, at.y - y + R * (PI - h) + .1)); c = vec4(mix(c.rgb, vec3(.96) * c.a, .55), c.a); return light(dark(c, .55 * (1. - cos(h + .5)) + .12), vec3(.22) * smoothstep(.25, 0., abs(w + .35)));`,

  // Light
  lightLeak: `vec2 q = mid(at); float k = rush; float a = clouds(q * .9 + vec2(p * 2.2, 3.)), b = clouds(q * 1.1 + vec2(9., -p * 1.8)), e = smoothstep(ratio * .75, -.1, abs(q.x - mix(-ratio, ratio, p) * .6)); vec3 g = vec3(1., .36, .08) * smoothstep(.25, .75, a) * 1.5 + vec3(1., .12, .35) * smoothstep(.35, .8, b) + vec3(1., .85, .45) * pow(smoothstep(.3, .8, a * b * 2.4), 2.);
    return light(show(part(.36, .64), at), g * k * (.45 + e) * .72);`,
  flare: `vec2 q = mid(at), c = vec2(mix(-.75, .75, p) * ratio, -.16 + .1 * p), d = q - c; float r = length(d), k = rush, a = atan(d.y, d.x); vec3 g = vec3(1., .93, .8) * (.05 / (r * r * 3. + .035)) + vec3(.35, .6, 1.) * .018 / (abs(d.y) * 1.6 + .012) * exp(-abs(d.x) * 1.4) + vec3(1., .8, .6) * .25 * pow(abs(cos(a * 3. + .5)), 60.) * exp(-r * 3.);
    for (float i = 1.; i < 6.; i++) { vec2 o = -c * (i * .42 - .2) ; float s = (.03 + .035 * chance(vec2(i, 2.))) * least * 1.4, l = length(q - o); g += bright(i + 1.) * .3 * smoothstep(s, s * .8, l) * (.35 + .65 * smoothstep(s * .3, s, l)); } return light(show(part(.4, .6), at), g * k + vec3(1., .95, .88) * pow(k, 10.) * .4);`,
  overexpose: `float k = pow(rush, 1.6); vec4 c = show(part(.44, .56), at); vec3 x = c.rgb / max(c.a, .001); x = 1. - pow(1. - min(x, .999), vec3(1. + 13. * k) * vec3(1., .92, .8)); return vec4(min(x + k * k * .5, 1.) * c.a, c.a);`,
  glowBloom: `float k = rush, w = part(.35, .65); vec4 c = show(w, at); vec3 g = vec3(0); float spin = chance(at * 917.) * .7; for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996 + spin, r = sqrt((float(i) + .5) / 14.); vec4 s = show(w, at + vec2(cos(a), sin(a)) * r * .2 * k / vec2(ratio, 1.)); float l = max(s.r, max(s.g, s.b)); g += s.rgb * smoothstep(.35, .9, l) * (1.4 - r); } return light(c, g / 14. * 3. * k + vec3(1., .9, .95) * .25 * k * k);`,
  lightning: `vec2 q = mid(at); float flash = max(smoothstep(.16, .2, p) * smoothstep(.34, .2, p), smoothstep(.44, .5, p) * smoothstep(.86, .52, p)), i = p < .4 ? 1. : 2.; float x = q.x - (i - 1.5) * .34 * ratio, n = (clouds(vec2(q.y * 2.6 + i * 9., i)) - .5) * .7 + (noise(vec2(q.y * 21., i)) - .5) * .05; float d = abs(x - n), e = abs(x - n - (q.y + .1) * .55 - (clouds(vec2(q.y * 5., 30. + i)) - .5) * .35) + step(q.y, -.1) * 9.;
    float b = (.004 / (d + .0015) + .0022 / (e + .0012)) * flash; vec4 c = dark(show(step(.5, p), at), .55 * min(1., rush * 2.) * (1. - flash)); return light(c, vec3(.72, .8, 1.) * (b * .8 + flash * .42 + pow(flash, 6.) * .5 * step(.44, p)));`,
  neonLine: `vec2 q = mid(at); float x = dot(q, normalize(vec2(1., .35))), m = dot(vec2(ratio, 1.) * .5, normalize(vec2(1., .35))) + .2, d = x - mix(-m, m, eased), k = min(1., 9. * min(p, 1. - p)); vec3 col = mix(vec3(1., .15, .75), vec3(.1, .85, 1.), at.y); vec4 c = mix(second(at), first(at), edge(d)); return light(dark(c, .4 * k * exp(-d * d * 14.)), (col * (.012 / (abs(d) + .008) + .5 * exp(-abs(d) * 9.)) + vec3(1.) * smoothstep(.007, .002, abs(d))) * k);`,
  glitter: `vec2 q = mid(at); float x = q.x * .8 + q.y * .45, m = ratio * .4 + .225, d = x - mix(-m - .25, m + .25, p), k = min(1., 8. * min(p, 1. - p)); vec4 c = mix(second(at), first(at), smoothstep(-.12, .12, d + (noise(q * 7.) - .5) * .2)); vec3 g = vec3(0); for (float i = 0.; i < 4.; i++) { float n = (11. + 9. * i) / least; vec2 u = q * n + i * 13. + vec2(0, -p * 4. * (1. + i * .3)), id = floor(u), o = vec2(chance(id + i), chance(id + i + 40.)); vec2 f = fract(u) - .25 - .5 * o; float tw = pow(abs(sin(p * 16. + 6.28 * chance(id + 3.))), 5.), l = length(f);
    float star_ = .012 / (l * l * 6. + .01) * .35 + .7 * smoothstep(.24, 0., abs(f.x) + abs(f.y) * 9.) + .7 * smoothstep(.24, 0., abs(f.y) + abs(f.x) * 9.); g += mix(vec3(1., .82, .4), vec3(1.), chance(id + 5.)) * star_ * tw * smoothstep(.45, .1, l) * step(.35, chance(id + 7.)); } return light(c, (g * 1.6 * exp(-d * d * 12.) + vec3(1., .8, .45) * .3 * exp(-d * d * 30.)) * k);`,
  bokeh: `vec2 q = mid(at); float k = rush; vec4 c = soft(at, .12 * k); vec3 g = vec3(0); for (float i = 0.; i < 18.; i++) { float r = (.06 + .13 * chance(vec2(i, 1.))) * least * 1.2; vec2 o = vec2((chance(vec2(i, 2.)) - .5) * ratio * 1.1 + (p - .5) * .3 * (chance(vec2(i, 6.)) - .3), (chance(vec2(i, 3.)) - .5) * 1.1 - (p - .5) * .25); float l = length(q - o) / r, t = smoothstep(0., .3, p - .35 * chance(vec2(i, 4.))) * smoothstep(1., .7, p + .3 * chance(vec2(i, 5.))); vec3 col = mod(i, 3.) < 1. ? vec3(1., .72, .35) : mod(i, 3.) < 2. ? vec3(1., .45, .6) : vec3(.55, .75, 1.); g += col * smoothstep(1., .92, l) * (.28 + .3 * smoothstep(.6, 1., l)) * t; } return light(dark(c, .3 * k), g);`,
  sunRays: `float k = rush; vec2 c = vec2(.72, .02), way = at - c; vec3 g = vec3(0); float w = part(.38, .62), j = chance(at * 713.); for (int i = 0; i < 30; i++) { vec4 s = show(w, c + way * (1. - (float(i) + j) / 30. * .75)); float l = luma(s.rgb); g += s.rgb * smoothstep(.3, .85, l) * (1. - float(i) / 36.); } vec2 d = way * vec2(ratio, 1.); float a = atan(d.y, d.x), ray = .5 + .5 * noise(vec2(a * 11., p * 3.)) * noise(vec2(a * 27., 4. - p * 4.)) * 2.; return light(show(w, at), (g / 30. * .9 + vec3(1., .82, .5) * .45 * exp(-length(d) * 1.1)) * k * ray * vec3(1., .9, .7) + vec3(1., .9, .7) * pow(k, 8.) * .3);`,

  // Glitch and TV
  blocks: `vec2 n = vec2(10., 10. / ratio) * max(ratio, 1.) / 1.2; float beat = floor(p * 14.), k = rush; vec2 id = floor(at * n), big = floor(at * n / vec2(4., 2.)); float hit = step(1. - .75 * k, chance(big + beat * 3.)), h2 = step(1. - .45 * k, chance(id + beat * 7.)); vec2 o = (vec2(chance(big + beat), chance(big + beat + 9.)) - .5) * vec2(.45, .12) * hit + (vec2(chance(id + beat), 0.) - .25) * .12 * h2; float w = step(chance(big + 5.) * .5 + chance(id) * .3 + .1, p); vec4 c = split(w, at + o, vec2(.022 * k * (hit + h2), 0)); return h2 * hit > .5 && chance(id + beat + 2.) > .8 ? vec4(bright(chance(id + beat) * 6.), 1.) * c.a : c;`,
  tornLines: `float k = rush, beat = floor(p * 24.), row = floor(at.y * 90.), band = floor(at.y * 9. + beat); float o = (chance(vec2(row, beat)) - .5) * .16 * k * k + (noise(vec2(at.y * 7., p * 9.)) - .5) * .55 * k * k * k + step(.72, chance(vec2(band, beat))) * (chance(vec2(band, beat + 1.)) - .5) * .5 * k; float w = step(noise(vec2(at.y * 6., 3.)) * .5 + .25, p); return dark(split(w, at + vec2(o, 0), vec2(.012 * k, 0)), .25 * k * step(.5, fract(at.y * 90. * .5)));`,
  sortedPixels: `float k = 1. - abs(2. * p - 1.), col = floor(at.x * ratio * 230.); float len = (.12 + .88 * chance(vec2(col, 1.))) * k * k * .9; float top = floor(at.y * 6. * chance(vec2(floor(col / 7.), 3.)) + chance(vec2(col, 5.))) ; vec2 best = at; float mx = luma(pic(now, at).rgb); for (int i = 1; i < 26; i++) { vec2 u = vec2((col + .5) / (ratio * 230.), at.y - len * float(i) / 26.); if (u.y < 0.) break; float l = luma(pic(now, u).rgb); if (l > mx + .02) { mx = l; best = u; } } return pic(now, k > 0. ? best : at);`,
  rewind: `float k = ease(min(p, 1. - p) * 6.), beat = floor(p * 30.), y = at.y + k * .02 * (chance(vec2(beat, 1.)) - .5); float b1 = fract(at.y * 1.3 - p * 3.7), band = smoothstep(.0, .05, b1) * smoothstep(.22, .12, b1), b2 = fract(at.y * .9 + p * 2.3), band2 = smoothstep(.0, .03, b2) * smoothstep(.1, .06, b2); float x = at.x + k * ((band + band2) * (.05 + .12 * (chance(vec2(floor(at.y * 200.), beat)) - .5)) + .004 * sin(at.y * 40. + p * 60.)); float m = floor(p * 11.); float w = p < .2 ? 0. : p > .8 ? 1. : mod(m, 2.); vec4 c = split(w, vec2(x, y), vec2(.01 * k, 0));
    c = paint(c, vec3(luma(c.rgb / max(c.a, .001))), .5 * k); c = light(c, vec3(.75) * k * (band + band2) * step(.62, chance(vec2(floor(at.x * 130.), floor(at.y * 240.) + beat)))); vec2 q = (at - vec2(.1, .09)) * vec2(ratio, 1.) / least; float i = 0.; for (float n = 0.; n < 2.; n++) { vec2 z = q - vec2(n * .055, 0); i = max(i, step(abs(z.y), .5 * z.x) * step(z.x, .055)); } return cover(dark(c, .18 * k * step(.5, fract(at.y * 150.))), vec3(1.), i * k * 1.);`,
  channelChange: `float v = 1. - abs(2. * p - 1.), k = v * v, roll_ = now < .5 ? p * p * 5. : -(1. - p) * (1. - p) * 5., y = fract(at.y + roll_), beat = floor(p * 40.); float gap = step(.94, y) * step(.02, k); float x = at.x + (noise(vec2(at.y * 30., beat)) - .5) * .12 * k; float s = chance(floor(at * vec2(ratio, 1.) * 190.) + beat); vec4 c = split(now, vec2(x, k > 0. ? y : at.y), vec2(.014 * k, 0)); c = cover(c, vec3(s), smoothstep(.45, 1., v) * .85); return dark(c, max(gap, .3 * k * step(.5, fract(at.y * 120.))));`,
  switchedOff: `vec2 q = mid(at); float a = p * 2., b = 2. - 2. * p, f = now < .5 ? a : b; float h = max(.004, 1. - ease(pow(f, 1.5) * 2.4)), w = f < .55 ? 1. : max(.002, 1. - ease((f - .55) / .4)); vec2 u = q / vec2(w, h); vec2 d = abs(u) - vec2(ratio, 1.) * .5; float in_ = step(max(d.x, d.y), 0.); vec4 c = pic(now, back(u)); float g = smoothstep(.1, .56, f); c = light(c, vec3(.85, .95, 1.) * g * g * 1.5); vec2 e = max(abs(q) - vec2(ratio * .5 * w, .5 * h), 0.); return vec4(c.rgb * in_ + vec3(.55, .75, 1.) * g * (1. - in_) * exp(-length(e) * 26.) * .8 * smoothstep(1., .9, f), 1.) * pic(now, at).a;`,
  hologram: `float k = ease(min(p, 1. - p) * 4.5), beat = floor(p * 26.), row = floor(at.y * 24.); float o = step(.9 - .08 * k, chance(vec2(row, beat))) * (chance(vec2(row, beat + 3.)) - .5) * .12 * k; float w = step(chance(vec2(floor(at.x * ratio * 60.), floor(at.y * 60.))) * .4 + .3, p); vec4 c = split(w, at + vec2(o, 0), vec2(.012 * k, .004 * k)); float l = luma(c.rgb / max(c.a, .001)); vec3 holo = mix(vec3(.02, .08, .22), vec3(.45, 1., 1.), l * 1.25) * (.72 + .28 * sin(at.y * 420. + p * 50.)) + vec3(.1, .5, .6) * smoothstep(.05, 0., abs(fract(at.y - p * 2.2) - .5)); return paint(c, holo * (.88 + .12 * chance(vec2(beat, 1.))), k);`,
  static: `float k = ease(1. - abs(2. * p - 1.)), beat = floor(p * 30.); vec2 g = floor(mid(at) * 260.); float s = chance(g + beat * 17.), n = noise(vec2(at.y * 14., beat)); return cover(show(step(.5, p), at + vec2((n - .5) * .04 * k, 0)), vec3(s) * (.75 + .35 * n), step(chance(g + 3. + beat), k * 1.02 * (.85 + .3 * n)) * step(.001, k));`,
  smearedBlocks: `float k = rush; vec2 n = vec2(26. * ratio, 26.), id = (floor(at * n) + .5) / n; vec2 way = vec2(luma(second(id).rgb) - .5, luma(second(id + .02).rgb) - .5); float late = noise(id * vec2(ratio, 1.) * 4. + 3.); float w = part(.45 + .4 * late, .5 + .5 * late); vec2 to = at; for (int i = 0; i < 6; i++) to += (vec2(luma(first(floor(to * n) / n).rgb), luma(second(floor(to * n) / n).rgb)) - .45) * .11 * p * min(1., 6. * (1. - p)); vec4 c = mix(first(to), second(at), smoothstep(.45, .55, w)); vec4 m = second(id); return mix(c, vec4(mix(c.rgb, m.rgb, .5), c.a), .6 * smoothstep(.2, .7, p) * (1. - w));`,

  // Colored panels
  panelsSide: 'return panels(at, at.x, 0., 3);',
  panelsCircle: 'return panels(at, length(mid(at) - vec2(0, .0)) / corner, 4., 3);',
  panelsStripes: 'float n = ratio > 1. ? 5. : 7., i = floor(at.y * n), x = mod(i, 2.) < .5 ? at.x : 1. - at.x; return panels(at, x * .8 + .2 * i / (n - 1.), 1., 2);',
  panelsWave: 'float w = .06 * sin(at.x * ratio * 5. + p * 5.) + .03 * sin(at.x * ratio * 11. - p * 7.); return panels(at, (1. - at.y + w + .09) / 1.18, 3., 4);',
  panelsBrush: 'vec2 q = spun(mid(at), .35); float n = noise(vec2(q.x * 3., q.y * 120.)) * .16 + noise(vec2(2., q.y * 34.)) * .2 + .05 * sin(q.y * 9.); return panels(at, (q.x / (ratio * .94 + .343) + .5 + n) / 1.41, 5., 2);',
  panelsCorners: 'vec2 q = at - .5; float s = q.x * q.y > 0. ? 0. : 1.; vec2 e = vec2(.5) - abs(q); return panels(at, clamp((e.x + e.y) * .62 + s * .18 + .0, 0., 1.), 1., 3);',
  panelsTiles: 'vec2 n = ratio > 1. ? vec2(8., 4.5) : vec2(4.5, 8.), g = (at - .5) * n + 20., id = floor(g), f = abs(fract(g) - .5) * 2.; return panels(at, .55 * chance(id + 2.) + .2 * at.x + .25 * max(f.x, f.y), chance(id + 8.) * 5.9, 2);',
  panelsSpin: 'vec2 q = mid(at); return panels(at, atan(q.x, -q.y) / (2. * PI) + .5, 0., 4);',

  // From phones
  phoneSwipe: `float z = ease(min(p, 1. - p) * 5.), s = 1. - .16 * z, m = part(.12, .88), gap = .1; vec2 q = mid(at) / s; float x = q.x + m * ratio * (1. + gap); vec4 c = behind(at); float d = card(vec2(x, q.y), vec2(ratio, 1.) * .5, .07 * least * z), e = card(vec2(x - ratio * (1. + gap), q.y), vec2(ratio, 1.) * .5, .07 * least * z); c = dark(c, .45 * exp(-max(min(d, e), 0.) * 12.) * z); c = mix(c, first(back(vec2(x, q.y))), edge(-d)); return mix(c, second(back(vec2(x - ratio * (1. + gap), q.y))), edge(-e));`,
  storyTap: `float k = ease(min(p, 1. - p) * 8.), m = part(.42, .72); vec2 q = mid(at), c = vec2(ratio * .3, .12); float x = at.x + m; vec4 r = x < 1. ? dark(first(vec2(x, at.y)), .3 * m) : dark(second(vec2(x - 1., at.y)), .0); float l = length(q - c) / least, t = part(.1, .5); r = cover(r, vec3(1.), k * (.55 * smoothstep(.1, .09, l) * (1. - part(.25, .5)) + .7 * smoothstep(.012, .004, abs(l - .1 - .14 * t)) * (1. - part(.3, .62)))); float bar = 3., i = floor((at.x - .04) / .92 * bar), f = fract((at.x - .04) / .92 * bar), y = (at.y - .035) ; float on = step(.04, at.x) * step(at.x, .96) * smoothstep(.0045, .0035, abs(y)) * step(.02, f) * step(f, .98); float full = i < .5 ? 1. : i < 1.5 ? step(f, p < .42 ? .7 + p * .7 : 1.) : step(f, max(0., p - .72) * 1.2); return cover(r, vec3(1.), on * k * (.35 + .6 * full));`,
  shutter: `vec2 q = mid(at); float v = 1. - abs(2. * p - 1.), o = (1. - v * v * 1.02) * corner * 1.25, d = -1e3, n = 7., best = 0.; float r0 = v * 1.1; for (float i = 0.; i < n; i++) { float a = i * 2. * PI / n + r0, s = dot(q, vec2(cos(a), sin(a))); if (s - o > d) { d = s - o; best = i; } } float a = best * 2. * PI / n + r0; float side = dot(q, vec2(-sin(a), cos(a))); vec3 metal = vec3(.13, .135, .15) * (.7 + .5 * mod(best, 2.) * .4 + .6 * smoothstep(-.6, .6, side)) + vec3(.2) * smoothstep(.012, 0., d); vec4 c = dark(pic(now, at), .5 * smoothstep(-.1, 0., d) * min(1., v * 6.)); return cover(c, metal, edge(d) * step(.0001, v));`,
  screenshot: `float f = smoothstep(0., .06, p) * smoothstep(.3, .08, p), m = part(.22, .6), out_ = part(.78, 1.); vec2 q = mid(at), c = vec2(-ratio * .5 + .19 * least + .02, .5 - .19 * least * max(1., 1. / ratio) * 1.) ; float s = mix(1., .3 * least / max(ratio, .5625) , m); c = vec2(-ratio * .5 + ratio * s * .5 + .05 * least, .5 - .5 * s - .05 * least); vec2 o = c * m - vec2(out_ * ratio * (s + .3), 0); float d = card(q - o, vec2(ratio, 1.) * .5 * s, .035 * least * m); vec4 b = second(at); b = dark(b, .5 * m * exp(-max(d, 0.) * 22.) * (1. - out_)); vec4 r = cover(b, vec3(1.), edge(-(d - .011 * least * m)) * step(.001, m)); return light(mix(r, first(back((q - o) / s)), p < .22 ? 1. : edge(-d)), vec3(f));`,
  zoomPinch: `float v = min(p, 1. - p) * 2., s = 1. + 1.1 * ease(v) ; vec2 q = mid(at); float w = part(.44, .56), l1 = length(q - vec2(.07 + .16 * ease(p * 2.), -.05 - .13 * ease(p * 2.)) * least * 1.2), l2 = length(q + vec2(.07 + .16 * ease(p * 2.), -.05 - .13 * ease(p * 2.)) * least * 1.2), k = smoothstep(0., .12, p) * smoothstep(.56, .42, p); vec4 c = mix(first(.5 + (at - .5) / s), second(.5 + (at - .5) / (1. + .9 * (1. - part(.44, 1.)) * step(p, .9999))), w); return cover(c, vec3(1.), k * (.5 * smoothstep(.055, .05, min(l1, l2) / least) + .4 * smoothstep(.01, .004, abs(min(l1, l2) / least - .058))));`
};

const wrap = (code) => `${drawingHelp}\nvec4 look(vec2 at) { ground = max(first(at).a, second(at).a); ${code} }`;
const drawn = (looks) => Object.fromEntries(Object.entries(looks).map(([name, code]) => {
  const whole = wrap(code);
  return [name, (context, from, to, at) => {
    if (at <= 0 || at >= 1) return void context.drawImage(at <= 0 ? from : to, 0, 0);
    if (shade(context, `transition ${name}`, whole, [from, to], { p: at })) return;
    // Without a graphics chip the pictures simply melt into each other.
    context.drawImage(from, 0, 0);
    context.globalAlpha = at;
    context.drawImage(to, 0, 0);
  }];
}));
export const shaderTransitions = drawn(transitionCode);
