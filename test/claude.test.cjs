const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { createLink } = require('../src/main/claude-link.cjs');
const { createServer, tools } = require('../src/main/claude-protocol.cjs');
const { createSetup } = require('../src/main/claude-setup.cjs');
const { applyEdits, changesBetween, describeProject, editNames } = require('../src/renderer/claude-edits.js');

const assets = new Map([
  ['film', { id: 'film', name: 'film.mp4', kind: 'video', width: 1080, height: 1920, fps: 30, duration: 10, hasAudio: true }]
]);
const project = () => ({
  name: 'Test', items: ['film'], captions: [], captionLanguage: 'ar', transitions: [], rippleOthers: false,
  tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [{ id: 'shot', assetId: 'film', in: 0, out: 10, volume: 1, muted: false }] }]
});

test('Claude edits land as separate items and leave the original alone', () => {
  const before = project();
  const copy = structuredClone(before);
  const { project: after, created } = applyEdits(before, assets, [
    { do: 'set_canvas', width: 1080, height: 1920 },
    { do: 'add_captions', captions: [{ start: 1, end: 3, text: 'سطر أول\nوتاني', line2_at: 2, look: { line2_color: '#7fe0c3' } }, { start: 4, end: 5, text: 'Two' }] },
    { do: 'add_effect', preset: 'zoom', start: 1, end: 2, zoom: { to: 1.3 } },
    { do: 'add_text', text: 'Title', start: 0, end: 2 }
  ]);
  assert.deepEqual(before, copy);
  assert.equal(after.canvas.mode, 'portrait');
  assert.equal(after.captions.length, 2);
  assert.equal(after.captions[0].reveal, 1);
  assert.equal(after.captions[0].appearance.accent, '#7fe0c3');
  assert.deepEqual(after.tracks.map(({ kind }) => kind).sort(), ['effect', 'title', 'video']);
  const added = [...after.captions, ...after.tracks.filter(({ id }) => id !== 'main').flatMap(({ clips }) => clips)];
  assert.ok(added.every(({ by }) => by === 'claude'));
  assert.deepEqual(created.flat().sort(), added.map(({ id }) => id).sort());
  assert.equal(after.tracks.find(({ id }) => id === 'main').clips[0].by, undefined);
  assert.ok(JSON.stringify(describeProject(after, assets, {})).includes('سطر أول'));
});

test('one bad Claude edit cancels the whole list', () => {
  const before = project();
  assert.throws(() => applyEdits(before, assets, [{ do: 'split', id: 'shot', at: 4 }, { do: 'remove', ids: ['nothing'] }]), /Edit 2 \(remove\).*Nothing was changed/);
  assert.throws(() => applyEdits(before, assets, [{ do: 'explode' }]), /Edit 1/);
  assert.equal(before.tracks[0].clips.length, 1);
  const locked = project();
  locked.tracks[0].locked = true;
  assert.throws(() => applyEdits(locked, assets, [{ do: 'remove', ids: ['shot'] }]), /locked/);
});

test('Claude is told what the user changed by hand', () => {
  const { project: before, created } = applyEdits(project(), assets, [{ do: 'add_captions', captions: [{ start: 1, end: 3, text: 'Before' }] }]);
  assert.deepEqual(changesBetween(before, before), []);
  const after = { ...before, captions: before.captions.map((cue) => ({ ...cue, text: 'After' })) };
  const [change, ...rest] = changesBetween(before, after);
  assert.match(change, /After/);
  assert.equal(rest.length, 0);
  assert.equal(created.flat().length, 1);
});

test('the Claude protocol answers its handshake, tools and mistakes', async () => {
  const sent = [];
  let who;
  const receive = createServer({ version: '1', send: (message) => sent.push(message), started: (name) => { who = name; },
    call: async (name) => {
      if (name === 'get_project') return { revision: 4 };
      if (name === 'look') return { images: [{ label: '1 s', data: 'AAAA' }] };
      throw new Error('No project is open.');
    } });
  const ask = async (method, params, id = sent.length + 1) => {
    await receive(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
    return sent.at(-1);
  };
  const { result } = await ask('initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-ai' } });
  assert.equal(result.protocolVersion, '2025-06-18');
  assert.equal(who, 'claude-ai');
  assert.equal((await ask('initialize', { protocolVersion: '2099-01-01' })).result.protocolVersion, '2025-11-25');
  const count = sent.length;
  receive('{"jsonrpc":"2.0","method":"notifications/initialized"}');
  assert.equal(sent.length, count);
  assert.deepEqual((await ask('tools/list')).result.tools.map(({ name }) => name), tools.map(({ name }) => name));
  assert.ok(tools.every(({ description, inputSchema, annotations }) => description && inputSchema.type === 'object' && annotations.openWorldHint === false));
  assert.deepEqual(tools.find(({ name }) => name === 'edit_project').inputSchema.properties.edits.items.properties.do.enum, editNames);
  assert.equal((await ask('tools/call', { name: 'get_project' })).result.content[0].text, '{"revision":4}');
  assert.deepEqual((await ask('tools/call', { name: 'look' })).result.content[1], { type: 'image', data: 'AAAA', mimeType: 'image/jpeg' });
  const refused = (await ask('tools/call', { name: 'export_video' })).result;
  assert.deepEqual([refused.isError, refused.content[0].text], [true, 'No project is open.']);
  assert.equal((await ask('tools/call', { name: 'nope' })).error.code, -32602);
  assert.equal((await ask('nope')).error.code, -32601);
  receive('{broken');
  assert.equal(sent.at(-1).error.code, -32700);
});

