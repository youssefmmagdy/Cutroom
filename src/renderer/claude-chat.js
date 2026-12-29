import { icon } from './icons.js';
import { working } from './claude-panel.js';
import { dropSkill, keepSkill, ownSkills, skillGroups, skills } from './skills.js';

const $ = (id) => document.getElementById(id);
const modelNames = { 'claude-opus-5-6': 'Opus 5.6, best', 'claude-sonnet-5-6': 'Sonnet 5.6, half the price',
  'gpt-6.2-sol': 'GPT-6.2 Sol', 'gpt-6.3-astra': 'GPT-6.3 Astra, 4× price', 'gpt-6.1-terra': 'GPT-6.1 Terra, ½ price' };
const companies = {
  claude: { name: 'Claude', label: 'Your Claude API key', example: 'sk-ant-…', link: 'Get a key from Anthropic',
    pay: 'You pay Anthropic for what you use. Max, Ultra and Team plans include monthly API credits.',
    privacy: 'Your messages, the project\'s text and the small frames Claude looks at go to Anthropic. Your video files stay on this computer. Windows encrypts the key.' },
  openai: { name: 'OpenAI', label: 'Your OpenAI API key', example: 'sk-…', link: 'Get a key from OpenAI',
    pay: 'You pay OpenAI for what you use. This is separate from a ChatGPT plan. To use that plan, connect Codex below.',
    privacy: 'Your messages, the project\'s text and the small frames GPT looks at go to OpenAI. Your video files stay on this computer. Windows encrypts the key.' }
};

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function mark(name) {
  const element = make('i', 'dynamic-icon');
  element.innerHTML = icon(name);
  return element;
}

// Bold, code and lists. Everything else stays the text as it was written.
function words(target, text) {
  for (const part of text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/)) {
    if (/^\*\*.+\*\*$/.test(part)) target.append(make('strong', '', part.slice(2, -2)));
    else if (/^`.+`$/.test(part)) target.append(make('code', '', part.slice(1, -1)));
    else if (part) target.append(part);
  }
  return target;
}

