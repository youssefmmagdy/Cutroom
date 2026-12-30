// Checks every value of a project before it is saved or opened, and saves what it can of a damaged one.
const captionEngine = require('./captions.cjs');
const { cleanSecond, cleanShow, languageNames } = require('../renderer/caption-second.js');
const { titlePresets, captionWords, normalizeCaptionAppearance, projectCaptionAppearance } = require('../renderer/caption-styles.js');
const { cleanCount } = require('../renderer/counting.js');
const { cleanShape } = require('../renderer/shape-items.js');
const { cleanKeys, fromKeyframes, keyLimits } = require('../renderer/keyframes.js');
const { cleanCams, cleanCurve, cleanFollow, cleanItemInfo, cleanMarkers, cleanRange, cleanWork, clipFades, colorProperties, frameRates, isFrozen, isLayerKind, layerPresets, legacyTracks, roomFor, speedLimits, defaultCanvas, defaultZoom,
  mainTrackId, neutralColor, pacedEffects, paceLimits, pictureLooks, sourceLimit, storedTransitions, transitionKinds, validBackground, volumeLimit, zoomProperties } = require('../renderer/project-model.js');
const { cleanMoving } = require('../renderer/moving-pictures.js');
const { cleanGrade } = require('../renderer/color-grade.js');
const { shapes } = require('../renderer/shape-library.js');
const { sounds } = require('../renderer/sound-library.js');
const { voiceEffects } = require('../renderer/voice-effects.js');
const { carried, compoundLimit } = require('../renderer/compounds.js');
const { cleanBlend } = require('../renderer/sound-blend.js');
const { cleanLoudness } = require('../renderer/loudness-goals.js');
const { cleanBalance, cleanSides } = require('../renderer/sound-sides.js');
const { cleanTone } = require('../renderer/sound-mix.js');
const { cleanSoundPart } = require('../renderer/sound-rows.js');
const { cleanFolders, cleanMarks } = require('../renderer/media-library.js');
const { cleanRowLook } = require('../renderer/rows.js');
const { cleanMarkColor } = require('../renderer/mark-colors.js');
const { cleanTimelineName, contentOf, timelineLimit } = require('../renderer/timelines.js');

const clipId = (value) => typeof value === 'string' && /^[a-f0-9-]{1,48}$/.test(value);
const assetId = (value) => typeof value === 'string' && /^(?:[a-f0-9]{32}|sample-(?:basalt|surf|headland))$/.test(value) ||
  typeof value === 'string' && (value.startsWith('sound-') && Object.hasOwn(sounds, value.slice(6)) || value.startsWith('shape-') && Object.hasOwn(shapes, value.slice(6)));

// The balance and the tone of a whole row.
function rowSound({ balance, tone, even, soundPart }) {
  const [side, clean] = [cleanBalance(balance), cleanTone(tone)];
  return { ...(side && { balance: side }), ...(clean && { tone: clean }), ...(even === true && { even }), ...(cleanSoundPart(soundPart) && { soundPart }) };
}