async function claudeFolders(t) {
  const parent = await fs.realpath(os.tmpdir());
  const home = await fs.mkdtemp(path.join(parent, 'cutroom-claude-test-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const env = { APPDATA: path.join(home, 'Roaming'), LOCALAPPDATA: path.join(home, 'Local'), USERPROFILE: home, PATH: '' };
  const folder = path.join(env.APPDATA, 'Claude');
  return { env, folder, file: path.join(folder, 'claude_desktop_config.json') };
}

test('connecting changes only Cutroom\'s own entry in Claude\'s settings', async (t) => {
  const { env, folder, file } = await claudeFolders(t);
  const command = { command: 'C:\\Apps\\Cutroom.exe', args: ['--mcp'] };
  const setup = createSetup(command, env);
  assert.equal((await setup.status()).app.found, false);
  await assert.rejects(setup.connect('app'), /Claude app was not found/);
  const original = { mcpServers: { other: { command: 'x' } }, preferences: { theme: 'dark' } };
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(file, JSON.stringify(original));
  assert.deepEqual((await setup.status()).app, { found: true, connected: false });
  assert.equal((await setup.connect('app')).app.connected, true);
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), { ...original, mcpServers: { ...original.mcpServers, cutroom: command } });
  // A Cutroom that moved to another folder shows as not connected, and Connect repairs it.
  const moved = createSetup({ ...command, command: 'D:\\Cutroom.exe' }, env);
  assert.equal((await moved.status()).app.connected, false);
  assert.equal((await moved.connect('app')).app.connected, true);
  assert.equal((await moved.disconnect('app')).app.connected, false);
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), original);
  assert.deepEqual((await fs.readdir(folder)).filter((name) => name.endsWith('.tmp')), []);
});

test('a Claude settings file that cannot be read is left alone', async (t) => {
  const { env, folder, file } = await claudeFolders(t);
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(file, '{ "mcpServers": { // a note\n } }');
  await assert.rejects(createSetup({ command: 'x', args: [] }, env).connect('app'), /left alone/);
  assert.equal(await fs.readFile(file, 'utf8'), '{ "mcpServers": { // a note\n } }');
});

test('connecting Codex changes only Cutroom\'s own part of its settings', async (t) => {
  const { env, folder } = await claudeFolders(t);
  const codex = path.join(env.USERPROFILE, '.codex');
  const file = path.join(codex, 'config.toml');
  const command = { command: 'C:\\Users\\Ünal\\Cutroom.exe', args: ['--mcp'] };
  const setup = createSetup(command, env);
  assert.deepEqual((await setup.status()).codex, { found: false, connected: false });
  await assert.rejects(setup.connect('codex'), /Codex was not found/);
  await fs.mkdir(codex);
  assert.equal((await setup.connect('codex')).codex.connected, true);
  assert.equal(await fs.readFile(file, 'utf8'), `${(await setup.status()).manual.codex}\n`);

  for (const line of ['\n', '\r\n']) {
    const original = ['model = "gpt"', "notes = '''", '[mcp_servers.cutroom]', "'''", '', '[mcp_servers.other]', "command = 'C:\\other.exe'", 'list = [', '  ["a"]', ']', '', '# mine', "[projects.'c:\\work']", 'trust_level = "trusted"', ''].join(line);
    await fs.writeFile(file, original);
    assert.equal((await setup.status()).codex.connected, false);
    const { codex: state, app } = await setup.connect('codex');
    assert.deepEqual([state.connected, app.connected], [true, false]);
    const text = await fs.readFile(file, 'utf8');
    assert.ok(text.startsWith(original));
    assert.equal(text.includes('\r\n'), line === '\r\n');
    // Codex adds what the user allowed. A repair keeps that, and Disconnect takes it all out.
    await fs.appendFile(file, `${line}[mcp_servers.cutroom.tools.look]${line}approval_mode = "approve"${line}`);
    const moved = createSetup({ ...command, command: 'D:\\Cutroom.exe' }, env);
    assert.equal((await moved.status()).codex.connected, false);
    assert.equal((await moved.connect('codex')).codex.connected, true);
    const repaired = await fs.readFile(file, 'utf8');
    assert.ok(repaired.includes('approval_mode = "approve"') && !repaired.includes('nal'));
    assert.equal((await moved.disconnect('codex')).codex.connected, false);
    assert.equal(await fs.readFile(file, 'utf8'), original);
  }
  for (const odd of ['mcp_servers = { x = { command = "x" } }\n', 'mcp_servers.cutroom.command = "x"\n', '[mcp_servers]\ncutroom = { command = "x" }\n']) {
    await fs.writeFile(file, odd);
    await assert.rejects(setup.connect('codex'), /left alone/);
    assert.equal(await fs.readFile(file, 'utf8'), odd);
  }
  assert.deepEqual((await fs.readdir(codex)).filter((name) => name.endsWith('.tmp')), []);
  await assert.rejects(fs.readdir(folder), /ENOENT/);
});

