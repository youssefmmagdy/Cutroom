// Runs the offline translator beside the window, so that nothing waits for it. The script of the engine runs without access to files,
// programs or the network: it gets the bytes of the engine and the languages, and gives back text.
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

async function work({ script, wasm, models, texts }) {
  const engine = await start({ script, wasm });
  const service = new engine.BlockingService({ cacheSize: 0 });
  const steps = models.map((model) => open(engine, model));
  for (const [index, text] of texts.entries()) {
    const messages = new engine.VectorString();
    const options = new engine.VectorResponseOptions();
    messages.push_back(text);
    options.push_back({ qualityScores: false, alignment: true, html: false });
    const answers = steps.length > 1 ? service.translateViaPivoting(...steps, messages, options) : service.translate(steps[0], messages, options);
    parentPort.postMessage({ index, text: answers.get(0).getTranslatedText() });
    for (const used of [messages, options, answers]) used.delete();
  }
}

work(workerData).then(() => parentPort.postMessage({ ready: true }), (error) => parentPort.postMessage({ problem: String(error?.message ?? error) }));
