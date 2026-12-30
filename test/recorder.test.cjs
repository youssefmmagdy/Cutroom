// The recorder: what is written to the disk, how a recording lands on the timeline, and the suggested zooms.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { test } = require('node:test');
const media = require('../src/main/media.cjs');
const { createRecordings } = require('../src/main/recordings.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');

const root = path.resolve(__dirname, '..');
const load = (name) => import(`../src/renderer/${name}.js`);
const file = (id, kind, more) => ({ id, kind, name: id, duration: 40, width: 1920, height: 1080, fps: 60, hasAudio: kind === 'audio', ...more });
const parts = () => ({ screen: file('a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1', 'video'), camera: file('a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2', 'video', { width: 1280, height: 720, fps: 30 }), microphone: file('a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3', 'audio', { duration: 40.02 }), computer: file('a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4', 'audio') });
const empty = () => ({ name: 'Test', items: [], tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [] }, { id: 'b1', kind: 'audio', name: 'Audio 1', clips: [] }], transitions: [], captions: [], captionLanguage: 'auto' });
const newClip = (asset) => ({ id: crypto.randomUUID(), assetId: asset.id, in: 0, out: asset.duration, volume: 1, muted: false });

test('a recording lands whole and linked: screen, camera above it, sounds below', async () => {
  const { landRecording } = await load('record-landing');
  const { mainTrackId, trackEntries, splitTogether } = { ...await load('project-model'), ...await load('arrange') };
  const project = empty();
  project.tracks[0].id = mainTrackId;
  const made = parts();
  const assets = new Map(Object.values(made).map((asset) => [asset.id, asset]));
  const once = landRecording(project, assets, made, newClip);
  const rows = once.next.tracks.map(({ kind, clips }) => [kind, clips.map(({ assetId }) => assetId).join()]);
  assert.deepEqual(rows, [['video', 'a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2'], ['video', 'a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1'], ['audio', 'a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3'], ['audio', 'a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4']]);
  const clips = once.next.tracks.flatMap((track) => track.clips);
  assert.equal(new Set(clips.map(({ group }) => group)).size, 1);
  assert.ok(clips.every((clip) => clip.in === 0 && clip.out === 40));
  const camera = clips.find(({ assetId }) => assetId === 'a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2');
  assert.ok(camera.card.round === 1 && camera.transform.x > 0.3 && camera.transform.y > 0.2);
  // A second one comes after the first, and nothing of the first changes.
  const twice = landRecording(once.next, assets, made, newClip);
  assert.equal(twice.at, 40);
  for (const clip of clips) assert.deepEqual(twice.next.tracks.flatMap((track) => track.clips).find(({ id }) => id === clip.id), clip);
  // A cut goes through all of them, and saving keeps the link.
  const entry = trackEntries(once.next.tracks[1])[0];
  const cut = splitTogether(once.next, assets, entry, 10, 60).next;
  assert.ok(cut.tracks.every((track) => track.clips.length === 2 && track.clips[1].in === 10));
  const safe = validatedProject(once.next, assets);
  assert.ok(safe.tracks.flatMap((track) => track.clips).every(({ take }) => take === entry.clip.take));
  const alone = landRecording(project, assets, { camera: made.camera }, newClip).next.tracks[0].clips[0];
  assert.ok(!alone.group && !alone.take && !alone.transform);
});

// The pointer rests, goes to one place, on to a second one near it, waves about, and stays in a corner until the end.
const way = (time) => time < 3 ? [0.5, 0.5] : time < 6 ? [0.2, 0.25] : time < 8 ? [0.24, 0.3] : time < 16 ? [0.5 + 0.4 * Math.sin(time * 5), 0.5 + 0.4 * Math.cos(time * 3)] : time < 21 ? [0.98, 0.97] : time < 24 ? [1.4, 0.5] : [0.6, 0.2];
const points = (length, place = way) => Array.from({ length: length * 10 }, (_, index) => [index / 10, ...place(index / 10)]);

