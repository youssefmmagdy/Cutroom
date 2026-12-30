// Pictures that move: GIF files and the moving kinds of WebP and PNG. The preview and the export both use this file, so they show the
// same picture at the same moment. The app itself reads only the timing here, without drawing anything.

// How many times as fast such a clip may play.
export const movingLimits = Object.freeze([0.1, 10]);
// Larger ones are refused: every picture of them would take more memory than a clip may use.
export const movingSizes = Object.freeze({ bytes: 60e6, pixels: 4.2e6, frames: 6000 });
// What one clip keeps ready, in bytes.
export const movingMemory = 32e6;

const damaged = () => new Error('This moving picture is damaged and cannot be read.');
// Browsers give pictures without a time of their own a tenth of a second.
const lasting = (seconds) => seconds > 0.0101 ? seconds : 0.1;

function readGif(data, view) {
  const lengths = [];
  const table = (flags) => flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0;
  let at = 13 + table(data[10]);
  let wait = 0;
  const blocks = () => {
    while (data[at]) at += data[at] + 1;
    if (at >= data.length) throw damaged();
    at++;
  };
  while (at < data.length && data[at] !== 0x3b) {
    if (data[at] === 0x21) {
      if (data[at + 1] === 0xf9 && at + 6 < data.length) wait = view.getUint16(at + 4, true) / 100;
      at += 2;
      blocks();
    } else if (data[at] === 0x2c) {
      if (at + 11 > data.length) throw damaged();
      at += 10 + table(data[at + 9]) + 1;
      blocks();
      lengths.push(lasting(wait));
      wait = 0;
    } else if (lengths.length) break;
    else throw damaged();
  }
  return { width: view.getUint16(6, true), height: view.getUint16(8, true), lengths };
}

const letters = (data, at) => String.fromCharCode(...data.subarray(at, at + 4));

// `first` is the first picture as a file of its own, for programs that cannot read moving WebP files.
function readWebp(data, view) {
  if (letters(data, 12) !== 'VP8X' || !(data[20] & 2)) return null;
  const three = (at) => data[at] | data[at + 1] << 8 | data[at + 2] << 16;
  const [width, height] = [three(24) + 1, three(27) + 1];
  const lengths = [];
  let first;
  for (let at = 30; at + 8 <= data.length;) {
    const size = view.getUint32(at + 4, true);
    if (at + 8 + size > data.length) throw damaged();
    if (letters(data, at) === 'ANMF') {
      const kind = size >= 32 && letters(data, at + 24);
      if (!['ALPH', 'VP8 ', 'VP8L'].includes(kind) || kind === 'VP8L' && data[at + 32] !== 0x2f) throw damaged();
      lengths.push(lasting(three(at + 20) / 1000));
      first ??= { x: three(at + 8) * 2, y: three(at + 11) * 2, width: three(at + 14) + 1, height: three(at + 17) + 1, from: at + 24, to: at + 8 + size };
    }
    at += 8 + size + size % 2;
  }
  return { width, height, lengths, first };
}

function readPng(data, view) {
  const lengths = [];
  let moving = false;
  let whole = false;
  for (let at = 8; at + 12 <= data.length;) {
    const size = view.getUint32(at);
    const kind = letters(data, at + 4);
    if (at + 12 + size > data.length) throw damaged();
    if (kind === 'acTL') moving = true;
    if (kind === 'IDAT' && !moving) return null;
    if (kind === 'fcTL') lengths.push(lasting(view.getUint16(at + 28) / (view.getUint16(at + 30) || 100)));
    if (kind === 'IEND') { whole = true; break; }
    at += 12 + size;
  }
  if (moving && !whole) throw damaged();
  return moving ? { width: view.getUint32(16), height: view.getUint32(20), lengths } : null;
}

const readers = { gif: readGif, webp: readWebp, png: readPng };
const starts = { gif: (data) => /^GIF8/.test(letters(data, 0)), webp: (data) => letters(data, 0) === 'RIFF' && letters(data, 8) === 'WEBP', png: (data) => data[0] === 0x89 && letters(data, 1) === 'PNG\r' };

// The timing of a moving picture: when each of its pictures ends, in seconds. Nothing for a file with one picture.
export function readMoving(data) {
  if (data.length < 30) return null;
  const kind = Object.keys(starts).find((name) => starts[name](data));
  const found = kind && readers[kind](data, new DataView(data.buffer, data.byteOffset, data.byteLength));
  if (!found) return null;
  if (!found.width || !found.height || !found.lengths.length) throw damaged();
  // FFmpeg reads no WebP file of this kind, also not one with a single picture.
  if (found.lengths.length < 2 && kind !== 'webp') return null;
  let end = 0;
  const { lengths, ...rest } = found;
  return { kind, ...rest, ends: lengths.map((length) => end = Math.round((end + length) * 1e6) / 1e6), length: end };
}

// Keeps what is valid of the settings of a moving clip. A clip without them stands still, as in projects from before moving pictures.
export function cleanMoving(moving) {
  if (!moving || typeof moving !== 'object') return undefined;
  const pace = Number(Math.max(movingLimits[0], Math.min(movingLimits[1], Number.isFinite(moving.pace) ? moving.pace : 1)).toFixed(3));
  return { ...(pace !== 1 && { pace }), ...(moving.once === true && { once: true }) };
}

