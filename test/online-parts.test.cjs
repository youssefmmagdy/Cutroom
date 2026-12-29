const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { usedParts } = require('../src/main/online-parts.cjs');
const { createVersions } = require('../src/main/versions.cjs');
const { createEmoji } = require('../src/main/animated-emoji.cjs');
const { packs } = require('../src/main/extras.cjs');
const { onlineFonts } = require('../src/renderer/font-library.js');
const { onlineSources, notices } = require('../src/renderer/online-sources.js');

const names = [...onlineFonts.keys()];
const picture = (letter) => `Smile.1f600.${letter.repeat(16)}.webp`;
async function folderOf(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-parts-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}

test('what projects, templates, settings, older copies and the open window use is found', async (t) => {
  const folder = await folderOf(t);
  const at = (...parts) => path.join(folder, ...parts);
  for (const name of ['projects', 'own', 'elsewhere']) await fs.mkdir(at(name));
  const project = (font, letter) => JSON.stringify({ version: 12, project: { name: 'X', tracks: [{ clips: [{ appearance: { font } }] }] }, assets: [{ file: `C:\\Data\\animated-emoji\\${picture(letter)}` }] });
  await fs.writeFile(at('projects', 'one.cutroom'), project('Cairo', 'a'));
  await fs.writeFile(at('own', 'template.json'), project('Amiri', 'b'));
  await fs.writeFile(at('elsewhere', 'أحمد.cutroom'), project('Bangers', 'c'));
  await fs.writeFile(at('brand.json'), JSON.stringify({ font: 'Lalezar' }));
  await createVersions(at('versions')).keep(at('gone.cutroom'), JSON.parse(project('Tajawal', 'd')));
  const used = await usedParts({ fontNames: names, folders: [at('projects'), at('own'), at('not there')], versions: at('versions'),
    projects: [at('elsewhere', 'أحمد.cutroom'), at('brand.json'), at('deleted.cutroom')], texts: [JSON.stringify([{ appearance: { font: 'Montserrat' } }]), JSON.stringify([`D:/x/${picture('e')}`])] });
  assert.deepEqual([...used.fonts].sort(), ['Amiri', 'Bangers', 'Cairo', 'Lalezar', 'Montserrat']);
  // A picture that an older copy needs stays. A font comes back with one click.
  assert.deepEqual([...used.emoji].sort(), ['a', 'b', 'c', 'd', 'e'].map((letter) => picture(letter).toLowerCase()));

  const pictures = at('animated-emoji');
  await fs.mkdir(pictures);
  for (const letter of ['a', 'd', 'f']) await fs.writeFile(path.join(pictures, picture(letter)), 'x'.repeat(1000));
  await fs.writeFile(path.join(pictures, 'my own.txt'), 'stays');
  const store = createEmoji({ folder: pictures, fetch: () => assert.fail('no request') });
  assert.deepEqual(await store.usage(), { count: 3, bytes: 3000 });
  assert.deepEqual(await store.clean(used.emoji), { count: 1, bytes: 1000 });
  assert.deepEqual((await fs.readdir(pictures)).sort(), [picture('a'), picture('d'), 'my own.txt'].sort());
  assert.deepEqual(await usedParts({ fontNames: [] }), { fonts: new Set(), emoji: new Set() });
});

test('a project that cannot be read stops the clean-up', async (t) => {
  const folder = await folderOf(t);
  await fs.mkdir(path.join(folder, 'locked.cutroom'));
  await assert.rejects(usedParts({ fontNames: names, projects: [path.join(folder, 'locked.cutroom')] }), /could not look into locked\.cutroom, so it removed nothing/);
});

test('every optional part says what it is for, where it comes from and its license', () => {
  for (const [id, part] of [...Object.entries(packs), ...onlineSources.map((source) => [source.id, source])]) for (const key of ['name', 'detail', 'source', 'license']) assert.ok(part[key]?.length > 3, `${id}: ${key}`);
  const fonts = onlineSources.find(({ id }) => id === 'fonts');
  assert.ok(fonts.detail.startsWith(`${onlineFonts.size} fonts`) && fonts.detail.includes(`${[...onlineFonts.values()].filter(({ arabic }) => arabic).length} of them Arabic`));
  assert.ok(notices.some(([name, license]) => /Noto Animated Emoji/.test(name) && license === 'CC BY 4.0'));
});
