// Big parts that are not in the installer. They are downloaded inside the app when a person wants them, from where their makers
// publish them, and used only when every byte is as expected.
const { createHash } = require('node:crypto');
const { createReadStream, createWriteStream, existsSync, statSync } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const whisper = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/fb5ed9369c26eaf08392504d8446da431e0fffb9/';
const mediapipe = 'https://storage.googleapis.com/mediapipe-models/';
const packs = Object.freeze({
  speech: { name: 'Captions, best quality', detail: 'Writes down what people say. The most exact choice, also for Arabic.', files: [
    { name: 'ggml-large-v3-q5_0.bin', url: `${whisper}ggml-large-v3-q5_0.bin`, size: 1081140203, sha256: 'd75795ecff3f83b5faa89d1900604ad8c780abd5739fae406de19f23ecd98ad1' }] },
  'speech-light': { name: 'Captions, half the size', detail: 'Faster on slow computers. It makes more mistakes. Not needed next to the best quality.', files: [
    { name: 'ggml-large-v3-turbo-q5_0.bin', url: `${whisper}ggml-large-v3-turbo-q5_0.bin`, size: 574041195, sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' }] },
  people: { name: 'People and faces', detail: 'For background removal, face touch-ups, hidden faces and following a person.', files: [
    { name: 'selfie_multiclass_256x256.tflite', url: `${mediapipe}image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite`, size: 16371837, sha256: 'c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0' },
    { name: 'face_landmarker.task', url: `${mediapipe}face_landmarker/face_landmarker/float16/1/face_landmarker.task`, size: 3758596, sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff' },
    { name: 'pose_landmarker_lite.task', url: `${mediapipe}pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`, size: 5777746, sha256: '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a' }] }
});
const sizeOf = ({ files }) => files.reduce((total, { size }) => total + size, 0);
const inWords = (bytes) => bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`;

async function hashOf(file, signal) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file, { highWaterMark: 1 << 20 }), hash, { signal });
  return hash.digest('hex');
}

// `folder` is where downloads go. `included` are folders that may hold the same files already, such as those of a developer.
function createExtras({ folder, included = [], fetch, list = packs, url }) {
  let work;
  const place = ({ name, size }) => [folder, ...included].map((base) => path.join(base, name))
    .find((file) => existsSync(file) && statSync(file).size === size);
  const has = (id) => list[id].files.every(place);
  const known = (id) => { if (!Object.hasOwn(list, id ?? '')) throw new Error('Invalid request.'); return list[id]; };

  async function fetchFile(file, signal, advance) {
    const target = path.join(folder, file.name);
    const part = `${target}.part`;
    let have = await fs.stat(part).then(({ size }) => size, () => 0);
    if (have > file.size) { await fs.rm(part, { force: true }); have = 0; }
    if (have < file.size) {
      let answer;
      try { answer = await fetch(url ? url + file.name : file.url, { signal, ...(have && { headers: { Range: `bytes=${have}-` } }) }); }
      catch (error) { if (signal.aborted) throw error; throw new Error('The download could not start. Check the internet connection and try again.'); }
      if (!answer.ok || !answer.body) throw new Error(`The download did not start. The other side answered with ${answer.status}. Try again later.`);
      if (answer.status !== 206) have = 0;
      const count = new Transform({ transform(chunk, _encoding, next) {
        have += chunk.length;
        if (have > file.size) return next(new Error('The download is not the file that was expected.'));
        advance(have);
        next(null, chunk);
      } });
      try { await pipeline(Readable.fromWeb(answer.body), count, createWriteStream(part, { flags: have ? 'a' : 'w' }), { signal }); }
      catch (error) {
        if (signal.aborted) throw error;
        if (error.code === 'ENOSPC') throw new Error('The disk is full. Make room and try again.');
        throw new Error('The download stopped. Try again, and it goes on where it stopped.');
      }
      if (have < file.size) throw new Error('The download stopped early. Try again, and it goes on where it stopped.');
    }
    if (await hashOf(part, signal) !== file.sha256) {
      await fs.rm(part, { force: true });
      throw new Error('The download was damaged, so Cutroom deleted it. Try again.');
    }
    await fs.rename(part, target);
  }

  const status = () => Object.entries(list).map(([id, pack]) => ({ id, name: pack.name, detail: pack.detail, size: inWords(sizeOf(pack)), ready: has(id),
    own: pack.files.some(({ name }) => existsSync(path.join(folder, name))),
    started: !has(id) && pack.files.some(({ name }) => existsSync(path.join(folder, `${name}.part`))), busy: work?.id === id }));

  return {
    status,
    has,
    // The place of a file, or nothing when it is not on this computer.
    find: (name) => place(Object.values(list).flatMap(({ files }) => files).find((file) => file.name === name)),
    async download(id, tell = () => {}) {
      const pack = known(id);
      if (work) throw new Error('Another download is running. Wait for it to finish.');
      const controller = new AbortController();
      work = { id, controller };
      try {
        await fs.mkdir(folder, { recursive: true });
        const missing = pack.files.filter((file) => !place(file));
        const total = missing.reduce((sum, { size }) => sum + size, 0);
        const disk = await fs.statfs(folder).catch(() => null);
        const begun = (await Promise.all(missing.map(({ name }) => fs.stat(path.join(folder, `${name}.part`)).then(({ size }) => size, () => 0)))).reduce((a, b) => a + b, 0);
        if (disk && disk.bavail * disk.bsize < total - begun + 200e6) throw new Error(`There is not enough room on the disk. This needs ${inWords(total)}.`);
        let done = 0;
        let last = 0;
        for (const file of missing) {
          await fetchFile(file, controller.signal, (have) => {
            if (Date.now() - last < 200 && done + have < total) return;
            last = Date.now();
            tell({ id, fraction: (done + have) / total });
          });
          done += file.size;
        }
        return true;
      } catch (error) {
        if (controller.signal.aborted) return false;
        throw error;
      } finally { work = undefined; }
    },
    stop: () => work?.controller.abort(),
    async remove(id) {
      const pack = known(id);
      if (work?.id === id) throw new Error('Stop the download first.');
      for (const { name } of pack.files) for (const file of [name, `${name}.part`]) await fs.rm(path.join(folder, file), { force: true });
    }
  };
}

module.exports = { createExtras, inWords, packs, sizeOf };