function validatedProject(project, registry) {
  const captions = project?.captions ?? [];
  if (!project || typeof project.name !== 'string' || !Array.isArray(project.items) ||
      !Array.isArray(captions) || captions.length > 20000 || project.items.length > 500) {
    throw new Error('This project is invalid or too large.');
  }
  let tracks = project.tracks;
  if (tracks === undefined && Array.isArray(project.clips) && Array.isArray(project.audioClips ?? []) &&
      project.clips.length + (project.audioClips?.length ?? 0) <= 1500) {
    if ((project.audioClips ?? []).some((clip) => !clip || !Number.isFinite(clip.start))) throw new Error('Invalid audio clip.');
    tracks = legacyTracks(project.clips, project.audioClips);
  }
  if (!Array.isArray(tracks) || tracks.length > 1501 || !tracks.some((track) => track?.id === mainTrackId) ||
      tracks.some((track) => !Array.isArray(track?.clips)) ||
      tracks.reduce((sum, track) => sum + track.clips.length, 0) > 1500) throw new Error('This project has invalid tracks.');
  const items = [...new Set(project.items)];
  if (!items.every((id) => assetId(id) && registry.has(id))) throw new Error('This project has invalid media references.');
  const used = new Set(items);
  const clipIds = new Set();
  const maker = (item) => ({ ...(item.by === 'claude' && { by: 'claude' }), ...(clipId(item.group) && { group: item.group }), ...(item.off === true && { off: true }), ...(item.marks && cleanMarkers(item.marks).length && { marks: cleanMarkers(item.marks).filter(({ beat }) => !beat).slice(0, 200) }) });
  function bounded(value, low, high, fallback, name) {
    if (value === undefined) return fallback;
    if (!Number.isFinite(value) || value < low || value > high) throw new Error(`A setting is out of range: ${name} must be a number from ${low} to ${high}.`);
    return value;
  }
  // The color of a clip, or of a layer that adjusts everything beneath it.
  function coloring(clip) {
    const color = clip.color && Object.fromEntries(Object.entries(colorProperties)
      .map(([key, [low, high]]) => [key, bounded(clip.color[key], low, high, neutralColor[key], `color ${key}`)]));
    const grade = cleanGrade(clip.grade);
    return { ...(color && Object.entries(color).some(([key, value]) => value !== neutralColor[key]) && { color }), ...(grade && { grade }) };
  }
  function animated(clip, sound, last) {
    const keys = cleanKeys(clip.keys, keyLimits(clip, sound), last);
    return keys ? { keys } : {};
  }
  function reveal(item, length) {
    return item.reveal > 0 && item.reveal < length ? { reveal: item.reveal } : {};
  }
  function validateClip(clip, kind, timed) {
    if (isLayerKind(kind)) {
      if (!clip || !clipId(clip.id) || clipIds.has(clip.id) || !Object.hasOwn(layerPresets[kind], clip.preset) ||
          !Number.isFinite(clip.in) || !Number.isFinite(clip.out) || clip.out <= clip.in || clip.out - clip.in > 1e6 ||
          !Number.isFinite(clip.start) || clip.start < 0 || !Number.isSafeInteger(Math.round((clip.start + (clip.out - clip.in)) * 1e6)))
        throw new Error(`This project has an invalid ${kind}.`);
      clipIds.add(clip.id);
      // Blur belongs to the masks of pictures. A layer has no picture of its own, so it says which one it follows.
      const seen = pictureLooks({ mask: clip.mask, masks: clip.masks });
      const [mask = {}, ...masks] = [seen.mask, ...seen.masks ?? []].map(({ follow, effect, strength, ...mask } = {}, index) => {
        const { part, ...followed } = cleanFollow((index ? clip.masks[index - 1] : clip.mask)?.follow) ?? {};
        if (mask.shape && followed.path) mask.follow = followed;
        return mask;
      });
      return { id: clip.id, start: clip.start, in: clip.in, out: clip.out, preset: clip.preset, ...animated(clip),
        intensity: bounded(clip.intensity, 0, 1, 1, 'intensity'), ...(clip.opacity !== undefined && { opacity: bounded(clip.opacity, 0, 1, 1, 'opacity') }),
        ...(clip.pace !== undefined && pacedEffects.has(clip.preset) && { pace: bounded(clip.pace, ...paceLimits, 1, 'pace') }), ...(mask.shape && { mask }), ...(masks.length && { masks }), ...maker(clip), ...(clip.preset === 'adjust' && coloring(clip)),
        ...(layerPresets[kind][clip.preset].whole && /^#[a-f\d]{6}$/i.test(clip.ink) && { ink: clip.ink }), ...(clip.preset === 'progress' && clip.edge === 'bottom' && { edge: 'bottom' }),
        ...(clip.preset === 'zoom' && { zoom: Object.fromEntries(Object.entries(zoomProperties)
          .map(([key, [low, high]]) => [key, bounded(clip.zoom?.[key], low, high, defaultZoom[key], `zoom ${key}`)])) }) };
    }
    if (kind === 'title') {
      if (!clip || !clipId(clip.id) || clipIds.has(clip.id) || typeof clip.text !== 'string' ||
          !clip.text.trim() && !cleanShape(clip.shape) || clip.text.length > 1000 || !Number.isFinite(clip.in) ||
          !Number.isFinite(clip.out) || clip.out <= clip.in || !Number.isFinite(clip.start) || clip.start < 0 ||
          !Number.isSafeInteger(Math.round((clip.start + (clip.out - clip.in)) * 1e6)))
        throw new Error('This project has an invalid title.');
      clipIds.add(clip.id);
      return { id: clip.id, start: clip.start, in: clip.in, out: clip.out, text: clip.text, ...animated(clip),
        preset: Object.hasOwn(titlePresets, clip.preset ?? '') ? clip.preset : 'hook',
        ...reveal(clip, clip.out - clip.in), ...maker(clip), ...(cleanFollow(clip.follow) && { follow: cleanFollow(clip.follow) }), ...(cleanCount(clip.count) && { count: cleanCount(clip.count) }), ...(cleanShape(clip.shape) && { shape: cleanShape(clip.shape) }),
        appearance: normalizeCaptionAppearance(clip.appearance) };
    }
    const asset = registry.get(clip?.assetId);
    if (!clip || !clipId(clip.id) || clipIds.has(clip.id) || !used.has(clip.assetId) ||
        (kind === 'video' ? !['video', 'image'].includes(asset?.kind) : !asset?.hasAudio && !asset?.missing) ||
        !Number.isFinite(clip.in) || !Number.isFinite(clip.out) || clip.in < 0 || clip.out <= clip.in ||
        clip.out > sourceLimit(clip, asset) + 0.002 ||
        isFrozen(clip) && (kind !== 'video' || !Number.isFinite(clip.freeze) || clip.freeze < 0 || clip.freeze > asset.duration + 0.002) ||
        !Number.isFinite(clip.volume) || clip.volume < 0 || clip.volume > volumeLimit) throw new Error('This project has an invalid clip.');
    clipIds.add(clip.id);
    const result = { id: clip.id, assetId: clip.assetId, in: clip.in, out: clip.out, volume: clip.volume, muted: Boolean(clip.muted), ...maker(clip) };
    if (isFrozen(clip)) result.freeze = clip.freeze;
    if (clip.speed !== undefined) result.speed = bounded(clip.speed, ...speedLimits, 1, 'speed');
    const curve = !isFrozen(clip) && asset.kind !== 'image' && cleanCurve(clip.curve);
    if (curve) { result.curve = curve; delete result.speed; }
    if (clip.fadeIn !== undefined || clip.fadeOut !== undefined) {
      const fades = clipFades({ ...result, fadeIn: bounded(clip.fadeIn, 0, 1e6, 0, 'fade_in'), fadeOut: bounded(clip.fadeOut, 0, 1e6, 0, 'fade_out') });
      if (fades.fadeIn || fades.fadeOut) Object.assign(result, fades);
    }
    if (clip.preservePitch === false) result.preservePitch = false;
    if (clip.voice === true && asset.hasAudio) result.voice = true;
    if (Object.hasOwn(voiceEffects, clip.voiceEffect ?? '') && asset.hasAudio) result.voiceEffect = clip.voiceEffect;
    if (clip.level === true && asset.hasAudio) result.level = true;
    if (asset.hasAudio && cleanTone(clip.tone)) result.tone = cleanTone(clip.tone);
    if (asset.hasAudio) Object.assign(result, { ...(cleanBalance(clip.balance) && { balance: cleanBalance(clip.balance) }), ...(cleanSides(clip.sides) && { sides: clip.sides }) });
    if (cleanBlend(clip.soundBlend) && asset.hasAudio) result.soundBlend = cleanBlend(clip.soundBlend);
    // Version 1.12 kept only reversed clips.
    const origin = clip.source ?? clip.reversed;
    const work = cleanWork(clip.reversed ? { reverse: true } : clip.work);
    if (work && origin && used.has(origin.assetId) && Number.isFinite(origin.in) && Number.isFinite(origin.out) && origin.in >= 0 && origin.out > origin.in)
      Object.assign(result, { source: { assetId: origin.assetId, in: origin.in, out: origin.out }, work });
    if (cleanCams(clip.cams, (id) => used.has(id))) result.cams = cleanCams(clip.cams, (id) => used.has(id));
    if (clipId(clip.take)) result.take = clip.take;
    if (clip.transform && kind === 'video') {
      const t = clip.transform;
      const own = (key, low, high, fallback) => bounded(t[key], low, high, fallback, `transform ${key}`);
      result.transform = { x: own('x', -2, 2, 0), y: own('y', -2, 2, 0),
        scale: own('scale', 0.05, 4, 1), tall: own('tall', 0.05, 20, 1), angle: own('angle', -360, 360, 0), opacity: own('opacity', 0, 1, 1),
        fit: t.fit === 'fill' ? 'fill' : 'fit', flipX: Boolean(t.flipX), flipY: Boolean(t.flipY),
        left: own('left', 0, 0.95, 0), top: own('top', 0, 0.95, 0),
        right: own('right', 0, 0.95, 0), bottom: own('bottom', 0, 0.95, 0) };
      if (result.transform.left + result.transform.right >= 1 || result.transform.top + result.transform.bottom >= 1)
        throw new Error('Crop must leave part of the picture visible.');
    }
    if (kind === 'video' && asset.kind === 'image' && cleanMoving(clip.moving)) result.moving = cleanMoving(clip.moving);
    if (kind === 'video') Object.assign(result, pictureLooks(clip));
    if (kind === 'video') Object.assign(result, coloring(clip));
    let { keys } = clip;
    // Up to version 10 one keyframe held several values.
    if (kind === 'video' && clip.keyframes !== undefined) {
      if (!Array.isArray(clip.keyframes) || clip.keyframes.length > 200 || clip.keyframes.some((point, index, all) => !Number.isFinite(point?.time) || index && point.time <= all[index - 1].time)) throw new Error('Invalid clip keyframes.');
      const old = fromKeyframes({ id: clip.id, assetId: clip.assetId, keyframes: clip.keyframes, transform: result.transform });
      if (old.transform) result.transform = old.transform;
      for (const key of ['x', 'y', 'scale', 'opacity']) bounded(result.transform?.[key], ...keyLimits(result)[key], 0, `transform ${key}`);
      keys = { ...keys, ...old.keys };
    }
    Object.assign(result, animated({ ...result, keys }, kind === 'audio', sourceLimit(clip, asset) + 0.002));
    if (timed) {
      if (!Number.isFinite(clip.start) || clip.start < 0 || !Number.isSafeInteger(Math.round((clip.start + clip.out) * 1e6))) {
        throw new Error('A clip has an invalid timeline position.');
      }
      result.start = clip.start;
    }
    return result;
  }
  const trackIds = new Set();
  tracks = tracks.map((track) => {
    const main = track.id === mainTrackId;
    if (trackIds.has(track.id) || (!main && !clipId(track.id)) || !['video', 'audio', 'title', 'filter', 'effect'].includes(track.kind) ||
        main && track.kind !== 'video') throw new Error('This project has an invalid track.');
    trackIds.add(track.id);
    const clips = track.clips.map((clip) => validateClip(clip, track.kind, !main));
    if (!main && clips.some((clip) => !roomFor(clips, clip))) throw new Error('Clips on the same track overlap.');
    return { id: track.id, kind: track.kind, name: String(track.name || (main ? 'Main video' : track.kind)).slice(0, 60),
      locked: Boolean(track.locked), hidden: track.kind !== 'audio' && Boolean(track.hidden),
      muted: !isLayerKind(track.kind) && Boolean(track.muted),
      ...(['video', 'audio'].includes(track.kind) && Number.isFinite(track.volume) && track.volume !== 1 && { volume: Math.max(0, Math.min(volumeLimit, track.volume)) }), ...(['video', 'audio'].includes(track.kind) && rowSound(track)), ...cleanRowLook(track), clips };
  });
  // A blend with a clip that is gone goes too.
  for (const { clips } of tracks) for (const clip of clips) if (clip.soundBlend && !clips.some(({ id }) => id === clip.soundBlend.to)) delete clip.soundBlend;
  const config = project.canvas ?? defaultCanvas;
  const mode = ['source', 'portrait', 'landscape', 'square', 'social', 'custom'].includes(config.mode) ? config.mode : 'source';
  const canvas = { mode, width: Math.round(bounded(config.width, 16, 4096, 1920, 'canvas width') / 2) * 2,
    height: Math.round(bounded(config.height, 16, 4096, 1080, 'canvas height') / 2) * 2,
    background: validBackground(config.background) ? config.background.startsWith('#') ? config.background.toLowerCase() : config.background : defaultCanvas.background };
  const cueIds = new Set();
  function validateCue(cue) {
    if (!cue || !clipId(cue.id) || cueIds.has(cue.id) || !Number.isFinite(cue.start) || cue.start < 0 ||
        !Number.isSafeInteger(Math.round(cue.end * 1e6)) || cue.end <= cue.start ||
        typeof cue.text !== 'string' || cue.text.length > 1000 || !cue.text.trim()) throw new Error('This project has an invalid caption.');
    cueIds.add(cue.id);
    const words = captionWords(cue);
    const second = cleanSecond(cue.second);
    return { id: cue.id, start: cue.start, end: cue.end, text: cue.text, ...(second && { second }), ...maker(cue),
      ...reveal(cue, cue.end - cue.start), ...(words.length && { words }),
      ...(cue.appearance && { appearance: normalizeCaptionAppearance(cue.appearance) }) };
  }
  const captionAppearance = projectCaptionAppearance(project);
  const transitions = project.transitions ?? [];
  const transitionCuts = new Set();
  if (!Array.isArray(transitions) || transitions.length > 1500 || transitions.some((edit) => {
    if (!edit || !clipId(edit.from) || !clipId(edit.to) || transitionCuts.has(edit.from) ||
        !Object.hasOwn(transitionKinds, edit.kind ?? '') || !Number.isFinite(edit.duration) || edit.duration < 0.08 || edit.duration > 2) return true;
    transitionCuts.add(edit.from);
    return false;
  })) throw new Error('This project has an invalid transition.');
  const markers = cleanMarkers(project.markers);
  const range = cleanRange(project.range);
  const loudness = cleanLoudness(project.loudness);
  const folders = cleanFolders(project.folders, clipId);
  const itemInfo = cleanItemInfo(project.itemInfo, (id) => used.has(id) && registry.get(id), (info) => cleanMarks(info, folders));
  // What is inside compound clips is a project like this one. Those that no clip shows any more go.
  let compounds = [];
  if (project.compounds !== undefined) {
    if (!Array.isArray(project.compounds) || project.compounds.length > compoundLimit || project.compounds.some((entry) => !entry || !clipId(entry.id) || !assetId(entry.assetId) || !Array.isArray(entry.project?.tracks) || !entry.project.tracks.every((track) => Array.isArray(track?.clips))) ||
        new Set(project.compounds.map(({ id }) => id)).size !== project.compounds.length) throw new Error('This project has invalid compound clips.');
    compounds = carried({ compounds: project.compounds }, [...tracks, ...Array.isArray(project.timelines) ? project.timelines.flatMap((entry) => Array.isArray(entry?.tracks) ? entry.tracks.filter((track) => Array.isArray(track?.clips)) : []) : []]).compounds.map((entry) => {
      const { compounds: none, timelines, ...inside } = entry.project;
      const name = String(entry.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Compound clip';
      if (!used.has(entry.assetId) || !Array.isArray(inside.items) || inside.items.some((id) => !used.has(id))) throw new Error('A compound clip needs a file that is not part of this project.');
      return { id: entry.id, name, assetId: entry.assetId, ...(entry.length > 0 && entry.length < 1e6 && { length: entry.length }), ...(entry.stale === true && { stale: true }), project: validatedProject({ ...inside, name }, registry) };
    });
  }
  const timelines = checkedTimelines(project, items, registry);
  return { name: project.name.trim().slice(0, 100) || 'Untitled project', items, ...(itemInfo && { itemInfo }), ...(folders.length && { folders }), ...(markers.length && { markers }), ...(cleanMarkColor(project.chapterColor) && { chapterColor: project.chapterColor }), ...(range && { range }), ...(loudness && { loudness }), ...(frameRates.includes(project.fps) && { fps: project.fps }), ...(compounds.length && { compounds }), ...(timelines && { timelines }),
    tracks, canvas, rippleOthers: Boolean(project.rippleOthers),
    transitions: storedTransitions({ tracks, transitions }, registry),
    captions: captions.map(validateCue).sort((a, b) => a.start - b.start),
    captionLanguage: captionEngine.languages.has(project.captionLanguage) ? project.captionLanguage : 'auto',
    captionStyle: captionAppearance.style,
    captionLayout: captionAppearance.layout,
    ...(project.captionAppearance && { captionAppearance }), ...(cleanShow(project.captionShow) && { captionShow: project.captionShow }),
    ...(Object.hasOwn(languageNames, project.captionSecond ?? '') && { captionSecond: project.captionSecond }) };
}

// The other timelines of a project. Each follows the same rules as the open one, which has only its place and its name in the list.
function checkedTimelines({ timelines }, items, registry) {
  if (timelines === undefined) return undefined;
  if (!Array.isArray(timelines) || timelines.length > timelineLimit || timelines.some((entry) => !entry || !clipId(entry.id)) ||
      new Set(timelines.map(({ id }) => id)).size !== timelines.length || timelines.filter(({ open }) => open === true).length !== 1) throw new Error('This project has invalid timelines.');
  if (timelines.length < 2) return undefined;
  return timelines.map(({ id, name, open, time, zoom, timelines: none, ...entry }, index) => {
    const named = { id, name: cleanTimelineName(name) || `Timeline ${index + 1}` };
    if (open === true) return { ...named, open };
    return { ...named, ...(time > 0 && time < 1e6 && { time }), ...(zoom >= 0 && zoom <= 100 && { zoom }), ...contentOf(validatedProject({ ...entry, name: named.name, items, itemInfo: undefined, folders: undefined, compounds: undefined }, registry)) };
  });
}

// What a clip loses first when one of its settings is damaged, in words.
const extras = { keyframes: 'the keyframes', keys: 'the keyframes', color: 'the color', grade: 'the color grade', transform: 'the position', mask: 'the mask', speed: 'the speed', curve: 'the speed curve', fadeIn: 'the fades', fadeOut: 'the fades',
  zoom: 'the zoom', intensity: 'the strength', appearance: 'the style', words: 'the word times', volume: 'the volume' };
const needed = new Set(['id', 'assetId', 'in', 'out', 'start', 'text', 'preset', 'freeze', 'end']);
const short = (text) => { const line = String(text ?? '').replace(/\s+/g, ' ').trim(); return line.length > 40 ? `${line.slice(0, 39)}…` : line; };
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// Opens as much as possible of a damaged project. `left` names, in words, what had to stay out.
function repairedProject(project, registry) {
  try { return { project: validatedProject(project, registry), left: [] }; } catch {}
  if (!project || typeof project !== 'object' || Array.isArray(project)) throw new Error('This is not a readable Cutroom project.');
  const left = [];
  const works = (value) => { try { validatedProject(value, registry); return true; } catch { return false; } };
  const plain = { id: mainTrackId, kind: 'video', name: 'Main video', clips: [] };
  const base = { name: typeof project.name === 'string' ? project.name : 'Untitled project', tracks: [plain],
    items: [...new Set(Array.isArray(project.items) ? project.items : [])].filter((id) => assetId(id) && registry.has(id)).slice(0, 500) };
  for (const [key, name] of Object.entries({ canvas: 'the canvas size', markers: 'the markers', folders: '', itemInfo: '', range: '', fps: '', rippleOthers: '', captionLanguage: '', captionStyle: 'the caption style', captionLayout: 'the caption position', captionAppearance: 'the caption look' })) {
    if (project[key] === undefined) continue;
    if (works({ ...base, [key]: project[key] })) base[key] = project[key];
    else if (name) left.push(name);
  }
  // A compound clip whose inside is damaged stays as an ordinary video.
  const insides = (Array.isArray(project.compounds) ? project.compounds : []).slice(0, compoundLimit);
  const shows = (list) => ({ ...base, compounds: list, tracks: [plain, { id: 'c0', kind: 'video', name: 'Test', clips: list.flatMap(({ assetId: id }, index) => registry.get(id)?.kind === 'audio' ? [] : [{ id: `c${index + 1}`, assetId: id, start: index, in: 0, out: 0.05, volume: 1, muted: false }]) }] });
  base.compounds = [];
  for (const entry of insides) if (works(shows([...base.compounds, entry]))) base.compounds.push(entry); else left.push(`the inside of ${short(entry?.name) ? `“${short(entry.name)}”` : 'a compound clip'}`);
  if (!base.compounds.length) delete base.compounds;
  // Each of the other timelines is saved as far as possible, like the open one below.
  const others = (Array.isArray(project.timelines) ? project.timelines : []).filter((entry) => entry && clipId(entry.id)).slice(0, timelineLimit);
  const openOne = others.find(({ open }) => open === true);
  const rescued = !openOne ? [] : others.filter((entry, index) => others.findIndex(({ id }) => id === entry.id) === index && (entry === openOne || entry.open !== true)).map(({ id, name, open, time, zoom, ...entry }) => {
    if (open) return { id, name, open };
    const saved = repairedProject({ ...entry, timelines: undefined, compounds: undefined, name: short(name) || 'Timeline', items: base.items }, registry);
    left.push(...saved.left.map((what) => `${what} (${saved.project.name})`));
    return { id, name, ...contentOf(saved.project) };
  });
  // The whole item, or the item without its damaged setting, or nothing.
  function rescue(item, name, fits) {
    if (!item || typeof item !== 'object') { left.push(name); return null; }
    if (fits(item)) return item;
    const optional = Object.keys(item).filter((key) => !needed.has(key));
    const without = (keys) => Object.fromEntries(Object.entries(item).filter(([key]) => !keys.includes(key)).concat(keys.includes('volume') ? [['volume', 1]] : []));
    for (const key of [...optional, 'volume']) if (fits(without([key]))) { left.push(`${extras[key] ?? 'one setting'} of ${name}`); return without([key]); }
    if (fits(without([...optional, 'volume']))) { left.push(`the settings of ${name}`); return without([...optional, 'volume']); }
    left.push(name);
    return null;
  }

  let source = Array.isArray(project.tracks) ? project.tracks : null;
  if (!source) try { source = legacyTracks(Array.isArray(project.clips) ? project.clips : [], Array.isArray(project.audioClips) ? project.audioClips : []); } catch { source = []; }
  const tracks = [];
  const ids = new Set();
  for (const track of source) {
    if (!track || typeof track !== 'object') { left.push('one row'); continue; }
    const main = track.id === mainTrackId;
    const clips = Array.isArray(track.clips) ? track.clips : [];
    const row = short(track.name) || 'one row';
    let shell = { ...track, clips: [] };
    const around = (found) => main ? [{ ...shell, clips: found }] : [plain, { ...shell, clips: found }];
    if (tracks.some(({ id }) => id === track.id) || !works({ ...base, tracks: around([]) })) {
      if (!main || tracks.some(({ id }) => id === mainTrackId)) { left.push(`the row “${row}”${clips.length ? ` with ${clips.length} item${clips.length === 1 ? '' : 's'}` : ''}`); continue; }
      shell = plain;
    }
    const kept = [];
    for (const [index, clip] of clips.entries()) {
      const title = short(registry.get(clip?.assetId)?.name ?? clip?.text);
      const place = Number.isFinite(clip?.start) ? `at ${clock(clip.start)}` : `number ${index + 1}`;
      const good = rescue(clip, `${title ? `“${title}”` : 'one item'} ${place} in “${row}”`, (item) => !ids.has(item.id) && works({ ...base, tracks: around([item]) }) && (main || roomFor(kept, item)));
      if (good) { kept.push(good); ids.add(good.id); }
    }
    tracks.push({ ...shell, clips: kept });
  }
  if (!tracks.some(({ id }) => id === mainTrackId)) tracks.push(plain);

  const cues = new Set();
  const captions = (Array.isArray(project.captions) ? project.captions : []).map((cue) => {
    const good = rescue(cue, `the caption “${short(cue?.text)}”`, (item) => !cues.has(item.id) && works({ ...base, captions: [item] }));
    if (good) cues.add(good.id);
    return good;
  }).filter(Boolean).slice(0, 20000);
  const cuts = new Set();
  const transitions = (Array.isArray(project.transitions) ? project.transitions : []).filter((edit) => {
    const good = edit && !cuts.has(edit.from) && works({ ...base, transitions: [edit] });
    if (good) cuts.add(edit.from); else left.push('one transition');
    return good;
  });
  return { project: validatedProject({ ...base, tracks, captions, transitions, ...(rescued.length > 1 && { timelines: rescued }) }, registry), left };
}

module.exports = { assetId, clipId, repairedProject, validatedProject };
