const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { keepTogether } = require('../src/renderer/arrange.js');
const { normalizeCaptionAppearance } = require('../src/renderer/caption-styles.js');
const { clipAt } = require('../src/renderer/keyframes.js');
const { findLooks } = require('../src/renderer/look-search.js');
const { MoveProblem, addMove, moves, shapesOf, soundsIn } = require('../src/renderer/moves.js');
const { evaluate, mainTrackId, sourceAt, transitionWindows } = require('../src/renderer/project-model.js');
const { shapes } = require('../src/renderer/shape-library.js');
const { sounds } = require('../src/renderer/sound-library.js');

const id = (letter) => letter.repeat(32);
const [talk, other, song, photo] = ['a', 'b', 'c', 'd'].map(id);
const lengths = Object.fromEntries([...new Set(Object.keys(moves).flatMap(soundsIn))].map((name) => [name, sounds[name].duration ?? 1]).concat([['boom', 2.7], ['riser', 1.6], ['thud', 0.6]]));
const video = { kind: 'video', fps: 30, width: 1080, height: 1920, hasAudio: true };
const assets = new Map([[talk, { id: talk, ...video, duration: 60 }], [other, { id: other, ...video, duration: 60 }], [song, { id: song, kind: 'audio', duration: 120, hasAudio: true }], [photo, { id: photo, kind: 'image', width: 1080, height: 1920 }],
  ...Object.entries(lengths).map(([name, duration]) => [`sound-${name}`, { id: `sound-${name}`, soundKey: name, kind: 'audio', duration, hasAudio: true }]),
  ...[...new Set(Object.keys(moves).flatMap(shapesOf))].map((name) => [`shape-${name}`, { id: `shape-${name}`, shapeKey: name, kind: 'image', width: 300, height: 300 }])]);
let number = 0;
const clip = (assetId, from, to, more) => ({ id: `${(++number).toString(16).padStart(32, '0')}`, assetId, in: from, out: to, volume: 1, muted: false, ...more });
const row = (letter, kind, clips, more) => ({ id: letter === mainTrackId ? letter : id(letter), kind, name: letter, clips, locked: false, hidden: false, muted: false, ...more });
const title = (text, start, length) => ({ id: `${(++number).toString(16).padStart(32, '0')}`, text, preset: 'hook', start, in: 0, out: length, appearance: normalizeCaptionAppearance({}) });
const make = (main, ...rows) => ({ name: 'P', items: [talk, other, song, photo], canvas: { mode: 'source' }, rippleOthers: false, captions: [], transitions: [], tracks: [...rows, row(mainTrackId, 'video', main), row('e', 'audio', [clip(song, 0, 20, { start: 0, volume: 0.3 })])] });
const usual = () => make([clip(talk, 5, 11), clip(talk, 20, 26), clip(other, 10, 18)], row('f', 'title', [title('later', 12, 2)]));
const place = (project, move, time, more) => {
  const result = addMove(project, move, { assets, time, rate: 30, sound: (name) => assets.get(`sound-${name}`), shape: (name) => assets.get(`shape-${name}`), ...more });
  // It can be saved and opened again with nothing lost, and the usual rules of an edit leave it as it is.
  assert.deepEqual(validatedProject(result.project, assets).tracks, JSON.parse(JSON.stringify(result.project.tracks)), move);
  assert.deepEqual(keepTogether(project, result.project).tracks, result.project.tracks, move);
  return { ...result, before: evaluate(project), now: evaluate(result.project) };
};
const volumeAt = ({ now }, asset, time) => { const entry = now.entries.find(({ clip: item, start, end }) => item.assetId === asset && time >= start && time < end); return clipAt(entry.clip, sourceAt(entry, time)).volume; };
const near = (a, b, reach = 0.02) => assert.ok(Math.abs(a - b) <= reach, `${a} is not ${b}`);

