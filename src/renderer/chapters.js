// Named markers are the chapters of a video. YouTube reads them from the description: at least three lines, the first one at
// 0:00, and ten seconds or more for each.
const stamp = (seconds) => {
  const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(String);
  return `${hours === '0' ? minutes : `${hours}:${minutes.padStart(2, '0')}`}:${rest.padStart(2, '0')}`;
};

// `from` and `to` are the part of the timeline that becomes the video.
export function chaptersOf(markers, to, from = 0) {
  const named = markers.filter(({ beat, name, time }) => !beat && name && time < to);
  const list = named.filter(({ time }) => time >= from).map(({ time, name }) => ({ time: Math.floor(time - from + 0.001), name }));
  const total = to - from;
  // The first chapter starts with the video. A part of a video starts inside the chapter that is running there.
  const running = named.filter(({ time }) => time < from).at(-1);
  if (running && list[0]?.time !== 0) list.unshift({ time: 0, name: running.name });
  if (list.length && list[0].time > 0) {
    if (list[0].time < 10) list[0].time = 0;
    else list.unshift({ time: 0, name: list.some(({ name }) => /[\u0600-\u06ff]/.test(name)) ? 'المقدمة' : 'Intro' });
  }
  const problems = [];
  const short = list.find(({ time }, index) => (list[index + 1]?.time ?? Math.floor(total)) - time < 10);
  if (list.length && list.length < 3) problems.push('YouTube needs at least three chapters.');
  if (short) problems.push(`“${short.name}” is shorter than 10 seconds, which YouTube does not take.`);
  return { list, text: list.map(({ time, name }) => `${stamp(time)} ${name}`).join('\n'), problems };
}
