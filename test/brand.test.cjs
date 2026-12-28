const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createBrand, drawingSize } = require('../src/main/brand.cjs');
const { validatedProject } = require('../src/main/project-check.cjs');
const { cleanBrand, hasLogo, logoPlace, withBrandLook, withLogo } = require('../src/renderer/brand.js');
const { evaluate, pictureGeometry } = require('../src/renderer/project-model.js');

const film = { id: 'film', name: 'film.mp4', kind: 'video', width: 1080, height: 1920, fps: 30, duration: 60 };
const logo = { id: 'logo', name: 'logo.png', kind: 'image', width: 400, height: 100 };
const assets = new Map([film, logo].map((asset) => [asset.id, asset]));
const project = () => ({ name: 'P', canvas: { mode: 'portrait', width: 1080, height: 1920, background: '#000000' }, items: ['film'], captions: [], transitions: [], rippleOthers: false,
  tracks: [{ id: 'aa', kind: 'title', name: 'Titles', clips: [{ id: 'a1', start: 1, in: 0, out: 3, text: 'Hello', preset: 'hook' }, { id: 'a2', start: 5, in: 0, out: 3, text: '🔥', preset: 'hook' }] },
    { id: 'bb', kind: 'video', name: 'Video 1', clips: [{ id: 'b1', assetId: 'film', start: 2, in: 0, out: 3, volume: 1 }] },
    { id: 'main', kind: 'video', name: 'Main video', clips: [{ id: 'c1', assetId: 'film', in: 0, out: 20, volume: 1 }] }] });

test('a brand kit is cleaned, and has sensible values of its own', () => {
  assert.deepEqual(cleanBrand(), { colors: [], corner: 'topRight', size: 24, opacity: 100 });
  assert.deepEqual(cleanBrand({ colors: ['#FFD83D', '#ffd83d', 'red', 5, '#101010'], font: 'Cairo', logo: '0123456789abcdef/My logo.png', corner: 'bottomLeft', size: 400, opacity: 1, more: 1 }),
    { colors: ['#ffd83d', '#101010'], font: 'Cairo', logo: '0123456789abcdef/My logo.png', corner: 'bottomLeft', size: 60, opacity: 10 });
  for (const wrong of ['../../secret.png', '0123456789abcdef/../x.png', '0123456789abcdef/a.exe', 'C:/logo.png']) assert.equal(cleanBrand({ logo: wrong }).logo, undefined);
});

test('the logo stands in its corner, clear of the edges, in every shape of video', () => {
  for (const [width, height] of [[1080, 1920], [1920, 1080], [1080, 1080]]) for (const asset of [logo, { width: 90, height: 300 }]) for (const corner of ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']) {
    const place = logoPlace(asset, [width, height], { corner, size: 20, opacity: 80 });
    const { x, y, w, h } = pictureGeometry(place, asset.width, asset.height, width, height);
    assert.ok(Math.abs(Math.max(w, h) - 1080 * 0.2) <= 2, `${corner} ${w}×${h}`);
    const [left, top] = [x - w / 2, y - h / 2];
    assert.ok(left >= 40 && top >= 40 && left + w <= width - 40 && top + h <= height - 40);
    assert.deepEqual([left + w / 2 < width / 2, top + h / 2 < height / 2], [corner.endsWith('Left'), corner.startsWith('top')]);
    assert.equal(place.opacity, 0.8);
  }
});

test('the logo covers the whole video above every picture, and grows with it', () => {
  const brand = cleanBrand({ size: 20 });
  const first = withLogo(project(), assets, 'logo', brand);
  const { entries, duration } = evaluate(first.next);
  const row = (id) => first.next.tracks.findIndex(({ clips }) => clips.some((clip) => clip.id === id));
  const own = entries.find(({ clip }) => clip.id === first.id);
  assert.deepEqual([own.start, own.end, duration], [0, 20, 20]);
  assert.ok(row(first.id) < row('b1') && row(first.id) > row('a1'));
  assert.ok(first.next.items.includes('logo') && hasLogo(first.next, 'logo') && !hasLogo(project(), 'logo'));
  // The main video gets longer. The logo is replaced on its own row.
  first.next.tracks.find(({ id }) => id === 'main').clips[0].out = 31;
  const second = withLogo(first.next, assets, 'logo', brand);
  assert.equal(second.next.tracks.length, first.next.tracks.length);
  assert.deepEqual(evaluate(second.next).entries.filter(({ clip }) => clip.assetId === 'logo').map(({ start, end }) => [start, end]), [[0, 31]]);
  assert.equal(withLogo({ ...project(), tracks: [{ id: 'main', kind: 'video', clips: [] }] }, assets, 'logo', brand), null);
});