test('every move fits on a usual video, names real sounds and drawings, and never makes the video longer by accident', () => {
  assert.ok(Object.keys(moves).length >= 40);
  assert.equal(new Set(Object.values(moves).map(({ name }) => name)).size, Object.keys(moves).length, 'no name twice');
  for (const [name, move] of Object.entries(moves)) {
    assert.ok(move.name && move.group && move.detail && move.length > 0, name);
    assert.ok(soundsIn(name).every((sound) => sounds[sound] && !sounds[sound].old && lengths[sound]), name);
    assert.ok(shapesOf(name).every((shape) => shapes[shape]), name);
    for (const time of [0.8, 5.9, 11.5, 19.97]) {
      if (name === 'flashback' && time > 19) { assert.throws(() => place(usual(), name, time), MoveProblem); continue; }
      const { before, now, added, chosen } = place(usual(), name, time);
      const longer = { character: 2.4, scratch: 2.6, cutToBlack: 1, snapshot: 1.6, awkward: 2.8, toBeContinued: 2.8, theEnd: 3 }[name] ?? 0;
      near(now.duration, before.duration + longer);
      for (const { track, entries } of now.tracks) for (const [index, entry] of entries.sort((a, b) => a.start - b.start).entries()) assert.ok(!index || entry.start >= entries[index - 1].end - 0.001, `${name}: ${track.name}`);
      assert.ok(!added.length || now.entries.some(({ clip: item }) => item.id === chosen), name);
      // The main video stays whole: nothing of it is cut away or left out.
      if (!longer && name !== 'loop') assert.deepEqual(now.entries.filter(({ track }) => track.id === mainTrackId).map(({ clip: item, start, end }) => [item.id, item.in, item.out, start, end]), before.entries.filter(({ track }) => track.id === mainTrackId).map(({ clip: item, start, end }) => [item.id, item.in, item.out, start, end]), name);
      const parts = now.entries.filter(({ clip: item }) => added.includes(item.id));
      assert.equal(new Set(parts.map(({ clip: item }) => item.group)).size, parts.length ? 1 : 0, name);
    }
  }
});

test('a held picture moves everything after it, and the music goes on', () => {
  const { now, at } = place(usual(), 'character', 8);
  const main = now.entries.filter(({ track }) => track.id === mainTrackId);
  assert.deepEqual(main.map(({ start, end }) => [start, end].map((time) => Math.round(time * 100) / 100)), [[0, 6], [6, 8], [8, 10.4], [10.4, 14.4], [14.4, 22.4]]);
  assert.equal(at, 8);
  assert.equal(main[2].clip.freeze, 22);
  near(now.entries.find(({ clip: item }) => item.text === 'later').start, 14.4);
  assert.deepEqual(now.entries.filter(({ clip: item }) => item.preset && item.preset !== 'hook').map(({ clip: item }) => item.preset).sort(), ['flash', 'noir', 'zoom']);
  assert.equal(now.entries.filter(({ clip: item }) => item.assetId === song).length, 1);
  const locked = usual();
  locked.tracks.find(({ id: key }) => key === mainTrackId).locked = true;
  assert.throws(() => place(locked, 'character', 8), MoveProblem);
  assert.throws(() => place(make([clip(photo, 0, 5)]), 'scratch', 2), /video clip/);
  assert.throws(() => place(make([]), 'crashZoom', 2), /Put a video/);
});

test('picture moves can target the selected image instead of the main video', () => {
  const project = make([clip(talk, 5, 11)], row('1', 'video', [clip(photo, 0, 5, { start: 6 })]));
  const imageRow = project.tracks.find(({ clips }) => clips.some(({ assetId }) => assetId === photo));
  const image = imageRow.clips[0];
  const result = place(project, 'snapshot', 7, { selected: new Set([image.id]) });
  assert.ok(result.now.entries.some(({ clip, track }) => track.kind === 'effect' && clip.preset === 'polaroid'), 'snapshot applies its picture effect');
  assert.deepEqual(result.now.entries.filter(({ track }) => track.id === mainTrackId).map(({ clip }) => clip.id), project.tracks.find(({ id }) => id === mainTrackId).clips.map(({ id }) => id));
  const pan = place(project, 'photoPan', 7, { selected: new Set([image.id]) });
  assert.ok(pan.now.entries.some(({ clip, track }) => clip.assetId === photo && track.id !== imageRow.id), 'photo pan copies the selected image');
});

