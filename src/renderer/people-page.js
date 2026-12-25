// Finds people, faces and poses in the frames of a video, in a window nobody sees. Everything stays on this computer:
// the page can load nothing but its own files.
import { FaceLandmarker, FilesetResolver, PoseLandmarker } from './vision_bundle.mjs';
import { facePoints } from './face-points.js';

const tasks = new Map();
let files;

// The graphics chip is much faster. Without a usable one the processor does the work. A model that looks at single
// pictures is kept. One that remembers the frame before must start anew for each video.
async function task(make, model, options) {
  const name = `${model} ${options.runningMode}`;
  const start = async (delegate) => make.createFromOptions(await (files ??= FilesetResolver.forVisionTasks(new URL('.', location.href).href.replace(/\/$/, ''))),
    { baseOptions: { modelAssetPath: new URL(model, location.href).href, delegate }, ...options });
  if (tasks.has(name)) {
    if (options.runningMode === 'IMAGE') return tasks.get(name);
    tasks.get(name).close();
  }
  tasks.set(name, await start('GPU').catch(() => start('CPU')));
  return tasks.get(name);
}

async function check(response) {
  if (!response.ok) throw new Error(await response.text() || 'The search stopped.');
  return response;
}

async function* frames(bytes) {
  const reader = (await check(await fetch('frames'))).body.getReader();
  let frame = new Uint8ClampedArray(bytes);
  let filled = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    for (let at = 0; at < value.length;) {
      const size = Math.min(bytes - filled, value.length - at);
      frame.set(value.subarray(at, at + size), filled);
      at += size;
      filled += size;
      if (filled === bytes) { yield frame; frame = new Uint8ClampedArray(bytes); filled = 0; }
    }
  }
}

function sheet(width, height) {
  const canvas = new OffscreenCanvas(width, height);
  return canvas.getContext('2d', { alpha: false });
}

const side = 256;

// Brings the coarse masks to the edges of the real picture on the graphics chip: a point takes the mask of the points
// near it that look like it. Moments of the same look also share their masks, which keeps the edge calm.
function createMatte(width, height) {
  const canvas = new OffscreenCanvas(width / 4, height);
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false, depth: false });
  if (!gl) throw new Error('Removing a background needs a graphics chip with WebGL 2.');
  gl.getExtension('EXT_color_buffer_float');
  const vertex = `#version 300 es
in vec2 spot; void main() { gl_Position = vec4(spot, 0., 1.); }`;
  const program = (source) => {
    const made = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(made, shader);
    }
    gl.bindAttribLocation(made, 0, 'spot');
    gl.linkProgram(made);
    return { made, at: (name) => gl.getUniformLocation(made, name) };
  };
  const texture = (filter = gl.LINEAR) => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, filter);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    return made;
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const refine = program(`#version 300 es
precision highp float;
uniform sampler2D now, before, wide, near, last; uniform vec4 box; uniform vec2 size; uniform float known;
out vec4 color;
float guess(vec2 at) {
  float all = texture(wide, at).r;
  vec2 inside = (at - box.xy) / (box.zw - box.xy);
  // An edge of the closer look that is also an edge of the picture needs no fading.
  float edge = min(min(box.x <= 0. ? 1. : inside.x, box.z >= 1. ? 1. : 1. - inside.x), min(box.y <= 0. ? 1. : inside.y, box.w >= 1. ? 1. : 1. - inside.y));
  float share = smoothstep(0., .06, edge);
  // The closer look sees finer edges, but it may only add what the first look saw close by.
  float around = 0., least = 1.;
  for (int turn = 0; turn < 8; turn++) {
    vec2 way = vec2(cos(float(turn) * .7854), sin(float(turn) * .7854)) * 3.5 / ${side}.;
    float there = texture(wide, at + way).r;
    around = max(around, there);
    least = min(least, there);
  }
  float close = texture(near, inside).r * smoothstep(.1, .4, max(around, all));
  return max(mix(all, close, share), smoothstep(.8, .95, least) * all);
}
void main() {
  vec2 at = gl_FragCoord.xy / size;
  vec3 mine = texture(now, at).rgb;
  // The reach of a point of the coarse mask, in parts of the picture.
  vec2 step = (box.z > box.x ? min(box.zw - box.xy, vec2(1.)) : vec2(1.)) / ${side}. * 1.1;
  float sum = 0., total = 0.;
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
    vec2 there = at + vec2(x, y) * step;
    vec3 off = textureLod(now, there, 0.).rgb - mine;
    float weight = exp(-float(x * x + y * y) / 7. - dot(off, off) * 90.);
    sum += guess(there) * weight;
    total += weight;
  }
  float part = smoothstep(.22, .78, sum / total);
  if (known > 0.) {
    vec3 change = texture(before, at).rgb - mine;
    float old = texture(last, at).r;
    // Only an unsure edge needs the moment before.
    part = mix(part, old, .7 * exp(-dot(change, change) * 400.) * (1. - pow(abs(part * 2. - 1.), 3.)));
  }
  color = vec4(part);
}`);
  // Four points of the result travel in one.
  const pack = program(`#version 300 es
precision highp float; uniform sampler2D done; out vec4 color;
void main() { ivec2 at = ivec2(gl_FragCoord.xy) * ivec2(4, 1);
  color = vec4(texelFetch(done, at, 0).r, texelFetch(done, at + ivec2(1, 0), 0).r, texelFetch(done, at + ivec2(2, 0), 0).r, texelFetch(done, at + ivec2(3, 0), 0).r); }`);
  let [now, before] = [texture(), texture()];
  const [wide, near] = [texture(), texture()];
  const target = () => {
    const made = texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, null);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made, 0);
    return { made, frame };
  };
  let [done, last] = [target(), target()];
  let known = 0;
  const bytes = new Uint8Array(width * height);
  return (pixels, wideMask, nearMask, box, fresh) => {
    if (fresh) known = 0;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.useProgram(refine.made);
    const use = (unit, name, made) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, made); gl.uniform1i(refine.at(name), unit); };
    use(0, 'now', now);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer));
    use(1, 'before', before);
    use(2, 'wide', wide);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, side, side, 0, gl.RED, gl.UNSIGNED_BYTE, wideMask);
    use(3, 'near', near);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, side, side, 0, gl.RED, gl.UNSIGNED_BYTE, nearMask ?? wideMask);
    use(4, 'last', last.made);
    gl.uniform4f(refine.at('box'), ...(nearMask ? box : [0, 0, 1, 1]));
    gl.uniform2f(refine.at('size'), width, height);
    gl.uniform1f(refine.at('known'), known);
    gl.bindFramebuffer(gl.FRAMEBUFFER, done.frame);
    gl.viewport(0, 0, width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(pack.made);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, done.made);
    gl.uniform1i(pack.at('done'), 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width / 4, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, width / 4, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    [now, before] = [before, now];
    [done, last] = [last, done];
    known = 1;
    return bytes;
  };
}

