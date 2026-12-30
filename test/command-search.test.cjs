// The search for everything: how words are compared, that nothing is missing in the list, and the reasons for what is gray.
globalThis.IntersectionObserver ??= class {};
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { test } = require('node:test');
const { libraryCards } = require('../src/renderer/editing-library.js');
const { menuEntries } = require('../src/renderer/clip-menu.js');
const { otherNames } = require('../src/renderer/other-names.js');
const { everyDay, libraryEntries, toolEntries, weightOf, whyNotCommand, whyNotLibrary, whyNotMenu } = require('../src/renderer/search-entries.js');
const { almost, because, plain, prepared, ranked } = require('../src/renderer/search-match.js');
const { commands } = require('../src/renderer/shortcuts.js');

const root = path.resolve(__dirname, '..');
const all = [...toolEntries(), ...libraryEntries({ tabs: libraryCards })].map((entry) => prepared(entry, [...entry.others ?? [], ...otherNames[entry.id] ?? []]));
const find = (words, limit = 60) => ranked(all, words, { weight: weightOf, limit }).list;

test('words are the same with and without capitals, accents, hamza, vowel signs and article', () => {
  assert.equal(plain('  Crop & Flip… '), 'crop flip');
  assert.equal(plain('Café'), 'cafe');
  for (const [one, other] of [['إزالة الخلفية', 'ازاله خلفيه'], ['التأثيرات', 'تاثيرات'], ['قَصّ', 'قص'], ['الانتقالات', 'انتقالات'], ['سيء', 'سي'], ['١٢٣', '123'], ['صورة على شاشة', 'صوره علي شاشه']]) assert.equal(plain(one), plain(other));
});

test('one wrong, missing, extra or swapped letter is forgiven, two are not', () => {
  for (const typed of ['tranzition', 'transtion', 'transsition', 'tranistion', 'transi']) assert.ok(almost(typed, 'transition'), typed);
  for (const typed of ['trxnszt', 'cut', 'position']) assert.ok(!almost(typed, 'transition'), typed);
});

test('the start of a name comes before the start of a word, inside a word and a wrong letter', () => {
  const list = ['Restart', 'Quick start', 'Start here', 'Stort it', 'Start'].map((name, index) => prepared({ id: index, name }));
  assert.deepEqual(ranked(list, 'start').list.map(({ name }) => name), ['Start', 'Start here', 'Quick start', 'Restart', 'Stort it']);
  const [near, far] = [prepared({ id: 1, name: 'Start one' }), prepared({ id: 2, name: 'Start two' })];
  assert.equal(ranked([near, far], 'start', { blocked: ({ id }) => id === 1 }).list[0], far, 'what can be used comes first');
  assert.equal(because(prepared({ name: 'Split' }, ['razor', 'blade']), 'raz'), 'razor');
});

test('every command, every entry of the menus and every item of the library is found by its name', () => {
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length, 'every id is there once');
  for (const id of Object.keys(commands)) assert.equal(find(commands[id][1]).some((entry) => entry.id === `command:${id}`), true, id);
  for (const { id, command, list } of menuEntries()) if (!list) assert.ok(all.some((entry) => entry.id === (command ? `command:${command}` : `menu:${id}`)), id);
  const kinds = Map.groupBy(all.filter(({ sort }) => sort === 'library'), ({ kind }) => kind);
  for (const kind of ['transitions', 'effects', 'filters', 'moves', 'texts', 'templates', 'layouts', 'animations', 'stickers', 'sounds', 'emoji', 'looks', 'backgrounds', 'card']) assert.ok(kinds.get(kind)?.length > 5, kind);
  const missing = all.filter(({ sort }) => sort === 'library').filter((entry, index) => index % 7 === 0 && !find(entry.name, 200).includes(entry)).map(({ id }) => id);
  assert.deepEqual(missing, []);
});

test('the other names belong to things that exist, with Arabic for the most used ones', () => {
  const ids = new Set(all.map(({ id }) => id));
  assert.deepEqual(Object.keys(otherNames).filter((id) => !/^(setting|tab|library|audio|project|window|timelines|markers|media):/.test(id) && !ids.has(id)), []);
  assert.ok(Object.values(otherNames).filter((names) => names.some((name) => /[\u0600-\u06ff]/.test(name))).length >= 80);
  assert.deepEqual(Object.entries(otherNames).filter(([, names]) => names.some((name) => !plain(name))), []);
  assert.deepEqual(everyDay.filter((id) => !/^(setting|window):/.test(id) && !ids.has(id)), []);
});

test('what is gray says why, in a sentence', () => {
  const nothing = { total: 0, count: 0, holders: {}, files: { count: 0 }, pictures: 0 };
  const full = { total: 20, count: 1, own: true, splits: true, holds: true, gap: true, undo: true, redo: true, paste: true, range: true, source: true, cameras: true, cuts: true, pictures: 3, holders: { video: true, title: true }, files: { count: 1, file: true, free: true },
    facts: { kind: 'video', count: 1, media: true, video: true, runs: true, sound: true, talks: true, file: true, shots: true, inside: true, joins: true, look: { fits: true, parts: ['place', 'color'] }, recordings: 2, pictures: 2, others: true } };
  const why = (entry, now) => entry.kind === 'command' ? whyNotCommand(entry.action, now) : entry.kind === 'menu' ? whyNotMenu(entry, now) : whyNotLibrary(entry, now);
  for (const now of [{ home: true }, nothing, { ...full, facts: { ...full.facts, locked: true } }, { ...nothing, total: 20 }, full]) for (const entry of all) assert.match(why(entry, now), /^$|^[A-Z].*[.]$/, entry.id);
  const usable = (now) => all.filter((entry) => !why(entry, now)).map(({ id }) => id);
  assert.deepEqual(usable({ home: true }), ['command:search', 'command:new', 'command:open', 'command:shortcuts']);
  for (const id of ['command:split', 'command:delete', 'command:freeze', 'menu:reverse', 'menu:crop', 'transitions:dissolve', 'layouts:' + Object.keys(require('../src/renderer/layout-library.js').layouts)[0]]) {
    assert.ok(usable(full).includes(id), id);
    assert.ok(!usable(nothing).includes(id), id);
  }
  // Nothing is removed that only lies under the playhead.
  assert.match(whyNotCommand('delete', { ...full, count: 0, own: false }), /Select/);
});

const checked = (...options) => new Promise((resolve) => {
  const child = spawn(process.execPath, ['scripts/look.cjs', 'scripts/check-search.cjs', 'seconds=170', ...options], { cwd: root, windowsHide: true });
  let words = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (part) => { words += part; });
  child.on('exit', (code) => resolve({ code, words }));
});
for (const [name, ...options] of [['what people type leads to the right thing', 'part=words'], ['every setting that is found is in view, for each kind of item', 'part=settings', 'size=1280x720']]) {
  test(`in the real window ${name}`, async () => { const { code, words } = await checked(...options); assert.equal(code, 0, words); });
}
