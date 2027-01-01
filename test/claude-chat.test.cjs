const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { createChat } = require('../src/main/claude-chat.cjs');

const usage = { input_tokens: 1000, cache_creation_input_tokens: 1000, cache_read_input_tokens: 10000, output_tokens: 1 };
const line = (event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;

// An answer as the API streams it, cut into small pieces.
function stream(blocks, stop, { broken } = {}) {
  const events = [{ type: 'message_start', message: { id: 'm', role: 'assistant', model: 'claude-opus-5-6', content: [], usage } }, { type: 'ping' }];
  blocks.forEach((block, index) => {
    const deltas = block.type === 'text' ? [{ type: 'text_delta', text: block.text }]
      : block.type === 'thinking' ? [{ type: 'thinking_delta', thinking: block.thinking }, { type: 'signature_delta', signature: 'sig' }]
        : block.type === 'tool_use' ? (block.json ?? JSON.stringify(block.input)).match(/[\s\S]{1,7}/g).map((partial_json) => ({ type: 'input_json_delta', partial_json })) : [];
    const { json, ...start } = block;
    events.push({ type: 'content_block_start', index, content_block: { ...start, ...(block.type === 'text' && { text: '' }), ...(block.type === 'thinking' && { thinking: '', signature: '' }), ...(block.type === 'tool_use' && { input: {} }) } },
      ...deltas.map((delta) => ({ type: 'content_block_delta', index, delta })), { type: 'content_block_stop', index });
  });
  if (!broken) events.push({ type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 2000 } }, { type: 'message_stop' });
  const bytes = new TextEncoder().encode(events.map(line).join(''));
  return new Response(new ReadableStream({ start(controller) {
    for (let at = 0; at < bytes.length; at += 11) controller.enqueue(bytes.slice(at, at + 11));
    controller.close();
  } }), { status: 200 });
}
const refuse = (status, type, headers) => new Response(JSON.stringify({ type: 'error', error: { type, message: 'words from the API' } }), { status, headers });

function setup(answers, call = async () => ({})) {
  const asked = [];
  const told = [];
  const calls = [];
  const chat = createChat({ key: async () => 'sk-ant-api-test-test-test', folder: path.resolve('/Videos'), pause: async () => {}, tell: (event) => told.push(event),
    call: async (name, args) => { calls.push([name, args]); return call(name, args); },
    fetch: async (url, options) => {
      asked.push({ url, headers: options.headers, body: options.body && JSON.parse(options.body) });
      const next = answers.shift();
      return typeof next === 'function' ? next(options) : next;
    } });
  return { chat, asked, told, calls };
}

test('the chat runs tools in order and only ever adds to the conversation', async () => {
  const { chat, asked, told, calls } = setup([
    stream([{ type: 'thinking', thinking: 'Reading first.' }, { type: 'tool_use', id: 'a', name: 'get_project', input: {} }, { type: 'tool_use', id: 'b', name: 'look', input: { times: [1] } }], 'tool_use'),
    stream([{ type: 'text', text: 'تمام، خلصت' }], 'end_turn'), stream([{ type: 'text', text: 'Yes' }], 'end_turn')
  ], async (name) => name === 'look' ? { images: [{ label: '1 s', data: 'AAAA' }] } : { project: { media: [{ asset: 'x', file: 'C:\\Users\\someone\\film.mp4' }] } });
  assert.deepEqual(await chat.send('Look at it', 'claude-opus-5-6'), {});
  assert.deepEqual(calls.map(([name]) => name), ['get_project', 'look']);
  const [first, second] = asked;
  assert.equal(first.headers['x-api-key'], 'sk-ant-api-test-test-test');
  assert.equal(first.body.stream, true);
  assert.ok(!first.body.tools.some(({ name }) => ['open_project', 'check_job'].includes(name)));
  assert.ok(first.body.tools.some(({ name }) => name === 'check_video'), 'video checks are available in the prompt assistant');
  assert.deepEqual(second.body.messages.slice(0, 1), first.body.messages);
  assert.deepEqual([second.body.system, second.body.tools], [first.body.system, first.body.tools]);
  assert.deepEqual(second.body.messages[1].content[0], { type: 'thinking', thinking: 'Reading first.', signature: 'sig' });
  const [project, look] = second.body.messages[2].content;
  assert.ok(!JSON.stringify(project).includes('someone'));
  assert.equal(look.content[1].source.data, 'AAAA');
  assert.equal(told.filter(({ type }) => type === 'text').map(({ text }) => text).join(''), 'تمام، خلصت');
  // 1000 read, 1000 saved, 10000 known and 2000 written tokens, twice.
  assert.ok(Math.abs(told.filter(({ type }) => type === 'cost').at(-1).cost - 2 * (0.004 + 0.005 + 0.002 + 0.04)) < 1e-9);
  await chat.send('Sure?', 'claude-opus-5-6');
  assert.deepEqual(asked[2].body.messages.slice(0, 3), second.body.messages);
});

