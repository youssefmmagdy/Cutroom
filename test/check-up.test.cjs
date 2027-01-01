const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { normalizeCaptionAppearance, projectCaptionAppearance } = require('../src/renderer/caption-styles.js');
const { applyFix, checkProject } = require('../src/renderer/check-up.js');
const { addMove } = require('../src/renderer/moves.js');
const { evaluate, mainTrackId } = require('../src/renderer/project-model.js');

const id = (letter) => letter.repeat(32);
const [talk, wide, song, photo] = ['a', 'b', 'c', 'd'].map(id);
const assets = new Map([[talk, { id: talk, name: 'talk.mp4', kind: 'video', fps: 30, width: 1080, height: 1920, duration: 120, hasAudio: true }], [wide, { id: wide, name: 'wide.mp4', kind: 'video', fps: 30, width: 1920, height: 1080, duration: 60, hasAudio: true }],
  [song, { id: song, name: 'nasheed.mp3', kind: 'audio', duration: 180, hasAudio: true }], [photo, { id: photo, name: 'photo.jpg', kind: 'image', width: 200, height: 300 }]]);
let number = 0;
const key = () => (++number).toString(16).padStart(32, '0');
const clip = (assetId, from, to, more) => ({ id: key(), assetId, in: from, out: to, volume: 1, muted: false, ...more });
const title = (text, start, length, more) => ({ id: key(), text, preset: 'hook', start, in: 0, out: length, appearance: normalizeCaptionAppearance({ layout: { y: 40 }, ...more }) });
const cue = (text, start, end, more) => ({ id: key(), text, start, end, ...more });
const row = (letter, kind, clips, more) => ({ id: letter === mainTrackId ? letter : letter.charCodeAt(0).toString(16).padStart(32, '0'), kind, name: letter, clips, locked: false, hidden: false, muted: false, ...more });
const make = (main, rows = [], more) => ({ name: 'P', items: [talk, wide, song, photo], canvas: { mode: 'portrait', width: 1080, height: 1920, background: '#000000' }, rippleOthers: false, captions: [], captionLanguage: 'auto', captionLayout: { scale: 100, x: 50, y: 70, alignment: 2 }, transitions: [], tracks: [...rows, row(mainTrackId, 'video', main)], ...more });
// Somebody talks without a pause, and the song is much quieter.
const runs = new Map([[talk, [{ start: 0, end: 120, level: -20 }]], [wide, [{ start: 0, end: 60, level: -20 }]]]);
const even = (seconds, value) => new Uint8Array(seconds * 100).fill(value);
const peaks = new Map([[talk, even(120, 120)], [wide, even(60, 120)], [song, even(180, 120)]]);
const look = (project, more) => checkProject(project, assets, { rate: 30, runs, peaksOf: (asset) => peaks.get(asset), ...more });
const ids = (list) => list.map((finding) => finding.id);
const only = (list, name) => list.find((finding) => finding.id === name) ?? assert.fail(`${name} is not in ${ids(list)}`);
// A fix can be saved, and what it was for is gone.
const fixed = (project, name, more) => {
  const next = applyFix(project, only(look(project, more), name).fix);
  assert.doesNotThrow(() => validatedProject(next, assets));
  assert.ok(!ids(look(next, more)).includes(name), `${name} is still there`);
  return next;
};
// Four shots with a text at the start and captions all through: nothing to say about it.
const good = () => make([clip(talk, 0, 6), clip(talk, 10, 16, { transform: { scale: 1.2 } }), clip(talk, 20, 26), clip(talk, 30, 36, { transform: { scale: 1.2 } })],
  [row('t', 'title', [title('Three things nobody tells you', 0, 3)]), row('n', 'audio', [clip(song, 0, 24, { start: 0, volume: 0.1, fadeOut: 1 })])],
  { captions: Array.from({ length: 12 }, (_, index) => cue('four words in here', index * 2, index * 2 + 2)) });

test('a good video has nothing to say about it, and an empty one neither', () => {
  assert.deepEqual(ids(look(good())), []);
  assert.deepEqual(look(make([])), []);
  assert.deepEqual(ids(checkProject(good(), assets)), []);
});

test('a recording that is heard in one ear only is found and played on both sides', () => {
  const video = make([clip(talk, 0, 6), clip(wide, 0, 6), clip(talk, 10, 16)]);
  const sides = new Map([[talk, { left: -82, right: -21 }], [wide, { left: -30, right: -22 }]]);
  const next = fixed(video, 'sides', { sides });
  assert.deepEqual(next.tracks[0].clips.map((item) => item.sides), ['right', undefined, 'right']);
  assert.ok(!ids(look(video)).includes('sides'));
  assert.ok(!ids(look(video, { sides: new Map([[talk, { left: -91, right: -65 }]]) })).includes('sides'));
});

