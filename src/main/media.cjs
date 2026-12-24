const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const subtitles = require('./subtitles.cjs');
const { projectCaptionAppearance } = require('../renderer/caption-styles.js');
const { audioStems, canvasSize, clipFades, clipLength, clipSpeed, colorMatrix, colorStages, evaluate, isLayerKind, layerLook, blurSigma, pictureGeometry,
  propertyKeys, sourceAt, transformAt, transitionWindows } = require('../renderer/project-model.js');

const mediaDirectory = process.resourcesPath && __dirname.includes('app.asar')
  ? path.join(process.resourcesPath, 'ffmpeg')
  : path.join(__dirname, '../../vendor/ffmpeg');
const ffmpeg = path.join(mediaDirectory, 'ffmpeg.exe');
const ffprobe = path.join(mediaDirectory, 'ffprobe.exe');
const audioExtensions = ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus', 'aiff', 'aif', 'wma'];
const extensions = ['mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi', 'mpg', 'mpeg', 'mts', 'm2ts',
  ...audioExtensions, 'png', 'jpg', 'jpeg', 'webp'];
const imageFormats = { png: 'png_pipe', jpg: 'jpeg_pipe', jpeg: 'jpeg_pipe', webp: 'webp_pipe' };
const allowedFormats = 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpeg,mpegts,mp3,wav,aac,flac,ogg,aiff,asf,png_pipe,jpeg_pipe,webp_pipe';
const inputs = ['-protocol_whitelist', 'file,pipe', '-format_whitelist', allowedFormats];
const base = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y'];
const workload = ['-filter_threads', '2', '-threads', '4'];
const silentAudio = (time) => ['-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo:d=${time.toFixed(6)}`];
const limiter = 'alimiter=limit=0.98:level=0:latency=1';

function run(program, args, { signal, onOutput, onDiagnostic, cwd } = {}) {
  if (signal?.aborted) return Promise.reject(new Error('Operation cancelled.'));
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { windowsHide: true, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let errors = '';
    const cancel = () => child.kill();
    signal?.addEventListener('abort', cancel, { once: true });
    child.stdout.on('data', (data) => onOutput ? onOutput(data) : chunks.push(data));
    child.stderr.on('data', (data) => {
      errors = (errors + data).slice(-4000);
      onDiagnostic?.(data);
    });
    child.once('error', reject);
    child.once('close', (code) => {
      signal?.removeEventListener('abort', cancel);
      if (signal?.aborted) return reject(new Error('Operation cancelled.'));
      if (code !== 0) {
        const error = new Error(errors.trim() || `Media engine stopped (exit ${code}).`);
        error.exitCode = code;
        return reject(error);
      }
      resolve(Buffer.concat(chunks));
    });
  });
}

function rate(value) {
  const [numerator, denominator] = String(value).split('/').map(Number);
  return denominator > 0 && numerator > 0 ? numerator / denominator : 0;
}

async function inspect(file, sample, cache) {
  const extension = typeof file === 'string' && path.extname(file).toLowerCase().slice(1);
  if (!extension || !path.isAbsolute(file) || !extensions.includes(extension)) {
    throw new Error('Choose a supported video, audio or image file.');
  }
  const absolute = await fs.realpath(file);
  const stat = await fs.stat(absolute);
  if (!stat.isFile()) throw new Error('The source is unavailable.');
  const image = Object.hasOwn(imageFormats, extension);
  const result = await run(ffprobe, ['-v', 'error', ...inputs, ...(image ? ['-f', imageFormats[extension]] : []),
    '-show_streams', '-show_format', '-of', 'json', absolute]);
  const data = JSON.parse(result);
  const video = data.streams.find((stream) => stream.codec_type === 'video' && !stream.disposition?.attached_pic);
  const audio = data.streams.find((stream) => stream.codec_type === 'audio');
  const stream = video ?? audio;
  const duration = image ? 3600 : Number(stream?.duration) || Number(data.format?.duration);
  if (!stream || (video && (!video.width || !video.height)) || !Number.isFinite(duration) || duration <= 0 || image && !video) {
    throw new Error('The file does not contain usable video, audio or an image.');
  }
  const rotation = Number(video?.side_data_list?.find((entry) => 'rotation' in entry)?.rotation ?? video?.tags?.rotate ?? 0);
  const rotated = Math.abs(rotation % 180) === 90;
  const sar = rate(video?.sample_aspect_ratio?.replace(':', '/')) || 1;
  const width = video ? Math.max(2, Math.round(video.width * sar)) : 0;
  const height = video?.height ?? 0;
  const id = sample ? `sample-${sample}` : createHash('sha256').update(absolute).digest('hex').slice(0, 32);
  const fingerprint = createHash('sha256').update(`${id}:${stat.size}:${stat.mtimeMs}`).digest('hex').slice(0, 24);
  const publicInfo = {
    id, name: path.basename(file), duration, kind: image ? 'image' : video ? 'video' : 'audio',
    width: rotated ? height : width, height: rotated ? width : height,
    fps: video && !image ? rate(video.avg_frame_rate) || rate(video.r_frame_rate) || 30 : 0,
    sampleRate: Number(audio?.sample_rate) || 0,
    hasAudio: Boolean(audio), sample: Boolean(sample), missing: false
  };
  const proxy = path.join(cache, `${fingerprint}-preview.${video ? 'mp4' : 'm4a'}`);
  return { ...publicInfo, file: absolute, sampleKey: sample, fingerprint, proxy, videoIndex: video?.index,
    audioIndex: audio?.index, revision: `${stat.size}:${stat.mtimeMs}`, proxyWork: null };
}

