// Reworks pictures on the graphics chip. The canvas it returns is good until the next call.
import { colorChange, logLight } from './camera-logs.js';
import { bakeGrade, gradeSize } from './color-grade.js';
import { byColorSize, byColorTable, livePicks, pickChanges, toolShader } from './color-tools.js';
import { faceParts, facesAt, readFaces } from './face-points.js';

const luts = new Map();
const waiting = new Map();
let findLut = async () => { throw new Error('No LUT files here.'); };
let arrived = () => {};

// `find(key)` gives { size, data } of a LUT file. `ready` is called when a LUT that a picture needed has come in.
export function useLuts(find, ready = () => {}) { findLut = find; arrived = ready; }

export function loadLut(key) {
  if (luts.has(key)) return Promise.resolve();
  if (!waiting.has(key)) waiting.set(key, findLut(key).then((lut) => { luts.set(key, lut); }, () => { luts.set(key, null); }).then(() => { waiting.delete(key); arrived(); }));
  return waiting.get(key);
}

// The same for the files that hold where the faces of a clip are: `find(key)` gives the bytes of one.
const faces = new Map();
const seeking = new Map();
let findFaces = async () => { throw new Error('No faces here.'); };
let faceArrived = () => {};
export function useFaces(find, ready = () => {}) { findFaces = find; faceArrived = ready; }
export function loadFaces(key) {
  if (faces.get(key)) return Promise.resolve();
  if (!seeking.has(key)) seeking.set(key, findFaces(key).then((bytes) => { faces.set(key, readFaces(bytes)); }).catch(() => { faces.set(key, null); }).then(() => { seeking.delete(key); faceArrived(); }));
  return seeking.get(key);
}

// What was found under `key`, once it is loaded.
export const foundFaces = (key) => faces.get(key) ?? undefined;
// The part of the file in which the faces of `key` were looked for, or nothing if they are not on this computer.
export function faceReach(key) {
  const found = faces.get(key);
  return found ? { from: found.from, to: found.from + (found.count - 1) / found.fps, still: found.count === 1 } : undefined;
}

