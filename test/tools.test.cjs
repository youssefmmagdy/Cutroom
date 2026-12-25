const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { bakeGrade, cleanGrade, lookUp, matchGrid, readCube, writeCube } = require('../src/renderer/color-grade.js');
const { normalizeCaptionAppearance } = require('../src/renderer/caption-styles.js');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { canvasSize, cleanFollow, defaultCanvas, evaluate, followShift, followedSpot, keepInFrame, keyframeLimit, legacyTracks, mainTrackId, maskAt, pictureGeometry, sourceSpot, transformAt, transitionKinds, withClips, filterPresets, effectPresets } = require('../src/renderer/project-model.js');
const { shapes } = require('../src/renderer/shape-library.js');
const { addTextTemplate, addVideoTemplate, shapesIn, textTemplates, videoTemplates } = require('../src/renderer/templates.js');
const lutFiles = require('../src/main/lut-files.cjs');
const media = require('../src/main/media.cjs');
const { voiceFor } = require('../src/main/speech.cjs');
const { trackMotion } = require('../src/main/track-motion.cjs');

const near = (a, b, slack, note) => assert.ok(Math.abs(a - b) <= slack, `${note ?? ''} ${a} is not ${b}`);
const folderFor = async (t) => { const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-tools-')); t.after(() => fs.rm(folder, { recursive: true, force: true })); return folder; };
const video = { id: 'v', kind: 'video', width: 1280, height: 720, duration: 20, fps: 30, hasAudio: true };
const empty = () => ({ name: 'x', items: [], tracks: legacyTracks(), canvas: defaultCanvas, captions: [], transitions: [], captionLanguage: 'auto' });
const shapeAsset = (key) => ({ id: `shape-${key}`, kind: 'image', width: shapes[key].width, height: shapes[key].height });

test('a color grade does what its curves, wheels and single colors say', () => {
  const plain = [0.2, 0.5, 0.8];
  assert.equal(cleanGrade({}), undefined);
  assert.equal(cleanGrade({ curves: { all: [[0, 0], [1, 1]] }, wheels: { mids: { x: 0, y: 0, level: 0 } } }), undefined);
  // The graphics chip takes four numbers for each color.
  const grid = (grade) => ({ size: 33, data: bakeGrade(cleanGrade(grade)).filter((_, index) => index % 4 < 3) });
  const lighter = lookUp(grid({ curves: { all: [[0, 0], [0.5, 0.7], [1, 1]] } }), ...plain);
  assert.ok(lighter.every((value, index) => value > plain[index]));
  const [r, g, b] = lookUp(grid({ wheels: { mids: { x: 1, y: 0, level: 0 } } }), 0.5, 0.5, 0.5);
  assert.ok(r > g && r > b, 'the right side of the wheel is red');
  const gray = lookUp(grid({ colors: { green: { saturation: -1 } } }), 0.2, 0.8, 0.2);
  assert.ok(Math.max(...gray) - Math.min(...gray) < 0.3, `green lost its color: ${gray}`);
  lookUp(grid({ colors: { green: { saturation: -1 } } }), 0.8, 0.2, 0.2).forEach((value, index) => near(value, [0.8, 0.2, 0.2][index], 0.04, 'red stays'));
});

test('LUT files are read, written and kept', async (t) => {
  const made = matchGrid({ data: Uint8Array.from({ length: 300 }, (_, index) => index % 3 === 0 ? 60 : 120) }.data, Uint8Array.from({ length: 300 }, () => 180));
  const text = writeCube({ title: 'Test', ...made });
  const back = readCube(text);
  assert.equal(back.size, made.size);
  made.data.forEach((value, index) => { if (index % 97 === 0) near(back.data[index], value, 0.0001); });
  for (const bad of ['', 'LUT_3D_SIZE 2\n0 0 0', 'LUT_3D_SIZE 900', 'hello']) assert.throws(() => readCube(bad));
  const folder = await folderFor(t);
  const store = lutFiles(folder);
  const file = path.join(folder, 'My look.cube');
  await fs.writeFile(file, text);
  const added = await store.add(file);
  assert.match(added.key, /^[a-f\d]{16}$/);
  assert.ok((await store.list()).some(({ key }) => key === added.key));
});

test('what follows a spot moves with it, whatever the clip beneath does', () => {
  const assets = new Map([['v', video]]);
  const scene = { width: 1920, height: 1080, assets };
  const under = { track: { id: mainTrackId, kind: 'video' }, clip: { id: 'a', assetId: 'v', in: 2, out: 12, speed: 2, transform: { scale: 1.4, x: 0.1, y: -0.05, angle: 12, fit: 'fit' } }, start: 0, end: 5 };
  const at = 1.5;
  const path = [[2, 0.3, 0.4, 1], [12, 0.6, 0.5, 1.5]];
  const follow = { assetId: 'v', resize: true, path };
  const spot = followedSpot(follow, at, scene, [under]);
  const back = sourceSpot(under, spot, at, scene, [under]);
  near(back.x, 0.3 + 0.3 * 0.3, 0.002); near(back.y, 0.4 + 0.1 * 0.3, 0.002);
  const tied = cleanFollow({ ...follow, base: spot });
  const still = followShift(tied, at, scene, [under]);
  near(still.x, 0, 1e-5); near(still.y, 0, 1e-5); near(still.scale, 1, 1e-5);
  const later = followShift(tied, 4, scene, [under]);
  assert.ok(later.x > 0.05 && later.scale > 1.1);
  assert.equal(cleanFollow({ assetId: 'v', path: [] }), undefined);
});

test('a reframed clip covers the canvas and keeps the spot in sight', () => {
  const clip = { id: 'c', assetId: 'v', in: 1, out: 13, transform: {} };
  const way = Array.from({ length: 300 }, (_, index) => [index / 20, 0.5 + 0.4 * Math.sin(index / 30), 0.5, 1]);
  for (const [width, height] of [[1080, 1920], [1920, 1080], [1080, 1080]]) {
    const { transform, keyframes } = keepInFrame(clip, video, way, width, height);
    assert.ok(keyframes.length > 2 && keyframes.length <= keyframeLimit);
    assert.deepEqual([keyframes[0].time, keyframes.at(-1).time], [1, 13]);
    for (let time = 1; time <= 13; time += 0.25) {
      const g = pictureGeometry(transformAt({ transform, keyframes }, time), video.width, video.height, width, height);
      assert.ok(g.x - g.w / 2 <= 1 && g.x + g.w / 2 >= width - 1 && g.y - g.h / 2 <= 1 && g.y + g.h / 2 >= height - 1, `no gap at ${time}`);
      const spot = g.x + (0.4 * Math.sin(time * 20 / 30)) * g.w;
      assert.ok(spot > 0 && spot < width, `in sight at ${time} on ${width}x${height}: ${spot}`);
    }
  }
});

test('the tracker follows something that moves over a busy picture', async (t) => {
  const folder = await folderFor(t);
  const file = path.join(folder, 'move.mp4');
  const made = spawnSync(media.ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'mandelbrot=s=640x360:r=30', '-f', 'lavfi', '-i', 'testsrc2=s=90x90:r=30', '-filter_complex',
    '[1]trim=end_frame=1,loop=-1:1,setpts=N/30/TB[p];[0][p]overlay=x=\'275+180*sin(1.4*t)\':y=\'135+90*sin(2.2*t)\',noise=alls=6:allf=t', '-t', '4', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', file], { encoding: 'utf8', timeout: 60000 });
  assert.equal(made.status, 0, made.stderr);
  const asset = await media.inspect(file, null, folder);
  const place = (time) => [(320 + 180 * Math.sin(1.4 * time)) / 640, (180 + 90 * Math.sin(2.2 * time)) / 360];
  const [x, y] = place(1.5);
  const { path: way, lost } = await trackMotion(asset, { from: 0, to: 4, at: 1.5, x, y, size: 0.22 });
  assert.deepEqual(lost, []);
  for (let time = 0.2; time < 3.8; time += 0.2) {
    const index = way.findIndex(([moment]) => moment >= time);
    const [a, b] = [way[index - 1], way[index]];
    const part = (time - a[0]) / (b[0] - a[0]);
    const [wx, wy] = place(time);
    near((a[1] + (b[1] - a[1]) * part) * 640, wx * 640, 6, `x at ${time.toFixed(1)}`);
    near((a[2] + (b[2] - a[2]) * part) * 360, wy * 360, 6, `y at ${time.toFixed(1)}`);
  }
  await assert.rejects(trackMotion(asset, { from: 0, to: 4, at: 1.5, x, y }, { signal: AbortSignal.abort() }));
});

test('templates use only what exists and build complete projects', () => {
  for (const [id, { name, detail, group, parts, length }] of Object.entries(textTemplates)) {
    assert.ok(name && detail && group && length, id);
    for (const { text, look, shape, at = 0 } of parts) {
      assert.ok(at < length - 0.5, id);
      if (shape) { assert.ok(shapes[shape], `${id} ${shape}`); continue; }
      const clean = normalizeCaptionAppearance(look);
      for (const field of ['style', 'font', 'animation', 'exit', 'color', 'box']) if (look[field]) assert.equal(clean[field], look[field], `${id} "${text}" ${field}`);
      assert.deepEqual(clean.layout, look.layout, id);
    }
    const { project, ids } = addTextTemplate(empty(), id, 3, shapeAsset, new Map());
    assert.equal(ids.length, parts.length);
    const all = evaluate(project).entries;
    assert.ok(all.every(({ start, end }) => start >= 3 && Math.abs(end - 3 - length) < 0.001), id);
  }
  const short = { ...video, id: 's', duration: 0.7, width: 720, height: 1280 };
  const photo = { id: 'p', kind: 'image', width: 1000, height: 1500 };
  for (const [id, template] of Object.entries(videoTemplates)) {
    for (const cut of template.cuts) assert.ok(transitionKinds[cut], `${id} ${cut}`);
    assert.ok(filterPresets[template.filter[0]] && (!template.effect || effectPresets[template.effect[0]]), id);
    for (const name of [template.open, template.close]) if (name) assert.ok(textTemplates[name] && shapesIn(name), id);
    for (const pick of [[video, short, photo], [photo], Array(20).fill(video)]) {
      const { project, end } = addVideoTemplate(empty(), id, { media: pick, assets: new Map(), shapeAsset, music: { id: 'm', kind: 'audio', duration: 9 } });
      const { duration, entries } = evaluate(project);
      near(duration, end, 0.01, id);
      const known = new Map(pick.map((asset) => [asset.id, asset]));
      const size = canvasSize(project, known);
      for (const { clip, track } of entries) if (track.id === mainTrackId) {
        const asset = known.get(clip.assetId);
        assert.ok(clip.out > clip.in && (asset.kind === 'image' || clip.out <= asset.duration + 0.001), id);
        const g = pictureGeometry(transformAt(clip, clip.in), asset.width, asset.height, ...size);
        assert.ok(g.w >= size[0] - 2 && g.h >= size[1] - 2, `${id} fills the canvas`);
      }
      const music = entries.filter(({ clip }) => clip.assetId === 'm');
      near(music.reduce((sum, entry) => sum + entry.end - entry.start, 0), end, 0.1, `${id} has music to its end`);
    }
  }
});

test('the AI can place templates and hide a part of the picture', () => {
  const music = { id: 'sound-music-upbeat', kind: 'audio', duration: 30, hasAudio: true };
  const assets = new Map([video, music, ...Object.keys(shapes).map(shapeAsset)].map((asset) => [asset.id, asset]));
  const start = { ...withClips(empty(), mainTrackId, [{ id: 'a', assetId: 'v', in: 0, out: 5, volume: 1, muted: false }]), items: ['v'] };
  const { project, created } = applyEdits(start, assets, [
    { do: 'add_text_template', template: 'ticks', start: 1, texts: ['One', 'Two'] },
    { do: 'change', id: 'a', mask: { shape: 'circle', x: 0.1, y: 0, width: 0.2, height: 0.2, effect: 'blur', strength: 0.8 } },
    { do: 'add_video_template', template: 'quick', assets: ['v'] }]);
  const shown = describeProject(project, assets);
  assert.deepEqual(shown.tracks.flatMap(({ items }) => items).filter(({ text }) => text).map(({ text }) => text).filter((text) => ['One', 'Two', 'Looks great', 'Easy to make'].includes(text)).sort(), ['Looks great', 'One', 'Two']);
  const item = shown.tracks.flatMap(({ items }) => items).find(({ id }) => id === 'a');
  assert.deepEqual([item.mask.effect, item.mask.strength], ['blur', 0.8]);
  assert.ok(created[0].length === 6 && created[2].length > 8 && shown.duration > 10);
  for (const bad of [{ do: 'add_text_template', template: 'nope', start: 0 }, { do: 'add_video_template', template: 'quick', assets: [] }, { do: 'add_video_template', template: 'quick', assets: ['sound-music-upbeat'] },
    { do: 'change', id: 'a', mask: { effect: 'melt' } }]) assert.throws(() => applyEdits(project, assets, [bad]));
  const following = { ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.map((clip) => clip.id === 'a' ? { ...clip, mask: { ...clip.mask, follow: { base: { x: 0.5, y: 0.5, size: 1 }, resize: false, path: [[0, 0.5, 0.5, 1], [5, 0.7, 0.5, 1]] } } } : clip) })) };
  const said = JSON.stringify(describeProject(following, assets));
  assert.ok(said.includes('follows_something') && !said.includes('"path"'), 'a path stays out of what the AI reads');
  const clip = following.tracks.flatMap(({ clips }) => clips).find(({ id }) => id === 'a');
  near(maskAt(clip, 5).x - maskAt(clip, 0).x, 0.2, 0.001);
  const moved = applyEdits(following, assets, [{ do: 'change', id: 'a', mask: { x: 0 } }]).project.tracks.flatMap(({ clips }) => clips).find(({ id }) => id === 'a');
  assert.equal(moved.mask.follow, undefined);
});

test('a text is read by a voice that knows its letters', () => {
  const list = [{ id: '1', language: 'en-US' }, { id: '2', language: 'de-DE', usual: true }, { id: '3', language: 'ar-EG' }];
  assert.equal(voiceFor('Hello', list).id, '2');
  assert.equal(voiceFor('مرحبا', list).id, '3');
  assert.throws(() => voiceFor('こんにちは', list), /Windows settings/);
});
