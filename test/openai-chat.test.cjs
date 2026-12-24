const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { createChat } = require('../src/main/claude-chat.cjs');

const sol = 'gpt-6.2-sol';
const usage = { input_tokens: 12000, input_tokens_details: { cached_tokens: 10000, cache_write_tokens: 1000 }, output_tokens: 2000 };
const thought = { id: 'rs_1', type: 'reasoning', summary: [], encrypted_content: 'secret' };
const says = (text, phase = 'final_answer') => ({ id: 'msg_1', type: 'message', role: 'assistant', status: 'completed', phase, content: [{ type: 'output_text', text, annotations: [] }] });
const uses = (call, name, input, more) => ({ id: `fc_${call}`, type: 'function_call', call_id: call, name, arguments: typeof input === 'string' ? input : JSON.stringify(input), status: 'completed', ...more });

// An answer as OpenAI streams it, cut into small pieces.
function stream(items, end = { type: 'response.completed', response: { usage } }) {
  const events = [{ type: 'response.created', response: {} }];
  items.forEach((item, index) => {
    events.push({ type: 'response.output_item.added', output_index: index, item: { ...item, ...(item.content && { content: [] }), ...(item.arguments && { arguments: '' }) } });
    if (item.type === 'message') for (const delta of item.content[0].text.match(/[\s\S]{1,5}/g)) events.push({ type: 'response.output_text.delta', output_index: index, content_index: 0, delta });
    if (item.type === 'function_call') events.push({ type: 'response.function_call_arguments.delta', output_index: index, delta: item.arguments });
    events.push({ type: 'response.output_item.done', output_index: index, item });
  });
  if (end) events.push(end);
  const bytes = new TextEncoder().encode(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(''));
  return new Response(new ReadableStream({ start(controller) {
    for (let at = 0; at < bytes.length; at += 11) controller.enqueue(bytes.slice(at, at + 11));
    controller.close();
  } }), { status: 200 });
}
const claude = (text) => new Response([{ type: 'message_start', message: { model: 'claude-opus-5-6', usage: {} } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }, { type: 'message_stop' }].map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''));
const refuse = (status, error, headers) => new Response(JSON.stringify({ error: { message: 'words from the API', ...error } }), { status, headers });

function setup(answers, call = async () => ({})) {
  const [asked, told, calls, waits] = [[], [], [], []];
  const chat = createChat({ key: async (company) => `key-of-${company}`, folder: path.resolve('/Videos'), pause: async (ms) => { waits.push(ms); }, tell: (event) => told.push(event),
    call: async (name, args) => { calls.push([name, args]); return call(name, args); },
    fetch: async (url, options) => { asked.push({ url, headers: options.headers, body: options.body && JSON.parse(options.body) }); return answers.shift(); } });
  return { chat, asked, told, calls, waits };
}

test('GPT runs the same tools, and its answers go back as they came', async () => {
  const first = [thought, says('Reading first.', 'commentary'), uses('a', 'get_project', {}), uses('b', 'look', { times: [1] })];
  const { chat, asked, told, calls } = setup([stream(first), stream([says('تمام، خلصت')])],
    async (name) => name === 'look' ? { images: [{ label: '1 s', data: 'AAAA' }] } : { project: { media: [{ asset: 'x', file: 'C:\\Users\\someone\\film.mp4' }] } });
  assert.deepEqual(await chat.send('Look at it', sol), {});
  assert.deepEqual(calls.map(([name]) => name), ['get_project', 'look']);
  const [one, two] = asked;
  assert.equal(one.url, 'https://api.openai.com/v1/responses');
  assert.equal(one.headers.authorization, 'Bearer key-of-openai');
  assert.deepEqual([one.body.store, one.body.stream, one.body.model], [false, true, sol]);
  assert.equal(one.body.input[0].role, 'developer');
  assert.ok(one.body.tools.every(({ type, name, parameters }) => type === 'function' && name && parameters.type === 'object'));
  assert.ok(!one.body.tools.some(({ name }) => ['open_project', 'check_job'].includes(name)));
  assert.deepEqual(two.body.input.slice(0, 6), [...one.body.input, ...first]);
  const [project, look] = two.body.input.slice(6);
  assert.deepEqual([project.type, project.call_id, look.call_id], ['function_call_output', 'a', 'b']);
  assert.ok(!JSON.stringify(project).includes('someone'));
  assert.deepEqual(look.output[1], { type: 'input_image', image_url: 'data:image/jpeg;base64,AAAA', detail: 'auto' });
  assert.equal(told.filter(({ type }) => type === 'text').map(({ text }) => text).join(''), 'تمام، خلصت');
  assert.equal(told.filter(({ type }) => type === 'note').map(({ text }) => text).join(''), 'Reading first.');
  // 1000 new, 1000 saved, 10000 known and 2000 written tokens, twice.
  assert.ok(Math.abs(told.filter(({ type }) => type === 'cost').at(-1).cost - 2 * (0.002 + 0.0025 + 0.001 + 0.02)) < 1e-9);
});

test('a very long GPT request is counted at its higher price', async () => {
  const { chat, told } = setup([stream([says('Hi')], { type: 'response.completed', response: { usage: { input_tokens: 300000, output_tokens: 1000 } } })]);
  await chat.send('Hi', sol);
  const { cost, long } = told.find(({ type }) => type === 'cost');
  assert.ok(Math.abs(cost - (1.2 + 0.015)) < 1e-9);
  assert.equal(long, true);
});

