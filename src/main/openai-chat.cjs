// Answers from OpenAI's models, with the person's own OpenAI API key.
// https://developers.openai.com/api/docs/guides/function-calling
const { ChatError, converse, looksLikeKey, nameCard, parsed } = require('./chat-common.cjs');

const name = 'GPT';
// Dollars for a million tokens: read, written, read again from the cache. https://developers.openai.com/api/docs/pricing
const prices = { 'gpt-6.2-sol': [2, 10, 0.1], 'gpt-6.3-astra': [8, 40, 0.4], 'gpt-6.1-terra': [1, 5, 0.05] };
const models = Object.keys(prices);
// Above this many tokens read, the whole request costs more.
const longRequest = 272000;
const moneyCodes = /^(credit_balance_exhausted|insufficient_quota|.+_(spend|usage)_limit_exceeded)$/;
const declined = `${name}'s safety check stopped this answer. Try asking in another way.`;

async function refused(response) {
  const { error } = await response.json().catch(() => ({}));
  const { code, type, message } = error ?? {};
  const money = moneyCodes.test(code) || type === 'insufficient_quota';
  const again = !money && ([408, 409, 429].includes(response.status) || response.status >= 500);
  const words = response.status === 401 ? 'OpenAI did not accept your API key. Remove it in the chat settings and add a new one.'
    : money ? 'Your OpenAI account has no credit left, or it reached its spending limit. Add credit on platform.openai.com, under Billing.'
      : response.status === 429 ? 'Your OpenAI account is at its limit for now. Wait a minute and try again.'
        : again ? `${name} is busy right now. Try again in a moment.`
          : code === 'context_length_exceeded' || response.status === 413 ? 'This chat is too long. Start a new one.'
            : code === 'model_not_found' ? 'Your OpenAI account cannot use this model. Choose another one below.'
              : `${name} could not answer: ${message ?? `error ${response.status}`}`;
  const wait = Number(response.headers.get('retry-after-ms')) || Number(response.headers.get('retry-after')) * 1000 || 0;
  return new ChatError(words, { again, wait });
}

function costOf({ input_tokens: all = 0, output_tokens: written = 0, input_tokens_details: { cached_tokens: known = 0, cache_write_tokens: saved = 0 } = {} }, model) {
  const [read, write, again] = prices[model];
  const [more, longer] = all > longRequest ? [2, 1.5] : [1, 1];
  return (((all - known - saved) * read + saved * read * 1.25 + known * again) * more + written * write * longer) / 1e6;
}

function createOpenAI({ fetch, url = 'https://api.openai.com', key, tell, tools, system, effort = 'medium' }) {
  const headers = (value) => ({ authorization: `Bearer ${value}` });
  // The instructions go first in the conversation. In their own field, newer models charge the full price for them every time.
  const opening = { role: 'developer', content: [{ type: 'input_text', text: system }] };
  const functions = tools.map(({ name: tool, description, schema }) => ({ type: 'function', name: tool, description, parameters: schema, strict: false }));

  async function checkKey(value) {
    if (/^sk-ant-/.test(value)) throw new ChatError('This is a Claude key. Choose Claude above, then paste it again.');
    if (/^sk-admin-/.test(value)) throw new ChatError('This is an admin key. Create a normal API key on platform.openai.com.');
    if (!/^sk-/.test(value) || !looksLikeKey(value)) throw new ChatError('This does not look like an API key. Copy the whole key, it starts with sk-.');
    const response = await nameCard({ fetch, name: 'OpenAI', url: `${url}/v1/models/${models[0]}`, headers: headers(value) });
    if (response.status === 401) throw new ChatError('OpenAI did not accept this key. Copy it again, or create a new one.');
    if (response.ok) return;
    const problem = await response.clone().json().catch(() => ({}));
    // A key with few rights may not read name cards and can still answer.
    if (response.status === 403 && !/country|region|territory/i.test(`${problem.error?.code} ${problem.error?.message}`)) return;
    throw await refused(response);
  }

  async function answerOnce(list, model, signal) {
    const items = [];
    const notes = new Set();
    const finish = (response, end) => {
      let kept = items.filter(Boolean);
      if (end === 'length') {
        // Half a tool call cannot be answered, and thoughts without what they led to cannot be sent back.
        kept = kept.filter(({ type, status }) => type !== 'function_call' || status === 'completed');
        while (kept.at(-1)?.type === 'reasoning') kept.pop();
      }
      const calls = kept.filter(({ type }) => type === 'function_call').map((item) => ({ id: item.call_id, name: item.name, ...parsed(item.arguments) }));
      const usage = response.usage ?? {};
      return { items: kept, calls, end: end ?? (calls.length ? 'tools' : 'done'), cost: costOf(usage, model), size: usage.input_tokens ?? 0,
        text: kept.filter(({ type }) => type === 'message').flatMap(({ content }) => content).map(({ text, refusal }) => text ?? refusal ?? '').join('\n') };
    };
    const value = await key('openai');
    return converse({ fetch, name, url: `${url}/v1/responses`, signal, refused,
      options: { headers: { ...headers(value), 'content-type': 'application/json' },
        body: JSON.stringify({ model, stream: true, store: false, include: ['reasoning.encrypted_content'], max_output_tokens: 64000,
          reasoning: { effort }, ...(functions.length && { tools: functions }), input: [opening, ...list] }) },
      take(event) {
        const { type, item, response } = event;
        if (type === 'response.output_item.added') {
          if (item.type === 'function_call') tell({ type: 'preparing', name: item.name });
          if (item.phase === 'commentary') notes.add(event.output_index);
        } else if (type === 'response.output_text.delta' || type === 'response.refusal.delta') {
          tell({ type: notes.has(event.output_index) ? 'note' : 'text', text: event.delta, block: `${event.output_index}.${event.content_index}` });
        } else if (type === 'response.output_item.done') items[event.output_index] = item;
        else if (type === 'response.completed') return finish(response);
        else if (type === 'response.incomplete') {
          const reason = response.incomplete_details?.reason;
          if (reason === 'max_output_tokens') return finish(response, 'length');
          return { ...finish(response), problem: reason === 'content_filter' ? declined : `The answer from ${name} broke off. Try again.` };
        } else if (type === 'response.failed' || type === 'error') {
          const { code, message } = type === 'error' ? event : response.error ?? {};
          if (moneyCodes.test(code)) throw new ChatError('Your OpenAI account has no credit left, or it reached its spending limit. Add credit on platform.openai.com, under Billing.');
          if (/policy/.test(code) || code === 'invalid_prompt') throw new ChatError(declined);
          if (code === 'context_length_exceeded') throw new ChatError('This chat is too long. Start a new one.');
          if (!code || /server|rate_limit|overloaded|slow_down/.test(code)) throw new ChatError(`${name} is busy right now. Try again in a moment.`, { again: true });
          throw new ChatError(`${name} could not answer: ${message ?? code}`);
        }
      } });
  }

  const asked = (text) => ({ role: 'user', content: [{ type: 'input_text', text }] });
  const answered = (answers) => answers.map(({ id, parts, bad }) => ({ type: 'function_call_output', call_id: id,
    output: typeof parts === 'string' ? `${bad ? 'Error: ' : ''}${parts}`
      : parts.map(({ text, image }) => image ? { type: 'input_image', image_url: `data:image/jpeg;base64,${image}`, detail: 'auto' } : { type: 'input_text', text }) }));

  return { name, models, checkKey, answerOnce, asked, answered };
}

module.exports = { createOpenAI, models };