const url = (asset, kind) => `cutroom://media/${asset.id}/${kind}?v=${asset.fingerprint}`;

function publicAsset(asset) {
  const { id, name, duration, kind, width, height, fps, sampleRate, hasAudio, sample, missing } = asset;
  return { id, name, duration, kind, width, height, fps, sampleRate, hasAudio, sample, missing,
    preview: missing ? null : url(asset, 'original') };
}

async function cached(file) {
  try { await fs.access(file); return true; } catch { return false; }
}

async function makePreview(asset) {
  if (asset.kind === 'image') return url(asset, 'original');
  if (await cached(asset.proxy)) return url(asset, 'proxy');
  if (!asset.proxyWork) {
    asset.proxyWork = (async () => {
      const temp = `${asset.proxy}.${randomUUID()}${path.extname(asset.proxy)}`;
      try {
        const audio = asset.hasAudio ? ['-map', `0:${asset.audioIndex}`, '-c:a', 'aac', '-ac', '2', '-b:a', '128k'] : ['-an'];
        const picture = asset.kind === 'video' ? [
          '-map', `0:${asset.videoIndex}`, '-vf', 'scale=960:960:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1',
          '-c:v', 'libx264', '-threads', '4', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p'
        ] : ['-vn'];
        await run(ffmpeg, [...base, ...workload, ...inputs, '-i', asset.file, ...picture, ...audio, '-movflags', '+faststart', temp]);
        await fs.rename(temp, asset.proxy);
      } finally {
        await fs.rm(temp, { force: true }).catch(() => {});
      }
    })().finally(() => { asset.proxyWork = null; });
  }
  await asset.proxyWork;
  return url(asset, 'proxy');
}

async function thumbnail(asset, cache, sampleDirectory) {
  if (asset.sampleKey) return path.join(sampleDirectory, `${asset.sampleKey}.jpg`);
  const file = path.join(cache, `${asset.fingerprint}-cover.jpg`);
  if (await cached(file)) return file;
  const temp = `${file}.${randomUUID()}.jpg`;
  try {
    const capture = async (start) => run(ffmpeg, [...base, ...workload, ...inputs,
      '-ss', start.toFixed(4), '-i', asset.file, '-map', `0:${asset.videoIndex}`,
      '-frames:v', '1', '-vf', 'scale=400:240:force_original_aspect_ratio=decrease', '-q:v', '3', '-update', '1', temp]);
    await capture(asset.kind === 'image' ? 0 : Math.min(asset.duration * 0.14, 3));
    if (!(await cached(temp))) await capture(0);
    await fs.rename(temp, file);
    return file;
  } finally {
    await fs.rm(temp, { force: true }).catch(() => {});
  }
}

