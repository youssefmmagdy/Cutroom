const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { test } = require('node:test');
const { inspect, run } = require('../src/main/media.cjs');
const { timedWords, whisperDiagnostics } = require('../src/main/captions.cjs');
const { srt } = require('../src/main/subtitles.cjs');
const { normalizeCaptionAppearance, textRuns, textState } = require('../src/renderer/caption-styles.js');
const { audioStems, clipFades, colorAdjustments, evaluate, layerLook, placePicture, pictureGeometry, transformAt, transitionWindows, zoomAt } = require('../src/renderer/project-model.js');

const ffmpeg = path.resolve(__dirname, '../vendor/ffmpeg/ffmpeg.exe');
const width = 160;
const height = 96;
const canvas = { mode: 'custom', width, height };
const encode = (args) => run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
const main = (clips) => ({ id: 'main', kind: 'video', clips });
const clip = (id, inPoint, out) => ({ id, assetId: id, in: inPoint, out, volume: 1 });

async function fixtures(t) {
  const parent = await fs.realpath(os.tmpdir());
  const directory = await fs.mkdtemp(path.join(parent, 'cutroom-test-'));
  t.after(async () => {
    if (path.dirname(directory) === parent && path.basename(directory).startsWith('cutroom-test-')) {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
  const assets = new Map();
  return {
    assets,
    async create(id, extension, args) {
      const file = path.join(directory, `${id}.${extension}`);
      await encode([...args, file]);
      assets.set(id, await inspect(file, null, directory));
    },
    // Exports several projects in one hidden run of the app's drawing engine.
    async exports(jobs) {
      const files = jobs.map((job, index) => path.join(directory, job.still ? `${index}.png` : `${index}.mp4`));
      const [list, answers] = [path.join(directory, 'jobs.json'), path.join(directory, 'answers')];
      await fs.writeFile(list, JSON.stringify(jobs.map((job, index) => ({ canvas, fps: 24, size: 'source', quality: 'high',
        ...job, assets: [...assets], destination: files[index] }))));
      const env = { ...process.env, CUTROOM_TEST: JSON.stringify({ jobs: list, answers }) };
      delete env.ELECTRON_RUN_AS_NODE;
      await promisify(execFile)(require('electron'), [path.join(__dirname, '../scripts/run-exports.cjs'),
        `--user-data-dir=${path.join(directory, 'app')}`], { env, windowsHide: true });
      assert.equal(await fs.readFile(answers, 'utf8'), 'done');
      return files;
    }
  };
}

async function frame(file, at) {
  return encode(['-ss', String(at), '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
}

const pixel = (data, x, y) => [...data.subarray((y * width + x) * 3, (y * width + x) * 3 + 3)];

test('title timing and transition limits follow track edits', () => {
  const left = clip('a', 0, 2);
  const right = clip('b', 1, 3);
  const titles = { id: 't', kind: 'title', clips: [{ id: 'title', start: 3, in: 0, out: 3, text: 'Hello' }] };
  const tracks = [titles, main([left, right])];
  const assets = new Map([['a', { duration: 2.25 }], ['b', { duration: 4 }]]);
  const edit = { from: 'a', to: 'b', kind: 'dissolve', duration: 1 };
  const result = transitionWindows({ tracks, transitions: [edit] }, assets)[0];
  assert.deepEqual([result.start, result.cut, result.end], [1.75, 2, 2.25]);
  assert.equal(evaluate({ tracks }).duration, 6);
  assert.equal(evaluate({ tracks }).titles[0].text, 'Hello');
  assert.equal(evaluate({ tracks: [{ ...titles, hidden: true }, tracks[1]] }).titles.length, 0);
  assert.deepEqual(transitionWindows({ tracks: [main([right, left])], transitions: [edit] }, assets), []);
  assert.deepEqual(clipFades({ in: 0, out: 2, speed: 2, fadeIn: 1, fadeOut: 1 }), { fadeIn: 0.5, fadeOut: 0.5 });
});

test('captions reveal their second line, highlight words and keep plain text in SRT', () => {
  const text = 'مرحبا\nبالعالم';
  const cue = { start: 1, end: 3, text, reveal: 0.5, words: [
    { from: 0, to: 5, start: 0.25, end: 0.75 }, { from: 6, to: text.length, start: 0.75, end: 1.5 }
  ] };
  const look = normalizeCaptionAppearance({ style: 'reel', highlight: true });
  const at = (elapsed) => textRuns(text, textState(cue, look, elapsed));
  assert.deepEqual(at(0.1).map(({ hidden, accent }) => [hidden, accent]), [[false, false], [true, true]]);
  assert.ok(at(0.6).every(({ hidden }) => !hidden));
  assert.equal(at(1).find(({ lit }) => lit).from, 6);
  assert.equal(textState(cue, look, 1).entering, 1);
  const words = normalizeCaptionAppearance({ animation: 'words' });
  assert.equal(textState(cue, words, 0.3).shown, 5);
  assert.equal(textState({ ...cue, reveal: 0 }, words, 1).shown, text.length);
  assert.equal(srt([cue], 3), `\ufeff1\n00:00:01,000 --> 00:00:03,000\n${text}\n`);
});

test('word timings skip silence removed by the speech detector', () => {
  const diagnostics = whisperDiagnostics(() => {});
  diagnostics.read('whisper_vad: vad_segment_info: orig_start: 1.75, orig_end: 6.75, vad_start: 0.00, vad_');
  diagnostics.read('end: 5.00\nwhisper_vad: vad_segment_info: orig_start: 13.00, orig_end: 16.00, vad_start: 5.20, vad_end: 8.20\n');
  const originalTime = diagnostics.timelineClock();
  assert.equal(originalTime(1.25), 3);
  assert.equal(originalTime(5.1), 6.75);
  assert.equal(originalTime(5.2), 13);
  assert.equal(originalTime(6.2), 14);
  const cue = { start: 13, end: 16, text: 'مرحبا بكم' };
  const tokens = [
    { text: ' مرح', offsets: { from: 5200, to: 5500 } },
    { text: 'با', offsets: { from: 5500, to: 5700 } },
    { text: ' بكم', offsets: { from: 6200, to: 6600 } },
    { text: '[_TT_409]', offsets: { from: 8200, to: 8200 } }
  ];
  assert.deepEqual(timedWords(tokens, cue, originalTime), [
    { from: 0, to: 5, start: 0, end: 0.5 }, { from: 6, to: 9, start: 1, end: 1.4 }
  ]);
});

test('MP4 export renders every transition, titles and audio fade levels', async (t) => {
  const media = await fixtures(t);
  for (const [id, color] of [['a', 'red'], ['b', 'blue']]) {
    await media.create(id, 'mp4', ['-f', 'lavfi', '-i', `color=c=${color}:s=${width}x${height}:r=24:d=3`, '-c:v', 'libx264']);
  }
  await media.create('tone', 'wav', ['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=3']);
  const title = { id: 'title', start: 0.5, in: 0, out: 2, text: 'Title',
    appearance: normalizeCaptionAppearance({ layout: { scale: 180, alignment: 5, x: 50, y: 50 } }) };
  const tracks = [main([clip('a', 0.5, 2), clip('b', 0.5, 2)]),
    { id: 'titles', kind: 'title', clips: [title] },
    { id: 'audio', kind: 'audio', clips: [{ ...clip('tone', 0, 3), start: 0, fadeIn: 0.5, fadeOut: 0.5 }] }];
  const kinds = ['dissolve', 'black', 'white', 'slide', 'wipe'];
  const files = await media.exports(kinds.map((kind) => ({ tracks, transitions: [{ from: 'a', to: 'b', kind, duration: 0.5 }] })));
  for (const [index, kind] of kinds.entries()) {
    const file = files[index];
    const start = await frame(file, 1.125);
    const middle = await frame(file, 1.5);
    const end = await frame(file, 1.875);
    assert.ok(pixel(start, 5, 5)[0] > 210);
    assert.ok(pixel(end, 5, 5)[2] > 210);
    const [r, g, b] = pixel(middle, 5, 5);
    if (kind === 'black') assert.ok(Math.max(r, g, b) < 25);
    else if (kind === 'white') assert.ok(Math.min(r, g, b) > 230);
    else if (kind === 'dissolve') assert.ok(r > 90 && b > 90 && g < 25);
    else assert.ok(r > 210 && pixel(middle, 155, 5)[2] > 210, `${kind} shows one shot on each side`);
    if (kind === 'white') continue;
    let lightPixels = 0;
    for (let y = 30; y < 65; y++) {
      for (let x = 50; x < 110; x++) {
        if (pixel(middle, x, y).every((channel) => channel > 145)) lightPixels++;
      }
    }
    assert.ok(lightPixels > 10, 'Title stays visible through the transition');
    const wave = await encode(['-i', file, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'pipe:1']);
    const peak = (time) => {
      const startSample = Math.round(time * 48000);
      return Math.max(...Array.from({ length: 480 }, (_, i) => Math.abs(wave.readFloatLE((startSample + i) * 4))));
    };
    assert.ok(peak(0.01) < peak(1) * 0.12);
    assert.ok(peak(2.97) < peak(1) * 0.12);
  }
});

test('a still animates and uses color settings', async (t) => {
  const media = await fixtures(t);
  await media.create('a', 'png', ['-f', 'lavfi', '-i', `color=c=white:s=${width}x${height}`, '-frames:v', '1']);
  const animated = {
    ...clip('a', 0, 2), color: { brightness: 0.7 },
    keyframes: [{ time: 0, x: -0.25, y: 0, scale: 0.25, opacity: 1 },
      { time: 2, x: 0.25, y: 0, scale: 0.5, opacity: 0.5 }]
  };
  const upper = { id: 'overlay', kind: 'video', clips: [{ ...clip('a', 0, 0.4), id: 'b', start: 0.8, transform: { x: 2, scale: 0.05 } }] };
  const [file] = await media.exports([{ tracks: [upper, main([animated])] }]);
  const early = await frame(file, 0.25);
  const late = await frame(file, 1.75);
  assert.ok(pixel(early, 48, 48)[0] > 135);
  assert.ok(pixel(early, 108, 48)[0] < 15);
  assert.ok(pixel(late, 108, 48)[0] > 65 && pixel(late, 108, 48)[0] < 125);
  assert.ok(pixel(late, 48, 48)[0] < 15);
  assert.equal(transformAt(animated, 1).scale, 0.375);
});

test('a WebM video with transparency shows the picture beneath it', async (t) => {
  const media = await fixtures(t);
  await media.create('a', 'png', ['-f', 'lavfi', '-i', `color=c=blue:s=${width}x${height}`, '-frames:v', '1']);
  await media.create('b', 'webm', ['-f', 'lavfi', '-i', `color=c=red@0:s=${width}x${height}:r=24:d=1,format=rgba,drawbox=x=60:y=30:w=40:h=36:color=yellow@1:t=fill:replace=1`,
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p']);
  const over = { id: 'over', kind: 'video', clips: [{ ...clip('b', 0, 1), start: 0 }] };
  const [file] = await media.exports([{ tracks: [over, main([clip('a', 0, 1)])] }]);
  const picture = await frame(file, 0.5);
  const [r, , b] = pixel(picture, 20, 48);
  assert.ok(r < 40 && b > 200, `the clear part was ${r}, ${b}`);
  const [r2, g2, b2] = pixel(picture, 80, 48);
  assert.ok(r2 > 200 && g2 > 200 && b2 < 60);
});

const layerTrack = (id, kind, clips) => ({ id, kind, clips: clips.map((item, i) => ({ id: `${id}-${i}`, in: 0, intensity: 1, ...item })) });

test('overlapping filter layers stack bottom to top over the clips beneath them', async (t) => {
  const media = await fixtures(t);
  await media.create('a', 'png', ['-f', 'lavfi', '-i', `color=c=0x8a6a50:s=${width}x${height}`, '-frames:v', '1']);
  const picture = { ...clip('a', 0, 2), color: { brightness: 0.95 } };
  const bold = layerTrack('bold', 'filter', [{ start: 0, out: 1, preset: 'bold', intensity: 0.5 }]);
  const spring = layerTrack('spring', 'filter', [{ start: 0, out: 1, preset: 'spring' }]);
  const tracks = [bold, spring, main([picture])];
  const looks = evaluate({ tracks }).visuals.filter(({ track }) => track.kind === 'filter').reverse().map((entry) => layerLook(entry, 0.5).color);
  assert.deepEqual(looks.map(({ warmth }) => warmth), [0.75, 0.2]);
  // Independent reference: the clip's own adjustment, then each filter in track order (bottom first).
  const stages = [colorAdjustments(picture), ...looks];
  const expected = stages.reduce((rgb, { brightness, contrast, saturation, warmth }) => {
    const luma = 0.213 * rgb[0] + 0.715 * rgb[1] + 0.072 * rgb[2];
    const gains = [1 + 0.16 * warmth, 1 + 0.1 * warmth, 1 - 0.22 * warmth];
    const unit = (value) => Math.min(1, Math.max(0, value));
    return rgb.map((value, i) => unit(unit((unit(gains[i] * (luma + (value - luma) * saturation)) - 0.5) * contrast + 0.5) * brightness));
  }, [0x8a, 0x6a, 0x50].map((value) => value / 255)).map((value) => value * 255);
  const [file] = await media.exports([{ tracks }]);
  const during = pixel(await frame(file, 0.5), 80, 48);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(during[i] - expected[i]) < 9, `channel ${i}: ${during[i]} vs ${expected[i].toFixed(1)}`);
  const after = pixel(await frame(file, 1.5), 80, 48);
  assert.ok(Math.abs(after[0] - 0x8a * 0.95) < 7 && Math.abs(after[2] - 0x50 * 0.95) < 7, `after: ${after}`);
});

test('effect layers mirror, zoom, vignette and blur the picture beneath them', async (t) => {
  const media = await fixtures(t);
  await media.create('split', 'png', ['-f', 'lavfi', '-i', `color=c=red:s=${width / 2}x${height},pad=${width}:${height}:0:0:blue`, '-frames:v', '1']);
  await media.create('framed', 'png', ['-f', 'lavfi', '-i', `color=c=white:s=${width - 32}x${height - 32},pad=${width}:${height}:16:16:black`, '-frames:v', '1']);
  const effects = layerTrack('fx', 'effect', [{ start: 0, out: 1, preset: 'mirror' }, { start: 2, out: 2, preset: 'zoomIn' },
    { start: 4, out: 1, preset: 'vignette' }, { start: 5, out: 1, preset: 'blur' }]);
  const [file] = await media.exports([{ tracks: [effects, main([clip('split', 0, 1), clip('framed', 0, 1), clip('framed', 0, 2), clip('framed', 0, 1), clip('split', 0, 1)])] }]);
  const mirrored = await frame(file, 0.5);
  assert.ok(pixel(mirrored, 20, 48)[2] > 200 && pixel(mirrored, 140, 48)[0] > 200, 'mirror swaps the halves');
  assert.ok(pixel(await frame(file, 2.02), 8, 48)[0] < 40, 'zoom starts at full frame');
  assert.ok(pixel(await frame(file, 3.95), 8, 48)[0] > 200, 'zoom ends pushed in past the border');
  const shaded = await frame(file, 4.5);
  assert.ok(pixel(shaded, 80, 48)[0] > 230 && pixel(shaded, 20, 20)[0] < pixel(shaded, 80, 48)[0] - 25, 'vignette darkens the edges');
  const soft = pixel(await frame(file, 5.5), 80, 48);
  assert.ok(soft[0] > 35 && soft[2] > 35, `blur mixes across the edge: ${soft}`);
  const sharp = pixel(await frame(file, 0.5), 78, 48);
  assert.ok(sharp[0] < 40 || sharp[2] < 40, 'no blur outside the effect layer');
});

test('captions trim against their neighbours and split at the playhead', () => {
  const { retimeCaption, splitCaption } = require('../src/renderer/project-model.js');
  const before = { id: 'a', start: 0, end: 1, text: 'Before' };
  const cue = { id: 'b', start: 2, end: 4, text: 'one two', words: [
    { from: 0, to: 3, start: 0, end: 0.8 }, { from: 4, to: 7, start: 1.2, end: 2 }
  ] };
  const after = { id: 'c', start: 5, end: 6, text: 'After' };
  const all = [before, cue, after];
  assert.equal(retimeCaption(cue, 'in', 0, all, 10).start, 1);
  assert.equal(retimeCaption(cue, 'out', 9, all, 10).end, 5);
  assert.equal(retimeCaption(cue, 'out', 0, all, 10).end, 2.1);
  assert.deepEqual(retimeCaption(cue, 'in', 3, all, 10).words, [{ from: 4, to: 7, start: 0.2, end: 1 }]);
  const [left, right] = splitCaption(cue, 3, 'd');
  assert.deepEqual([left.text, left.start, left.end, right.text, right.start, right.end], ['one', 2, 3, 'two', 3, 4]);
  assert.deepEqual(right.words, [{ from: 0, to: 3, start: 0.2, end: 1 }]);
  assert.equal(splitCaption(before, 0.5, 'e')[1].text, 'Before');
  assert.equal(splitCaption(cue, 2, 'f'), null);
});

test('zoom, freeze, split screen, background and loudness reach the export', async (t) => {
  const media = await fixtures(t);
  // Red for one second, then blue, with a quiet tone.
  await media.create('a', 'mp4', ['-f', 'lavfi', '-i', `color=c=red:s=${width}x${height}:r=24:d=1`, '-f', 'lavfi', '-i', `color=c=blue:s=${width}x${height}:r=24:d=1`,
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2', '-filter_complex', '[0][1]concat=n=2:v=1,format=yuv420p[v];[2]volume=0.5[a]',
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264']);
  await media.create('dot', 'png', ['-f', 'lavfi', '-i', `color=c=white:s=16x16,pad=${width}:${height}:120:16:black`, '-frames:v', '1']);
  const asset = media.assets.get('a');
  const frozen = { ...clip('a', 0, 1.5), id: 'still', freeze: 0.5 };
  const place = (where) => ({ ...clip('a', 0, 1), id: where, start: 0, transform: placePicture(where, asset, width, height) });
  const [held, split, zoomed, blurred] = await media.exports([
    { tracks: [main([frozen, clip('a', 1, 2)])], loudnessTarget: -14 },
    { tracks: [{ id: 'v2', kind: 'video', clips: [place('bottom')] }, main([place('top')])], canvas: { ...canvas, background: '#00ff00' } },
    { tracks: [layerTrack('fx', 'effect', [{ start: 0, out: 2, preset: 'zoom', zoom: { from: 1, to: 2, x: 0.8, y: 0.25, ramp: 0.5, release: 0 } }]), main([clip('dot', 0, 2)])] },
    { still: true, time: 0.2, tracks: [main([{ ...clip('a', 0, 1), transform: { scale: 0.5 } }])], canvas: { ...canvas, background: 'blur' } }
  ]);
  assert.ok(pixel(await frame(held, 1.3), 80, 48)[0] > 200, 'the frozen frame stays');
  assert.ok(pixel(await frame(held, 1.7), 80, 48)[2] > 200, 'the clip after it plays');
  const report = await promisify(execFile)(ffmpeg, ['-hide_banner', '-i', held, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-']);
  assert.ok(Math.abs(Number(/I:\s+(-?[\d.]+) LUFS/.exec(report.stderr)[1]) + 14) < 1, 'the sound lands at -14 LUFS');
  const halves = await frame(split, 0.5);
  assert.ok(pixel(halves, 80, 10)[0] > 200 && pixel(halves, 80, 86)[0] > 200);
  const before = await frame(zoomed, 0);
  const after = await frame(zoomed, 1);
  assert.ok(pixel(before, 114, 14)[0] < 60 && pixel(after, 114, 14)[0] > 200, 'the zoom grows around its point');
  const soft = pixel(await frame(blurred, 0), 5, 48);
  assert.ok(soft[0] > 100 && soft[0] < 215, `the empty part shows a darker copy: ${soft}`);
});

test('new editing helpers keep their promises', () => {
  const zoom = { from: 1, to: 1.5, ramp: 0.2, release: 0.2 };
  assert.deepEqual([0, 0.2, 1, 2].map((time) => Number(zoomAt(zoom, time, 2).toFixed(3))), [1, 1.5, 1.5, 1]);
  assert.equal(zoomAt({ from: 1, to: 2, ramp: 0, release: 0 }, 1, 2), 1.5);
  const phone = { width: 2160, height: 3840 };
  for (const where of ['top', 'bottom', 'left', 'right', 'corner', 'full']) {
    const g = pictureGeometry(placePicture(where, phone, 1080, 1920), phone.width, phone.height, 1080, 1920);
    const [w, h] = { top: [1080, 956], bottom: [1080, 956], left: [536, 1920], right: [536, 1920], corner: [356, 634], full: [1080, 1920] }[where];
    assert.ok(Math.abs(g.w - w) < 4 && Math.abs(g.h - h) < 4, `${where}: ${g.w}x${g.h}`);
  }
  const frozen = { id: 'main', kind: 'video', clips: [{ ...clip('a', 0, 1), freeze: 0.2 }] };
  assert.deepEqual(audioStems(evaluate({ tracks: [frozen] }).entries, new Map([['a', { hasAudio: true }]])), []);
});
