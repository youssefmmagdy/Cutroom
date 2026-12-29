const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createActions } = require('../src/main/claude-actions.cjs');
const { editHelp, guide } = require('../src/main/claude-guide.cjs');
const { createServer, tools } = require('../src/main/claude-protocol.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { spareTime } = require('../src/main/spare-time.cjs');
const { applyEdits, catalog, describeProject, editNames } = require('../src/renderer/claude-edits.js');
const { normalizeCaptionAppearance, projectCaptionAppearance } = require('../src/renderer/caption-styles.js');
const { canvasSize, evaluate, mainTrackId } = require('../src/renderer/project-model.js');
const { findLooks } = require('../src/renderer/look-search.js');
const { partOf, shortOf } = require('../src/renderer/shorts.js');
const { dropSkill, keepSkill, ownSkills, skillGroups, skills } = require('../src/renderer/skills.js');

const id = (letter) => letter.repeat(32);
const [talk, mic, song, logo] = ['a', 'b', 'c', 'd'].map(id);
const assets = new Map([[talk, { id: talk, name: 'talk.mp4', kind: 'video', fps: 30, width: 1920, height: 1080, duration: 120, hasAudio: true }], [mic, { id: mic, name: 'recording 1.wav', kind: 'audio', duration: 130, hasAudio: true }],
  [song, { id: song, name: 'nasheed.mp3', kind: 'audio', duration: 180, hasAudio: true }], [logo, { id: logo, name: 'logo.png', kind: 'image', width: 400, height: 200 }]]);
let number = 0;
const key = () => (++number).toString(16).padStart(32, '0');
const clip = (assetId, from, to, more) => ({ id: key(), assetId, in: from, out: to, volume: 1, muted: false, ...more });
const row = (letter, kind, clips) => ({ id: letter === mainTrackId ? letter : letter.charCodeAt(0).toString(16).padStart(32, '0'), kind, name: letter, clips, locked: false, hidden: false, muted: false });
const make = (main, rows = [], more) => ({ name: 'P', items: [...assets.keys()], canvas: { mode: 'landscape', width: 1920, height: 1080, background: '#000000' }, rippleOthers: false, captions: [], captionLanguage: 'en', transitions: [],
  tracks: [...rows, row(mainTrackId, 'video', main)], ...more });
const title = (text, start, length) => ({ id: key(), text, preset: 'hook', start, in: 0, out: length, appearance: normalizeCaptionAppearance({ layout: { y: 40 } }) });
const cue = (text, start, end, more) => ({ id: key(), text, start, end, ...more });
// The result can always be saved.
const edited = (project, ...edits) => {
  const result = applyEdits(project, assets, edits);
  assert.doesNotThrow(() => validatedProject(result.project, assets));
  return result;
};
const refused = (project, edit, words) => assert.throws(() => applyEdits(project, assets, [edit]), words);
const mainOf = ({ tracks }) => tracks.find((track) => track.id === mainTrackId).clips;

test('the AI is told about every edit, look and move that it can use', () => {
  for (const name of editNames) if (!['work', 'separate', 'fill_room_tone', 'fit_music', 'ungroup'].includes(name)) assert.match(editHelp, new RegExp(`^- ${name}:`, 'm'), name);
  const list = catalog();
  assert.ok(findLooks({ kind: 'caption_looks', words: 'punch' }).looks.caption_looks.punch && list.caption_rhythms.few && list.word_highlights.box);
  // Long lists come in groups with a few examples, and the search finds every single one.
  assert.ok(Object.keys(list.moves).length && findLooks({ kind: 'moves', words: 'hook' }).looks.moves.hook);
  for (const tool of ['check_video', 'make_shorts']) assert.ok(guide.includes(tool) && tools.some(({ name }) => name === tool), tool);
});

test('the AI reads and writes how words are marked', () => {
  const { project } = edited(make([clip(talk, 0, 10)], [], { captions: [cue('Save forty percent today', 0, 2)] }), { do: 'set_caption_look', look: { highlight_kind: 'box', highlight_color: '#7c4dff', keywords: ['forty'] } });
  const { highlight, highlightKind, highlightColor, keywords } = projectCaptionAppearance(project);
  assert.deepEqual([highlight, highlightKind, highlightColor, keywords], [true, 'box', '#7c4dff', ['forty']]);
  const look = describeProject(project, assets).captions.default_look;
  assert.deepEqual([look.highlight, look.highlight_kind, look.highlight_color, look.keywords], [true, 'box', '#7c4dff', ['forty']]);
  // What was read can be written back.
  assert.deepEqual(projectCaptionAppearance(edited(project, { do: 'set_caption_look', look }).project), projectCaptionAppearance(project));
  assert.equal(projectCaptionAppearance(edited(project, { do: 'set_caption_look', look: { keywords: null, highlight: false } }).project).keywords, undefined);
  refused(project, { do: 'set_caption_look', look: { highlight_kind: 'shine' } }, /color, box, grow, karaoke/);
  refused(project, { do: 'set_caption_look', look: { keywords: 'forty' } }, /list of words/);
});

test('a ready look and a rhythm divide the captions again', () => {
  const before = make([clip(talk, 0, 10)], [], { captions: [cue('This is how you save forty percent', 0, 4, { appearance: { style: 'card' } })] });
  const { project } = edited(before, { do: 'set_caption_look', ready: 'punch' });
  assert.ok(project.captions.length > 1 && project.captions.every(({ text, appearance }) => text.split(' ').length <= 3 && !appearance));
  assert.equal(projectCaptionAppearance(project).highlight, true);
  const { project: whole } = edited(project, { do: 'set_caption_look', rhythm: 'lines', look: { size: 70 } });
  assert.deepEqual(whole.captions.map(({ text }) => text), ['This is how you save forty percent']);
  assert.equal(projectCaptionAppearance(whole).layout.scale, 70);
  refused(before, { do: 'set_caption_look', ready: 'loud' }, /find_looks with kind "caption_looks"/);
  refused(before, { do: 'set_caption_look', rhythm: 'slow' }, /Use lines, short, few, one/);
});

test('numbers count when the AI asks for it', () => {
  const empty = make([clip(talk, 0, 10)]);
  const { project, created: [[one], [two], [three]] } = edited(empty, { do: 'add_text', text: '8,750 orders', start: 0, end: 4, count: true }, { do: 'add_text', text: '3 of 120 people', start: 5, end: 8, count: { which: 2, seconds: 1, from: 20 } }, { do: 'add_text', text: '0:00', start: 0, end: 10, count: true });
  const texts = new Map(evaluate(project).entries.map(({ clip: item }) => [item.id, item]));
  assert.deepEqual(texts.get(one).count, { from: 0, time: 2 });
  assert.deepEqual(texts.get(two).count, { from: 20, time: 1, which: 2 });
  assert.deepEqual(texts.get(three).count, { from: 10, time: 10, even: true });
  const told = describeProject(project, assets).tracks.flatMap(({ items }) => items);
  assert.deepEqual(told.find((item) => item.id === two).count, { from: 20, seconds: 1, which: 2 });
  const changed = edited(project, { do: 'change', id: one, count: { from: 5000, even: true } }, { do: 'change', id: two, count: null }).project;
  const now = new Map(evaluate(changed).entries.map(({ clip: item }) => [item.id, item]));
  assert.deepEqual([now.get(one).count, now.get(two).count], [{ from: 5000, time: 2, even: true }, undefined]);
  refused(empty, { do: 'add_text', text: 'No number', start: 0, end: 2, count: true }, /has no number/);
  refused(empty, { do: 'add_text', text: '10', start: 0, end: 2, count: 'up' }, /count must be true/);
  refused(empty, { do: 'change', id: mainOf(empty)[0].id, count: true }, /not for clips/);
});

test('the AI can cut time out of the talking, and music only gets shorter', () => {
  const [picture, voice, music] = [clip(talk, 0, 20), clip(mic, 0, 20, { start: 0 }), clip(song, 0, 20, { start: 0, volume: 0.1 })];
  const { project, created: [added] } = edited(make([picture], [row('v', 'audio', [voice]), row('m', 'audio', [music])]), { do: 'cut_out', pieces: [[12, 14], [5, 6]] });
  assert.deepEqual(mainOf(project).map((item) => [item.in, item.out]), [[0, 5], [6, 12], [14, 20]]);
  assert.deepEqual(project.tracks[0].clips.map((item) => [item.in, item.out, item.start]), [[0, 5, 0], [6, 12, 5], [14, 20, 11]]);
  assert.deepEqual(project.tracks[1].clips.map((item) => [item.in, item.out]), [[0, 17]]);
  assert.equal(added.length, 4);
  assert.equal(evaluate(project).duration, 17);
  refused(make([picture]), { do: 'cut_out', pieces: [[3, 3.001]] }, /too short/);
  refused(make([picture]), { do: 'cut_out', pieces: [[4, 3]] }, /\[start, end\]/);
  const locked = make([picture]);
  locked.tracks[0].locked = true;
  refused(locked, { do: 'cut_out', pieces: [[3, 4]] }, /locked/);
});

test('cuts go onto the beats, files change places, and two recordings are lined up', () => {
  const project = make([clip(talk, 0, 3.9), clip(talk, 40, 44.2), clip(talk, 80, 84)]);
  const beats = Array.from({ length: 25 }, (_, index) => index / 2);
  const ends = ({ tracks }) => evaluate({ ...project, tracks }).entries.map(({ end }) => Math.round(end * 1000) / 1000);
  assert.deepEqual(ends(edited(project, { do: 'cuts_to_beats', beats }).project), [4, 8, 12.1]);
  // Without a list, the beats on the ruler count.
  assert.deepEqual(ends(edited(project, { do: 'set_markers', beats }, { do: 'cuts_to_beats' }).project), [4, 8, 12.1]);
  refused(project, { do: 'cuts_to_beats' }, /no beats yet/);
  refused(make([clip(talk, 0, 4), clip(talk, 40, 44)]), { do: 'cuts_to_beats', beats }, /on it already/);

  const [first] = mainOf(project);
  const swapped = mainOf(edited(project, { do: 'replace_media', id: first.id, asset: logo }).project)[0];
  assert.deepEqual([swapped.assetId, swapped.id, swapped.out - swapped.in], [logo, first.id, 3.9]);
  refused(project, { do: 'replace_media', id: first.id, asset: song }, /no picture/);

  const camera = clip(talk, 10, 20);
  const sound = clip(mic, 0, 130, { start: 0 });
  const both = make([camera], [row('v', 'audio', [sound])]);
  const { project: lined } = edited(both, { do: 'line_up', id: sound.id, to: camera.id, shift: 2 });
  const moved = lined.tracks[0].clips[0];
  assert.deepEqual([moved.in, moved.out, moved.start, mainOf(lined)[0].muted], [8, 18, 0, true]);
  refused(both, { do: 'line_up', id: sound.id, to: camera.id }, /not compared/);
});

test('the logo and the look of the brand kit', () => {
  const project = make([clip(talk, 0, 10)], [], { captions: [cue('Hello', 0, 2)] });
  const { project: signed, created: [[item]] } = edited(project, { do: 'add_logo', asset: logo, corner: 'bottomLeft', size: 20, opacity: 0.8 });
  const placed = evaluate(signed).entries.find(({ clip: one }) => one.id === item);
  assert.deepEqual([placed.start, placed.end, placed.clip.by, placed.clip.transform.opacity], [0, 10, 'claude', 0.8]);
  assert.ok(placed.clip.transform.x < 0 && placed.clip.transform.y > 0);
  refused(project, { do: 'add_logo' }, /no logo in the brand kit/);
  refused(project, { do: 'add_logo', asset: logo, corner: 'middle' }, /topLeft/);
  const look = projectCaptionAppearance(edited(project, { do: 'use_brand', font: 'Segoe UI', colors: ['#ff6600'] }).project);
  assert.deepEqual([look.font, look.highlightColor], ['Segoe UI', '#ff6600']);
  refused(project, { do: 'use_brand' }, /no font and no color/);
});

const spoken = (text, start) => text.split(' ').map((word, index) => ({ text: word, start: start + index * 0.4, end: start + index * 0.4 + 0.35 }));

test('captions of what was heard carry the time of every word', () => {
  const transcripts = new Map([[talk, { from: 0, to: 120, words: spoken('Hello and welcome to my channel.', 1).concat(spoken('Smile when you talk.', 10)) }]]);
  const project = make([clip(talk, 0, 20)]);
  const write = (edits, more = { transcripts }) => { const { project: next } = applyEdits(project, assets, edits, more); assert.doesNotThrow(() => validatedProject(next, assets)); return next.captions; };
  const timesOf = ({ text, start, words }) => words.map((word) => [text.slice(word.from, word.to), Math.round((start + word.start) * 100) / 100]);
  const [first, second] = write([{ do: 'caption_speech' }]);
  assert.deepEqual([first.text, first.by, second.text], ['Hello and welcome to my channel.', 'claude', 'Smile when you talk.']);
  assert.deepEqual(timesOf(second), [['Smile', 10], ['when', 10.4], ['you', 10.8], ['talk', 11.2]]);
  // Later edits of the same list see the video as the earlier ones left it.
  assert.deepEqual(timesOf(write([{ do: 'cut_out', pieces: [[4, 8]] }, { do: 'caption_speech', from: 5, rhythm: 'short' }])[0]), [['Smile', 6], ['when', 6.4], ['you', 6.8], ['talk', 7.2]]);
  assert.throws(() => write([{ do: 'caption_speech' }, { do: 'caption_speech' }]), /would cover/);
  assert.throws(() => write([{ do: 'caption_speech' }], {}), /Call transcribe first/);

  // Typed captions get the times too, when they say what is heard. A corrected word takes over the time of the wrong one.
  const typed = write([{ do: 'add_captions', captions: [{ start: 1, end: 3.4, text: 'Hallo and welcome\nto my channel.' }, { start: 9.8, end: 12, text: 'Lächle, wenn du sprichst.' }] }]);
  assert.deepEqual(timesOf(typed[0]), [['Hallo', 1], ['and', 1.4], ['welcome', 1.8], ['to', 2.2], ['my', 2.6], ['channel', 3]]);
  assert.equal(typed[1].words, undefined);
  // The words of a mix only fit the timeline that was heard.
  const words = spoken('Hello and welcome', 1);
  assert.equal(write([{ do: 'caption_speech' }], { words })[0].text, 'Hello and welcome');
  assert.throws(() => write([{ do: 'cut_out', pieces: [[4, 8]] }, { do: 'caption_speech' }], { words }), /Call transcribe first/);
});

test('a part of a wide video becomes an upright short with captions', () => {
  const badge = clip(logo, 0, 60, { start: 0, transform: { x: 0.4, y: -0.4, scale: 0.2 } });
  const project = make([clip(talk, 0, 30), clip(talk, 40, 70)], [row('b', 'video', [badge])]);
  const transcripts = new Map([[talk, { from: 0, to: 120, words: spoken('this never belongs to the short', 0).concat(spoken('Nobody tells you this about cooking rice.', 42)) }]]);
  const before = structuredClone(project);
  const short = shortOf(project, assets, { start: 31, end: 41 }, { rate: 30, through: new Set(), name: 'Rice', transcripts });
  assert.doesNotThrow(() => validatedProject(short, assets));
  assert.deepEqual(project, before);
  assert.equal(short.name, 'Rice');
  assert.deepEqual(canvasSize(short, assets), [1080, 1920]);
  assert.deepEqual(mainOf(short).map((item) => [item.in, item.out, item.transform.fit]), [[41, 51, 'fill']]);
  assert.equal(short.tracks[0].clips[0].transform.scale, 0.2);
  assert.notEqual(short.tracks[0].clips[0].transform.fit, 'fill');
  assert.equal(short.captions.map(({ text }) => text).join(' '), 'Nobody tells you this about cooking rice.');
  assert.ok(Math.abs(short.captions[0].start - 1) < 0.05 && short.captions.length > 1);
  assert.equal(projectCaptionAppearance(short).layout.y, 70);

  // Captions that are there stay as they are and only move to the place for tall videos.
  const written = { ...project, captions: [cue('My own words', 32, 34)] };
  const kept = shortOf(written, assets, { start: 31, end: 41 }, { rate: 30, through: new Set(), name: 'Rice', transcripts });
  assert.deepEqual(kept.captions.map(({ text, start }) => [text, start]), [['My own words', 1]]);
  assert.deepEqual(shortOf(written, assets, { start: 31, end: 41 }, { rate: 30, through: new Set(), name: 'Rice', look: 'none' }).captions, []);
  const same = shortOf(written, assets, { start: 31, end: 41 }, { rate: 30, through: new Set(), name: 'Rice', look: 'keep', tall: false });
  assert.deepEqual(canvasSize(same, assets), [1920, 1080]);
});

test('a short starts and ends on the cuts beside it, without leftovers of the long video', () => {
  const [left, right] = [title('Only seen before', 4, 6.1), title('Belongs here', 12, 3)];
  const project = make([clip(talk, 0, 10), clip(talk, 20, 30), clip(talk, 40, 50)], [row('t', 'title', [left, right])], { captions: [cue('Before', 8, 10.05), cue('Here', 11, 12), cue('After', 19.95, 21)],
    markers: [{ time: 1, name: 'Hello' }, { time: 11, name: 'Here' }, { time: 25, name: 'Later' }] });
  const part = partOf(project, assets, { start: 9.9, end: 20.12 }, { rate: 30, through: new Set(), name: 'Middle' });
  assert.doesNotThrow(() => validatedProject(part, assets));
  assert.deepEqual(mainOf(part).map((item) => [item.in, item.out]), [[20, 30]]);
  assert.deepEqual(part.tracks[0].clips.map(({ text, start }) => [text, start]), [['Belongs here', 2]]);
  assert.deepEqual(part.captions.map(({ text, start, end }) => [text, start, end]), [['Here', 1, 2]]);
  assert.deepEqual(part.markers, [{ time: 1, name: 'Here' }]);
  // A cut further inside is part of what was chosen.
  assert.equal(mainOf(partOf(project, assets, { start: 9, end: 15 }, { rate: 30, through: new Set(), name: 'Middle' })).length, 2);
});

test('what a talk can do without is found as pieces that can be cut', () => {
  const words = [...spoken('Today we um cook rice.', 1), ...spoken('First you wash', 5), ...spoken('First you wash the rice well.', 8)];
  const runs = new Map([[talk, [{ start: 1, end: 3 }, { start: 5, end: 6.2 }, { start: 8, end: 10.5 }]]]);
  const wave = new Uint8Array(12000);
  for (const { start, end } of words) wave.fill(120, Math.round(start * 100), Math.round(end * 100));
  const project = make([clip(talk, 0, 11)]);
  const spare = spareTime(project, assets, words, { runs, peaksOf: () => wave });
  assert.deepEqual(spare.filler_words.map(({ text }) => text), ['um']);
  assert.deepEqual(spare.earlier_tries.map(({ text }) => text), ['First you wash']);
  assert.ok(spare.pauses.length >= 2 && spare.pauses.every(([start, end]) => end > start));
  // Every piece can be cut as it is, and no other word is touched.
  const pieces = [...spare.filler_words, ...spare.earlier_tries].map(({ piece }) => piece);
  for (const [start, end] of pieces) assert.equal(words.filter((word) => word.start < end - 0.02 && word.end > start + 0.02).length, spare.filler_words[0].piece[0] === start ? 1 : 3);
  assert.ok(evaluate(edited(project, { do: 'cut_out', pieces: [...pieces, ...spare.pauses] }).project).duration < 8);
  assert.deepEqual(spareTime(make([]), assets, [], { runs, peaksOf: () => wave }), {});
});

const actions = (project, more) => createActions({ project: async () => ({ project, assets }), media: () => assets, announce() {}, soundAsset: async (name) => ({ id: `sound-${name}` }), shapeAsset: async (name) => ({ id: `shape-${name}` }), wordsOf: async () => null,
  ownSounds: async () => [], brand: { read: async () => ({ colors: ['#ff6600'], font: 'Segoe UI', corner: 'topLeft', size: 24, opacity: 50, logo: 'x/logo.png' }), logo: async () => assets.get(logo) }, ...more });

test('the app fills in the brand kit and compares two recordings before an edit', async () => {
  const camera = clip(talk, 0, 60);
  const sound = clip(mic, 0, 60, { start: 0 });
  const project = make([camera], [row('v', 'audio', [sound])]);
  // The same noise, two seconds later in the camera.
  let seed = 7;
  const noise = Array.from({ length: 6000 }, () => { seed = (seed * 16807) % 2147483647; return seed % 200; }).map((value, index, list) => Math.round((value + list[Math.max(0, index - 1)] + list[Math.max(0, index - 2)]) / 3));
  const waves = { [mic]: Uint8Array.from(noise), [talk]: Uint8Array.from([...new Array(200).fill(3), ...noise]) };
  const asked = [];
  const call = actions(project, { ask: async (action, args) => { asked.push([action, args]); return { project: { media: [] } }; }, wavesOf: async (asset) => waves[asset.id] });
  await call('edit_project', { revision: 1, summary: 'Logo', edits: [{ do: 'add_logo', size: 30 }, { do: 'use_brand' }, { do: 'line_up', id: sound.id, to: camera.id }, { do: 'add_sound', sound: 'pop', start: 1 }] });
  const [, { edits, assets: extra }] = asked[0];
  assert.deepEqual(edits[0], { corner: 'topLeft', size: 30, opacity: 0.5, do: 'add_logo', asset: logo });
  assert.deepEqual(edits[1], { font: 'Segoe UI', colors: ['#ff6600'], do: 'use_brand' });
  assert.ok(Math.abs(edits[2].shift - 2) < 0.02, String(edits[2].shift));
  assert.deepEqual(extra.map(({ id: one }) => one), ['sound-pop', logo]);
  assert.deepEqual((await call('get_project', {})).brand_kit, { colors: ['#ff6600'], font: 'Segoe UI', logo: true });
  const bare = actions(project, { ask: async () => ({}), brand: { read: async () => ({ colors: [], corner: 'topLeft', size: 24, opacity: 100 }) } });
  await assert.rejects(bare('edit_project', { revision: 1, summary: 'Logo', edits: [{ do: 'add_logo' }] }), /no logo in the brand kit/);
});

test('the words that were heard go along with an edit of captions', async () => {
  const project = make([clip(talk, 0, 20)]);
  const lines = [{ start: 1, end: 2.2, text: 'Hello and welcome', words: [{ from: 0, to: 5, start: 0, end: 0.3 }, { from: 6, to: 9, start: 0.4, end: 0.7 }, { from: 10, to: 17, start: 0.8, end: 1.2 }] }, { start: 9, end: 10, text: 'Bye', words: [{ from: 0, to: 3, start: 0, end: 1 }] }];
  const asked = [];
  let saved = null;
  const call = actions(project, { ask: async (action, args) => { asked.push(args); return {}; }, wordsOf: async (name, language) => language === 'en' ? saved : null, transcribe: async () => lines, speechOf: async () => [], wavesOf: async () => new Uint8Array(12000) });
  const write = async (...edits) => { await call('edit_project', { revision: 1, summary: 'Captions', edits }); return asked.at(-1); };
  assert.deepEqual((await write({ do: 'caption_speech' })).heard, []);
  assert.equal((await write({ do: 'add_text', text: 'A', start: 0, end: 1 })).heard, undefined);

  const { lines: all, note } = await call('transcribe', { language: 'en' });
  assert.deepEqual(all.map(({ words }) => words.length), [3, 1]);
  assert.match(note, /caption_speech/);
  assert.deepEqual((await call('transcribe', { language: 'en', from: 5 })).lines.map(({ text }) => text), ['Bye']);
  // Only the mix was heard: its words are good for this timeline alone.
  assert.deepEqual((await write({ do: 'caption_speech' })).words.map(({ text }) => text), ['Hello', 'and', 'welcome', 'Bye']);
  mainOf(project)[0].out = 19;
  assert.equal((await write({ do: 'caption_speech' })).words, undefined);
  saved = { from: 0, to: 120, words: [{ text: 'Hello', start: 1, end: 1.3 }] };
  assert.deepEqual((await write({ do: 'add_captions', captions: [] })).heard, [[talk, saved]]);
});

test('shorts are kept as projects of their own, or none is made', async () => {
  const project = make([clip(talk, 0, 60)]);
  const kept = [];
  const notes = [];
  const ask = async (action, { parts, text }) => action === 'note' ? void notes.push(text) : ({ projects: parts.map(({ from, to, name }) => shortOf(project, assets, { start: from, end: to }, { rate: 30, through: new Set(), name })) });
  const call = actions(project, { ask, keepProject: async (short) => { kept.push(short); return { project: String(kept.length), name: short.name }; } });
  const { made, next } = await call('make_shorts', { revision: 1, parts: [{ from: 0, to: 20, name: 'One' }, { from: 30, to: 45.5, name: ' Two ' }] });
  assert.deepEqual(made, [{ project: '1', name: 'One', duration: 20, captions: 0 }, { project: '2', name: 'Two', duration: 15.5, captions: 0 }]);
  assert.match(next, /call transcribe first/);
  assert.deepEqual(notes, ['Made 2 new videos: One, Two. They are under Projects.']);
  await assert.rejects(call('make_shorts', { revision: 1, parts: [{ from: 0, to: 20, name: 'One' }, { from: 30, to: 31, name: 'Two' }] }), /Part 2 is shorter/);
  await assert.rejects(call('make_shorts', { revision: 1, parts: [{ from: 0, to: 90, name: 'One' }] }), /to must be a number/);
  await assert.rejects(call('make_shorts', { revision: 1, parts: [{ from: 0, to: 9, name: 'One' }], captions: 'loud' }), /captions must be one of/);
  assert.equal(kept.length, 2);
});

test('ready requests are there in the chat and in other apps', async () => {
  assert.equal(new Set(skills.map((skill) => skill.id)).size, skills.length);
  assert.ok(skills.every(({ group, name, detail, text }) => Object.hasOwn(skillGroups, group) && name && detail && text.length > 60));
  // Only these ask for cuts. In all others the footage stays whole.
  for (const { group, text } of skills) if (group !== 'cuts') assert.doesNotMatch(text.replace(/[^.:]*\b(not|no) (cut|move my cuts)[^.]*/gi, ''), /\bcut(s|ting)? (long|out|away)\b/i);
  const sent = [];
  const receive = createServer({ send: (message) => sent.push(message), version: '1', call: async () => ({}) });
  receive(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }));
  receive(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'prompts/list' }));
  receive(JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'prompts/get', params: { name: 'finish' } }));
  receive(JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'prompts/get', params: { name: 'nothing' } }));
  assert.ok(sent[0].result.capabilities.prompts);
  assert.deepEqual(sent[1].result.prompts.map(({ name }) => name), skills.map((skill) => skill.id));
  assert.equal(sent[2].result.messages[0].content.text, skills[0].text);
  assert.equal(sent[3].error.code, -32602);

  const stored = new Map();
  const storage = { getItem: (name) => stored.get(name) ?? null, setItem: (name, value) => stored.set(name, value) };
  assert.deepEqual(ownSkills(storage), []);
  keepSkill(storage, ' Make it blue ');
  keepSkill(storage, 'Second');
  assert.deepEqual(keepSkill(storage, 'Make it blue'), ['Make it blue', 'Second']);
  assert.deepEqual(dropSkill(storage, 'Second'), ['Make it blue']);
  stored.set('own-skills', '{broken');
  assert.deepEqual(ownSkills(storage), []);
});