function formatted(text) {
  const blocks = [];
  let list;
  for (const line of text.split('\n')) {
    const item = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)/.exec(line);
    if (item) {
      const tag = item[1] ? 'OL' : 'UL';
      if (list?.tagName !== tag) { list = make(tag); list.dir = 'auto'; if (item[1]) list.start = item[1]; blocks.push(list); }
      list.append(words(make('li'), item[2]));
      continue;
    }
    list = undefined;
    if (!line.trim()) continue;
    const paragraph = make('p');
    paragraph.dir = 'auto';
    blocks.push(words(paragraph, line.replace(/^#+\s+/, '')));
  }
  return blocks;
}

async function picture({ label, data }, seek) {
  const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  const canvas = make('canvas', bitmap.width > bitmap.height ? 'is-wide' : '');
  const scale = Math.min(1, 168 / bitmap.height);
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const frame = make('button', 'chat-frame');
  frame.type = 'button';
  frame.disabled = !seek;
  if (seek) { frame.title = 'Go to this moment'; frame.addEventListener('click', () => seek(parseFloat(label))); }
  frame.append(canvas, make('span', '', label));
  return frame;
}

// The chat beside the timeline. The key and the conversation live in the main process.
export function createClaudeChat({ bridge, message, flash, seek, lastEdit, undoEdit, watch }) {
  const panel = $('claude-chat');
  const log = $('chat-log');
  const box = $('chat-text');
  const model = $('chat-model');
  let state;
  // The company whose key is being added, and whether the form is open over a working chat.
  let company = 'claude';
  let adding = false;
  let busy = false;
  let round = Date.now();
  let parts = new Map();
  let tools = new Map();
  let line;
  let asked;

  // Stays at the newest line unless the user scrolled up to read.
  function add(element) {
    const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    if (line && element !== line) line.before(element);
    else log.append(element);
    if (follow) log.scrollTop = log.scrollHeight;
    return element;
  }

  function doing(text) {
    if (!line) { line = make('p', 'chat-working'); line.append(make('span', 'chat-pulse'), make('span')); add(line); }
    line.lastChild.textContent = text;
  }

  function paint() {
    const working = Object.keys(companies).filter((id) => state?.[id].ending);
    const hasKey = working.length > 0;
    const form = Boolean(state) && (!hasKey || adding);
    $('chat-setup').hidden = !form;
    if (!hasKey || form) showSkills(false);
    log.hidden = !hasKey || form || !$('chat-skills').hidden;
    $('chat-form').hidden = !hasKey || form;
    if (form) paintSetup(hasKey);
    $('chat-new').disabled = !log.querySelector('.chat-you');
    $('chat-settings').hidden = !hasKey;
    if (!hasKey) $('chat-options').hidden = true;
    $('chat-keys').replaceChildren(...hasKey ? Object.keys(companies).map(keyRow) : []);
    paintModels(working);
    $('chat-ideas').hidden = Boolean(log.querySelector('.chat-you'));
    $('chat-send').hidden = busy;
    $('chat-stop').hidden = !busy;
    $('chat-send').disabled = !box.value.trim();
    box.style.height = 'auto';
    box.style.height = `${Math.min(150, box.scrollHeight + 2)}px`;
  }

  // The list of ready requests takes the place of the conversation while somebody chooses.
  function showSkills(open) {
    const list = $('chat-skills');
    if (list.hidden === !open) return;
    list.hidden = !open;
    $('chat-skills-toggle').setAttribute('aria-expanded', String(open));
    if (open) { paintSkills(); list.scrollTop = 0; }
  }

  function skillRow(name, detail, text, own) {
    const row = make('div', own ? 'chat-skill is-own' : 'chat-skill');
    const button = make('button');
    button.type = 'button';
    button.append(make('strong', '', name), ...(detail ? [make('span', '', detail)] : []));
    button.dir = 'auto';
    button.title = text;
    button.addEventListener('click', () => {
      box.value = text;
      showSkills(false);
      paint();
      box.focus();
      box.setSelectionRange(text.length, text.length);
    });
    row.append(button);
    if (own) {
      const remove = make('button', 'icon-button');
      remove.type = 'button';
      remove.title = 'Remove this request';
      remove.setAttribute('aria-label', `Remove “${name}”`);
      remove.append(mark('x'));
      remove.addEventListener('click', () => { dropSkill(localStorage, text); paintSkills(); });
      row.append(remove);
    }
    return row;
  }

  function paintSkills() {
    const own = ownSkills(localStorage);
    const written = box.value.trim();
    const keep = make('button', 'chat-link', 'Save my message as a request');
    keep.id = 'chat-keep-skill';
    keep.type = 'button';
    keep.addEventListener('click', () => { keepSkill(localStorage, written); paintSkills(); });
    const saved = !written || own.includes(written) || skills.some(({ text }) => text === written);
    $('chat-skills').replaceChildren(...Object.entries(skillGroups).flatMap(([group, title]) =>
      [make('h3', '', title), ...skills.filter((skill) => skill.group === group).map(({ name, detail, text }) => skillRow(name, detail, text))]),
    make('h3', '', 'My own'), ...own.map((text) => skillRow(text.split('\n')[0], '', text, true)),
    ...(saved ? [make('p', '', own.length ? '' : 'Write a request below, then open this list to save it here.')] : [keep]));
  }

  function paintSetup(hasKey) {
    const { label, example, link, pay, privacy } = companies[company];
    for (const button of $('chat-company').children) button.setAttribute('aria-pressed', String(button.dataset.company === company));
    $('chat-key-label').textContent = label;
    $('chat-key').placeholder = example;
    $('chat-get-key').textContent = link;
    $('chat-pay').textContent = pay;
    $('chat-privacy').textContent = privacy;
    $('chat-credits').hidden = company !== 'claude';
    $('chat-back').hidden = !hasKey;
  }

  function keyRow(id) {
    const { ending } = state[id];
    const row = make('li');
    const button = make('button', 'button secondary', ending ? 'Remove key' : 'Add key');
    button.type = 'button';
    button.dataset.key = id;
    button.setAttribute('aria-label', `${button.textContent} for ${companies[id].name}`);
    button.addEventListener('click', () => ending ? forget(id) : open(id));
    row.append(make('span', '', ending ? `${companies[id].name} key ends in ${ending}` : `${companies[id].name}: no key`), button);
    return row;
  }

  // Only models whose company has a key are on offer.
  function paintModels(working) {
    const offered = working.flatMap((id) => state[id].models);
    if ([...model.options].map(({ value }) => value).join() === offered.join()) return;
    model.replaceChildren(...working.map((id) => {
      const group = make('optgroup');
      group.label = companies[id].name;
      group.append(...state[id].models.map((name) => new Option(modelNames[name] ?? name, name)));
      return group;
    }));
    const wanted = localStorage.getItem('claude-model');
    model.value = offered.includes(wanted) ? wanted : offered[0] ?? '';
  }

  function open(id) {
    company = id;
    adding = true;
    $('chat-options').hidden = true;
    $('chat-key').value = '';
    $('chat-key-problem').textContent = '';
    paint();
    $('chat-key').focus();
  }

  async function forget(id) {
    clear();
    state = await bridge.claude('chat-forget', id);
    paint();
  }

  function write({ type, text, block }) {
    let part = parts.get(block);
    if (!part) {
      part = { text: '', element: add(make('div', type === 'note' ? 'chat-note' : 'chat-claude')) };
      parts.set(block, part);
    }
    part.text += text;
    if (part.waiting) return;
    part.waiting = true;
    requestAnimationFrame(() => {
      part.waiting = false;
      const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      part.element.replaceChildren(...formatted(part.text));
      if (follow) log.scrollTop = log.scrollHeight;
    });
  }

  function startTool({ id, name, detail, file }) {
    const element = make('div', 'chat-tool');
    const label = make('span', '', detail || `${working[name] ?? name}`.replace(/^./, (letter) => letter.toUpperCase()));
    label.dir = 'auto';
    element.append(mark('sparkles'), label);
    add(element);
    tools.set(id, { element, name, file });
    doing(`${(working[name] ?? 'working').replace(/^./, (letter) => letter.toUpperCase())}…`);
  }

  async function endTool({ id, images = [], problem }) {
    const tool = tools.get(id);
    if (!tool) return;
    tool.element.classList.toggle('is-problem', Boolean(problem));
    tool.element.firstChild.replaceWith(mark(problem ? 'info' : 'check'));
    if (problem) tool.element.title = problem;
    doing('Thinking…');
    if (tool.name === 'edit_project' && !problem) {
      const edit = lastEdit();
      const button = make('button', 'chat-undo', 'Undo');
      button.type = 'button';
      button.addEventListener('click', () => {
        if (!undoEdit(edit)) { flash('Something was changed after this edit. Undo the later steps first.', true); return; }
        tool.element.classList.add('is-undone');
        button.remove();
        again.remove();
      });
      const again = make('button', 'chat-undo', 'Watch');
      again.type = 'button';
      again.title = 'Show this edit step by step on the timeline';
      again.addEventListener('click', () => { if (!watch(edit)) flash('Nothing from this edit is on the timeline any more.', true); });
      if (edit?.steps?.length) tool.element.append(again);
      if (edit) tool.element.append(button);
    }
    if (images.length) {
      const strip = add(make('div', 'chat-frames'));
      strip.append(...await Promise.all(images.map((image) => picture(image, !tool.file && seek))));
      if (line) log.scrollTop = log.scrollHeight;
    }
  }

  const on = {
    text: write,
    note: write,
    preparing: ({ name }) => doing(name === 'edit_project' ? 'Preparing the edits…' : 'Thinking…'),
    again({ name }) { for (const { element } of parts.values()) element.remove(); parts = new Map(); doing(`${name} is busy. Trying again…`); },
    end,
    tool: startTool,
    'tool-done': endTool,
    cost({ cost, long }) {
      parts = new Map();
      $('chat-cost').textContent = `≈ $${cost < 0.01 ? cost.toFixed(3) : cost.toFixed(2)}`;
      $('chat-cost').title = long ? 'This chat is long, so each message costs more. A new chat is cheaper.' : 'What this chat cost on your API account';
      $('chat-cost').classList.toggle('is-long', long);
    },
    file({ file, name }) {
      const row = make('div', 'chat-tool');
      const button = make('button', 'chat-undo', 'Show in folder');
      button.type = 'button';
      button.addEventListener('click', () => bridge.reveal(file));
      row.append(mark('export'), make('span', '', name), button);
      add(row);
    }
  };

  async function send() {
    const text = box.value.trim();
    if (!text || busy) return;
    const mine = ++round;
    busy = true;
    showSkills(false);
    box.value = '';
    asked = add(make('div', 'chat-you', text));
    asked.dir = 'auto';
    doing('Thinking…');
    log.scrollTop = log.scrollHeight;
    paint();
    try { await bridge.claude('chat-send', text, model.value, mine); } catch (error) { if (mine === round) end({ problem: message(error), text }); }
  }

  function end(result) {
    busy = false;
    line?.remove();
    line = undefined;
    if (result.text) { asked.remove(); for (const { element } of parts.values()) element.remove(); box.value ||= result.text; }
    parts = new Map();
    tools = new Map();
    if (result.problem || result.stopped && !result.text) add(make('p', result.problem ? 'chat-problem' : 'chat-note', result.problem ?? 'Stopped.'));
    log.scrollTop = log.scrollHeight;
    paint();
  }

  function clear() {
    round++;
    busy = false;
    line = undefined;
    parts = new Map();
    tools = new Map();
    log.replaceChildren($('chat-ideas'));
    $('chat-cost').textContent = '';
    paint();
  }

  function fresh() {
    if (!log.querySelector('.chat-you') && !busy) return;
    clear();
    bridge?.claude('chat-new');
  }

  async function toggle(open = panel.hidden) {
    panel.hidden = !open;
    document.body.classList.toggle('with-chat', open);
    $('claude-toggle').setAttribute('aria-expanded', open);
    if (!open) return;
    if (!state) try { state = await bridge.claude('chat-status'); } catch (error) { flash(message(error), true); return; }
    paint();
    ($('chat-setup').hidden ? box : $('chat-key')).focus();
  }

  // Sends a request that a button in the editor made. Without a key the form for it opens, and the request waits in the box.
  async function request(text) {
    if (busy) { flash('The AI chat is still working. Wait for it, or press Stop there.', true); return; }
    await toggle(true);
    box.value = text;
    paint();
    if (!$('chat-form').hidden) send();
  }

  $('claude-toggle').addEventListener('click', () => toggle());
  $('chat-close').addEventListener('click', () => toggle(false));
  $('chat-new').addEventListener('click', fresh);
  $('chat-settings').addEventListener('click', () => { $('chat-options').hidden = !$('chat-options').hidden; });
  $('chat-stop').addEventListener('click', () => { doing('Stopping…'); bridge.claude('chat-stop'); });
  $('chat-form').addEventListener('submit', (event) => { event.preventDefault(); send(); });
  box.addEventListener('input', paint);
  box.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    send();
  });
  model.addEventListener('change', () => localStorage.setItem('claude-model', model.value));
  for (const button of panel.querySelectorAll('[data-skills]')) button.addEventListener('click', () => { showSkills($('chat-skills').hidden); paint(); });
  $('chat-skills').addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); showSkills(false); paint(); box.focus(); } });
  $('chat-ideas').addEventListener('click', (event) => {
    if (event.target.tagName !== 'BUTTON' || event.target.dataset.skills !== undefined) return;
    box.value = event.target.textContent;
    paint();
    box.focus();
  });
  for (const button of panel.querySelectorAll('[data-page]')) button.addEventListener('click', () => bridge.claude('chat-page', button.dataset.page));
  for (const button of $('chat-company').children) button.addEventListener('click', () => {
    company = button.dataset.company;
    $('chat-key-problem').textContent = '';
    paint();
    $('chat-key').focus();
  });
  $('chat-get-key').addEventListener('click', () => bridge.claude('chat-page', `${company}-keys`));
  $('chat-back').addEventListener('click', () => { adding = false; $('chat-key').value = ''; paint(); box.focus(); });
  $('chat-setup').addEventListener('submit', async (event) => {
    event.preventDefault();
    const field = $('chat-key');
    const save = $('chat-save');
    save.disabled = true;
    save.textContent = 'Checking…';
    $('chat-key-problem').textContent = '';
    try {
      const added = company;
      state = await bridge.claude('chat-key', added, field.value);
      field.value = '';
      adding = false;
      // The company just added is the one to talk to.
      localStorage.setItem('claude-model', state[added].models[0]);
      model.replaceChildren();
      paint();
      box.focus();
    } catch (error) { $('chat-key-problem').textContent = message(error); }
    save.disabled = false;
    save.textContent = 'Turn on the chat';
  });
  bridge?.onClaude('chat', (event) => { if (busy && event.round === round) on[event.type]?.(event); });

  // Opens the chat with the beginning of a request, for the rest to be typed.
  async function prepare(text) {
    await toggle(true);
    box.value = text;
    paint();
    if ($('chat-form').hidden) return;
    box.focus();
    box.setSelectionRange(text.length, text.length);
    box.scrollTop = box.scrollHeight;
  }

  return { fresh, request, prepare, toggle };
}
