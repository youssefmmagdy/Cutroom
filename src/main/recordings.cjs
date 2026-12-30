// Recordings of the screen, the camera and the sounds on the disk. Everything is written piece by piece while it comes in, so a crash
// or a full disk costs seconds. Each recording has a folder of its own:
//   recording.json   what is in it, and `state`: running, or done
//   pointer.txt      one line for each moment: [seconds, x, y], places from 0 to 1 in the picture of the screen
//   Screen ….mp4, Camera ….mp4, Microphone ….m4a, Computer sound ….m4a
// While it runs, a video has a list beside it (.index) that says how long each picture is, and a sound is kept plain (.pcm).
const fs = require('node:fs/promises');
const path = require('node:path');
const { head, mdatLength, movie, readEntries } = require('./mp4-file.cjs');

const names = { screen: 'Screen', camera: 'Camera', microphone: 'Microphone', computer: 'Computer sound' };
const leastSpace = 2e9;
const freeSpace = async (folder) => { const { bavail, bsize } = await fs.statfs(folder); return bavail * bsize; };
const clock = (date) => [date.getHours(), date.getMinutes(), date.getSeconds()].map((part) => String(part).padStart(2, '0')).join('.');
const dayOf = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const fullDisk = 'The disk is almost full.';

function checkedPart(part) {
  const number = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
  if (!Object.hasOwn(names, part?.name)) throw new Error('Invalid request.');
  const { name, width, height, fps, rate, channels } = part;
  if (name === 'screen' || name === 'camera') {
    if (!number(width, 2, 16384) || !number(height, 2, 16384) || !number(fps, 1, 120)) throw new Error('Invalid request.');
    return { name, kind: 'video', width, height, fps };
  }
  if (!number(rate, 8000, 192000) || !number(channels, 1, 2)) throw new Error('Invalid request.');
  return { name, kind: 'audio', rate, channels };
}

