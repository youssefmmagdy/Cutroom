// Shows whether projects still look and sound the same after a change. Opens copies of them in two versions of Cutroom,
// saves pictures and the sound the way an export makes them, and compares both by numbers.
// node scripts/compare-versions.cjs <folder with projects> <folder of the other version> [moments=4] [only=2,5] [sound=off] [parts=2]
// The projects are shared out over parts that run at the same time, twice as many as named here: each part once for each version.
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const here = path.resolve(__dirname, '..');

// The part that runs inside the app, once for each version.
module.exports = async ({ js, pick, wait, options }) => {
  const { dialog } = require('electron');
  let destination;
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination });
  const files = fs.readdirSync(options.copies).filter((name) => name.endsWith('.cutroom')).sort().filter((_, index) => index % Number(options.parts) === Number(options.part));
  const results = {};
  for (const file of files) {
    const id = path.basename(file, '.cutroom');
    const result = results[id] = { pictures: [] };
    try {
      pick(path.join(options.copies, file));
      const opened = await js(`window.compared = await window.cutroom.open(); return { project: window.compared.project, damaged: window.compared.damaged, missing: window.compared.assets?.filter((asset) => asset.missing).length };`);
      const { tracks } = opened.project;
      result.repaired = Boolean(opened.damaged);
      result.missing = opened.missing;
      const length = tracks.find((track) => track.id === 'main').clips.reduce((sum, clip) => sum + (clip.out - clip.in) / (clip.speed ?? 1), 0);
      result.length = length;
      const count = Number(options.moments) || 4;
      for (let index = 0; index < count; index++) {
        destination = path.join(options.out, `${id}-${index}.png`);
        const time = Math.max(0, length * (index + 0.5) / count);
        await js(`await window.cutroom.saveCover(window.compared.project, ${time}, true);`);
        result.pictures.push(destination);
      }
      if (options.sound !== 'off') {
        destination = path.join(options.out, `${id}.wav`);
        const { id: job } = await js(`return await window.cutroom.export(window.compared.project, { format: 'wav', fps: 30, size: 'source', quality: 'standard' });`);
        for (let state = 'waiting'; state !== 'done'; await wait(200)) {
          const item = (await js(`return await window.cutroom.exports('list');`)).find((entry) => entry.id === job);
          state = item?.state;
          if (!item || state === 'failed') throw new Error(item?.error ?? 'The export went away.');
        }
        result.sound = destination;
      }
    } catch (error) { result.trouble = String(error.message).split('\n')[0].slice(0, 200); }
  }
  fs.writeFileSync(path.join(options.out, `results-${options.part}.json`), JSON.stringify(results));
};

const ffmpeg = path.join(here, 'vendor/ffmpeg/ffmpeg.exe');
const raw = async (file, args) => (await promisify(execFile)(ffmpeg, ['-v', 'error', '-i', file, ...args, 'pipe:1'], { encoding: 'buffer', maxBuffer: 2 ** 31, windowsHide: true })).stdout;

// The largest and the average difference of two pictures, from 0 to 255, and the part of the pixels that differ clearly.
async function pictureDifference(one, other) {
  const [a, b] = await Promise.all([one, other].map((file) => raw(file, ['-f', 'rawvideo', '-pix_fmt', 'rgb24'])));
  if (a.length !== b.length) return { size: true };
  let [most, sum, clear] = [0, 0, 0];
  for (let index = 0; index < a.length; index++) {
    const gap = Math.abs(a[index] - b[index]);
    if (gap > most) most = gap;
    sum += gap;
    if (gap > 8) clear++;
  }
  return { most, average: sum / a.length, clear: clear / a.length };
}
// The loudest difference of two sounds, from 0 to 1, and how much longer the other one is.
async function soundDifference(one, other) {
  const [a, b] = (await Promise.all([one, other].map((file) => raw(file, ['-f', 'f32le', '-ac', '2', '-ar', '48000'])))).map((bytes) => new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length >> 2));
  let most = 0;
  for (let index = 0; index < Math.min(a.length, b.length); index++) most = Math.max(most, Math.abs(a[index] - b[index]));
  return { most, longer: (b.length - a.length) / 96000 };
}

