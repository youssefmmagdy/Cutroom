const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { test } = require('node:test');
const { ffmpeg, fixtures } = require('../scripts/test-fixtures.cjs');
const { run } = require('../src/main/media.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { splitTogether } = require('../src/renderer/arrange.js');
const { audioStems, cutPairs, drawnTransitions, storedTransitions, trackEntries, transitionWindows } = require('../src/renderer/project-model.js');
const { joinClips } = require('../src/renderer/trim-tools.js');

const v = 'a'.repeat(32);
const files = new Map([[v, { id: v, kind: 'video', duration: 20, fps: 60, width: 1080, height: 1920, hasAudio: true }]]);
const clip = (id, from, to, start, more) => ({ id, assetId: v, in: from, out: to, volume: 1, muted: false, ...(start !== undefined && { start }), ...more });
const row = (id, clips, more) => ({ id, kind: 'video', name: id, clips, locked: false, hidden: false, muted: false, ...more });
const make = (upper, transitions) => ({ name: 'P', canvas: { mode: 'source' }, items: [v], captions: [], transitions, tracks: [row('e1', upper), row('main', [clip('d1', 0, 6), clip('d2', 8, 14)])] });
const edit = (from, to, more) => ({ from, to, kind: 'dissolve', duration: 1, sound: true, ...more });

test('a transition works on every video row, only where two clips touch', () => {
  // The order in the list says nothing about the order in time.
  const project = make([clip('b', 8, 10, 3), clip('a', 1, 3, 1), clip('c', 12, 14, 5.5)], [edit('a', 'b'), edit('b', 'c'), edit('d1', 'd2')]);
  assert.deepEqual(project.tracks.map((track) => cutPairs(track).map(([a, b]) => a.clip.id + b.clip.id)), [['ab'], ['d1d2']]);
  const windows = transitionWindows(project, files);
  assert.deepEqual(windows.map(({ left, start, end }) => [left.clip.id, start, end]), [['a', 2.5, 3.5], ['d1', 5.5, 6.5]]);
  assert.deepEqual(storedTransitions(project, files).map(({ from }) => from), ['a', 'd1'], 'a gap keeps none');
  assert.deepEqual(validatedProject(project, files).transitions.map(({ from }) => from), ['a', 'd1']);
  const hidden = { ...project, tracks: project.tracks.map((track) => track.id === 'e1' ? { ...track, hidden: true } : track) };
  assert.deepEqual(drawnTransitions(hidden, files).map(({ from }) => from), ['d1'], 'a hidden row draws none');
});

test('split keeps a transition of an upper row on its cut, and joining gives the same project again', () => {
  const project = validatedProject(make([clip('a', 1, 3, 1), clip('b', 8, 10, 3)], [edit('a', 'b')]), files);
  const { next } = splitTogether(project, files, trackEntries(project.tracks[0]).find(({ clip: { id } }) => id === 'a'), 1.8, 60);
  const parts = next.tracks[0].clips;
  assert.equal(parts.length, 3);
  const [first, second] = trackEntries(next.tracks[0]).sort((a, b) => a.start - b.start).map(({ clip: { id } }) => id);
  assert.deepEqual(next.transitions.map(({ from, to }) => [from, to]), [[second, 'b']]);
  const joined = joinClips(next, 'e1', new Set([first, second]));
  assert.equal(joined.count, 1);
  const clean = ({ tracks, transitions }) => JSON.stringify({ tracks: tracks.map((track) => ({ ...track, clips: [...track.clips].sort((a, b) => a.start - b.start) })), transitions }).replaceAll(joined.id, 'a');
  assert.equal(clean(validatedProject(joined.next, files)), clean(project));
});

test('the sound of an upper row blends with its picture, as on the main video', () => {
  const stems = (project) => audioStems(project.tracks.flatMap(trackEntries), files, drawnTransitions(project, files));
  const upper = stems({ ...make([clip('a', 1, 3, 1), clip('b', 8, 10, 3)], [edit('a', 'b')]), tracks: [row('e1', [clip('a', 1, 3, 1), clip('b', 8, 10, 3)])] });
  const main = stems({ tracks: [row('main', [clip('gap', 0, 1), clip('a', 1, 3), clip('b', 8, 10)])], transitions: [edit('a', 'b')] }).filter(({ id }) => id !== 'gap');
  const plain = (list) => list.map(({ id, start, in: from, out, blendIn, blendOut }) => ({ id, start, from, out, blendIn, blendOut }));
  assert.deepEqual(plain(upper), plain(main));
  assert.deepEqual(upper.map(({ start, out }) => [start, out]), [[1, 3.5], [2.5, 10]], 'both are heard half a second longer');
  assert.deepEqual(stems({ tracks: [row('e1', [clip('a', 1, 3, 1), clip('b', 8, 10, 3)])], transitions: [edit('a', 'b', { sound: false })] }).map(({ start, out }) => [start, out]), [[1, 3], [3, 10]]);
});

test('preview and export draw the same transition on an upper row, inside its place and its see-through areas', async (t) => {
  const { create, exports } = await fixtures(t);
  await create('ground', 'png', ['-f', 'lavfi', '-i', 'color=0x505050:s=160x96', '-frames:v', '1']);
  // The left third of both pictures is see-through.
  for (const [id, color] of [['one', '0xe02020'], ['two', '0x2030e0']]) await create(id, 'png', ['-f', 'lavfi', '-i', `color=${color}:s=90x60,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lt(X,30),0,255)'`, '-frames:v', '1']);
  const base = { muted: false, volume: 1 };
  const place = { x: 0.2, y: 0, scale: 0.5, angle: 0, opacity: 1, fit: 'fit', left: 0, top: 0, right: 0, bottom: 0, flipX: false, flipY: false };
  const mask = { shape: 'rectangle', x: 0.25, y: 0, width: 0.3, height: 0.5, angle: 0, feather: 0, round: 0 };
  const project = (kind, more) => ({ captions: [], transitions: [{ from: 'a', to: 'b', kind, duration: 1, sound: false }], canvas: { mode: 'custom', width: 160, height: 96, background: '#000000' }, tracks: [
    row('e1', [{ ...base, id: 'a', assetId: 'one', in: 0, out: 1, start: 0.5, transform: place, ...more }, { ...base, id: 'b', assetId: 'two', in: 0, out: 1, start: 1.5, transform: place, ...more }]),
    row('main', [{ ...base, id: 'm', assetId: 'ground', in: 0, out: 3 }])] });
  const times = [0.8, 1.2, 1.7];
  const cases = [['dissolve'], ['wipe'], ['slide'], ['ribbons'], ['glitchOver'], ['dissolve', { mask }], ['burn', { opacity: 1, blend: 'screen' }]];
  const jobs = cases.flatMap(([kind, more]) => [{ ...project(kind, more), times }, ...times.map((time) => ({ ...project(kind, more), still: true, time, fps: 10, size: 'source' }))]);
  const made = await exports(jobs);
  for (const [index, [kind, more]] of cases.entries()) {
    const [seen, ...stills] = made.slice(index * (times.length + 1), (index + 1) * (times.length + 1));
    const { pictures, issues } = JSON.parse(await fs.readFile(seen, 'utf8'));
    assert.deepEqual(issues, []);
    for (const [turn, time] of times.entries()) {
      const label = `${kind}${more ? ` with ${Object.keys(more)}` : ''} at ${time}`;
      const exported = await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', stills[turn], '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
      const spot = (data, x, y) => [...data.slice((y * 160 + x) * 4, (y * 160 + x) * 4 + 3)];
      let most = 0;
      for (let at = 0; at < exported.length; at++) most = Math.max(most, Math.abs(exported[at] - pictures[turn][at]));
      assert.ok(most <= 3, `${label}: preview and export differ by ${most}`);
      // The place goes from 76 to 148 across and 24 to 72 down, and its left third is see-through.
      for (const [x, y] of [[40, 48], [110, 12], [110, 84], [154, 48], ...(kind === 'slide' ? [] : [[88, 48]])]) assert.deepEqual(spot(exported, x, y), [80, 80, 80], `${label}: nothing at ${x}, ${y}`);
      const [r, , b] = spot(exported, 130, 48);
      if (kind === 'dissolve') assert.ok(time < 1 ? r > 200 && b < 60 : time > 2 ? b > 200 && r < 60 : Math.abs((b - 32) / 192 - (time - 1)) < 0.05, `${label}: ${r}, ${b}`);
      if (more?.mask) assert.deepEqual(spot(exported, 130, 30), [80, 80, 80], `${label}: the mask cuts`);
    }
  }
});
