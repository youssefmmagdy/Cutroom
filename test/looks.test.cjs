const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { clipLoops, clipMotions, effectPresets, filterPresets, speedCurves, transitionKinds } = require('../src/renderer/preset-library.js');
const { effectPainters } = require('../src/renderer/effect-painters.js');
const { loopGroups, motionGroups } = require('../src/renderer/clip-movement.js');
const { lookKinds } = require('../src/renderer/clip-looks.js');
const { transitionPainters } = require('../src/renderer/picture-transitions.js');
const { captionAnimations, captionExits, captionLoops, captionStyles, normalizeCaptionAppearance, textMotion, textState, validFont } = require('../src/renderer/caption-styles.js');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { cleanLoop, cleanMarkers, clipMotion, cleanCurve, cleanWork, clipLength, elapsedAt, evaluate, layerLook, mainTrackId, presetCurve, sourceAfter, speedAt, splitClip, trackEntries, workClip } = require('../src/renderer/project-model.js');
const { shapes } = require('../src/renderer/shape-library.js');
const { soundVariant, voiceEffects } = require('../src/renderer/voice-effects.js');
const media = require('../src/main/media.cjs');
const { retimeAudio } = require('../src/main/retime-audio.cjs');
const { beatsOf, findBeats, saveRecording, workedCopy } = require('../src/main/clip-tools.cjs');

const numbers = (object) => Object.values(object).flatMap((value) => typeof value === 'object' && value ? numbers(value) : [value]).filter((value) => typeof value === 'number');
const ff = (...args) => { const { status, stderr } = spawnSync(media.ffmpeg, ['-v', 'error', '-y', ...args], { encoding: 'utf8', timeout: 30000 }); assert.equal(status, 0, stderr); };

test('every transition, effect and filter has a name, a group and something that draws it', () => {
  assert.ok(Object.keys(transitionKinds).length >= 150 && Object.keys(effectPresets).length >= 200 && Object.keys(filterPresets).length >= 150);
  for (const presets of [transitionKinds, effectPresets, filterPresets]) for (const [id, { name, detail, group }] of Object.entries(presets)) assert.ok(name && detail && group, id);
  const plain = { x: 0, y: 0 };
  for (const [id] of Object.entries(effectPresets)) {
    const look = layerLook({ track: { kind: 'effect' }, clip: { id: 'x', preset: id, intensity: 1, in: 0, out: 2, start: 0 }, start: 0, end: 2, ...plain }, 0.7);
    assert.ok(look && (!look.paint || effectPainters[look.paint]), id);
  }
  for (const id of Object.keys(transitionPainters)) assert.ok(transitionKinds[id], id);
  const elsewhere = ['dissolve', 'slide', 'wipe', 'black', 'white'];
  for (const id of Object.keys(transitionKinds)) assert.ok(transitionPainters[id] || elsewhere.includes(id), id);
  assert.equal(new Set(Object.values(transitionKinds).map(({ name }) => name)).size, Object.keys(transitionKinds).length, 'no name twice');
});

