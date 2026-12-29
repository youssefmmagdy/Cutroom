const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { bakeGrade, cleanGrade, lookUp, matchGrid, readCube, writeCube } = require('../src/renderer/color-grade.js');
const { normalizeCaptionAppearance } = require('../src/renderer/caption-styles.js');
const { facePoints, facesAt, readFaces } = require('../src/renderer/face-points.js');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { canvasSize, cleanFace, cleanFollow, cleanOutline, cleanWork, faceRange, pictureLooks, defaultCanvas, evaluate, followShift, followedSpot, keepInFrame, legacyTracks, mainTrackId, maskAt, pictureGeometry, sourceSpot, transformAt, transitionKinds, withClips, filterPresets, effectPresets } = require('../src/renderer/project-model.js');
const { shapes } = require('../src/renderer/shape-library.js');
const { cleanShape } = require('../src/renderer/shape-items.js');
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
    const { transform, keys } = keepInFrame(clip, video, way, width, height);
    assert.ok(keys.x.length > 2 && keys.x.length <= 180 && keys.y.length === keys.x.length);
    assert.deepEqual([keys.x[0].time, keys.x.at(-1).time], [1, 13]);
    for (let time = 1; time <= 13; time += 0.25) {
      const g = pictureGeometry(transformAt({ assetId: 'v', transform, keys }, time), video.width, video.height, width, height);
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
    for (const { text, look, shape, figure, fill, at = 0 } of parts) {
      assert.ok(at < length - 0.5, id);
      if (shape) { assert.ok(shapes[shape], `${id} ${shape}`); continue; }
      if (figure) { const drawn = fill ? figure(1.8, 1) : figure; assert.ok(cleanShape(drawn).kind === drawn.kind && (!text || drawn.kind === 'step'), id); }
      const clean = normalizeCaptionAppearance(look);
      if (look.bubble) assert.equal(clean.bubble?.shape, look.bubble.shape, `${id} "${text}" bubble`);
      if (look.loop) assert.equal(clean.loop?.kind, look.loop.kind, `${id} "${text}" loop`);
      for (const field of ['style', 'font', 'animation', 'exit', 'color', 'box']) if (look[field]) assert.equal(clean[field], look[field], `${id} "${text}" ${field}`);
      assert.deepEqual(clean.layout, look.layout, id);
    }
    const { project, ids } = addTextTemplate(empty(), id, 3, shapeAsset, new Map());
    assert.equal(ids.length, parts.length);
    const all = evaluate(project).entries;
    const early = Math.max(0, ...parts.map(({ until = 0 }) => until));
    assert.ok(all.every(({ start, end }) => start >= 3 && end - 3 <= length + 0.001 && end - 3 >= length - early - 0.001), id);
    // The first part lies on top, on an empty timeline and on one that has rows for texts already.
    const later = addTextTemplate(project, id, 60, shapeAsset, new Map());
    for (const [made, order] of [[project, ids], [later.project, later.ids]]) {
      const rows = order.flatMap((clip) => { const row = made.tracks.findIndex(({ clips }) => clips.some((one) => one.id === clip)); return made.tracks[row].kind === 'title' ? [row] : []; });
      assert.ok(rows.every((row, index) => !index || row > rows[index - 1]), `${id} ${rows}`);
    }
    assert.equal(later.project.tracks.length, project.tracks.length, `${id} uses the rows that are there`);
  }
  // The AI puts its own words in, and `null` keeps the text of the template.
  const { project: made } = applyEdits(empty(), new Map(), [{ do: 'add_text_template', template: 'quoteCard', start: 0, texts: ['قول جميل', null] },
    { do: 'add_text', text: 'Hello', start: 6, end: 9, look: { animation: 'wave', in_parts: { by: 'all' }, bubble: { shape: 'cloud' } } }]);
  const texts = made.tracks.flatMap(({ clips }) => clips);
  assert.deepEqual(texts.map(({ text }) => text).filter(Boolean).sort(), ['Hello', 'قول جميل', '— a leader'].sort());
  assert.deepEqual(texts.find(({ text }) => text === 'Hello').appearance.inParts, { by: 'all' });
  assert.ok(Object.keys(textTemplates).length >= 100);
  assert.equal(new Set(Object.values(textTemplates).map(({ name }) => name)).size, Object.keys(textTemplates).length, 'every name is there once');
  const short = { ...video, id: 's', duration: 0.7, width: 720, height: 1280 };
  const photo = { id: 'p', kind: 'image', width: 1000, height: 1500 };
  for (const [id, template] of Object.entries(videoTemplates)) {
    for (const cut of template.cuts) assert.ok(transitionKinds[cut], `${id} ${cut}`);
    assert.ok(filterPresets[template.filter[0]] && (!template.effect || effectPresets[template.effect[0]]), id);
    for (const name of [template.open, template.close]) if (name) assert.ok(textTemplates[name] && shapesIn(name), id);
    for (const pick of [[video, short, photo], [photo], Array(20).fill(video)]) {
      const { project, end } = addVideoTemplate(empty(), id, { media: pick, assets: new Map(), shapeAsset });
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
      assert.ok(entries.every(({ track }) => track.kind !== 'audio'), `${id} brings no music`);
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

test('faces keep their touch-ups, and a hidden face stays hidden when it is lost for a moment', () => {
  const key = 'a1b2c3d4e5f60718';
  assert.equal(cleanFace({ key: '../x', smooth: 1 }), undefined);
  assert.equal(cleanFace({ key, smooth: 0 }), undefined);
  assert.deepEqual(cleanFace({ key, smooth: 3, eyes: 0.5, slim: 1, color: 'red' }), { key, smooth: 1, eyes: 0.5 });
  assert.deepEqual(cleanFace({ key, lips: 0.4 }), { key, lips: 0.4, color: '#c2506a' });
  assert.deepEqual(pictureLooks({ face: { key, cover: 'blur' } }).face, { key, cover: 'blur', strength: 0.5 });
  assert.deepEqual(faceRange({ in: 25, out: 31 }, { kind: 'video', duration: 500 }), { from: 24, to: 32 });
  assert.deepEqual(faceRange({ in: 5, out: 8 }, { kind: 'video', duration: 10 }), { from: 0, to: 10 });

  const head = Buffer.from(JSON.stringify({ version: 1, from: 2, fps: 10, count: 40, points: facePoints.length, faces: [[5, 7]] }));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const points = Int16Array.from({ length: 3 * facePoints.length * 2 }, (_, index) => 1600 * (1 + Math.floor(index / (facePoints.length * 2))));
  const bytes = Buffer.concat([size, head, Buffer.alloc(head.length % 2), Buffer.from(points.buffer)]);
  const found = readFaces(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  near(facesAt(found, 2.55)[0][0], 0.15, 0.001, 'between two frames');
  assert.equal(facesAt(found, 3.2).length, 0);
  near(facesAt(found, 3.2, 1)[0][0], 0.3, 0.001, 'held');
  assert.equal(facesAt(found, 4.2, 1).length, 0);
});

test('a cut-out person, an outline and faces travel through AI edits', () => {
  const key = 'a1b2c3d4e5f60718';
  assert.deepEqual(cleanWork({ person: true, noise: 0 }), { person: true });
  assert.equal(cleanWork({ person: 'yes' }), undefined);
  assert.equal(cleanOutline({ kind: 'dots' }), undefined);
  assert.deepEqual(cleanOutline({ kind: 'glow', size: 9 }), { kind: 'glow', color: '#ffffff', size: 1 });
  const assets = new Map([['v', { ...video, name: 'v.mp4' }], ['cut', { ...video, id: 'cut', name: 'v.webm', duration: 4, transparent: true }]]);
  const clip = { id: 'a', assetId: 'v', in: 2, out: 6, speed: 1, volume: 1, face: { key, smooth: 0.5 } };
  const project = { ...empty(), items: ['v'], tracks: legacyTracks().map((track) => track.id === mainTrackId ? { ...track, clips: [clip] } : track) };
  const of = ({ project: next }) => next.tracks.flatMap(({ clips }) => clips)[0];
  const other = 'ffffffffffffffff';
  const cut = applyEdits(project, assets, [{ do: 'work', id: 'a', copy: 'cut', work: { person: true }, face: other }, { do: 'change', id: 'a', outline: { kind: 'line', color: '#ffd400' } }]);
  assert.equal(of(cut).assetId, 'cut');
  assert.deepEqual(of(cut).face, { key: other, smooth: 0.5 });
  assert.deepEqual(of(cut).outline, { kind: 'line', color: '#ffd400', size: 0.3 });
  const said = JSON.stringify(describeProject(cut.project, assets));
  assert.ok(said.includes('"background_removed":true') && said.includes('"smooth":0.5') && !said.includes(other));
  const back = of(applyEdits(cut.project, assets, [{ do: 'work', id: 'a', face: null }]));
  assert.equal(back.assetId, 'v');
  assert.equal(back.face, undefined);
  assert.throws(() => applyEdits(project, assets, [{ do: 'change', id: 'a', outline: { kind: 'dots' } }]));
});

test('a photo is read by its kind, also a .jpg', async (t) => {
  const folder = await folderFor(t);
  const file = path.join(folder, 'photo 1.jpg');
  spawnSync(media.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=64x64', '-frames:v', '1', file]);
  const asset = await media.inspect(file, null, folder);
  const pixels = await media.smallPicture(asset, 0);
  assert.ok(pixels[0] > 200 && pixels[1] < 60);
  for (const cover of [await media.thumbnail(asset, folder), await media.projectCover({ file, at: 0 }, folder)]) assert.ok((await fs.stat(cover)).size > 100, 'a photo has a cover');
  // The same picture, 64 by 32, with a note to turn it by a quarter.
  const lying = path.join(folder, 'lying.jpg');
  spawnSync(media.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=64x32', '-frames:v', '1', lying]);
  const plain = await fs.readFile(lying);
  const note = Buffer.from('ffe100224578696600004d4d002a00000008000101120003000000010006000000000000', 'hex');
  const turned = path.join(folder, 'turned.jpg');
  await fs.writeFile(turned, Buffer.concat([plain.subarray(0, 2), note, plain.subarray(2)]));
  const [before, after] = [await media.inspect(lying, null, folder), await media.inspect(turned, null, folder)];
  assert.deepEqual([before.width, before.height, after.width, after.height], [64, 32, 32, 64]);
});

test('every library sound is there, can be heard and ends softly', async () => {
  const { librarySounds, soundFile, soundGroups, sounds } = require('../src/renderer/sound-library.js');
  const folder = path.join(__dirname, '../assets/sounds');
  assert.deepEqual((await fs.readdir(folder)).sort(), Object.keys(sounds).map(soundFile).sort());
  const names = Object.values(sounds).map(({ name }) => name);
  assert.equal(new Set(names).size, names.length, 'no two sounds share a name');
  for (const [id, { group, level, length }] of librarySounds) {
    assert.ok(Object.hasOwn(soundGroups, group) && level > 0 && level <= 1, id);
    // Those of the second set are read in one go in the next test.
    if (sounds[id].file === 'ogg') continue;
    const { duration } = await media.inspect(path.join(folder, soundFile(id)), null, os.tmpdir());
    assert.ok(Math.abs(duration - length) < 0.11, `${id} says how long it is`);
  }
  for (const name of require('../scripts/generate-sounds.cjs').effects) {
    const { stdout } = spawnSync(media.ffmpeg, ['-v', 'error', '-i', path.join(folder, soundFile(name)), '-f', 's16le', '-ac', '1', 'pipe:1'], { windowsHide: true, maxBuffer: 1e8 });
    let peak = 0;
    for (let at = 0; at < stdout.length; at += 2) peak = Math.max(peak, Math.abs(stdout.readInt16LE(at)));
    assert.ok(peak > 16000 && peak < 16800, `${name} peaks at ${peak}`);
    assert.ok(Math.abs(stdout.readInt16LE(stdout.length - 2)) < 200, `${name} ends without a click`);
  }
});

test('the new sounds are small, as loud as their level says, end softly and differ from all others', async () => {
  const { librarySounds, soundFile, sounds } = require('../src/renderer/sound-library.js');
  const { apart, measureAll } = require('../scripts/measure-sounds.cjs');
  const folder = path.join(__dirname, '../assets/sounds');
  const added = new Set(require('../scripts/generate-sounds.cjs').moreEffects);
  assert.ok(librarySounds.length >= 155, `${librarySounds.length} sounds`);
  assert.deepEqual([...added].sort(), Object.keys(sounds).filter((id) => sounds[id].file === 'ogg').sort());
  let size = 0;
  for (const id of added) size += (await fs.stat(path.join(folder, soundFile(id)))).size;
  assert.ok(size < 3e6, `${size} bytes`);
  const all = measureAll(folder, Object.keys(sounds).filter((id) => sounds[id].group !== 'music').map(soundFile));
  all.forEach(([id, one], index) => {
    for (const [other, two] of all.slice(index + 1)) if (added.has(id) || added.has(other)) assert.ok(apart(one, two) > 0.1, `${id} sounds like ${other}`);
    if (!added.has(id)) return;
    assert.ok(one.peak > 0.46 && one.peak < 0.54, `${id} peaks at ${one.peak}`);
    assert.ok(Math.abs(one.seconds - sounds[id].length) < 0.11, `${id} says how long it is`);
    assert.ok(one.last < 0.02, `${id} ends without a click`);
    const heard = one.loud + 20 * Math.log10(sounds[id].level);
    assert.ok(heard > -31 && heard < -18, `${id} is ${heard.toFixed(1)} dB loud`);
  });
});

test('your sounds are kept once, under their own name, and stay after removing', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-mine-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const own = require('../src/main/my-sounds.cjs')(path.join(folder, 'my-sounds'));
  const inspect = (file) => media.inspect(file, null, folder);
  const file = path.join(folder, 'Crowd, 2 cheers.flac');
  await fs.copyFile(path.join(__dirname, '../assets/sounds/pop.flac'), file);
  assert.deepEqual(await own.list(), []);
  const key = await own.add(file, inspect);
  await fs.copyFile(file, path.join(folder, 'copy.flac'));
  assert.equal(await own.add(path.join(folder, 'copy.flac'), inspect), key, 'the same sound is kept once');
  await fs.rm(file);
  const [kept] = await own.list();
  assert.deepEqual([kept.name, Math.round(kept.duration * 100)], ['Crowd, 2 cheers', 12]);
  await own.remove(key);
  assert.deepEqual(await own.list(), []);
  assert.ok((await fs.stat((await own.read(key)).file)).size > 0, 'projects can still play it');
  await own.add(path.join(folder, 'copy.flac'), inspect);
  assert.equal((await own.list()).length, 1, 'adding it again brings it back');
  assert.equal((await own.list())[0].halal, false);
  await own.add(path.join(folder, 'copy.flac'), inspect, true);
  await own.add(path.join(folder, 'copy.flac'), inspect);
  assert.equal((await own.list())[0].halal, true, 'a halal track stays one');
  await own.remove(key);
  await own.add(path.join(folder, 'copy.flac'), inspect);
  assert.equal((await own.list())[0].halal, false, 'after removing it, it can go to the other group');
  await fs.writeFile(path.join(folder, 'fake.mp3'), 'not a sound');
  await assert.rejects(own.add(path.join(folder, 'fake.mp3'), inspect));
  for (const bad of ['..', '../../x', '', null, 'ABCDEF0123456789']) await assert.rejects(own.read(bad));
  assert.equal((await fs.readdir(path.join(folder, 'my-sounds'))).length, 1, 'nothing half copied is left');
});

test('sounds from ElevenLabs: one request, one file, and problems in plain words', async (t) => {
  const { createSoundMaker, nameOf } = require('../src/main/sound-maker.cjs');
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-maker-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const good = 'sk_pretend_key_for_tests_0123456789';
  let calls = [];
  let answer;
  const maker = createSoundMaker({ key: async () => good, fetch: async (url, options) => { calls.push([url, options]); if (answer instanceof Error) throw answer; return answer(); } });
  const reply = (status, detail) => () => new Response(JSON.stringify({ detail }), { status });

  await assert.rejects(maker.checkKey('sk-ant-api03-pretend-key-for-tests-1234'), /not an ElevenLabs key/);
  assert.equal(calls.length, 0, 'the key of another company is never sent');
  answer = reply(401, { status: 'invalid_api_key', message: 'no' });
  await assert.rejects(maker.checkKey(good), /does not accept this key/);
  answer = reply(401, { status: 'missing_permissions', message: 'user_read' });
  await maker.checkKey(good);
  answer = () => new Response('{}');
  await maker.checkKey(good);
  assert.ok(calls.every(([url, { method }]) => url === 'https://api.elevenlabs.io/v1/user' && !method), 'checking a key makes no sound');

  calls = [];
  for (const wish of [{ text: ' ', seconds: 2 }, { text: 'x'.repeat(451), seconds: 2 }, { text: 'a', seconds: 31 }, { text: 'a', seconds: NaN }, { text: 'a' }]) await assert.rejects(maker.make(wish, folder));
  assert.equal(calls.length, 0, 'a wrong wish costs nothing');
  answer = () => new Response(Buffer.from('sound'));
  const file = await maker.make({ text: '  Crowd:  "yes!" / wow ', seconds: 2.5, loop: true }, folder);
  assert.equal(path.basename(file), 'Crowd yes! wow.mp3');
  assert.equal(await fs.readFile(file, 'utf8'), 'sound');
  assert.deepEqual(JSON.parse(calls[0][1].body), { text: 'Crowd: "yes!" / wow', duration_seconds: 2.5, model_id: 'eleven_text_to_sound_v3', loop: true });
  assert.equal(calls[0][1].headers['xi-api-key'], good);

  for (const [status, detail, said] of [[402, { code: 'insufficient_credits' }, /no credits/], [401, { status: 'quota_exceeded' }, /no credits/], [403, { code: 'insufficient_permissions' }, /may not make sound effects/],
    [429, { code: 'rate_limit_exceeded' }, /busy/], [503, {}, /problem right now/], [422, [{ msg: 'too odd' }], /too odd/], [400, 'plain', /plain/], [400, null, /another way/]]) {
    calls = [];
    answer = reply(status, detail);
    await assert.rejects(maker.make({ text: 'a', seconds: 1 }, folder), said);
    assert.equal(calls.length, 1, 'it never tries again on its own');
  }
  answer = new Error('gone');
  await assert.rejects(maker.make({ text: 'a', seconds: 1 }, folder), /may show the cost/);
  answer = () => new Response('');
  await assert.rejects(maker.make({ text: 'a', seconds: 1 }, folder), /no sound/);
  await assert.rejects(createSoundMaker({ key: async () => { throw new Error('x'); } }).make({ text: 'a', seconds: 1 }, folder), /Add your ElevenLabs key/);
  assert.deepEqual(['con', '...', '../../a', 'ضحك جمهور'].map(nameOf), ['Sound con', 'Sound', '.. .. a', 'ضحك جمهور']);
});

test('music with instruments is not offered, and older projects keep it', () => {
  const { librarySounds, soundFile, sounds } = require('../src/renderer/sound-library.js');
  const offered = new Set(librarySounds.map(([id]) => id));
  for (const id of ['music-upbeat', 'music-calm', 'music-reflective', 'fanfare']) assert.ok(!offered.has(id) && soundFile(id), id);
  const video = { id: 'a'.repeat(32), name: 'a', kind: 'video', duration: 60, width: 1920, height: 1080, fps: 30, hasAudio: true };
  const audio = (id) => ({ id: `sound-${id}`, name: id, kind: 'audio', duration: 2, hasAudio: true });
  const assets = new Map([video, ...['music-upbeat', 'boom'].map(audio)].map((asset) => [asset.id, asset]));
  const project = { name: 'p', items: [video.id], captions: [], transitions: [], canvas: { mode: 'landscape', background: '#000000' }, tracks: [{ id: mainTrackId, kind: 'video', name: 'Main', clips: [] }] };
  const add = (sound) => applyEdits(project, assets, [{ do: 'add_sound', sound, start: 0 }]).project.tracks.filter(({ kind }) => kind === 'audio').flatMap(({ clips }) => clips.map(({ assetId }) => assetId));
  assert.deepEqual(add('boom'), ['sound-boom']);
  assert.throws(() => add('music-upbeat'), /music with instruments/);
  assert.equal(sounds['music-upbeat'].level, 0.15);
});
