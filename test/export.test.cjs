const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { test } = require('node:test');
const { encode, fixtures, probe } = require('../scripts/test-fixtures.cjs');
const { makePreview, measure } = require('../src/main/media.cjs');
const { logColor } = require('../src/renderer/camera-logs.js');
const { exportBytes, exportSize, gifShape } = require('../src/renderer/project-model.js');

const main = (clips) => [{ id: 'main', kind: 'video', clips }];
const clip = (id, inPoint, out) => ({ id, assetId: id, in: inPoint, out, volume: 1 });
const raw = (file, at, format = 'rgb24', filter = 'null') => encode(['-ss', String(at), '-i', file, '-frames:v', '1', '-vf', filter, '-f', 'rawvideo', '-pix_fmt', format, 'pipe:1']);
// How far the colors of a picture are from gray.
const colorful = (data) => { let sum = 0; for (let index = 0; index < data.length; index += 3) sum += Math.max(...data.subarray(index, index + 3)) - Math.min(...data.subarray(index, index + 3)); return sum / (data.length / 3); };
const level = async (file, from, length) => { const data = await encode(['-ss', String(from), '-t', String(length), '-i', file, '-map', '0:a:0', '-ac', '1', '-f', 's16le', 'pipe:1']);
  let sum = 0; for (let index = 0; index + 1 < data.length; index += 2) sum += (data.readInt16LE(index) / 32768) ** 2; return Math.sqrt(sum / (data.length / 2)); };

test('sizes and estimates of an export', () => {
  assert.deepEqual(exportSize([1080, 1920], '2160'), [2160, 3840]);
  assert.deepEqual(exportSize([1920, 1080], '2160'), [3840, 2160]);
  assert.deepEqual(exportSize([1080, 1920], '1080'), [1080, 1920]);
  assert.deepEqual(exportSize([1080, 1350], 'source'), [1080, 1350]);
  const video = { width: 1080, height: 1920, fps: 30, quality: 'high', seconds: 60 };
  assert.ok(exportBytes({ ...video, format: 'hevc' }) < exportBytes({ ...video, format: 'mp4' }));
  assert.equal(exportBytes({ format: 'mp3', seconds: 60 }), 2400000);
});

test('an HDR clip keeps its colors in light copies and exports', async (t) => {
  const f = await fixtures(t);
  const patches = 'color=0x2255cc:s=80x96:r=24:d=1[a];color=0xcc7733:s=80x96:r=24:d=1[b];[a][b]hstack,format=gbrpf32le';
  await f.create('plain', 'mp4', ['-f', 'lavfi', '-i', patches, '-vf', 'zscale=m=bt709:r=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '10',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']);
  await f.create('hdr', 'mp4', ['-f', 'lavfi', '-i', patches,
    '-vf', 'zscale=tin=bt709:pin=bt709:min=gbr:t=linear:p=bt2020:m=gbr:npl=203,zscale=tin=linear:pin=bt2020:min=gbr:t=arib-std-b67:p=bt2020:m=bt2020nc:r=tv:npl=203,format=yuv420p10le',
    '-c:v', 'libx265', '-x265-params', 'log-level=error:crf=10', '-tag:v', 'hvc1', '-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc']);
  assert.equal(f.assets.get('hdr').hdr, 'hlg');
  assert.equal(f.assets.get('plain').hdr, undefined);
  const projects = ['plain', 'hdr'].map((id) => ({ tracks: main([clip(id, 0, 1)]) }));
  const [plain, hdr] = await f.exports(projects);
  const [before, after, untouched] = await Promise.all([raw(plain, 0.5), raw(hdr, 0.5), raw(f.assets.get('hdr').file, 0.5)]);
  assert.ok(colorful(after) > colorful(before) * 0.75, `${colorful(after)} of ${colorful(before)}`);
  assert.ok(colorful(after) > colorful(untouched) * 1.2, `${colorful(after)} against ${colorful(untouched)}`);
  // The light copy for the preview and the cover have the same colors as the export.
  await makePreview(f.assets.get('hdr'));
  const copy = await raw(f.assets.get('hdr').proxy, 0.5);
  assert.ok(Math.abs(colorful(copy) - colorful(after)) < 8, `${colorful(copy)} against ${colorful(after)}`);
  const video = (await probe(f.assets.get('hdr').proxy)).streams.find(({ codec_type }) => codec_type === 'video');
  assert.deepEqual([video.pix_fmt, video.color_transfer, video.color_space], ['yuv420p', 'bt709', 'bt709']);
  // The left half is still blue and the right half still orange.
  assert.ok(after[(48 * 160 + 40) * 3 + 2] > after[(48 * 160 + 40) * 3] + 60);
  assert.ok(after[(48 * 160 + 120) * 3] > after[(48 * 160 + 120) * 3 + 2] + 60);
});

