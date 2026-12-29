const assert = require('node:assert/strict');
const test = require('node:test');
const { validatedProject } = require('../src/main/project-check.cjs');
const { changeTogether, keepTogether, slipClip, splitTogether } = require('../src/renderer/arrange.js');
const { bestColumns, cameraTimes } = require('../src/renderer/camera-panel.js');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { cameraLimit, cameraOf, inRowOrder, joinPieces, makeCameras, shareClock, shiftCamera, soundFrom, soundsAt, switchCamera } = require('../src/renderer/cameras.js');
const { carried, redrawn } = require('../src/renderer/compounds.js');
const { cutTimes } = require('../src/renderer/cuts.js');
const { swapMedia, ToolProblem } = require('../src/renderer/cut-tools.js');
const { evaluate, mainTrackId, trackEntries } = require('../src/renderer/project-model.js');

const [a, b, c, m, p] = ['a', 'b', 'c', 'd', 'e'].map((letter) => letter.repeat(32));
const video = (id, duration, more) => [id, { id, kind: 'video', duration, fps: 30, width: 1920, height: 1080, hasAudio: true, ...more }];
const assets = new Map([video(a, 60), video(b, 70), video(c, 30), [m, { id: m, kind: 'audio', duration: 50, hasAudio: true }], [p, { id: p, kind: 'image', width: 100, height: 100 }]]);
const clip = (id, assetId, from, to, start, more) => ({ id, assetId, in: from, out: to, volume: 1, muted: false, ...(start !== undefined && { start }), ...more });
const row = (id, kind, clips) => ({ id, kind, name: id, clips, locked: false, hidden: false, muted: false });
const make = (main, ...rows) => ({ name: 'P', canvas: { mode: 'source' }, items: [a, b, c, m, p], captions: [], transitions: [], tracks: [...rows, row(mainTrackId, 'video', main)] });
const all = (project) => evaluate(project).entries;
const get = (project, id) => all(project).find((entry) => entry.clip.id === id);
const round = (value) => Math.round(value * 1000) / 1000;
const names = { [a]: 'a', [b]: 'b', [c]: 'c', [m]: 'm' };
// Every piece as file, from, to, start and end.
const seen = (project, kind) => project.tracks.filter((track) => track.kind === kind).flatMap(trackEntries).sort((x, y) => x.start - y.start).map(({ clip: item, start, end }) => [names[item.assetId], ...[item.in, item.out, start, end].map(round)]);
const ok = (project) => { const checked = validatedProject(project, assets); assert.deepEqual(checked.tracks.map(({ clips }) => clips.map(({ cams }) => cams)), project.tracks.map(({ clips }) => clips.map(({ cams }) => cams))); return project; };
// The same moment comes 5 s later in b than in a, and 10 s earlier in c. The microphone started 2 s before a.
const shifts = new Map([[a, 0], [b, 5], [c, -10], [m, 2]]);
const three = () => make([clip('a1', a, 2, 58), clip('b1', b, 0, 70), clip('c1', c, 0, 30)]);
const pick = (project, ...ids) => ids.map((id) => get(project, id));
const camera = (project = three()) => makeCameras(project, assets, { pictures: pick(project, 'a1', 'b1', 'c1'), shifts });

test('several recordings become one clip with one sound', () => {
  const { next, id, cams, sound } = camera();
  assert.deepEqual([id, sound], ['a1', 'camera']);
  assert.deepEqual(cams.map(({ assetId, shift }) => [names[assetId], shift]), [['a', 0], ['b', 5], ['c', -10]]);
  assert.deepEqual(seen(ok(next), 'video'), [['a', 2, 58, 0, 56]]);
  assert.deepEqual(seen(next, 'audio'), [['a', 2, 58, 0, 56]]);
  const [picture, voice] = [get(next, 'a1').clip, next.tracks.find(({ kind }) => kind === 'audio').clips[0]];
  assert.deepEqual([picture.muted, voice.muted, Boolean(picture.group), picture.group === voice.group], [true, false, true, true]);
  assert.equal(cameraOf(picture), 0);
  assert.deepEqual([...carried(next).items].sort(), [a, b, c]);
  assert.throws(() => makeCameras(three(), assets, { pictures: pick(three(), 'a1'), shifts }), ToolProblem);
  // The microphone takes over, and the camera fills what it did not hear.
  const spoken = make([clip('a1', a, 2, 58, undefined, { volume: 0.8 }), clip('b1', b, 0, 70)], row('11', 'audio', [clip('m1', m, 3, 50, 0, { voice: true })]));
  const made = makeCameras(spoken, assets, { pictures: pick(spoken, 'a1', 'b1'), sounds: pick(spoken, 'm1'), shifts });
  assert.equal(made.sound, 'microphone');
  assert.deepEqual(seen(ok(made.next), 'audio'), [['m', 4, 50, 0, 46], ['a', 48, 58, 46, 56]]);
  const sounds = made.next.tracks.filter(({ kind }) => kind === 'audio').flatMap(({ clips }) => clips);
  assert.deepEqual(sounds.map(({ voice: clean, volume }) => [Boolean(clean), volume]), [[true, 1], [false, 0.8]]);
  assert.equal(new Set([get(made.next, 'a1').clip.group, ...sounds.map(({ group }) => group)]).size, 1);
});