test('zooms are suggested where the pointer came and stayed, and they are calm', async () => {
  const { zoomIdeas } = await load('zoom-ideas');
  const ideas = zoomIdeas(points(40), 40);
  assert.equal(ideas.length, 3);
  const [first, corner, last] = ideas;
  assert.ok(first.time > 2.4 && first.time < 3.1 && first.time + first.length > 7, JSON.stringify(first));
  assert.ok(Math.abs(first.x - 0.22) < 0.03 && Math.abs(first.y - 0.27) < 0.04, 'the two near places are one');
  assert.ok(Math.abs(corner.time - 15.7) < 0.4 && corner.x > 0.95);
  assert.ok(Math.abs(last.time - 23.7) < 0.4 && last.length <= 6);
  assert.deepEqual(zoomIdeas(points(20, () => [0.4, 0.4]), 20), [], 'a pointer that never moved shows nothing');
  assert.deepEqual(zoomIdeas([], 10), []);
  // Somebody who clicks at another place every two seconds for a minute.
  const busy = zoomIdeas(points(60, (time) => [[0.1, 0.1], [0.9, 0.8], [0.1, 0.8], [0.9, 0.1]][Math.floor(time / 2) % 4]), 60);
  assert.ok(busy.length <= 8 && busy.length >= 5, `${busy.length}`);
  assert.ok(busy[0].time >= 1 && busy.every((idea, index) => !index || idea.time - busy[index - 1].time - busy[index - 1].length >= 1.5));
});

test('added zooms show the place in the middle, leave the camera alone and stay within the picture', async () => {
  const { landRecording } = await load('record-landing');
  const { addZooms, hasIdeas, ideasIn, spotsOf, zoomIdeas } = await load('zoom-ideas');
  const { mainTrackId, trackEntries, zoomLimits } = await load('project-model');
  const { withItemInfo } = await load('source-edits');
  const project = empty();
  project.tracks[0].id = mainTrackId;
  const made = parts();
  const assets = new Map(Object.values(made).map((asset) => [asset.id, asset]));
  const landed = withItemInfo(landRecording(project, assets, made, newClip).next, 'a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1', { spots: spotsOf(zoomIdeas(points(40), 40)) });
  const kept = validatedProject(landed, assets);
  assert.equal(kept.itemInfo.a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1.spots.length, 3);
  assert.equal(validatedProject({ ...landed, itemInfo: { a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1: { spots: [[1, 99, 0, 0], ['x'], [1, 2, 3, 4]] } } }, assets).itemInfo, undefined);
  // The clip was cut at 5 s and its first part thrown away.
  const main = kept.tracks.find(({ id }) => id === mainTrackId);
  main.clips[0].in = 5;
  const entry = trackEntries(main)[0];
  assert.ok(hasIdeas(kept, entry));
  const ideas = ideasIn(kept, entry);
  assert.ok(ideas[0].start === 0 && Math.abs(ideas[1].start - 10.7) < 0.4, JSON.stringify(ideas));
  const { next, ids } = addZooms(kept, entry, ideas, 1.6, { width: 1920, height: 1080, assets }, 60);
  const kinds = next.tracks.map(({ kind, id }) => id === mainTrackId ? 'main' : kind);
  assert.deepEqual(kinds, ['video', 'effect', 'main', 'audio', 'audio']);
  const zooms = next.tracks[1].clips;
  assert.equal(zooms.length, ids.length);
  assert.ok(zooms.every(({ preset, zoom }) => preset === 'zoom' && zoom.from === 1 && zoom.to === 1.6 && zoom.x >= 0 && zoom.x <= 1));
  assert.equal(zooms[1].zoom.x, 1, 'a corner is shown as far as the picture goes');
  assert.deepEqual(validatedProject(next, assets).tracks[1].clips, zooms);
});