async function waveform(asset, cache) {
  if (!asset.hasAudio) return [];
  const file = path.join(cache, `${asset.fingerprint}-wave.json`);
  if (await cached(file)) return JSON.parse(await fs.readFile(file, 'utf8'));
  const peaks = new Float32Array(600);
  let position = 0;
  let remainder = Buffer.alloc(0);
  await run(ffmpeg, [...base, ...workload, ...inputs, '-i', asset.file, '-map', `0:${asset.audioIndex}`,
    '-vn', '-ac', '1', '-ar', '2000', '-c:a', 'pcm_s16le', '-f', 's16le', 'pipe:1'], {
    onOutput(data) {
      const buffer = remainder.length ? Buffer.concat([remainder, data]) : data;
      const length = buffer.length - buffer.length % 2;
      for (let offset = 0; offset < length; offset += 2) {
        const bucket = Math.min(peaks.length - 1, Math.floor(position++ / (asset.duration * 2000) * peaks.length));
        peaks[bucket] = Math.max(peaks[bucket], Math.abs(buffer.readInt16LE(offset) / 32768));
      }
      remainder = buffer.subarray(length);
    }
  });
  const values = Array.from(peaks, (value) => Number(value.toFixed(3)));
  await fs.writeFile(file, JSON.stringify(values));
  return values;
}

function resolution(asset, size) {
  const even = (number) => Math.max(2, Math.round(number / 2) * 2);
  const ratio = asset.width / asset.height;
  if (size === 'source') return [even(asset.width), even(asset.height)];
  const height = size === '1080' ? 1080 : 720;
  return ratio >= 1 ? [Math.min(height * 4, even(height * ratio)), height] : [height, Math.min(height * 4, even(height / ratio))];
}

function progressReader(advance) {
  let pending = '';
  return (chunk) => {
    const lines = (pending + chunk).split(/\r?\n/);
    pending = lines.pop();
    for (const line of lines) {
      if (line.startsWith('out_time_us=')) {
        const seconds = Number(line.slice(12)) / 1e6;
        if (Number.isFinite(seconds)) advance(seconds);
      }
    }
  };
}

async function concatList(staging, manifest) {
  const list = path.join(staging, 'segments.txt');
  await fs.writeFile(list, `ffconcat version 1.0\n${manifest.join('\n')}\n`);
  return ['-f', 'concat', '-safe', '1', '-protocol_whitelist', 'file,pipe', '-i', list];
}

function tempoFilters(clip) {
  const speed = clipSpeed(clip);
  if (speed === 1) return [];
  if (clip.preservePitch === false) return ["asetrate=" + Math.round(48000 * speed), 'aresample=48000'];
  const filters = [];
  let remaining = speed;
  while (remaining < 0.5 || remaining > 2) {
    const factor = remaining < 0.5 ? 0.5 : 2;
    filters.push(`atempo=${factor}`);
    remaining /= factor;
  }
  return [...filters, `atempo=${remaining}`];
}

async function mixAudio({ stems, assets, staging, duration, signal, advance }) {
  const batchSize = 12;
  const batches = Math.ceil(stems.length / batchSize);
  const stereo = 'aformat=sample_rates=48000:sample_fmts=fltp:channel_layouts=stereo';
  let previous;
  for (let batch = 0; batch < batches; batch++) {
    const clips = stems.slice(batch * batchSize, (batch + 1) * batchSize);
    const graph = [];
    const sources = clips.flatMap((clip, index) => {
      const asset = assets.get(clip.assetId);
      const samples = Math.round(clipLength(clip) * 48000);
      const delay = Math.round(clip.start * 48000);
      const fades = clipFades(clip);
      const fadeIn = Math.round(fades.fadeIn * 48000);
      const fadeOut = Math.min(samples - fadeIn, Math.round(fades.fadeOut * 48000));
      const filters = ['asetpts=PTS-STARTPTS', 'aresample=48000', stereo, ...tempoFilters(clip),
        `volume=${clip.volume}`, 'apad', `atrim=end_sample=${samples}`,
        ...(fadeIn > 0 ? [`afade=t=in:ns=${fadeIn}`] : []),
        ...(fadeOut > 0 ? [`afade=t=out:ss=${samples - fadeOut}:ns=${fadeOut}`] : []), `adelay=${delay}S:all=1`];
      graph.push(`[${index + 1}:${asset.audioIndex}]${filters.join(',')}[stem${index}]`);
      return [...inputs, '-ss', clip.in.toFixed(6), '-t', (clip.out - clip.in).toFixed(6), '-i', asset.file];
    });
    const pads = clips.map((_, index) => `[stem${index}]`).join('');
    graph.push(`[0:a:0]${pads}amix=inputs=${clips.length + 1}:duration=first:normalize=0[mixed]`);
    const output = path.join(staging, `mix-${batch}.wav`);
    await run(ffmpeg, [...base, '-filter_complex_threads', '2', ...(previous ? ['-i', previous] : silentAudio(duration)),
      ...sources, '-filter_complex', graph.join(';'), '-map', '[mixed]', '-c:a', 'pcm_f32le', '-rf64', 'auto',
      '-progress', 'pipe:1', output], {
      signal, onOutput: progressReader((time) => advance((batch + Math.min(1, time / duration)) / batches))
    });
    if (previous) await fs.rm(previous, { force: true });
    previous = output;
  }
  return previous;
}