test('bad tool calls never run', async () => {
  const { chat, asked, calls } = setup([
    stream([{ type: 'tool_use', id: 'a', name: 'edit_project', json: '{"revision": 1, "summ' }, { type: 'tool_use', id: 'b', name: 'edit_project', input: { revision: 1, summary: 'x' } },
      { type: 'tool_use', id: 'c', name: 'look', input: { times: ['1'] } }, { type: 'tool_use', id: 'd', name: 'open_project', input: {} }], 'tool_use'),
    stream([{ type: 'tool_use', id: 'e', name: 'undo_last_edit', input: {} }], 'max_tokens'), stream([{ type: 'text', text: 'ok' }], 'end_turn')
  ]);
  assert.deepEqual(await chat.send('Go', 'claude-sonnet-5-6'), {});
  assert.deepEqual(calls, []);
  const results = asked[1].body.messages.at(-1).content;
  assert.deepEqual(results.map(({ tool_use_id: id, is_error: bad }) => [id, bad]), [['a', true], ['b', true], ['c', true], ['d', true]]);
  assert.match(results[0].content, /INVALID_JSON/);
  assert.match(results[1].content, /edits is missing/);
  assert.equal(asked[2].body.messages.at(-1).content[0].is_error, true);
});

test('parts of a declined answer are not sent back', async () => {
  const { chat } = setup([stream([{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Hal' }, { type: 'tool_use', id: 'a', name: 'undo_last_edit', input: {} },
    { type: 'fallback', from: { model: 'claude-opus-5-6' }, to: { model: 'claude-opus-4-8' } }, { type: 'text', text: 'lo' }], 'end_turn')]);
  await chat.send('Hi', 'claude-opus-5-6');
  assert.deepEqual(chat.history()[1].content.map(({ type }) => type), ['text', 'fallback', 'text']);
});

test('the chat tries again when Claude is busy, and gives a failed question back', async () => {
  const busy = setup([refuse(529, 'overloaded_error'), stream([{ type: 'text', text: 'ha' }], 'x', { broken: true }), stream([{ type: 'text', text: 'Hello' }], 'end_turn')]);
  assert.deepEqual(await busy.chat.send('Hi', 'claude-opus-5-6'), {});
  assert.equal(busy.told.filter(({ type }) => type === 'again').length, 2);
  assert.deepEqual(busy.chat.history()[1].content, [{ type: 'text', text: 'Hello' }]);

  const wrong = setup([refuse(401, 'authentication_error')]);
  const answer = await wrong.chat.send('Hi', 'claude-opus-5-6');
  assert.match(answer.problem, /did not accept/);
  assert.equal(answer.text, 'Hi');
  assert.equal(wrong.asked.length, 1);
  assert.deepEqual(wrong.chat.history(), []);

  const offline = setup(Array(4).fill(() => { throw new TypeError('fetch failed'); }));
  assert.match((await offline.chat.send('Hi', 'claude-opus-5-6')).problem, /internet/);
});

test('Stop answers every open tool call, and the chat goes on after it', async () => {
  let chat;
  const kit = setup([
    stream([{ type: 'tool_use', id: 'a', name: 'transcribe', input: {} }, { type: 'tool_use', id: 'b', name: 'get_project', input: {} }], 'tool_use'), stream([{ type: 'text', text: 'Fine' }], 'end_turn')
  ], () => { setTimeout(() => chat.stop(), 5); return new Promise(() => {}); });
  ({ chat } = kit);
  assert.deepEqual(await chat.send('Listen', 'claude-opus-5-6'), { stopped: true });
  assert.deepEqual(chat.history().at(-1).content.map(({ tool_use_id: id }) => id), ['a', 'b']);
  assert.deepEqual(await chat.send('Never mind', 'claude-opus-5-6'), {});
  chat.fresh();
  assert.deepEqual(chat.history(), []);
});

test('long jobs are waited for, and files land in the Videos folder', async () => {
  let turn = 0;
  const { chat, asked, calls, told } = setup([stream([{ type: 'tool_use', id: 'a', name: 'export_video', input: { file: 'My film.mp4' } }], 'tool_use'), stream([{ type: 'text', text: 'Done' }], 'end_turn')],
    async (name, args) => ++turn < 3 ? { status: 'running' } : { status: 'done', file: path.resolve('/Videos/My film.mp4') });
  await chat.send('Export', 'claude-opus-5-6');
  assert.deepEqual(calls.map(([name]) => name), ['export_video', 'check_job', 'check_job']);
  assert.equal(calls[0][1].file, path.join(path.resolve('/Videos'), 'My film.mp4'));
  assert.equal(told.find(({ type }) => type === 'file').name, 'My film.mp4');
  assert.equal(JSON.parse(asked[1].body.messages.at(-1).content[0].content[0].text).file, 'My film.mp4');
});

test('only a working API key is accepted', async () => {
  const { chat, asked } = setup([refuse(401, 'authentication_error'), new Response('{}')]);
  await assert.rejects(chat.checkKey('claude', 'sk-ant-oat01-aaaaaaaaaaaaaaaaaaaaaaaa'), /not an API key/);
  await assert.rejects(chat.checkKey('claude', 'hello'), /does not look like/);
  assert.equal(asked.length, 0);
  await assert.rejects(chat.checkKey('claude', 'sk-ant-api03-aaaaaaaaaaaaaaaaaaaa'), /did not accept/);
  await chat.checkKey('claude', 'sk-ant-api03-aaaaaaaaaaaaaaaaaaaa');
});
