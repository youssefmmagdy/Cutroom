const { subtitleText } = require('../renderer/caption-second.js');

function timecode(units, rate, separator, digits) {
  const seconds = Math.floor(units / rate);
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
  return clock + separator + String(units % rate).padStart(digits, '0');
}

function range(captions, start, end) {
  return captions.filter((cue) => !cue.off && cue.end > start && cue.start < end)
    .map((cue) => ({ ...cue, start: Math.max(0, cue.start - start), end: Math.min(end, cue.end) - start }));
}

// `show` is "first", "second" or "both" languages, with the translation where the look of the caption has it.
function srt(captions, duration, show = 'both', look) {
  return '\ufeff' + range(captions, 0, duration).map((cue, index) => {
    const from = timecode(Math.floor(cue.start * 1000), 1000, ',', 3);
    const to = timecode(Math.ceil(cue.end * 1000), 1000, ',', 3);
    const text = subtitleText(cue, show, (cue.appearance ?? look)?.second?.place === 'above').replace(/\r\n?/g, '\n').split('\n').filter((line) => line.trim()).join('\n');
    return `${index + 1}\n${from} --> ${to}\n${text}\n`;
  }).join('\n');
}

// The text of a file, whichever way it was saved. Many older Arabic files are not UTF-8.
function decode(data) {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(data); } catch {}
  // Arabic letters sit where Western files have accents. A file with many of them in a row is Arabic.
  const arabic = new TextDecoder('windows-1256').decode(data);
  return /[\u0621-\u064a]{3}/.test(arabic) ? arabic : new TextDecoder('windows-1252').decode(data);
}

const signs = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '\u200e', rlm: '\u200f' };
const plain = (text) => text.replace(/\{\\[^}]*\}/g, '').replace(/<\/?[a-z][^>]*>|<\d[\d:.]*>/gi, '')
  .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (whole, code, hex, name) => {
    const point = code ? Number(code) : hex ? parseInt(hex, 16) : 0;
    return name ? signs[name.toLowerCase()] ?? whole : point > 0 && point < 0x110000 ? String.fromCodePoint(point) : whole;
  }).split('\n').map((line) => line.trim()).filter(Boolean).join('\n');

// Reads the captions of an SRT or VTT file: [{ start, end, text }], in order.
function parse(text) {
  const time = String.raw`(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?`;
  const line = new RegExp(`^\\s*${time}\\s*--+>\\s*${time}(?:\\s.*)?$`);
  const seconds = ([hours = 0, minutes, whole, part = '0']) => Number(hours) * 3600 + Number(minutes) * 60 + Number(whole) + Number(`0.${part}`);
  const lines = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n');
  const cues = [];
  for (let index = 0; index < lines.length; index++) {
    const found = line.exec(lines[index]);
    if (!found) continue;
    const words = [];
    // The text goes on to the next empty line. Some files leave that line out, so a new time also ends it.
    while (index + 1 < lines.length && lines[index + 1].trim() && !line.test(lines[index + 1])) words.push(lines[++index]);
    if (line.test(lines[index + 1] ?? '') && /^\d+$/.test(words.at(-1)?.trim() ?? '') && words.length > 1) words.pop();
    const [start, end] = [seconds(found.slice(1, 5)), seconds(found.slice(5, 9))];
    const said = plain(words.join('\n')).slice(0, 1000).trim();
    if (said && end > start) cues.push({ start, end, text: said });
  }
  return cues.sort((a, b) => a.start - b.start);
}

module.exports = { decode, parse, srt };
