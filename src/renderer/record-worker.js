// Turns the pictures and the sounds of a recording into pieces for the disk, all on one clock. Every file starts at the same moment and
// is exactly as long as the others: a picture that stays is repeated, a sound with a gap is filled with silence.
const now = () => performance.now();
const lateBy = 0.25;
// A picture of the screen arrives about two refreshes after it was drawn, in milliseconds. Measured against sounds of the same moment.
const screenLate = 33;
let segments = [];
let running;
let lastTick = now();
const parts = [];

// The time in the recording for a moment. Before the start and in a pause there is none.
function timeOf(wall) {
  const segment = segments.findLast(({ from }) => wall >= from);
  return !segment || wall >= (segment.until ?? Infinity) ? undefined : segment.base + (wall - segment.from) / 1000;
}
const lengthNow = (wall = now()) => { const last = segments.at(-1); return last ? last.base + (Math.min(wall, last.until ?? Infinity) - last.from) / 1000 : 0; };

// A stream counts time on a clock of its own. How far the two clocks are apart show the pieces of the last seconds that came with
// little delay. Some sources begin with a few wrong times, so a jump starts the count again.
function stationClock() {
  let recent = [];
  let shift;
  return (stamp, ready = stamp) => {
    const gap = now() - ready;
    if (shift !== undefined && Math.abs(gap - shift) > 1000) recent = [];
    recent.push(gap);
    if (recent.length > 120) recent.shift();
    shift = recent.toSorted((a, b) => a - b)[Math.floor(recent.length / 10)];
    return stamp + shift;
  };
}

function send(part, force) {
  if (!part.size || !force && part.size < 262144 && now() - part.sent < 500) return;
  const piece = new Uint8Array(part.size);
  let at = 0;
  for (const chunk of part.chunks) { piece.set(chunk, at); at += chunk.length; }
  const entries = part.kind === 'video' ? new Uint8Array(new Uint32Array(part.entries).buffer) : undefined;
  postMessage({ type: 'piece', name: part.name, piece, entries, setup: part.setup }, [piece.buffer, ...(entries ? [entries.buffer] : [])]);
  Object.assign(part, { chunks: [], entries: [], size: 0, sent: now(), setup: undefined });
}
const keep = (part, chunk) => { part.chunks.push(chunk); part.size += chunk.length; };
const fail = (error) => postMessage({ type: 'error', message: error.message });

// A graphics chip can say yes and still fail, for example when other programs use all of its coders. One picture shows it.
async function works(config) {
  let pieces = 0;
  const encoder = new VideoEncoder({ output() { pieces++; }, error() { pieces = -1; } });
  try {
    encoder.configure(config);
    const picture = new VideoFrame(new Uint8Array(config.width * config.height * 3 / 2), { format: 'I420', codedWidth: config.width, codedHeight: config.height, timestamp: 0 });
    encoder.encode(picture, { keyFrame: true });
    picture.close();
    await Promise.race([encoder.flush(), new Promise((resolve) => { setTimeout(resolve, 2500); })]);
  } catch { pieces = -1; }
  if (encoder.state !== 'closed') encoder.close();
  return pieces > 0;
}

async function coderFor(width, height, fps, bitrate) {
  // First the graphics chip, then the processor.
  for (const hardwareAcceleration of ['prefer-hardware', 'no-preference', 'prefer-software']) for (const codec of ['avc1.640034', 'avc1.4d0034', 'avc1.42e034']) {
    const config = { codec, width, height, framerate: fps, bitrate, bitrateMode: 'variable', latencyMode: 'quality', hardwareAcceleration, avc: { format: 'avc' } };
    if (await VideoEncoder.isConfigSupported(config).then(({ supported }) => supported, () => false) && await works(config)) return config;
  }
  throw new Error('This computer cannot make a video of this size.');
}

