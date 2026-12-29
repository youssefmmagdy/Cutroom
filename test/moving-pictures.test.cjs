const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { ffmpeg, fixtures } = require('../scripts/test-fixtures.cjs');
const { run, inspect } = require('../src/main/media.cjs');
const { cleanMoving, movingFrame, readMoving } = require('../src/renderer/moving-pictures.js');

// Six pictures: the left half has a color of its own in each, the right half is see-through. The third one stays twice as long.
const colors = [[230, 20, 20], [20, 200, 20], [30, 30, 230], [230, 230, 20], [20, 210, 210], [240, 240, 240]];
const [w, h] = [64, 48];
const raw = Buffer.concat(colors.map((color) => { const picture = Buffer.alloc(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) picture.set([...color, 255], (y * w + x) * 4); return picture; }));
const timing = "setpts='(N+gt(N,2))*0.2/TB'";
const ends = [0.2, 0.4, 0.8, 1, 1.2, 1.4];

async function makePictures(directory) {
  const source = path.join(directory, 'pictures.raw');
  await fs.writeFile(source, raw);
  const input = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-video_size', `${w}x${h}`, '-framerate', '5', '-i', source, '-fps_mode', 'passthrough'];
  const files = { gif: path.join(directory, 'a.gif'), webp: path.join(directory, 'b.webp'), png: path.join(directory, 'c.png') };
  await run(ffmpeg, [...input, '-vf', `${timing},split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=dither=none`, '-loop', '0', files.gif]);
  await run(ffmpeg, [...input, '-vf', timing, '-c:v', 'libwebp_anim', '-lossless', '1', '-loop', '0', files.webp]);
  await run(ffmpeg, [...input, '-vf', timing, '-f', 'apng', '-plays', '0', files.png]);
  return files;
}
const folderOf = async (t) => { const { mkdtemp, rm } = fs; const folder = await mkdtemp(path.join(require('node:os').tmpdir(), 'cutroom-moving-')); t.after(() => rm(folder, { recursive: true, force: true })); return folder; };
const pixels = async (file, time = 0, options = []) => run(ffmpeg, ['-hide_banner', '-loglevel', 'error', ...options, '-ss', String(time), '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
const near = (a, b, by, label) => assert.ok(a.every((value, index) => Math.abs(value - b[index]) <= by), `${label}: ${a} instead of ${b}`);

test('the timing of all three kinds is read, and still or broken files are told apart', async (t) => {
  const folder = await folderOf(t);
  const files = await makePictures(folder);
  for (const [kind, file] of Object.entries(files)) {
    const found = readMoving(await fs.readFile(file));
    assert.deepEqual([found.kind, found.width, found.height, found.ends.length], [kind, w, h, 6]);
    near(found.ends.slice(0, 5), ends.slice(0, 5), 0.011, kind);
    const asset = await inspect(file, null, folder);
    assert.deepEqual([asset.kind, asset.width, asset.height, asset.moving.frames, asset.transparent, asset.duration], ['image', w, h, 6, true, 3600], kind);
    const broken = path.join(folder, `broken.${kind}`);
    const data = await fs.readFile(file);
    await fs.writeFile(broken, data.subarray(0, Math.floor(data.length * 0.6)));
    await assert.rejects(inspect(broken, null, folder), /damaged/, kind);
    await fs.writeFile(broken, Buffer.concat([data.subarray(0, 14), Buffer.alloc(400, 0x55)]));
    await assert.rejects(inspect(broken, null, folder), kind);
  }
  const large = path.join(folder, 'large.gif');
  await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=3000x3000:r=5:d=1', large]);
  await assert.rejects(inspect(large, null, folder), /too large \(3000 × 3000 points\)/);
  // Version 1.33.0 took a moving PNG of any size as a still picture. Its projects still open.
  const old = path.join(folder, 'old.png');
  await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=3000x3000:r=5:d=1', '-f', 'apng', old]);
  await assert.rejects(inspect(old, null, folder), /too large/);
  const opened = await inspect(old, null, folder, true);
  assert.deepEqual([opened.kind, opened.width, opened.moving], ['image', 3000, undefined]);
  const still = path.join(folder, 'still.gif');
  await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=30x30:r=5:d=0.2', still]);
  assert.equal((await inspect(still, null, folder)).moving, undefined);
});

test('a clip shows the right picture at its speed, once or again and again', () => {
  const facts = { ends, length: 1.4 };
  const at = (moving, ...times) => times.map((time) => movingFrame({ moving }, time, facts));
  assert.deepEqual(at({}, 0, 0.2, 0.39, 0.4, 0.79, 0.8, 1.39, 1.4, 2.85), [0, 1, 1, 2, 2, 3, 5, 0, 0].map((value, index) => index === 8 ? movingFrame({ moving: {} }, 0.05, facts) : value));
  assert.deepEqual(at({ once: true }, -1, 0.5, 1.3, 1.4, 99), [0, 2, 5, 5, 5]);
  assert.deepEqual(at({ pace: 2 }, 0.1, 0.2, 0.4), [1, 2, 3]);
  assert.deepEqual(at({ pace: 0.5 }, 0.3, 0.4, 1.7), [0, 1, 3]);
  assert.deepEqual(at(undefined, 0.5, 1), [0, 0], 'clips of older projects stand still');
  assert.deepEqual([cleanMoving({}), cleanMoving({ pace: 99, once: 'yes' }), cleanMoving({ pace: 1, once: true }), cleanMoving(null)], [{}, { pace: 10 }, { once: true }, undefined]);
});

test('preview and export show the same picture at the same moment', async (t) => {
  const { assets, create, exports } = await fixtures(t);
  const folder = await folderOf(t);
  const files = await makePictures(folder);
  for (const [kind, file] of Object.entries(files)) assets.set(kind, await inspect(file, null, folder));
  await create('ground', 'png', ['-f', 'lavfi', '-i', 'color=0x505050:s=160x96', '-frames:v', '1']);
  const base = { muted: false, volume: 1 };
  const track = (id, clip) => ({ id, kind: 'video', name: id, locked: false, hidden: false, muted: false, clips: [{ ...base, id: `c-${id}`, ...clip }] });
  const place = (x, y) => ({ x, y, scale: 0.45, tall: 1, angle: 0, opacity: 1, fit: 'fit', left: 0, top: 0, right: 0, bottom: 0, flipX: false, flipY: false });
  const project = { captions: [], transitions: [], tracks: [
    { ...track('main', { assetId: 'ground', in: 0, out: 3 }), clips: [{ ...base, id: 'c-main', assetId: 'ground', in: 0, out: 3 }] },
    track('gif', { assetId: 'gif', start: 0, in: 0.5, out: 3.3, moving: {}, transform: place(-0.3, -0.25) }),
    track('webp', { assetId: 'webp', start: 0.2, in: 0, out: 2.6, moving: { pace: 2.5 }, transform: place(0.2, -0.25) }),
    track('png', { assetId: 'png', start: 0, in: 0, out: 3, moving: { pace: 0.5, once: true }, transform: place(-0.3, 0.25), mask: { shape: 'circle', x: -0.25, y: 0, width: 0.4, height: 0.4, angle: 0, feather: 0, round: 0 } }),
    track('still', { assetId: 'gif', start: 0, in: 0, out: 3, transform: place(0.2, 0.25) })
  ].reverse() };
  const fps = 10;
  // Not in order, as when a person jumps around.
  const times = [0, 2.9, 1.1, 0.3, 0.4, 2, 1.9, 1, 2.6, 0.7];
  const canvas = { mode: 'custom', width: 160, height: 96, background: '#000000' };
  const [seen, ...stills] = await exports([{ ...project, canvas, times }, ...times.map((time) => ({ ...project, canvas, still: true, time, fps, size: 'source' }))]);
  const { pictures, issues, width } = JSON.parse(await fs.readFile(seen, 'utf8'));
  assert.deepEqual(issues, []);
  assert.equal(width, 160);
  const spot = (data, x, y) => [...data.slice((y * 160 + x) * 4, (y * 160 + x) * 4 + 3)];
  const expected = { gif: [18, 24, (time) => movingFrame({ moving: {} }, time + 0.5, { ends, length: 1.6 })], webp: [98, 24, (time) => time < 0.2 ? -1 : movingFrame({ moving: { pace: 2.5 } }, time - 0.2, { ends, length: 1.6 })],
    png: [20, 72, (time) => movingFrame({ moving: { pace: 0.5, once: true } }, time, { ends, length: 1.6 })], still: [98, 72, () => 0] };
  const lengths = Object.fromEntries(['gif', 'webp', 'png'].map((kind) => [kind, assets.get(kind).moving.length]));
  for (const [index, time] of times.entries()) {
    const exported = await pixels(stills[index]);
    for (const [name, [x, y]] of Object.entries(expected)) {
      const kind = name === 'still' ? 'gif' : name;
      const clip = project.tracks.find(({ id }) => id === name).clips[0];
      const picture = time < clip.start || time >= clip.start + clip.out - clip.in ? null : movingFrame(clip, clip.in + time - clip.start, { ends: ends.map((end, at) => at === 5 ? lengths[kind] : end), length: lengths[kind] });
      const color = picture === null ? [80, 80, 80] : colors[picture];
      near(spot(pictures[index], x, y), color, 12, `preview ${name} at ${time}`);
      near(spot(exported, x, y), color, 12, `export ${name} at ${time}`);
      near(spot(pictures[index], x + 22, y), [80, 80, 80], 4, `${name} is see-through in the preview at ${time}`);
      near(spot(exported, x + 22, y), [80, 80, 80], 4, `${name} is see-through in the export at ${time}`);
    }
  }
});

test('a long and large file is never held in memory as a whole', async (t) => {
  const { assets, exports } = await fixtures(t);
  const folder = await folderOf(t);
  const file = path.join(folder, 'long.gif');
  await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=800x800:r=20:d=4', file]);
  assets.set('long', await inspect(file, null, folder));
  const [seen] = await exports([{ tracks: [], canvas: { width: 160, height: 96 }, times: [], walk: 'long' }]);
  const { walked } = JSON.parse(await fs.readFile(seen, 'utf8'));
  t.diagnostic(JSON.stringify(walked));
  assert.equal(walked.pictures, 80);
  assert.ok(walked.backwards < walked.forwards * 40, 'going back does not start over for every picture');
  assert.ok(walked.most <= 40e6 && walked.most >= 4e6, `${walked.most} bytes`);
});

test('a broken picture in the middle shows the last good one, in the preview and in the export', async (t) => {
  const { assets, exports } = await fixtures(t);
  const folder = await folderOf(t);
  const data = await fs.readFile((await makePictures(folder)).webp);
  let at = -1;
  for (let turn = 0; turn < 4; turn++) at = data.indexOf('ANMF', at + 1);
  data.fill(0xff, at + 40, at + 8 + data.readUInt32LE(at + 4));
  const file = path.join(folder, 'middle.webp');
  await fs.writeFile(file, data);
  assets.set('bad', await inspect(file, null, folder));
  const project = { captions: [], transitions: [], tracks: [{ id: 'main', kind: 'video', name: 'V', clips: [{ id: 'c1', assetId: 'bad', in: 0, out: 1.4, muted: false, volume: 1, moving: {} }] }] };
  const [seen, still, after] = await exports([{ ...project, canvas: { width: 160, height: 96 }, times: [0.9, 1.1] }, ...[0.9, 1.1].map((time) => ({ ...project, still: true, time, fps: 10 }))]);
  const { pictures, issues } = JSON.parse(await fs.readFile(seen, 'utf8'));
  assert.deepEqual(issues, []);
  const middle = (picture) => [...picture.slice((48 * 160 + 40) * 4, (48 * 160 + 40) * 4 + 3)];
  for (const [index, file, color] of [[0, still, colors[2]], [1, after, colors[2]]]) {
    near(middle(pictures[index]), color, 12, 'preview');
    near(middle(await pixels(file)), color, 12, 'export');
  }
});

test('an export with a clear background stays see-through around a moving picture', async (t) => {
  const { assets, exports } = await fixtures(t);
  const folder = await folderOf(t);
  assets.set('gif', await inspect((await makePictures(folder)).gif, null, folder));
  const clip = { id: 'c1', assetId: 'gif', start: 0, in: 0, out: 1, muted: false, volume: 1, moving: {}, transform: { x: 0, y: 0, scale: 1, tall: 1, angle: 0, opacity: 1, fit: 'fit', left: 0, top: 0, right: 0, bottom: 0, flipX: false, flipY: false } };
  const [file] = await exports([{ clear: 1, format: 'webm', fps: 10, captions: [], transitions: [], tracks: [{ id: 'main', kind: 'video', name: 'V', clips: [] }, { id: 'up', kind: 'video', name: 'U', clips: [clip] }] }]);
  for (const [time, index] of [[0.05, 0], [0.25, 1], [0.6, 2], [0.85, 3]]) {
    const data = await pixels(file, time, ['-c:v', 'libvpx-vp9']);
    near([...data.subarray((48 * 160 + 40) * 4, (48 * 160 + 40) * 4 + 4)], [...colors[index], 255], 14, `at ${time}`);
    assert.ok(data[(48 * 160 + 120) * 4 + 3] < 8, 'the clear half stays clear');
  }
});

test('the project check and the AI keep the settings of a moving clip', () => {
  const { validatedProject } = require('../src/main/project-check.cjs');
  const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
  const [ball, photo] = [{ id: 'a'.repeat(32), name: 'ball.gif', moving: { frames: 6, length: 1.6 } }, { id: 'b'.repeat(32), name: 'photo.png' }]
    .map((asset) => ({ ...asset, kind: 'image', duration: 3600, width: 64, height: 48 }));
  const assets = new Map([ball, photo].map((asset) => [asset.id, asset]));
  const project = { name: 'Moving', items: [ball.id, photo.id], canvas: { mode: 'custom', width: 1920, height: 1080, background: '#000000' }, rippleOthers: false, captions: [], captionLanguage: 'en', transitions: [],
    tracks: [{ id: 'main', kind: 'video', name: 'V', clips: [], locked: false, hidden: false, muted: false }] };
  const made = applyEdits(project, assets, [{ do: 'add_clip', asset: photo.id }, { do: 'add_clip', asset: ball.id, start: 0, end: 2, moving: { pace: 2, once: true } }, { do: 'add_clip', asset: ball.id, start: 0, end: 2 }]);
  const clips = () => validatedProject(made.project, assets).tracks.flatMap(({ clips }) => clips);
  const byAsset = (id) => clips().filter(({ assetId }) => assetId === id).map(({ moving }) => moving);
  assert.deepEqual(byAsset(photo.id), [undefined]);
  assert.equal(byAsset(ball.id).length, 2);
  assert.ok(byAsset(ball.id).some((moving) => JSON.stringify(moving) === '{"pace":2,"once":true}') && byAsset(ball.id).some((moving) => JSON.stringify(moving) === '{}'));
  assert.match(JSON.stringify(describeProject(made.project, assets)), /"moving":\{"pace":2,"once":true\}/);
  assert.throws(() => applyEdits(project, assets, [{ do: 'add_clip', asset: photo.id, moving: {} }]), /only for GIF/);
});
