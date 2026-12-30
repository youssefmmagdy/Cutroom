// The translator that works on this computer without internet. Its engine and its languages are optional downloads.
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { spoken, standardArabic } = require('./egyptian.cjs');
const { engine, fileOf, models, packsFor, pathOf } = require('./translation-packs.cjs');

const languages = Object.keys(models).flatMap((pair) => pair.split('-')).filter((language, index, all) => language !== 'en' && all.indexOf(language) === index);

// `extras` gives the downloads. `need(ids, why)` shows the window where they are.
function createOfflineTranslator({ extras, need = () => {} }) {
  const missing = (from, to) => packsFor(from, to).filter((id) => !extras().has(id));
  return {
    // Every language it can have, and whether it is here.
    ways: async () => Object.fromEntries(languages.map((language) => [language, extras().has(`translate-${language}`)])),
    get(from, to) { if (pathOf(from, to)) need(missing(from, to), 'The offline translator needs a one-time download. After that it works without internet.'); },
    // What is done before a stop or a problem is kept.
    async translate({ lines, from, to, signal, advance = () => {} }) {
      const pairs = pathOf(from, to);
      if (!pairs) throw new Error('The offline translator cannot translate between these languages.');
      if (missing(from, to).length) throw new Error('The offline translator for this language is not on this computer. Get it in the Downloads window.');
      const find = (name) => extras().find(name);
      const texts = lines.map(() => undefined);
      const read = from === 'ar' && spoken(lines.map(({ text }) => text)) ? standardArabic : (text) => text;
      const data = { wasm: find(engine[0].name), script: find(engine[1].name), texts: lines.map(({ text }) => read(text.replace(/[\s\u00ad]+/g, ' ').trim())),
        models: pairs.map((pair) => ({ from: pair.split('-')[0], to: pair.split('-')[1], files: Object.fromEntries(Object.keys(models[pair].files).map((kind) => [kind, find(fileOf(pair, kind))])) })) };
      // The code is handed over as text, because a worker cannot always start from inside the packed app.
      const worker = new Worker(readFileSync(path.join(__dirname, 'offline-worker.cjs'), 'utf8'), { eval: true, workerData: data });
      const stop = () => worker.terminate();
      let done = 0;
      try {
        const problem = await new Promise((resolve) => {
          signal.addEventListener('abort', stop, { once: true });
          if (signal.aborted) stop();
          worker.on('message', (news) => {
            if (news.ready || news.problem) { resolve(news.problem); return; }
            const text = news.text.replace(/\s+/g, ' ').trim();
            if (text) texts[news.index] = text;
            advance({ done: ++done, total: lines.length });
          });
          worker.on('error', (error) => resolve(error.message || 'The offline translator stopped.'));
          worker.on('exit', () => resolve(signal.aborted ? undefined : 'The offline translator stopped.'));
        });
        if (problem && !done) throw new Error(problem);
        return { texts, ...(problem && { problem }) };
      } finally { signal.removeEventListener('abort', stop); await worker.terminate(); }
    }
  };
}

module.exports = { createOfflineTranslator };
