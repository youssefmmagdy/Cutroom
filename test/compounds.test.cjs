const assert = require('node:assert/strict');
const test = require('node:test');
const { validatedProject, repairedProject } = require('../src/main/project-check.cjs');
const { pickOut } = require('../src/renderer/clip-extras.js');
const { describeProject } = require('../src/renderer/claude-edits.js');
const { carried, compoundOf, joinInto, nextName, nextStale, openedInside, redrawn, takeApart, withCompounds, withInside, withoutFiles } = require('../src/renderer/compounds.js');
const { evaluate, legacyTracks, mainTrackId } = require('../src/renderer/project-model.js');

const file = (letter, more) => ({ id: letter.repeat(32), kind: 'video', duration: 60, fps: 30, width: 1920, height: 1080, hasAudio: true, ...more });
const film = file('a');
const song = file('b', { kind: 'audio', width: 0, height: 0, fps: 0 });
const [first, second, third] = [file('c', { duration: 8 }), file('d', { duration: 9 }), file('e', { duration: 20 })];
const files = [film, song, first, second, third];
const assets = new Map(files.map((asset) => [asset.id, asset]));
const clip = (id, from, to, more = {}) => ({ id, assetId: film.id, in: from, out: to, volume: 1, muted: false, ...more });
const base = () => ({ name: 'Test', items: [film.id, song.id], captions: [{ id: 'c1', start: 5, end: 7, text: 'Hello' }],
  transitions: [{ from: 'a1', to: 'a2', kind: 'dissolve', duration: 0.5 }, { from: 'a2', to: 'a3', kind: 'dissolve', duration: 0.5 }, { from: 'a3', to: 'a4', kind: 'dissolve', duration: 0.5 }],
  tracks: [{ id: 'f1', kind: 'title', name: 'Titles', clips: [{ id: 'f2', start: 5, in: 0, out: 2, text: 'Title', preset: 'hook' }] },
    ...legacyTracks([clip('a1', 0, 4), clip('a2', 10, 14), clip('a3', 20, 24), clip('a4', 30, 34)]), { id: 'e1', kind: 'audio', name: 'Music', volume: 0.5, clips: [{ id: 'e2', assetId: song.id, start: 0, in: 0, out: 16, volume: 1, muted: false }] }] });
const make = (project, clips, captions, asset, name = nextName(project)) => {
  const chosen = { clips: new Set(clips), captions: new Set(captions) };
  return joinInto(project, { ...chosen, picked: pickOut(project, assets, chosen.clips, chosen.captions, { exact: true }), asset, name });
};
const seen = (project) => evaluate(project).entries.map(({ clip, start, end, track }) => [clip.text ?? clip.assetId[0], track.kind, start, end]);
const valid = (project) => validatedProject(project, assets);

test('Chosen items become one clip in their place', () => {
  const { next, id } = make(base(), ['a2', 'a3', 'f2'], ['c1'], first);
  assert.deepEqual(seen(next), [['a', 'video', 0, 4], ['c', 'video', 4, 12], ['a', 'video', 12, 16], ['b', 'audio', 0, 16]]);
  assert.ok(!next.tracks.some(({ kind }) => kind === 'title'), 'the row of the title is empty and goes');
  assert.deepEqual(next.captions, []);
  assert.deepEqual(next.transitions.map(({ from, to }) => [from, to]), [['a1', id], [id, 'a4']]);
  const [entry] = next.compounds;
  assert.deepEqual([entry.name, entry.assetId, entry.length, entry.project.canvas.mode, entry.project.fps], ['Compound clip 1', first.id, 8, 'custom', 30]);
  assert.deepEqual(seen(entry.project), [['Title', 'title', 1, 3], ['a', 'video', 0, 4], ['a', 'video', 4, 8]]);
  assert.deepEqual(entry.project.captions.map(({ start, end }) => [start, end]), [[1, 3]]);
  assert.equal(entry.project.transitions.length, 1);
  assert.equal(nextName(next), 'Compound clip 2');
  const checked = valid(next);
  assert.equal(checked.compounds.length, 1);
  assert.deepEqual(valid(checked), checked);
});

test('Without main clips it lies on a row of its own, and sounds become a sound', () => {
  const text = make(base(), ['f2'], [], first);
  const [row] = text.next.tracks;
  assert.deepEqual([row.kind, row.clips.map(({ start, in: from, out }) => [start, from, out])], ['video', [[5, 0, 2]]]);
  assert.equal(text.next.compounds[0].project.tracks.find(({ id }) => id === mainTrackId).clips.length, 0);
  const sound = make(base(), ['e2'], [], song);
  const music = sound.next.tracks.at(-1);
  assert.deepEqual([music.id, music.kind, music.clips.length, music.clips[0].start], ['e1', 'audio', 1, 0]);
  assert.equal(sound.next.compounds[0].project.tracks.at(-1).volume, 0.5);
});

