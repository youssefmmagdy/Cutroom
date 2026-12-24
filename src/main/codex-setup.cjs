// Adds Cutroom to Codex's list of local tools, or takes it out. The Codex app, its command line and its editor plugin share one file.
// https://learn.chatgpt.com/docs/extend/mcp
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const serverName = 'cutroom';
const ours = new RegExp(`^\\s*\\[\\s*mcp_servers\\s*\\.\\s*["']?${serverName}["']?\\s*(\\.|\\])`);
const byHand = 'Cutroom could not safely change Codex\'s settings file, so it was left alone. Use "Set it up by hand" below.';
const strings = (text) => [...text.matchAll(/'([^']*)'|"((?:[^"\\]|\\.)*)"/g)].map(([, plain, escaped]) => plain ?? JSON.parse(`"${escaped}"`));

const block = ({ command, args }) => [
  `[mcp_servers.${serverName}]`,
  `command = ${JSON.stringify(command)}`,
  `args = [${args.map((item) => JSON.stringify(item)).join(', ')}]`,
  // Codex hands on only some of Windows' own values, and Cutroom needs these to find its window.
  'env_vars = ["USERPROFILE", "APPDATA", "LOCALAPPDATA", "SystemRoot", "TEMP", "TMP"]',
  'startup_timeout_sec = 30',
  'tool_timeout_sec = 120'
];

// The file in parts, one for each [heading]. Everything that is not Cutroom's goes back exactly as it was.
function sections(text) {
  const parts = [[]];
  let open = null;
  for (const line of text.split('\n')) {
    if (open) { if (line.includes(open)) open = null; } else {
      if (/^\s*\[.*\]\s*(#.*)?$/.test(line)) parts.push([]);
      const quotes = !/^\s*#/.test(line) && /"""|'''/.exec(line)?.[0];
      if (quotes && line.split(quotes).length % 2 === 0) open = quotes;
    }
    parts.at(-1).push(line);
  }
  return parts;
}

const isMain = ([heading]) => ours.exec(heading)?.[1] === ']';
const isOurs = ([heading]) => ours.test(heading);

function entryOf(text) {
  const part = sections(text).find(isMain);
  if (!part) return null;
  const value = (key) => part.map((line) => new RegExp(`^\\s*${key}\\s*=(.*)`).exec(line)?.[1]).find((found) => found !== undefined) ?? '';
  return { command: strings(value('command'))[0], args: strings(value('args')) };
}

// `command` starts this Cutroom as Codex's helper.
function createCodexSetup(command, env) {
  const folder = env.CODEX_HOME || path.join(env.USERPROFILE, '.codex');
  const file = path.join(folder, 'config.toml');
  const read = () => fs.readFile(file, 'utf8').catch((error) => { if (error.code === 'ENOENT') return ''; throw error; });

  async function status() {
    const found = await fs.stat(folder).then((info) => info.isDirectory(), () => false);
    const entry = found ? await read().then(entryOf).catch(() => null) : null;
    return { found, connected: entry?.command === command.command && JSON.stringify(entry.args) === JSON.stringify(command.args) };
  }

  async function change(connected) {
    const { found, connected: already } = await status();
    if (!found) throw new Error('Codex was not found on this computer. Install it, open it once, then press Connect again.');
    if (connected && already) return;
    let text;
    try { text = await read(); } catch { throw new Error(byHand); }
    const line = text.includes('\r\n') ? '\r\n' : '\n';
    const parts = sections(text.replaceAll('\r\n', '\n'));
    // The same thing can be written in other ways, which only a person should change.
    if (parts.some((part) => part.some((item) => /^\s*mcp_servers\s*(=|\.)/.test(item)) || /^\s*\[\s*mcp_servers\s*\]/.test(part[0]) && part.some((item) => new RegExp(`^\\s*["']?${serverName}\\b`).test(item)))) throw new Error(byHand);
    // What the user allowed Cutroom's tools to do stays when the connection is only repaired.
    const kept = parts.filter((part) => !(connected ? isMain(part) : isOurs(part))).flat().join('\n').trimEnd();
    const next = `${[kept, ...(connected ? [block(command).join('\n')] : [])].filter(Boolean).join('\n\n')}\n`;
    if (text) await fs.copyFile(file, `${file}.before-cutroom`);
    const temporary = path.join(folder, `.cutroom-${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporary, next.replaceAll('\n', line), { flag: 'wx', flush: true });
      await fs.rename(temporary, file);
    } finally { await fs.rm(temporary, { force: true }).catch(() => {}); }
  }

  return { status, change, manual: block(command).join('\n') };
}

module.exports = { createCodexSetup };