test('pieces, silent cameras and faster clips are taken over', () => {
  // The first camera is silent, so the second one is heard. Its own pieces stay where they are.
  const project = make([clip('a1', a, 0, 10, undefined, { muted: true }), clip('a2', a, 20, 40, undefined, { muted: true, speed: 2 })], row('12', 'video', [clip('b1', b, 5, 15, 0)]));
  const { next } = makeCameras(project, assets, { pictures: pick(project, 'a1', 'a2', 'b1'), shifts });
  assert.deepEqual(seen(ok(next), 'video'), [['a', 0, 10, 0, 10], ['a', 20, 40, 10, 20]]);
  assert.deepEqual(seen(next, 'audio'), [['b', 5, 15, 0, 10], ['b', 25, 45, 10, 20]]);
  assert.equal(next.tracks.filter(({ kind }) => kind === 'video').length, 1);
  const quiet = make([clip('a1', a, 0, 10, undefined, { muted: true }), clip('b1', b, 5, 15, undefined, { muted: true })]);
  assert.equal(makeCameras(quiet, assets, { pictures: pick(quiet, 'a1', 'b1'), shifts }).sound, '');
  // Sound that was taken out before is not doubled.
  const apart = make([clip('a1', a, 0, 10, undefined, { muted: true, group: 'ab' }), clip('b1', b, 5, 15)], row('11', 'audio', [clip('a9', a, 0, 10, 0, { group: 'ab', volume: 0.4 })]));
  const taken = makeCameras(apart, assets, { pictures: pick(apart, 'a1', 'b1'), shifts }).next;
  assert.deepEqual(seen(ok(taken), 'audio'), [['a', 0, 10, 0, 10]]);
  assert.equal(taken.tracks[0].clips[0].volume, 0.4);
  const locked = make([clip('a1', a, 0, 10), clip('b1', b, 0, 10)]);
  locked.tracks[0].locked = true;
  assert.throws(() => makeCameras(locked, assets, { pictures: pick(locked, 'a1', 'b1'), shifts }), /locked/);
  const back = make([clip('a1', a, 0, 10, undefined, { source: { assetId: a, in: 0, out: 10 }, work: { reverse: true } }), clip('b1', b, 0, 10)]);
  assert.throws(() => makeCameras(back, assets, { pictures: pick(back, 'a1', 'b1'), shifts }), /backwards/);
  assert.equal(cameraLimit, 9);
});

test('another camera is cut in at the playhead, and the sound runs on', () => {
  const { next } = camera();
  const one = switchCamera(next, assets, 'a1', 1, { at: 10.01, rate: 30 });
  assert.deepEqual(seen(ok(one.next), 'video'), [['a', 2, 12, 0, 10], ['b', 17, 63, 10, 56]]);
  assert.deepEqual(seen(one.next, 'audio'), [['a', 2, 12, 0, 10], ['a', 12, 58, 10, 56]]);
  const piece = get(one.next, one.id).clip;
  assert.equal(cameraOf(piece), 1);
  // Each piece has its own part of the sound, so both can be moved, trimmed or removed together.
  assert.equal(soundsAt(one.next, piece, 20)[0].clip.group, piece.group);
  assert.notEqual(get(one.next, 'a1').clip.group, piece.group);
  // The third camera started 10 s later and stops at 40 s of the first one. Then the second one goes on.
  const two = switchCamera(one.next, assets, one.id, 2, { at: 20, rate: 30 });
  assert.equal(two.short, true);
  assert.deepEqual(seen(ok(two.next), 'video'), [['a', 2, 12, 0, 10], ['b', 17, 27, 10, 20], ['c', 12, 30, 20, 38], ['b', 45, 63, 38, 56]]);
  assert.throws(() => switchCamera(two.next, assets, 'a1', 2, { at: 5 }), /not recording at this moment/);
  // The whole piece from its first moment on that this camera has.
  const whole = switchCamera(next, assets, 'a1', 2, { rate: 30 });
  assert.deepEqual(seen(ok(whole.next), 'video'), [['a', 2, 10, 0, 8], ['c', 0, 30, 8, 38], ['a', 40, 58, 38, 56]]);
  // Nothing happens with the camera that is there already, and an unknown one is refused.
  assert.equal(switchCamera(next, assets, 'a1', 0, { at: 10 }).same, true);
  assert.throws(() => switchCamera(next, assets, 'a1', 3, { at: 10 }), /no such camera/);
});

