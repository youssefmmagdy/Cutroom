// Captions that stay words: a track inside the video that can be switched on and off, or SRT and VTT files beside it.
const fs = require('node:fs/promises');
const path = require('node:path');
const { base, ffmpeg, run } = require('./media.cjs');
const { srt } = require('./subtitles.cjs');
const { arabicShare, languageNames } = require('../renderer/caption-second.js');

// The codes that video files want.
const longCodes = { en: 'eng', ar: 'ara', fr: 'fra', de: 'deu', es: 'spa', it: 'ita', pt: 'por', tr: 'tur', ru: 'rus', hi: 'hin', zh: 'zho', ja: 'jpn', ko: 'kor', nl: 'nld', pl: 'pol', id: 'ind' };
const common = { en: 'the and you is to of this that it for', de: 'der die das und ist nicht ich du ein mit', fr: 'le la les et est je vous un une pas', es: 'el los que y es en un una por no', it: 'il che di e un una per non sono', pt: 'o que e um uma para com não os', tr: 've bir bu için çok ne ile da', nl: 'de het een en is niet ik je van' };
const sorted = Object.entries(common).map(([code, words]) => [code, new Set(words.split(' '))]);

// The language of a text, or nothing when it is not clear.
function languageOf(text) {
  if (arabicShare(text) > 0.5) return 'ar';
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const [best, next] = sorted.map(([code, known]) => ({ code, count: words.filter((word) => known.has(word)).length })).sort((a, b) => b.count - a.count);
  return best.count > next.count ? best.code : undefined;
}

// One list of captions for each language, from the moment where the file starts. Nothing when there are none.
function captionSets({ captions, captionLanguage, captionSecond }, { from, length }) {
  const inside = captions.filter((cue) => !cue.off && cue.end > from + 0.0005 && cue.start < from + length - 0.0005)
    .map(({ start, end, text, second }) => ({ start: Math.max(0, start - from), end: Math.min(length, end - from), text, second }));
  const make = (cues, chosen, fallback) => {
    const code = arabicShare(cues.map(({ text }) => text).join(' ')) > 0.5 ? 'ar' : chosen && chosen !== 'auto' && chosen !== 'ar' ? chosen : languageOf(cues.map(({ text }) => text).join(' ')) ?? fallback;
    return { cues, code, long: longCodes[code] ?? 'und', name: languageNames[code] ?? 'Captions' };
  };
  const seconds = inside.filter(({ second }) => second).map((cue) => ({ ...cue, text: cue.second, second: undefined }));
  const first = inside.map((cue) => ({ ...cue, second: undefined }));
  return [...(first.length ? [make(first, captionLanguage)] : []), ...(seconds.length ? [make(seconds, captionSecond, 'second')] : [])];
}

const asSrt = ({ cues }, length) => srt(cues, length);
const asVtt = (set, length) => `WEBVTT\n\n${asSrt(set, length).slice(1).replace(/^(\d\d:\d\d:\d\d),(\d{3}) --> (\d\d:\d\d:\d\d),(\d{3})$/gm, '$1.$2 --> $3.$4').split('\n')
  .map((line) => line.includes(' --> ') ? line : line.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('\n')}`;

// Puts the captions into a finished file as tracks. Picture and sound are copied as they are. FFmpeg reads the words from VTT,
// because in SRT it takes everything between < and > for a sign of its own.
async function addTracks({ file, output, sets, length, staging, signal }) {
  const files = await Promise.all(sets.map(async (set, index) => { const text = path.join(staging, `track-${index}.vtt`); await fs.writeFile(text, asVtt(set, length)); return text; }));
  await run(ffmpeg, [...base, '-i', file, ...files.flatMap((text) => ['-i', text]), '-map', '0', ...files.flatMap((_, index) => ['-map', String(index + 1)]), '-c', 'copy', '-c:s', 'mov_text',
    ...sets.flatMap(({ long, name }, index) => [`-metadata:s:s:${index}`, `language=${long}`, `-metadata:s:s:${index}`, `handler_name=${name}`, `-disposition:s:${index}`, index ? '0' : 'default']),
    '-movflags', /\.mov$/i.test(output) ? '+faststart+write_colr' : '+faststart', output], { signal });
}

const there = (file) => fs.access(file).then(() => true, () => false);
// Writes the captions beside `file`. Files that carry its name already are only replaced together with it.
async function writeBeside({ file, sets, length, replace }) {
  const stem = file.slice(0, file.length - path.extname(file).length);
  const written = [];
  for (const set of sets) for (const [ending, make] of [['srt', asSrt], ['vtt', asVtt]]) {
    const name = `${stem}${set.code && sets.length > 1 ? `.${set.code}` : ''}`;
    let target = `${name}.${ending}`;
    for (let turn = 2; !replace && await there(target); turn++) target = `${name} ${turn}.${ending}`;
    await fs.writeFile(target, make(set, length));
    written.push(target);
  }
  return written;
}

module.exports = { addTracks, asSrt, asVtt, captionSets, languageOf, writeBeside };