function createRecordings({ folder, run, ffmpeg, space = freeSpace, every = 2000 }) {
  let current;

  const enough = async () => { try { return await space(folder) >= leastSpace; } catch { return true; } };
  // One after the other: two videos tell what is in them at the same moment.
  function describe(job) {
    const { directory, info } = job;
    const work = (job.described ?? Promise.resolve()).then(async () => {
      const temp = path.join(directory, 'recording.json.part');
      await fs.writeFile(temp, JSON.stringify(info));
      await fs.rename(temp, path.join(directory, 'recording.json'));
    });
    job.described = work.catch(() => {});
    return work;
  }

  // `onFull` is told once when the disk runs full.
  async function begin(parts, { onFull = () => {} } = {}) {
    if (current) throw new Error('A recording is running already.');
    const checked = parts.map(checkedPart);
    if (!checked.length || new Set(checked.map(({ name }) => name)).size !== checked.length) throw new Error('Invalid request.');
    await fs.mkdir(folder, { recursive: true });
    if (!await enough()) throw new Error('Less than 2 GB are free on this disk. Make room first, then record.');
    const now = new Date();
    const id = `${dayOf(now)} ${clock(now)}`;
    const directory = path.join(folder, id);
    await fs.mkdir(directory);
    const job = current = { id, directory, files: new Map(), points: [], info: { version: 1, state: 'running', started: now.toISOString(), parts: Object.fromEntries(checked.map(({ name, ...part }) => [name, part])) } };
    try {
      for (const { name, kind } of checked) {
        const file = { name, kind, queue: Promise.resolve(), at: 0, listed: 0 };
        job.files.set(name, file);
        file.data = await fs.open(path.join(directory, `${name}.${kind === 'video' ? 'mp4' : 'pcm'}`), 'w');
        if (kind === 'video') { file.list = await fs.open(path.join(directory, `${name}.index`), 'w'); await file.data.write(head, 0, head.length, 0); file.at = head.length; }
      }
      await describe(job);
    } catch (error) { await letGo(job); await fs.rm(directory, { recursive: true, force: true }).catch(() => {}); current = undefined; throw error; }
    job.timer = setInterval(async () => {
      if (job.looking) return;
      job.looking = true;
      // What is written stays also when the power goes.
      await Promise.all([...job.files.values()].flatMap(({ data, list }) => [data, list]).map((one) => one?.datasync().catch(() => {})));
      await keepPoints(job).catch(() => {});
      if (job.untold) await describe(job).then(() => { job.untold = false; }, () => {});
      if (!job.told && !await enough()) { job.told = true; onFull(fullDisk); }
      job.looking = false;
    }, every);
    job.timer.unref?.();
    return { id };
  }

  // The next piece of a file. `entries` is the list for its pictures, `setup` what a player needs to know first.
  function write(name, piece, entries, setup) {
    const job = current;
    const file = job?.files.get(name);
    if (!file || !(piece instanceof Uint8Array) || file.kind === 'video' && !(entries instanceof Uint8Array)) return Promise.reject(new Error('Invalid request.'));
    const work = file.queue.then(async () => {
      if (file.failed) throw file.failed;
      try {
        if (setup) {
          Object.assign(job.info.parts[name], { setup: Buffer.from(setup.data).toString('base64'), ...(setup.color && { color: setup.color }) });
          // This file is only for a rescue. When it cannot be written now, the recording goes on and it is tried again.
          await describe(job).catch(() => { job.untold = true; });
        }
        await file.data.write(piece, 0, piece.length, file.at);
        if (file.list) await file.list.write(entries, 0, entries.length, file.listed);
        file.at += piece.length;
        file.listed += entries?.length ?? 0;
      } catch (error) { file.failed = error.code === 'ENOSPC' ? new Error(fullDisk) : error; throw file.failed; }
    });
    file.queue = work.catch(() => {});
    return work;
  }

  // Where the pointer is, in the time of the recording.
  const point = (time, x, y) => current?.points.push([Math.round(time * 100) / 100, Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]);
  async function keepPoints(job) {
    const points = job.points.splice(0);
    if (points.length) await fs.appendFile(path.join(job.directory, 'pointer.txt'), points.map((one) => `${JSON.stringify(one)}\n`).join(''));
  }

  async function letGo(job) {
    clearInterval(job.timer);
    await Promise.all([...job.files.values()].map(({ queue }) => queue));
    await job.described;
    await keepPoints(job).catch(() => {});
    for (const { data, list } of job.files.values()) { await data?.close().catch(() => {}); await list?.close().catch(() => {}); }
  }

  async function closeVideo(directory, name, part, target) {
    const file = path.join(directory, `${name}.mp4`);
    const list = path.join(directory, `${name}.index`);
    const size = await fs.stat(file).then((stat) => stat.size, () => 0);
    const samples = part.setup ? readEntries(await fs.readFile(list).catch(() => Buffer.alloc(0)), size - head.length) : [];
    if (!samples.length) return;
    const length = samples.reduce((sum, sample) => sum + sample.size, 0);
    const handle = await fs.open(file, 'r+');
    try {
      const end = movie({ samples, width: part.width, height: part.height, fps: part.fps, setup: Buffer.from(part.setup, 'base64'), color: part.color });
      const { at, data } = mdatLength(length);
      await handle.truncate(head.length + length);
      await handle.write(end, 0, end.length, head.length + length);
      await handle.write(data, 0, data.length, at);
      await handle.sync();
    } finally { await handle.close(); }
    await fs.rename(file, target);
    await fs.rm(list, { force: true });
    return target;
  }

  async function closeSound(directory, name, part, target) {
    const file = path.join(directory, `${name}.pcm`);
    if (!await fs.stat(file).then(({ size }) => size >= part.channels * 2, () => false)) return;
    const temp = path.join(directory, `${name}.part.m4a`);
    // Two channels: FFmpeg's encoder can hang on one channel at this quality.
    await run(ffmpeg, ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', String(part.rate), '-ac', String(part.channels), '-i', file, '-ac', '2', '-ar', '48000',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', temp], { quiet: true });
    await fs.rename(temp, target);
    await fs.rm(file, { force: true });
    return target;
  }

  // Makes whole files of what was written. It can be done again after it was interrupted.
  async function close(directory, info) {
    const files = {};
    const failed = [];
    for (const [name, part] of Object.entries(info.parts)) {
      const target = path.join(directory, `${names[name]} ${path.basename(directory)}.${part.kind === 'video' ? 'mp4' : 'm4a'}`);
      if (await fs.stat(target).then(() => true, () => false)) { files[name] = target; continue; }
      try {
        const file = await (part.kind === 'video' ? closeVideo : closeSound)(directory, name, part, target);
        if (file) files[name] = file;
      } catch (error) { failed.push(`${names[name]}: ${error.message}`); }
    }
    if (!Object.keys(files).length) throw new Error(failed[0] ?? 'Nothing was recorded.');
    if (!failed.length) await describe({ directory, info: { ...info, state: 'done' } });
    return { id: path.basename(directory), files, failed, points: await pointsOf(directory) };
  }

  async function pointsOf(directory) {
    const text = await fs.readFile(path.join(directory, 'pointer.txt'), 'utf8').catch(() => '');
    return text.split('\n').flatMap((line) => { try { const one = JSON.parse(line); return Array.isArray(one) && one.length === 3 && one.every(Number.isFinite) ? [one] : []; } catch { return []; } });
  }

  async function finish() {
    const job = current;
    if (!job) throw new Error('No recording is running.');
    await letGo(job);
    try { return await close(job.directory, job.info); }
    finally { current = undefined; }
  }
  // Whatever happened: the files are closed and the next start offers them.
  async function abandon() {
    const job = current;
    if (!job) return;
    await letGo(job);
    current = undefined;
  }
  async function discard() {
    const job = current;
    if (!job) return;
    await letGo(job);
    current = undefined;
    await fs.rm(job.directory, { recursive: true, force: true });
  }

  const pathOf = (id) => {
    if (typeof id !== 'string' || !/^\d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d$/.test(id) || id === current?.id) throw new Error('Invalid request.');
    return path.join(folder, id);
  };
  const infoOf = async (id) => {
    const info = JSON.parse(await fs.readFile(path.join(pathOf(id), 'recording.json'), 'utf8'));
    return { ...info, parts: Object.fromEntries(Object.entries(info.parts).map(([name, part]) => [name, { ...checkedPart({ ...part, name }), ...(typeof part.setup === 'string' && { setup: part.setup, color: part.color }) }])) };
  };
  // Recordings that were not finished, the newest first.
  async function unfinished() {
    const found = [];
    for (const id of await fs.readdir(folder).catch(() => [])) {
      try {
        const info = await infoOf(id);
        if (info.state !== 'running') continue;
        const directory = pathOf(id);
        let length = 0;
        for (const [name, part] of Object.entries(info.parts)) {
          const { size } = await fs.stat(path.join(directory, `${name}.${part.kind === 'video' ? 'index' : 'pcm'}`)).catch(() => ({ size: 0 }));
          length = Math.max(length, part.kind === 'video' ? size / 8 / part.fps : size / part.channels / 2 / part.rate);
        }
        // Nothing was kept yet when it stopped, so there is nothing to offer.
        if (length < 0.5) await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
        else found.push({ id, started: info.started, length });
      } catch {}
    }
    return found.sort((a, b) => b.id.localeCompare(a.id));
  }
  const rescue = async (id) => close(pathOf(id), await infoOf(id));
  const remove = async (id) => { if ((await infoOf(id)).state === 'running') await fs.rm(pathOf(id), { recursive: true, force: true }); };

  return { begin, write, point, finish, abandon, discard, unfinished, rescue, remove, get running() { return Boolean(current); } };
}

module.exports = { createRecordings, fullDisk, leastSpace };
