// Hands a timeline over to other editors: FCPXML 1.9 for Final Cut and Resolve, the XML of Final Cut 7 for Premiere and Resolve,
// and an EDL. Everything lands in one new folder: the timeline, a text about what is missing, and the media if wanted.
const { randomUUID } = require('node:crypto');
const { allMarks } = require('../renderer/markers.js');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ffmpeg, run } = require('./media.cjs');
const { freeFolder, moveInto } = require('./export-formats.cjs');
const { canvasSize, clipLength, drawnTransitions, evaluate, isFrozen, pictureGeometry, trackVolume, transformAt, transitionKinds } = require('../renderer/project-model.js');
const { valueNow } = require('../renderer/keyframes.js');
const { lostParts, untested } = require('../renderer/handover-notes.js');
const { soundPartOf } = require('../renderer/sound-rows.js');
const { timeCode } = require('../renderer/review-copy.js');

const escape = (text) => String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;');
// One element. Values that are not there leave no attribute.
const tag = (name, values = {}, ...inside) => {
  const words = Object.entries(values).filter(([, value]) => value !== undefined).map(([key, value]) => ` ${key}="${escape(value)}"`).join('');
  const body = inside.flat(Infinity).filter((one) => one !== undefined && one !== '');
  return body.length ? `<${name}${words}>${body.join('')}</${name}>` : `<${name}${words}/>`;
};
const say = (name, value) => tag(name, {}, escape(value));
const round = (value, digits = 4) => Number(value.toFixed(digits));

// Rates as they are written in files: 59.94 is 60000 / 1001.
const known = [[24000, 1001], [24, 1], [25, 1], [30000, 1001], [30, 1], [48, 1], [50, 1], [60000, 1001], [60, 1], [100, 1], [120000, 1001], [120, 1], [240000, 1001], [240, 1]];
function rateOf(value) {
  const [over, under] = known.toSorted((a, b) => Math.abs(a[0] / a[1] - value) - Math.abs(b[0] / b[1] - value))[0];
  return { over, under, value: over / under, base: Math.round(over / under), ntsc: under === 1001, steady: Math.abs(over / under - value) < value * 0.0004 };
}
const common = (a, b) => b ? common(b, a % b) : a;
function seconds(over, under = 1) {
  const by = common(Math.abs(over), under) || 1;
  return under / by === 1 ? `${over / by}s` : `${over / by}/${under / by}s`;
}

