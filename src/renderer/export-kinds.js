// Every kind of file that an export can make. The window, the main process and the AI read the same list.
// `flavors` are steps of a professional format, `folder` marks what becomes several files in a folder of its own.
export const exportKinds = Object.freeze({
  mp4: { name: 'MP4 video', ending: 'mp4', button: 'MP4' },
  hevc: { name: 'MP4 video', ending: 'mp4', button: 'MP4' },
  av1: { name: 'MP4 video', ending: 'mp4', button: 'MP4' },
  review: { name: 'MP4 video', ending: 'mp4', button: 'review copy' },
  gif: { name: 'Animated GIF', ending: 'gif', button: 'GIF' },
  wav: { name: 'WAV sound', ending: 'wav', button: 'WAV', sound: true },
  mp3: { name: 'MP3 sound', ending: 'mp3', button: 'MP3', sound: true },
  parts: { name: 'Separate sounds', folder: 'sounds', button: 'sounds', sound: true },
  prores: { name: 'ProRes video', ending: 'mov', button: 'MOV', usual: '422', raw: true,
    flavors: { proxy: 'Proxy, smallest', lt: 'LT, small', 422: '422, usual', hq: '422 HQ, finest', 4444: '4444, for color work' } },
  dnxhr: { name: 'DNxHR video', ending: 'mov', button: 'MOV', usual: 'sq', raw: true,
    flavors: { lb: 'LB, smallest', sq: 'SQ, usual', hq: 'HQ, finest' } },
  clear: { name: 'See-through video', ending: 'mov', button: 'see-through video', usual: 'prores', raw: true,
    flavors: { prores: 'ProRes 4444 (MOV)', webm: 'WebM, small (VP9)', png: 'PNG pictures in a folder' } },
  fcpxml: { name: 'Timeline for Final Cut and Resolve', folder: 'timeline', button: 'timeline', handover: true },
  xmeml: { name: 'Timeline for Premiere and Resolve', folder: 'timeline', button: 'timeline', handover: true },
  edl: { name: 'Cut list (EDL)', folder: 'timeline', button: 'cut list', handover: true }
});

export const kindOf = (format) => Object.hasOwn(exportKinds, format ?? '') ? format : 'mp4';
export function flavorOf(format, flavor) {
  const { flavors, usual } = exportKinds[format] ?? {};
  return flavors && (Object.hasOwn(flavors, flavor ?? '') ? String(flavor) : usual);
}
// The ending of the file, or the word behind the name of the folder.
export function endingOf(format, flavor) {
  const { ending, folder } = exportKinds[format];
  if (format !== 'clear') return { ending, folder };
  return { webm: { ending: 'webm' }, png: { folder: 'pictures' } }[flavorOf(format, flavor)] ?? { ending };
}
// What can be done with the captions of a file, the usual way first.
export function captionWays(format, flavor) {
  const { sound, handover } = exportKinds[format];
  if (sound || handover) return [];
  if (format === 'gif') return ['burn', 'none'];
  return format === 'clear' && flavorOf(format, flavor) !== 'prores' ? ['burn', 'files', 'none'] : ['burn', 'track', 'files', 'none'];
}

// Bits for each point of each picture. ProRes and DNxHR hold the same quality whatever is in the picture, so their size is known.
const density = { prores: { proxy: 0.73, lt: 1.64, 422: 2.36, hq: 3.54, 4444: 5.3 }, dnxhr: { lb: 0.72, sq: 2.33, hq: 3.54 }, clear: { prores: 3, webm: 0.12, png: 4 } };
export function rawBytes({ format, flavor, width, height, fps, seconds }) {
  return seconds * (width * height * fps * density[format][flavorOf(format, flavor)] + 48000 * 24 * 2) / 8;
}
