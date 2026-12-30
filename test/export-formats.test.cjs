const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { encode, fixtures, probe } = require('../scripts/test-fixtures.cjs');
const { sizePlan } = require('../src/renderer/file-size.js');
const { timeCode } = require('../src/renderer/review-copy.js');
const { soundPartOf } = require('../src/renderer/sound-rows.js');
const { captionSets, languageOf } = require('../src/main/caption-files.cjs');

const main = (clips) => [{ id: 'main', kind: 'video', clips }];
const clip = (id, inPoint, out, more) => ({ id, assetId: id, in: inPoint, out, volume: 1, ...more });
const pixels = (file, at, format = 'rgb24', more = []) => encode([...more, '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=flags=accurate_rnd+full_chroma_int+full_chroma_inp+bicubic', '-f', 'rawvideo', '-pix_fmt', format, 'pipe:1']);
const picture = async (file) => (await probe(file)).streams.find(({ codec_type: type }) => type === 'video');
const off = (a, b) => { assert.equal(a.length, b.length); let sum = 0; let most = 0; for (let index = 0; index < a.length; index++) { const by = Math.abs(a[index] - b[index]); sum += by; most = Math.max(most, by); } return { mean: sum / a.length, most }; };
const samples = async (file) => { const data = await encode(['-i', file, '-f', 'f32le', '-ac', '2', '-ar', '48000', 'pipe:1']); return new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)); };
const loud = (values) => 10 * Math.log10(values.reduce((sum, value) => sum + value * value, 0) / values.length + 1e-20);

test('the plan for a file size', () => {
  const canvas = [1080, 1920];
  const roomy = sizePlan({ canvas, size: 'source', fps: 60, seconds: 20, limit: 50 });
  assert.deepEqual([roomy.width, roomy.height, roomy.lowered, roomy.tight], [1080, 1920, false, false]);
  const small = sizePlan({ canvas, size: 'source', fps: 60, seconds: 60, limit: 16 });
  assert.ok(small.lowered && small.width < 1080 && small.width >= 540 && !small.tight, JSON.stringify(small));
  for (const plan of [roomy, small]) assert.ok((plan.bitrate + plan.audio) / 8 * (plan === roomy ? 20 : 60) <= (plan === roomy ? 50e6 : 16e6));
  assert.equal(sizePlan({ canvas, size: 'source', fps: 60, seconds: 7200, limit: 10 }).possible, false);
  assert.equal(timeCode(3 * 3600 * 25 + 61 * 25 + 7, 25), '03:01:01:07');
});

