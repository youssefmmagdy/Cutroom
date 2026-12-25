// Notes about errors, for finding out what went wrong. They stay in one file on this computer and are never sent anywhere.
const fs = require('node:fs');
const path = require('node:path');

const largest = 1_000_000;

function createLog(file) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.statSync(file).size > largest) fs.renameSync(file, file.replace(/\.log$/, '.old.log'));
  } catch {}
  let last = '';
  let written = 0;
  return { file, write(kind, error) {
    const text = String(error?.stack ?? error).slice(0, 4000);
    // The same error again and again says nothing new.
    if (text === last || written > largest) return;
    last = text;
    const line = `${new Date().toISOString()} ${kind}: ${text}\n`;
    written += line.length;
    try { fs.appendFileSync(file, line); } catch {}
  } };
}

module.exports = { createLog };
