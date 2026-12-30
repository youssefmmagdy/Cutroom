const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { fileURLToPath } = require('node:url');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { framesOf, rateOf, writeHandover } = require('../src/main/handover.cjs');
const { lostParts } = require('../src/renderer/handover-notes.js');

// A small strict reader: every element is closed, every value is quoted, no sign is left open.
function read(text) {
  const root = { name: '', values: {}, inside: [], text: '' };
  const open = [root];
  const plain = (words) => words.replace(/&(?!(?:amp|lt|gt|quot|#\d+);)/g, () => assert.fail('an open &')).replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  let at = 0;
  for (const match of text.replace(/^<\?xml[^>]*\?>\s*<!DOCTYPE \w+>\s*/, '').matchAll(/<(\/?)([\w-]+)((?: [\w-]+="[^"<]*")*)(\/?)>|([^<]+)/g)) {
    assert.equal(match.index, at, `something that is no XML at ${at}`);
    at += match[0].length;
    const [, closes, name, values, single, words] = match;
    if (words !== undefined) open.at(-1).text += plain(words);
    else if (closes) assert.equal(open.pop().name, name);
    else {
      const one = { name, values: Object.fromEntries([...values.matchAll(/ ([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, plain(value)])), inside: [], text: '' };
      open.at(-1).inside.push(one);
      if (!single) open.push(one);
    }
  }
  assert.equal(open.length, 1);
  return root;
}
const all = (one, name) => one.inside.flatMap((child) => [...(child.name === name ? [child] : []), ...all(child, name)]);
const child = (one, name) => one.inside.find((other) => other.name === name);
const number = (one, name) => Number(child(one, name).text);
const time = (text) => { const [, over, under = 1] = /^(-?\d+)(?:\/(\d+))?s$/.exec(text); return Number(over) / Number(under); };

const clip = (id, assetId, from, to, more) => ({ id, assetId, in: from, out: to, volume: 1, ...more });
const ntsc = 60000 / 1001;

test('timeline files are well formed and exact to the picture', async (t) => {
  const f = await fixtures(t);
  // Every picture has its own gray, so a finished video tells which one it shows.
  await f.create('counted', 'mp4', ['-f', 'lavfi', '-i', "nullsrc=s=64x48:r=60000/1001:d=6,geq=lum='20+mod(N*7,211)':cb=128:cr=128", '-f', 'lavfi', '-i', 'sine=440:d=6:r=48000', '-c:v', 'libx264', '-crf', '4', '-g', '30', '-pix_fmt', 'yuv420p', '-ac', '2', '-c:a', 'aac']);
  // Half of it comes twice as fast, as from a phone.
  await f.create('uneven', 'mp4', ['-f', 'lavfi', '-i', "testsrc2=s=64x48:r=60:d=4,select='gt(t,2)+not(mod(n,2))'", '-fps_mode', 'vfr', '-c:v', 'libx264']);
  await f.create('still', 'png', ['-f', 'lavfi', '-i', 'color=red:s=100x100,format=rgb24', '-frames:v', '1']);
  await f.create('song', 'wav', ['-f', 'lavfi', '-i', 'sine=220:d=8:r=48000']);
  const fps = 30;
  const tracks = [
    { id: 'words', kind: 'title', name: 'Titles', clips: [{ id: 'b1', start: 1, in: 0, out: 2, text: 'Hello <you> & "me"\nمرحبا', appearance: { color: '#ff8000', layout: { x: 50, y: 20, scale: 100 } } }] },
    { id: 'above', kind: 'video', name: 'Above', clips: [clip('a1', 'uneven', 0.5, 2, { start: 0.5, transform: { x: 0.25, y: -0.1, scale: 0.5, angle: 10, opacity: 0.8 } }), clip('a2', 'still', 0, 0.5, { start: 4.5 })] },
    { id: 'main', kind: 'video', name: 'Main', clips: [clip('c1', 'counted', 1, 2.5), clip('c2', 'counted', 3.1, 4.6, { volume: 0.5 }), clip('c3', 'counted', 0.5, 2.5, { speed: 2 }), clip('c4', 'counted', 4.417, 5.417)] },
    { id: 'music', kind: 'audio', name: 'Music', volume: 0.5, clips: [clip('d1', 'song', 1, 7, { start: 0.2 })] }
  ];
  const project = { name: 'Test & <film>', canvas: { mode: 'custom', width: 64, height: 48 }, tracks, transitions: [{ from: 'c1', to: 'c2', kind: 'dissolve', duration: 0.4 }], captions: [], markers: [{ time: 2, name: 'Second & part' }, { time: 1.5, beat: true }] };
  const [film] = await f.exports([{ ...project, fps, format: 'prores', flavor: 'hq', ending: 'mov' }]);
  const folder = path.dirname(film);
  const make = async (format, more = {}) => {
    const destination = path.join(folder, `${format} folder`);
    await writeHandover({ project, assets: f.assets, format, fps, media: false, destination, advance() {}, ...more });
    return destination;
  };
  // Which picture of the source stands at the start of c2 (after the dissolve), c3 and c4 in the finished video.
  const grays = async (file) => encode(['-i', file, '-vf', 'scale=1:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1']);
  const [source, shown] = [await grays(f.assets.get('counted').file), await grays(film)];
  const pictureAt = (frame, near) => { let best; for (let by = -2; by <= 2; by++) { const off = Math.abs(source[near + by] - shown[frame]); if (!best || off < best.off) best = { off, picture: near + by }; } assert.ok(best.off <= 2, `${best.off}`); return best.picture; };

  const xml = read(await fs.readFile(path.join(await make('fcpxml'), 'Timeline.fcpxml'), 'utf8'));
  assert.equal(child(xml, 'fcpxml').values.version, '1.9');
  const spine = child(all(xml, 'sequence')[0], 'spine');
  const story = spine.inside.filter(({ name }) => name === 'asset-clip');
  assert.deepEqual(story.map(({ values }) => [Math.round(time(values.offset) * fps), Math.round(time(values.duration) * fps)]), [[0, 45], [45, 45], [90, 30], [120, 30]]);
  const starts = story.map(({ values, inside }) => time(values.start) * (inside.some(({ name }) => name === 'timeMap') ? 2 : 1) * ntsc);
  const wanted = [1, 3.1, 0.5, 4.417].map((moment) => Math.ceil(moment * ntsc - 0.001));
  starts.forEach((value, index) => assert.ok(Math.abs(value - wanted[index]) < 0.01, `clip ${index + 1}: ${value} instead of ${wanted[index]}`));
  // The finished video shows the same pictures.
  assert.equal(pictureAt(0, wanted[0]), wanted[0]);
  // At twice the speed one picture of the timeline stands for four of the file.
  assert.ok(pictureAt(90, wanted[2] + 1) - wanted[2] < 4);
  assert.equal(pictureAt(120, wanted[3]), wanted[3]);
  const [cross] = spine.inside.filter(({ name }) => name === 'transition');
  assert.deepEqual([time(cross.values.offset) * fps, time(cross.values.duration) * fps].map(Math.round), [39, 12]);
  const formats = all(xml, 'format').map(({ values }) => values.frameDuration);
  assert.ok(formats.includes('1/30s') && formats.includes('1001/60000s'));
  // What hangs on the storyline starts at its moment, counted in the time of the clip that carries it.
  const place = (carrier, one) => Math.round((time(carrier.values.offset) + time(one.values.offset) - time(carrier.values.start)) * fps);
  const hung = Object.fromEntries(story.flatMap((carrier) => carrier.inside.filter(({ values }) => values.lane).map((one) => [one.values.name, { at: place(carrier, one), one }])));
  assert.deepEqual(['uneven.mp4', 'still.png', 'song.wav'].map((name) => hung[name].at), [15, 135, 6]);
  assert.deepEqual(['uneven.mp4', 'still.png', 'song.wav'].map((name) => Number(hung[name].one.values.lane)), [1, 1, -1]);
  assert.ok(Math.abs(time(hung['uneven.mp4'].one.values.start) - 0.5) < 0.00001);
  const transform = child(hung['uneven.mp4'].one, 'adjust-transform').values;
  assert.deepEqual([transform.position, transform.scale, transform.rotation], ['33.3333 10', '0.5 0.5', '-10']);
  assert.equal(child(hung['song.wav'].one, 'adjust-volume').values.amount, '-6.02dB');
  const title = all(xml, 'title')[0];
  assert.equal(all(title, 'text')[0].inside[0].text, 'Hello <you> & "me"\nمرحبا');
  assert.equal(all(xml, 'marker')[0].values.value, 'Second & part');
  assert.ok(all(xml, 'media-rep').some(({ values }) => fileURLToPath(values.src).toLowerCase() === f.assets.get('counted').file.toLowerCase()));

  const old = read(await fs.readFile(path.join(await make('xmeml'), 'Timeline.xml'), 'utf8'));
  const [pictures, sounds] = ['video', 'audio'].map((name) => child(all(old, 'media')[0], name).inside.filter((one) => one.name === 'track'));
  assert.equal(pictures.length, 3);
  assert.equal(sounds.length, 3, 'two sides of the video and one of the song');
  const items = pictures[0].inside.filter(({ name }) => name === 'clipitem');
  assert.deepEqual(items.map((one) => [number(one, 'start'), number(one, 'end')]), [[0, -1], [-1, 90], [90, 120], [120, 150]]);
  const inside = (one) => { const rate = child(one, 'rate'); const value = child(rate, 'ntsc').text === 'TRUE' ? number(rate, 'timebase') * 1000 / 1001 : number(rate, 'timebase'); return number(one, 'in') / value; };
  // The second clip starts with its half of the dissolve.
  [0, 0.2, 0, 0].forEach((lead, index) => { const picture = (inside(items[index]) + lead) * (index === 2 ? 2 : 1) * ntsc; assert.ok(Math.abs(picture - wanted[index]) < 1, `clip ${index + 1}: ${picture} instead of ${wanted[index]}`); });
  assert.ok(items.every((one) => number(one, 'out') > number(one, 'in')));
  assert.equal(number(pictures[0].inside.find(({ name }) => name === 'transitionitem'), 'start'), 39);
  assert.ok(all(items[2], 'parameter').some((one) => child(one, 'parameterid').text === 'speed' && number(one, 'value') === 200));

  const lines = (await fs.readFile(path.join(await make('edl'), 'Timeline.edl'), 'utf8')).split('\r\n').filter((line) => /^\d{3} /.test(line)).map((line) => line.split(/\s+/));
  assert.deepEqual(lines[0], ['001', 'AX', 'AA/V', 'C', '00:00:01:00', '00:00:02:09', '01:00:00:00', '01:00:01:09']);
  assert.deepEqual(lines[2], ['002', 'AX', 'AA/V', 'D', '012', '00:00:02:27', '00:00:04:18', '01:00:01:09', '01:00:03:00']);
  assert.deepEqual(lines[3].slice(4), ['00:00:00:15', '00:00:02:15', '01:00:03:00', '01:00:04:00']);

  // With the media, the timeline points to the copies, and they are the same files.
  const beside = path.join(folder, 'with media');
  await make('fcpxml', { media: true, destination: beside });
  assert.deepEqual((await fs.readdir(path.join(beside, 'Media'))).sort(), ['counted.mp4', 'song.wav', 'still.png', 'uneven.mp4']);
  const linked = all(read(await fs.readFile(path.join(beside, 'Timeline.fcpxml'), 'utf8')), 'media-rep').map(({ values }) => fileURLToPath(values.src));
  for (const file of linked) assert.equal(path.dirname(file).toLowerCase(), path.join(beside, 'Media').toLowerCase());
  assert.ok((await fs.readFile(path.join(beside, 'Media', 'song.wav'))).equals(await fs.readFile(f.assets.get('song').file)));
  assert.match(await fs.readFile(path.join(beside, 'Read me first.txt'), 'utf8'), /What does not come along\r\n- .*title/);

  // Stopping in the middle, and a drive without room, leave nothing behind.
  const before = (await fs.readdir(folder)).sort();
  const stop = new AbortController();
  await assert.rejects(make('fcpxml', { media: true, destination: path.join(folder, 'stopped'), signal: stop.signal, advance: () => stop.abort() }), /cancelled/);
  await assert.rejects(make('edl', { media: true, destination: path.join(folder, 'full'), roomCheck: async () => { throw new Error('No room.'); } }), /No room/);
  await assert.rejects(make('edl', { destination: beside }), /already/);
  assert.deepEqual((await fs.readdir(folder)).sort(), before);
});

test('rates, time codes and what is missing', () => {
  assert.deepEqual([rateOf(59.94).over, rateOf(23.976).base, rateOf(30).under, rateOf(29.61).steady], [60000, 24, 1, false]);
  assert.equal(framesOf('01:00:00:00', rateOf(25)), 90000);
  assert.equal(framesOf('00:01:00;02', rateOf(29.97)), 1800);
  assert.equal(framesOf('00:10:00;00', rateOf(29.97)), 17982);
  const film = { kind: 'video', hasAudio: false, duration: 5 };
  const project = { tracks: [{ id: 'fx', kind: 'filter', clips: [{ id: 'f1', start: 0, in: 0, out: 1 }] }, { id: 'main', kind: 'video', clips: [clip('c1', 'film', 0, 2, { mask: {}, grade: {}, transform: { left: 0.1 } })] }], transitions: [], captions: [] };
  const lost = lostParts(project, new Map([['film', film]]), 'fcpxml').join('\n');
  for (const words of ['1 filter or effect', 'the colors of 1 clip', 'the masks of 1 clip', 'the crop of 1 clip']) assert.ok(lost.includes(words), lost);
  assert.deepEqual(lostParts({ ...project, tracks: [{ ...project.tracks[1], clips: [clip('c1', 'film', 0, 2)] }] }, new Map([['film', film]]), 'edl'), []);
});
