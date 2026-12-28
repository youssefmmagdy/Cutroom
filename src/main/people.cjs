// Finds people in a video or a photo: their outline, their faces and their pose. A hidden page does the work with models
// that come with the app. The page has a session of its own that can reach nothing but the files listed here.
const { app, BrowserWindow, session } = require('electron');
const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');
const { base, ffmpeg, imageFormat, inputs, toSdr } = require('./media.cjs');
const { calmPath } = require('./track-motion.cjs');
const { facePoints } = require('../renderer/face-points.js');
const { faceRange } = require('../renderer/project-model.js');

const models = process.resourcesPath && __dirname.includes('app.asar') ? path.join(process.resourcesPath, 'vision') : path.join(__dirname, '../../vendor/vision');
const pages = path.join(__dirname, '../renderer');
const files = new Map([...['people-page.html', 'people-page.js', 'people-worker.js', 'face-points.js'].map((name) => [name, path.join(pages, name)]),
  ...['vision_bundle.mjs', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'selfie_multiclass_256x256.tflite', 'face_landmarker.task', 'pose_landmarker_lite.task']
    .map((name) => [name, path.join(models, name)])]);
const types = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', wasm: 'application/wasm' };
const origin = 'cutroom://people/';

// The models are downloaded in the app. `find` gives the place of one, and `need` tells the person when they are not here.
let need = () => {};
function useModels(find, ask) {
  need = () => { ask(); for (const name of files.keys()) if (/\.(task|tflite)$/.test(name)) files.set(name, find(name)); };
}

let job;
let place;
function ownSession() {
  if (place) return place;
  place = session.fromPartition('people');
  place.webRequest.onBeforeRequest(({ url }, answer) => answer({ cancel: !url.startsWith(origin) }));
  place.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  place.setPermissionCheckHandler(() => false);
  place.protocol.handle('cutroom', async (request) => {
    const { hostname, pathname, searchParams } = new URL(request.url);
    const name = pathname.slice(1);
    if (hostname !== 'people') return new Response(null, { status: 404 });
    try {
      if (files.has(name)) return new Response(await fs.readFile(files.get(name)), { headers: { 'Content-Type': types[name.split('.').at(-1)] ?? 'application/octet-stream' } });
      if (!job) return new Response(null, { status: 404 });
      if (name === 'frames') return new Response(job.frames());
      if (request.method === 'POST' && name === 'out') { await job.out(Buffer.from(await request.arrayBuffer())); return new Response('ok'); }
      if (request.method === 'POST' && name === 'step') { job.step(Number(searchParams.get('frame'))); return new Response('ok'); }
    } catch (error) { return new Response(error.message, { status: 500 }); }
    return new Response(null, { status: 404 });
  });
  return place;
}

