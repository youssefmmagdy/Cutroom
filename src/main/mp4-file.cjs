// Writes an MP4 file while it is being recorded: first the pictures, one after the other, and at the end the list that says where each
// one lies. The list is short, so finishing takes no time and no second copy of a long recording.
const bytes = (...values) => Buffer.from(values);
const u16 = (value) => { const part = Buffer.alloc(2); part.writeUInt16BE(value); return part; };
const u32 = (value) => { const part = Buffer.alloc(4); part.writeUInt32BE(value >>> 0); return part; };
const u64 = (value) => { const part = Buffer.alloc(8); part.writeBigUInt64BE(BigInt(value)); return part; };
const box = (name, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(name, 'latin1'), body]); };
const full = (name, version, flags, ...parts) => box(name, u32(version << 24 | flags), ...parts);
const list = (values) => Buffer.concat([u32(values.length), ...values]);
const matrix = Buffer.concat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));
// The numbers of the colour names, as the standard counts them.
const colors = { bt709: 1, bt470bg: 5, smpte170m: 6, 'iec61966-2-1': 13, bt2020: 9, 'bt2020-ncl': 9 };

const head = Buffer.concat([box('ftyp', Buffer.from('isom'), u32(512), Buffer.from('isomiso2avc1mp41')), u32(1), Buffer.from('mdat'), u64(16)]);
const mdatAt = head.length - 16;
// The length of the pictures, written over the one in the head at the end.
const mdatLength = (length) => ({ at: mdatAt + 8, data: u64(length + 16) });

// One entry of the side list: how long the picture is in bytes, whether it is a key picture, and for how many pictures it stays.
const entrySize = 8;
function readEntries(data, limit = Infinity) {
  const samples = [];
  for (let at = 0, total = 0; at + entrySize <= data.length; at += entrySize) {
    const word = data.readUInt32LE(at);
    const [size, key, slots] = [word & 0x7fffffff, word >>> 31 === 1, data.readUInt32LE(at + 4)];
    if (!size || !slots || total + size > limit) break;
    total += size;
    samples.push({ size, key, slots });
  }
  return samples;
}

function movie({ samples, width, height, fps, setup, color }) {
  const tick = 1000;
  const scale = fps * tick;
  const length = samples.reduce((sum, { slots }) => sum + slots, 0) * tick;
  const runs = [];
  for (const { slots } of samples) if (runs.at(-1)?.slots === slots) runs.at(-1).count++; else runs.push({ slots, count: 1 });
  const chunks = [];
  let at = head.length;
  for (const [index, { size }] of samples.entries()) {
    if (index % fps === 0) chunks.push(u64(at));
    at += size;
  }
  const last = samples.length % fps;
  const groups = [...(samples.length >= fps ? [[1, fps]] : []), ...(last ? [[chunks.length, last]] : [])];
  const shown = color && [color.primaries, color.transfer, color.matrix].map((name) => colors[name] ?? 1);
  const entry = box('avc1', Buffer.alloc(6), u16(1), Buffer.alloc(16), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), Buffer.alloc(32), u16(24), u16(0xffff),
    box('avcC', setup), ...(shown ? [box('colr', Buffer.from('nclx'), ...shown.map(u16), bytes(color.fullRange ? 0x80 : 0))] : []), box('pasp', u32(1), u32(1)));
  return box('moov',
    full('mvhd', 1, 0, u64(0), u64(0), u32(scale), u64(length), u32(0x10000), u16(0x100), Buffer.alloc(10), matrix, Buffer.alloc(24), u32(2)),
    box('trak',
      full('tkhd', 1, 3, u64(0), u64(0), u32(1), u32(0), u64(length), Buffer.alloc(8), u16(0), u16(0), u16(0), u16(0), matrix, u32(width * 65536), u32(height * 65536)),
      box('mdia',
        full('mdhd', 1, 0, u64(0), u64(0), u32(scale), u64(length), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, u32(0), Buffer.from('vide'), Buffer.alloc(12), Buffer.from('Video\0')),
        box('minf',
          full('vmhd', 0, 1, Buffer.alloc(8)),
          box('dinf', full('dref', 0, 0, list([full('url ', 0, 1)]))),
          box('stbl',
            full('stsd', 0, 0, list([entry])),
            full('stts', 0, 0, list(runs.map(({ count, slots }) => Buffer.concat([u32(count), u32(slots * tick)])))),
            full('stss', 0, 0, list(samples.flatMap(({ key }, index) => key ? [u32(index + 1)] : []))),
            full('stsc', 0, 0, list(groups.map(([first, count]) => Buffer.concat([u32(first), u32(count), u32(1)])))),
            full('stsz', 0, 0, u32(0), list(samples.map(({ size }) => u32(size)))),
            full('co64', 0, 0, list(chunks)))))));
}

module.exports = { head, mdatLength, movie, readEntries };
