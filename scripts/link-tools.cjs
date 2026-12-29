// Gives a new worktree the engines and Electron of the main folder. They are hard links to the same files: they take no space,
// and deleting the worktree leaves the originals alone. Never use junctions here, a cleanup could go through them.
// node scripts/link-tools.cjs
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const here = path.resolve(__dirname, '..');
const main = path.resolve(execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: here, encoding: 'utf8' }).match(/^worktree (.+)$/m)[1]);
const same = (one, other) => one.toLowerCase() === other.toLowerCase();

function link(from, to) {
  fs.mkdirSync(to, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const [source, target] = [path.join(from, entry.name), path.join(to, entry.name)];
    if (entry.isDirectory()) count += link(source, target);
    else if (!fs.existsSync(target)) { fs.linkSync(source, target); count++; }
  }
  return count;
}

if (same(here, main)) console.log('This is the main folder. It has everything already.');
else for (const name of ['vendor/ffmpeg', 'vendor/vision', 'vendor/whisper', 'node_modules/electron']) {
  const from = path.join(main, name);
  console.log(fs.existsSync(from) ? `${name}: ${link(from, path.join(here, name))} new links` : `${name}: not in the main folder`);
}
