const { spawn } = require('node:child_process');
const path = require('node:path');

const clips = [
  { key: 'basalt', name: 'Basalt coast', frames: 504, move: '.48+on/4800' },
  { key: 'surf', name: 'Atlantic surf', frames: 288, move: '.67-on/2100' },
  { key: 'headland', name: 'Golden headland', frames: 345, move: '.58-on/2500' }
];
const root = path.join(__dirname, '..');
const engine = path.join(root, 'vendor/ffmpeg/ffmpeg.exe');
const destination = (file) => path.join(root, 'assets/sample', file);
const input = process.argv.slice(2);
if (input.length !== clips.length) throw new Error('Pass the basalt, surf and headland source images in order.');

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(engine, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args], { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve() : reject(new Error(`FFmpeg exited with ${code}.`)));
  });
}

Promise.all(clips.map(async (clip, index) => {
  const source = input[index];
  const seconds = String(clip.frames / 30);
  const image = 'scale=2560:1440:force_original_aspect_ratio=increase,crop=2560:1440,setsar=1';
  const pan = `zoompan=z='1.025+on*.00024':x='(iw-iw/zoom)*(${clip.move})':y='(ih-ih/zoom)*.5':d=${clip.frames}:s=1920x1080:fps=30`;
  const waves = `lowpass=f=870,highpass=f=65,volume='0.56+0.26*sin(1.13*t)+0.18*sin(2.37*t)':eval=frame,afade=t=in:d=0.3,afade=t=out:st=${Number(seconds) - 0.3}:d=0.3`;
  await ffmpeg(['-i', source, '-vf', `${image},scale=480:270`, '-frames:v', '1', '-q:v', '2', '-update', '1', destination(`${clip.key}.jpg`)]);
  await ffmpeg(['-filter_threads', '2', '-i', source, '-f', 'lavfi', '-i', `anoisesrc=color=pink:a=0.6:seed=${index + 40}`,
    '-vf', `${image},${pan},format=yuv420p`, '-af', waves, '-t', seconds,
    '-c:v', 'libx264', '-threads', '4', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-ac', '2', '-b:a', '128k',
    '-movflags', '+faststart', destination(`${clip.name}.mp4`)]);
  console.log(`Rendered ${clip.name}`);
})).catch((error) => { console.error(error.message); process.exitCode = 1; });