test('bad and unfinished GPT calls never run', async () => {
  const { chat, asked, calls } = setup([stream([uses('a', 'edit_project', '{"revision": 1, "summ'), uses('b', 'edit_project', { revision: 1, summary: 'x' }), uses('c', 'open_project', {})]), stream([says('ok')])]);
  assert.deepEqual(await chat.send('Go', sol), {});
  assert.deepEqual(calls, []);
  const answers = asked[1].body.input.slice(-3).map(({ output }) => output);
  assert.match(answers[0], /^Error: .*INVALID_JSON/);
  assert.match(answers[1], /edits is missing/);
  assert.match(answers[2], /no tool/);

  const cut = { type: 'response.incomplete', response: { usage, incomplete_details: { reason: 'max_output_tokens' } } };
  const half = setup([stream([thought, says('Part one'), { ...thought, id: 'rs_2' }, uses('d', 'undo_last_edit', '{', { status: 'incomplete' })], cut)]);
  assert.match((await half.chat.send('Go', sol)).problem, /go on/);
  assert.deepEqual(half.calls, []);
  assert.deepEqual(half.chat.history().map(({ type, role }) => type === 'message' ? 'message' : type ?? role), ['user', 'reasoning', 'message']);
});

test('GPT problems are explained, and only passing ones are tried again', async () => {
  const busy = setup([refuse(503, { code: 'server_is_overloaded' }, { 'retry-after-ms': '700' }), stream([says('x')], null),
    stream([], { type: 'response.failed', response: { error: { code: 'server_error', message: 'x' } } }), stream([says('Hello')])]);
  assert.deepEqual(await busy.chat.send('Hi', sol), {});
  assert.equal(busy.waits[0], 700);
  assert.deepEqual(busy.told.filter(({ type }) => type === 'again').map(({ name }) => name), ['GPT', 'GPT', 'GPT']);
  for (const [answer, words] of [
    [refuse(429, { type: 'insufficient_quota', code: 'credit_balance_exhausted' }), /no credit left/],
    [refuse(401, { code: 'invalid_api_key' }), /did not accept/],
    [refuse(404, { code: 'model_not_found' }), /cannot use this model/],
    [refuse(400, { code: 'context_length_exceeded' }), /too long/],
    [stream([], { type: 'response.failed', response: { error: { code: 'bio_policy', message: 'x' } } }), /safety check/],
    [stream([], { type: 'error', code: 'insufficient_quota', message: 'x' }), /no credit left/]
  ]) {
    const { chat, asked } = setup([answer]);
    const end = await chat.send('Hi', sol);
    assert.match(end.problem, words);
    assert.equal(end.text, 'Hi');
    assert.equal(asked.length, 1);
    assert.deepEqual(chat.history(), []);
  }
});

test('a switch between Claude and GPT passes on what was said, and each key stays with its company', async () => {
  const { chat, asked } = setup([stream([thought, says('Warm colors fit.')]), refuse(401, {}), claude('Yes, still.'), claude('Sure.'), stream([says('Fine')])]);
  await chat.send('Which colors?', sol);
  assert.match((await chat.send('And now?', 'claude-opus-5-6')).problem, /Anthropic/);
  assert.deepEqual(await chat.send('And now?', 'claude-opus-5-6'), {});
  await chat.send('Really?', 'claude-opus-5-6');
  for (const { url, headers } of asked) {
    const openai = url.startsWith('https://api.openai.com/');
    assert.equal(headers.authorization, openai ? 'Bearer key-of-openai' : undefined);
    assert.equal(headers['x-api-key'], openai ? undefined : 'key-of-claude');
  }
  const [{ content: [{ text }] }] = asked[2].body.messages;
  assert.match(text, /User: Which colors\?\n\nYou: Warm colors fit\.[\s\S]*And now\?$/);
  assert.equal(text.match(/And now\?/g).length, 1);
  assert.ok(!JSON.stringify(asked[2].body.messages).includes('secret'));
  assert.equal(asked[3].body.messages.at(-1).content[0].text, 'Really?');
  await chat.send('Back again', sol);
  assert.match(asked[4].body.input[1].content[0].text, /You: Sure\.[\s\S]*Back again$/);
  chat.fresh();
  assert.deepEqual(chat.history(), []);
});

test('a key is checked only with its own company', async () => {
  const { chat, asked } = setup([refuse(401, {}), new Response('{}'), refuse(403, { code: 'missing_scope' }), refuse(403, { code: 'unsupported_country_region_territory' })]);
  const key = 'sk-proj-aaaaaaaaaaaaaaaaaaaaaaaa';
  await assert.rejects(chat.checkKey('openai', 'sk-ant-api03-aaaaaaaaaaaaaaaaaaaa'), /Choose Claude/);
  await assert.rejects(chat.checkKey('claude', key), /Choose OpenAI/);
  await assert.rejects(chat.checkKey('openai', 'hello'), /does not look like/);
  await assert.rejects(chat.checkKey('toString', key), /Choose Claude or OpenAI/);
  assert.equal(asked.length, 0);
  await assert.rejects(chat.checkKey('openai', key), /did not accept/);
  await chat.checkKey('openai', key);
  await chat.checkKey('openai', key);
  await assert.rejects(chat.checkKey('openai', key), /could not answer/);
  assert.ok(asked.every(({ url }) => url === `https://api.openai.com/v1/models/${sol}`));
});