test('silence before the hit keeps what was set for the music before', () => {
  const project = usual();
  const music = project.tracks.at(-1).clips[0];
  music.keys = { volume: [{ time: 2, value: 0.3 }, { time: 3, value: 0.1 }, { time: 12, value: 0.1 }, { time: 13, value: 0.3 }] };
  const result = place(project, 'silenceHit', 8);
  for (const [time, volume] of [[1, 0.3], [5, 0.1], [7.35, 0.1], [7.6, 0], [7.9, 0], [8.1, 0.1], [11, 0.1], [14, 0.3]]) near(volumeAt(result, song, time), volume, 0.011);
  near(volumeAt(result, talk, 7.7), 0, 0.001);
  near(volumeAt(result, talk, 9), 1, 0.001);
  const boom = result.now.entries.find(({ clip: item }) => item.assetId === 'sound-boom');
  near(boom.start, 8);
  // The build-up ends at the playhead, also when there is little room before it.
  const up = place(usual(), 'buildUp', 1).now.entries.find(({ clip: item }) => item.assetId === 'sound-riser');
  near(up.start, 0);
  near(up.end, 1);
  near(up.clip.in, 0.6);
});

test('the sound of a clip reaches past its cut', () => {
  const first = place(usual(), 'soundFirst', 5.5);
  const [piece] = first.now.entries.filter(({ clip: item, track }) => item.assetId === talk && track.kind === 'audio');
  assert.deepEqual([piece.start, piece.end, piece.clip.in, piece.clip.out].map((time) => Math.round(time * 100) / 100), [5.3, 12, 19.3, 26]);
  const main = first.now.entries.filter(({ track }) => track.id === mainTrackId);
  assert.deepEqual([main[0].clip.muted, main[1].clip.muted, main[0].clip.fadeOut, main[1].clip.group === piece.clip.group], [false, true, 0.7, true]);
  const stays = place(usual(), 'soundStays', 5.5);
  const [rest] = stays.now.entries.filter(({ clip: item, track }) => item.assetId === talk && track.kind === 'audio');
  assert.deepEqual([rest.start, rest.end, rest.clip.in, rest.clip.out].map((time) => Math.round(time * 100) / 100), [0, 6.7, 5, 11.7]);
  assert.throws(() => place(make([clip(talk, 5, 11), clip(other, 0, 8)]), 'soundFirst', 5), /no sound before/);
  assert.throws(() => place(make([clip(talk, 50, 60), clip(other, 0, 8)]), 'soundStays', 9), /no sound after/);
  assert.throws(() => place(make([clip(talk, 5, 11)]), 'soundFirst', 5), /cut between two clips/);
});

test('whip with a whoosh is a ready-made move with a transition and sound', () => {
  const { project } = place(usual(), 'whip', 5.5);
  assert.ok(project.transitions.some(({ kind }) => kind === 'whip'));
  assert.ok(evaluate(project).entries.some(({ clip }) => clip.assetId === 'sound-whoosh-fast'));
});

test('the cut move family offers distinct transitions and sounds', () => {
  const cases = [
    ['softSwipeCut', 'slideOver', 'sound-swipe-soft'],
    ['sharpWhipCut', 'whip', 'sound-whoosh-sharp'],
    ['risingWhipCut', 'whipUp', 'sound-whoosh-rise'],
    ['airCut', 'dolly', 'sound-whoosh-air'],
    ['tunnelCut', 'tunnel', 'sound-whoosh-tunnel'],
    ['bubbleCut', 'bubbles', 'sound-bubble-one'],
    ['crystalCut', 'prism', 'sound-glass-clink'],
    ['inkCut', 'ink', 'sound-suck-in'],
    ['lightLeakCut', 'lightLeak', 'sound-whoosh-rumble'],
    ['thunderCut', 'lightning', 'sound-thunder']
  ];
  for (const [move, kind, sound] of cases) {
    const { project } = place(usual(), move, 5.5);
    assert.ok(project.transitions.some((transition) => transition.kind === kind), `${move}: ${kind}`);
    assert.ok(evaluate(project).entries.some(({ clip }) => clip.assetId === sound), `${move}: ${sound}`);
  }
});

