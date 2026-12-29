const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { prepareSpeechAudio, run } = require('./media.cjs');
const { roundTime } = require('../renderer/project-model.js');

const directory = process.resourcesPath && __dirname.includes('app.asar')
  ? path.join(process.resourcesPath, 'whisper')
  : path.join(__dirname, '../../vendor/whisper');
const executable = path.join(directory, 'whisper-cli.exe');
const detector = path.join(directory, 'ggml-silero-v5.1.2.bin');
const languages = new Set(['auto', 'ar', 'de', 'en']);
const segmentWords = new Intl.Segmenter(undefined, { granularity: 'word' });
// The exact mode reads the times of words from where the network listens while it writes them. For each model: its name in that
// mode, and how many seconds its answers come late.
const exactModes = { 'ggml-large-v3-q5_0.bin': ['large.v3', 0.05], 'ggml-large-v3-turbo-q5_0.bin': ['large.v3.turbo', 0.13] };
const spoken = (token) => typeof token?.text === 'string' && !/^\[_.*\]$/.test(token.text);

// When each token of a recording is said. The exact mode knows where a token starts. It lasts until the next one starts, or until
// the speech stops. Without that mode the rougher times of the engine have to do.
function tokenTimes(tokens, clock, late = 0) {
  const list = tokens.filter(spoken);
  const times = new Map();
  if (list.filter(({ t_dtw: at }) => at >= 0).length < list.length * 0.9) return times;
  let previous = 0;
  const starts = list.map(({ t_dtw: at }) => {
    if (!(at >= 0)) return previous;
    previous = Math.max(previous, clock.within(at / 100, late));
    return previous;
  });
  for (const [index, token] of list.entries()) {
    const start = clock(starts[index]);
    const stop = clock.until(starts[index]);
    const next = index + 1 < list.length ? clock(starts[index + 1]) : Infinity;
    times.set(token, { start, end: Math.max(start + 0.02, Math.min(next, stop)) });
  }
  return times;
}

function timedWords(tokens, cue, timelineTime, times = new Map()) {
  if (!Array.isArray(tokens)) return [];
  const spans = [];
  let text = '';
  let space = false;
  for (const token of tokens) {
    if (!spoken(token)) continue;
    let from;
    let to;
    for (const character of token.text) {
      if (/\s/u.test(character)) { space = Boolean(text); continue; }
      if (space) text += ' ';
      space = false;
      from ??= text.length;
      text += character;
      to = text.length;
    }
    const { start, end } = times.get(token) ?? { start: timelineTime(token.offsets?.from / 1000), end: timelineTime(token.offsets?.to / 1000) };
    if (from !== undefined && Number.isFinite(start) && Number.isFinite(end) && end > start) spans.push({ from, to, start, end });
  }
  if (text !== cue.text) return [];
  let previousEnd = cue.start;
  const words = [];
  for (const { segment, index, isWordLike } of segmentWords.segment(text)) {
    if (!isWordLike) continue;
    const to = index + segment.length;
    const covered = spans.filter((span) => span.from < to && span.to > index);
    if (!covered.length) continue;
    const start = Math.max(previousEnd, Math.min(...covered.map((span) => span.start)));
    const end = Math.min(cue.end, Math.max(...covered.map((span) => span.end)));
    if (roundTime(end - cue.start) <= roundTime(start - cue.start)) continue;
    words.push({ from: index, to, start: roundTime(start - cue.start), end: roundTime(end - cue.start) });
    previousEnd = end;
  }
  return words;
}

function whisperDiagnostics(advance) {
  let pending = '';
  let compressed = false;
  const regions = [];
  function read(chunk) {
    const lines = (pending + chunk).split(/[\r\n]+/);
    pending = lines.pop();
    for (const line of lines) {
      const progress = /progress\s*=\s*(\d{1,3})\s*%/.exec(line);
      if (progress) advance(Math.min(1, Number(progress[1]) / 100));
      const region = /vad_segment_info: orig_start: ([\d.]+), orig_end: ([\d.]+), vad_start: ([\d.]+), vad_end: ([\d.]+)/.exec(line);
      if (region) {
        const [start, end, speechStart, speechEnd] = region.slice(1).map(Number);
        regions.push({ start, end, speechStart, speechEnd });
      }
      if (line.includes('Reduced audio from')) compressed = true;
    }
  }
  function timelineClock() {
    read('\n');
    if (!regions.length) return Object.assign(compressed ? () => NaN : (time) => time, { within: (time, late) => Math.max(0, time - late), until: () => Infinity });
    // whisper.cpp maps segment timestamps back to the input, while full JSON tokens
    // use its compact speech stream. The diagnostics contain both clocks.
    const points = regions.flatMap(({ start, end, speechStart, speechEnd }, i) => {
      const next = regions[i + 1];
      const section = [[speechStart, start], [speechEnd, end]];
      if (next) section.push([Math.max(speechEnd, roundTime(next.speechStart - 0.1)), end]);
      return section;
    });
    // The piece of speech around a moment of the compact stream.
    const around = (time) => regions.findLast(({ speechStart }) => time >= speechStart - 0.05) ?? regions[0];
    const clock = (time) => {
      if (!Number.isFinite(time)) return NaN;
      let low = 0;
      let high = points.length;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (points[middle][0] < time) low = middle + 1;
        else high = middle;
      }
      const [after, end] = points[low] ?? points.at(-1);
      const [before, start] = points[low - 1] ?? points[0];
      return after === before ? end : start + (time - before) * (end - start) / (after - before);
    };
    return Object.assign(clock, {
      // A moment that is known a little late, but not before its piece of speech starts.
      within: (time, late) => { const { speechStart, speechEnd } = around(time); return Math.min(speechEnd, Math.max(speechStart, time - late)); },
      until: (time) => around(time).end
    });
  }
  return { read, timelineClock };
}

