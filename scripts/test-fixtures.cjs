// Files and hidden exports for the tests. Everything lives in a temporary folder that goes away afterwards.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { inspect, run } = require('../src/main/media.cjs');

const ffmpeg = path.resolve(__dirname, '../vendor/ffmpeg/ffmpeg.exe');
const canvas = { mode: 'custom', width: 160, height: 96 };
const encode = (args) => run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

// What a finished file holds: { streams, format }.
const probe = async (file) => JSON.parse(await run(ffmpeg.replace('ffmpeg.exe', 'ffprobe.exe'), ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]));

async function fixtures(t) {
  const parent = await fs.realpath(os.tmpdir());
  const directory = await fs.mkdtemp(path.join(parent, 'cutroom-test-'));
  t.after(async () => {
    if (path.dirname(directory) === parent && path.basename(directory).startsWith('cutroom-test-')) {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
  const assets = new Map();
  return {
    assets,
    async create(id, extension, args) {
      const file = path.join(directory, `${id}.${extension}`);
      await encode([...args, file]);
      assets.set(id, await inspect(file, null, directory));
    },
    // Takes a finished file as a source, under a name that the next export does not use.
    async adopt(id, finished) {
      const file = path.join(directory, `${id}${path.extname(finished)}`);
      await fs.rename(finished, file);
      assets.set(id, await inspect(file, null, directory));
    },
    // Exports several projects in one hidden run of the app's drawing engine.
    // `prepare` can put more files into the folder first.
    async exports(jobs, prepare) {
      const files = jobs.map((job, index) => path.join(directory, `${index}.${job.times ? 'json' : job.still || job.preview ? 'png' : ['wav', 'mp3', 'gif', 'webm'].includes(job.format) ? job.format : job.ending ?? 'mp4'}`));
      const [list, answers] = [path.join(directory, 'jobs.json'), path.join(directory, 'answers')];
      await fs.writeFile(list, JSON.stringify(jobs.map((job, index) => ({ canvas, fps: 24, size: 'source', quality: 'high',
        ...job, assets: [...assets], destination: files[index] }))));
      await Promise.all(files.map((file) => fs.rm(file, { force: true })));
      await prepare?.(directory);
      const env = { ...process.env, CUTROOM_TEST: JSON.stringify({ jobs: list, answers }) };
      delete env.ELECTRON_RUN_AS_NODE;
      await promisify(execFile)(require('electron'), [path.join(__dirname, 'run-exports.cjs'),
        `--user-data-dir=${path.join(directory, 'app')}`], { env, windowsHide: true });
      assert.equal(await fs.readFile(answers, 'utf8'), 'done');
      return files;
    }
  };
}

module.exports = { canvas, encode, ffmpeg, fixtures, probe };