test('clip and text movements begin and end where the item stands', () => {
  assert.ok(Object.keys(clipMotions).length >= 90 && Object.keys(clipLoops).length >= 45);
  assert.equal(new Set(Object.values(clipMotions)).size, Object.keys(clipMotions).length, 'no name twice');
  for (const kind of Object.keys(clipMotions)) assert.ok(motionGroups[kind], kind);
  for (const kind of Object.keys(clipLoops)) assert.ok(loopGroups[kind], kind);
  for (const kind of Object.keys(clipLoops)) {
    const clip = { motionLoop: cleanLoop({ kind }) };
    for (const at of [0, 0.3, 1, 5.7]) assert.ok(numbers(clipMotion(clip, at, 10)).every(Number.isFinite), kind);
  }
  for (const kind of Object.keys(clipMotions)) {
    const rest = clipMotion({ motionIn: { kind, duration: 0.5 }, motionOut: { kind, duration: 0.5 } }, 2, 2);
    assert.deepEqual(rest, { x: 0, y: 0, scale: 1, wide: 1, tall: 1, angle: 0, opacity: 1, blur: 0 }, kind);
    for (const at of [0, 0.1, 0.3, 0.45]) {
      const pose = clipMotion({ motionIn: { kind, duration: 0.5 } }, at, 2);
      assert.ok(numbers(pose).every(Number.isFinite), kind);
      for (const look of pose.looks ?? []) assert.ok(lookKinds.includes(look.kind), kind);
    }
  }
  const item = { text: 'One two', start: 0, end: 3 };
  for (const animation of Object.keys(captionAnimations)) {
    const appearance = normalizeCaptionAppearance({ animation });
    for (const at of [0, 0.05, 0.2, 0.4]) assert.ok(numbers(textMotion(textState(item, appearance, at))).every(Number.isFinite), animation);
    const { shown, ...state } = textState(item, appearance, 1.5);
    assert.deepEqual({ ...textMotion(state), shown }, { scale: 1, wide: 1, high: 1, x: 0, y: 0, angle: 0, blur: 0, opacity: 1, shown: item.text.length }, animation);
  }
  for (const exit of Object.keys(captionExits)) assert.ok(numbers(textMotion(textState(item, normalizeCaptionAppearance({ exit }), 2.95))).every(Number.isFinite), exit);
  // A movement turns the whole text or its parts.
  for (const kind of Object.keys(captionLoops)) { const { turn, split } = textState(item, normalizeCaptionAppearance({ loop: { kind } }), 1); assert.ok(turn || split, kind); }
  assert.equal(textState({ text: 'سلام يا جماعة', start: 0, end: 3 }, normalizeCaptionAppearance({ animation: 'type' }), 0).shown, 1);
});