test('log footage gets normal colors in the picture and where a picture is measured', async (t) => {
  const f = await fixtures(t);
  // 24 fields of 40 by 40 points, each with its own color.
  const color = (column, row) => [40 + 36 * column, 50 + 45 * row, 60 + 30 * ((column + 2 * row) % 6)];
  await f.create('fields', 'png', ['-f', 'lavfi', '-i', "nullsrc=s=240x160:r=24:d=1,format=gbrp,geq=r='40+36*floor(X/40)':g='50+45*floor(Y/40)':b='60+30*mod(floor(X/40)+2*floor(Y/40),6)'", '-frames:v', '1', '-pix_fmt', 'rgb24']);
  // The right half lies on a row of its own and comes from another camera.
  const above = { ...clip('fields', 0, 1), id: 'above', start: 0, grade: { log: 'apple' }, transform: { x: 0.25, y: 0, scale: 1, angle: 0, opacity: 1, left: 0.5 } };
  const [still] = await f.exports([{ still: true, time: 0.5, canvas: { mode: 'custom', width: 240, height: 160 }, tracks: [{ id: 'above', kind: 'video', clips: [above] }, ...main([{ ...clip('fields', 0, 1), grade: { log: 'slog3' } }])] }]);
  const seen = await encode(['-i', still, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
  for (let row = 0; row < 4; row++) for (let column = 0; column < 6; column++) {
    const at = ((row * 40 + 20) * 240 + column * 40 + 20) * 3;
    const wanted = logColor(column < 3 ? 'slog3' : 'apple')(color(column, row).map((value) => value / 255)).map((value) => Math.round(value * 255));
    assert.ok(wanted.every((value, index) => Math.abs(value - seen[at + index]) <= 3), `field ${column} ${row}: ${[...seen.subarray(at, at + 3)]} and not ${wanted}`);
  }
  // “Auto” judges the light by the normal picture, not by the flat one.
  const light = (change) => { let sum = 0; for (let field = 0; field < 24; field++) { const [r, g, b] = change(color(field % 6, Math.floor(field / 6)).map((value) => value / 255)); sum += 0.213 * r + 0.715 * g + 0.072 * b; } return sum / 24; };
  const file = f.assets.get('fields');
  assert.ok(Math.abs((await measure(file, 0)).mid - light((point) => point)) < 0.01);
  assert.ok(Math.abs((await measure(file, 0, 'slog3')).mid - light(logColor('slog3'))) < 0.02, `${(await measure(file, 0, 'slog3')).mid} and not ${light(logColor('slog3'))}`);
});

test('fine 4K detail survives an export in 4K', async (t) => {
  const f = await fixtures(t);
  await f.create('fine', 'mp4', ['-f', 'lavfi', '-i', "nullsrc=s=3840x2160:r=24:d=0.25,format=gray,geq=lum='if(mod(X,4)-1.5,if(lt(mod(X,4),2),225,30),225)'", '-vf', 'format=yuv420p',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '8', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']);
  const [movie] = await f.exports([{ canvas: { mode: 'custom', width: 1920, height: 1080 }, size: '2160', tracks: main([clip('fine', 0, 0.25)]) }]);
  const { streams } = await probe(movie);
  assert.deepEqual([streams[0].width, streams[0].height], [3840, 2160]);
  const row = await raw(movie, 0.1, 'gray', 'crop=400:2:1720:1080');
  const difference = Array.from({ length: 398 }, (_, index) => Math.abs(row[index] - row[index + 2])).reduce((sum, value) => sum + value, 0) / 398;
  assert.ok(difference > 120, `lines differ by ${difference}`);
});

test('a part of the timeline has its own length, picture and sound', async (t) => {
  const f = await fixtures(t);
  // Red and silent for a second, then green with a tone, then blue and silent again.
  await f.create('parts', 'mp4', ['-f', 'lavfi', '-i', 'color=red:s=160x96:r=24:d=1[a];color=lime:s=160x96:r=24:d=1[b];color=blue:s=160x96:r=24:d=1[c];[a][b][c]concat=n=3',
    '-f', 'lavfi', '-i', "aevalsrc='if(between(t,1,2),0.3*sin(2*PI*440*t),0)':s=48000:d=3", '-c:v', 'libx264', '-crf', '10', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest']);
  const project = { tracks: main([clip('parts', 0, 3)]) };
  const files = await f.exports([
    { ...project, range: { from: 1, to: 2 } }, { ...project, range: { from: 0.5, to: 1.5 } },
    { ...project, format: 'wav', range: { from: 1, to: 2 } }, { ...project, format: 'mp3' }, { ...project, format: 'wav', loudnessTarget: -14, range: { from: 1, to: 2 } }
  ]);
  const seen = await Promise.all(files.map((file) => probe(file)));
  assert.deepEqual(seen.map(({ format }) => Math.round(Number(format.duration) * 20) / 20).map((length) => Math.round(length)), [1, 1, 1, 3, 1]);
  assert.equal(Number(seen[0].streams.find(({ codec_type }) => codec_type === 'video').nb_frames), 24);
  assert.deepEqual(seen.slice(2).map(({ streams }) => streams.map(({ codec_name }) => codec_name).join()), ['pcm_s24le', 'mp3', 'pcm_s24le']);
  const [first, last, early] = await Promise.all([raw(files[0], 0), raw(files[0], 0.95), raw(files[1], 0.1)]);
  assert.ok(first[1] > 200 && first[0] < 60 && last[1] > 200 && last[2] < 60 && early[0] > 200);
  // The tone starts at once in the first part, and after half a second in the second.
  assert.ok(await level(files[0], 0.05, 0.4) > 0.1);
  const [quiet, loud] = [await level(files[1], 0, 0.45), await level(files[1], 0.55, 0.4)];
  assert.ok(quiet < 0.01 && loud > 0.1, `${quiet} then ${loud}`);
  assert.ok(await level(files[2], 0.05, 0.9) > 0.1 && await level(files[3], 0.1, 0.7) < 0.01 && await level(files[3], 1.2, 0.6) > 0.1);
  assert.ok(await level(files[4], 0.05, 0.9) > await level(files[2], 0.05, 0.9) * 0.6);
});

test('HEVC exports are smaller files that other programs can read', async (t) => {
  const f = await fixtures(t);
  await f.create('moving', 'mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=1', '-c:v', 'libx264', '-crf', '10', '-pix_fmt', 'yuv420p']);
  const project = { canvas: { mode: 'custom', width: 1280, height: 720 }, fps: 30, tracks: main([clip('moving', 0, 1)]) };
  const files = await f.exports([{ ...project, format: 'hevc' }, project]);
  const [video] = (await probe(files[0])).streams;
  assert.deepEqual([video.codec_name, video.codec_tag_string, video.width, Number(video.nb_frames), video.color_space], ['hevc', 'hvc1', 1280, 30, 'bt709']);
  const [small, large] = await Promise.all(files.map(async (file) => (await fs.stat(file)).size));
  assert.ok(small < large, `${small} against ${large}`);
  const [one, other] = await Promise.all(files.map((file) => raw(file, 0.5, 'gray')));
  assert.ok(one.reduce((sum, value, index) => sum + Math.abs(value - other[index]), 0) / one.length < 4);
});

test('a GIF repeats, has no sound, and keeps the colors of the picture', async (t) => {
  assert.deepEqual([gifShape('high', [1080, 1920]), gifShape(undefined, [1080, 1920]), gifShape('small', [160, 96])], [{ size: 720, fps: 20 }, { size: 540, fps: 15 }, { size: 160, fps: 10 }]);
  const f = await fixtures(t);
  await f.create('film', 'mp4', ['-f', 'lavfi', '-i', 'color=0x2255cc:s=320x192:r=24:d=2[a];color=0xcc7733:s=320x192:r=24:d=2[b];[a][b]hstack', '-f', 'lavfi', '-i', 'sine=d=2',
    '-c:v', 'libx264', '-crf', '10', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac']);
  const job = { canvas: { mode: 'custom', width: 640, height: 192 }, size: 320, tracks: main([clip('film', 0, 2)]) };
  const [movie, gif] = await f.exports([{ ...job, fps: 24 }, { ...job, format: 'gif', fps: 15, range: { from: 0.4, to: 1.6 } }]);
  const { streams, format } = await probe(gif);
  const frames = (await encode(['-i', gif, '-f', 'framehash', 'pipe:1'])).toString().split('\n').filter((line) => /^0,/.test(line)).length;
  assert.deepEqual([streams.map(({ codec_name }) => codec_name), streams[0].width, streams[0].height, frames], [['gif'], 320, 96, 18]);
  assert.ok(Math.abs(Number(format.duration) - 1.2) < 0.03, format.duration);
  assert.ok((await fs.readFile(gif)).subarray(0, 900).includes('NETSCAPE2.0'));
  const [before, after] = await Promise.all([raw(movie, 1), raw(gif, 0.6)]);
  for (const x of [80, 240]) for (let part = 0; part < 3; part++) {
    const at = (48 * 320 + x) * 3 + part;
    assert.ok(Math.abs(before[at] - after[at]) <= 8, `${x}: ${before[at]} and ${after[at]}`);
  }
});

// How far two pictures are apart: on average, and the share of points where the difference can be seen.
const apart = (one, other) => { let [sum, seen] = [0, 0]; for (let index = 0; index < one.length; index++) { const gap = Math.abs(one[index] - other[index]); sum += gap; if (gap > 24) seen++; } return [sum / one.length, seen / one.length]; };

test('a compound clip looks and sounds like what is in it', async (t) => {
  const f = await fixtures(t);
  const code = ['-c:v', 'libx264', '-crf', '8', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac'];
  await Promise.all([['one', 'testsrc2', 330], ['two', 'smptebars', 660]].map(([id, picture, tone]) => f.create(id, 'mp4', ['-f', 'lavfi', '-i', `${picture}=s=640x360:r=30:d=3`, '-f', 'lavfi', '-i', `sine=f=${tone}:d=3`, ...code])));
  const shared = { canvas: { mode: 'custom', width: 640, height: 360 }, fps: 30, transitions: [], captions: [] };
  const row = (id, kind, clips) => ({ id, kind, name: id, clips });
  const title = (id, start) => ({ id, start, in: 0, out: 2, text: 'Compound', preset: 'hook', transform: { x: 0, y: -0.2, scale: 1.4, angle: 0, opacity: 1 } });
  const small = (id, start) => ({ ...clip('two', 0.5, 2.5), id, start, volume: 0.5, transform: { x: 0.25, y: 0.2, scale: 0.4, angle: 12, opacity: 0.8 } });
  const caption = (id, start) => ({ id, start, end: start + 1.5, text: 'A caption here' });
  const tone = (start) => ({ ...clip('two', 0, 2), start, id: 'tone' });
  const film = [clip('one', 0, 2), { ...clip('two', 0.5, 2.5), id: 'later' }];
  const transitions = [{ from: 'one', to: 'later', kind: 'dissolve', duration: 0.8 }];
  // The main clips with everything over them, then pictures alone, then a sound alone.
  const insides = [{ ...shared, transitions, captions: [caption('c1', 1)], tracks: [row('t', 'title', [title('t1', 1)]), row('v', 'video', [small('s1', 1)]), row('main', 'video', film)] },
    { ...shared, captions: [caption('c2', 0.2)], tracks: [row('t', 'title', [title('t2', 0)]), row('v', 'video', [small('s2', 0)]), row('main', 'video', [])] },
    { ...shared, tracks: [row('main', 'video', []), row('a', 'audio', [tone(0)])] }];
  const parts = await f.exports(insides.map((inside, index) => ({ fps: 30, format: [undefined, 'webm', 'wav'][index], inside: { captionStyle: 'clean', captionLayout: {}, ...inside, items: ['one', 'two'] } })));
  const seen = await Promise.all(parts.map(async (file) => (await probe(file)).streams.map(({ codec_name, width, nb_frames, duration }) => [codec_name, ...(width ? [width, nb_frames, duration && Number(duration).toFixed(1)] : [])].join(' ').trim())));
  assert.deepEqual(seen, [['h264 640 120 4.0', 'aac'], ['vp9 640', 'opus'], ['pcm_s24le']]);
  for (const [index, name] of ['whole', 'overlay', 'sound'].entries()) await f.adopt(name, parts[index]);
  assert.deepEqual(['whole', 'overlay', 'sound'].map((name) => f.assets.get(name).duration.toFixed(1)), ['4.0', '2.0', '2.0']);
  const [before, after] = [{ ...clip('one', 0, 1), id: 'before' }, { ...clip('one', 0, 3), id: 'after' }];
  const direct = { ...shared, transitions, captions: [caption('c1', 2), caption('c2', 5.7)],
    tracks: [row('t', 'title', [title('t1', 2), title('t2', 5.5)]), row('v', 'video', [small('s1', 2), small('s2', 5.5)]), row('main', 'video', [before, ...film, after]), row('a', 'audio', [tone(0)])] };
  const through = { ...shared, tracks: [row('v', 'video', [{ ...clip('overlay', 0, 2), start: 5.5 }]), row('main', 'video', [before, clip('whole', 0, 4), after]), row('a', 'audio', [{ ...clip('sound', 0, 2), start: 0 }])] };
  // Few frames, nearly without loss. The dissolve is left out, because it is a little further on in the middle of a longer frame.
  const files = await f.exports([direct, through].flatMap((project) => [{ ...project, fps: 5, part: 8 }, { ...project, format: 'wav' }]));
  await Promise.all([0.4, 1, 2.2, 2.4, 3.6, 4.8, 5.2, 5.6, 6.2, 7.4, 7.8].map(async (time) => {
    const [average, visible] = apart(...await Promise.all([files[0], files[2]].map((file) => raw(file, time - 0.05))));
    assert.ok(average < 3.6 && visible < 0.004, `${time}: ${average.toFixed(2)} on average, ${(visible * 100).toFixed(2)} % can be seen`);
  }));
  // The sound is as loud, and lies at the same moment.
  const [one, other] = await Promise.all([files[1], files[3]].map(async (file) => { const data = await encode(['-i', file, '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-f', 's16le', 'pipe:1']); return new Int16Array(data.buffer, data.byteOffset, data.length >> 1); }));
  const sums = (from, to) => { let [error, first, second] = [0, 0, 0]; for (let at = Math.round(from * 48000); at < to * 48000; at++) { error += (one[at] - other[at]) ** 2; first += one[at] ** 2; second += other[at] ** 2; } return [Math.sqrt(error / first), Math.sqrt(second / first)]; };
  for (const [from, to] of [[0.1, 4.9], [5.1, 5.45], [7.55, 7.9]]) assert.ok(sums(from, to)[0] < 0.05, `sound from ${from}: ${sums(from, to)[0].toFixed(3)}`);
  // A see-through file keeps its times in whole thousandths of a second, so there only the loudness is compared.
  assert.ok(Math.abs(sums(5.6, 7.4)[1] - 1) < 0.02, `${sums(5.6, 7.4)[1]}`);
});
