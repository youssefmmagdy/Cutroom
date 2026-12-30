// The offline translator with a stand-in for its engine: the same calls as the real one, but no real languages. Nothing is downloaded.
// With CUTROOM_TRANSLATOR set to a folder with the real files, the last test translates with those too.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createExtras } = require('../src/main/extras.cjs');
const { createOfflineTranslator } = require('../src/main/offline-translator.cjs');
const { engine, fileOf, models, packsFor, pathOf, translationPacks } = require('../src/main/translation-packs.cjs');

function loadBergamot(Module) {
  class Memory { constructor(size, alignment) { this.bytes = new Uint8Array(size); this.alignment = alignment; } getByteArrayView() { return this.bytes; } }
  class List extends Array { push_back(entry) { this.push(entry); } get(index) { return this[index]; } size() { return this.length; } delete() { this.gone = true; } }
  const read = ({ bytes }) => String.fromCharCode(...bytes);
  class Model {
    constructor(from, to, config, model, lex, words, quality) {
      if (model.alignment !== 256 || lex.alignment !== 64 || quality !== null || !config.includes('beam-size: 1')) throw new Error('Wrong settings');
      this.name = [read(model), read(lex), ...words.map(read)].join('+');
      this.pair = `${from}>${to}`;
    }
  }
  const say = (steps, messages, options) => {
    if (options.get(0).html) throw new Error('Not plain text');
    const text = messages.get(0);
    if (text.includes('crash')) throw new Error('out of memory');
    if (text.includes('forever')) for (;;);
    return new List({ getTranslatedText: () => text === 'nothing' ? ' ' : `${steps.map(({ pair, name }) => `${pair} ${name}`).join(' | ')}: ${text}` });
  };
  const outside = [typeof process, typeof require, typeof fetch].join();
  Promise.resolve().then(() => {
    if (outside !== 'undefined,undefined,undefined' || String.fromCharCode(...new Uint8Array(Module.wasmBinary)) !== 'wasm') return Module.onAbort(`bad start ${outside}`);
    Module.onRuntimeInitialized();
  });
  return Object.assign(Module, { AlignedMemory: Memory, AlignedMemoryList: List, VectorString: List, VectorResponseOptions: List, TranslationModel: Model,
    BlockingService: class { translate(model, ...rest) { return say([model], ...rest); } translateViaPivoting(first, second, ...rest) { return say([first, second], ...rest); } } });
}

