function timecode(units, rate, separator, digits) {
  const seconds = Math.floor(units / rate);
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
  return clock + separator + String(units % rate).padStart(digits, '0');
}

function range(captions, start, end) {
  return captions.filter((cue) => cue.end > start && cue.start < end)
    .map((cue) => ({ ...cue, start: Math.max(0, cue.start - start), end: Math.min(end, cue.end) - start }));
}

function srt(captions, duration) {
  return '\ufeff' + range(captions, 0, duration).map((cue, index) => {
    const from = timecode(Math.floor(cue.start * 1000), 1000, ',', 3);
    const to = timecode(Math.ceil(cue.end * 1000), 1000, ',', 3);
    const text = cue.text.replace(/\r\n?/g, '\n').split('\n').filter((line) => line.trim()).join('\n');
    return `${index + 1}\n${from} --> ${to}\n${text}\n`;
  }).join('\n');
}

module.exports = { srt };