test('a cut that is not needed any more goes away', () => {
  const { next } = camera();
  const one = switchCamera(next, assets, 'a1', 1, { at: 10, rate: 30 });
  const two = switchCamera(one.next, assets, one.id, 0, { at: 20, rate: 30 });
  assert.equal(seen(two.next, 'video').length, 3);
  // Back to the first camera at the first cut: everything is one piece again, picture and sound.
  const back = switchCamera(two.next, assets, one.id, 0, { at: 10, rate: 30 });
  assert.equal(back.joined, true);
  assert.deepEqual(seen(ok(back.next), 'video'), [['a', 2, 58, 0, 56]]);
  assert.deepEqual(seen(back.next, 'audio'), [['a', 2, 58, 0, 56]]);
  assert.equal(get(back.next, back.id).clip.group, back.next.tracks.find(({ kind }) => kind === 'audio').clips[0].group);
  // Pieces that look different or have a transition stay two.
  const cut = splitTogether(next, assets, get(next, 'a1'), 10, 30);
  assert.ok(joinPieces(cut.next, 'a1', cut.right.id));
  assert.equal(joinPieces({ ...cut.next, transitions: [{ from: 'a1', to: cut.right.id, kind: 'dissolve', duration: 0.5 }] }, 'a1', cut.right.id), undefined);
  const bright = { ...cut.next, tracks: cut.next.tracks.map((track) => ({ ...track, clips: track.clips.map((item) => item.id === 'a1' ? { ...item, color: { brightness: 1.2 } } : item) })) };
  assert.equal(joinPieces(bright, 'a1', cut.right.id), undefined);
});

test('each camera keeps its look', () => {
  const { next } = camera();
  const colored = (project, id, color) => ({ ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.map((item) => item.id === id ? { ...item, color, face: { key: 'x' } } : item) })) });
  const looks = new Map();
  const first = colored(next, 'a1', { warmth: 0.3 });
  const one = switchCamera(first, assets, 'a1', 1, { at: 10, rate: 30, looks });
  assert.equal(get(one.next, one.id).clip.color, undefined);
  const both = colored(one.next, one.id, { tint: 0.2 });
  const two = switchCamera(both, assets, one.id, 0, { at: 20, rate: 30, looks });
  assert.deepEqual(get(two.next, two.id).clip.color, { warmth: 0.3 });
  assert.equal(get(two.next, two.id).clip.face, undefined);
  const three = switchCamera(two.next, assets, two.id, 1, { at: 30, rate: 30, looks });
  assert.deepEqual(get(three.next, three.id).clip.color, { tint: 0.2 });
  // Also when no other piece of it is left.
  const away = switchCamera(first, assets, 'a1', 1, { rate: 30, looks });
  assert.deepEqual(get(switchCamera(away.next, assets, 'a1', 0, { rate: 30, looks }).next, 'a1').clip.color, { warmth: 0.3 });
});