async function prepareSpeechAudio({ assets, staging, signal, advance, ...project }) {
  const { entries, duration } = evaluate(project);
  const stems = audioStems(entries, assets);
  if (!stems.length) throw new Error('There is no enabled audio on the timeline to transcribe.');
  const mixed = await mixAudio({ stems, assets, staging, duration, signal, advance: (part) => advance(part * 0.93) });
  await run(ffmpeg, [...base, '-i', mixed, '-af', limiter, '-map', '0:a:0',
    '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', path.join(staging, 'timeline.wav')], { signal });
  advance(1);
  return duration;
}

function mediaSeek(entry, time, fps, asset, extended) {
  return Math.max(extended ? 0 : entry.clip.in, Math.min(sourceAt(entry, time), asset.duration - 1 / (asset.fps || fps)));
}

function pictureInput(entry, time, fps, asset, extended) {
  if (asset.kind === 'image') return [...inputs, '-f', imageFormats[path.extname(asset.file).toLowerCase().slice(1)], '-framerate', String(fps), '-i', asset.file];
  const start = mediaSeek(entry, time, fps, asset, extended);
  return [...inputs, '-threads', '2', '-ss', start.toFixed(6), '-i', asset.file];
}

function keyframeExpression(points, property, sourceTime, rate, clock) {
  if (!points.length || points.every((point) => point[property] === points[0][property])) return null;
  const source = `(${sourceTime}+${clock}*${rate})`;
  let expression = String(points.at(-1)[property]);
  for (let i = points.length - 2; i >= 0; i--) {
    const point = points[i];
    const next = points[i + 1];
    const slope = (next[property] - point[property]) / (next.time - point.time);
    const segment = slope ? `(${point[property]}+(${source}-${point.time})*${slope})` : String(point[property]);
    expression = `if(lt(${source},${next.time}),${segment},${expression})`;
  }
  return `if(lt(${source},${points[0].time}),${points[0][property]},${expression})`;
}

function colorFilters(clip) {
  return colorStages(clip).flatMap(stageFilters);
}

function stageFilters(color) {
  const { brightness, contrast, saturation, warmth } = color;
  const filters = [];
  if (saturation !== 1 || warmth !== 0) {
    const channels = ['r', 'g', 'b'];
    const matrix = colorMatrix(color).flatMap((weights, row) =>
      weights.map((weight, col) => `${channels[row]}${channels[col]}=${weight}`));
    filters.push(`colorchannelmixer=${matrix.join(':')}`);
  }
  if (brightness !== 1 || contrast !== 1) {
    const expression = `'clip(clip((val/maxval-0.5)*${contrast}+0.5,0,1)*${brightness},0,1)*maxval'`;
    filters.push(`lutrgb=r=${expression}:g=${expression}:b=${expression}`);
  }
  return filters;
}

function pictureFilters(entry, asset, width, height, fps, time, seconds, extended) {
  const { clip } = entry;
  const source = sourceAt(entry, time);
  const transform = transformAt(clip, source);
  const rate = clipSpeed(clip);
  const expression = (property, clock = 't') => keyframeExpression(propertyKeys(clip, property), property, source, rate, clock);
  const scale = expression('scale');
  const opacity = expression('opacity', 'T');
  const x = expression('x');
  const y = expression('y');
  const g = pictureGeometry(scale ? { ...transform, scale: 1 } : transform, asset.width, asset.height, width, height);
  const filters = [];
  if (asset.kind === 'video') {
    const offset = Math.max(0, sourceAt(entry, time) - mediaSeek(entry, time, fps, asset, extended));
    filters.push(`setpts=(PTS-STARTPTS)/${rate}-(${offset}/${rate})/TB`, `fps=${fps}:start_time=0`);
  }
  if (scale || opacity || x || y) filters.push(`tpad=stop_mode=clone:stop_duration=${seconds}`);
  // Use square pixels before cropping so display proportions match the preview.
  filters.push(`scale=${asset.width}:${asset.height}`, 'setsar=1', 'format=rgba',
    `crop=${g.cw}:${g.ch}:${g.sx}:${g.sy}:exact=1`, `scale=${g.w}:${g.h}`, 'setsar=1');
  if (g.flipX) filters.push('hflip');
  if (g.flipY) filters.push('vflip');
  filters.push(...colorFilters(clip));
  if (Math.abs(g.angle) > 0.000001)
    filters.push(`rotate=${g.angle}:ow=ceil(rotw(${g.angle})):oh=ceil(roth(${g.angle})):fillcolor=black@0`);
  if (opacity) {
    filters.push('format=gbrap', `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*(${opacity})':i=nearest`);
  } else if (g.opacity < 1) filters.push(`colorchannelmixer=aa=${g.opacity}`);
  if (scale) filters.push(`scale=w='max(1,round(iw*(${scale})))':h='max(1,round(ih*(${scale})))':eval=frame`);
  return { filters, x: x ? `'${width}*(0.5+(${x}))'` : g.x, y: y ? `'${height}*(0.5+(${y}))'` : g.y };
}

