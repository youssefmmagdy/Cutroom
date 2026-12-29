// Exports run one after another while the editor stays free. Each one keeps the project as it was when it was added.
const { randomUUID } = require('node:crypto');
const path = require('node:path');

// Trouble with the file itself, in plain words. Everything else keeps its own message.
function plainTrouble(error, file) {
  const text = `${error?.code ?? ''} ${error?.message ?? error}`;
  if (/ENOSPC|no space left/i.test(text)) return new Error('The disk is full. Make room or choose another drive, and export again.');
  if (/^(EPERM|EBUSY|EACCES)/.test(text)) return new Error(`Windows did not let Cutroom write “${path.basename(file)}”. Close the program that has it open, or choose another name, and export again.`);
  return error;
}

const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

// `write` makes one file. `ready` is waited for before each one starts. `changed` hears about every step.
function createExports({ write, ready = async () => {}, changed = () => {} }) {
  const items = new Map();
  let last = Promise.resolve();
  let told = 0;
  const waiting = ({ state }) => state === 'waiting' || state === 'running';

  function list() {
    return [...items.values()].map(({ id, file, state, fraction, started, error }) => {
      const passed = started ? (Date.now() - started) / 1000 : 0;
      return { id, file, name: path.basename(file), state, fraction, error,
        ...(state === 'running' && passed > 3 && fraction > 0.02 && { left: passed / fraction * (1 - fraction) }) };
    });
  }
  function tell(always = true) {
    if (!always && Date.now() - told < 200) return;
    told = Date.now();
    changed(list());
  }

  async function run(item, job, advance) {
    const { signal } = item.controller;
    if (!signal.aborted) await ready();
    if (signal.aborted) throw new Error('Operation cancelled.');
    Object.assign(item, { state: 'running', started: Date.now() });
    tell();
    await write({ ...job, file: item.file, signal, advance(fraction) {
      item.fraction = Math.max(item.fraction, Math.min(1, fraction));
      advance(item.fraction);
      tell(false);
    } });
  }

  // Adds an export to the list. `work` ends when its file is finished, and fails when it is not.
  function add(file, job, { controller = new AbortController(), advance = () => {} } = {}) {
    if ([...items.values()].some((item) => waiting(item) && same(item.file, file))) throw new Error('An export to this file is on the list already. Choose another name.');
    const item = { id: randomUUID(), file, state: 'waiting', fraction: 0, controller };
    items.set(item.id, item);
    for (const old of [...items.values()].filter((other) => !waiting(other)).slice(0, -7)) items.delete(old.id);
    const work = last.then(() => run(item, job, advance)).then(() => { Object.assign(item, { state: 'done', fraction: 1 }); }, (trouble) => {
      const error = plainTrouble(trouble, file);
      if (controller.signal.aborted) items.delete(item.id);
      else Object.assign(item, { state: 'failed', error: String(error?.message ?? error).split('\n')[0].slice(0, 300) });
      throw error;
    }).finally(() => tell());
    last = work.catch(() => {});
    tell();
    return { id: item.id, work };
  }

  function cancel(id) {
    const item = items.get(id);
    if (!item) return;
    if (item.state !== 'running') items.delete(id);
    item.controller.abort();
    tell();
  }
  // `stop` ends when the export that was running has removed what it had written.
  return { add, cancel, list, stop: () => { for (const { controller } of items.values()) controller.abort(); return last; },
    clear() { for (const item of items.values()) if (!waiting(item)) items.delete(item.id); tell(); },
    get busy() { return [...items.values()].some(waiting); } };
}

module.exports = { createExports };
