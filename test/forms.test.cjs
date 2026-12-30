const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { test } = require('node:test');
const { ffmpeg, fixtures } = require('../scripts/test-fixtures.cjs');
const { trackMotion } = require('../src/main/track-motion.cjs');
const { run } = require('../src/main/media.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { clipAt } = require('../src/renderer/keyframes.js');
const { cornersFor, isFlat, ontoQuad, pulledQuad, standing, through, turnedBack } = require('../src/renderer/corners.js');
const { soundPart } = require('../src/renderer/cameras.js');
const { swapMedia } = require('../src/renderer/cut-tools.js');
const { intoBox } = require('../src/renderer/layouts.js');
const { screenPath } = require('../src/renderer/screen-follow.js');
const { cleanPoints, maskKinds, maskShapes, shapePoints } = require('../src/renderer/mask-shapes.js');
const { addMask, addPoint, freed, moveMask, removeMask, removePoint, swapMask } = require('../src/renderer/mask-tools.js');
const { masksAt, newMask, pictureGeometry, trackEntries } = require('../src/renderer/project-model.js');

const v = 'a'.repeat(32);
const files = new Map([[v, { id: v, kind: 'video', duration: 20, fps: 60, width: 1080, height: 1920, hasAudio: true }]]);
const place = { x: 0, y: 0, scale: 0.6, tall: 1, angle: 0, opacity: 1, fit: 'fit', flipX: false, flipY: false, left: 0, top: 0, right: 0, bottom: 0 };
const mask = (shape, more) => ({ shape, x: 0, y: 0, width: 0.6, height: 0.6, angle: 0, feather: 0, round: 0, invert: false, ...more });
const free = (points, more) => mask('free', { points: cleanPoints(points), ...more });
const project = (clip, more) => ({ name: 'P', canvas: { mode: 'source' }, items: [v], captions: [], transitions: [], tracks: [
  { id: 'e1', kind: 'video', name: 'Upper', locked: false, hidden: false, muted: false, clips: [{ id: 'c1', assetId: v, in: 2, out: 8, start: 0, volume: 1, muted: false, ...clip }] },
  { id: 'main', kind: 'video', name: 'Main', locked: false, hidden: false, muted: false, clips: [{ id: 'd1', assetId: v, in: 0, out: 10, volume: 1, muted: false }] }], ...more });
const upper = (made) => made.tracks[0].clips[0];
const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

test('a project with one mask stays the same, and only known new values get through', () => {
  const old = mask('circle', { effect: 'blur', strength: 0.4 });
  assert.equal(JSON.stringify(upper(validatedProject(project({ mask: old }), files)).mask), JSON.stringify(old));
  assert.deepEqual(['masks', 'corners', 'space', 'pin', 'card', 'device'].filter((name) => name in upper(validatedProject(project({ mask: old }), files))), []);
  const next = upper(validatedProject(project({ mask: { ...free(square), grow: 0.2, junk: 1 }, masks: [mask('words', { text: 'مرحبا', font: 'Arial', join: 'both' }), { shape: 'nonsense' }], corners: { tlx: 0.1, blx: 99 },
    space: { turn: 0, tilt: 0, depth: 0.5 }, card: { round: 0.5, color: 'red' }, device: { kind: 'phone', color: 'neon' }, keys: { 'mask.points': [{ time: 2, value: cleanPoints(square) }], 'mask2.x': [{ time: 3, value: 0.2 }], 'space.turn': [{ time: 3, value: 30 }] } }), files));
  assert.equal(next.mask.junk, undefined);
  assert.equal(next.masks.length, 1);
  assert.deepEqual([next.corners.tlx, next.corners.blx, next.space, next.card.color, next.device.color], [0.1, 3, undefined, '#ffffff', 'dark']);
  assert.deepEqual(Object.keys(next.keys).sort(), ['mask.points', 'mask2.x', 'space.turn']);
  assert.throws(() => validatedProject(project({ mask: free(square), keys: { 'mask.points': [{ time: 2, value: [[1]] }] } }), files), /keyframe/);
});

test('there are many shapes, and each one can become a free mask', () => {
  assert.ok(Object.keys(maskShapes).length >= 30);
  for (const shape of Object.keys(maskShapes)) assert.ok(cleanPoints(freed(newMask(shape, { width: 1080, height: 1920 })).points), shape);
  assert.ok(Object.hasOwn(maskKinds, 'words'));
  assert.deepEqual(shapePoints(free(square)), cleanPoints(square));
});

test('a cloud starts wider than high, and a pill keeps round ends in every size', () => {
  for (const [width, height] of [[1080, 1920], [1920, 1080]]) {
    const wide = (shape) => { const mask = newMask(shape, { width, height }); return Number((mask.width * width / (mask.height * height)).toFixed(2)); };
    assert.deepEqual(['heart', 'circle', 'cloud', 'pill', 'half'].map(wide), [1, 1, 1.6, 2, 2]);
    assert.ok(Object.keys(maskShapes).every((shape) => { const mask = newMask(shape, { width, height }); return mask.width <= 0.7 && mask.height <= 0.7; }));
  }
  const pill = freed({ ...newMask('pill', { width: 1000, height: 1000 }), width: 0.8, height: 0.2 }, { width: 1000, height: 1000 });
  assert.deepEqual(pill.points.slice(0, 3).map(([x, y]) => [x, y]), [[-0.75, -1], [0.75, -1], [1, 0]]);
});

test('a free mask is right in the middle between two keyframes, and points come and go in all of them', () => {
  const moved = cleanPoints([[-1, -1], [1, -1], [0.4, 0.2, -0.2, 0, 0.2, 0], [-1, 1]]);
  const clip = { ...upper(project({ mask: free(square) })), keys: { 'mask.points': [{ time: 2, value: cleanPoints(square) }, { time: 4, value: moved }] } };
  assert.deepEqual(clipAt(clip, 3).mask.points[2].map((value) => Number(value.toFixed(4))), [0.7, 0.6, -0.1, 0, 0.1, 0]);
  const more = addPoint(clip, 0, 0, 0.5);
  assert.deepEqual(more.keys['mask.points'].map(({ value }) => value.length), [5, 5]);
  assert.deepEqual(clipAt(more, 3).mask.points[1].slice(0, 2), [0, -1]);
  assert.deepEqual(removePoint(more, 0, 1).keys, clip.keys);
});

test('several masks keep their keyframes while they change places', () => {
  let clip = { id: 'c', mask: mask('circle', { effect: 'mosaic', strength: 0.3 }), keys: { 'mask.x': [{ time: 1, value: 0.1 }], 'mask.strength': [{ time: 1, value: 0.3 }] } };
  clip = addMask(addMask(clip, mask('star')), mask('heart', { join: 'subtract' }));
  const turned = moveMask(clip, 0, 2);
  assert.deepEqual([turned.mask, ...turned.masks].map(({ shape }) => shape), ['star', 'heart', 'circle']);
  assert.deepEqual([Object.keys(turned.keys).sort(), turned.mask.effect, turned.masks[1].effect], [['mask.strength', 'mask3.x'], 'mosaic', undefined]);
  assert.deepEqual(JSON.parse(JSON.stringify(swapMask(swapMask(turned, 2), 2))), JSON.parse(JSON.stringify(turned)));
  assert.deepEqual(Object.keys(removeMask(turned, 2).keys), ['mask.strength']);
  for (let index = 3; index < 8; index++) clip = addMask(clip, mask('box'));
  assert.throws(() => addMask(clip, mask('box')), /8 masks/);
  assert.equal(masksAt({ mask: mask('box', { off: true }) }, 0), undefined);
});

test('other footage, a layout and a separated sound take along only what fits them', () => {
  const follow = { base: { x: 0.5, y: 0.5, size: 0.2 }, resize: true, path: [[2, 0.5, 0.5, 0.2], [8, 0.6, 0.5, 0.2]] };
  const w = 'b'.repeat(32);
  const both = new Map([...files, [w, { ...files.get(v), id: w }]]);
  const looks = { mask: mask('circle', { follow }), masks: [mask('heart', { follow })], corners: { x1: 0.1 }, card: { round: 0.3 }, device: { kind: 'phone', color: 'dark' } };
  const made = validatedProject(project(looks), both);
  assert.ok(upper(made).mask.follow && upper(made).masks[0].follow);
  const swapped = upper(validatedProject(swapMedia(made, both, 'c1', both.get(w)), both));
  assert.equal(swapped.assetId, w);
  assert.deepEqual([swapped.mask.shape, swapped.mask.follow, swapped.masks[0].shape, swapped.masks[0].follow], ['circle', undefined, 'heart', undefined]);
  assert.deepEqual([swapped.corners, swapped.card, swapped.device], [upper(made).corners, upper(made).card, upper(made).device]);
  const sound = soundPart(upper(made));
  assert.deepEqual(['mask', 'masks', 'corners', 'space', 'pin', 'card', 'device'].filter((name) => name in sound), []);
  const clip = { ...upper(made), keys: { 'corners.x1': [{ time: 2, value: 0 }, { time: 3, value: 0.2 }], 'mask2.x': [{ time: 2, value: 0 }, { time: 3, value: 0.2 }] } };
  const boxed = intoBox(clip, both.get(v), { x: 540, y: 480, w: 1080, h: 960, tilt: 0 }, 1080, 1920);
  assert.deepEqual(['mask', 'masks', 'corners', 'keys'].filter((name) => boxed[name] !== undefined), []);
  assert.deepEqual([boxed.card, boxed.device], [clip.card, clip.device]);
  // What hides something stays on its place in the picture, with every mask.
  const hiding = intoBox({ ...clip, mask: { ...clip.mask, effect: 'blur', strength: 0.5 } }, both.get(v), { x: 540, y: 480, w: 1080, h: 960, tilt: 0 }, 1080, 1920);
  assert.ok(Math.abs(hiding.masks[0].height - 2 * clip.masks[0].height) < 0.01 && Math.abs(hiding.masks[0].width - clip.masks[0].width) < 0.01);
  assert.ok(Math.abs(hiding.mask.height - hiding.masks[0].height) < 1e-9 && hiding.keys['mask2.x']);
});

test('corners land where they should, there and back', () => {
  const quad = [[210, 120], [760, 260], [700, 1300], [180, 1500]];
  const g = pictureGeometry(place, 1080, 1920, 1080, 1920);
  const corners = cornersFor(quad, g);
  const { quad: local } = standing({ corners }, g, 0);
  local.forEach(([x, y], index) => assert.ok(Math.hypot(x + g.x - quad[index][0], y + g.y - quad[index][1]) < 0.01));
  const matrix = ontoQuad([0, 0, 1080, 1920], quad);
  for (const point of [[0, 0], [1080, 1920], [333, 777]]) through(turnedBack(matrix), through(matrix, point)).forEach((value, side) => assert.ok(Math.abs(value - point[side]) < 1e-6));
  const turned = pulledQuad(400, 800, undefined, { turn: 40, tilt: 0, depth: 0.5 });
  assert.ok(isFlat(turned) && turned[3][1] - turned[0][1] > turned[2][1] - turned[1][1] + 20, 'the near side is larger');
  assert.equal(pulledQuad(400, 800, undefined, { turn: 0, tilt: 0, depth: 0.5 }), undefined);
});

test('the AI sets masks, corners, space, devices and cards', () => {
  const made = (edit) => { const { project: next } = applyEdits(project({ transform: place }), files, [{ do: 'change', id: 'c1', ...edit }]); return { next, clip: upper(validatedProject(next, files)) }; };
  const { next, clip } = made({ mask: { shape: 'free', points: square }, masks: [{ shape: 'words', text: 'HELLO', join: 'both' }, { shape: 'gear', join: 'subtract', grow: 0.2 }], space: { turn: 25 }, device: { kind: 'laptop' }, card: 'card', animate: [{ at: 0, 'mask2.x': 0 }, { at: 2, 'mask2.x': 0.2, 'space.turn': 0 }] });
  assert.deepEqual([clip.mask.points.length, clip.masks[0].text, clip.masks[1].grow, clip.device.kind, clip.card.round], [4, 'HELLO', 0.2, 'laptop', 0.16]);
  assert.deepEqual(Object.keys(clip.keys).sort(), ['mask2.x', 'space.turn']);
  assert.ok(JSON.stringify(describeProject(next, files)).includes('"laptop"'));
  const { clip: pulled } = made({ corners: [[0.2, 0.2], [0.7, 0.25], [0.7, 0.8], [0.15, 0.7]] });
  const { quad } = standing(pulled, pictureGeometry(place, 1080, 1920, 1080, 1920), 0);
  assert.ok(Math.abs(quad[0][0] + 540 - 216) < 0.01 && Math.abs(quad[2][1] + 960 - 1536) < 0.01);
  for (const wrong of [{ corners: [[0, 0]] }, { mask: { shape: 'free' } }, { device: { kind: 'fridge' } }, { masks: [{ shape: 'box' }] }, { space_move: 'x' }]) assert.throws(() => made(wrong), Error, JSON.stringify(wrong));
  assert.ok(made({ space_move: 'fromSide' }).clip.keys['space.turn'].length === 2);
});

test('a screen in a moving shot is followed at all four corners', async (t) => {
  const { create, assets } = await fixtures(t);
  // A bright screen with a dark edge on a patterned wall. The camera moves around it.
  const [w, h] = [640, 360];
  const way = (time) => [40 * Math.sin(time * 1.3), 24 * Math.sin(time * 0.9)];
  const frames = 60;
  const from = ['-f', 'lavfi', '-i', `testsrc2=s=960x540:r=30,noise=alls=18:all_seed=7,gblur=sigma=1.4,trim=end_frame=1,loop=loop=${frames}:size=1:start=0,setpts=N/30/TB,drawbox=x=330:y=170:w=300:h=200:color=black:t=fill,drawbox=x=338:y=178:w=284:h=184:color=0xd8e4f0:t=fill,crop=${w}:${h}:160+40*sin(t*1.3):90+24*sin(t*0.9)`, '-t', '2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p'];
  await create('shot', 'mp4', from);
  const shot = assets.get('shot');
  const at = 0.6;
  const real = (time) => { const [x, y] = way(time); return [[330, 170], [630, 170], [630, 370], [330, 370]].map(([left, top]) => [(left - 160 - x) / w, (top - 90 - y) / h]); };
  const ways = [];
  for (const [x, y] of real(at)) ways.push((await trackMotion({ ...shot, width: w, height: h, fps: 30, duration: 2 }, { from: 0, to: 1.95, at, x, y, size: 0.16 })).path);
  const { path, lost } = screenPath(ways, 0, 1.9);
  assert.deepEqual(lost, []);
  let most = 0;
  for (const [time, ...spots] of path) real(time).forEach(([x, y], index) => { most = Math.max(most, Math.hypot((spots[index * 2] - x) * w, (spots[index * 2 + 1] - y) * h) / w); });
  t.diagnostic(`farthest from the real corner: ${(most * 100).toFixed(2)} percent of the width`);
  assert.ok(most < 0.015, `${(most * 100).toFixed(2)} percent`);
  // One corner out of sight is worked out from the three others, more than one is told.
  const short = ways.map((one, index) => index === 2 ? one.filter(([time]) => time < 1) : one);
  const worked = screenPath(short, 0, 1.9);
  assert.deepEqual(worked.lost, []);
  assert.ok(Math.abs(worked.path.at(-1)[5] - path.at(-1)[5]) * w < 6);
  assert.equal(screenPath(ways.map((one, index) => index > 1 ? one.filter(([time]) => time < 1) : one), 0, 1.9).lost.length, 1);
});

test('preview and export draw the same masks, words, corners and devices, also see-through', async (t) => {
  const { create, exports } = await fixtures(t);
  await create('ground', 'png', ['-f', 'lavfi', '-i', 'color=0x30405a:s=180x320', '-frames:v', '1']);
  await create('app', 'png', ['-f', 'lavfi', '-i', 'gradients=s=180x320:c0=0xff8040:c1=0x4060ff:x0=0:y0=0:x1=180:y1=320:n=2', '-frames:v', '1']);
  const splash = shapePoints({ shape: 'splash' });
  const cases = {
    free: { mask: free([[-1, -1], [1, -0.6, -0.3, 0, 0.3, 0], [0.8, 1], [-0.7, 0.7]], { feather: 0.1 }) },
    several: { mask: mask('circle'), masks: [mask('box', { y: 0.2, grow: 0.1 }), mask('star', { join: 'subtract', width: 0.3, height: 0.2 }), free(splash, { join: 'both', width: 1 })] },
    words: { mask: mask('words', { text: 'مرحبا\nHELLO', font: 'Arial', width: 0.9 }) },
    corners: { corners: { tlx: 0.1, tly: 0.05, trx: -0.2, try: 0.2, brx: 0.1, bry: 0, blx: 0, bly: -0.1 } },
    device: { device: { kind: 'phone', color: 'blue' }, space: { turn: 30, tilt: -8, depth: 0.6 }, card: { round: 0, border: 0, shadow: 0.7, distance: 0.4, soft: 0.4, direction: 60 } },
    card: { card: { round: 0.4, border: 0.6, color: '#ffd23e', shadow: 0, distance: 0, soft: 0, direction: 0 } }
  };
  const base = { muted: false, volume: 1, in: 0, out: 2 };
  const scene = (more, clear) => ({ captions: [], transitions: [], canvas: { mode: 'custom', width: 180, height: 320, background: '#000000' }, tracks: [
    { id: 'e1', kind: 'video', name: 'e1', locked: false, hidden: false, muted: false, clips: [{ ...base, id: 'a', assetId: 'app', start: 0, transform: place, ...more }] },
    { id: 'main', kind: 'video', name: 'main', locked: false, hidden: false, muted: false, clips: clear ? [] : [{ ...base, id: 'm', assetId: 'ground' }] }] });
  const list = Object.entries(cases);
  const made = await exports(list.flatMap(([, more]) => [{ ...scene(more), times: [0.5] }, { ...scene(more), still: true, time: 0.5, fps: 10, size: 'source' }]));
  const seen = [];
  for (const [index, [name]] of list.entries()) {
    const { pictures, issues } = JSON.parse(await fs.readFile(made[index * 2], 'utf8'));
    assert.deepEqual(issues, []);
    const still = await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', made[index * 2 + 1], '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
    let most = 0;
    for (let at = 0; at < still.length; at++) most = Math.max(most, Math.abs(still[at] - pictures[0][at]));
    assert.ok(most <= 3, `${name}: preview and export differ by ${most}`);
    seen.push(still);
  }
  const point = (name, x, y) => { const at = (Math.round(y) * 180 + Math.round(x)) * 4; return [...seen[list.findIndex(([one]) => one === name)].slice(at, at + 3)]; };
  const ground = point('card', 4, 4);
  const isGround = (color) => color.every((value, side) => Math.abs(value - ground[side]) < 12);
  // The corners of the pulled picture, one point inside and one outside of each.
  const g = pictureGeometry(place, 180, 320, 180, 320);
  const { quad } = standing(cases.corners, g, 0);
  const middle = through(ontoQuad([0, 0, 1, 1], quad), [0.5, 0.5]);
  for (const [x, y] of quad) {
    const far = Math.hypot(middle[0] - x, middle[1] - y);
    const step = (by) => [g.x + x + (middle[0] - x) / far * by, g.y + y + (middle[1] - y) / far * by];
    assert.ok(isGround(point('corners', ...step(-1.6))), 'nothing outside the corner');
    assert.ok(!isGround(point('corners', ...step(2.6))), 'the picture right inside the corner');
  }
  assert.ok(isGround(point('several', 90, 160)), 'the star is taken away');
  // Without anything beneath it, everything around stays see-through in the file.
  const clears = ['words', 'corners', 'device'];
  const clear = await exports(clears.map((name) => ({ ...scene(cases[name], true), clear: 1, format: 'webm', fps: 10 })));
  for (const [index, name] of clears.entries()) {
    const data = await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-c:v', 'libvpx-vp9', '-ss', '0.5', '-i', clear[index], '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
    const still = seen[list.findIndex(([one]) => one === name)];
    assert.ok(data[3] < 4, `${name}: the edge is see-through`);
    let [solid, off] = [0, 0];
    for (let at = 0; at < data.length; at += 4) if (data[at + 3] > 252) { solid++; off += Math.abs(data[at] - still[at]) + Math.abs(data[at + 1] - still[at + 1]) + Math.abs(data[at + 2] - still[at + 2]); }
    assert.ok(solid > 1000 && off / solid / 3 < 6, `${name}: ${solid} solid points, ${(off / solid / 3).toFixed(1)} apart`);
  }
  assert.ok(isGround(point('card', g.x - g.w / 2 - 8, g.y - g.h / 2 - 8)) && point('card', g.x - g.w / 2 - 2, 160)[0] > 240, 'a yellow border around round corners');
});
