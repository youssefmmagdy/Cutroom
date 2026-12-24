// Finds the Claude apps on this computer and adds or removes Cutroom in their own list of local tools.
const { execFile } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const serverName = 'cutroom';
// Every Windows account gets its own name, so accounts on one computer stay apart.
const pipeName = () => process.env.CUTROOM_PIPE ?? `\\\\.\\pipe\\cutroom-claude-${createHash('sha256').update(os.homedir().toLowerCase()).digest('hex').slice(0, 16)}`;
const exists = (file) => fs.access(file).then(() => true, () => false);
const same = (entry, command) => entry?.command === command.command && JSON.stringify(entry.args ?? []) === JSON.stringify(command.args);

// The Claude app keeps its settings in one of these places, depending on how it was installed.
async function desktopFolders(env) {
  const inside = async (folder, pattern, rest = '') => (await fs.readdir(folder).catch(() => []))
    .filter((name) => pattern.test(name)).map((name) => path.join(folder, name, rest));
  const folders = [
    ...await inside(path.join(env.LOCALAPPDATA, 'Claude-Data'), /^claude_/i),
    ...await inside(path.join(env.LOCALAPPDATA, 'Packages'), /^Claude_/i, 'LocalCache/Roaming/Claude'),
    path.join(env.APPDATA, 'Claude')
  ];
  const used = [];
  for (const folder of folders) {
    if (await exists(path.join(folder, 'claude_desktop_config.json')) || await exists(path.join(folder, 'config.json'))) used.push(folder);
  }
  return used;
}

async function readSettings(file) {
  let content;
  try { content = await fs.readFile(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
  const data = JSON.parse(content.replace(/^\uFEFF/, '') || '{}');
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.mcpServers !== undefined && (typeof data.mcpServers !== 'object' || !data.mcpServers)) throw new Error('unexpected content');
  return data;
}

async function changeSettings(folder, entry) {
  const file = path.join(folder, 'claude_desktop_config.json');
  let data;
  try { data = await readSettings(file); } catch { throw new Error('Cutroom could not read Claude\'s settings file, so it was left alone. Use "Set it up by hand" below.'); }
  const { [serverName]: old, ...others } = data.mcpServers ?? {};
  if (!entry && !old) return;
  if (await exists(file)) await fs.copyFile(file, `${file}.before-cutroom`);
  const temporary = path.join(folder, `.cutroom-${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temporary, JSON.stringify({ ...data, mcpServers: { ...others, ...(entry && { [serverName]: entry }) } }, null, 2), { flag: 'wx', flush: true });
    await fs.rename(temporary, file);
  } finally { await fs.rm(temporary, { force: true }).catch(() => {}); }
}

// Claude Code in a terminal has its own list, which its own command changes.
async function codeProgram(env) {
  const names = ['claude.exe', 'claude.cmd'];
  const folders = [path.join(env.USERPROFILE, '.local/bin'), ...(env.PATH ?? env.Path ?? '').split(path.delimiter).filter((folder) => path.isAbsolute(folder))];
  for (const folder of folders) for (const name of names) if (await exists(path.join(folder, name))) return path.join(folder, name);
  return null;
}

function runCode(program, args) {
  const batch = program.toLowerCase().endsWith('.cmd');
  const quoted = [program, ...args].map((part) => `"${part.replaceAll('"', '')}"`).join(' ');
  return new Promise((resolve, reject) => {
    execFile(batch ? process.env.ComSpec ?? 'cmd.exe' : program, batch ? ['/d', '/s', '/c', `"${quoted}"`] : args,
      { windowsHide: true, timeout: 30000, windowsVerbatimArguments: batch, cwd: os.homedir() }, (error, _out, problem) =>
        error ? reject(new Error(`Claude Code did not accept the change. ${String(problem).trim().split('\n')[0] ?? ''}`.trim())) : resolve());
  });
}

const addArguments = ({ command, args }) => ['mcp', 'add', '--scope', 'user', '--transport', 'stdio', serverName, '--', command, ...args];

// `command` starts this Cutroom as Claude's helper.
function createSetup(command, env = process.env) {
  async function status() {
    const folders = await desktopFolders(env);
    const entries = await Promise.all(folders.map((folder) => readSettings(path.join(folder, 'claude_desktop_config.json')).then((data) => data.mcpServers?.[serverName], () => null)));
    const program = await codeProgram(env);
    const code = await readSettings(path.join(env.USERPROFILE, '.claude.json')).then((data) => data.mcpServers?.[serverName], () => null);
    return {
      app: { found: folders.length > 0, connected: folders.length > 0 && entries.every((entry) => same(entry, command)) },
      code: { found: Boolean(program), connected: Boolean(program) && same(code, command) },
      manual: { command: `claude ${addArguments(command).map((part) => /[\s\\]/.test(part) ? `"${part}"` : part).join(' ')}`,
        settings: JSON.stringify({ mcpServers: { [serverName]: command } }, null, 2) }
    };
  }

  async function change(connected) {
    const folders = await desktopFolders(env);
    const program = await codeProgram(env);
    if (connected && !folders.length && !program) throw new Error('No Claude app was found on this computer. Install Claude from claude.ai/download, open it once, then press Connect again.');
    for (const folder of folders) await changeSettings(folder, connected ? command : null);
    if (program) {
      const current = await readSettings(path.join(env.USERPROFILE, '.claude.json')).then((data) => data.mcpServers?.[serverName], () => null);
      if (current && !(connected && same(current, command))) await runCode(program, ['mcp', 'remove', '--scope', 'user', serverName]);
      if (connected && !same(current, command)) await runCode(program, addArguments(command));
    }
    return status();
  }

  return { status, connect: () => change(true), disconnect: () => change(false) };
}

module.exports = { createSetup, pipeName };