test('A compound clip can be taken apart again', () => {
  const start = base();
  const { next, id } = make(start, ['a2', 'a3', 'f2', 'e2'], ['c1'], first);
  const back = takeApart(next, assets, id);
  assert.equal(back.lost, false);
  // The music was only heard as long as the main clips inside; everything else is where it was.
  assert.deepEqual(seen(back.next), seen({ ...start, tracks: start.tracks.map((track) => track.id === 'e1' ? { ...track, clips: [{ ...track.clips[0], start: 4, in: 4, out: 12 }] } : track) }));
  assert.deepEqual(back.next.captions.map(({ start: from, end }) => [from, end]), [[5, 7]]);
  assert.equal(back.next.transitions.length, 3);
  assert.equal(back.clips.size, 4);
  assert.equal(new Set(evaluate(back.next).entries.map((entry) => entry.clip.id)).size, 6);
  assert.deepEqual(valid(back.next).compounds, undefined, 'nobody shows it any more');
  // Only the part that the clip shows comes back, and its own settings are gone.
  const shorter = { ...next, tracks: next.tracks.map((track) => ({ ...track, clips: track.clips.map((one) => one.id === id ? { ...one, in: 2, out: 6, speed: 2 } : one) })) };
  const part = takeApart(shorter, assets, id);
  assert.equal(part.lost, true);
  assert.deepEqual(seen(part.next).filter(([name, kind]) => name === 'a' && kind === 'video'), [['a', 'video', 0, 4], ['a', 'video', 4, 6], ['a', 'video', 6, 8], ['a', 'video', 8, 12]]);
  assert.deepEqual(part.next.captions.map(({ start: from, end }) => [from, end]), [[4, 5]]);
  const text = make(start, ['f2'], [], first);
  assert.deepEqual(seen(takeApart(text.next, assets, text.id).next), seen(start));
  assert.equal(takeApart(start, assets, 'a1'), undefined);
});

test('What was changed inside is drawn again and shown everywhere', () => {
  const { next, id } = make(base(), ['a2', 'a3'], [], first);
  const [entry] = next.compounds;
  const open = openedInside(next, entry);
  assert.equal(withInside(next, entry.id, open), next, 'nothing changed');
  assert.equal(withInside(next, entry.id, { ...open, name: 'New name' }).name, 'New name');
  const longer = { ...open, tracks: open.tracks.map((track) => track.id === mainTrackId ? { ...track, clips: [...track.clips, clip('a9', 40, 41)] } : track) };
  const old = withInside(next, entry.id, longer);
  assert.equal(old.compounds[0].stale, true);
  assert.equal(nextStale(next, assets), undefined);
  assert.equal(nextStale(old, assets), old.compounds[0]);
  assert.equal(valid(old).compounds[0].stale, true);
  const drawn = redrawn(old, entry.id, old.compounds[0].project, second);
  const shown = evaluate(drawn).entries.find((one) => one.clip.id === id);
  assert.deepEqual([shown.clip.assetId, shown.start, shown.end, drawn.compounds[0].length, drawn.compounds[0].stale], [second.id, 4, 13, 9, undefined]);
  assert.ok(drawn.items.includes(second.id) && !drawn.items.includes(first.id));
  valid(drawn);
  // A state with another inside stays as it is.
  assert.equal(redrawn(next, entry.id, old.compounds[0].project, second), next);
  // A clip that showed only a part keeps it.
  const part = { ...old, tracks: old.tracks.map((track) => ({ ...track, clips: track.clips.map((one) => one.id === id ? { ...one, in: 1, out: 5 } : one) })) };
  assert.deepEqual(evaluate(redrawn(part, entry.id, old.compounds[0].project, second)).entries.filter((one) => one.clip.id === id).map((one) => [one.clip.in, one.clip.out]), [[1, 5]]);
  // Its file is gone.
  assert.equal(nextStale(next, new Map([...assets, [first.id, { ...first, missing: true }]])), next.compounds[0]);
});

test('Compound clips inside others are drawn first, and never draw each other for ever', () => {
  const one = make(base(), ['a2'], [], first).next;
  const inner = one.compounds[0];
  const two = make(one, ['a1', evaluate(one).entries.find((entry) => entry.clip.assetId === first.id).clip.id], [], second).next;
  assert.deepEqual(two.compounds.map(({ name }) => name), ['Compound clip 1', 'Compound clip 2']);
  assert.deepEqual([...carried(two).items].sort(), [film.id, song.id, first.id, second.id].sort());
  const [low, high] = two.compounds;
  const both = { ...two, compounds: [{ ...low, stale: true }, { ...high, stale: true }] };
  assert.equal(nextStale(both, assets).id, inner.id);
  const after = redrawn(both, inner.id, inner.project, third);
  assert.equal(nextStale(after, assets).id, high.id);
  assert.ok(carried(after, after.compounds[1].project.tracks).items.has(third.id));
  valid(after);
  // Someone put the outer one into the inner one.
  const loop = { ...two, compounds: [{ ...low, stale: true, project: { ...low.project, tracks: low.project.tracks.map((track) => track.id === mainTrackId ? { ...track, clips: [...track.clips, clip('a7', 0, 3, { assetId: second.id })] } : track) } }, high] };
  const settled = redrawn(loop, low.id, loop.compounds[0].project, third);
  assert.deepEqual(settled.compounds.map(({ stale }) => stale), [undefined, undefined]);
  assert.equal(nextStale(settled, assets), undefined);
});

