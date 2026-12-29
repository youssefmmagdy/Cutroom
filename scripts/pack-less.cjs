// Makes the installer small. electron-builder calls this when the program is ready and before it is packed.
const fs = require('node:fs');
const path = require('node:path');

// The translator of shaders for WebGPU on Direct3D 12. Cutroom draws with WebGL, which has its own.
const unused = ['dxcompiler.dll', 'dxil.dll'];

// FFmpeg and FFprobe hold the same libraries, 106 MB apart. The packer finds that only when it remembers more than that; its usual
// 64 MB are too few. electron-builder has no setting for it.
function rememberMore(megabytes) {
  const packer = require.main.require('app-builder-lib/out/targets/archive');
  const { archive } = packer;
  packer.archive = (format, file, folder, options) => archive(format, file, folder, format === '7z' ? { ...options, dictSize: megabytes } : options);
}

module.exports = async ({ appOutDir }) => {
  for (const name of unused) fs.rmSync(path.join(appOutDir, name), { force: true });
  rememberMore(128);
};