// The page stays open for a while, because starting the models takes longer than using them.
let page;
let rest;
function openPage() {
  clearTimeout(rest);
  page ??= (async () => {
    const window = new BrowserWindow({ show: false, width: 400, height: 300,
      webPreferences: { session: ownSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    await window.loadURL(`${origin}people-page.html`);
    return window;
  })();
  return page;
}
async function closePeople() {
  clearTimeout(rest);
  const window = await page?.catch(() => {});
  page = undefined;
  if (window && !window.isDestroyed()) window.destroy();
}

const fitted = (asset, longest, step = 4) => {
  const factor = Math.min(1, longest / Math.max(asset.width, asset.height));
  return [asset.width, asset.height].map((side) => Math.max(16, step * Math.round(side * factor / step)));
};

// Searches take turns, because an export may look for faces while the editor does.
let lastSearch = Promise.resolve();
function search(...wish) {
  const work = lastSearch.then(() => searchNow(...wish));
  lastSearch = work.catch(() => {});
  return work;
}

// Runs one search over `count` frames of a file, starting at `from`.
async function searchNow(kind, asset, { from = 0, count = 1, fps = 30, width, height, ...settings }, { signal, advance = () => {}, out = async () => {} } = {}) {
  need();
  if (signal?.aborted) throw new Error('Operation cancelled.');
  let child;
  let stop;
  let done = 0;
  const stopped = new Promise((_, reject) => { stop = reject; });
  stopped.catch(() => {});
  const cancel = () => stop(new Error('Operation cancelled.'));
  signal?.addEventListener('abort', cancel, { once: true });
  const video = asset.kind !== 'image';
  job = {
    step(frame) { advance(Math.min(1, frame / count)); },
    async out(data) { await out(data); job?.step(++done); },
    frames() {
      child = spawn(ffmpeg, [...base, ...(video ? ['-ss', from.toFixed(6)] : []), ...inputs, ...(asset.decoder ? ['-c:v', asset.decoder] : []), ...imageFormat(asset.file), '-i', asset.file, '-map', `0:${asset.videoIndex}`, '-an',
        '-vf', [...(video ? ['setpts=PTS-STARTPTS', `fps=${fps}:start_time=0`, `tpad=stop=${count}:stop_mode=clone`] : []), `scale=${width}:${height}:flags=bicubic`, ...toSdr(asset), 'format=rgba'].join(','),
        '-frames:v', String(count), '-f', 'rawvideo', 'pipe:1'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      child.once('error', stop);
      child.once('exit', (code) => { if (code) stop(new Error('This file could not be read.')); });
      const reader = child.stdout[Symbol.asyncIterator]();
      return new ReadableStream({
        async pull(controller) {
          const { done: over, value } = await reader.next().catch(() => ({ done: true }));
          if (over) controller.close(); else controller.enqueue(new Uint8Array(value));
        },
        cancel() { child.kill(); }
      }, { highWaterMark: 0 });
    }
  };
  let failed = true;
  try {
    if (signal?.aborted) cancel();
    const window = await Promise.race([openPage(), stopped]);
    const gone = () => stop(new Error('The graphics driver stopped the search. Try again.'));
    window.webContents.once('render-process-gone', gone);
    const result = await Promise.race([window.webContents.executeJavaScript(`window.search(${JSON.stringify(kind)}, ${JSON.stringify({ width, height, fps, ...settings })})`), stopped]);
    window.webContents.off('render-process-gone', gone);
    failed = false;
    return result;
  } finally {
    signal?.removeEventListener('abort', cancel);
    child?.kill();
    job = undefined;
    // A stopped page may still be busy with the old frames.
    if (failed) await closePeople();
    else { rest = setTimeout(closePeople, 60_000); rest.unref?.(); }
  }
}

// Sends the outline of the person to `write`, one gray picture of `size` for each frame.
async function personMatte(asset, { from, count, fps, longest = 960 }, write, options) {
  const [width, height] = fitted(asset, longest);
  const { found } = await search('cut', asset, { from, count, fps, width, height, helpers: 2 }, { ...options, out: write });
  if (!found) throw new Error('No person was found in this clip.');
}
const matteSize = (asset, longest = 960) => fitted(asset, longest);

// Writes the gray pictures into a running program and waits when it is busy.
const feed = (child) => {
  const closed = once(child, 'close').catch(() => {});
  return async (data) => {
    if (child.stdin.destroyed || child.stdin.write(data)) return;
    const stop = new AbortController();
    await Promise.race([once(child.stdin, 'drain', { signal: stop.signal }).catch(() => {}), closed]);
    stop.abort();
  };
};

const exists = (file) => fs.access(file).then(() => true, () => false);

// Finds the faces between two moments and keeps their points in a file. Returns its key, or nothing without a face.
async function findFaces(asset, from, to, folder, options) {
  const video = asset.kind !== 'image';
  const fps = video ? Math.min(30, asset.fps || 30) : 1;
  const count = video ? Math.max(1, Math.ceil((to - from) * fps) + 1) : 1;
  const start = video ? from : 0;
  const key = createHash('sha256').update(`faces 1 ${asset.fingerprint} ${start.toFixed(3)} ${count} ${fps}`).digest('hex').slice(0, 16);
  const file = path.join(folder, `${key}.faces`);
  if (await exists(file)) return key;
  const [width, height] = fitted(asset, 960);
  const { slots } = await search('faces', asset, { from: start, count, fps, width, height }, options);
  const size = facePoints.length * 2;
  const kept = [];
  for (const frames of slots) {
    // Short gaps are filled, longer ones begin a new part. What is seen for a moment only is no face.
    let part = [];
    const finish = () => { if (part.length >= Math.min(count, 4)) kept.push(part); part = []; };
    for (const frame of frames) {
      if (part.length && frame[0] - part.at(-1)[0] > fps * 0.35) finish();
      const last = part.at(-1);
      for (let number = (last?.[0] ?? frame[0]) + 1; number < frame[0]; number++) {
        const share = (number - last[0]) / (frame[0] - last[0]);
        part.push([number, last[1].map((value, index) => value + (frame[1][index] - value) * share)]);
      }
      part.push(frame);
    }
    finish();
  }
  if (!kept.length) return undefined;
  const head = Buffer.from(JSON.stringify({ version: 1, from: start, fps, count, points: facePoints.length, faces: kept.map((part) => [part[0][0], part.at(-1)[0]]) }));
  const start4 = Buffer.alloc(4);
  start4.writeUInt32LE(head.length);
  const bodies = kept.map((part) => {
    const points = new Int16Array(part.length * size);
    part.forEach(([, values], index) => {
      // A light average takes the shiver out of single frames.
      const [before, after] = [part[index - 1]?.[1] ?? values, part[index + 1]?.[1] ?? values];
      for (let at = 0; at < size; at++) points[index * size + at] = Math.round((before[at] + 2 * values[at] + after[at]) / 4);
    });
    return Buffer.from(points.buffer);
  });
  await fs.mkdir(folder, { recursive: true });
  const temp = `${file}.${randomUUID()}`;
  await fs.writeFile(temp, Buffer.concat([start4, head, Buffer.alloc(head.length % 2), ...bodies]));
  await fs.rename(temp, file);
  return key;
}

// Every face touch-up of a project with faces that fit its clip now: a clip can have grown since, or its project come from another computer.
const faceFolder = () => path.join(app.getPath('userData'), 'graphics', 'faces');
async function readyFaces(project, assets, signal) {
  const tracks = [];
  for (const track of project.tracks) {
    if (track.hidden || !track.clips.some(({ face }) => face)) { tracks.push(track); continue; }
    const clips = [];
    for (const clip of track.clips) {
      const asset = clip.face && !clip.off && assets.get(clip.assetId);
      if (!asset) { clips.push(clip); continue; }
      const { from, to } = faceRange(clip, asset);
      const key = await findFaces(asset, from, to, faceFolder(), { signal });
      const { face, ...plain } = clip;
      clips.push(key ? { ...plain, face: { ...face, key } } : plain);
    }
    tracks.push({ ...track, clips });
  }
  return { ...project, tracks };
}

const bodyParts = { person: 'head', head: 'head', body: 'chest', left_hand: 'left', right_hand: 'right' };

// The way of a part of the person: points of [time, x, y, size], like the way of any other spot that is followed.
async function followPerson(asset, { from, to, part = 'person' }, options) {
  if (!Object.hasOwn(bodyParts, part)) throw new Error('Invalid request.');
  const fps = Math.min(30, Math.max(8, asset.fps || 30));
  const count = Math.max(2, Math.ceil((to - from) * fps));
  const [width, height] = fitted(asset, 640);
  const { list } = await search('body', asset, { from, count, fps, width, height }, options);
  const name = bodyParts[part];
  const seen = list.filter(([, body]) => body[name][2] > 0.35);
  if (seen.length < Math.min(4, count)) throw new Error(part.endsWith('hand') ? 'This hand is hardly seen in the clip.' : 'No person was found in this clip.');
  const first = seen[0][1].size;
  const path = seen.map(([number, body]) => [from + number / fps, Math.max(0, Math.min(1, body[name][0])), Math.max(0, Math.min(1, body[name][1])), body.size / first]);
  const lost = seen.flatMap(([number], index) => number - (seen[index - 1]?.[0] ?? -1) > fps ? [from + ((seen[index - 1]?.[0] ?? -1) + 1) / fps] : []);
  if (count - 1 - seen.at(-1)[0] > fps) lost.push(from + seen.at(-1)[0] / fps);
  return { path: calmPath(path), lost };
}

module.exports = { closePeople, faceFolder, feed, findFaces, readyFaces, followPerson, matteSize, personMatte, useModels };