// Helpers that look at single pictures side by side.
function startHelpers(count) {
  const waiting = new Map();
  let last = 0;
  const helpers = Array.from({ length: count }, () => {
    const helper = new Worker('people-worker.js');
    helper.onmessage = ({ data: { id, result, error } }) => {
      const { resolve, reject } = waiting.get(id);
      waiting.delete(id);
      if (error) reject(new Error(error)); else resolve(result);
    };
    helper.onerror = (event) => { for (const { reject } of waiting.values()) reject(new Error(event.message || 'A helper stopped.')); };
    return helper;
  });
  const ask = (helper, action, data, moved) => new Promise((resolve, reject) => {
    waiting.set(++last, { resolve, reject });
    helper.postMessage({ id: last, action, ...data }, moved);
  });
  const ready = Promise.all(helpers.map((helper) => ask(helper, 'start', { folder: new URL('.', location.href).href.replace(/\/$/, '') })));
  return { ready, ask: (number, data, moved) => ask(helpers[number % count], 'look', data, moved) };
}
let helpers;

// Another scene has other colors in most places.
function sceneChange(before, now) {
  if (!before) return true;
  let sum = 0;
  for (let at = 0; at < now.length; at += 28) sum += Math.abs(now[at] - before[at]) + Math.abs(now[at + 1] - before[at + 1]) + Math.abs(now[at + 2] - before[at + 2]);
  return sum / (now.length / 28 * 3) > 24;
}

// The outline of the person in every frame, sent as one gray picture after another.
async function cut({ width, height, helpers: count }) {
  helpers ??= startHelpers(count);
  await helpers.ready;
  const matte = createMatte(width, height);
  const line = [];
  let [found, number, before] = [0, 0, undefined];
  async function next() {
    const { pixels, wide, near, box, found: person, colors } = await line.shift();
    if (person) found++;
    const fresh = sceneChange(before, colors);
    before = colors;
    await check(await fetch('out', { method: 'POST', body: matte(pixels, wide, near, box, fresh) }));
  }
  for await (const pixels of frames(width * height * 4)) {
    const work = helpers.ask(number++, { pixels, width, height }, [pixels.buffer]);
    work.catch(() => {});
    line.push(work);
    if (line.length > count * 2) await next();
  }
  while (line.length) await next();
  return { found };
}

const middle = (points) => points.reduce(([x, y], point) => [x + point.x / points.length, y + point.y / points.length], [0, 0]);

