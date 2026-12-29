import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
export const working = { make_shorts: 'making shorts', check_video: 'checking the video', editing_guide: 'reading the guide', get_project: 'reading the project', edit_project: 'editing', undo_last_edit: 'undoing its last edit',
  look: 'looking at frames', analyze: 'measuring speech and cuts', transcribe: 'listening to the sound', transcript: 'listening to the sound', import_media: 'importing files',
  add_graphic: 'drawing a graphic', reverse_clip: 'reversing a clip', improve_clip: 'improving a clip', separate_audio: 'taking voice and music apart', fill_room_tone: 'listening for the room', fit_music: 'fitting the music', retouch_faces: 'working on faces', faces: 'working on faces', put_behind_person: 'cutting out the person', person: 'cutting out the person', follow: 'following something', match_color: 'matching colors', white_balance: 'setting the white balance', speak: 'reading a text aloud', clip: 'working on a clip', find_beats: 'listening for the beats', find_looks: 'choosing a look', export: 'exporting the video', export_video: 'exporting the video', save_cover: 'saving a cover', open_project: 'opening a project' };

const apps = {
  app: { name: 'Claude app', family: 'Claude', missing: 'Not found' },
  code: { name: 'Claude Code in a terminal', family: 'Claude', missing: 'Not found, not needed for the app' },
  codex: { name: 'Codex', family: 'Codex', missing: 'Not found' }
};
const both = (names) => names.join(' and ');

// The window that connects the Claude app and Codex: who is linked, and what was done.
export function createClaudePanel({ bridge, message, status }) {
  const dialog = $('claude-dialog');
  const history = [];
  let state;
  let busy = null;

  // Each program tells its own name when it links.
  const linkedNames = (link) => [...new Set((link?.clients ?? []).map((name) => /codex|openai/i.test(name) ? 'Codex' : 'Claude'))].sort();

  function paintButton(link) {
    const names = linkedNames(link);
    for (const button of document.querySelectorAll('.claude-button')) {
      button.classList.toggle('is-linked', names.length > 0);
      button.title = names.length ? `${both(names)} linked to this window` : 'Edit with AI';
    }
  }

  function row(id) {
    const { name, missing } = apps[id];
    const { found, connected } = state[id];
    const on = connected && state.link.on;
    const line = document.createElement('li');
    const mark = document.createElement('i');
    mark.className = 'dynamic-icon';
    mark.innerHTML = icon(on ? 'check' : found ? 'minus' : 'x');
    const label = document.createElement('strong');
    label.textContent = name;
    line.classList.toggle('is-on', on);
    line.append(mark, label);
    if (!found) {
      const note = document.createElement('span');
      note.textContent = missing;
      line.append(note);
      return line;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `button ${on ? 'secondary' : 'primary'}`;
    button.dataset.app = id;
    button.textContent = busy === id ? 'One moment…' : on ? 'Disconnect' : 'Connect';
    button.setAttribute('aria-label', `${button.textContent} ${name}`);
    button.disabled = Boolean(busy);
    button.addEventListener('click', () => run(on ? 'disconnect' : 'connect', id));
    line.append(button);
    return line;
  }

  function nextStep() {
    const { link } = state;
    const linked = linkedNames(link);
    const connected = [...new Set(Object.keys(apps).filter((id) => state[id].connected).map((id) => apps[id].family))];
    const waiting = connected.filter((name) => !linked.includes(name));
    if (linked.length) {
      const ready = `${both(linked)} ${linked.length > 1 ? 'are' : 'is'} linked to this window. Ask for an edit there, for example: "Look at my open Cutroom project and add captions."`;
      return waiting.length ? `${ready} To link ${waiting[0]} too, close it completely and open it again.` : ready;
    }
    if (!connected.length) {
      return link.on ? 'Cutroom is ready. Add it to your app by hand below, then restart that app.'
        : Object.keys(apps).some((id) => state[id].found) ? 'Press Connect next to the app you use. Cutroom adds itself to that app\'s list of local tools and changes nothing else there.'
          : 'Install the Claude app or Codex and open it once. Then come back and press Connect.';
    }
    return !link.on ? 'Editing from other apps is off in this window. Press Connect to turn it on.'
      : `One last step: close ${both(waiting)} completely, also from the icons next to the clock, and open ${waiting.length > 1 ? 'them' : 'it'} again. You only do this once. When it works, you will see "${waiting[0]} is linked" here.`;
  }

  function paint(problem = '') {
    if (!state) return;
    const { link, manual } = state;
    paintButton(link);
    const focus = document.activeElement?.dataset?.app;
    $('claude-apps').replaceChildren(...Object.keys(apps).map(row));
    if (focus) $('claude-apps').querySelector(`[data-app="${focus}"]`)?.focus();
    $('claude-next').textContent = problem || link.problem || nextStep();
    $('claude-next').classList.toggle('is-problem', Boolean(problem || link.problem));
    $('claude-next').classList.toggle('is-linked', link.clients.length > 0 && !problem);
    $('claude-off').hidden = !link.on || Object.keys(apps).some((id) => state[id].connected);
    $('claude-command').textContent = manual.command;
    $('claude-settings').textContent = manual.settings;
    $('codex-settings').textContent = manual.codex;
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

  async function run(action, which) {
    if (busy) return;
    busy = which ?? null;
    paint();
    let problem;
    try { state = await bridge.claude(action, which); } catch (error) { problem = message(error); }
    busy = null;
    paint(problem);
  }

  for (const button of document.querySelectorAll('[data-claude-app]')) button.addEventListener('click', () => { dialog.showModal(); run('status'); });
  $('claude-off').addEventListener('click', () => run('disconnect'));
  $('claude-manual').addEventListener('toggle', () => dialog.scrollTo({ top: dialog.scrollHeight }));
  for (const button of document.querySelectorAll('[data-copy]')) button.addEventListener('click', async () => {
    await bridge.claude('copy', button.dataset.copy);
    // Copying the setup means the user adds it alone, so let the app in.
    state = await bridge.claude('allow');
    paint();
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  });
  bridge?.onClaude('link', (link) => { if (state) state.link = link; paintButton(link); if (dialog.open) paint(); });
  bridge?.onClaude('activity', ({ running }) => status(running ? `AI is ${working[running] ?? 'working'}…` : 'Ready', Boolean(running)));

  return { opened: () => dialog.open, log(text) { history.push({ at: new Date(), text }); if (dialog.open) paint(); } };
}
