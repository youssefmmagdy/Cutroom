// Stops the build when the installer has grown over its limit, so that nobody notices it only after publishing.
// electron-builder calls it at the end. By hand: node scripts/check-size.cjs <installer.exe>
const fs = require('node:fs');
const path = require('node:path');

const limit = 150;

function check(files) {
  for (const file of files.filter((name) => name.endsWith('.exe'))) {
    const size = fs.statSync(file).size / 1024 ** 2;
    console.log(`${path.basename(file)}: ${size.toFixed(1)} MB, limit ${limit} MB`);
    if (size > limit) throw new Error('The installer is too big. Look at what is new, or raise the limit in scripts/check-size.cjs on purpose.');
  }
}

module.exports = async ({ artifactPaths }) => check(artifactPaths);
if (require.main === module) check(process.argv.slice(2));