const vertex = `#version 300 es
in vec2 spot; out vec2 at;
void main() { at = vec2(spot.x * .5 + .5, .5 - spot.y * .5); gl_Position = vec4(spot, 0., 1.); }`;
const gradeShader = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 at; out vec4 color;
uniform sampler2D picture; uniform sampler3D grid; uniform float amount;
void main() {
  vec4 seen = texture(picture, at);
  vec3 plain = seen.a > 0. ? seen.rgb / seen.a : seen.rgb;
  vec3 place = clamp(plain, 0., 1.) * ${(gradeSize - 1).toFixed(1)} / ${gradeSize.toFixed(1)} + ${(0.5 / gradeSize).toFixed(8)};
  color = vec4(mix(plain, texture(grid, place).rgb, amount) * seen.a, seen.a);
}`;

// The same with the tools of color-tools.js in front of the grid. Only a grade that uses one of them needs it.
const toolsShader = gradeShader.replace('uniform float amount;', `uniform float amount; uniform bool gridded;${toolShader}`)
  .replace(/\n {2}vec3 place[^]*$/, `
  if (looked >= 0) { color = vec4(mix(vec3(bright(plain) * .8), plain, chosen(partsOf(plain), looked)) * seen.a, seen.a); return; }
  vec3 now = tuned(clamp(plain, 0., 1.));
  if (gridded) now = texture(grid, now * ${(gradeSize - 1).toFixed(1)} / ${gradeSize.toFixed(1)} + ${(0.5 / gradeSize).toFixed(8)}).rgb;
  color = vec4(mix(plain, now, amount) * seen.a, seen.a);
}`);

let chip;
function start() {
  const canvas = new OffscreenCanvas(16, 16);
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, desynchronized: false });
  if (!gl) return null;
  const programs = new Map();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  canvas.addEventListener('webglcontextlost', () => { chip = undefined; });
  const texture = (kind, filter = gl.LINEAR) => {
    const result = gl.createTexture();
    gl.bindTexture(kind, result);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(kind, name, filter);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, ...(kind === gl.TEXTURE_3D ? [gl.TEXTURE_WRAP_R] : [])]) gl.texParameteri(kind, name, gl.CLAMP_TO_EDGE);
    return result;
  };
  return {
    canvas, gl, texture, picture: texture(gl.TEXTURE_2D), grids: new Map(),
    program(name, source) {
      if (!programs.has(name)) {
        const program = gl.createProgram();
        for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]]) {
          const shader = gl.createShader(kind);
          gl.shaderSource(shader, text);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
          gl.attachShader(program, shader);
        }
        gl.bindAttribLocation(program, 0, 'spot');
        gl.linkProgram(program);
        const places = new Map();
        programs.set(name, { program, at: (key) => { if (!places.has(key)) places.set(key, gl.getUniformLocation(program, key)); return places.get(key); } });
      }
      const ready = programs.get(name);
      gl.useProgram(ready.program);
      return ready;
    },
    size(width, height) {
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      gl.viewport(0, 0, width, height);
    },
    load(image) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.picture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    }
  };
}

const ready = () => { chip ??= start(); return chip; };

function gridOf(grade) {
  const { gl, grids, texture } = chip;
  const lut = grade.lut && luts.get(grade.lut.key);
  const key = JSON.stringify([grade.log, grade.curves, grade.wheels, grade.colors, lut ? grade.lut : null]);
  if (!grids.has(key)) {
    gl.activeTexture(gl.TEXTURE1);
    const grid = texture(gl.TEXTURE_3D);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, gradeSize, gradeSize, gradeSize, 0, gl.RGBA, gl.FLOAT, bakeGrade(grade, lut));
    grids.set(key, grid);
    if (grids.size > 24) {
      const [oldest] = grids.keys();
      gl.deleteTexture(grids.get(oldest));
      grids.delete(oldest);
    }
  } else {
    // The ones in use stay, the oldest unused one goes first.
    const grid = grids.get(key);
    grids.delete(key);
    grids.set(key, grid);
  }
  return grids.get(key);
}

function setTools(at, { picks, byColor, vibrance = 0 }, shown) {
  const { gl } = chip;
  const live = livePicks(picks, shown);
  gl.uniform1i(at('picks'), live.length);
  gl.uniform1i(at('looked'), shown ?? -1);
  gl.uniform1f(at('vibrance'), vibrance);
  gl.uniform1i(at('byColor'), byColor ? 1 : 0);
  gl.uniform1i(at('bands'), 4);
  if (live.length) {
    const four = (list) => Float32Array.from({ length: 16 }, (_, index) => list[index >> 2]?.[index % 4] ?? 0);
    gl.uniform4fv(at('at_'), four(live.map((pick) => [pick.at[0] / 360, pick.at[1], pick.at[2], 0])));
    gl.uniform4fv(at('reach_'), four(live.map((pick) => [pick.reach[0] / 360, pick.reach[1], pick.reach[2], pick.soft])));
    gl.uniform4fv(at('change_'), four(live.map((pick) => pickChanges.map((name) => name === 'hue' ? pick.hue / 2 : pick[name]))));
  }
  if (!byColor) return;
  gl.activeTexture(gl.TEXTURE4);
  const key = JSON.stringify(byColor);
  if (!chip.bands) {
    chip.bands = chip.texture(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  }
  gl.bindTexture(gl.TEXTURE_2D, chip.bands);
  if (chip.bandsKey !== key) {
    chip.bandsKey = key;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, byColorSize, 1, 0, gl.RGBA, gl.FLOAT, byColorTable(byColor));
  }
}

// Gives a picture its grade. `amount` mixes it with the picture as it was. `shown` shows only what one chosen color reaches.
export function gradePicture(picture, grade, amount = 1, shown = undefined) {
  if (!ready()) return picture;
  if (grade.byColor || grade.vibrance || livePicks(grade.picks, shown).length) return toolPicture(picture, grade, amount, shown);
  if (grade.lut && !luts.has(grade.lut.key)) loadLut(grade.lut.key);
  const { gl, canvas } = chip;
  chip.size(picture.width, picture.height);
  const { at } = chip.program('grade', gradeShader);
  chip.load(picture.image);
  const grid = gridOf(grade);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_3D, grid);
  gl.uniform1i(at('picture'), 0);
  gl.uniform1i(at('grid'), 1);
  gl.uniform1f(at('amount'), amount);
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return { image: canvas, width: picture.width, height: picture.height };
}

function toolPicture(picture, grade, amount, shown) {
  if (grade.lut && !luts.has(grade.lut.key)) loadLut(grade.lut.key);
  const { gl, canvas } = chip;
  chip.size(picture.width, picture.height);
  const { at } = chip.program('tools', toolsShader);
  chip.load(picture.image);
  const gridded = Boolean(grade.log || grade.curves || grade.wheels || grade.colors || grade.lut);
  gl.uniform1i(at('picture'), 0);
  gl.uniform1i(at('grid'), 1);
  gl.uniform1i(at('gridded'), gridded ? 1 : 0);
  gl.uniform1f(at('amount'), amount);
  setTools(at, grade, shown);
  if (gridded) {
    const grid = gridOf(grade);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, grid);
  }
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return { image: canvas, width: picture.width, height: picture.height };
}

// The same steps as in `logColor`, for a whole picture. `curve` gives the light for each value.
const logShader = `#version 300 es
precision highp float;
in vec2 at; out vec4 color;
uniform sampler2D picture, curve; uniform mat3 change;
float light(float value) { return texture(curve, vec2((clamp(value, 0., 1.) * 1023. + .5) / 1024., .5)).r; }
void main() {
  vec4 seen = texture(picture, at);
  vec3 plain = seen.a > 0. ? seen.rgb / seen.a : seen.rgb;
  vec3 now = change * vec3(light(plain.r), light(plain.g), light(plain.b));
  float luma = dot(now, vec3(.2126, .7152, .0722)), least = min(now.r, min(now.g, now.b));
  if (least < 0.) now = luma <= 0. ? vec3(0.) : luma + (now - luma) * luma / (luma - least);
  now = max(now, 0.);
  now = mix(now, 1. - .5 * exp(1. - now / .5), step(.5, now));
  now = mix(1.099 * pow(now, vec3(.45)) - .099, 4.5 * now, 1. - step(.018, now));
  color = vec4(clamp(now, 0., 1.) * seen.a, seen.a);
}`;

// Gives a flat log picture normal colors.
export function developPicture(picture, log) {
  if (!ready()) return picture;
  const { gl, canvas } = chip;
  chip.size(picture.width, picture.height);
  const { at } = chip.program('log', logShader);
  chip.load(picture.image);
  chip.curves ??= new Map();
  gl.activeTexture(gl.TEXTURE1);
  if (!chip.curves.has(log)) {
    chip.curves.set(log, chip.texture(gl.TEXTURE_2D));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 1024, 1, 0, gl.RED, gl.FLOAT, Float32Array.from({ length: 1024 }, (_, step) => logLight(log, step / 1023)));
  }
  gl.bindTexture(gl.TEXTURE_2D, chip.curves.get(log));
  gl.uniform1i(at('picture'), 0);
  gl.uniform1i(at('curve'), 1);
  const change = colorChange(log);
  gl.uniformMatrix3fv(at('change'), false, [0, 1, 2].flatMap((column) => change.map((row) => row[column])));
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return { image: canvas, width: picture.width, height: picture.height };
}

// Touches up one face, or covers it. `where` tells the parts of the face apart: skin, eyes, mouth. `paint`: lips, cheeks, the whole head.
const faceShader = `#version 300 es
precision highp float;
in vec2 at; out vec4 color;
uniform sampler2D picture, where, paint; uniform vec4 box; uniform vec2 size; uniform float reach;
uniform float smoothing, even, light, eyes, teeth, lips, blush, strength; uniform vec3 tint; uniform int cover;
float bright(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
void main() {
  vec4 seen = texture(picture, at);
  vec2 inside = (at - box.xy) / (box.zw - box.xy);
  vec3 part = texture(where, inside).rgb;
  vec3 area = texture(paint, inside).rgb;
  vec3 now = seen.rgb;
  if (cover > 0) {
    if (area.b < .004) { color = seen; return; }
    vec2 cell = vec2(reach * (.08 + .3 * strength)) / size;
    vec3 hidden = vec3(0.);
    if (cover == 2) {
      vec2 middle = (floor(at / cell) + .5) * cell;
      hidden = textureLod(picture, middle, log2(max(1., cell.x * size.x))).rgb;
    } else {
      float total = 0.;
      float level = log2(max(1., cell.x * size.x * .3));
      for (int index = 0; index < 48; index++) {
        float ring = sqrt((float(index) + .5) / 48.);
        float turn = float(index) * 2.39996;
        float weight = exp(-ring * ring * 2.);
        hidden += textureLod(picture, at + vec2(cos(turn), sin(turn)) * ring * cell * 1.3, level).rgb * weight;
        total += weight;
      }
      hidden /= total;
    }
    color = vec4(mix(now, hidden, area.b), seen.a);
    return;
  }
  float skin = part.r;
  if (skin > .004 && smoothing + even + light > 0.) {
    // The skin nearby that looks alike. Lines, hair and a hand in front of the face differ too much and stay sharp.
    vec3 soft = vec3(0.), wide = vec3(0.);
    float total = 0., all = 0.;
    vec2 near = vec2(reach * .045) / size;
    for (int index = 0; index < 40; index++) {
      float ring = sqrt((float(index) + .5) / 40.);
      float turn = float(index) * 2.39996;
      vec2 way = vec2(cos(turn), sin(turn)) * ring;
      vec3 there = textureLod(picture, at + way * near, log2(max(1., near.x * size.x * .16))).rgb;
      vec3 off = there - now;
      float weight = exp(-dot(off, off) * 130. - ring * ring);
      soft += there * weight;
      total += weight;
      vec2 far = at + way * near * 5.;
      vec3 broad = textureLod(picture, far, log2(max(1., near.x * size.x * .8))).rgb;
      vec3 apart = broad - now;
      float share = exp(-dot(apart, apart) * 25.) * (.05 + texture(where, (far - box.xy) / (box.zw - box.xy)).r);
      wide += broad * share;
      all += share;
    }
    soft /= max(total, .0001);
    wide /= max(all, .0001);
    // A little of the fine grain stays, so skin still looks like skin.
    now = mix(now, soft + (now - soft) * .18, skin * smoothing);
    // Evens out red and dull patches and keeps light and shade.
    vec3 toned = wide * (bright(now) / max(.02, bright(wide)));
    now = mix(now, toned, skin * even * .7);
    now = mix(now, pow(clamp(now, 0., 1.), vec3(.72)), skin * light * .75);
  }
  if (part.g > .004 && eyes > 0.) {
    vec3 around = textureLod(picture, at, log2(max(1., reach * .03))).rgb;
    vec3 clear = now + (now - around) * .8;
    clear = pow(clamp(clear, 0., 1.), vec3(.78));
    now = mix(now, mix(vec3(bright(clear)), clear, .9), part.g * eyes);
  }
  if (part.b > .004 && teeth > 0.) {
    // Teeth are the bright and pale part of an open mouth. Lips, gums and tongue are redder.
    float most = max(now.r, max(now.g, now.b)), least = min(now.r, min(now.g, now.b));
    float tooth = smoothstep(.2, .38, bright(now)) * (1. - smoothstep(.3, .52, (now.r - now.g) / max(most, .01) * 1.6)) * step(.01, most - least + .02);
    vec3 white = mix(now, vec3(bright(now)), .75);
    white = pow(clamp(white, 0., 1.), vec3(.76));
    now = mix(now, white, part.b * teeth * tooth);
  }
  if (area.r > .004 && lips > 0.) {
    vec3 dyed = tint * (bright(now) / max(.05, bright(tint)));
    dyed = mix(dyed, dyed * tint * 1.6, .35);
    now = mix(now, clamp(dyed, 0., 1.), area.r * lips * .8);
  }
  if (area.g > .004 && blush > 0.) {
    vec3 rosy = mix(now, tint * (bright(now) / max(.05, bright(tint))), .55);
    now = mix(now, clamp(rosy, 0., 1.), area.g * blush * skin * .8);
  }
  color = vec4(min(clamp(now, 0., 1.), vec3(seen.a)), seen.a);
}`;
const plainShader = `#version 300 es
precision highp float; in vec2 at; out vec4 color; uniform sampler2D picture; void main() { color = texture(picture, at); }`;

const mapSide = 384;
let maps;

// Draws the parts of a face as soft areas, in the box around it.
function drawMaps(points, box, face) {
  maps ??= [0, 1].map(() => new OffscreenCanvas(mapSide, mapSide).getContext('2d', { alpha: false, willReadFrequently: false }));
  const [where, paint] = maps;
  const place = (index) => [(points[index * 2] - box[0]) / (box[2] - box[0]) * mapSide, (points[index * 2 + 1] - box[1]) / (box[3] - box[1]) * mapSide];
  const outline = (context, names, grow = 1) => {
    context.beginPath();
    for (const name of names) {
      const spots = Array.from({ length: faceParts[name][1] - faceParts[name][0] }, (_, index) => place(faceParts[name][0] + index));
      const [x, y] = [0, 1].map((axis) => spots.reduce((sum, spot) => sum + spot[axis], 0) / spots.length);
      spots.forEach((spot, index) => context[index ? 'lineTo' : 'moveTo'](x + (spot[0] - x) * grow, y + (spot[1] - y) * grow));
      context.closePath();
    }
  };
  const fill = (context, names, color, soft, mode = 'lighter', grow = 1, rule = 'nonzero') => {
    context.filter = soft ? `blur(${soft}px)` : 'none';
    context.globalCompositeOperation = mode;
    context.fillStyle = color;
    outline(context, names, grow);
    context.fill(rule);
  };
  for (const context of maps) {
    context.filter = 'none';
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = '#000';
    context.fillRect(0, 0, mapSide, mapSide);
  }
  if (face.cover) { fill(paint, ['oval'], '#00f', 5, 'lighter', 1.22); return; }
  fill(where, ['oval'], '#f00', 9, 'lighter', 0.96);
  // Eyes, brows and lips are no skin.
  fill(where, ['leftEye', 'rightEye'], '#0ff', 3, 'multiply', 1.45);
  fill(where, ['leftBrow', 'rightBrow'], '#0ff', 3, 'multiply', 1.15);
  fill(where, ['lips'], '#0ff', 3, 'multiply', 1.08);
  fill(where, ['leftEye', 'rightEye'], '#0f0', 1.5);
  fill(where, ['mouth'], '#00f', 1.5);
  fill(paint, ['lips', 'mouth'], '#f00', 2, 'lighter', 1, 'evenodd');
  const wide = Math.hypot(...[0, 1].map((axis) => (place(faceParts.oval[0] + 9)[axis] - place(faceParts.oval[0] + 27)[axis])));
  paint.filter = 'none';
  for (let index = faceParts.cheeks[0]; index < faceParts.cheeks[1]; index++) {
    const [x, y] = place(index);
    const spot = paint.createRadialGradient(x, y, 0, x, y, wide * 0.24);
    spot.addColorStop(0, '#0f0');
    spot.addColorStop(1, '#000');
    paint.fillStyle = spot;
    paint.fillRect(0, 0, mapSide, mapSide);
  }
}

// Touches up or covers the faces of a picture. `time` is the moment of the file it was taken from.
export function touchFaces(picture, face, time) {
  if (!faces.has(face.key)) loadFaces(face.key);
  const found = faces.get(face.key);
  const seen = found ? facesAt(found, found.count === 1 ? found.from : time, face.cover ? 1 : 0) : [];
  if (!seen.length || !ready()) return picture;
  const { gl, canvas } = chip;
  const { width, height } = picture;
  chip.size(width, height);
  chip.masks ??= [0, 1].map(() => chip.texture(gl.TEXTURE_2D));
  const plain = chip.program('plain', plainShader);
  chip.load(picture.image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.uniform1i(plain.at('picture'), 0);
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const { at } = chip.program('face', faceShader);
  gl.enable(gl.SCISSOR_TEST);
  for (const points of seen) {
    const [xs, ys] = [0, 1].map((axis) => Array.from({ length: (faceParts.oval[1] - faceParts.oval[0]) }, (_, index) => points[(faceParts.oval[0] + index) * 2 + axis]));
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const reach = Math.max((right - left) * width, (bottom - top) * height * 0.72);
    if (reach < 4) continue;
    const [mx, my] = [reach * 0.35 / width, reach * 0.35 / height];
    const box = [left - mx, top - my, right + mx, bottom + my];
    drawMaps(points, box, face);
    chip.masks.forEach((mask, index) => {
      gl.activeTexture(gl.TEXTURE2 + index);
      gl.bindTexture(gl.TEXTURE_2D, mask);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maps[index].canvas);
    });
    gl.uniform1i(at('picture'), 0);
    gl.uniform1i(at('where'), 2);
    gl.uniform1i(at('paint'), 3);
    gl.uniform4f(at('box'), ...box);
    gl.uniform2f(at('size'), width, height);
    gl.uniform1f(at('reach'), reach);
    for (const [name, value] of [['smoothing', face.smooth], ['even', face.even], ['light', face.light], ['eyes', face.eyes], ['teeth', face.teeth], ['lips', face.lips], ['blush', face.blush], ['strength', face.strength]]) gl.uniform1f(at(name), value ?? 0);
    gl.uniform1i(at('cover'), face.cover === 'mosaic' ? 2 : face.cover === 'blur' ? 1 : 0);
    gl.uniform3f(at('tint'), ...[1, 3, 5].map((start) => parseInt((face.color ?? '#c2506a').slice(start, start + 2), 16) / 255));
    const [x, y] = [Math.max(0, Math.floor(box[0] * width)), Math.max(0, Math.floor((1 - box[3]) * height))];
    gl.scissor(x, y, Math.max(0, Math.ceil(box[2] * width) - x), Math.max(0, Math.ceil((1 - box[1]) * height) - y));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.disable(gl.SCISSOR_TEST);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, chip.picture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return { image: canvas, width, height };
}