test('text looks keep the new settings and drop what is not valid', () => {
  for (const [id, { label, font, color }] of Object.entries(captionStyles)) assert.ok(label && (font === undefined || validFont(font)) && /^#[a-f\d]{6}$/.test(color), id);
  const look = normalizeCaptionAppearance({ style: 'neon', font: 'Comic Sans MS', opacity: 0.5, spacing: 0.2, loop: { kind: 'sway' }, layout: { angle: 400 } });
  assert.deepEqual([look.font, look.opacity, look.spacing, look.loop.kind, look.layout.angle], ['Comic Sans MS', 0.5, 0.2, 'sway', 180]);
  assert.deepEqual(normalizeCaptionAppearance(look), look);
  const plain = normalizeCaptionAppearance({ font: 'x"; color: red', opacity: 'a', spacing: NaN, loop: { kind: 'constructor' }, layout: { angle: 0 } });
  for (const key of ['opacity', 'spacing', 'loop']) assert.equal(plain[key], undefined);
  assert.equal(plain.layout.angle, undefined);
  assert.equal(plain.font, normalizeCaptionAppearance({}).font);
});

test('drawn stickers are complete pictures', () => {
  assert.ok(Object.keys(shapes).length >= 120);
  for (const [id, { svg, width, height, name }] of Object.entries(shapes)) assert.ok(name && width > 100 && height > 100 && svg.endsWith('</svg>') && !/undefined|NaN/.test(svg), id);
});

test('markers are kept in order, once each', () => {
  assert.deepEqual(cleanMarkers([{ time: 3 }, { time: 1, beat: true }, { time: 1 }, { time: -1 }, { time: 'x' }, null, { time: 2, beat: true }]), [{ time: 1 }, { time: 2, beat: true }, { time: 3 }]);
  assert.deepEqual(cleanMarkers('no'), []);
});

test('a reworked clip turns back into the clip it was, also after a trim', () => {
  const clip = { id: 'c', assetId: 'a', in: 2, out: 6, volume: 1, keys: { x: [{ time: 2, value: 0, ease: 'slowStart' }, { time: 5, value: 1 }] }, curve: [{ time: 2, speed: 1 }, { time: 4, speed: 3 }] };
  const turned = workClip(clip, { reverse: true }, { id: 'b', duration: 4 });
  assert.deepEqual([turned.assetId, turned.in, turned.out, turned.keys, turned.curve], ['b', 0, 4, { x: [{ time: 1, value: 1, ease: 'slowEnd' }, { time: 4, value: 0 }] }, [{ time: 2, speed: 3 }, { time: 4, speed: 1 }]]);
  assert.deepEqual(workClip(turned), clip);
  assert.ok(Math.abs(clipLength(turned) - clipLength(clip)) < 1e-9);
  const trimmed = { ...turned, in: 1, out: 3 };
  assert.deepEqual([workClip(trimmed).in, workClip(trimmed).out], [3, 5]);
  // A second change keeps the whole part, so the trimmed ends can still be pulled out.
  const both = workClip(trimmed, { reverse: true, steady: 2 }, { id: 'd', duration: 4 });
  assert.deepEqual([both.assetId, both.in, both.out, both.source], ['d', 1, 3, { assetId: 'a', in: 2, out: 6 }]);
  const steady = workClip(trimmed, { steady: 2 }, { id: 'e', duration: 4 });
  assert.deepEqual([steady.in, steady.out], [1, 3]);
  assert.deepEqual(cleanWork({ steady: 9, noise: 0, smooth: 3, reverse: 'yes', flicker: true }), { steady: 3, flicker: true });
  assert.equal(cleanWork({ steady: 0 }), undefined);
});

test('a speed curve is exact in both directions and survives a cut', () => {
  // Each one is its own: at some moment it runs at a clearly different speed than any other.
  const shapes = Object.entries(speedCurves).filter(([key]) => key !== 'custom').map(([key, { points }]) => [key, Array.from({ length: 41 }, (_, index) => Math.log2(speedAt({ curve: points.map(([time, speed]) => ({ time, speed })) }, index / 40)))]);
  assert.ok(shapes.length >= 20);
  for (const [index, [key, shape]] of shapes.entries()) for (const [other, second] of shapes.slice(0, index)) assert.ok(shape.reduce((sum, speed, at) => sum + Math.abs(speed - second[at]), 0) / 41 > 0.35, `${key} and ${other}`);
  for (const { points } of Object.values(speedCurves)) {
    const clip = { id: 'c', assetId: 'a', in: 2, out: 12 };
    clip.curve = presetCurve(clip, points);
    const length = clipLength(clip);
    for (let time = -1; time < length + 1; time += 0.13) assert.ok(Math.abs(elapsedAt(clip, sourceAfter(clip, time)) - time) < 1e-9);
    const project = { tracks: [{ id: mainTrackId, kind: 'video', clips: [clip] }], transitions: [], captions: [] };
    const { left, right } = splitClip(project, trackEntries(project.tracks[0])[0], { fps: 30, duration: 20 }, length / 3);
    assert.ok(Math.abs(clipLength(left) + clipLength(right) - length) < 1e-5);
  }
  assert.equal(cleanCurve([{ time: 1, speed: 2 }]), undefined);
  assert.equal(cleanCurve('x'), undefined);
  assert.deepEqual(cleanCurve([{ time: 0, speed: 0 }, { time: 0, speed: 4 }, { time: 1, speed: 99 }]), [{ time: 0, speed: 0.1 }, { time: 1, speed: 10 }]);
});

test('sound on a speed curve has the right length and keeps its pitch', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-curve-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const samples = Float32Array.from({ length: 48000 * 2 * 4 }, (_, index) => 0.5 * Math.sin(2 * Math.PI * 440 * Math.floor(index / 2) / 48000));
  const [source, target] = ['a.raw', 'b.raw'].map((name) => path.join(folder, name));
  await fs.writeFile(source, Buffer.from(samples.buffer));
  const clip = { in: 0, out: 4 };
  clip.curve = presetCurve(clip, speedCurves.slowDown.points);
  for (const [pitch, check] of [[true, (hz) => Math.abs(hz - 440) < 8], [false, (hz) => hz > 600]]) {
    await retimeAudio(clip, source, target, pitch);
    const data = await fs.readFile(target);
    const result = new Float32Array(data.buffer, data.byteOffset, data.length / 4);
    assert.equal(result.length / 2, Math.round(clipLength(clip) * 48000));
    let turns = 0;
    for (let index = 1; index < 24000; index++) if (result[index * 2 - 2] < 0 && result[index * 2] >= 0) turns++;
    assert.ok(check(turns * 2), `${turns * 2} Hz`);
  }
});