test('jump cuts alternate, numbers count on, and the end of a loop leads to its start', () => {
  const jumps = make([clip(talk, 0, 3), clip(talk, 4, 7), clip(talk, 8, 11), clip(talk, 12, 15), clip(other, 0, 4)]);
  const shots = place(jumps, 'secondCamera', 1);
  assert.deepEqual(shots.now.entries.filter(({ track }) => track.id === mainTrackId).map(({ clip: item }) => item.transform?.scale ?? 1), [1, 1.18, 1, 1.18, 1]);
  assert.match(shots.told, /2 shots/);
  // Once more changes nothing: the shots differ already.
  assert.throws(() => place(shots.project, 'secondCamera', 1), MoveProblem);
  let project = usual();
  for (const time of [1, 5, 9]) ({ project } = place(project, 'count', time));
  assert.deepEqual(evaluate(project).entries.filter(({ clip: item }) => /^\d$/.test(item.text)).map(({ clip: item, start }) => [item.text, Math.round(start)]).sort(), [['1', 1], ['2', 5], ['3', 9]]);

  const loop = place(usual(), 'loop', 3);
  const main = loop.now.entries.filter(({ track }) => track.id === mainTrackId);
  near(main[0].clip.in, 5.6);
  assert.deepEqual([main.at(-1).clip.in, main.at(-1).clip.out].map((time) => Math.round(time * 100) / 100), [5, 5.6]);
  const [melt] = transitionWindows(loop.project, assets);
  assert.deepEqual([melt.kind, melt.to], ['dissolve', main.at(-1).clip.id]);
  near(loop.now.entries.find(({ clip: item }) => item.assetId === song).end, 20);
  near(loop.now.entries.find(({ clip: item }) => item.text === 'later').start, 11.4);
});

test('the AI adds the same moves with its own words', () => {
  const { applyEdits } = require('../src/renderer/claude-edits.js');
  const before = usual();
  const known = new Set(before.tracks.flatMap(({ clips }) => clips.map((item) => item.id)));
  const { project, created } = applyEdits(before, assets, [{ do: 'add_move', move: 'crashZoom', start: 2 }, { do: 'add_move', move: 'character', start: 8, texts: ['SARA', 'the baker'] }]);
  const all = evaluate(project).entries.map(({ clip: item }) => item);
  assert.deepEqual(all.filter(({ text }) => text && text !== 'later').map(({ text }) => text).sort(), ['SARA', 'the baker']);
  assert.ok(created.flat().length >= 10 && created.flat().every((key) => all.find((item) => item.id === key).by === 'claude'));
  // The user's own clips stay theirs, also the second half of a clip that was held in the middle.
  assert.ok(all.filter(({ by }) => by === 'claude').every((item) => created.flat().includes(item.id) && !known.has(item.id)));
  assert.match(findLooks({ kind: 'moves', words: 'name' }).looks.moves.character, /Texts: "THE NAME", "and who this is"/);
  for (const [edit, words] of [[{ move: 'nope', start: 1 }, /Unknown move/], [{ move: 'crashZoom', start: 1, texts: ['A'] }, /no texts/], [{ move: 'scratch', start: 1, texts: ['A', 'B'] }, /one text/], [{ move: 'hook' }, /start/], [{ move: 'soundFirst', start: 1, where: 2 }, /no field/]])
    assert.throws(() => applyEdits(usual(), assets, [{ do: 'add_move', ...edit }]), words);
});
