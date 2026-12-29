// The sound under the playhead while it is moved by hand: short pieces, always from the newest place. Players of whole files need
// too long to jump, so the pieces come from small decoded blocks of the file.
import { audioGain, sourceAt, speedAt } from './project-model.js';
import { valueNow } from './keyframes.js';
import { createSides, isPlain, sideMatrix } from './sound-sides.js';
import { soundVariant } from './voice-effects.js';

export const blockLength = 10;
export const blockRate = 24000;
const pieceLength = 0.1;
const edge = 0.012;
const mostBlocks = 40;

// `out(clip)` gives the context and the row that a clip plays into. `read(id, variant, number)` reads a block: left and right in turn, 16 bits each.
export function createScrubber({ out, read, awake }) {
  const blocks = new Map();
  let entries = [];
  let wish;
  let busy = false;
  let sounding = 0;

  function block(clip, number) {
    const variant = soundVariant(clip);
    const key = `${clip.assetId} ${variant} ${number}`;
    if (!blocks.has(key)) blocks.set(key, read(clip.assetId, variant, number).then((data) => new Int16Array(data.buffer, data.byteOffset, data.byteLength >> 1)).catch(() => { blocks.delete(key); }));
    const found = blocks.get(key);
    // The oldest ones go first.
    blocks.delete(key);
    blocks.set(key, found);
    if (blocks.size > mostBlocks) blocks.delete(blocks.keys().next().value);
    return found;
  }

  function play(entry, time, samples, number) {
    const { clip } = entry;
    const source = sourceAt(entry, time);
    const speed = speedAt(clip, source);
    const from = Math.round((source - number * blockLength) * blockRate);
    const count = Math.min((samples.length >> 1) - from, Math.ceil(pieceLength * speed * blockRate));
    const level = valueNow(clip, 'volume', source) * audioGain(clip, time - entry.start);
    if (count < blockRate * edge * 2 || level <= 0) return;
    const { context, target } = out(clip);
    const buffer = context.createBuffer(2, count, blockRate);
    for (const side of [0, 1]) { const channel = buffer.getChannelData(side); for (let index = 0; index < count; index++) channel[index] = samples[(from + index) * 2 + side] / 32768; }
    const node = new AudioBufferSourceNode(context, { buffer, playbackRate: speed });
    const gain = new GainNode(context, { gain: 0 });
    const matrix = sideMatrix(clip);
    if (isPlain(matrix)) node.connect(gain); else { const sides = createSides(context, matrix); node.connect(sides.input); sides.output.connect(gain); }
    gain.connect(target);
    const start = context.currentTime + 0.004;
    const end = start + count / blockRate / speed;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + edge);
    gain.gain.setValueAtTime(level, end - edge);
    gain.gain.linearRampToValueAtTime(0, end);
    node.addEventListener('ended', () => gain.disconnect());
    node.start(start);
  }

  async function run() {
    busy = true;
    try {
      while (wish !== undefined) {
        const time = wish;
        wish = undefined;
        const here = entries.filter(({ clip, start, end }) => !clip.muted && time >= start && time < end);
        const parts = await Promise.all(here.map(async (entry) => { const number = Math.floor(Math.max(0, sourceAt(entry, time)) / blockLength); return [entry, await block(entry.clip, number), number]; }));
        if (!awake()) return;
        for (const [entry, samples, number] of parts) if (samples && entries.includes(entry)) play(entry, time, samples, number);
        if (!parts.length) continue;
        sounding = performance.now() + pieceLength * 1000;
        // The next piece starts while this one fades out.
        await new Promise((resolve) => setTimeout(resolve, (pieceLength - edge) * 1000));
      }
    } finally { busy = false; wish = undefined; }
  }

  return {
    setTimeline(next) { entries = next; },
    get sounding() { return busy || performance.now() < sounding; },
    play(time) { wish = time; if (!busy) run(); }
  };
}