test('font and first color reach texts and captions, and leave stickers and locked rows alone', () => {
  const before = { ...project(), captionAppearance: { style: 'classic', highlight: true }, captions: [{ id: 'e1', start: 0, end: 1, text: 'one' }, { id: 'e2', start: 1, end: 2, text: 'two\nthree', appearance: { style: 'classic', color: '#ff0000', accent: '#00ff00' } }] };
  before.tracks.unshift({ id: 'dd', kind: 'title', name: 'Locked', locked: true, clips: [{ id: 'd1', start: 0, in: 0, out: 1, text: 'Mine', preset: 'hook' }] });
  const after = withBrandLook(before, { font: 'Cairo', colors: ['#ffd83d', '#101010'] });
  const clip = (id) => after.tracks.flatMap(({ clips }) => clips).find((item) => item.id === id);
  assert.deepEqual([clip('a1').appearance.font, clip('a1').appearance.highlightColor, clip('a2').appearance, clip('d1').appearance], ['Cairo', '#ffd83d', undefined, undefined]);
  assert.deepEqual([after.captionAppearance.font, after.captionAppearance.highlightColor, after.captionAppearance.highlight], ['Cairo', '#ffd83d', true]);
  assert.deepEqual([after.captions[1].appearance.font, after.captions[1].appearance.accent, after.captions[1].appearance.color], ['Cairo', '#ffd83d', '#ff0000']);
  assert.equal(withBrandLook(before, cleanBrand()), before);
  // A color alone leaves the fonts as they are.
  assert.notEqual(withBrandLook(before, { colors: ['#ffd83d'] }).captionAppearance.font, 'Cairo');
  assert.doesNotThrow(() => validatedProject({ ...after, captions: [], items: [] , tracks: after.tracks.filter(({ kind }) => kind === 'title') .concat({ id: 'main', kind: 'video', name: 'M', clips: [] }) }, new Map()));
});

test('the kit is kept on disk with a copy of the logo', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-brand-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const drawn = [];
  const open = () => createBrand({ file: path.join(folder, 'brand.json'), folder: path.join(folder, 'logos'), write: (file, text) => fs.writeFile(file, text), draw: async (request) => { drawn.push(request); return Buffer.from('png'); } });
  const brand = open();
  assert.deepEqual(await brand.read(), cleanBrand());
  assert.equal(await brand.logoPath(), undefined);
  const source = path.join(folder, 'My: logo'.replace(':', '') + '.PNG');
  await fs.writeFile(source, 'picture');
  const kept = await brand.keep(source);
  await Promise.all([brand.save({ logo: kept }), brand.save({ colors: ['#ff0000'] }), brand.save({ font: 'Cairo' })]);
  await fs.rm(source);
  const again = await open().read();
  assert.deepEqual([again.logo, again.colors, again.font], [kept, ['#ff0000'], 'Cairo']);
  assert.equal(await fs.readFile(await brand.logoPath(), 'utf8'), 'picture');
  assert.deepEqual([(await brand.save({ font: null, logo: null })).font, (await brand.read()).logo], [undefined, undefined]);
  // An SVG becomes a picture of a good size.
  await fs.writeFile(path.join(folder, 'sign.svg'), '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 50"><path d="M0 0h9"/></svg>');
  assert.match(await brand.keep(path.join(folder, 'sign.svg')), /\/sign\.png$/);
  assert.deepEqual([drawn[0].width, drawn[0].height], [1024, 256]);
  assert.deepEqual([drawingSize('<svg width="30" height="60px">'), drawingSize('<svg stroke-width="3">'), drawingSize('<svg width="100%" height="100%" viewBox="0,0,10,10">')],
    [{ width: 512, height: 1024 }, { width: 1024, height: 1024 }, { width: 1024, height: 1024 }]);
  await assert.rejects(brand.keep(path.join(folder, 'brand.json')), /PNG/);
  // A damaged file does not stop the app, and a logo that is gone is not offered.
  await brand.save({ logo: kept });
  await fs.rm(path.join(folder, 'logos'), { recursive: true });
  assert.equal((await brand.read()).logo, undefined);
  await fs.writeFile(path.join(folder, 'brand.json'), '{');
  assert.deepEqual(await brand.read(), cleanBrand());
});