test('Two filter clips can be compounded together', () => {
  const start = base();
  start.tracks.push({ id: 'filt1', kind: 'filter', name: 'Filter', locked: false, clips: [
    { id: 'filter-a', preset: 'warm', start: 1, in: 0, out: 3, intensity: 1 },
    { id: 'filter-b', preset: 'cool', start: 5, in: 0, out: 2, intensity: 1 }
  ] });
  const made = make(start, ['filter-a', 'filter-b'], [], first);
  assert.equal(made.next.compounds.length, 1);
  assert.equal(evaluate(made.next).entries.find(({ clip }) => clip.id === made.id) !== undefined, true);
  assert.equal(made.next.compounds[0].project.tracks.some((track) => track.kind === 'filter'), true);
});

test('Compound clips come along when they are pasted into another project', () => {
  const { next, id } = make(base(), ['a2', 'a3'], [], first);
  const chosen = pickOut(next, assets, new Set([id]), new Set());
  assert.equal(chosen.compounds.length, 1);
  const preset = valid({ ...chosen.project, name: 'Preset', items: [...new Set([...chosen.project.items, film.id])], compounds: chosen.compounds });
  const other = { ...base(), items: [] };
  const clips = [{ ...clip('b1', 0, 8), assetId: first.id }];
  const filled = withCompounds(other, clips, preset.compounds);
  assert.deepEqual([compoundOf(filled, first.id)?.name, [...filled.items].sort()], ['Compound clip 1', [film.id, first.id].sort()]);
  assert.equal(withCompounds(filled, clips, preset.compounds), filled);
  // The same one with a newer picture is a compound clip of its own.
  const newer = withCompounds({ ...filled, compounds: [{ ...filled.compounds[0], assetId: second.id }] }, clips, preset.compounds);
  assert.equal(new Set(newer.compounds.map((entry) => entry.id)).size, 2);
});

test('A damaged inside leaves the clip as an ordinary video', () => {
  const { next } = make(base(), ['a2', 'a3'], [], first);
  const broken = { ...next, compounds: [{ ...next.compounds[0], project: { ...next.compounds[0].project, tracks: [{ id: 'x' }] } }] };
  assert.throws(() => valid(broken), /compound/);
  const { project, left } = repairedProject(broken, assets);
  assert.equal(project.compounds, undefined);
  assert.deepEqual(left, ['the inside of “Compound clip 1”']);
  assert.equal(evaluate(project).duration, 16);
  const good = repairedProject({ ...next, captions: [{ id: 'bad' }] }, assets);
  assert.equal(good.project.compounds.length, 1);
});

test('A compound clip that was pasted into itself settles after one drawing', () => {
  const { next } = make(base(), ['a2', 'a3'], [], first);
  const [entry] = next.compounds;
  const open = openedInside(next, entry);
  const itself = withInside(next, entry.id, { ...open, tracks: open.tracks.map((track) => track.id === mainTrackId ? { ...track, clips: [...track.clips, { ...clip('a8', 0, 8), assetId: first.id }] } : track) });
  assert.equal(nextStale(itself, assets).id, entry.id);
  const drawn = redrawn(itself, entry.id, itself.compounds[0].project, third);
  assert.equal(nextStale(drawn, assets), undefined);
  assert.ok(drawn.items.includes(first.id) && drawn.items.includes(third.id));
  assert.deepEqual(valid(drawn).compounds.map(({ assetId, length }) => [assetId, length]), [[third.id, 16]]);
});

test('The AI sees compound clips and the range', () => {
  const { next, id } = make(base(), ['a2', 'a3'], [], first);
  const seen = describeProject({ ...next, canvas: { mode: 'source', background: '#000000' }, range: { start: 2, end: 30 } }, assets);
  assert.deepEqual(seen.range, { from: 2, to: 16 });
  const item = seen.tracks.flatMap(({ items }) => items).find((one) => one.id === id);
  assert.deepEqual([item.name, item.compound_clip], ['Compound clip 1', true]);
});

test('only files that nothing shows leave the project', () => {
  const project = { ...base(), items: [film.id, song.id, first.id, second.id] };
  const { next, gone } = withoutFiles(project, [film.id, first.id, 'f'.repeat(32)]);
  assert.deepEqual([...gone], [first.id]);
  assert.deepEqual(next.items, [film.id, song.id, second.id]);
  assert.equal(withoutFiles(project, [film.id]).next, project);
  // What is only inside a compound clip is shown too.
  const inside = make({ ...base(), items: [film.id, song.id, first.id] }, ['e2'], [], second).next;
  assert.equal(withoutFiles(inside, [song.id]).gone.size, 0);
});
