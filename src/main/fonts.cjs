// The names of the fonts installed on this computer, read once from Windows.
const { execFile } = require('node:child_process');

const question = '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Add-Type -AssemblyName System.Drawing; '
  + '(New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }';
let names;

function installedFonts() {
  names ??= new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', question], { windowsHide: true, timeout: 20000, encoding: 'utf8' },
      (error, output) => resolve(error ? [] : [...new Set(output.split(/\r?\n/).map((name) => name.trim()).filter(Boolean))]));
  });
  return names;
}

module.exports = { installedFonts };
