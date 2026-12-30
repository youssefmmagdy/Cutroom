// Runs the offline translator beside the window, so that nothing waits for it. The script of the engine runs without access to files,
// programs or the network: it gets the bytes of the engine and the languages, and gives back text.
// The code of marian-model.cjs stands before this one.
/* global createMarian */
const fs = require('node:fs');
const vm = require('node:vm');
const { parentPort, workerData } = require('node:worker_threads');

const alignments = { model: 256, lex: 64, vocab: 64, srcvocab: 64, trgvocab: 64 };
// The settings Firefox uses.
const settings = { 'beam-size': 1, normalize: '1.0', 'word-penalty': 0, 'max-length-break': 128, 'mini-batch-words': 1024, workspace: 128, 'max-length-factor': '2.0', 'skip-cost': true,
  'cpu-threads': 0, quiet: true, 'quiet-translation': true, 'gemm-precision': 'int8shiftAlphaAll', alignment: 'soft' };
const config = `\n${Object.entries(settings).map(([key, value]) => `${key}: ${value}\n`).join('')}`;

function start({ script, wasm }) {
  const quiet = () => {};
  const context = vm.createContext({ console: { log: quiet, warn: quiet, error: quiet }, performance: { now: () => performance.now() }, TextDecoder, setTimeout,
    crypto: { getRandomValues: (list) => crypto.getRandomValues(list) }, self: { location: { href: '' } }, importScripts: quiet });
  vm.runInContext(fs.readFileSync(script, 'utf8'), context, { filename: 'translator.js' });
  const bytes = new Uint8Array(fs.readFileSync(wasm));
  return new Promise((resolve, reject) => {
    const engine = context.loadBergamot({ INITIAL_MEMORY: 234_291_200, print: quiet, printErr: quiet, wasmBinary: bytes.buffer,
      onAbort: (why) => reject(new Error(`The offline translator stopped: ${why}`)), onRuntimeInitialized: () => setImmediate(() => resolve(engine)) });
  });
}

function open(engine, { from, to, files }) {
  const memory = Object.fromEntries(Object.entries(files).map(([kind, file]) => {
    const data = fs.readFileSync(file);
    const place = new engine.AlignedMemory(data.length, alignments[kind]);
    place.getByteArrayView().set(data);
    return [kind, place];
  }));
  const words = new engine.AlignedMemoryList();
  for (const list of memory.vocab ? [memory.vocab] : [memory.srcvocab, memory.trgvocab]) words.push_back(list);
  return new engine.TranslationModel(from, to, config, memory.model, memory.lex, words, null);
}

// Mozilla's translator for one pair of languages.
function mozilla(engine, service, model) {
  const opened = open(engine, model);
  return (text) => {
    const messages = new engine.VectorString();
    const options = new engine.VectorResponseOptions();
    messages.push_back(text);
    options.push_back({ qualityScores: false, alignment: true, html: false });
    const answers = service.translate(opened, messages, options);
    const answer = answers.get(0).getTranslatedText();
    for (const used of [messages, options, answers]) used.delete();
    return answer;
  };
}

// The model for Arabic reads one sentence at a time, without the small signs above and below the letters. The blessing on the Prophet
// comes out wrong as words, so it is put in as the sign that people write in English too.
const blessing = /\s*(?:صلى الله عليه و ?سلم|عليه الصلاة والسلام|ﷺ)/gu;
// "العربية" is Arabic after a word it describes, and the car everywhere else. As "عربي", which people also say, the model takes it for Arabic.
const described = 'قناة|قنوات|قهوة|لغة|كلمة|كلمات|أغنية|أغاني|اغاني|دولة|دول|موسيقى|نسخة|ترجمة|جملة|جمل|حروف|خطوط|أكلة|أكلات|شركة|شركات|مدينة|مدن|منطقة|رواية|قصة|قصص|أفلام|برامج';
const notCar = new RegExp(`(?<!\\p{L})([وبلف]?ال(?:\\p{L}+(?:ة|ات)|${described})|(?:${described})) (ال)?عربية(?!\\p{L})`, 'gu');
function arabic({ files }) {
  const translate = createMarian({ model: fs.readFileSync(files.model), words: JSON.parse(fs.readFileSync(files.words, 'utf8')), pieces: fs.readFileSync(files.pieces) });
  return (text) => text.replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670]/gu, '').replace(notCar, '$1 $2عربي').split(/(?<=[.!?؟])\s+/u).map((sentence) => {
    const plain = sentence.replace(blessing, '').trim();
    const answer = plain ? translate(plain) : '';
    if (plain === sentence.trim()) return answer;
    const named = answer.replace(/\b(?:Prophet|Messenger)(?: of (?:God|Allah))?(?: Muhammad| Mohammed)?|\b(?:Muhammad|Mohammed)/u, '$& ﷺ');
    return named === answer ? `${answer} ﷺ`.trim() : named;
  }).join(' ');
}

async function work({ script, wasm, models, texts }) {
  const engine = models.every(({ marian }) => marian) ? undefined : await start({ script, wasm });
  const service = engine && new engine.BlockingService({ cacheSize: 0 });
  const steps = models.map((model) => model.marian ? arabic(model) : mozilla(engine, service, model));
  for (const [index, text] of texts.entries()) parentPort.postMessage({ index, text: steps.reduce((now, step) => now.trim() ? step(now) : '', text) });
}

work(workerData).then(() => parentPort.postMessage({ ready: true }), (error) => parentPort.postMessage({ problem: String(error?.message ?? error) }));