test('the AI can use the new looks, sounds and marks', () => {
  const [a, b] = ['a', 'b'].map((letter) => letter.repeat(32));
  const assets = new Map([[a, { id: a, name: 'a', kind: 'video', duration: 10, hasAudio: true, width: 1920, height: 1080, fps: 30 }], [b, { id: b, name: 'b', kind: 'video', duration: 4, hasAudio: true, width: 1920, height: 1080, fps: 30 }]]);
  const project = { name: 'p', items: [a], captions: [], transitions: [], canvas: { mode: 'landscape', background: '#000000' },
    tracks: [{ id: mainTrackId, kind: 'video', name: 'Main', clips: [{ id: 'c', assetId: a, in: 2, out: 6, volume: 1, muted: false }] }] };
  const apply = (...edits) => { const result = applyEdits(project, assets, edits); return describeProject(result.project ?? result, assets); };
  const seen = apply({ do: 'change', id: 'c', voice_effect: 'deep', repeat: { kind: 'pulse' } }, { do: 'set_markers', times: [2, 1], beats: [1.5] }, { do: 'work', id: 'c', copy: b, work: { reverse: true, steady: 1 } },
    { do: 'add_text', text: 'Hi', start: 0, end: 1, look: { style: 'fire', rotation: 12, repeat: { kind: 'sway' } } });
  assert.deepEqual([seen.markers, seen.beats], [[1, 2], [1.5]]);
  const clip = seen.tracks.find(({ track }) => track === mainTrackId).items[0];
  assert.deepEqual([clip.voice_effect, clip.reversed, clip.stabilize, clip.asset, clip.repeat.kind], ['deep', true, 1, b, 'pulse']);
  assert.equal(seen.tracks.find(({ kind }) => kind === 'title').items[0].look.rotation, 12);
  for (const edit of [{ do: 'change', id: 'c', voice_effect: 'opera' }, { do: 'work', id: 'c', work: { reverse: true } }, { do: 'change', id: 'c', speed_curve: 'loop' }, { do: 'change', id: 'c', speed_curve: [{ at: 0, speed: 50 }, { at: 1, speed: 1 }] }, { do: 'add_text', text: 'x', start: 0, end: 1, look: { font: 'No Such Font' } },
    { do: 'add_text', text: 'x', start: 0, end: 1, look: { repeat: { kind: 'fly' } } }, { do: 'set_markers', times: ['a'] }]) assert.throws(() => apply(edit));
});

test('beats follow the tempo of the music', () => {
  const rise = Array.from({ length: 3000 }, (_, index) => index % 50 === 10 ? 5 : index % 25 === 10 ? 1 : 0.05);
  const beats = beatsOf(rise);
  assert.ok(Math.abs(beats.length - 60) <= 2, `${beats.length} beats`);
  assert.ok(beats.slice(1).every((beat, index) => Math.abs(beat - beats[index] - 0.5) < 0.03));
  assert.deepEqual(beatsOf(Array(3000).fill(0)), []);
});

test('no voice effect starts with uncleared memory', () => {
  // A click at full volume, or a value the encoder refuses: only now and then, so the way it is built is checked too.
  for (const [name, [, filters]] of Object.entries(voiceEffects)) assert.ok(!filters.includes('vibrato') || /adelay=\d+S:all=1,vibrato=[^,]+,atrim=start_sample=\d+/.test(filters), name);
  const silent = ['-v', 'error', '-f', 'lavfi', '-i', 'aevalsrc=0.4*sin(2*PI*330*t)*gt(t\\,0.5):s=48000:d=1'];
  for (const name of ['underwater', 'tremble']) {
    const runs = Array.from({ length: 4 }, () => spawnSync(media.ffmpeg, [...silent, '-af', voiceEffects[name][1], '-ac', '1', '-f', 's16le', 'pipe:1']).stdout);
    assert.equal(runs[0].length, 96000, `${name} keeps its length`);
    assert.ok(runs[0].subarray(0, 40000).every((value) => value === 0), `${name} starts silent`);
    assert.ok(runs.every((run) => run.equals(runs[0])), `${name} always sounds the same`);
  }
});

