import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
export const working = { editing_guide: 'reading the guide', get_project: 'reading the project', edit_project: 'editing', undo_last_edit: 'undoing its last edit',
  look: 'looking at frames', analyze: 'measuring speech and cuts', transcribe: 'listening to the sound', transcript: 'listening to the sound', import_media: 'importing files',
  add_graphic: 'drawing a graphic', export: 'exporting the video', export_video: 'exporting the video', save_cover: 'saving a cover', open_project: 'opening a project' };

// The Claude button and its window: connect, see who is linked, and what Claude did.
export function createClaudePanel({ bridge, message, status }) {
  const dialog = $('claude-dialog');
  const history = [];
  let state;
  let busy = false;

  function paintButton(link) {
    const linked = link?.clients.length > 0;
    for (const button of document.querySelectorAll('.claude-button')) {
      button.classList.toggle('is-linked', linked);
      button.title = linked ? 'Claude is linked to this window' : 'Edit with Claude';
    }
  }

  function row(name, { found, connected }, help) {
    const line = document.createElement('li');
    const mark = document.createElement('i');
    mark.className = 'dynamic-icon';
    mark.innerHTML = icon(connected ? 'check' : found ? 'minus' : 'x');
    const label = document.createElement('strong');
    label.textContent = name;
    const note = document.createElement('span');
    note.textContent = connected ? 'Connected' : found ? 'Not connected yet' : help;
    line.classList.toggle('is-on', connected);
    line.append(mark, label, note);
    return line;
  }

  function paint(problem = '') {
    if (!state) return;
    const { app, code, link, manual } = state;
    paintButton(link);
    const connected = app.connected || code.connected;
    const linked = link.clients.length > 0;
    $('claude-apps').replaceChildren(row('Claude app', app, 'Not found on this computer'), row('Claude Code in a terminal', code, 'Not found. You do not need it if you use the app'));
    const next = problem || link.problem || (!connected && link.on ? linked ? 'Claude is linked to this window.' : 'Cutroom is ready. Add it to Claude by hand below, then restart Claude.'
      : !connected ? app.found || code.found ? 'Press Connect. Cutroom adds itself to Claude\'s list of local tools and changes nothing else there.'
        : 'Install Claude from claude.ai/download and open it once. Then come back and press Connect.'
        : !link.on ? 'Editing from Claude is off in this window. Press Connect to turn it on.'
          : linked ? 'Claude is linked to this window. Ask it for an edit, for example: "Look at my open Cutroom project and add captions."'
            : 'One last step: close Claude completely, also from the icons next to the clock, and open it again. You only do this once. When it works, you will see "Claude is linked" here.');
    $('claude-next').textContent = next;
    $('claude-next').classList.toggle('is-problem', Boolean(problem || link.problem));
    $('claude-next').classList.toggle('is-linked', linked && !problem);
    $('claude-connect').hidden = connected && link.on;
    $('claude-disconnect').hidden = !connected && !link.on;
    $('claude-connect').disabled = $('claude-disconnect').disabled = busy;
    $('claude-connect').textContent = busy ? 'Connecting…' : 'Connect';
    $('claude-command').textContent = manual.command;
    $('claude-settings').textContent = manual.settings;
    $('claude-history-section').hidden = !history.length;
    $('claude-history').replaceChildren(...history.slice(-30).reverse().map(({ at, text }) => {
      const line = document.createElement('li');
      const time = document.createElement('time');
      time.textContent = at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const words = document.createElement('span');
      words.dir = 'auto';
      words.textContent = text;
      line.append(time, words);
      return line;
    }));
  }

  async function run(action) {
    if (busy) return;
    busy = Boolean(action !== 'status');
    paint();
    let problem;
    try { state = await bridge.claude(action); } catch (error) { problem = message(error); }
    busy = false;
    paint(problem);
  }

  for (const button of document.querySelectorAll('[data-claude-app]')) button.addEventListener('click', () => { dialog.showModal(); run('status'); });
  $('claude-connect').addEventListener('click', () => run('connect'));
  $('claude-disconnect').addEventListener('click', () => run('disconnect'));
  $('claude-manual').addEventListener('toggle', () => dialog.scrollTo({ top: dialog.scrollHeight }));
  for (const button of document.querySelectorAll('[data-copy]')) button.addEventListener('click', async () => {
    await bridge.claude('copy', button.dataset.copy);
    // Copying the setup means the user adds it alone, so let Claude in.
    state = await bridge.claude('allow');
    paint();
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  });
  bridge?.onClaude('link', (link) => { if (state) state.link = link; paintButton(link); if (dialog.open) paint(); });
  bridge?.onClaude('activity', ({ running }) => status(running ? `Claude is ${working[running] ?? 'working'}…` : 'Ready', Boolean(running)));

  return { opened: () => dialog.open, log(text) { history.push({ at: new Date(), text }); if (dialog.open) paint(); } };
}
