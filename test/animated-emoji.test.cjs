const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { ffmpeg } = require('../scripts/test-fixtures.cjs');
const { inspect, publicAsset, run } = require('../src/main/media.cjs');
const { createEmoji } = require('../src/main/animated-emoji.cjs');
const { packProject } = require('../src/main/pack.cjs');
const { animatedEmoji, emojiCredit, emojiGroups, emojiText, withTone } = require('../src/renderer/emoji-library.js');

// A stand-in for Google on this computer. `answers` holds what it says to each address.
async function standIn(t) {
  const answers = new Map();
  const asked = [];
  const server = http.createServer((request, response) => {
    asked.push({ url: request.url, headers: request.headers });
    const answer = answers.get(request.url);
    if (!answer) { response.writeHead(404); response.end(); return; }
    if (answer.cut) { response.writeHead(200, { 'content-length': answer.data.length }); response.write(answer.data.subarray(0, answer.cut)); setTimeout(() => response.destroy(), 30); return; }
    response.writeHead(200, { 'content-length': answer.data.length });
    response.end(answer.data);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const stop = () => new Promise((done) => { server.closeAllConnections(); server.close(done); });
  t.after(stop);
  return { answers, asked, stop, url: `http://127.0.0.1:${server.address().port}/` };
}
async function folderOf(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-emoji-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}
async function picture(folder, color, size = '128x128', duration = 1) {
  const file = path.join(folder, `${color}-${size}.webp`);
  await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=black@0:s=${size}:r=5:d=${duration},format=rgba,geq=r=${color === 'red' ? 255 : 0}:g=40:b=${color === 'red' ? 0 : 255}:a='255*lt(X,20+15*N)'`, '-c:v', 'libwebp_anim', '-lossless', '1', '-loop', '0', file]);
  return fs.readFile(file);
}

test('the list has every animated emoji once, with names that the search finds', () => {
  assert.equal(animatedEmoji.size, 881);
  const items = emojiGroups.flatMap(({ items }) => items);
  assert.equal(new Set(items.map(({ code }) => code)).size, items.length);
  assert.ok(items.every(({ code, name, words }) => /^[\da-f]+(-[\da-f]+)*$/.test(code) && /^[A-Z0-9]/.test(name) && words && emojiText(code).length));
  assert.equal(emojiText(withTone('1f44b', '1f3fd')), '👋🏽');
  assert.ok(animatedEmoji.has(withTone('270c-fe0f', '1f3fb')), 'a skin tone takes the place of the sign for color');
  assert.ok(items.some(({ words, name }) => words.includes('lit') && name === 'Fire'));
  assert.match(emojiCredit, /Google.*CC BY 4\.0/);
});

test('an emoji is loaded once, kept under its content and works without internet from then on', async (t) => {
  const folder = await folderOf(t);
  const google = await standIn(t);
  google.answers.set('/1f525/512.webp', { data: await picture(folder, 'red') });
  const store = createEmoji({ folder: path.join(folder, 'emoji'), fetch, url: google.url });
  assert.deepEqual(await store.codes(), []);
  const [file, same] = await Promise.all([store.get('1f525'), store.get('1f525')]);
  assert.equal(file, same);
  assert.equal(google.asked.length, 1, 'two wishes at once make one request');
  assert.match(path.basename(file), /^Fire\.1f525\.[\da-f]{16}\.webp$/);
  assert.ok(!/cookie|referer/i.test(Object.keys(google.asked[0].headers).join()));
  await google.stop();
  assert.equal(await store.get('1f525'), file);
  const later = createEmoji({ folder: path.join(folder, 'emoji'), fetch, url: google.url });
  assert.deepEqual(await later.codes(), ['1f525']);
  assert.equal(await later.get('1f525'), file);
  await assert.rejects(later.get('1f600'), /Check the internet connection/);
  await assert.rejects(later.get('../../secret'), /not in the library/);
  const asset = await inspect(file, null, folder);
  assert.deepEqual([asset.name, asset.kind, asset.width, asset.transparent, publicAsset(asset).emoji], ['Fire', 'image', 128, true, true]);
  assert.ok(asset.moving.frames > 1);
});

test('what is no emoji is refused and leaves nothing behind', async (t) => {
  const folder = await folderOf(t);
  const google = await standIn(t);
  const good = await picture(folder, 'red');
  const store = createEmoji({ folder: path.join(folder, 'emoji'), fetch, url: google.url });
  const say = (code, answer) => google.answers.set(`/${code}/512.webp`, answer);
  say('1f600', { data: Buffer.from('<!doctype html><title>Sign in to this network</title>') });
  await assert.rejects(store.get('1f600'), /did not arrive as an animated picture/);
  say('1f603', { data: Buffer.alloc(3.2e6) });
  await assert.rejects(store.get('1f603'), /larger than expected/);
  say('1f604', { data: await picture(folder, 'red', '128x64') });
  await assert.rejects(store.get('1f604'), /did not arrive/);
  say('1f601', { data: good, cut: Math.floor(good.length / 2) });
  await assert.rejects(store.get('1f601'), /Check the internet connection/);
  await assert.rejects(store.get('1f606'), /answered with 404/);
  assert.deepEqual(await fs.readdir(path.join(folder, 'emoji')).catch(() => []), []);
  say('1f601', { data: good });
  assert.ok(await store.get('1f601'), 'a second try works');
});

test('a project keeps its picture when Google draws it anew, also in a packed folder', async (t) => {
  const folder = await folderOf(t);
  const google = await standIn(t);
  const store = createEmoji({ folder: path.join(folder, 'emoji'), fetch, url: google.url });
  google.answers.set('/1f525/512.webp', { data: await picture(folder, 'red') });
  const old = await store.get('1f525');
  await fs.rename(old, `${old}.aside`);
  google.answers.set('/1f525/512.webp', { data: await picture(folder, 'blue') });
  const fresh = await store.get('1f525');
  await fs.rename(`${old}.aside`, old);
  assert.notEqual(path.basename(old), path.basename(fresh), 'another picture has another name');
  assert.equal((await store.usage()).count, 2);
  let written;
  const packed = await packProject({ name: 'Packed', parent: folder, assets: new Map([['a', await inspect(old, null, folder)]]), luts: [], advance() {}, write: async (file, moved) => { written = moved; await fs.writeFile(file, '{}'); } });
  const copy = [...written.values()][0];
  assert.ok(copy.file.startsWith(packed.folder), copy.file);
  assert.equal((await inspect(copy.file, null, folder)).name, 'Fire');
  assert.deepEqual((await store.clean(new Set([path.basename(old).toLowerCase()]))).count, 1);
  assert.equal(await store.get('1f525'), old, 'only the one that no project needs is gone');
});
