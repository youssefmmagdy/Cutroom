const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createExtras, packs } = require('../src/main/extras.cjs');

test('downloads go on where they stopped, and only the right bytes are kept', async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-extras-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const data = randomBytes(3_000_000);
  const asked = [];
  let mode = 'cut';
  const server = http.createServer((request, response) => {
    asked.push(request.headers.range ?? 'all');
    if (mode === 'gone') { response.writeHead(404).end(); return; }
    const from = Number(/bytes=(\d+)-/.exec(request.headers.range ?? '')?.[1] ?? 0);
    const body = mode === 'wrong' ? Buffer.alloc(data.length - from) : data.subarray(from);
    response.writeHead(from ? 206 : 200, { 'Content-Length': body.length });
    if (mode === 'cut') { response.write(body.subarray(0, 1_000_000), () => setTimeout(() => response.destroy(), 50)); return; }
    if (mode === 'slow') { response.write(body.subarray(0, 500_000)); return; }
    response.end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const list = { part: { name: 'Part', detail: '', files: [{ name: 'a.bin', url: 'http://invalid.test/', size: data.length, sha256: createHash('sha256').update(data).digest('hex') }] } };
  const extras = createExtras({ folder: path.join(folder, 'downloads'), fetch, list, url: `http://127.0.0.1:${server.address().port}/` });
  const state = () => { const [{ ready, started, busy }] = extras.status(); return { ready, started, busy }; };

  assert.deepEqual(state(), { ready: false, started: false, busy: false });
  assert.equal(extras.find('a.bin'), undefined);
  await assert.rejects(extras.download('part'), /goes on where it stopped/);
  assert.deepEqual(state(), { ready: false, started: true, busy: false });

  mode = 'slow';
  const stopped = extras.download('part', () => extras.stop());
  await assert.rejects(extras.download('part'), /Another download is running/);
  assert.equal(await stopped, false);

  mode = 'all';
  const shares = [];
  assert.equal(await extras.download('part', ({ fraction }) => shares.push(fraction)), true);
  assert.match(asked.at(-1), /^bytes=\d{6,}-$/);
  assert.equal(shares.at(-1), 1);
  assert.deepEqual(state(), { ready: true, started: false, busy: false });
  assert.ok(fs.readFileSync(extras.find('a.bin')).equals(data));

  await extras.remove('part');
  assert.equal(extras.has('part'), false);
  mode = 'wrong';
  await assert.rejects(extras.download('part'), /damaged/);
  assert.deepEqual(fs.readdirSync(path.join(folder, 'downloads')), []);
  mode = 'gone';
  await assert.rejects(extras.download('part'), /404/);
  await assert.rejects(extras.download('../x'), /Invalid request/);
});

test('every download is pinned to one exact file from its maker', () => {
  for (const { files } of Object.values(packs).filter(({ group }) => !group)) for (const { name, url, size, sha256, holds } of files) {
    assert.match(url, /^https:\/\/(huggingface\.co\/ggerganov\/whisper\.cpp\/resolve\/[0-9a-f]{40}|storage\.googleapis\.com\/mediapipe-models|github\.com\/k2-fsa\/sherpa-onnx\/releases\/download)\//);
    assert.ok((holds ? url.endsWith('.tar.bz2') : url.endsWith(`/${name}`)) && size > 1e6);
    for (const part of holds ?? []) assert.ok(/^separate\/[\w.-]+$/.test(part.name) && part.from.endsWith(part.name.slice(8)) && part.size > 1e6 && /^[0-9a-f]{64}$/.test(part.sha256));
    assert.match(sha256, /^[0-9a-f]{64}$/);
  }
});

test('an archive is opened, only its wanted files stay, and they can be removed', async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-extras-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const [wanted, other] = [randomBytes(50_000), randomBytes(1000)];
  fs.mkdirSync(path.join(folder, 'in/bin'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'in/bin/tool.exe'), wanted);
  fs.writeFileSync(path.join(folder, 'in/bin/other.exe'), other);
  execFileSync(path.join(process.env.SystemRoot, 'System32/tar.exe'), ['-cjf', 'a.tar.bz2', 'in'], { cwd: folder });
  const data = fs.readFileSync(path.join(folder, 'a.tar.bz2'));
  const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const list = (sha256) => ({ part: { name: 'Part', detail: '', files: [{ name: 'a.tar.bz2', url: 'http://invalid.test/', size: data.length, sha256: hash(data), holds: [{ name: 'tools/tool.exe', from: 'in/bin/tool.exe', size: wanted.length, sha256 }] }] } });
  const downloads = path.join(folder, 'أحمد');
  const answer = async () => new Response(data);
  const extras = createExtras({ folder: downloads, fetch: answer, list: list(hash(wanted)) });
  assert.equal(extras.has('part'), false);
  assert.equal(await extras.download('part'), true);
  assert.ok(extras.has('part') && fs.readFileSync(extras.find('tools/tool.exe')).equals(wanted));
  assert.deepEqual(fs.readdirSync(downloads), ['tools']);
  assert.equal(extras.status()[0].own, true);
  await extras.remove('part');
  assert.deepEqual([extras.has('part'), fs.readdirSync(path.join(downloads, 'tools'))], [false, []]);
  await assert.rejects(createExtras({ folder: downloads, fetch: answer, list: list('0'.repeat(64)) }).download('part'), /damaged/);
  assert.equal(extras.has('part'), false);
});