// Which picture a clip shows at a moment of its own time.
export function movingFrame(clip, source, { ends, length }) {
  const settings = clip.moving;
  if (!settings) return 0;
  // A picture that begins exactly now counts, also when the sum of a few decimals lands a hair before it.
  const run = source * (settings.pace ?? 1) + 0.00001;
  const time = settings.once ? Math.max(0, Math.min(run, length - 0.0001)) : ((run % length) + length) % length;
  let [low, high] = [0, ends.length - 1];
  while (low < high) { const middle = low + high >> 1; if (ends[middle] > time) high = middle; else low = middle + 1; }
  return low;
}

// Draws the pictures of one file. Only a few are kept, the ones that come next first.
export async function openMoving(data) {
  const facts = readMoving(data);
  if (!facts) throw new Error('This picture does not move.');
  let decoder;
  // One that met a mistake is closed already.
  const end = () => { try { decoder.close(); } catch {} };
  async function begin() {
    decoder = new ImageDecoder({ data, type: `image/${facts.kind}`, preferAnimation: true });
    await decoder.tracks.ready;
    await decoder.completed;
  }
  await begin();
  const total = Math.min(facts.ends.length, decoder.tracks.selectedTrack.frameCount);
  if (total < facts.ends.length) { facts.ends.length = total; facts.length = facts.ends.at(-1); }
  const room = Math.max(1, Math.min(24, Math.floor(movingMemory / (facts.width * facts.height * 4)) - 2));
  const kept = new Map();
  const asked = new Map();
  let queue = Promise.resolve();
  let closed = false;
  let last;
  // The picture that was made last. An earlier one means starting over, so the ones before it are kept on the way.
  let made = -1;
  const broken = new Set();
  let backwards = false;

  // How far a picture lies ahead of the one shown last. The one farthest ahead, so just passed, goes first.
  const ahead = (index) => ((backwards ? (last ?? 0) - index : index - (last ?? 0)) + total) % total;
  function keep(index, image) {
    kept.set(index, image);
    while (kept.size > room) {
      const gone = [...kept.keys()].filter((other) => other !== index && other !== last).sort((a, b) => ahead(b) - ahead(a))[0] ?? [...kept.keys()].find((other) => other !== index);
      kept.get(gone).close();
      kept.delete(gone);
    }
  }

  // A broken picture shows the last good one before it.
  async function decode(index) {
    for (let from = index; ; from--) {
      if (broken.has(from) && from) continue;
      try { return (await decoder.decode({ frameIndex: from })).image; } catch (error) {
        if (!from || closed) throw error;
        // A decoder that met a mistake reads nothing more.
        broken.add(from);
        end();
        await begin();
      }
    }
  }

  function load(index) {
    if (kept.has(index)) return Promise.resolve(kept.get(index));
    if (asked.has(index)) return asked.get(index);
    // One after another: each picture often builds on the one before it.
    const work = queue.then(async () => {
      if (closed) return undefined;
      if (kept.has(index)) return kept.get(index);
      backwards = index < made && index > 0;
      if (backwards) for (let before = Math.max(0, index - room + 1); before < index && !closed; before++) if (!kept.has(before)) keep(before, await decode(before));
      const image = await decode(index);
      made = index;
      if (closed) { image.close(); return undefined; }
      keep(index, image);
      return image;
    }).finally(() => asked.delete(index));
    asked.set(index, work);
    queue = work.catch(() => {});
    return work;
  }

  return {
    ...facts, load, room,
    // The picture when it is there already.
    now(index) { last = index; return kept.get(index); },
    // Gets the next pictures ready, for playing.
    prepare(index) { for (let step = 1; step <= Math.min(3, room - 1, total - 1); step++) load((index + step) % total).catch(() => {}); },
    get held() { return kept.size * facts.width * facts.height * 4; },
    close() { closed = true; for (const image of kept.values()) image.close(); kept.clear(); end(); }
  };
}

// The opened files of a preview or an export, by key. Clips that show the same file share it, and the last one closes it.
export function createMovies(read) {
  const files = new Map();
  return (key) => {
    let shared = files.get(key);
    if (!shared) {
      shared = { users: 0, file: read(key).then((data) => openMoving(new Uint8Array(data))) };
      shared.file.catch(() => {});
      files.set(key, shared);
    }
    shared.users++;
    let current;
    let index = -1;
    let released = false;
    // The clip keeps the picture it shows, because the file lets go of pictures that others do not need.
    function take(file, next, image) {
      current?.image.close();
      current = { image: image.clone(), width: file.width, height: file.height };
      index = next;
    }
    const movie = {
      get current() { return current; },
      get held() { return shared.ready?.held ?? 0; },
      failed: false,
      // Waits for the right picture.
      async show(clip, source) {
        const file = await shared.file;
        const next = movingFrame(clip, source, file);
        const image = next !== index && await file.load(next);
        if (image && !released) take(file, next, image);
        return current;
      },
      // Whether the right picture is there now. If not, `ready` is called when it has come.
      try(clip, source, playing, ready) {
        const file = shared.ready;
        if (!file) { shared.file.then((opened) => { shared.ready = opened; ready(); }, () => { movie.failed = true; ready(); }); return false; }
        const next = movingFrame(clip, source, file);
        if (next !== index) {
          const image = file.now(next);
          if (image) take(file, next, image);
          else file.load(next).then(ready, () => { if (!movie.failed) { movie.failed = true; ready(); } });
        }
        if (playing) file.prepare(next);
        return next === index;
      },
      release() {
        released = true;
        current?.image.close();
        current = undefined;
        if (--shared.users) return;
        files.delete(key);
        shared.file.then((file) => file.close(), () => {});
      }
    };
    return movie;
  };
}