async function compare() {
  const [folder, other, ...rest] = process.argv.slice(2);
  if (!folder || !other) throw new Error('node scripts/compare-versions.cjs <folder with projects> <folder of the other version>');
  const options = Object.fromEntries(rest.map((word) => word.split('=')));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-compare-'));
  const copies = path.join(work, 'copies');
  fs.mkdirSync(copies);
  const only = options.only?.split(',').map(Number);
  fs.readdirSync(folder).filter((name) => name.endsWith('.cutroom')).sort().forEach((name, index) => {
    if (!only || only.includes(index + 1)) fs.copyFileSync(path.join(folder, name), path.join(copies, `${String(index + 1).padStart(2, '0')}.cutroom`));
  });
  if (fs.existsSync(path.join(folder, 'luts'))) fs.cpSync(path.join(folder, 'luts'), path.join(copies, 'luts'), { recursive: true });
  try {
    const parts = Math.min(Number(options.parts) || 2, fs.readdirSync(copies).filter((name) => name.endsWith('.cutroom')).length);
    const [old, now] = await Promise.all([other, here].map(async (app, index) => {
      const out = path.join(work, `version-${index}`);
      fs.mkdirSync(out);
      const results = await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((resolve, reject) => {
        spawn(process.execPath, [path.join(__dirname, 'look.cjs'), __filename, `app=${path.resolve(app)}`, `copies=${copies}`, `out=${out}`, `part=${part}`, `parts=${parts}`,
          `seconds=${options.seconds ?? 540}`, `moments=${options.moments ?? 4}`, `sound=${options.sound ?? 'on'}`], { stdio: 'inherit', windowsHide: true }).on('exit', () => {
          try { resolve(JSON.parse(fs.readFileSync(path.join(out, `results-${part}.json`), 'utf8'))); } catch (error) { reject(error); }
        });
      })));
      return Object.assign({}, ...results);
    }));
    let different = 0;
    for (const id of Object.keys(old).sort()) {
      const [a, b] = [old[id], now[id]];
      const words = [];
      for (let index = 0; index < Math.min(a.pictures.length, b.pictures.length); index++) {
        const gap = await pictureDifference(a.pictures[index], b.pictures[index]);
        if (gap.size) words.push(`picture ${index + 1} has another size`);
        else if (gap.most) words.push(`picture ${index + 1}: at most ${gap.most}, on average ${gap.average.toFixed(3)}, ${(gap.clear * 100).toFixed(2)}% clearly`);
      }
      if (a.sound && b.sound) {
        const gap = await soundDifference(a.sound, b.sound);
        if (gap.most || gap.longer) words.push(`sound: at most ${gap.most.toFixed(5)}, ${gap.longer.toFixed(3)} s longer`);
      }
      if (a.trouble !== b.trouble) words.push(`trouble: “${a.trouble ?? 'none'}” before, “${b.trouble ?? 'none'}” now`);
      if (words.length) different++;
      console.log(`${id}: ${a.length?.toFixed(0) ?? '?'} s, ${Math.min(a.pictures.length, b.pictures.length)} pictures${a.sound && b.sound ? ' and the sound' : ''} compared${a.missing ? `, ${a.missing} files missing` : ''}${a.repaired ? ', repaired' : ''}${a.trouble && a.trouble === b.trouble ? `, both: ${a.trouble}` : ''}: ${words.join('; ') || 'the same'}`);
    }
    console.log(different ? `${different} of ${Object.keys(old).length} projects differ` : `all ${Object.keys(old).length} projects are the same`);
    process.exitCode = different ? 1 : 0;
  } finally { fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); }
}

if (require.main === module && !process.versions.electron) compare();