// What the file itself says: its rate, the time code it starts with, and its sides.
async function factsOf(asset) {
  if (asset.kind === 'image') return { still: true };
  const { streams = [], format = {} } = JSON.parse(await run(ffmpeg.replace(/ffmpeg\.exe$/i, 'ffprobe.exe'), ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', asset.file]));
  const video = streams.find(({ codec_type: type, disposition }) => type === 'video' && !disposition?.attached_pic);
  const sound = streams.find(({ codec_type: type }) => type === 'audio');
  const [over, under] = (video?.avg_frame_rate ?? '').split('/').map(Number);
  const rate = asset.kind === 'video' ? rateOf(over / under || asset.fps || 30) : undefined;
  const code = [video?.tags?.timecode, ...streams.map(({ tags }) => tags?.timecode), format.tags?.timecode].find(Boolean);
  return { rate, first: rate ? framesOf(code, rate) : 0, sides: sound ? Math.min(2, sound.channels) : 0, sampleRate: Number(sound?.sample_rate) || 48000 };
}
// The number of a time code. With a semicolon it leaves two numbers out every minute, except every tenth.
function framesOf(code, { base, ntsc }) {
  const parts = /^(\d\d):(\d\d):(\d\d)([:;.])(\d\d)$/.exec(code ?? '');
  if (!parts) return 0;
  const [h, m, s, f] = [1, 2, 3, 5].map((index) => Number(parts[index]));
  const drop = parts[4] !== ':' && ntsc ? base / 15 * (h * 60 + m - Math.floor((h * 60 + m) / 10)) : 0;
  return (h * 3600 + m * 60 + s) * base + f - drop;
}

// The timeline in whole pictures. Every clip knows the picture of its file that the finished video shows first.
function plain(project, assets, facts, fps) {
  const { tracks, duration } = evaluate(project);
  const canvas = canvasSize(project, assets);
  const frame = (time) => Math.round(time * fps);
  // Only a transition that shows both clips at once has the footage for a dissolve. The others become plain cuts.
  const blends = drawnTransitions(project, assets).filter(({ kind }) => transitionKinds[kind].overlap).map(({ left, right, start, end, cut }) => {
    const [first, last, middle] = [frame(start), frame(end), frame(cut)];
    return { from: left.clip.id, to: right.clip.id, first: Math.min(first, middle - 1), last: Math.max(last, middle + 1), middle };
  });
  const main = tracks.findIndex(({ track }) => track.id === 'main');
  const rows = tracks.flatMap(({ track, entries }, row) => {
    if (!['video', 'audio', 'title'].includes(track.kind)) return [];
    const clips = entries.map(({ clip, start, end }) => {
      const [from, to] = [frame(start), Math.max(frame(start) + 1, frame(end))];
      const own = { id: clip.id, from, to, on: !clip.off && !track.hidden };
      if (track.kind === 'title') return clip.shape ? undefined : { ...own, title: clip };
      const asset = assets.get(clip.assetId);
      const fact = facts.get(clip.assetId);
      const speed = fact.still || isFrozen(clip) ? 1 : (clip.out - clip.in) / clipLength(clip);
      const inside = clip.freeze ?? clip.in;
      // FFmpeg starts with the first picture that is not before the wanted moment.
      const picture = fact.rate?.steady ? Math.ceil(inside * fact.rate.value - 0.001) : undefined;
      const volume = clip.muted || track.muted || isFrozen(clip) || !asset.hasAudio ? 0 : valueNow(clip, 'volume', clip.in) * trackVolume(track);
      return { ...own, clip, asset, fact, speed, inside, picture, volume, part: soundPartOf(track, assets), heard: volume > 0, ...(track.kind === 'video' && { look: transformAt(clip, clip.in) }) };
    }).filter(Boolean).sort((a, b) => a.from - b.from);
    return [{ id: track.id, kind: track.kind, name: track.name, lane: main - row, clips }];
  });
  return { rows, blends, fps, canvas, length: frame(duration), markers: allMarks(project).filter(({ beat }) => !beat).map(({ time, name }) => ({ at: frame(time), name: name || 'Marker' })) };
}

// Where a picture stands: the middle of the whole picture from the middle of the canvas, in points, and its size against the file.
function placeOf({ look, asset }, [width, height]) {
  const { sx, sy, cw, ch, w } = pictureGeometry(look, asset.width, asset.height, width, height);
  const size = w / cw;
  const [offX, offY] = [asset.width / 2 - sx - cw / 2, asset.height / 2 - sy - ch / 2].map((value) => value * size);
  const turn = look.angle * Math.PI / 180;
  return { x: look.x * width + offX * Math.cos(turn) - offY * Math.sin(turn), y: look.y * height + offX * Math.sin(turn) + offY * Math.cos(turn), size, angle: look.angle, opacity: look.opacity,
    crop: ['left', 'top', 'right', 'bottom'].map((side) => look[side]) };
}
const decibels = (volume) => volume > 0 ? round(20 * Math.log10(volume), 2) : -96;
const textStyle = ({ appearance = {} }) => ({ color: /^#[a-f\d]{6}$/i.test(appearance.color ?? '') ? appearance.color : '#ffffff', font: appearance.font && !/^(auto|default|modern)$/.test(appearance.font) ? appearance.font : 'Arial', scale: appearance.layout?.scale ?? 100, x: appearance.layout?.x ?? 50, y: appearance.layout?.y ?? 50 });

function fcpxml(name, scene, place) {
  const { rows, blends, fps, canvas: [width, height], length, markers } = scene;
  const time = (frames) => seconds(frames, fps);
  const resources = [tag('format', { id: 'r1', frameDuration: seconds(1, fps), width, height, colorSpace: '1-1-1 (Rec. 709)' })];
  const files = new Map();
  let count = 1;
  const fileOf = ({ clip, asset, fact }) => {
    if (files.has(clip.assetId)) return files.get(clip.assetId);
    const [id, format] = [`r${++count}`, asset.width ? `r${++count}` : undefined];
    const { rate } = fact;
    if (format) resources.push(tag('format', { id: format, name: fact.still ? 'FFVideoFormatRateUndefined' : undefined, frameDuration: rate && seconds(rate.under, rate.over), width: asset.width, height: asset.height }));
    const whole = rate ? seconds(Math.max(1, Math.floor(asset.duration * rate.value + 0.01)) * rate.under, rate.over) : seconds(Math.round(asset.duration * 48000), 48000);
    resources.push(tag('asset', { id, name: asset.name, start: rate ? seconds(fact.first * rate.under, rate.over) : '0s', duration: fact.still ? '0s' : whole, hasVideo: asset.width ? 1 : undefined, format, hasAudio: fact.sides ? 1 : undefined,
      audioSources: fact.sides ? 1 : undefined, audioChannels: fact.sides || undefined, audioRate: fact.sides ? fact.sampleRate : undefined },
    tag('media-rep', { kind: 'original-media', src: pathToFileURL(place(clip.assetId)).href })));
    files.set(clip.assetId, id);
    return id;
  };
  // The start of a clip in the time of its file, as [over, under]. Files without steady pictures are told in fine steps.
  const startOf = ({ fact, inside, picture, speed }) => {
    if (fact.still) return [0, 1];
    const { rate, first } = fact;
    const own = picture === undefined ? [Math.round(inside * 720000), 720000] : [(picture + (speed === 1 ? first : 0)) * rate.under, rate.over];
    // A clip with another speed counts in its own, changed time.
    return speed === 1 ? own : [Math.round(own[0] / own[1] / speed * 720000), 720000];
  };
  const styles = [];
  let titled = false;
  function item(one, offset, lane, children = []) {
    if (one.title) {
      titled = true;
      const { color, font, scale, x, y } = textStyle(one.title);
      const id = `ts${styles.push(1)}`;
      const rgb = [1, 3, 5].map((at) => round(parseInt(color.slice(at, at + 2), 16) / 255, 3)).join(' ');
      return tag('title', { ref: 'rTitle', lane, offset, name: one.title.text.split('\n')[0].slice(0, 60), start: '3600s', duration: time(one.to - one.from), enabled: one.on ? undefined : 0 },
        tag('text', {}, tag('text-style', { ref: id }, escape(one.title.text))), tag('text-style-def', { id }, tag('text-style', { font, fontSize: round(Math.min(width, height) * 0.06 * scale / 100 * 1080 / height, 1), fontColor: `${rgb} 1`, alignment: 'center' })),
        tag('adjust-transform', { position: `${round((x - 50) * width / height)} ${round(50 - y)}` }));
    }
    const { asset, fact, clip, speed } = one;
    const start = startOf(one);
    one.start = start;
    const sound = !one.look;
    const values = { ref: fileOf(one), lane, offset, name: asset.name, start: seconds(...start), duration: time(one.to - one.from), enabled: one.on ? undefined : 0 };
    const spot = one.look && placeOf(one, [width, height]);
    const conform = spot && Math.min(width / asset.width, height / asset.height);
    const inside = [
      fact.rate && Math.abs(fact.rate.value - fps) > 0.001 ? tag('conform-rate', { scaleEnabled: 0, srcFrameRate: [23.98, 24, 25, 29.97, 30, 47.95, 48, 50, 59.94, 60, 90, 100, 119.88, 120].find((rate) => Math.abs(rate - fact.rate.value) < 0.01) }) : '',
      speed !== 1 ? tag('timeMap', {}, tag('timept', { time: '0s', value: fact.rate ? seconds(fact.first * fact.rate.under, fact.rate.over) : '0s', interp: 'linear' }),
        tag('timept', { time: seconds(Math.round(asset.duration / speed * 720000), 720000), value: seconds(Math.round((asset.duration + (fact.rate ? fact.first / fact.rate.value : 0)) * 720000), 720000), interp: 'linear' })) : '',
      spot ? [tag('adjust-conform', { type: 'fit' }), tag('adjust-transform', { position: `${round(spot.x / height * 100)} ${round(-spot.y / height * 100)}`, scale: `${round(spot.size / conform)} ${round(spot.size / conform)}`, rotation: round(-spot.angle, 3) }),
        spot.opacity < 1 ? tag('adjust-blend', { amount: round(spot.opacity) }) : ''] : '',
      one.heard && one.volume !== 1 ? tag('adjust-volume', { amount: `${decibels(one.volume)}dB` }) : ''
    ];
    if (fact.still) return tag('video', values, inside, children);
    return tag('asset-clip', { ...values, srcEnable: sound ? 'audio' : one.heard ? undefined : 'video', audioRole: fact.sides ? { voice: 'dialogue', music: 'music', effects: 'effects' }[one.part] : undefined }, inside, children);
  }
  const main = rows.find(({ id }) => id === 'main') ?? { clips: [] };
  const end = main.clips.at(-1)?.to ?? 0;
  // The main row is the storyline. Where it ends early, an empty part holds what comes after it.
  const line = [...main.clips, ...(length > end || !main.clips.length ? [{ gap: true, from: end, to: Math.max(length, end + 1), start: [3600, 1] }] : [])];
  const anchored = new Map(line.map((one) => [one, []]));
  const holder = (at) => line.find(({ from, to }) => at >= from && at < to) ?? line.at(-1);
  const inHolder = (parent, at) => { const [over, under] = parent.start; return seconds(over * fps + (at - parent.from) * under, under * fps); };
  const kissed = (left, right) => blends.find(({ from, to }) => from === left?.id && to === right?.id);
  const cross = (blend, offset) => tag('transition', { name: 'Cross Dissolve', offset, duration: time(blend.last - blend.first) });
  for (const one of line) if (!one.gap) one.start = startOf(one);
  let below = 0;
  for (const row of rows.toReversed()) {
    if (row === main) continue;
    // Sounds lie under the storyline, each row on a lane of its own.
    const lane = row.kind === 'audio' ? --below : row.lane > 0 ? row.lane : --below;
    const groups = [];
    for (const one of row.clips) { const last = groups.at(-1); if (last && kissed(last.at(-1), one)) last.push(one); else groups.push([one]); }
    for (const group of groups) {
      const parent = holder(group[0].from);
      const offset = inHolder(parent, group[0].from);
      anchored.get(parent).push(group.length === 1 ? item(group[0], offset, lane)
        : tag('spine', { lane, offset }, group.flatMap((one, index) => { const blend = kissed(group[index - 1], one); return [...(blend ? [cross(blend, time(blend.first - group[0].from))] : []), item(one, time(one.from - group[0].from))]; })));
    }
  }
  const marks = new Map(line.map((one) => [one, []]));
  for (const { at, name: words } of markers) { const parent = holder(at); marks.get(parent).push(tag('marker', { start: inHolder(parent, at), duration: time(1), value: words })); }
  const spine = line.flatMap((one, index) => {
    const blend = kissed(line[index - 1], one);
    const children = [...anchored.get(one), ...marks.get(one)];
    return [...(blend ? [cross(blend, time(blend.first))] : []), one.gap ? tag('gap', { name: 'Gap', offset: time(one.from), start: '3600s', duration: time(one.to - one.from) }, children) : item(one, time(one.from), undefined, children)];
  });
  if (titled) resources.push(tag('effect', { id: 'rTitle', name: 'Basic Title', uid: '.../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti' }));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n${tag('fcpxml', { version: '1.9' }, tag('resources', {}, resources), tag('library', {}, tag('event', { name }, tag('project', { name },
    tag('sequence', { format: 'r1', duration: time(line.at(-1).to), tcStart: '0s', tcFormat: 'NDF', audioLayout: 'stereo', audioRate: '48k' }, tag('spine', {}, spine))))))}\n`;
}

function xmeml(name, scene, place) {
  const { rows, blends, fps, canvas: [width, height], length, markers } = scene;
  const rate = (base = fps, ntsc = false) => tag('rate', {}, say('timebase', base), say('ntsc', ntsc ? 'TRUE' : 'FALSE'));
  const files = new Map();
  function fileOf({ clip, asset, fact }) {
    if (files.has(clip.assetId)) return tag('file', { id: files.get(clip.assetId) });
    const id = `file-${files.size + 1}`;
    files.set(clip.assetId, id);
    const own = fact.rate ?? { base: fps, ntsc: false, value: fps };
    return tag('file', { id }, say('name', path.basename(place(clip.assetId))), say('pathurl', pathToFileURL(place(clip.assetId)).href.replace('file:///', 'file://localhost/')), rate(own.base, own.ntsc),
      say('duration', fact.still ? 1 : Math.floor(asset.duration * own.value + 0.01)), fact.first ? tag('timecode', {}, rate(own.base, own.ntsc), say('string', timeCode(fact.first, own.base)), say('frame', fact.first), say('displayformat', 'NDF')) : '',
      tag('media', {}, asset.width ? tag('video', {}, tag('samplecharacteristics', {}, say('width', asset.width), say('height', asset.height))) : '',
        fact.sides ? tag('audio', {}, tag('samplecharacteristics', {}, say('depth', 16), say('samplerate', fact.sampleRate)), say('channelcount', fact.sides)) : ''));
  }
  const parameter = (id, words, value, low, high) => tag('parameter', {}, say('parameterid', id), say('name', words), low === undefined ? '' : [say('valuemin', low), say('valuemax', high)], Array.isArray(value) ? tag('value', {}, value) : say('value', value));
  const effect = (id, words, kind, ...parameters) => tag('filter', {}, tag('effect', {}, say('name', words), say('effectid', id), say('effectcategory', kind === 'audio' ? 'audiolevels' : 'motion'), say('effecttype', kind === 'audio' ? 'audiolevels' : 'motion'), say('mediatype', kind), parameters));
  const before = (id) => blends.find(({ to }) => to === id);
  const after = (id) => blends.find(({ from }) => from === id);
  function item(one, kind, side = 1, links = []) {
    const { asset, fact, clip, speed, from, to, inside, picture } = one;
    const [comes, goes] = kind === 'video' ? [before(one.id), after(one.id)] : [];
    // The first picture in steps of the timeline. Where that is another picture, the steps of the file are used.
    let own = { base: fps, ntsc: false, value: fps };
    let first = fact.still ? 0 : Math.round(inside / speed * fps);
    const meets = (way) => way(first / fps * speed * fact.rate.value) === picture;
    if (picture !== undefined && !meets((at) => Math.floor(at + 0.501)) && !meets((at) => Math.ceil(at - 0.001))) { own = fact.rate; first = Math.round(picture / speed); }
    const steps = (frames) => Math.round(frames / fps * own.value);
    // Beside a transition the edge of a clip is -1, and its media reach to the end of the transition.
    const begin = first - (comes ? steps(from - comes.first) : 0);
    const last = first + steps((goes ? goes.last : to) - from);
    const spot = one.look && kind === 'video' && placeOf(one, [width, height]);
    return tag('clipitem', { id: `${one.id}-${kind}${side}` }, say('name', asset.name), say('enabled', one.on ? 'TRUE' : 'FALSE'), say('duration', fact.still ? last : Math.floor(asset.duration / speed * own.value + 0.01)), rate(own.base, own.ntsc),
      say('start', comes ? -1 : from), say('end', goes ? -1 : to), say('in', Math.max(0, begin)), say('out', last), fileOf(one), kind === 'audio' ? tag('sourcetrack', {}, say('mediatype', 'audio'), say('trackindex', side)) : '',
      speed === 1 ? '' : tag('filter', {}, tag('effect', {}, say('name', 'Time Remap'), say('effectid', 'timeremap'), say('effectcategory', 'motion'), say('effecttype', 'motion'), say('mediatype', kind), parameter('variablespeed', 'variablespeed', 0, 0, 1), parameter('speed', 'speed', round(speed * 100), -100000, 100000), parameter('reverse', 'reverse', 'FALSE'), parameter('frameblending', 'frameblending', 'FALSE'))),
      spot ? [effect('basic', 'Basic Motion', 'video', parameter('scale', 'Scale', round(spot.size * 100), 0, 1000), parameter('rotation', 'Rotation', round(spot.angle, 3), -8640, 8640), parameter('center', 'Center', [say('horiz', round(spot.x / width, 6)), say('vert', round(spot.y / height, 6))])),
        spot.crop.some(Boolean) ? effect('crop', 'Crop', 'video', ['left', 'top', 'right', 'bottom'].map((edge, index) => parameter(edge, edge, round(spot.crop[index] * 100), 0, 100))) : '',
        spot.opacity < 1 ? effect('opacity', 'Opacity', 'video', parameter('opacity', 'opacity', round(spot.opacity * 100), 0, 100)) : ''] : '',
      kind === 'audio' && one.volume !== 1 ? effect('audiolevels', 'Audio Levels', 'audio', parameter('level', 'Level', round(Math.min(3.98107, one.volume), 5), 0, 3.98107)) : '', links);
  }
  const title = (one) => {
    const { color, font, scale, x, y } = textStyle(one.title);
    return tag('generatoritem', { id: one.id }, say('name', one.title.text.split('\n')[0].slice(0, 60)), say('enabled', one.on ? 'TRUE' : 'FALSE'), say('duration', one.to - one.from), rate(), say('start', one.from), say('end', one.to), say('in', 0), say('out', one.to - one.from), say('alphatype', 'black'),
      tag('effect', {}, say('name', 'Text'), say('effectid', 'Text'), say('effectcategory', 'Text'), say('effecttype', 'generator'), say('mediatype', 'video'), parameter('str', 'Text', one.title.text), parameter('fontname', 'Font', font), parameter('fontsize', 'Size', round(36 * scale / 100, 1), 0, 1000),
        parameter('fontcolor', 'Font Color', [say('alpha', 255), ...['red', 'green', 'blue'].map((part, index) => say(part, parseInt(color.slice(1 + index * 2, 3 + index * 2), 16)))]), parameter('origin', 'Origin', [say('horiz', round((x - 50) / 100)), say('vert', round((y - 50) / 100))])));
  };
  const cross = ({ first, last }) => tag('transitionitem', {}, say('start', first), say('end', last), say('alignment', 'center'), rate(), tag('effect', {}, say('name', 'Cross Dissolve'), say('effectid', 'Cross Dissolve'), say('effectcategory', 'Dissolve'), say('effecttype', 'transition'), say('mediatype', 'video')));
  const linkOf = (one, kind, side, index) => tag('link', {}, say('linkclipref', `${one.id}-${kind}${side}`), say('mediatype', kind), say('trackindex', index), say('clipindex', 1));
  // The lowest row comes first.
  const pictures = rows.filter(({ kind }) => kind !== 'audio').toReversed();
  const sounds = rows.filter(({ kind, clips }) => kind !== 'title' && clips.some(({ heard }) => heard));
  const linked = (one) => one.look && one.heard ? [linkOf(one, 'video', 1, 1), ...Array.from({ length: one.fact.sides }, (_, side) => linkOf(one, 'audio', side + 1, side + 1))] : [];
  const video = pictures.map(({ clips }) => tag('track', {}, clips.flatMap((one) => { const blend = before(one.id); return [...(blend ? [cross(blend)] : []), one.title ? title(one) : item(one, 'video', 1, linked(one))]; }), say('enabled', 'TRUE'), say('locked', 'FALSE')));
  const audio = sounds.flatMap(({ clips }) => {
    const heard = clips.filter((one) => one.heard);
    return Array.from({ length: Math.max(...heard.map(({ fact }) => fact.sides)) }, (_, side) => tag('track', { currentExplodedTrackIndex: side, totalExplodedTrackCount: 2, premiereTrackType: 'Stereo' },
      heard.filter(({ fact }) => fact.sides > side).map((one) => item(one, 'audio', side + 1, linked(one))), say('enabled', 'TRUE'), say('locked', 'FALSE'), say('outputchannelindex', side + 1)));
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n${tag('xmeml', { version: 5 }, tag('sequence', { id: 'sequence-1' }, say('name', name), say('duration', length), rate(), tag('timecode', {}, rate(), say('string', '00:00:00:00'), say('frame', 0), say('displayformat', 'NDF')),
    markers.map(({ at, name: words }) => tag('marker', {}, say('name', words), say('comment', ''), say('in', at), say('out', -1))),
    tag('media', {}, tag('video', {}, tag('format', {}, tag('samplecharacteristics', {}, rate(), say('width', width), say('height', height), say('anamorphic', 'FALSE'), say('pixelaspectratio', 'square'), say('fielddominance', 'none'))), video),
      tag('audio', {}, say('numOutputChannels', 2), tag('format', {}, tag('samplecharacteristics', {}, say('depth', 16), say('samplerate', 48000))), audio))))}\n`;
}

// The main video only: one line for every cut. The timeline starts at one hour, as usual on tape.
function edl(name, { rows, blends, fps, markers }) {
  const clean = (text) => String(text).replace(/\s+/g, ' ');
  const lines = [`TITLE: ${clean(name).slice(0, 70)}`, 'FCM: NON-DROP FRAME', ''];
  const code = (frames) => timeCode(Math.max(0, frames), fps);
  const [hour, clips] = [3600 * fps, rows.find(({ id }) => id === 'main')?.clips.filter(({ on }) => on) ?? []];
  const source = (one, frames) => { const { fact, inside, speed } = one; return fact.still ? frames : Math.round((inside + (fact.first ? fact.first / fact.rate.value : 0)) * fps) + Math.round(frames * speed); };
  let left;
  clips.forEach((one, index) => {
    const number = String(index + 1).padStart(3, '0');
    const [comes, goes] = [blends.find(({ from, to }) => to === one.id && from === left?.id), blends.find(({ from, to }) => from === one.id && to === clips[index + 1]?.id)];
    const [from, to] = [comes?.first ?? one.from, goes?.first ?? one.to];
    const line = (item, way, first, last, a, b) => `${number}  AX       ${item.heard ? 'AA/V ' : 'V    '} ${way.padEnd(8)} ${code(first)} ${code(last)} ${code(hour + a)} ${code(hour + b)}`;
    if (comes) { const at = source(left, from - left.from); lines.push(line(left, 'C', at, at, from, from)); }
    lines.push(line(one, comes ? `D    ${String(comes.last - comes.first).padStart(3, '0')}` : 'C', source(one, from - one.from), source(one, to - one.from), from, to));
    if (one.speed !== 1) lines.push(`M2   AX       ${(one.speed * fps).toFixed(1).padStart(5, '0')}                ${code(source(one, from - one.from))}`);
    lines.push(...(comes ? [`* FROM CLIP NAME: ${clean(left.asset.name)}`, `* TO CLIP NAME: ${clean(one.asset.name)}`] : [`* FROM CLIP NAME: ${clean(one.asset.name)}`]));
    for (const { at, name: words } of markers) if (at >= from && at < to) lines.push(`* LOC: ${code(hour + at)} GREEN   ${clean(words)}`);
    lines.push('');
    left = one;
  });
  return lines.join('\r\n');
}

const writers = { fcpxml: [fcpxml, 'fcpxml'], xmeml: [xmeml, 'xml'], edl: [edl, 'edl'] };
const programs = { fcpxml: 'Final Cut Pro: File, Import, XML.\r\nDaVinci Resolve: File, Import, Timeline.', xmeml: 'Premiere Pro: File, Import.\r\nDaVinci Resolve: File, Import, Timeline.', edl: 'DaVinci Resolve: File, Import, Timeline. Most other programs: Import, EDL.' };

async function writeHandover({ project, assets, format, fps, media, compare, destination, signal, advance, movie, roomCheck = async () => {} }) {
  await freeFolder(destination);
  const used = new Set(evaluate(project).entries.map(({ clip }) => clip.assetId).filter((id) => assets.has(id)));
  const facts = new Map(await Promise.all([...used].map(async (id) => [id, await factsOf(assets.get(id))])));
  const names = new Map();
  const taken = new Set();
  for (const id of used) {
    const { name, ext } = path.parse(assets.get(id).name || assets.get(id).file);
    const ending = path.extname(assets.get(id).file) || ext;
    const stem = (ext.toLowerCase() === ending.toLowerCase() ? name : name + ext).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '') || 'File';
    let next = `${stem}${ending}`;
    for (let turn = 2; taken.has(next.toLowerCase()); turn++) next = `${stem} ${turn}${ending}`;
    taken.add(next.toLowerCase());
    names.set(id, next);
  }
  const sizes = new Map(await Promise.all([...used].map(async (id) => [id, (await fs.stat(assets.get(id).file)).size])));
  const total = [...sizes.values()].reduce((sum, size) => sum + size, 0);
  if (media) await roomCheck(path.dirname(destination), total, 'The media');
  const output = path.join(path.dirname(destination), `.cutroom-${randomUUID()}`);
  const place = (id) => media ? path.join(destination, 'Media', names.get(id)) : assets.get(id).file;
  const [write, ending] = writers[format];
  const share = compare ? 0.4 : 0.97;
  try {
    await fs.mkdir(output);
    if (signal?.aborted) throw new Error('Operation cancelled.');
    await fs.writeFile(path.join(output, `Timeline.${ending}`), write(project.name || 'Cutroom', plain(project, assets, facts, fps), place));
    const lost = lostParts(project, assets, format);
    await fs.writeFile(path.join(output, 'Read me first.txt'), `\ufeff${[`${project.name}, a timeline from Cutroom`, '', 'How to open it', programs[format], '', ...(media ? ['The files are in the folder “Media”. If the other program does not find them, for example on another computer, show it that folder.', ''] : ['The timeline points to the files where they are on this computer.', '']),
      ...(compare ? ['“Finished video.mp4” shows how it looks in Cutroom.', ''] : []), 'What does not come along', ...(lost.length ? lost.map((one) => `- ${one}`) : ['Nothing is missing.']), '', untested, ''].join('\r\n')}`);
    if (media) {
      await fs.mkdir(path.join(output, 'Media'));
      let done = 0;
      for (const id of used) {
        // Copied piece by piece, so that stopping does not have to wait for a large file.
        const from = await fs.open(assets.get(id).file);
        const to = await fs.open(path.join(output, 'Media', names.get(id)), 'wx');
        try {
          const piece = Buffer.allocUnsafe(4 << 20);
          for (;;) {
            if (signal?.aborted) throw new Error('Operation cancelled.');
            const { bytesRead } = await from.read(piece, 0, piece.length);
            if (!bytesRead) break;
            await to.write(piece, 0, bytesRead);
            done += bytesRead;
            advance(done / total * share);
          }
        } finally { await from.close(); await to.close(); }
      }
    }
    if (compare) await movie(path.join(output, 'Finished video.mp4'), { advance: (part) => advance((media ? share : 0) + part * (0.98 - (media ? share : 0))) });
    if (signal?.aborted) throw new Error('Operation cancelled.');
    await moveInto(output, destination);
    advance(1);
  } finally { await fs.rm(output, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {}); }
}

module.exports = { edl, factsOf, fcpxml, framesOf, plain, rateOf, writeHandover, xmeml };
