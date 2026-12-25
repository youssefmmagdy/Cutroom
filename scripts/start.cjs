const { spawn, spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const tools = [
  { script: 'setup-media.ps1', folder: 'ffmpeg', required: ['ffmpeg.exe', 'ffprobe.exe'] },
  { script: 'setup-captions.ps1', folder: 'whisper', required: [
    'whisper-cli.exe', 'whisper.dll', 'ggml.dll', 'ggml-base.dll', 'ggml-cpu.dll', 'ggml-large-v3-q5_0.bin', 'ggml-silero-v5.1.2.bin'
  ] },
  { script: 'setup-vision.ps1', folder: 'vision', required: [
    'vision_bundle.mjs', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'selfie_multiclass_256x256.tflite', 'face_landmarker.task', 'pose_landmarker_lite.task'
  ] }
];
for (const { script, folder, required } of tools) {
  if (required.every((file) => existsSync(path.join(root, 'vendor', folder, file)))) continue;
  const setup = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, script)],
    { cwd: root, stdio: 'inherit' });
  if (setup.status !== 0) process.exit(setup.status ?? 1);
}
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [root, ...process.argv.slice(2)], { cwd: root, env, stdio: 'inherit' });
child.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
child.on('close', (code) => { process.exitCode = code ?? 1; });