test('picture and sound of different recordings stay together', () => {
  const start = camera().next;
  const one = switchCamera(start, assets, 'a1', 1, { at: 10, rate: 30 });
  const ids = (project, group) => new Set(all(project).filter(({ clip: item }) => item.group === group).map(({ clip: item }) => item.id));
  const { clip: piece } = get(one.next, one.id);
  // A shorter picture has a shorter sound, on both sides.
  const shorter = changeTogether(one.next, assets, one.id, { ...piece, in: 20, out: 40 }, ids(one.next, piece.group));
  assert.deepEqual(seen(ok(shorter), 'video'), [['a', 2, 12, 0, 10], ['b', 20, 40, 10, 30]]);
  assert.deepEqual(seen(shorter, 'audio'), [['a', 2, 12, 0, 10], ['a', 15, 35, 10, 30]]);
  // The second camera ran longer than the first one, whose sound ends with its file.
  const longer = changeTogether(one.next, assets, one.id, { ...piece, out: 70 }, ids(one.next, piece.group));
  assert.deepEqual(seen(ok(longer), 'video').at(-1), ['b', 17, 70, 10, 63]);
  assert.deepEqual(seen(longer, 'audio').at(-1), ['a', 12, 60, 10, 58]);
  const faster = changeTogether(one.next, assets, one.id, { ...piece, curve: [{ time: 17, speed: 1 }, { time: 63, speed: 2 }] }, ids(one.next, piece.group));
  const fast = soundsAt(ok(faster), piece, 12)[0].clip;
  assert.deepEqual(fast.curve.map(({ time, speed }) => [time, speed]), [[12, 1], [58, 2]]);
  // The next cut goes through the picture and the sound.
  const cut = splitTogether(one.next, assets, get(one.next, one.id), 30, 30).next;
  assert.deepEqual([seen(cut, 'video').length, seen(cut, 'audio').length], [3, 3]);
  // Time that is cut out goes from both.
  const tight = cutTimes(one.next, assets, [{ start: 5, end: 15 }], { rate: 30 }).next;
  assert.deepEqual(seen(ok(tight), 'video'), [['a', 2, 7, 0, 5], ['b', 22, 63, 5, 46]]);
  assert.deepEqual(seen(tight, 'audio'), [['a', 2, 7, 0, 5], ['a', 17, 58, 5, 46]]);
  // Slipping stops where the shorter file ends.
  assert.deepEqual(seen(ok(slipClip(one.next, assets, one.id, 9)), 'video').at(-1), ['b', 19, 65, 10, 56]);
  // Before anything else is moved, both go to their new place.
  const gone = { ...one.next, tracks: one.next.tracks.map((track) => ({ ...track, clips: track.clips.filter(({ id }) => id !== 'a1') })) };
  assert.deepEqual(seen(keepTogether(one.next, gone), 'audio').at(-1), ['a', 12, 58, 0, 46]);
});

test('the sound can come from another recording, and a camera can be moved against the others', () => {
  const one = switchCamera(camera().next, assets, 'a1', 1, { at: 10, rate: 30 });
  const { clip: piece } = get(one.next, one.id);
  const other = soundFrom(one.next, assets, piece, b);
  assert.deepEqual([other.changed, other.left], [2, 0]);
  assert.deepEqual(seen(ok(other.next), 'audio'), [['b', 7, 17, 0, 10], ['b', 17, 63, 10, 56]]);
  assert.deepEqual([soundFrom(one.next, assets, piece, c).changed, soundFrom(one.next, assets, piece, c).left], [0, 2]);
  const later = shiftCamera(one.next, assets, piece, 1, 0.1);
  assert.deepEqual(seen(ok(later), 'video'), [['a', 2, 12, 0, 10], ['b', 17.1, 63.1, 10, 56]]);
  assert.deepEqual(seen(later, 'audio'), seen(one.next, 'audio'));
  // The next piece of that camera is as far away, and still in step with its sound.
  const next = switchCamera(later, assets, 'a1', 1, { at: 4, rate: 30 });
  assert.deepEqual(seen(ok(next.next), 'video'), [['a', 2, 6, 0, 4], ['b', 11.1, 63.1, 4, 56]]);
  assert.throws(() => shiftCamera(one.next, assets, piece, 1, 8), /no more footage/);
});

test('recordings are laid on one clock by their sound, by their place, or from their start', async () => {
  const project = make([clip('a1', a, 2, 58), clip('b1', b, 0, 70), clip('c1', c, 0, 30)], row('12', 'video', [clip('e1', p, 0, 5, 3)]), row('11', 'audio', [clip('m1', m, 1, 20, 4)]));
  // The third one is only heard by the second one, and the microphone by nobody.
  const known = { [a + b]: -5, [b + c]: 15 };
  const { shifts: found, how } = await shareClock(pick(project, 'a1', 'c1', 'b1', 'm1'), async (x, y) => ({ shift: known[x + y] ?? 0, sure: known[x + y] === undefined ? 0.2 : 0.9 }));
  assert.deepEqual([found.get(a), found.get(b), found.get(c)], [0, 5, -10]);
  // On the timeline it starts 4 s after the first one, at its first second.
  assert.equal(found.get(m), 1 - 2 - 4);
  assert.deepEqual([...how], [[b, 'sound'], [c, 'sound'], [m, 'place']]);
  const silent = await shareClock(pick(project, 'a1', 'b1'), async () => undefined);
  assert.deepEqual([silent.shifts.get(b), silent.how.get(b)], [-2, 'start']);
});

