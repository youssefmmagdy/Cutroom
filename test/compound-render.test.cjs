const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { drawPart, copyableSequence } = require('../src/main/compounds.cjs');
const { encode, fixtures, probe } = require('../scripts/test-fixtures.cjs');
const { ffprobe, run } = require('../src/main/media.cjs');

async function pixels(file) {
  return encode(['-i', file, '-map', '0:v:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
}

test('untouched, matching source videos join without changing their decoded picture', async (t) => {
  const f = await fixtures(t);
  for (const [id, color, frequency] of [['first', 'red', 440], ['second', 'blue', 880]]) {
    await f.create(id, 'mp4', ['-f', 'lavfi', '-i', `color=c=${color}:s=160x96:r=24:d=0.5`, '-f', 'lavfi', '-i', `sine=frequency=${frequency}:sample_rate=48000:duration=0.5`,
      '-shortest', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '10', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-colorspace', 'bt709', '-c:a', 'aac', '-b:a', '128k']);
  }
  const clips = ['first', 'second'].map((assetId) => ({ id: assetId, assetId, in: 0, out: f.assets.get(assetId).duration, volume: 1, muted: false }));
  const project = { name: 'Test', items: ['first', 'second'], fps: 24, canvas: { mode: 'custom', width: 160, height: 96 },
    captions: [], transitions: [], tracks: [{ id: 'main', kind: 'video', name: 'Main video', locked: false, hidden: false, muted: false, clips }] };
  assert.equal(copyableSequence(project, f.assets).length, 2);

  const output = await drawPart({ name: 'Joined', project, assets: f.assets, fps: 24, folder: path.join(path.dirname(f.assets.get('first').file), 'compounds'), advance() {} });
  const original = Buffer.concat(await Promise.all(['first', 'second'].map((id) => pixels(f.assets.get(id).file))));
  assert.deepEqual(await pixels(output), original);
  const { streams } = JSON.parse(await run(ffprobe, ['-v', 'error', '-show_streams', '-of', 'json', output]));
  assert.deepEqual(streams.map(({ codec_name, width, height, sample_rate }) => [codec_name, width, height, sample_rate]),
    [['h264', 160, 96, undefined], ['aac', undefined, undefined, '48000']]);

  const trimmed = { ...project, tracks: [{ ...project.tracks[0], clips: [{ ...clips[0], in: 0.1 }, clips[1]] }] };
  assert.equal(copyableSequence(trimmed, f.assets), undefined);
  assert.equal(copyableSequence({ ...project, transitions: [{ from: 'first', to: 'second', kind: 'dissolve' }] }, f.assets), undefined);
});

test('a small temporary preview does not reduce the finished compound size', async (t) => {
  const f = await fixtures(t);
  await f.create('source', 'mp4', ['-f', 'lavfi', '-i', 'color=c=red:s=640x360:r=24:d=0.5', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '10',
    '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']);
  const asset = f.assets.get('source');
  const project = { name: 'Test', items: ['source'], fps: 24, canvas: { mode: 'custom', width: 640, height: 360 }, captions: [], transitions: [],
    tracks: [{ id: 'main', kind: 'video', name: 'Main video', locked: false, hidden: false, muted: false,
      clips: [{ id: 'clip', assetId: 'source', in: 0, out: asset.duration, volume: 1, muted: false }] }] };
  const [preview, finished] = await f.exports([{ inside: project, size: 360 }, { inside: project, size: 'source' }]);
  const dimensions = async (file) => {
    const { streams } = await probe(file);
    return [streams.find(({ codec_type }) => codec_type === 'video').width, streams.find(({ codec_type }) => codec_type === 'video').height];
  };
  assert.deepEqual(await dimensions(preview), [360, 202]);
  assert.deepEqual(await dimensions(finished), [640, 360]);
  assert.notEqual(preview, finished, 'preview and full-quality render use separate cache entries');
});