// A caption from its first word to its last. The engine itself is less sure where a line starts and ends than where its words are.
function exactCue(cue, tokens, timelineTime, times, duration = Infinity) {
  const said = (tokens ?? []).flatMap((token) => /[\p{L}\p{N}]/u.test(token.text) && times.get(token) || []);
  const [start, end] = said.length ? [Math.max(0, said[0].start - 0.04), Math.min(duration, said.at(-1).end)] : [cue.start, cue.end];
  const exact = end - start >= 0.05 ? { ...cue, start: roundTime(start), end: roundTime(end) } : cue;
  const words = timedWords(tokens, exact, timelineTime, times);
  return words.length ? { ...exact, words } : exact;
}

// A few words in the style of a finished text, so that sentences come with capital letters and full stops. Arabic gets none,
// because written Arabic could pull a spoken dialect toward it.
const hints = { en: 'Hello, and welcome. How are you today? Let\'s begin: first, we talk about it.', de: 'Hallo und herzlich willkommen! Wie geht es dir heute? Fangen wir an: Zuerst reden wir darüber.' };
// The language that the engine names, unless it is only a guess.
function namedLanguage(report) {
  const [, name, sure] = /auto-detected language: ([a-z]{2,3}) \(p = ([\d.]+)\)/.exec(report) ?? [];
  return Number(sure) >= 0.6 ? name : undefined;
}

// The answer is what was said, and in which language as far as that is known.
// With `english` the engine writes down in English what was said in any language. Only the large model has learned that.
async function generate({ project, assets, language, model, signal, advance, english = false }) {
  if (!languages.has(language)) throw new Error('Choose a supported caption language.');
  try {
    await Promise.all([fs.access(executable), fs.access(model), fs.access(detector)]);
  } catch {
    throw new Error('A part of the speech engine is missing. Install Cutroom again.');
  }
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-captions-'));
  try {
    const duration = await prepareSpeechAudio({ ...project, assets, staging, signal,
      advance: (part) => advance({ fraction: part * 0.18, phase: 'audio' }) });
    advance({ fraction: 0.18, phase: 'speech' });
    const threads = String(Math.min(8, os.availableParallelism()));
    const [mode, late] = exactModes[path.basename(model)] ?? [];
    const speech = ['--vad', '-vm', detector, '-vsd', '300', '-vp', '100'];
    let spoken = language;
    if (language === 'auto') {
      let report = '';
      await run(executable, ['-m', model, '-f', 'timeline.wav', '-l', 'auto', '-dl', '-ng', '-t', threads, ...speech], { cwd: staging, signal, onOutput: () => {}, onDiagnostic: (data) => { report = (report + data).slice(-20000); } })
        .catch((error) => { if (signal.aborted) throw error; });
      spoken = namedLanguage(report) ?? 'auto';
    }
    let diagnostics;
    const transcribe = async (more) => {
      diagnostics = whisperDiagnostics((part) => advance({ fraction: 0.18 + part * 0.8, phase: 'speech' }));
      await run(executable, ['-m', model, '-f', 'timeline.wav', '-l', spoken, '-ng', '-t', threads,
        ...speech, ...(english ? ['-tr'] : hints[spoken] ? ['--prompt', hints[spoken]] : []), '-ml', '70', '-sow', '-pp', '-ojf', ...more, '-of', 'captions'], {
        cwd: staging, signal, onOutput: () => {},
        onDiagnostic: diagnostics.read
      });
    };
    try {
      // The words matter more than their exact times, so a recording that the exact mode cannot take is heard without it.
      if (mode) await transcribe(['-dtw', mode, '-nfa']).catch((error) => { if (signal.aborted) throw error; return transcribe([]); });
      else await transcribe([]);
    } catch (error) {
      if (signal.aborted) throw error;
      if ([0xc0000135, 0xc0000139].includes(error.exitCode >>> 0)) {
        throw new Error('The speech engine could not load the Microsoft Visual C++ x64 runtime.');
      }
      throw new Error('The local speech engine could not transcribe this timeline.');
    }
    const result = JSON.parse(await fs.readFile(path.join(staging, 'captions.json'), 'utf8'));
    const timelineTime = diagnostics.timelineClock();
    const times = tokenTimes((result.transcription ?? []).flatMap(({ tokens }) => tokens ?? []), timelineTime, late);
    const captions = [];
    for (const segment of result.transcription ?? []) {
      const start = Math.max(0, Number(segment.offsets?.from) / 1000);
      const end = Math.min(duration, Number(segment.offsets?.to) / 1000);
      const text = typeof segment.text === 'string' ? segment.text.replace(/\s+/g, ' ').trim() : '';
      if (!text || text === '[BLANK_AUDIO]' || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
      const cue = { id: randomUUID(), start, end, text };
      captions.push(exactCue(cue, segment.tokens, timelineTime, times, duration));
    }
    captions.sort((a, b) => a.start - b.start);
    advance({ fraction: 1, phase: 'speech' });
    return { captions, language: languages.has(spoken) ? spoken : 'auto' };
  } finally {
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { exactCue, exactModes, generate, languages, namedLanguage, timedWords, tokenTimes, whisperDiagnostics };
