// Reworks pictures on the graphics chip. The canvas it returns is good until the next call.
import { bakeGrade, gradeSize } from './color-grade.js';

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
  const key = JSON.stringify([grade.curves, grade.wheels, grade.colors, lut ? grade.lut : null]);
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

// Gives a picture its grade. `amount` mixes it with the picture as it was.
export function gradePicture(picture, grade, amount = 1) {
  if (!ready()) return picture;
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