test('two videos that begin at the same moment do not disturb each other', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-recordings-'));
  try {
    const video = { width: 64, height: 64, fps: 30 };
    const entries = new Uint8Array(new Uint32Array([(4 | 0x80000000) >>> 0, 1]).buffer);
    const setup = { data: new Uint8Array([1, 100, 0, 31, 255, 224, 0]) };
    for (let turn = 0; turn < 25; turn++) {
      const recordings = createRecordings({ folder: path.join(folder, String(turn)), run: media.run, ffmpeg: media.ffmpeg });
      await recordings.begin([{ name: 'screen', ...video }, { name: 'camera', ...video }]);
      await Promise.all(['screen', 'camera'].map((name) => recordings.write(name, new Uint8Array(4), entries, setup)));
      const { files, failed } = await recordings.finish();
      assert.deepEqual([Object.keys(files), failed], [['screen', 'camera'], []]);
    }
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

test('a sound is kept while it comes in, and a stopped program loses nothing that was written', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-recordings-'));
  try {
    const make = (more) => createRecordings({ folder, run: media.run, ffmpeg: media.ffmpeg, every: 40, ...more });
    const tone = new Uint8Array(Int16Array.from({ length: 48000 }, (_, index) => 9000 * Math.sin(index / 9)).buffer);
    const wanted = [{ name: 'microphone', rate: 48000, channels: 1 }];
    const first = make();
    await first.begin(wanted);
    for (let turn = 0; turn < 3; turn++) await first.write('microphone', tone);
    first.point(0.5, 0.25, 0.75);
    await assert.rejects(first.begin(wanted), /already/);
    await assert.rejects(first.write('screen', tone), /Invalid/);
    await first.abandon();
    const second = make();
    const [rest] = await second.unfinished();
    assert.equal(rest.length, 3);
    const saved = await second.rescue(rest.id);
    assert.deepEqual(saved.points, [[0.5, 0.25, 0.75]]);
    const asset = await media.inspect(saved.files.microphone, null, folder);
    assert.ok(Math.abs(asset.duration - 3) < 0.05, `${asset.duration}`);
    assert.deepEqual(await second.unfinished(), []);
    await assert.rejects(second.rescue('../recordings'), /Invalid/);
    // The disk runs full in the middle: that is told once, and nothing is lost.
    let free = 5e9;
    const third = make({ space: async () => free });
    await new Promise((resolve) => { setTimeout(resolve, 1100); });
    let told = 0;
    await third.begin(wanted, { onFull: () => { told++; } });
    await third.write('microphone', tone);
    free = 1.9e9;
    await new Promise((resolve) => { setTimeout(resolve, 250); });
    assert.equal(told, 1);
    assert.ok((await third.finish()).files.microphone);
    await assert.rejects(third.begin(wanted), /2 GB/);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

// The real window, off-screen: it records only a window of its own, with a drawn camera and made-up sounds.
const checked = (...options) => look('check-recorder', ...options);
const look = (name, ...options) => new Promise((resolve) => {
  const child = spawn(process.execPath, ['scripts/look.cjs', `scripts/${name}.cjs`, 'seconds=110', ...options], { cwd: root, windowsHide: true });
  let words = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (part) => { words += part; });
  child.on('exit', (code) => resolve({ code, words }));
});
test('screen, camera and sounds are in step before and after a pause, and the zooms fit the pointer', async () => { const { code, words } = await checked('size=1280x720'); assert.equal(code, 0, words); });
// The camera plays a file: the one that Chromium draws can crash its helper program for cameras when it is opened again.
test('only the camera, discard, stop while counting and a window that closes', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-camera-'));
  try {
    const camera = path.join(folder, 'camera.mjpeg');
    await media.run(media.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=2', '-c:v', 'mjpeg', '-q:v', '4', camera]);
    const { code, words } = await look('check-recorder-controls', `camera=${camera}`);
    assert.equal(code, 0, words);
  } finally { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); }
});
test('a full disk stops the recording and keeps it', async () => { const { code, words } = await checked('part=full'); assert.equal(code, 0, words); });
test('a recording whose program was stopped is offered at the next start', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-rescue-'));
  try {
    await checked('part=rescue', `data=${data}`);
    const { code, words } = await checked('part=rest', `data=${data}`);
    assert.equal(code, 0, words);
  } finally { fs.rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); }
});