async function videoPart({ name, readable, width, height, fps, bitrate, seed }) {
  const part = { kind: 'video', name, chunks: [], entries: [], size: 0, sent: now(), slot: 0, waiting: [], keyAt: -Infinity, seen: 0, lost: 0, repeated: 0, merged: 0 };
  const config = await coderFor(width, height, fps, bitrate);
  const clock = stationClock();
  let pending;
  let canvas;
  let encoder;
  const start = () => {
    encoder = new VideoEncoder({
      output(chunk, { decoderConfig } = {}) {
        if (decoderConfig?.description && !part.told) {
          const { primaries, transfer, matrix, fullRange } = decoderConfig.colorSpace ?? {};
          const { buffer, byteOffset, byteLength } = ArrayBuffer.isView(decoderConfig.description) ? decoderConfig.description : { buffer: decoderConfig.description, byteOffset: 0, byteLength: decoderConfig.description.byteLength };
          part.told = true;
          part.setup = { data: new Uint8Array(buffer.slice(byteOffset, byteOffset + byteLength)), color: matrix ? { primaries, transfer, matrix, fullRange: fullRange === true } : undefined };
        }
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        const { slots } = part.waiting.shift();
        keep(part, data);
        part.entries.push((data.length | (chunk.type === 'key' ? 0x80000000 : 0)) >>> 0, slots);
      },
      error(error) {
        // A graphics chip that gives up in the middle ends the recording, and everything until here is kept.
        fail(new Error(`The video could not be written any more: ${error.message}`));
      }
    });
    encoder.configure(config);
  };
  start();
  // Pictures of another size, such as a window that was made bigger, are fitted into the first size.
  const fitted = (frame) => {
    const { width: w, height: h } = frame.visibleRect;
    if (w === width && h === height) return frame;
    canvas ??= new OffscreenCanvas(width, height).getContext('2d', { alpha: false });
    canvas.fillStyle = '#000';
    canvas.fillRect(0, 0, width, height);
    if (w - width < 2 && w >= width && h - height < 2 && h >= height) canvas.drawImage(frame, 0, 0);
    else { const scale = Math.min(width / w, height / h); canvas.drawImage(frame, (width - w * scale) / 2, (height - h * scale) / 2, w * scale, h * scale); }
    const made = new VideoFrame(canvas.canvas, { timestamp: frame.timestamp });
    frame.close();
    return made;
  };
  const code = (frame, slots) => {
    if (encoder.state !== 'configured') return;
    const key = part.slot - part.keyAt >= fps || part.keyAt < 0;
    if (key) part.keyAt = part.slot;
    const picture = new VideoFrame(frame, { timestamp: Math.round(part.slot * 1e6 / fps), duration: Math.round(slots * 1e6 / fps), alpha: 'discard' });
    part.waiting.push({ slots });
    encoder.encode(picture, { keyFrame: key });
    picture.close();
    part.slot += slots;
  };
  // Shows the newest picture until the place `slot`. A computer that cannot keep up gets one long picture instead of many short ones.
  part.until = (slot) => {
    if (!pending) return;
    let first = true;
    while (part.slot < slot) {
      const slots = encoder.encodeQueueSize > fps / 2 ? Math.min(slot - part.slot, Math.max(1, fps - (part.slot - part.keyAt))) : 1;
      if (slots > 1) part.merged += slots - 1;
      if (!first) part.repeated++;
      first = false;
      code(pending, slots);
    }
  };
  part.tick = () => { if (running) part.until(Math.round((lengthNow() - lateBy) * fps)); };
  const take = (frame, slot) => {
    if (slot > part.slot) part.until(slot);
    else if (pending && pending.slot === part.slot) part.lost++;
    pending?.close();
    pending = frame;
    pending.slot = part.slot;
  };
  // A window in which nothing moves sends no new picture, so the one from the preparation is the first.
  let last = seed && fitted(seed);
  part.resume = () => {
    if (!last) return;
    const frame = last;
    last = undefined;
    take(frame, Math.round(segments.at(-1).base * fps));
  };
  part.stop = async (length) => {
    part.until(Math.round(length * fps));
    if (encoder.state === 'configured') await encoder.flush();
    pending?.close();
    last?.close();
    if (encoder.state !== 'closed') encoder.close();
    send(part, true);
    return { pictures: part.slot, seen: part.seen, lost: part.lost, repeated: part.repeated, merged: part.merged, hardware: config.hardwareAcceleration === 'prefer-hardware' };
  };
  const reader = readable.getReader();
  part.first = last ? Promise.resolve() : new Promise((resolve) => { part.arrived = resolve; });
  (async () => {
    for (;;) {
      const { value: frame, done } = await reader.read();
      if (done || part.ended) { frame?.close(); break; }
      const time = timeOf(clock(frame.timestamp / 1000) - (name === 'screen' ? screenLate : 0));
      const picture = fitted(frame);
      part.arrived?.();
      if (time === undefined || !running) { last?.close(); last = picture; continue; }
      part.seen++;
      last?.close();
      last = undefined;
      take(picture, Math.round(time * fps));
    }
    if (!part.ended) postMessage({ type: 'ended', name });
  })().catch(fail);
  return part;
}