test('broken things are found where they are', () => {
  const project = good();
  project.tracks.at(-1).clips.push(clip(id('e'), 0, 2));
  project.tracks.at(-1).clips.splice(1, 0, clip(talk, 50, 50.066));
  const list = look(project);
  assert.deepEqual(ids(list).slice(0, 2), ['missing', 'short']);
  assert.ok(Math.abs(list[0].places[0].time - 24.066) < 0.001);
  assert.equal(only(list, 'short').places[0].time, 6);

  const tail = good();
  Object.assign(tail.tracks[1].clips[0], { out: 27 });
  tail.tracks[0].clips.push(title('Bye bye', 25, 2));
  const next = fixed(tail, 'tail');
  assert.equal(evaluate(next).duration, 24);
  assert.equal(next.tracks[0].clips.length, 1);
  assert.equal(next.tracks.at(-1), tail.tracks.at(-1));
  tail.tracks[1].locked = true;
  assert.equal(only(look(tail), 'tail').fix, undefined);

  const doubled = good();
  doubled.tracks[1].clips.push();
  doubled.tracks.unshift(row('d', 'audio', [clip(talk, 2, 6, { start: 2 })]));
  const quiet = fixed(doubled, 'echo');
  assert.deepEqual(quiet.tracks.at(-1).clips.map(({ muted }) => muted), [true, false, false, false]);
  // The same video a second later is no echo, and neither is a sound effect that comes again.
  doubled.tracks[0].clips[0].in = 60;
  doubled.tracks[0].clips[0].out = 64;
  assert.ok(!ids(look(doubled)).includes('echo'));

  const words = new Map([[talk, { from: 0, to: 120, words: [{ text: 'nobody', start: 5.7, end: 6.4 }, { text: 'tells', start: 9.2, end: 9.98 }] }]]);
  assert.deepEqual(only(look(good(), { transcripts: words }), 'torn').places.map(({ time }) => time), [5.95]);
  const sample = good();
  sample.tracks[0].clips[0].text = 'Your headline';
  assert.match(only(look(sample), 'placeholder').detail, /“Your headline”/);
});

test('a logo stays to the end when the video got longer', () => {
  const withLogo = (length, more) => { const next = good(); next.tracks.splice(1, 0, row('l', 'video', [clip(photo, 0, length, { start: 0, transform: { scale: 0.2, x: 0.3, y: -0.4 } }), ...(more ?? [])])); return next; };
  assert.ok(!ids(look(withLogo(24))).includes('logo'));
  const next = fixed(withLogo(18), 'logo');
  assert.equal(next.tracks[1].clips[0].out, 24);
  // A short picture at the start is not a logo, and another item in its way keeps the fix back.
  assert.ok(!ids(look(withLogo(3))).includes('logo'));
  assert.equal(only(look(withLogo(18, [clip(photo, 0, 2, { start: 20 })])), 'logo').fix, undefined);
});

test('sound is measured: voices, music and silence', () => {
  const uneven = good();
  uneven.tracks.at(-1).clips[2].volume = 0.2;
  const next = fixed(uneven, 'levels');
  assert.ok(Math.abs(next.tracks.at(-1).clips[2].volume - 1) < 0.01);

  const loud = good();
  Object.assign(loud.tracks[1].clips[0], { volume: 0.8 });
  const lowered = fixed(loud, 'music');
  assert.ok(lowered.tracks[1].clips[0].keys.volume.length >= 2);
  assert.match(only(look(loud), 'music').detail, /2 dB/);
  // With points of its own the music was set by hand. It is still too loud, but nothing is changed.
  loud.tracks[1].clips[0].keys = { volume: [{ time: 0, value: 0.8 }] };
  assert.equal(only(look(loud), 'music').fix, undefined);

  const chopped = good();
  delete chopped.tracks[1].clips[0].fadeOut;
  assert.ok(fixed(chopped, 'chopped').tracks[1].clips[0].fadeOut > 1);

  const waves = new Map(peaks);
  waves.set(talk, even(120, 120).fill(0, 0, 150).fill(0, 1200, 1500));
  const holes = look(make([clip(talk, 0, 24)]), { peaksOf: (asset) => waves.get(asset) });
  assert.match(only(holes, 'quietStart').title, /1\.5 seconds/);
  assert.equal(only(holes, 'silence').places[0].time, 12);
  assert.ok(ids(look(make([clip(photo, 0, 5)]))).includes('mute'));
});