// FFmpeg filters for a filter or effect layer, applied to the picture composited beneath it.
// `time` is the timeline second where this segment starts; `t` inside expressions counts from there.
function layerFilters(entry, time, width, height) {
  const look = layerLook(entry, time);
  if (!look) return [];
  if (look.color) return stageFilters(look.color);
  if (look.mirror) return ['hflip'];
  if (look.blur) return [`gblur=sigma=${blurSigma(look, height).toFixed(3)}`];
  if (look.vignette) return ['format=rgb24', `vignette=angle=${look.vignette.toFixed(6)}`, 'format=rgba'];
  const { start, end } = entry;
  const progress = `clip((t+${time}-${start})/${Math.max(0.000001, end - start)},0,1)`;
  const zoom = `(${look.zoomFrom}+(${look.zoomTo - look.zoomFrom})*${progress})`;
  return [`scale=w='2*trunc(${width}*${zoom}/2)':h='2*trunc(${height}*${zoom}/2)':eval=frame`];
}

async function renderMovie({ captions = [], assets, size, fps, quality, destination, signal, advance, ...project }) {
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-export-'));
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}.mp4`);
  const [canvasWidth, canvasHeight] = canvasSize(project, assets);
  const [width, height] = resolution({ width: canvasWidth, height: canvasHeight }, size);
  const crf = quality === 'high' ? '17' : quality === 'small' ? '26' : '21';
  const { entries, visuals, titles, duration } = evaluate(project);
  const stems = audioStems(entries, assets);
  const frames = Math.max(1, Math.round(duration * fps));
  const length = frames / fps;
  const frameAt = (time) => Math.min(frames, Math.max(0, Math.ceil(time * fps - 0.00001)));
  const transitions = transitionWindows(project, assets).filter(({ left }) => !left.track.hidden)
    .map((edit) => ({ ...edit, first: frameAt(edit.start), last: frameAt(edit.end) }));
  const inTransition = new Set(transitions.flatMap(({ from, to }) => [from, to]));
  const layers = visuals.filter(({ clip, track }) => isLayerKind(track.kind) || clip.transform?.opacity !== 0 ||
      clip.keyframes?.some(({ opacity }) => opacity > 0) || inTransition.has(clip.id))
    .map((entry) => ({ entry, start: frameAt(entry.start), end: frameAt(entry.end) })).filter(({ start, end }) => end > start);
  const boundaries = transitions.flatMap(({ first, last }) => [first, last]);
  const cuts = [...new Set([0, frames, ...boundaries, ...layers.flatMap(({ start, end }) => [start, end])])].sort((a, b) => a - b);
  const pictureProgress = stems.length ? 0.83 : 0.96;
  const manifest = [];
  const captionDefaults = projectCaptionAppearance(project);
  try {
    for (let index = 0; index < cuts.length - 1; index++) {
      const start = cuts[index];
      const end = cuts[index + 1];
      const time = start / fps;
      const count = end - start;
      const seconds = count / fps;
      const visible = layers.filter((layer) => layer.start <= start && layer.end > start).reverse();
      const transition = transitions.find(({ first, last }) => start >= first && start < last);
      const sources = [];
      const graph = ['[0:v]format=rgba[base0]'];
      let input = 0;
      function overlay(entry, baseLabel, outLabel, extended = false) {
        const asset = assets.get(entry.clip.assetId);
        const { filters, x, y } = pictureFilters(entry, asset, width, height, fps, time, seconds, extended);
        sources.push(...pictureInput(entry, time, fps, asset, extended));
        const label = `layer${++input}`;
        graph.push(`[${input}:${asset.videoIndex}]${filters.join(',')}[${label}]`,
          `[${baseLabel}][${label}]overlay=x=${x}-w/2:y=${y}-h/2:format=rgb:eof_action=repeat[${outLabel}]`);
      }
      for (const [i, { entry }] of visible.entries()) {
        const previous = `base${i}`;
        const next = `base${i + 1}`;
        if (isLayerKind(entry.track.kind)) {
          const filters = layerFilters(entry, time, width, height);
          if (filters[0]?.startsWith('scale=')) {
            // Zoom grows the frame; keep it centered on a fixed-size canvas.
            graph.push(`[${previous}]${filters.join(',')}[zoom${i}]`, `color=c=black:s=${width}x${height}:r=${fps},format=rgba[stage${i}]`,
              `[stage${i}][zoom${i}]overlay=x=(W-w)/2:y=(H-h)/2:eval=frame:format=rgb[${next}]`);
          } else graph.push(`[${previous}]${filters.length ? filters.join(',') : 'null'}[${next}]`);
          continue;
        }
        if (!transition || entry.track.id !== transition.left.track.id) {
          overlay(entry, previous, next);
          continue;
        }
        const progress = `clip((T+${time}-${transition.start})/${transition.duration},0,1)`;
        let weight = progress;
        if (transition.kind === 'dissolve') {
          graph.push(`[${previous}]split[branchA][branchB]`);
          overlay(transition.left, 'branchA', 'pictureA', true);
          overlay(transition.right, 'branchB', 'pictureB', true);
        } else {
          overlay(entry, previous, 'pictureA');
          graph.push(`color=c=black:s=${width}x${height}:r=${fps}[pictureB]`);
          weight = `1-abs(2*${progress}-1)`;
        }
        graph.push('[pictureA]format=gbrp[blendA]', '[pictureB]format=gbrp[blendB]',
          `[blendA][blendB]blend=all_expr='A*(1-(${weight}))+B*(${weight})',format=rgba[${next}]`);
      }
      let picture = 'format=yuv420p,setsar=1';
      const script = subtitles.ass(captions, width, height, time, end / fps, captionDefaults, titles);
      if (script) {
        const filename = `captions-${index}.ass`;
        await fs.writeFile(path.join(staging, filename), script);
        picture += `,ass=filename=${filename}:shaping=complex`;
      }
      graph.push(`[base${visible.length}]${picture}[out]`);
      const graphFile = 'picture.ffgraph';
      await fs.writeFile(path.join(staging, graphFile), graph.join(';'));
      const segment = `part-${index}.mkv`;
      await run(ffmpeg, [...base, '-filter_complex_threads', '2', '-f', 'lavfi', '-i', `color=c=black:s=${width}x${height}:r=${fps}`,
        ...sources, '-/filter_complex', graphFile, '-map', '[out]', '-an', '-frames:v', String(count),
        '-c:v', 'libx264', '-threads', '4', '-preset', 'fast', '-crf', crf, '-pix_fmt', 'yuv420p', '-bf', '0',
        '-map_metadata', '-1', '-progress', 'pipe:1', path.join(staging, segment)], {
        signal, cwd: staging,
        onOutput: progressReader((value) => advance((time + Math.min(value, seconds)) / length * pictureProgress))
      });
      manifest.push(`file ${segment}`, `duration ${seconds.toFixed(6)}`);
      advance(end / frames * pictureProgress);
    }
    const concat = await concatList(staging, manifest);
    const mixed = await mixAudio({ stems, assets, staging, duration: length, signal, advance: (part) => advance(0.83 + part * 0.13) });
    await run(ffmpeg, [...base, ...concat, ...(mixed ? ['-i', mixed] : silentAudio(length)),
      '-map', '0:v:0', '-map', '1:a:0', ...(mixed ? ['-af', limiter] : []), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
      '-movflags', '+faststart', '-progress', 'pipe:1', output], {
      signal, onOutput: progressReader((time) => advance(0.96 + Math.min(1, time / length) * 0.03))
    });
    if (signal?.aborted) throw new Error('Operation cancelled.');
    await fs.rename(output, destination);
    advance(1);
  } finally {
    await Promise.allSettled([fs.rm(staging, { recursive: true, force: true }), fs.rm(output, { force: true })]);
  }
}

module.exports = { extensions, audioExtensions, inspect, publicAsset, makePreview, thumbnail, waveform, renderMovie, prepareSpeechAudio, run };