test('the window link passes requests, names its clients and can be switched off', async (t) => {
  const name = `\\\\.\\pipe\\cutroom-test-${randomUUID()}`;
  const link = createLink({ name, changed: () => {}, call: async (tool, args) => { if (tool === 'bad') throw new Error('No'); return { tool, args }; } });
  t.after(() => link.stop());
  await link.start();
  const socket = net.connect(name);
  socket.setEncoding('utf8');
  const answers = [];
  let rest = '';
  const wait = (count) => new Promise((resolve) => {
    const check = () => { if (answers.length >= count) { socket.off('data', check); resolve(); } };
    socket.on('data', check);
    check();
  });
  socket.on('data', (data) => { const lines = (rest + data).split('\n'); rest = lines.pop(); answers.push(...lines.map((line) => JSON.parse(line))); });
  socket.write(`${JSON.stringify({ hello: 'Claude' })}\n${JSON.stringify({ id: 1, tool: 'look', args: { text: 'ميدو' } })}\n${JSON.stringify({ id: 2, tool: 'bad' })}\n`);
  await wait(2);
  assert.deepEqual(answers.sort((a, b) => a.id - b.id), [{ id: 1, result: { tool: 'look', args: { text: 'ميدو' } } }, { id: 2, error: 'No' }]);
  assert.deepEqual(link.status(), { on: true, problem: null, clients: ['Claude'] });
  const second = createLink({ name, changed: () => {}, call: async () => {} });
  await second.start();
  assert.match(second.status().problem, /Another Cutroom window/);
  const closed = new Promise((resolve) => socket.once('close', resolve));
  link.stop();
  await closed;
  assert.deepEqual(link.status(), { on: false, problem: null, clients: [] });
});

test('Claude can mask, cut out, blend and animate a clip, and sees what is set', () => {
  const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
  const asset = { id: 'a', kind: 'video', name: 'a.mp4', width: 1920, height: 1080, duration: 5, fps: 30, hasAudio: false };
  const assets = new Map([['a', asset]]);
  const project = { name: 'x', items: ['a'], captions: [], transitions: [], canvas: { mode: 'source', width: 1920, height: 1080, background: '#000000' },
    tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [{ id: 'c', assetId: 'a', in: 0, out: 5, volume: 1, muted: false }] },
      { id: 't', kind: 'title', name: 'Titles', clips: [] }] };
  const look = (next) => describeProject(next, assets).tracks.find(({ track }) => track === 'main').items[0];
  const change = (from, edit) => applyEdits(from, assets, [{ do: 'change', id: 'c', ...edit }]).project;
  const dressed = change(project, { mask: { shape: 'circle', feather: 0.2 }, blend: 'screen', cutout: { color: 'green' }, enter: { kind: 'pop' }, leave: { kind: 'fade', duration: 1 } });
  const seen = look(dressed);
  assert.equal(seen.mask.shape, 'circle');
  assert.ok(Math.abs(seen.mask.width * 1920 - seen.mask.height * 1080) < 1, 'a new circle is round');
  assert.deepEqual([seen.blend, seen.cutout, seen.enter, seen.leave], ['screen', { color: 'green', strength: 0.4 }, { kind: 'pop', duration: 0.5 }, { kind: 'fade', duration: 1 }]);
  const plain = look(change(dressed, { mask: null, blend: 'normal', cutout: null, enter: null, leave: null }));
  assert.deepEqual([plain.mask, plain.blend, plain.cutout, plain.enter, plain.leave], Array(5).fill(undefined));
  assert.throws(() => change(project, { mask: { shape: 'hexagon' } }), /mask\.shape/);
  assert.throws(() => change(project, { blend: 'glow' }), /Unknown blend/);
  const moved = applyEdits(project, assets, [{ do: 'set_track', track: 'Titles', above: 'main' }]).project;
  assert.deepEqual(moved.tracks.map(({ id }) => id), ['t', 'main']);
});