// The points of every face in every frame. A face keeps its number for as long as it is seen.
async function faces({ width, height, fps, most = 4 }) {
  const options = { numFaces: most, minFaceDetectionConfidence: 0.4, minFacePresenceConfidence: 0.4, minTrackingConfidence: 0.4 };
  const [finder, closer, poses] = await Promise.all([
    task(FaceLandmarker, 'face_landmarker.task', { runningMode: 'VIDEO', ...options }),
    task(FaceLandmarker, 'face_landmarker.task', { runningMode: 'IMAGE', ...options, numFaces: 1 }),
    task(PoseLandmarker, 'pose_landmarker_lite.task', { runningMode: 'VIDEO', numPoses: 2 })]);
  const whole = sheet(width, height);
  const near = sheet(384, 384);
  near.imageSmoothingQuality = 'high';
  const slots = [];
  let number = 0;
  for await (const pixels of frames(width * height * 4)) {
    whole.putImageData(new ImageData(pixels, width, height), 0, 0);
    const moment = number * 1000 / fps;
    let seen = finder.detectForVideo(whole.canvas, moment).faceLandmarks;
    // Small faces are missed at first. The head of a person shows where to look closer.
    if (!seen.length) for (const body of poses.detectForVideo(whole.canvas, moment).landmarks) {
      const [x, y] = middle(body.slice(0, 11));
      const reach = Math.max(24, 3.2 * Math.hypot((body[7].x - body[8].x) * width, (body[7].y - body[8].y) * height), 1.1 * Math.hypot((body[11].x - body[12].x) * width, (body[11].y - body[12].y) * height));
      const [left, top] = [x * width - reach / 2, y * height - reach / 2];
      near.fillRect(0, 0, 384, 384);
      near.drawImage(whole.canvas, left, top, reach, reach, 0, 0, 384, 384);
      const [face] = closer.detect(near.canvas).faceLandmarks;
      if (face) seen = [...seen, face.map((point) => ({ x: (left + point.x * reach) / width, y: (top + point.y * reach) / height }))];
    }
    const taken = new Set();
    for (const face of seen) {
      const points = facePoints.map((index) => face[index]);
      const [x, y] = middle(points);
      const reach = Math.max(...points.map((point) => point.x)) - Math.min(...points.map((point) => point.x));
      const nearest = slots.filter((slot) => !taken.has(slot) && number - slot.last < fps)
        .map((slot) => ({ slot, away: Math.hypot(slot.x - x, (slot.y - y) * height / width) })).sort((a, b) => a.away - b.away)[0];
      let slot = nearest?.away < Math.max(0.05, reach * 0.9) ? nearest.slot : undefined;
      if (!slot) {
        if (slots.length >= 12) continue;
        slots.push(slot = { frames: [] });
      }
      Object.assign(slot, { last: number, x, y });
      taken.add(slot);
      slot.frames.push([number, points.flatMap((point) => [point.x, point.y].map((value) => Math.round(Math.max(-1, Math.min(2, value)) * 16000)))]);
    }
    number++;
    if (number % 5 === 0) await check(await fetch(`step?frame=${number}`, { method: 'POST' }));
  }
  return { count: number, slots: slots.map((slot) => slot.frames) };
}

// Where the head, the hands and the whole body of the person in front are, frame by frame.
async function body({ width, height, fps }) {
  const poses = await task(PoseLandmarker, 'pose_landmarker_lite.task', { runningMode: 'VIDEO', numPoses: 2 });
  const whole = sheet(width, height);
  const list = [];
  let number = 0;
  let last;
  for await (const pixels of frames(width * height * 4)) {
    whole.putImageData(new ImageData(pixels, width, height), 0, 0);
    const seen = poses.detectForVideo(whole.canvas, number * 1000 / fps).landmarks.map((points) => {
      const [head, left, right] = [middle(points.slice(0, 11)), middle([points[15], points[17], points[19]]), middle([points[16], points[18], points[20]])];
      const chest = middle([points[11], points[12]]);
      const size = Math.max(Math.hypot((points[11].x - points[12].x) * width, (points[11].y - points[12].y) * height),
        1.4 * Math.hypot((head[0] - chest[0]) * width, (head[1] - chest[1]) * height)) / Math.min(width, height);
      const clear = (...places) => Math.min(...places.map((place) => points[place].visibility ?? 1));
      return { head: [...head, clear(0)], chest: [...chest, clear(11, 12)], left: [...left, clear(15)], right: [...right, clear(16)], size };
    });
    // The same person stays the one in front, unless it is gone.
    const pick = seen.sort((a, b) => last ? Math.hypot(a.head[0] - last.head[0], a.head[1] - last.head[1]) - Math.hypot(b.head[0] - last.head[0], b.head[1] - last.head[1]) : b.size - a.size)[0];
    if (pick) { list.push([number, pick]); last = pick; }
    number++;
    if (number % 5 === 0) await check(await fetch(`step?frame=${number}`, { method: 'POST' }));
  }
  return { count: number, list };
}

const searches = { cut, faces, body };
window.search = (kind, settings) => searches[kind](settings);
