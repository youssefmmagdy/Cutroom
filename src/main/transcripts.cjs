// What is said in each media file, in seconds of the file. A file is heard once. After that its words are read from disk, so
// a cut or another order of the clips never needs a second wait.
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { legacyTracks } = require('../renderer/project-model.js');
const { wordsOfParts } = require('../renderer/transcript.js');

const version = 1;
const others = ['en', 'ar', 'de'];

function clean(text) {
  const data = JSON.parse(text);
  if (data.version !== version || !(data.to > data.from) || !Array.isArray(data.words)) return null;
  const words = data.words.filter((word) => Array.isArray(word) && typeof word[0] === 'string' && word[1] >= 0 && word[2] > word[1]).map(([said, start, end]) => ({ text: said, start, end }));
  return { from: data.from, to: data.to, words };
}

function createTranscripts(folder) {
  const known = new Map();
  // Another speech model hears other words, so each one has files of its own.
  const fileOf = ({ fingerprint }, language, model) => path.join(folder, `${fingerprint}-${language}-${model}.json`);

  // Without a chosen language, a file that was heard in one of them counts too.
  async function read(asset, language, model) {
    for (const name of language === 'auto' ? ['auto', ...others] : [language]) {
      const file = fileOf(asset, name, model);
      if (!known.has(file)) known.set(file, fs.readFile(file, 'utf8').then(clean).catch(() => null));
      const found = await known.get(file);
      if (found) return found;
      known.delete(file);
    }
    return null;
  }

  async function write(asset, language, model, transcript) {
    const file = fileOf(asset, language, model);
    await fs.mkdir(folder, { recursive: true });
    const temp = `${file}.${randomUUID()}`;
    try {
      await fs.writeFile(temp, JSON.stringify({ version, from: transcript.from, to: transcript.to, words: transcript.words.map(({ text, start, end }) => [text, start, end]) }));
      await fs.rename(temp, file);
    } finally { await fs.rm(temp, { force: true }).catch(() => {}); }
    known.set(file, Promise.resolve(transcript));
  }

  // Hears one or more files in one go. `parts` are { id, from, to }, and `listen` turns a project into captions.
  async function hear(parts, assets, { language, model }, listen) {
    let start = 0;
    const placed = parts.map(({ id, from, to }) => { const part = { id, from, start, length: to - from }; start += part.length; return part; });
    const [main] = legacyTracks(parts.map(({ id, from, to }, index) => ({ id: `part-${index}`, assetId: id, in: from, out: to, volume: 1, muted: false })));
    const { captions, language: spoken = language } = await listen({ name: 'Transcript', items: [...new Set(parts.map(({ id }) => id))], tracks: [main], canvas: { mode: 'source' }, rippleOthers: false, captions: [], transitions: [] });
    const words = wordsOfParts(captions, placed);
    const heard = new Map(parts.map(({ id, from, to }) => [id, { from, to, words: words.get(id) }]));
    for (const [id, transcript] of heard) await write(assets.get(id), spoken, model, transcript);
    return heard;
  }

  return { hear, read, write };
}

module.exports = { createTranscripts };
