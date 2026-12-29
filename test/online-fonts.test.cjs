const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { existsSync } = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { fixtures } = require('../scripts/test-fixtures.cjs');
const { standIn } = require('../scripts/stand-in.cjs');
const { run } = require('../src/main/media.cjs');
const { ffmpeg } = require('../scripts/test-fixtures.cjs');
const { createFonts } = require('../src/main/online-fonts.cjs');
const { fontSource } = require('../src/renderer/font-list.js');
const { fontsIn, onlineFonts } = require('../src/renderer/font-library.js');
const { validFont } = require('../src/renderer/caption-styles.js');
const { applyEdits } = require('../src/renderer/claude-edits.js');

async function folderOf(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-fonts-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}
// Two made-up fonts, one of them in two files.
function madeUp(google) {
  const list = new Map();
  for (const [name, weights] of [['One', ['100 900']], ['Two', ['400', '700']]]) {
    const files = weights.map((weight) => {
      const data = Buffer.from(`${name} ${weight} `.repeat(2000));
      const sha256 = createHash('sha256').update(data).digest('hex');
      const place = `ofl/${name.toLowerCase()}/${name}[${weight}].ttf`;
      google.answers.set(`/${place.split('/').map(encodeURIComponent).join('/')}`, { data });
      return { place, weight, size: data.length, sha256, file: `${sha256.slice(0, 24)}.ttf` };
    });
    list.set(name, { name, files, size: files.reduce((sum, { size }) => sum + size, 0) });
  }
  return list;
}

test('the list has open fonts from one fixed place, with a check and a drawing for each', () => {
  const fonts = [...onlineFonts.values()];
  assert.ok(fonts.length >= 60 && fonts.length <= 100, `${fonts.length} fonts`);
  assert.ok(fonts.filter(({ arabic }) => arabic).length >= 25);
  assert.match(fontSource, /^https:\/\/raw\.githubusercontent\.com\/google\/fonts\/[\da-f]{40}\/$/);
  for (const { name, files, box, drawn } of fonts) {
    assert.ok(validFont(name), name);
    assert.ok(drawn.length < 3200 && /^m[\d.l z-]+/.test(drawn) && box[0] > 20 && box[1] > 10, name);
    for (const { place, size, sha256 } of files) assert.ok(/^(ofl|apache)\/.+\.ttf$/.test(place) && size > 10000 && size < 1.5e6 && /^[\da-f]{64}$/.test(sha256), place);
  }
  for (const name of ['Cairo', 'Tajawal', 'Lalezar', 'Bangers', 'Bebas Neue', 'Montserrat']) assert.ok(onlineFonts.has(name), name);
});

test('a font is loaded with progress, checked and then works without internet', async (t) => {
  const folder = await folderOf(t);
  const google = await standIn(t);
  const list = madeUp(google);
  const store = createFonts({ folder, fetch, url: google.url, list });
  const seen = [];
  await Promise.all([store.get('Two', (part) => seen.push(part)), store.get('Two')]);
  assert.equal(google.asked.length, 2, 'each of its two files once');
  assert.ok(seen.at(-1) === 1 && seen.every((part, index) => !index || part >= seen[index - 1]), String(seen));
  assert.deepEqual(await store.names(), ['Two']);
  await google.stop();
  assert.equal(await store.get('Two'), 'Two');
  await assert.rejects(store.get('One'), /Check the internet connection/);
  await assert.rejects(store.get('Three'), /not in the library/);
  assert.throws(() => store.fileOf('../../secret.ttf'), /Invalid/);
  assert.ok(existsSync(store.fileOf(list.get('Two').files[0].file)));
  assert.deepEqual((await store.clean(new Set(['Two']))).count, 0);
  assert.deepEqual((await store.clean(new Set())).names, ['Two']);
  assert.deepEqual(await store.names(), []);
});