test('professional files keep the picture, its colors and its length', async (t) => {
  const f = await fixtures(t);
  await f.create('film', 'mp4', ['-f', 'lavfi', '-i', 'gradients=s=320x240:r=30:d=2:c0=0x2050d0:c1=0xf0c020:c2=0x20c060:nb_colors=3:speed=0.02:seed=7', '-f', 'lavfi', '-i', 'sine=440:d=2:r=48000', '-c:v', 'libx264', '-crf', '8', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac']);
  const common = { canvas: { mode: 'custom', width: 320, height: 240 }, fps: 30, tracks: main([clip('film', 0, 2)]), range: { from: 0.5, to: 1.5 }, ending: 'mov' };
  const kinds = [['prores', 'proxy'], ['prores', 'lt'], ['prores', '422'], ['prores', 'hq'], ['prores', '4444'], ['dnxhr', 'lb'], ['dnxhr', 'sq'], ['dnxhr', 'hq']];
  const files = await f.exports([{ ...common, still: true, time: 0.5 }, ...kinds.map(([format, flavor]) => ({ ...common, format, flavor }))]);
  const still = await pixels(files[0], 0);
  const names = { proxy: 'Proxy', lt: 'LT', 422: 'Standard', hq: 'HQ', 4444: '4444' };
  for (const [index, [format, flavor]] of kinds.entries()) {
    const file = files[index + 1];
    const { streams } = await probe(file);
    const video = streams.find(({ codec_type: type }) => type === 'video');
    const sound = streams.find(({ codec_type: type }) => type === 'audio');
    assert.equal(video.codec_name, format === 'prores' ? 'prores' : 'dnxhd');
    assert.equal(video.profile, format === 'prores' ? names[flavor] : `DNXHR ${flavor.toUpperCase()}`);
    assert.deepEqual([video.color_space, video.color_primaries, video.color_transfer], ['bt709', 'bt709', 'bt709'], flavor);
    assert.equal(Number(video.nb_frames), 30);
    assert.deepEqual([sound.codec_name, sound.sample_rate, sound.bits_per_raw_sample], ['pcm_s24le', '48000', '24']);
    assert.ok(Math.abs(Number(sound.duration) - 1) < 0.0001);
    // The finest steps are as good as the preview. The small ones are for working only.
    const { mean, most } = off(await pixels(file, 0), still);
    t.diagnostic(`${format} ${flavor}: ${mean.toFixed(2)} on average, ${most} at most`);
    // Proxy, LT and LB save room and are a little coarser. DNxHR has 8 bits, so its steps are a little coarser.
    if (format === 'prores' && ['422', 'hq', '4444'].includes(flavor)) assert.ok(most <= 3, `${flavor}: ${most}`);
    else assert.ok(mean < 1 && most <= 8, `${flavor}: ${mean} ${most}`);
  }
});

test('see-through files are clear where nothing is', async (t) => {
  const f = await fixtures(t);
  await f.create('red', 'png', ['-f', 'lavfi', '-i', 'color=0xd03020:s=320x240,format=rgb24', '-frames:v', '1']);
  await f.create('tone', 'wav', ['-f', 'lavfi', '-i', 'sine=440:d=1:r=48000']);
  const tracks = [{ id: 'above', kind: 'video', clips: [clip('red', 0, 1, { start: 0, transform: { x: 0, y: 0, scale: 0.5, opacity: 0.5 } })] }, ...main([]), { id: 'sound', kind: 'audio', clips: [clip('tone', 0, 1, { start: 0 })] }];
  const common = { canvas: { mode: 'custom', width: 320, height: 240 }, fps: 25, tracks, format: 'clear', captions: [] };
  const [mov, webm, folder] = await f.exports([{ ...common, flavor: 'prores', ending: 'mov' }, { ...common, flavor: 'webm', ending: 'webm' }, { ...common, flavor: 'png', ending: 'folder' }]);
  assert.match((await picture(mov)).pix_fmt, /^yuva444p1[02]le$/);
  assert.equal((await picture(mov)).profile, '4444');
  assert.equal((await picture(webm)).tags.alpha_mode, '1');
  const inside = (await fs.readdir(folder)).sort();
  assert.equal(inside.length, 26);
  assert.deepEqual([inside[0], inside.at(-2), inside.at(-1)], ['Picture 00001.png', 'Picture 00025.png', 'Sound.wav']);
  for (const [file, more] of [[mov], [webm, ['-c:v', 'libvpx-vp9']], [path.join(folder, inside[0])]]) {
    const data = await pixels(file, 0, 'rgba', more);
    const at = (x, y) => [...data.subarray((y * 320 + x) * 4, (y * 320 + x) * 4 + 4)];
    assert.equal(at(5, 5)[3], 0);
    const [r, g, b, a] = at(160, 120);
    assert.ok(Math.abs(a - 128) <= 2 && Math.abs(r - 0xd0) <= 4 && Math.abs(g - 0x30) <= 4 && Math.abs(b - 0x20) <= 4, `${path.basename(file)} ${[r, g, b, a]}`);
  }
});

test('a file is never larger than its limit and uses its room', async (t) => {
  const f = await fixtures(t);
  await f.create('busy', 'mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=8,noise=alls=40:allf=t', '-f', 'lavfi', '-i', 'anoisesrc=d=8:a=0.2', '-c:v', 'libx264', '-crf', '20', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p']);
  await f.create('calm', 'png', ['-f', 'lavfi', '-i', 'color=0x3060a0:s=640x360,format=rgb24', '-frames:v', '1']);
  const common = { canvas: { mode: 'custom', width: 640, height: 360 }, fps: 30 };
  const jobs = [['busy', 8, 1], ['calm', 8, 1], ['busy', 0.4, 0.2], ['busy', 8, 0.3]];
  const files = await f.exports(jobs.map(([id, length, limit]) => ({ ...common, limit, tracks: main([clip(id, 0, length)]) })));
  for (const [index, [id, length, limit]] of jobs.entries()) {
    const { size } = await fs.stat(files[index]);
    const video = await picture(files[index]);
    t.diagnostic(`${id}, ${length} s, ${limit} MB: ${(size / limit / 1e4).toFixed(1)}% at ${video.width} × ${video.height}`);
    assert.ok(size <= limit * 1e6, `${id} ${size}`);
    if (id === 'busy') assert.ok(size > limit * 0.85e6, `${id} ${length} uses only ${size}`);
    assert.equal(Number(video.nb_frames), Math.round(length * 30));
  }
  // Only the last one has to become smaller.
  assert.deepEqual(await Promise.all(files.map(async (file) => (await picture(file)).height < 360)), [false, false, false, true]);
});

test('voice, music and effects together are the finished sound', async (t) => {
  const f = await fixtures(t);
  await f.create('film', 'mp4', ['-f', 'lavfi', '-i', 'color=blue:s=160x96:r=30:d=3', '-f', 'lavfi', '-i', 'anoisesrc=d=3:a=0.5:c=pink:r=48000', '-c:v', 'libx264', '-c:a', 'aac']);
  await f.create('song', 'wav', ['-f', 'lavfi', '-i', 'sine=220:d=3:r=48000,volume=5']);
  await f.create('hit', 'wav', ['-f', 'lavfi', '-i', 'sine=900:d=0.5:r=48000,volume=7']);
  const row = (id, clips, more) => ({ id, kind: 'audio', name: id, clips, ...more });
  const project = { fps: 30, tracks: [...main([clip('film', 0, 3)]), row('Music', [clip('song', 0, 3, { start: 0 })]), row('Row', [clip('hit', 0, 0.5, { start: 1.2 })], { soundPart: 'effects' })],
    loudnessTarget: -14, range: { from: 0.5, to: 2.5 } };
  const [whole, folder] = await f.exports([{ ...project, format: 'wav' }, { ...project, format: 'parts', ending: 'folder' }]);
  assert.deepEqual((await fs.readdir(folder)).sort(), ['Effects.wav', 'Music.wav', 'Voice.wav']);
  const parts = await Promise.all(['Voice', 'Music', 'Effects'].map((name) => samples(path.join(folder, `${name}.wav`))));
  const finished = await samples(whole);
  for (const part of parts) { assert.equal(part.length, 2 * 48000 * 2); assert.ok(loud(part) > -60); }
  const { streams: [sound] } = await probe(path.join(folder, 'Music.wav'));
  assert.deepEqual([sound.codec_name, sound.sample_rate, sound.channels], ['pcm_s24le', '48000', 2]);
  const rest = finished.map((value, index) => value - parts[0][index] - parts[1][index] - parts[2][index]);
  t.diagnostic(`what is left: ${(loud(rest) - loud(finished)).toFixed(1)} dB under the sound`);
  assert.ok(loud(rest) - loud(finished) < -60, `${loud(rest)} against ${loud(finished)}`);
  assert.equal(soundPartOf(project.tracks[0], f.assets), 'voice');
  assert.equal(soundPartOf({ ...project.tracks[2], soundPart: undefined, name: 'Row' }, f.assets), 'effects');
});

test('captions come back word for word from a track and from files', async (t) => {
  const f = await fixtures(t);
  await f.create('film', 'mp4', ['-f', 'lavfi', '-i', 'color=blue:s=160x96:r=30:d=4', '-c:v', 'libx264']);
  const captions = [{ id: 'c1', start: 0.2, end: 1.4, text: 'This is the first line\nand a second & a third', second: 'هذا هو السطر الأول' }, { id: 'c2', start: 1.6, end: 3.2, text: 'You see <it> here', second: 'أنت تراه هنا' }];
  const common = { fps: 30, tracks: main([clip('film', 0, 4)]), captions, captionLanguage: 'auto', captionSecond: 'ar', range: { from: 1, to: 4 } };
  const [track, mov, beside, limited] = await f.exports([{ ...common, captionMode: 'track' }, { ...common, captionMode: 'track', format: 'prores', ending: 'mov' }, { ...common, captionMode: 'files' }, { ...common, captionMode: 'track', limit: 1 }]);
  const wordsOf = async (file, index) => (await encode(['-i', file, '-map', `0:s:${index}`, '-f', 'srt', 'pipe:1'])).toString('utf8').replace(/\r/g, '').trim().split('\n\n').map((cue) => cue.split('\n').slice(1));
  for (const file of [track, mov, limited]) {
    const tracks = (await probe(file)).streams.filter(({ codec_type: type }) => type === 'subtitle');
    assert.deepEqual(tracks.map(({ codec_name: name, tags }) => [name, tags.language]), [['mov_text', 'eng'], ['mov_text', 'ara']]);
    assert.deepEqual(await wordsOf(file, 0), [['00:00:00,000 --> 00:00:00,400', ...captions[0].text.split('\n')], ['00:00:00,600 --> 00:00:02,200', captions[1].text]]);
    assert.deepEqual((await wordsOf(file, 1)).map((lines) => lines.slice(1).join('\n')), captions.map(({ second }) => second));
  }
  assert.equal((await picture(track)).color_space, 'bt709');
  const stem = beside.slice(0, -4);
  for (const [code, key] of [['en', 'text'], ['ar', 'second']]) {
    const [srt, vtt] = await Promise.all(['srt', 'vtt'].map((ending) => fs.readFile(`${stem}.${code}.${ending}`, 'utf8')));
    assert.ok(srt.includes(captions[1][key]) && srt.includes('00:00:00,600 --> 00:00:02,200'));
    assert.ok(vtt.startsWith('WEBVTT\n\n1\n00:00:00.000 --> 00:00:00.400\n') && vtt.includes(captions[1][key].replace('<', '&lt;')));
  }
  assert.equal(languageOf('Das ist nicht der Weg, und ich sehe ein Haus'), 'de');
  assert.deepEqual(captionSets({ captions: [{ ...captions[0], off: true }] }, { from: 0, length: 4 }), []);
});

test('a review copy has its words over the picture', async (t) => {
  const f = await fixtures(t);
  await f.create('gray', 'png', ['-f', 'lavfi', '-i', 'color=0x808080:s=360x640,format=rgb24', '-frames:v', '1']);
  const common = { canvas: { mode: 'custom', width: 360, height: 640 }, fps: 30, tracks: main([clip('gray', 0, 1)]) };
  const [plain, review] = await f.exports([common, { ...common, format: 'review', review: { name: 'My film', date: '30 December 2026', text: 'مسودة' } }]);
  const [a, b, later] = [await pixels(plain, 0.5, 'gray'), await pixels(review, 0.5, 'gray'), await pixels(review, 0.7, 'gray')];
  const changed = (one, two, top, until) => { let count = 0; for (let index = top * 360; index < until * 360; index++) if (Math.abs(one[index] - two[index]) > 30) count++; return count; };
  assert.ok(changed(a, b, 0, 60) > 1000 && changed(a, b, 580, 640) > 1000);
  assert.equal(changed(a, b, 100, 540), 0);
  // The time code runs, the rest stands.
  assert.ok(changed(b, later, 580, 640) > 20);
  assert.equal(changed(b, later, 0, 60), 0);
});