function soundPart({ name, readable, rate, channels }) {
  const part = { kind: 'audio', name, chunks: [], size: 0, sent: now(), samples: 0, level: 0, filled: 0, dropped: 0, first: Promise.resolve() };
  const clock = stationClock();
  const near = Math.round(rate * 0.015);
  let fresh = true;
  const silence = (count) => { for (let left = count; left > 0; left -= rate) keep(part, new Uint8Array(Math.min(left, rate) * channels * 2)); part.samples += count; };
  // `from` to `until` of a block belong at the sample `target`.
  const write = (planes, from, until, target) => {
    const apart = target - part.samples;
    let step = false;
    if (fresh || Math.abs(apart) > near) {
      if (apart > 0) { silence(apart); part.filled += apart; }
      else if (apart < 0) { from = Math.min(until, from - apart); part.dropped -= apart; }
      step = apart !== 0;
    }
    fresh = false;
    const count = until - from;
    if (count <= 0) return;
    const data = new Int16Array(count * channels);
    for (let channel = 0; channel < channels; channel++) for (let index = 0; index < count; index++) {
      // A step in the sound gets a soft edge, so nobody hears a click.
      const value = planes[channel][from + index] * (step && index < 96 ? index / 96 : 1);
      data[index * channels + channel] = Math.max(-1, Math.min(1, value)) * 32767;
      part.level = Math.max(part.level, Math.abs(value));
    }
    keep(part, new Uint8Array(data.buffer));
    part.samples += count;
  };
  part.tick = () => {
    const due = Math.round((lengthNow() - 1.5) * rate) - part.samples;
    if (running && due > 0) { silence(due); part.filled += due; }
  };
  part.resume = () => { fresh = true; };
  part.stop = async (length) => {
    const total = Math.round(length * rate);
    if (part.samples < total) silence(total - part.samples);
    send(part, true);
    return { seconds: part.samples / rate, filled: part.filled / rate, dropped: part.dropped / rate };
  };
  const reader = readable.getReader();
  (async () => {
    for (;;) {
      const { value: block, done } = await reader.read();
      if (done || part.ended) { block?.close(); break; }
      const count = block.numberOfFrames;
      const length = count / block.sampleRate * 1000;
      const from = clock(block.timestamp / 1000, block.timestamp / 1000 + length);
      const planes = Array.from({ length: channels }, (_, index) => {
        const plane = new Float32Array(count);
        block.copyTo(plane, { planeIndex: Math.min(index, block.numberOfChannels - 1), format: 'f32-planar' });
        return plane;
      });
      block.close();
      // Only what lies inside the recording, to the sample.
      for (const segment of part.closing ?? segments) {
        const a = Math.max(0, Math.ceil((segment.from - from) / length * count));
        const b = Math.min(count, Math.floor(((segment.until ?? Infinity) - from) / length * count));
        if (b > a) write(planes, a, b, Math.round((segment.base + (from - segment.from) / 1000) * rate) + a);
      }
    }
    if (!part.ended) postMessage({ type: 'ended', name });
  })().catch(fail);
  return part;
}

function tick() {
  const wall = now();
  // The computer slept: that time is a pause.
  if (running && wall - lastTick > 4000) {
    segments.at(-1).until = lastTick;
    segments.push({ from: wall, base: lengthNow(lastTick) });
  }
  lastTick = wall;
  for (const part of parts) { part.tick(); send(part); }
  if (running) postMessage({ type: 'time', time: lengthNow(), level: parts.find(({ name }) => name === 'microphone')?.level });
  for (const part of parts) part.level = 0;
}

const orders = {
  async add(order) { const part = await (order.kind === 'video' ? videoPart : soundPart)(order); parts.push(part); await part.first; postMessage({ type: 'added', name: order.name }); },
  start() { segments.push({ from: now(), base: 0 }); running = true; for (const part of parts) part.resume(); setInterval(tick, 100); lastTick = now(); },
  pause() { if (!running) return; segments.at(-1).until = now(); running = false; },
  resume() { if (running) return; const base = lengthNow(); segments.push({ from: now(), base }); running = true; for (const part of parts) part.resume(); },
  async stop() {
    if (running) segments.at(-1).until = now();
    // What was seen and heard before the end is still on its way.
    await new Promise((resolve) => { setTimeout(resolve, 300); });
    running = false;
    const length = lengthNow();
    const report = {};
    for (const part of parts) { part.ended = true; part.closing = []; report[part.name] = await part.stop(length); }
    postMessage({ type: 'stopped', length, report });
  }
};
let order = Promise.resolve();
onmessage = ({ data }) => {
  // The moment counts when the button was pressed, so nothing waits for the pieces before it.
  if (data.type === 'pause' || data.type === 'resume' || data.type === 'start') { orders[data.type](); return; }
  order = order.then(() => orders[data.type](data)).catch(fail);
};