test('sound effects, reversed clips, recordings and beats work on real files', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-looks-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'clip.mp4');
  // Dark, then light; quiet, then a tone.
  ff('-f', 'lavfi', '-i', 'color=black:s=320x180:r=30:d=1.5', '-f', 'lavfi', '-i', 'color=white:s=320x180:r=30:d=1.5', '-f', 'lavfi', '-i', 'aevalsrc=0.4*sin(2*PI*330*t)*gt(t\\,1.5):s=48000:d=3',
    '-filter_complex', '[0][1]concat=n=2:v=1[v]', '-map', '[v]', '-map', '2:a', '-pix_fmt', 'yuv420p', '-c:a', 'aac', file);
  const asset = await media.inspect(file, null, folder);
  const loudness = (name, from) => { const { stdout } = spawnSync(media.ffmpeg, ['-v', 'error', '-ss', String(from), '-t', '0.5', '-i', name, '-map', '0:a:0', '-ac', '1', '-f', 's16le', 'pipe:1']);
    let peak = 0; for (let at = 0; at + 1 < stdout.length; at += 2) peak = Math.max(peak, Math.abs(stdout.readInt16LE(at))); return peak; };

  await Promise.all(Object.keys(voiceEffects).map(async (voiceEffect) => {
    const url = await media.voicePreview(asset, soundVariant({ voiceEffect }));
    assert.match(url, new RegExp(`/voice-${voiceEffect}\\?`));
    const sound = media.voiceFile(asset, voiceEffect);
    const { duration } = await media.inspect(sound, null, folder);
    assert.ok(duration > 2.9, `${voiceEffect} ${duration}`);
    assert.ok(loudness(sound, 2.2) > 800, `${voiceEffect} can be heard`);
  }));
  assert.equal(soundVariant({ voice: true, voiceEffect: 'deep' }), 'clean-deep');
  assert.equal(soundVariant({ voiceEffect: 'constructor' }), '');
  await assert.rejects(media.voicePreview(asset, 'opera'));

  const reversed = await media.inspect(await workedCopy(asset, 0.5, 3, { reverse: true }, folder), null, folder);
  assert.ok(Math.abs(reversed.duration - 2.5) < 0.05, `${reversed.duration}`);
  const [first, last] = await Promise.all([media.measure(reversed, 0.2), media.measure(reversed, 2.2)]);
  assert.ok(JSON.stringify(first) !== JSON.stringify(last));
  assert.ok(loudness(reversed.file, 0.2) > 5000 && loudness(reversed.file, 1.9) < 500, 'the sound runs backwards too');
  const parts = [];
  const smooth = await media.inspect(await workedCopy(asset, 0.5, 1.5, { smooth: 2, steady: 1, noise: 1, flicker: true }, folder, { advance: (part) => parts.push(part) }), null, folder);
  assert.deepEqual([Math.round(smooth.fps), Math.round(smooth.duration * 10), parts.at(-1), smooth.hasAudio], [Math.round(asset.fps * 2), 10, 1, true]);
  await assert.rejects(workedCopy(asset, 0, 1, {}, folder));
  await assert.rejects(workedCopy(asset, 0, 3, { reverse: true }, folder, { signal: AbortSignal.abort() }));
  assert.deepEqual((await fs.readdir(path.dirname(reversed.file))).filter((name) => name.startsWith('work-')), []);

  const raw = path.join(folder, 'raw.webm');
  ff('-f', 'lavfi', '-i', 'sine=f=300:d=1.2:r=48000', '-ac', '1', '-c:a', 'libopus', raw);
  const place = path.join(folder, 'recordings');
  for (const [skip, name] of [[0, 'Voice-over 1.m4a'], [0.2, 'Voice-over 2.m4a']]) {
    const saved = await saveRecording(await fs.readFile(raw), skip, place);
    assert.equal(path.basename(saved), name);
    assert.ok(Math.abs((await media.inspect(saved, null, folder)).duration - (1.2 - skip)) < 0.08);
  }
  assert.equal((await fs.readdir(place)).length, 2);

  const music = path.join(folder, 'music.wav');
  ff('-f', 'lavfi', '-i', 'aevalsrc=0.8*sin(2*PI*60*t)*exp(-14*mod(t\\,0.5)):s=44100:d=12', music);
  const beats = await findBeats(await media.inspect(music, null, folder));
  assert.ok(beats.length >= 22 && beats.length <= 25, `${beats.length} beats`);
  assert.ok(evaluate);
});