test('texts are long enough on screen, large enough and beside the buttons of the apps', () => {
  const project = good();
  project.captions = [cue('this caption has far too many words for its time', 0, 1), cue('short', 4, 4.3), cue(`${'one long line after another '.repeat(5)}`.trim(), 6, 14)];
  project.tracks[0].clips.push(title('gone before you see it', 4, 0.6));
  const list = look(project);
  for (const name of ['fast', 'long', 'hurried']) assert.equal(only(list, name).places.length, 1, name);
  assert.ok(fixed(project, 'fast').captions[0].end > 2.5);

  // Captions of two or three words follow the voice: only a voice that is too fast for all of them counts.
  const words = 'This is a fast voice but every single word can be read along with it'.split(' ');
  const few = (seconds) => Array.from({ length: 5 }, (_, index) => { const text = words.slice(index * 3, index * 3 + 3).join(' '); return cue(text, index * seconds, index * seconds + seconds, { words: [{ from: 0, to: text.length, start: 0, end: seconds }] }); });
  assert.ok(!ids(look({ ...good(), captions: few(0.65) })).includes('fast'));
  assert.ok(ids(look({ ...good(), captions: few(0.4) })).includes('fast'));
  assert.ok(fixed(project, 'long').captions.length > 3);
  const [, stays] = fixed(project, 'hurried').tracks[0].clips;
  assert.ok(stays.out > 1.6);

  const low = good();
  low.captionLayout = { scale: 100, x: 50, y: 95, alignment: 2 };
  low.tracks[0].clips[0].appearance = normalizeCaptionAppearance({ layout: { y: 2, alignment: 8 } });
  const [under] = look(low);
  assert.deepEqual([under.id, under.places.length], ['buttons', 13]);
  const up = fixed(low, 'buttons');
  assert.ok(projectCaptionAppearance(up).layout.y <= 84 && projectCaptionAppearance(up).layout.y > 78);
  assert.ok(up.tracks[0].clips[0].appearance.layout.y >= 5);
  // A wide video has no such buttons.
  assert.ok(!ids(look({ ...low, canvas: { mode: 'landscape', width: 1920, height: 1080 } })).includes('buttons'));

  const small = good();
  small.tracks[0].clips[0].appearance = normalizeCaptionAppearance({ layout: { y: 40, scale: 40 } });
  assert.equal(only(look(small), 'tiny').level, 'tip');
  const gap = good();
  gap.captions.splice(4, 3);
  assert.equal(only(look(gap), 'uncaptioned').places.length, 1);
  assert.equal(only(look({ ...good(), captions: [] }), 'captions').fix.open, 'captions');
});

test('pictures fill the frame, and the rhythm keeps going', () => {
  const bars = good();
  bars.tracks.at(-1).clips.push(clip(wide, 0, 3));
  assert.equal(only(look(bars), 'bars').places.length, 1);
  const filled = fixed(bars, 'bars');
  assert.equal(filled.tracks.at(-1).clips[4].transform.fit, 'fill');
  assert.ok(!ids(look({ ...bars, canvas: { ...bars.canvas, background: 'blur' } })).includes('bars'));
  assert.match(only(look(make([clip(photo, 0, 5, { transform: { fit: 'fill' } })])), 'soft').detail, /6\.4 times/);

  const jumps = make([clip(talk, 0, 3), clip(talk, 4, 7), clip(talk, 8, 11), clip(talk, 12, 15)]);
  const finding = only(look(jumps), 'jumps');
  assert.equal(finding.places.length, 3);
  assert.ok(!ids(look(addMove(jumps, finding.fix.move, { assets, time: 0 }).project)).includes('jumps'));

  const calm = make([clip(talk, 0, 30)]);
  const list = look(calm);
  for (const name of ['same', 'start']) {
    const { fix } = only(list, name);
    assert.ok(!ids(look(addMove(calm, fix.move, { assets, time: fix.time }).project)).includes(name), name);
  }
  const hidden = good();
  hidden.tracks[0].hidden = true;
  assert.equal(fixed(hidden, `row:${hidden.tracks[0].id}`).tracks[0].hidden, false);
});

test('a very long project is looked through quickly', () => {
  const project = make(Array.from({ length: 700 }, (_, index) => clip(talk, index % 100, index % 100 + 5)), [row('t', 'title', Array.from({ length: 700 }, (_, index) => title('some words here', index * 5, 2)))],
    { captions: Array.from({ length: 1700 }, (_, index) => cue('four words in here', index * 2, index * 2 + 2)) });
  const from = performance.now();
  look(project);
  assert.ok(performance.now() - from < 1500, `${performance.now() - from} ms`);
});

test('the AI gets the same list, with times and items', async () => {
  const { createActions } = require('../src/main/claude-actions.cjs');
  const project = good();
  project.tracks[0].clips.push(title('gone before you see it', 4, 0.6));
  const call = createActions({ project: async () => ({ project, assets }), media: () => assets, announce() {}, speechOf: async (asset) => runs.get(asset.id), wavesOf: async (asset) => peaks.get(asset.id), wordsOf: async () => null });
  const { problems, ideas } = await call('check_video', {});
  assert.deepEqual(problems.map(({ what, at, items, suggested_fix }) => [what, at, items, suggested_fix]), [['One text is gone before it can be read', [4], [project.tracks[0].clips[1].id], 'Let them stay longer']]);
  assert.deepEqual(ideas, []);
});
