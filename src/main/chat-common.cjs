// What the chat needs whichever company answers.
class ChatError extends Error {
  constructor(message, { again = false, wait = 0 } = {}) { super(message); this.again = again; this.wait = wait; }
}

const silence = 120000;

async function* events(body) {
  const decoder = new TextDecoder();
  let pending = '';
  for await (const chunk of body) {
    pending += decoder.decode(chunk, { stream: true });
    const parts = pending.split(/\r?\n\r?\n/);
    pending = parts.pop();
    for (const part of parts) {
      const data = part.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5)).join('\n');
      if (data && data.trim() !== '[DONE]') yield JSON.parse(data);
    }
  }
}

// Sends a question and hands over the answer event by event, until `take` returns something. Long silence counts as a lost connection.
async function converse({ fetch, name, url, options, signal, refused, take }) {
  const quiet = new AbortController();
  let timer = setTimeout(() => quiet.abort(), silence);
  try {
    const response = await fetch(url, { ...options, method: 'POST', redirect: 'error', signal: AbortSignal.any([signal, quiet.signal]) });
    if (!response.ok) throw await refused(response);
    for await (const event of events(response.body)) {
      clearTimeout(timer);
      timer = setTimeout(() => quiet.abort(), silence);
      const result = take(event);
      if (result) return result;
    }
    throw new ChatError(`The answer from ${name} broke off. Try again.`, { again: true });
  } catch (error) {
    if (signal.aborted || error instanceof ChatError) throw error;
    throw new ChatError(`Cutroom cannot reach ${name}. Check your internet connection.`, { again: true });
  } finally { clearTimeout(timer); }
}

// Asks for a model's name card, which shows whether a key works.
async function nameCard({ fetch, name, url, headers }) {
  try { return await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20000) }); }
  catch { throw new ChatError(`Cutroom cannot reach ${name}. Check your internet connection.`); }
}

const looksLikeKey = (value) => /^[\x21-\x7e]{20,400}$/.test(value);
const parsed = (json) => { try { return { input: JSON.parse(json || '{}') }; } catch { return { input: {}, broken: json }; } };

module.exports = { ChatError, converse, looksLikeKey, nameCard, parsed };
