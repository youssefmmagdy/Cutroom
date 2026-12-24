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
const model = path.join(directory, 'ggml-large-v3-q5_0.bin');
const detector = path.join(directory, 'ggml-silero-v5.1.2.bin');
const languages = new Set(['auto', 'ar', 'de', 'en']);
const segmentWords = new Intl.Segmenter(undefined, { granularity: 'word' });

function timedWords(tokens, cue, timelineTime) {
  if (!Array.isArray(tokens)) return [];
  const spans = [];
  let text = '';
  let space = false;
  for (const token of tokens) {
    if (typeof token?.text !== 'string' || /^\[_.*\]$/.test(token.text)) continue;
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
    const start = timelineTime(token.offsets?.from / 1000);
    const end = timelineTime(token.offsets?.to / 1000);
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
    if (!regions.length) return compressed ? () => NaN : (time) => time;
    // whisper.cpp maps segment timestamps back to the input, while full JSON tokens
    // use its compact speech stream. The diagnostics contain both clocks.
    const points = regions.flatMap(({ start, end, speechStart, speechEnd }, i) => {
      const next = regions[i + 1];
      const section = [[speechStart, start], [speechEnd, end]];
      if (next) section.push([Math.max(speechEnd, roundTime(next.speechStart - 0.1)), end]);
      return section;
    });
    return (time) => {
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
  }
  return { read, timelineClock };
}

async function generate({ project, assets, language, signal, advance }) {
  if (!languages.has(language)) throw new Error('Choose a supported caption language.');
  try {
    await Promise.all([fs.access(executable), fs.access(model), fs.access(detector)]);
  } catch {
    throw new Error('The local speech model is missing. Use the full Cutroom installation.');
  }
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-captions-'));
  try {
    const duration = await prepareSpeechAudio({ ...project, assets, staging, signal,
      advance: (part) => advance({ fraction: part * 0.18, phase: 'audio' }) });
    advance({ fraction: 0.18, phase: 'speech' });
    const diagnostics = whisperDiagnostics((part) => advance({ fraction: 0.18 + part * 0.8, phase: 'speech' }));
    try {
      const threads = String(Math.min(8, os.availableParallelism()));
      await run(executable, ['-m', model, '-f', 'timeline.wav', '-l', language, '-ng', '-t', threads,
        '--vad', '-vm', detector, '-vsd', '300', '-vp', '100', '-ml', '70', '-sow', '-pp', '-ojf', '-of', 'captions'], {
        cwd: staging, signal, onOutput: () => {},
        onDiagnostic: diagnostics.read
      });
    } catch (error) {
      if (signal.aborted) throw error;
      if ([0xc0000135, 0xc0000139].includes(error.exitCode >>> 0)) {
        throw new Error('The speech engine could not load the Microsoft Visual C++ x64 runtime.');
      }
      throw new Error('The local speech engine could not transcribe this timeline.');
    }
    const result = JSON.parse(await fs.readFile(path.join(staging, 'captions.json'), 'utf8'));
    const timelineTime = diagnostics.timelineClock();
    const captions = [];
    for (const segment of result.transcription ?? []) {
      const start = Math.max(0, Number(segment.offsets?.from) / 1000);
      const end = Math.min(duration, Number(segment.offsets?.to) / 1000);
      const text = typeof segment.text === 'string' ? segment.text.replace(/\s+/g, ' ').trim() : '';
      if (!text || text === '[BLANK_AUDIO]' || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
      const cue = { id: randomUUID(), start, end, text };
      const words = timedWords(segment.tokens, cue, timelineTime);
      captions.push(words.length ? { ...cue, words } : cue);
    }
    captions.sort((a, b) => a.start - b.start);
    advance({ fraction: 1, phase: 'speech' });
    return captions;
  } finally {
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { generate, languages, timedWords, whisperDiagnostics };