test('a font that is not what the list says is never used', async (t) => {
  const folder = await folderOf(t);
  const google = await standIn(t);
  const list = madeUp(google);
  const [address] = [...google.answers.keys()];
  const good = google.answers.get(address).data;
  const other = Buffer.from(good);
  other[100] ^= 1;
  const store = createFonts({ folder, fetch, url: google.url, list });
  google.answers.set(address, { data: other });
  await assert.rejects(store.get('One'), /arrived damaged/);
  google.answers.set(address, { data: Buffer.concat([good, good]) });
  await assert.rejects(store.get('One'), /larger than expected/);
  google.answers.set(address, { data: good, cut: 500 });
  await assert.rejects(store.get('One'), /Check the internet connection/);
  assert.deepEqual([await store.names(), await fs.readdir(folder)], [[], []]);
  google.answers.set(address, { data: good });
  await store.get('One');
  assert.deepEqual(await store.names(), ['One']);
});

test('the fonts of a project are found wherever they stand, and the AI hears which ones exist', () => {
  const project = { captionAppearance: { font: 'Cairo' }, captions: [{ appearance: { font: 'Arial' } }], tracks: [{ clips: [{ appearance: { font: 'Bangers' } }] }], compounds: [{ project: { tracks: [{ clips: [{ appearance: { font: 'Amiri' } }] }] } }] };
  assert.deepEqual([...fontsIn(project)].sort(), ['Amiri', 'Bangers', 'Cairo']);
  const empty = { name: 'P', items: [], canvas: { mode: 'landscape', width: 1920, height: 1080, background: '#000000' }, rippleOthers: false, captions: [], captionLanguage: 'en', transitions: [], tracks: [{ id: 'main', kind: 'video', name: 'V', clips: [], locked: false, hidden: false, muted: false }] };
  assert.throws(() => applyEdits(empty, new Map(), [{ do: 'add_text', text: 'Hi', start: 0, end: 1, look: { font: 'No Such Font' } }]), /loaded when you use them: .*Cairo.*Bangers/);
});

// Any font file of Windows takes the place of Bangers here, so the test needs no internet.
const windows = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'Fonts', 'impact.ttf');
test('preview and export draw a text with the same file, and with the replacement without it', { skip: !existsSync(windows) }, async (t) => {
  const draw = async (font, there) => {
    const { exports } = await fixtures(t);
    const { file } = onlineFonts.get('Bangers').files[0];
    const job = { captions: [], transitions: [], canvas: { mode: 'custom', width: 640, height: 240 }, time: 0.5, fps: 10,
      tracks: [{ id: 'a'.repeat(32), kind: 'title', name: 'T', clips: [{ id: 't1', start: 0, in: 0, out: 1, text: 'Handmade 24', preset: 'hook', appearance: { style: 'plain', font, animation: 'none', color: '#ffffff', layout: { scale: 260, x: 50, y: 50, alignment: 5 } } }] }, { id: 'main', kind: 'video', name: 'V', clips: [] }] };
    const files = await exports([{ preview: true, back: '#000000', ...job }, { still: true, ...job }], there ? async (folder) => { await fs.mkdir(path.join(folder, 'font-files'), { recursive: true }); await fs.copyFile(windows, path.join(folder, 'font-files', file)); } : undefined);
    return Promise.all(files.map(async (picture) => {
      const data = await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', picture, '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1']);
      const lit = [];
      for (let x = 0; x < 640; x++) { let sum = 0; for (let y = 0; y < 240; y++) sum += data[y * 640 + x] > 128; lit.push(sum); }
      return lit;
    }));
  };
  const apart = (a, b) => a.reduce((sum, value, index) => sum + Math.abs(value - b[index]), 0) / a.reduce((sum, value) => sum + value, 1);
  const [[without, withoutToo], [seen, exported]] = await Promise.all([draw('Bangers', false), draw('Bangers', true)]);
  t.diagnostic(JSON.stringify({ same: apart(seen, exported).toFixed(3), other: apart(seen, without).toFixed(3), replaced: apart(without, withoutToo).toFixed(3) }));
  assert.ok(apart(seen, exported) < 0.06, 'the same letters in preview and export');
  assert.ok(apart(without, withoutToo) < 0.06, 'the same replacement in both');
  assert.ok(apart(seen, without) > 0.2, 'the file changes the letters');
});