// The parts as they are, with other bytes, on a server of this computer.
async function shop(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-offline-'));
  const bytes = new Map([[engine[0].name, 'wasm'], [engine[1].name, loadBergamot.toString()]]);
  const list = Object.fromEntries(Object.entries(translationPacks).map(([id, pack]) => [id, { ...pack, files: pack.files.map((file) => {
    if (!bytes.has(file.name)) bytes.set(file.name, file.name.slice(10));
    const data = Buffer.from(bytes.get(file.name));
    return { ...file, size: data.length, sha256: createHash('sha256').update(data).digest('hex') };
  }) }]));
  const asked = [];
  const server = http.createServer((request, response) => { asked.push(request.url.slice(1)); response.end(bytes.get(request.url.slice(1))); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  const extras = createExtras({ folder: path.join(folder, 'أحمد downloads'), fetch, list, url: `http://127.0.0.1:${server.address().port}/` });
  const needs = [];
  return { extras, asked, needs, folder, offline: createOfflineTranslator({ extras: () => extras, need: (ids) => needs.push(ids) }) };
}
const { spoken, standardArabic } = require('../src/main/egyptian.cjs');
const lines = (...texts) => texts.map((text, index) => ({ text, start: index, end: index + 1 }));
const signal = () => new AbortController().signal;

test('every part of the translator is one exact file of its maker, and languages without English go through it', () => {
  for (const [id, { files, group, name }] of Object.entries(translationPacks)) {
    assert.ok(group === 'translate' && /^Offline translator: /.test(name) && files.length >= 5, id);
    assert.equal(new Set(files.map((file) => file.name)).size, files.length);
    for (const file of files) {
      assert.match(file.url, /^https:\/\/(firefox-settings-attachments\.cdn\.mozilla\.net\/main-workspace\/translations-(wasm|models)\/[0-9a-f-]{36}\.\w+|raw\.githubusercontent\.com\/mozilla-firefox\/firefox\/[0-9a-f]{40}\/.+\.js)$/);
      assert.ok(/^translate\/[\w.-]+$/.test(file.name) && /^[0-9a-f]{64}$/.test(file.sha256) && file.size > 90_000);
    }
  }
  assert.equal(new Set(Object.values(translationPacks).flatMap(({ files }) => files.map(({ url }) => url))).size, 2 + Object.values(models).flatMap(({ files }) => Object.keys(files)).length);
  assert.deepEqual([pathOf('ar', 'en'), pathOf('ar', 'de'), pathOf('en', 'en'), pathOf('fr', 'en'), pathOf('xx', 'ar')], [['ar-en'], ['ar-en', 'en-de'], undefined, undefined, undefined]);
  assert.deepEqual([packsFor('en', 'ar'), packsFor('de', 'ar')], [['translate-ar'], ['translate-de', 'translate-ar']]);
});

test('a language is downloaded, translates in both directions, shares the engine and can be removed', async (t) => {
  const { extras, asked, needs, folder, offline } = await shop(t);
  const run = (from, to, ...texts) => offline.translate({ lines: lines(...texts), from, to, signal: signal() });
  assert.deepEqual([(await offline.ways()).ar, (await offline.ways()).ko], [false, false]);
  offline.get('ar', 'de');
  offline.get('ar', 'xx');
  assert.deepEqual(needs, [['translate-ar', 'translate-de']]);
  await assert.rejects(run('ar', 'en', 'سلام'), /not on this computer/);

  assert.equal(await extras.download('translate-ar'), true);
  assert.equal(asked.length, 8);
  assert.equal((await offline.ways()).ar, true);
  const steps = [];
  const there = await offline.translate({ lines: lines('سلام\nعليكم', 'nothing', 'ثانيا'), from: 'ar', to: 'en', signal: signal(), advance: (step) => steps.push(step) });
  const name = (pair, ...kinds) => kinds.map((kind) => fileOf(pair, kind).slice(10)).join('+');
  const arabic = `ar>en ${name('ar-en', 'model', 'lex', 'vocab')}`;
  assert.deepEqual(there, { texts: [`${arabic}: سلام عليكم`, undefined, `${arabic}: ثانيا`] });
  assert.deepEqual(steps, [1, 2, 3].map((done) => ({ done, total: 3 })));
  assert.deepEqual((await run('en', 'ar', 'Hello')).texts, [`en>ar ${name('en-ar', 'model', 'lex', 'vocab')}: Hello`]);

  // The second language does not bring the engine again. Chinese has two lists of words.
  await extras.download('translate-zh');
  assert.equal(asked.length, 12);
  assert.deepEqual((await run('ar', 'zh', 'سلام')).texts, [`${arabic} | en>zh ${name('en-zh', 'model', 'lex', 'srcvocab', 'trgvocab')}: سلام`]);
  await extras.remove('translate-ar');
  assert.deepEqual([extras.has('translate-ar'), extras.has('translate-zh')], [false, true]);
  assert.match((await run('en', 'zh', 'Hello')).texts[0], /: Hello$/);
  await extras.remove('translate-zh');
  assert.deepEqual(fs.readdirSync(path.join(folder, 'أحمد downloads', 'translate')), []);
});

test('stop ends the translator at once, and what was done before a stop or a problem stays', async (t) => {
  const { extras, offline } = await shop(t);
  await extras.download('translate-ar');
  const controller = new AbortController();
  let begun;
  const stopped = await offline.translate({ lines: lines('one', 'two', 'forever', 'four'), from: 'en', to: 'ar', signal: controller.signal,
    advance: ({ done }) => { if (done === 2) setTimeout(() => { begun = performance.now(); controller.abort(); }, 50); } });
  assert.ok(performance.now() - begun < 2000);
  assert.deepEqual([stopped.texts.map(Boolean), stopped.problem], [[true, true, false, false], undefined]);
  const broken = await offline.translate({ lines: lines('one', 'crash', 'three'), from: 'en', to: 'ar', signal: signal() });
  assert.deepEqual([broken.texts.map(Boolean), broken.problem], [[true, false, false], 'out of memory']);
  await assert.rejects(offline.translate({ lines: lines('crash'), from: 'en', to: 'ar', signal: signal() }), /out of memory/);
  const before = new AbortController();
  before.abort();
  assert.deepEqual((await offline.translate({ lines: lines('one'), from: 'en', to: 'ar', signal: before.signal })).texts, [undefined]);
});

test('Egyptian speech is put into standard Arabic for the translator, and standard Arabic stays as it is', async (t) => {
  for (const [said, wanted] of [['اشتريت الكاميرا دي من شهر', 'اشتريت هذه الكاميرا من شهر'], ['مش هتصدق اللي حصل بعد كده', 'لن تصدق الذي حصل بعد ذلك'], ['إحنا بنعمل كده وبس', 'نحن نفعل ذلك ولكن'],
    ['النهارده هنتكلم عن موضوع مهم أوي', 'اليوم سنتكلم عن موضوع مهم جدا'], ['ليه محدش بيتكلم عن الموضوع ده', 'لماذا لا يتكلم أحد عن هذا الموضوع'], ['بيقولوا كلام كويس', 'يقولون كلام جيد'], ['الناس كلها بتسألني جبت الكاميرا منين', 'الناس كلها تسألني من أين جبت الكاميرا']]) assert.equal(standardArabic(said), wanted);
  for (const text of ['هنا بيت جديد بين الحياة والبحر', 'حتى هناك بيانات وبناء', 'يعيش هنا حيوان متوحش']) assert.equal(standardArabic(text), text);
  assert.deepEqual([spoken(['اليوم سنتحدث عن أهم خطوات النجاح', 'هذا رجل قوي']), spoken(['السلام عليكم', 'عايز أقولك حاجة'])], [false, true]);
  const { extras, offline } = await shop(t);
  await extras.download('translate-ar');
  const { texts } = await offline.translate({ lines: lines('الفيديو ده'), from: 'ar', to: 'en', signal: signal() });
  assert.match(texts[0], /: هذا الفيديو$/);
});

const real = process.env.CUTROOM_TRANSLATOR;
test('the real engine translates between Arabic and English', { skip: !real && 'needs the real files' }, async () => {
  const extras = createExtras({ folder: real, fetch: () => { throw new Error('Nothing is downloaded in tests.'); } });
  const offline = createOfflineTranslator({ extras: () => extras });
  const english = (await offline.translate({ lines: lines('اشتريت سيارة جديدة أمس', 'الطقس جميل اليوم'), from: 'ar', to: 'en', signal: signal() })).texts;
  assert.match(english[0], /car/i);
  assert.match(english[1], /weather/i);
  const arabic = (await offline.translate({ lines: lines('I bought a new car yesterday', 'The weather is nice today'), from: 'en', to: 'ar', signal: signal() })).texts;
  assert.match(arabic[0], /سيارة/);
  assert.match(arabic[1], /الطقس|الجو/);
});
