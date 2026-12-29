// The programs that work for Cutroom, such as FFmpeg. They start here, so that closing can stop all of them and
// their unfinished files can be removed. Without this they go on unseen and leave their pieces in the temporary folder.
const childProcess = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const running = new Set();
let closing = false;
const watched = (start) => (...args) => {
  if (closing) throw new Error('Cutroom is closing.');
  const child = start(...args);
  running.add(child);
  child.once('close', () => running.delete(child));
  return child;
};
const spawn = watched(childProcess.spawn);
const execFile = watched(childProcess.execFile);

// Ends when all of them are gone and what they worked for had a moment to remove its unfinished files.
async function stopHelpers() {
  closing = true;
  await Promise.all([...running].filter(({ pid, exitCode, signalCode }) => pid && exitCode === null && signalCode === null).map((child) => new Promise((resolve) => {
    child.once('close', resolve);
    child.kill();
  })));
  await new Promise((resolve) => { setTimeout(resolve, 100); });
}

// Work that was cut short, by a power cut for example, leaves its folder behind. Those of earlier days go.
async function tidyTemporary(folder = os.tmpdir(), age = 24 * 3600e3) {
  for (const name of (await fs.readdir(folder).catch(() => [])).filter((entry) => /^cutroom-(export|captions|sound)-[A-Za-z\d]{6}$/.test(entry))) {
    const place = path.join(folder, name);
    const stat = await fs.stat(place).catch(() => null);
    if (stat?.isDirectory() && Date.now() - stat.mtimeMs > age) await fs.rm(place, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { execFile, spawn, stopHelpers, tidyTemporary };