test('another file and a new drawing leave the cameras as they should be', () => {
  const { next } = camera();
  assert.equal(get(swapMedia(next, assets, 'a1', { ...assets.get(a), id: 'f'.repeat(32), duration: 80 }), 'a1').clip.cams, undefined);
  assert.ok(get(swapMedia(next, assets, 'a1', assets.get(b), 5), 'a1').clip.cams);
  // One of the cameras is a compound clip that was drawn again.
  const inside = make([clip('x1', c, 0, 30)]);
  const project = { ...next, compounds: [{ id: 'k1', name: 'Compound clip 1', assetId: b, length: 70, project: inside, stale: true }] };
  const drawn = redrawn(project, 'k1', inside, { id: 'f'.repeat(32), duration: 30 });
  assert.deepEqual(get(drawn, 'a1').clip.cams.map(({ assetId }) => assetId[0]), ['a', 'f', 'c']);
  // Files that are not there any more are no cameras.
  const { cams } = get(validatedProject({ ...next, items: [a, b] }, assets), 'a1').clip;
  assert.deepEqual(cams.map(({ assetId }) => names[assetId]), ['a', 'b']);
});

test('the AI sees the cameras and switches them', () => {
  const { next } = camera();
  const told = describeProject({ ...next, canvas: { mode: 'source', background: '#000000' } }, assets).tracks.flatMap(({ items }) => items).find(({ id }) => id === 'a1');
  assert.deepEqual([told.camera, told.cameras.map((id) => names[id])], [1, ['a', 'b', 'c']]);
  const edit = (...edits) => applyEdits(next, assets, edits.map((one) => ({ do: 'switch_camera', id: 'a1', ...one })));
  const { project, created } = edit({ camera: 2, at: 10, to: 20 });
  assert.deepEqual(seen(ok(project), 'video'), [['a', 2, 12, 0, 10], ['b', 17, 27, 10, 20], ['a', 22, 58, 20, 56]]);
  assert.deepEqual(seen(project, 'audio').map(([file]) => file), ['a', 'a', 'a']);
  assert.equal(cameraOf(get(project, created[0][0]).clip), 1);
  assert.throws(() => edit({ camera: 4 }), /camera/);
  assert.throws(() => edit({ camera: 3, at: 1 }), /not recording/);
  assert.throws(() => edit({ camera: 2, at: 90 }), /inside the item/);
  assert.throws(() => edit({ camera: 2, at: 20, to: 10 }), /later than at/);
  assert.throws(() => applyEdits(three(), assets, [{ do: 'switch_camera', id: 'a1', camera: 2 }]), /not a multi-camera clip/);
});

test('the pictures of the cameras are as big as they can be', () => {
  assert.deepEqual(bestColumns(3, 300, 260, 16 / 9), { columns: 2, width: 146 });
  assert.deepEqual(bestColumns(2, 300, 500, 16 / 9), { columns: 1, width: 300 });
  assert.equal(bestColumns(4, 400, 120, 9 / 16).columns, 4);
  // Every file is at the same moment, whatever the piece shows, also one that was made steadier or that plays backwards.
  const { next } = camera();
  const one = switchCamera(next, assets, 'a1', 1, { at: 10, rate: 30 });
  assert.deepEqual(cameraTimes(get(one.next, one.id), 13).map(round), [15, 20, 5]);
  const piece = get(one.next, one.id);
  const steady = { ...piece, clip: { ...piece.clip, assetId: 'f'.repeat(32), in: 1, out: 47, source: { assetId: b, in: 16, out: 63 }, work: { steady: 50 } } };
  assert.deepEqual(cameraTimes(steady, 13).map(round), [15, 20, 5]);
  assert.deepEqual(cameraTimes({ ...piece, clip: { ...piece.clip, freeze: 25 } }, 13).map(round), [20, 25, 10]);
});

test('cameras are numbered from the main row outwards, sounds last', () => {
  const project = make([clip('main', a, 0, 10)], row('v3', 'video', [clip('far', c, 0, 10, 0)]), row('v2', 'video', [clip('later', b, 20, 30, 8), clip('near', b, 0, 5, 3)]), row('s', 'audio', [clip('mic', m, 0, 10, 0)]));
  assert.deepEqual(inRowOrder(project.tracks, all(project)).map(({ clip: { id } }) => id), ['main', 'near', 'later', 'far', 'mic']);
});
