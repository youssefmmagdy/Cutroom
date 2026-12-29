const assert = require('node:assert/strict');
const { test } = require('node:test');
const { canvas, encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { facePoints, faceParts } = require('../src/renderer/face-points.js');
const { alwaysBeneath, brightLayer, faceWay, followOf, pictureBeneath, rangeBeneath } = require('../src/renderer/layer-follow.js');
const { evaluate, followedMask, neutralColor, recordingOf } = require('../src/renderer/project-model.js');
const { validatedProject } = require('../src/main/project-check.cjs');
const { trackMotion } = require('../src/main/track-motion.cjs');

const [width, height] = [640, 360];
const place = (time) => [(320 + 180 * Math.sin(1.4 * time)) / width, (180 + 90 * Math.sin(2.2 * time)) / height];
const mask = { shape: 'box', x: 0, y: 0, width: 0.2, height: 0.34, angle: 0, feather: 0, round: 0, invert: false };
const at = (entries, time) => entries.filter(({ start, end }) => time >= start && time < end);
// A project with a layer above the clips, without color inside its mask.
const project = (clips, layer) => ({ tracks: [{ id: 'l', kind: 'filter', clips: [{ id: 'layer', start: 0, in: 0, out: 4, preset: 'mono', intensity: 1, mask, ...layer }] },
  { id: 'main', kind: 'video', clips: clips.map((clip, index) => ({ id: `c${index}`, assetId: 'move', start: 0, in: 0, out: 4, volume: 1, ...clip })) }] });

// What the button in the mask panel does.
async function follow(f, work, moment, resize = false) {
  const scene = { width, height, assets: f.assets };
  const { visuals } = evaluate({ ...work, items: [], captions: [], transitions: [] });
  const shown = at(visuals, moment);
  const self = shown.find(({ clip }) => clip.id === 'layer');
  const { entry, spot } = pictureBeneath(shown, self, { x: self.clip.mask.x + 0.5, y: self.clip.mask.y + 0.5 }, moment, scene);
  const range = rangeBeneath(visuals, self, entry, f.assets);
  const { path, lost } = await trackMotion(f.assets.get(range.assetId), { from: range.from, to: range.to, at: range.at(entry.clip.in + (moment - entry.start) * (entry.clip.speed ?? 1)), x: spot.x, y: spot.y, size: 0.25 });
  assert.deepEqual(lost, []);
  return { range, mask: { ...self.clip.mask, follow: followOf({ assetId: range.assetId, path, resize }, [spot.x, spot.y, 1], entry, self, moment, shown, scene) } };
}

test('the mask of a layer stays on what it follows, also after a trim, at double speed and in a moved picture', async (t) => {
  const f = await fixtures(t);
  await Promise.all([f.create('move', 'mp4', ['-f', 'lavfi', '-i', `color=0x102a70:s=${width}x${height}:r=30`, '-f', 'lavfi', '-i', 'testsrc2=s=90x90:r=30', '-filter_complex',
    "[1]trim=end_frame=1,loop=-1:1,setpts=N/30/TB[p];[0][p]overlay=x='275+180*sin(1.4*t)':y='135+90*sin(2.2*t)'", '-t', '4', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast']),
  f.create('other', 'mp4', ['-f', 'lavfi', '-i', `color=0x702a10:s=${width}x${height}:r=30`, '-t', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast'])]);
  const [x, y] = place(1.5);
  const { mask: followed } = await follow(f, project([{}], { mask: { ...mask, x: x - 0.5, y: y - 0.5 } }), 1.5);
  // The same layer over the same recording, used in other ways. The last one ends with another picture.
  const cases = {
    plain: [[{ out: 2 }], (time) => place(time)],
    trimmed: [[{ in: 2.1 }], (time) => place(2.1 + time)],
    double: [[{ speed: 2 }], (time) => place(2 * time)],
    moved: [[{ in: 0.5, out: 2.5, transform: { x: 0.1, y: -0.05, scale: 0.6, angle: 0, opacity: 1, flipX: true } }], (time) => { const [a, b] = place(0.5 + time); return [0.6 - 0.6 * (a - 0.5), 0.45 + 0.6 * (b - 0.5)]; }],
    cut: [[{ in: 2, out: 3 }, { assetId: 'other', start: 1, out: 1.5 }], (time) => time < 1 ? place(2 + time) : undefined]
  };
  const files = await f.exports(Object.values(cases).map(([clips]) => { const work = project(clips, { mask: followed }); const length = Math.max(...evaluate({ ...work, items: [], captions: [], transitions: [] }).visuals.filter(({ track }) => track.id === 'main').map(({ end }) => end)); work.tracks[0].clips[0].out = length; return { ...work, canvas: { ...canvas, mode: 'custom', width: width / 2, height: height / 2 } }; }));
  const worst = {};
  for (const [index, name] of Object.keys(cases).entries()) {
    const [w, h] = [320, 180];
    const data = await encode(['-i', files[index], '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
    const frames = data.length / (w * h * 3);
    assert.ok(frames >= 23, name);
    for (let frame = 1; frame < frames - 1; frame++) {
      const wanted = cases[name][1](frame / 24);
      let [sum, across, down] = [0, 0, 0];
      for (let spot = 0; spot < w * h; spot++) {
        const at = (frame * w * h + spot) * 3;
        const [r, g, b] = data.subarray(at, at + 3);
        // Black around a smaller picture is no gray of the layer.
        if (Math.max(r, g, b) - Math.min(r, g, b) < 14 && r > 24) { sum++; across += spot % w; down += Math.floor(spot / w); }
      }
      if (!wanted) { assert.equal(sum, 0, `${name}: the layer works on another picture at ${frame}`); continue; }
      // Both ends of the way are inside the picture, so the whole mask is seen.
      if (name === 'moved' && sum < 100) assert.fail(`${name} ${frame}: ${sum}`);
      const off = Math.hypot((across / sum + 0.5) / w - wanted[0], ((down / sum + 0.5) / h - wanted[1]) * height / width);
      worst[name] = Math.max(worst[name] ?? 0, off);
    }
  }
  t.diagnostic(JSON.stringify(worst));
  for (const [name, off] of Object.entries(worst)) assert.ok(off < 0.03, `${name}: ${off}`);
});

const scene = { width: 1920, height: 1080, assets: new Map([['v', { id: 'v', kind: 'video', width: 1280, height: 720, duration: 20 }], ['copy', { id: 'copy', kind: 'video', width: 1280, height: 720, duration: 6 }]]) };
const line = [[2, 0.2, 0.5, 0.1], [10, 0.6, 0.5, 0.2]];
const entries = (clip, layer) => evaluate({ items: [], captions: [], transitions: [], tracks: project([{ assetId: 'v', in: 2, out: 8, ...clip }], { out: 6, ...layer }).tracks }).visuals;
const seen = (clip, time, follow) => { const all = entries(clip, { mask: { ...mask, follow: { assetId: 'v', base: { x: 0.2, y: 0.5, size: 0.1 }, resize: false, path: line, ...follow } } }); const shown = at(all, time); return followedMask(shown[0].clip.mask, time, scene, shown, shown[0]); };
const near = (one, other) => assert.ok(Math.abs(one - other) < 0.0001, `${one} is not ${other}`);

test('a layer finds its recording in copies made by tools, grows with it and rests without it', () => {
  near(seen({}, 4).x, 0.2);
  assert.equal(seen({}, 4).width, mask.width);
  // Two seconds after the start the thing is a quarter larger.
  near(seen({}, 2, { resize: true, base: { x: 0.2, y: 0.5, size: 0.15 } }).width, mask.width * 1.25);
  // A copy without its background, and one that runs backwards.
  const copy = { assetId: 'copy', in: 0, out: 6, source: { assetId: 'v', in: 2, out: 8 } };
  near(seen({ ...copy, work: { person: true } }, 4).x, 0.2);
  near(seen({ ...copy, work: { reverse: true } }, 4).x, 0.1);
  assert.equal(seen({ ...copy, work: { steady: 2 } }, 4), null);
  assert.equal(seen({ assetId: 'copy', in: 0, out: 6 }, 4), null);
  assert.equal(seen({ in: 12, out: 18 }, 1), null);
  assert.deepEqual([recordingOf({ assetId: 'v' }).assetId, recordingOf(copy).at(1)], ['v', 3]);
  // The window says so when the layer reaches over the end of its picture.
  const [over, whole] = [entries({ out: 5 }), entries({})];
  assert.deepEqual([alwaysBeneath(over, over[0], 'v'), alwaysBeneath(whole, whole[0], 'v')], [false, true]);
  // Two pieces with a short gap between them are looked through together, a far one is not.
  const pieces = evaluate({ items: [], captions: [], transitions: [], tracks: project([{ assetId: 'v', in: 0, out: 1 }, { assetId: 'v', start: 1, in: 2, out: 3 }, { assetId: 'v', start: 2, in: 18, out: 20 }]).tracks }).visuals;
  const { from, to } = rangeBeneath(pieces, pieces[0], pieces[1], scene.assets);
  assert.deepEqual([from, to], [0, 3]);
});

test('a project keeps what a layer follows, and only that', () => {
  const follow = { assetId: 'a'.repeat(32), base: { x: 0.2, y: 0.5, size: 0.1 }, resize: true, path: line };
  const layer = { id: '1f0e8c1a-5a50-4a55-9d3c-0d5b1c1d2e3f', start: 0, in: 0, out: 4, preset: 'mono', intensity: 1, mask: { ...mask, follow: { ...follow, part: 'head', more: 1 } } };
  const saved = (clip) => validatedProject({ version: 1, name: 'x', items: [], assets: [], tracks: [{ id: 'f', kind: 'filter', name: 'F', clips: [clip] }, { id: 'main', kind: 'video', name: 'M', clips: [] }] }).tracks.find(({ kind }) => kind === 'filter').clips[0].mask;
  assert.deepEqual(saved(layer), { ...mask, follow });
  assert.deepEqual(saved({ ...layer, mask: { ...mask, follow: { ...follow, assetId: undefined } } }), mask);
});

test('the way of a face stays with the same face and names where it is lost', () => {
  const size = facePoints.length * 2;
  const [first, last] = faceParts.oval;
  // Faces are ovals around a middle, 0.2 of the picture high.
  const part = (from, to, middle, high = 0.2) => ({ first: from, last: to, points: Int16Array.from({ length: (to - from + 1) * size }, (_, index) => {
    const frame = from + Math.floor(index / size);
    const turn = Math.floor(index % size / 2 - first) / (last - first) * 2 * Math.PI;
    const [x, y] = middle(frame);
    return 16000 * (index % 2 ? y + Math.sin(turn) * high / 2 : x + Math.cos(turn) * high / 4);
  }) });
  const found = { from: 5, fps: 10, count: 101, faces: [part(0, 40, (frame) => [0.3 + frame / 400, 0.5]), part(60, 100, (frame) => [0.3 + frame / 400, 0.5]), part(0, 100, () => [0.8, 0.4], 0.12)] };
  const way = faceWay(found, 7);
  near(way.box.x, 0.35);
  assert.deepEqual(way.path.filter(([time, x, , high]) => Math.abs(x - 0.3 - (time - 5) / 40) > 0.003 || Math.abs(high - 0.2) > 0.002), []);
  assert.deepEqual([way.path[0][0], way.path.at(-1)[0], way.lost.map((edges) => edges.map((time) => Math.round(time * 10) / 10))], [5, 15, [[9.1, 10.9]]]);
  assert.equal(faceWay({ ...found, faces: [] }, 7), undefined);
  // A single face that comes later is found too.
  near(faceWay({ ...found, faces: [found.faces[1]] }, 5).moment, 11);
  const asset = { width: 1280, height: 720 };
  const layer = brightLayer(way.box, { x: 0.35, y: 0.5, size: 0.2 }, asset, 1.5, scene, way.path, 'v');
  near(layer.mask.x, -0.15);
  near(layer.mask.height, 0.28);
  assert.ok(layer.color.light > 1 && layer.color.saturation >= 1 && layer.mask.feather < 0.4 && neutralColor.light === 1);
});
