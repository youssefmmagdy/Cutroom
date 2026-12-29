// Draws with the graphics chip what 2D drawing cannot make well: warps, page turns, liquid, paint.
// A look is a piece of GLSL with the function `vec4 look(vec2 at)`: `at` is the place in the picture, from 0 to 1, to the right
// and down. The pictures are read with first(at), second(at) and third(at), and go on mirrored beyond their edges.
// `size` is the picture in pixels, `ratio` its width divided by its height. Give sizes as parts of the picture, never in pixels,
// so that the preview, the cards and an export in 4K look the same.
const vertex = `#version 300 es
in vec2 spot; out vec2 place;
void main() { place = vec2(spot.x * .5 + .5, .5 - spot.y * .5); gl_Position = vec4(spot, 0., 1.); }`;
const names = ['one', 'two', 'three'];
const head = `#version 300 es
precision highp float;
in vec2 place; out vec4 color;
uniform sampler2D one, two, three; uniform vec2 size;
#define ratio (size.x / size.y)
#define PI 3.14159265
vec4 first(vec2 at) { return texture(one, at); }
vec4 second(vec2 at) { return texture(two, at); }
vec4 third(vec2 at) { return texture(three, at); }
float luma(vec3 rgb) { return dot(rgb, vec3(.2126, .7152, .0722)); }
mat2 turn(float angle) { float c = cos(angle), s = sin(angle); return mat2(c, s, -s, c); }
// The same place always gets the same number from 0 to 1.
float chance(vec2 at) { vec3 p = fract(vec3(at.xyx) * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
// Soft hills and valleys from 0 to 1. \`clouds\` puts finer ones on top.
float noise(vec2 at) { vec2 i = floor(at), f = fract(at); f = f * f * (3. - 2. * f);
  return mix(mix(chance(i), chance(i + vec2(1, 0)), f.x), mix(chance(i + vec2(0, 1)), chance(i + vec2(1, 1)), f.x), f.y); }
float clouds(vec2 at) { float sum = 0., part = .5; for (int i = 0; i < 5; i++) { sum += part * noise(at); at = at * 2.03 + 17.; part *= .5; } return sum / .96875; }
`;

// The chip takes up to a second to get ready for a complicated look. With `patient` that happens beside the drawing: shade() gives
// false until then and sets `waiting`. The cards of the library use it, so that they never hold up the window.
export const patience = { patient: false, waiting: false };

let chip;
function start() {
  const canvas = new OffscreenCanvas(16, 16);
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.BLEND);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const pictures = names.map((_, index) => {
    const picture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + index);
    gl.bindTexture(gl.TEXTURE_2D, picture);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.MIRRORED_REPEAT);
    for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, way, gl.LINEAR);
    return picture;
  });
  canvas.addEventListener('webglcontextlost', () => { chip = undefined; });
  return { canvas, gl, pictures, programs: new Map(), later: gl.getExtension('KHR_parallel_shader_compile') };
}

function programFor(name, code, values) {
  const { gl, programs, later } = chip;
  if (!programs.has(name)) {
    const kinds = Object.entries(values).map(([key, value]) => `uniform ${Array.isArray(value) ? `vec${value.length}` : 'float'} ${key};`).join(' ');
    const program = gl.createProgram();
    const shaders = [];
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, `${head}${kinds}\n${code}\nvoid main() { color = look(place); }`]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      shaders.push(shader);
    }
    gl.bindAttribLocation(program, 0, 'spot');
    gl.linkProgram(program);
    const places = new Map();
    programs.set(name, { program, shaders, at: (key) => { if (!places.has(key)) places.set(key, gl.getUniformLocation(program, key)); return places.get(key); } });
  }
  const found = programs.get(name);
  if (found.shaders) {
    if (patience.patient && later && !gl.getProgramParameter(found.program, later.COMPLETION_STATUS_KHR)) { patience.waiting = true; return null; }
    const wrong = found.shaders.find((shader) => !gl.getShaderParameter(shader, gl.COMPILE_STATUS));
    if (wrong && !gl.isContextLost()) { programs.delete(name); throw new Error(`${name}: ${gl.getShaderInfoLog(wrong)}`); }
    found.shaders = null;
  }
  gl.useProgram(found.program);
  return found;
}

// Draws the look over the whole 2D canvas. `name` stands for this piece of GLSL, so it must be its own. `values` are numbers or
// lists of 2 to 4 numbers that the GLSL uses by name. Gives false on a computer without such a chip: then draw something simpler.
export function shade(context, name, code, pictures, values = {}) {
  chip ??= start();
  if (!chip) return false;
  const { canvas, gl } = chip;
  const found = programFor(name, code, values);
  if (!found) return false;
  const { at } = found;
  const { width, height } = context.canvas;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  gl.viewport(0, 0, width, height);
  pictures.forEach((picture, index) => {
    gl.activeTexture(gl.TEXTURE0 + index);
    gl.bindTexture(gl.TEXTURE_2D, chip.pictures[index]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.uniform1i(at(names[index]), index);
  });
  gl.uniform2f(at('size'), width, height);
  for (const [key, value] of Object.entries(values)) if (Array.isArray(value)) gl[`uniform${value.length}fv`](at(key), value); else gl.uniform1f(at(key), value);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (gl.isContextLost()) { chip = undefined; return false; }
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = 'copy';
  context.drawImage(canvas, 0, 0);
  context.restore();
  return true;
}
