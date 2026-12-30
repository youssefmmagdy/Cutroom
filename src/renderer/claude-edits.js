// What Claude sees of a project, and the edits it can make. Every edit becomes ordinary timeline items.
// All times here are seconds on the finished timeline.
import { cleanPoints } from './mask-shapes.js';
import { maskIndex, maskJoins, masksOf, mostMasks } from './mask-tools.js';
import { cleanCorners, cornersFor, isFlat, spaceLimits, spaceRest } from './corners.js';
import { cardLimits, cardLooks, cardRest, deviceColors, deviceKinds } from './devices.js';
import { spaceMoves } from './space-moves.js';
import { cardLook, deviceOn, spaceMoveOn } from './form-edits.js';
import { lookMore, readMore, readShape, readWidth, readyShape, shapeCatalog, writeMore, writtenByMore } from './look-edits.js';
import { hasWords } from './shape-items.js';
import { readyShapes } from './shape-ready.js';
import { captionAnimations, captionExits, captionFonts, captionLoops, captionPositions, captionsCollide, captionStyles, installedFonts, letterCases, normalizeCaptionAppearance, textBubbles,
  projectCaptionAppearance, titlePresets, wordMarks } from './caption-styles.js';
import { addTrack, pictureGeometry, transformAt, adjustRipple, blendModes, canvasSize, cleanLoop, cleanMarkers, cleanRange, clipLength, clipLoops, clipMotions, clipSpeed, clipStep, elapsedAt, presetCurve, sourceAfter, sourceAt, speedAt, speedCurves, speedLimits,
  colorAdjustments, colorProperties, defaultCanvas, defaultTransform, evaluate, frameRates, freezeClip, projectRate, isFrozen, isMoving, isLayerKind,
  layerPresets, layerZoom, loopLimits, mainTrackId, maskEffects, maskKinds, maskProperties, motionLimits, neutralColor, newMask,
  picturePlaces, placePicture, workClip, cleanWork, originalClip, roomFor, roundTime, sequence, sourceLimit, trackEntries, transitionKinds,
  cleanFace, cleanOutline, cutPairs, outlineKinds, transitionLimit, validBackground, volumeLimit, withClips, zoomProperties } from './project-model.js';
import { insertPart, insertParts, rowKind } from './source-edits.js';
import { joinClips, slideClip, stretchClip } from './trim-tools.js';
import { onlineFonts } from './font-library.js';
import { allMarks, changeMark, markOnClip } from './markers.js';
import { cleanMarkColor, markColors } from './mark-colors.js';
import { addFolder, foldersOf, markFiles } from './media-library.js';
import { openTimelineId, timelinesOf } from './timelines.js';
import { cleanMoving, movingLimits } from './moving-pictures.js';
import { cleanEase, eases, keyLimit, keyLimits, keyTimes, putKeys, shiftKeys, stillKeys } from './keyframes.js';
import { logs } from './camera-logs.js';
import { cleanGrade, curveChannels, singleColors, wheelTones } from './color-grade.js';
import { hueCurves, pickChanges, pickFrom, pickLimit, skinPick } from './color-tools.js';
import { shapeInks } from './shape-library.js';
import { sounds, startingVolume } from './sound-library.js';
import { groupItems, splitTogether, ungroupItems } from './arrange.js';
import { voiceEffects } from './voice-effects.js';
import { bandLimit, cleanTone, lowerUnder, toneBands, toneTools } from './sound-mix.js';
import { addTextTemplate, addVideoTemplate, textTemplates, videoTemplates } from './templates.js';
import { addMove, moves } from './moves.js';
import { rewordCaption, talkers, timedCaption, timelineWords } from './transcript.js';
import { brandCorners, brandLimits, withBrandLook, withLogo } from './brand.js';
import { applyCaptionLook, captionLooks } from './caption-looks.js';
import { cuesOf, inRhythm, rhythms } from './caption-rhythm.js';
import { captionShows, cleanSecond, secondLimit, secondSizes } from './caption-second.js';
import { keySizes, stackKinds } from './caption-lines.js';
import { cleanCount, usualCount } from './counting.js';
import { cutsToBeats, lineUp, swapMedia } from './cut-tools.js';
import { cameraOf, switchCamera } from './cameras.js';
import { clipLimit, cutTimes } from './cuts.js';
import { withSeparated } from './separate.js';
import { blendLimits, blendLimit, assetSound, nextTouching } from './sound-blend.js';
import { cleanBalance, sideKinds } from './sound-sides.js';
import { cleanLoudness, goalOf, loudnessGoals, peakLimits } from './loudness-goals.js';
import { roomPlaces, withRoom } from './room-tone.js';
import { musicWish, noFit, withMusic } from './music-fit.js';
import { layouts } from './layout-library.js';
import { arrangePictures, defaultSpacing, nextPlaces } from './layouts.js';
import { idList, shortList, unknownLook } from './look-search.js';
import { stickers } from './sticker-library.js';

const round = (value) => Number(value.toFixed(3));
const anchors = Object.fromEntries(captionPositions.map(({ label, alignment }) => [label.toLowerCase(), alignment]));
const anchorName = (alignment) => Object.keys(anchors).find((name) => anchors[name] === alignment);
const lookFields = ['style', 'color', 'line2_color', 'animation', 'exit', 'size', 'x', 'y', 'anchor', 'font', 'bold', 'italic', 'stroke', 'outline', 'box', 'line2_size', 'highlight', 'highlight_kind', 'highlight_color', 'keywords', 'rotation', 'spacing', 'opacity', 'repeat', 'underline', 'letters', 'bubble', 'stack', 'key_size', 'translation', ...lookMore];
// The names that a look has inside a project, where they differ.
const lookNames = { line2_color: 'accent', line2_size: 'accentScale', repeat: 'loop', highlight_kind: 'highlightKind', highlight_color: 'highlightColor', key_size: 'keyScale' };

export const catalog = () => ({
  caption_looks: shortList('caption_looks'), line_stacks: stackKinds,
  caption_rhythms: Object.fromEntries(Object.entries(rhythms).map(([id, { name, detail }]) => [id, `${name}: ${detail}`])),
  word_highlights: wordMarks,
  text_styles: shortList('text_styles'),
  text_animations: Object.keys(captionAnimations), text_exits: Object.keys(captionExits), text_repeats: Object.keys(captionLoops), text_bubbles: Object.keys(textBubbles), voice_effects: idList('voice_effects'),
  drawn_shapes: shapeCatalog(),
  drawn_stickers: { asset: 'shape-<name>-<color>', names: idList('drawn_stickers'), colors: Object.keys(shapeInks) },
  mask_shapes: Object.keys(maskKinds), devices: Object.keys(deviceKinds), device_colors: Object.keys(deviceColors), cards: Object.keys(cardLooks), space_moves: Object.keys(spaceMoves), blend_modes: ['normal', ...Object.keys(blendModes).slice(1)], clip_animations: Object.keys(clipMotions), clip_repeats: Object.keys(clipLoops), speed_curves: Object.keys(speedCurves).filter((key) => key !== 'custom'), fonts: captionFonts, anchors: Object.keys(anchors), title_presets: Object.keys(titlePresets),
  filters: shortList('filters'),
  effects: shortList('effects'), backgrounds: shortList('backgrounds'),
  transitions: shortList('transitions'),
  places: Object.keys(picturePlaces),
  text_templates: shortList('text_templates'),
  moves: shortList('moves'),
  video_templates: shortList('video_templates'), layouts: shortList('layouts'),
  mask_effects: Object.keys(maskEffects),
  stickers: shortList('stickers'),
  sounds: idList('sounds')
});

function fail(message) { throw new Error(message); }

function number(value, name, low = 0, high = 1e6) {
  if (!Number.isFinite(value) || value < low || value > high) fail(`${name} must be a number from ${low} to ${high}.`);
  return value;
}

function known(fields, object, where) {
  for (const key of Object.keys(object)) if (!fields.includes(key)) fail(`${where} has no field "${key}". It takes: ${fields.join(', ')}.`);
}

// Text looks travel as one flat object.
function readLook(look, base) {
  if (!look) return base;
  known(lookFields, look, 'look');
  if (look.style !== undefined && !Object.hasOwn(captionStyles, look.style)) fail(`Unknown text style "${look.style}". Use ${Object.keys(captionStyles).join(', ')}.`);
  if (look.animation !== undefined && !Object.hasOwn(captionAnimations, look.animation)) fail(`Unknown animation "${look.animation}". Use ${Object.keys(captionAnimations).join(', ')}.`);
  if (look.exit !== undefined && !Object.hasOwn(captionExits, look.exit)) fail(`Unknown exit "${look.exit}". Use ${Object.keys(captionExits).join(', ')}.`);
  if (look.anchor !== undefined && !Object.hasOwn(anchors, look.anchor)) fail(`Unknown anchor "${look.anchor}". Use ${Object.keys(anchors).join(', ')}.`);
  if (look.font !== undefined && !installedFonts.has(look.font)) fail(onlineFonts.has(look.font) ? `The font "${look.font}" is not loaded yet.` : `The font "${look.font}" is not on this computer. Use ${captionFonts.join(', ')}, the exact name of another installed font, or one of these, which are loaded when you use them: ${[...onlineFonts.keys()].join(', ')}.`);
  if (look.repeat) {
    known(['kind', 'duration'], look.repeat, 'look.repeat');
    if (!Object.hasOwn(captionLoops, look.repeat.kind ?? '')) fail(`look.repeat.kind must be one of ${Object.keys(captionLoops).join(', ')}.`);
  }
  if (look.letters != null && !Object.hasOwn(letterCases, look.letters)) fail(`look.letters must be ${Object.keys(letterCases).join(', ')}, or null for the letters as they are.`);
  if (look.bubble) {
    known(['shape', 'color'], look.bubble, 'look.bubble');
    if (!Object.hasOwn(textBubbles, look.bubble.shape ?? '')) fail(`look.bubble.shape must be one of ${Object.keys(textBubbles).join(', ')}.`);
  }
  if (look.highlight_kind != null && !Object.hasOwn(wordMarks, look.highlight_kind)) fail(`look.highlight_kind must be one of ${Object.keys(wordMarks).join(', ')}.`);
  if (look.keywords != null && (!Array.isArray(look.keywords) || look.keywords.some((word) => typeof word !== 'string'))) fail('look.keywords must be a list of words.');
  if (look.stack != null && !Object.hasOwn(stackKinds, look.stack)) fail(`look.stack must be one of ${Object.keys(stackKinds).join(', ')}, or null.`);
  if (look.key_size != null) number(look.key_size, 'look.key_size', ...keySizes);
  if (look.translation != null) {
    const { place, size, color } = look.translation;
    known(['place', 'size', 'color', 'font', 'bold'], look.translation, 'look.translation');
    if (place !== undefined && !['above', 'below'].includes(place)) fail('look.translation.place must be above or below.');
    if (size !== undefined) number(size, 'look.translation.size', ...secondSizes);
    if (color != null && !/^#[a-f\d]{6}$/i.test(color)) fail('look.translation.color must look like #ffc83d.');
  }
  for (const key of ['color', 'line2_color', 'outline', 'box', 'highlight_color']) {
    if (look[key] != null && !/^#[a-f\d]{6}$/i.test(look[key])) fail(`${key} must look like #ffc83d.`);
  }
  // A new style starts from its own colors and keeps only the position.
  const start = look.style && look.style !== base.style ? { style: look.style, layout: base.layout } : base;
  const { layout } = start;
  const direct = Object.fromEntries(['color', 'line2_color', 'animation', 'exit', 'font', 'bold', 'italic', 'stroke', 'outline', 'box', 'line2_size', 'highlight', 'highlight_kind', 'highlight_color', 'keywords', 'spacing', 'opacity', 'repeat', 'underline', 'letters', 'bubble', 'stack', 'key_size']
    .filter((key) => look[key] !== undefined).map((key) => [lookNames[key] ?? key, look[key]]));
  if (look.translation !== undefined) direct.second = look.translation && { ...start.second, ...look.translation };
  // Naming how the spoken word is marked turns the marking on.
  if (look.highlight_kind && look.highlight === undefined) direct.highlight = true;
  return normalizeCaptionAppearance({ ...start, ...direct, ...readMore(look, start), layout: { ...layout, ...readWidth(look),
    ...(look.size !== undefined && { scale: look.size }), ...(look.x !== undefined && { x: look.x }), ...(look.y !== undefined && { y: look.y }),
    ...(look.rotation !== undefined && { angle: look.rotation }), ...(look.anchor !== undefined && { alignment: anchors[look.anchor] }) } });
}

function writeLook(appearance) {
  const plain = normalizeCaptionAppearance({ style: appearance.style });
  const { style, layout, accent, accentScale, loop, highlightKind, highlightColor, keyScale, second, ...rest } = appearance;
  const { scale, x, y, alignment, angle } = layout;
  const extra = Object.fromEntries(Object.entries(rest).filter(([key, value]) => value !== plain[key] && !writtenByMore.includes(key)));
  return { style, size: scale, x, y, anchor: anchorName(alignment), ...(angle && { rotation: angle }), ...(loop && { repeat: loop }), ...extra,
    ...(accent !== plain.accent && { line2_color: accent }), ...(accentScale && { line2_size: accentScale }),
    ...(keyScale && { key_size: keyScale }), ...(second && { translation: second }), ...(highlightKind && { highlight_kind: highlightKind }), ...(highlightColor && { highlight_color: highlightColor }), ...writeMore(appearance) };
}

// A number in a text that counts up or down until it is there. `true` is what the app would choose for it.
function readCount(count, words, length) {
  if (count == null || count === false) return {};
  if (count !== true) {
    if (typeof count !== 'object' || Array.isArray(count)) fail('count must be true, or {from, seconds, even, which}. null takes it away.');
    known(['from', 'seconds', 'even', 'which'], count, 'count');
  }
  const which = number(count.which ?? 1, 'count.which', 1, 50);
  const usual = usualCount(words, length, which) ?? fail(`"${words}" has no ${which > 1 ? `number ${which}` : 'number'} that could count. Write the last value into the text.`);
  return { count: cleanCount({ ...usual, ...(count.from !== undefined && { from: number(count.from, 'count.from', -1e12, 1e12) }),
    ...(count.seconds !== undefined && { time: number(count.seconds, 'count.seconds', 0.1, 36000) }), ...(count.even !== undefined && { even: Boolean(count.even) }) }) };
}
const describeCount = ({ from, time, even, which }) => ({ from, seconds: time, ...(even && { even }), ...(which && { which }) });

const mark = (item) => item.by === 'claude' ? { by: 'claude' } : {};
// An item that is switched off keeps its place and is neither seen nor heard.
const switched = ({ off, ...item }, wish = off) => wish ? { ...item, off: true } : item;
// Keyframes have the names that the other fields use. Places and sizes of a text are percents, as in its look.
const keyNames = { rotation: 'angle', size: 'scale' };
const keyName = (clip, name) => typeof clip.text === 'string' ? keyNames[name] ?? name : name;
const shownName = (clip, name) => typeof clip.text === 'string' ? Object.keys(keyNames).find((key) => keyNames[key] === name) ?? name : name;
function describeKeys(clip, start) {
  const times = keyTimes(clip);
  // A path has hundreds of points, and nobody reads them.
  if (times.length > 40) return `${times.length} points for ${Object.keys(clip.keys).join(', ')}, made by the app`;
  return times.map((time) => {
    const here = Object.entries(clip.keys).flatMap(([name, points]) => points.filter((point) => Math.abs(point.time - time) < 0.004).map((point) => [name, point]));
    const ways = Object.fromEntries(here.filter(([, { ease }]) => ease !== undefined).map(([name, { ease }]) => [shownName(clip, name), ease]));
    const same = Object.values(ways).length === here.length && new Set(Object.values(ways).map((ease) => JSON.stringify(ease))).size === 1;
    return { at: round(start + elapsedAt(clip, time)), ...Object.fromEntries(here.map(([name, { value }]) => [shownName(clip, name), value])),
      ...(Object.keys(ways).length && { ease: same ? Object.values(ways)[0] : ways }) };
  });
}
const shorten = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));

function describeClip({ clip, track, start, end }, assets, compounds) {
  const item = { id: clip.id, start: round(start), end: round(end), ...mark(clip), ...(clip.off && { off: true }), ...(clip.group && { group: clip.group.slice(0, 8) }), ...(clip.keys && { animate: describeKeys(clip, start) }) };
  if (track.kind === 'title') return { ...item, text: clip.text, ...(clip.shape && { shape: clip.shape }), ...(clip.reveal && { line2_at: round(start + clip.reveal) }), ...(clip.count && { count: describeCount(clip.count) }), ...(clip.follow && { follows_something: true }), look: writeLook(normalizeCaptionAppearance(clip.appearance)) };
  if (isLayerKind(track.kind)) return { ...item, preset: clip.preset, ...((clip.intensity ?? 1) !== 1 && { intensity: clip.intensity }),
    ...(clip.preset === 'zoom' && { zoom: layerZoom(clip) }), ...(clip.color && { color: clip.color }), ...(clip.grade && { grade: clip.grade }), ...(clip.mask && { mask: describeMask(clip.mask) }), ...(clip.masks && { masks: clip.masks.map(describeMask) }) };
  const asset = assets.get(clip.assetId);
  const color = colorAdjustments(clip);
  const transform = { ...defaultTransform, ...clip.transform };
  const changed = Object.fromEntries(Object.entries(transform).filter(([key, value]) => value !== defaultTransform[key]));
  const compound = compounds?.find(({ assetId }) => assetId === clip.assetId);
  return shorten({ ...item, asset: clip.assetId, name: compound?.name ?? asset?.name, compound_clip: compound && true,
    ...(clip.cams && track.kind === 'video' && { camera: cameraOf(clip) + 1, cameras: clip.cams.map(({ assetId }) => assetId) }), ...(isFrozen(clip) ? { frozen_frame_of_source_at: round(clip.freeze) } : { source_in: round(clip.in), source_out: round(clip.out) }),
    moving: isMoving(clip, asset) ? { pace: 1, ...clip.moving } : undefined,
    speed: clip.curve || clipSpeed(clip) === 1 ? undefined : clipSpeed(clip),
    speed_curve: clip.curve?.map(({ time, speed }) => ({ at: round((time - clip.in) / (clip.out - clip.in)), speed })), volume: asset?.hasAudio && !isFrozen(clip) ? clip.volume : undefined, clean_voice: clip.voice, tone: clip.tone, balance: clip.balance, sides: clip.sides, crossfade: clip.soundBlend?.duration, voice_effect: clip.voiceEffect, reversed: clip.work?.reverse, stabilize: clip.work?.steady, reduce_noise: clip.work?.noise, reduce_flicker: clip.work?.flicker, smooth_slow_motion: clip.work?.smooth ? true : undefined, muted: clip.muted || undefined,
    fade_in: clip.fadeIn || undefined, fade_out: clip.fadeOut || undefined,
    transform: Object.keys(changed).length ? changed : undefined,
    color: Object.entries(neutralColor).some(([key, value]) => color[key] !== value) ? color : undefined, grade: clip.grade,
    mask: clip.mask && describeMask(clip.mask), masks: clip.masks?.map(describeMask), corners: clip.corners, space: clip.space, card: clip.card, device: clip.device, on_a_screen: clip.pin && true, follows_something: clip.follow && true, blend: clip.blend, cutout: clip.key, outline: clip.outline, faces: clip.face && (({ key, ...face }) => face)(clip.face), background_removed: clip.work?.person, separated: clip.work?.only, enter: clip.motionIn, leave: clip.motionOut, repeat: clip.motionLoop, motion_blur: clip.motionBlur });
}

// The way of what a mask follows is long and says nothing by itself.
const describeMask = ({ follow, ...mask }) => ({ ...mask, ...(follow && { follows_something: true }) });

const describeCaption = (cue) => ({ id: cue.id, start: round(cue.start), end: round(cue.end), ...mark(cue), ...(cue.off && { off: true }), text: cue.text, ...(cue.second && { translation: cue.second }),
  ...(cue.reveal && { line2_at: round(cue.start + cue.reveal) }), ...(cue.words && { word_times: true }),
  ...(cue.appearance && { look: writeLook(normalizeCaptionAppearance(cue.appearance)) }) });

export function describeProject(project, assets, { from = 0, to = Infinity } = {}) {
  const { duration, tracks } = evaluate(project);
  const [width, height] = canvasSize(project, assets);
  const inside = ({ start, end }) => end > from && start < to;
  const range = cleanRange(project.range, duration);
  const marks = allMarks(project);
  const folders = new Map(foldersOf(project).map((folder) => [folder.id, folder]));
  const inFolder = (id) => { const folder = folders.get(project.itemInfo?.[id]?.folder); return folder && [folders.get(folder.parent)?.name, folder.name].filter(Boolean).join('/'); };
  return {
    name: project.name, ...(project.timelines && { timelines: project.timelines.map(({ id, name, open }) => ({ id, name, ...(open && { open: true }) })) }), duration: round(duration), canvas: { width, height, background: project.canvas.background, fps: projectRate(project, assets) },
    loudness: (({ goal, peak }) => ({ goal, peak }))(goalOf(project)),
    ...(range && { range: { from: round(range.start), to: round(range.end) } }),
    tracks: tracks.map(({ track, entries }) => ({ track: track.id, name: track.name, kind: track.kind,
      ...(track.volume !== undefined && { volume: track.volume }), ...(track.balance && { balance: track.balance }), ...(track.tone && { tone: track.tone }), ...(track.even && { even_volume: true }), ...(track.locked && { locked: true }), ...(track.hidden && { hidden: true }), ...(track.muted && { muted: true }),
      items: entries.filter(inside).map((entry) => describeClip(entry, assets, project.compounds)) })),
    captions: { default_look: writeLook(projectCaptionAppearance(project)), ...(project.captionShow && { languages: project.captionShow }), items: project.captions.filter(inside).map(describeCaption) },
    transitions: project.transitions.map(({ from: left, to: right, kind, duration: length, sound }) => ({ after: left, before: right, kind, duration: length, blends_sound: Boolean(sound) })),
    ...(marks.length && { markers: marks.filter(({ time, beat }) => !beat && time >= from && time <= to).map(({ time, name, color, note, length, clip }) => name || color || note || length || clip ? shorten({ time, name, color, note, length, on: clip }) : time),
      beats: marks.filter(({ time, beat }) => beat && time >= from && time <= to).map(({ time }) => time) }),
    media: project.items.map((id) => assets.get(id)).filter(Boolean).map(({ id, name, kind, duration: length, width: w, height: h, fps, hasAudio, missing, file, moving }) =>
      shorten({ asset: id, name, kind, moves_for: moving && round(moving.length), file, duration: kind === 'image' ? undefined : round(length), size: kind === 'audio' ? undefined : `${w}x${h}`,
        fps: kind === 'video' ? round(fps) : undefined, sound: kind === 'video' ? hasAudio : undefined, missing: missing || undefined,
        folder: inFolder(id), stars: project.itemInfo?.[id]?.stars, color: project.itemInfo?.[id]?.color, note: project.itemInfo?.[id]?.note }))
  };
}

// The items that differ between two versions of a project, in a few words each.
export function changesBetween(before, after) {
  const list = (project) => new Map([...project.tracks.flatMap((track) => trackEntries(track).map(({ clip, start }) =>
    [clip.id, { value: JSON.stringify([clip, track.id, round(start)]), label: `${track.kind} at ${round(start)}s${clip.text ? ` "${clip.text.replaceAll('\n', ' / ')}"` : ''}` }])),
  ...project.captions.map((cue) => [cue.id, { value: JSON.stringify(cue), label: `caption at ${round(cue.start)}s "${cue.text.replaceAll('\n', ' / ')}"` }])]);
  const [old, now] = [list(before), list(after)];
  const changes = [];
  if (openTimelineId(before) !== openTimelineId(after)) return [`opened the timeline "${timelinesOf(after).find(({ open }) => open)?.name}". What you read before is another timeline`];
  for (const [id, item] of now) {
    if (!old.has(id)) changes.push(`added ${item.label} (${id})`);
    else if (old.get(id).value !== item.value) changes.push(`changed ${item.label} (${id})`);
  }
  for (const [id, item] of old) if (!now.has(id)) changes.push(`removed ${item.label}`);
  if (JSON.stringify([before.canvas, before.fps]) !== JSON.stringify([after.canvas, after.fps])) changes.push('changed the canvas');
  if (JSON.stringify(before.loudness) !== JSON.stringify(after.loudness)) changes.push('changed the loudness goal');
  const rowSound = (project) => JSON.stringify(project.tracks.map(({ id, volume, balance, tone, even }) => [id, volume, balance, tone, even]).sort());
  if (rowSound(before) !== rowSound(after)) changes.push('changed the sound of a track');
  if (JSON.stringify(before.transitions) !== JSON.stringify(after.transitions)) changes.push('changed the transitions');
  if (JSON.stringify(allMarks(before)) !== JSON.stringify(allMarks(after))) changes.push('changed the markers');
  return changes.length > 40 ? [...changes.slice(0, 40), `and ${changes.length - 40} more`] : changes;
}

const clipFields = ['volume', 'tone', 'balance', 'sides', 'muted', 'speed', 'speed_curve', 'moving', 'preserve_pitch', 'clean_voice', 'voice_effect', 'fade_in', 'fade_out', 'place', 'focus', 'transform', 'animate', 'color', 'grade', 'mask', 'masks', 'blend', 'cutout', 'outline', 'corners', 'space', 'space_move', 'card', 'device', 'screen_light', 'enter', 'leave', 'repeat', 'motion_blur'];
const editFields = {
  caption_speech: ['from', 'to', 'rhythm'],
  add_captions: ['captions'],
  add_text: ['text', 'sticker', 'shape', 'start', 'end', 'line2_at', 'count', 'preset', 'look', 'animate', 'track'],
  add_text_template: ['template', 'start', 'end', 'texts'],
  add_video_template: ['template', 'assets'],
  arrange_layout: ['layout', 'ids', 'gap', 'round', 'next'],
  add_move: ['move', 'start', 'texts'],
  add_filter: ['preset', 'start', 'end', 'intensity', 'color', 'grade', 'mask', 'masks', 'animate', 'track'],
  add_effect: ['preset', 'start', 'end', 'intensity', 'zoom', 'mask', 'masks', 'animate', 'track'],
  add_sound: ['sound', 'start', 'end', 'source_in', 'volume', 'tone', 'fade_in', 'fade_out', 'animate', 'track'],
  add_clip: ['asset', 'start', 'end', 'source_in', 'track', 'before', 'move_others', ...clipFields],
  add_logo: ['corner', 'size', 'opacity', 'asset'],
  use_brand: ['font', 'colors'],
  change: ['id', 'off', 'text', 'shape', 'start', 'end', 'translation', 'line2_at', 'count', 'look', 'preset', 'intensity', 'zoom', 'source_in', 'source_out', 'track', 'move_others', ...clipFields],
  remove: ['ids', 'move_others'],
  split: ['id', 'at'],
  insert_part: ['asset', 'source_in', 'source_out', 'at', 'way', 'only', 'track'],
  slide: ['id', 'by'], stretch: ['id', 'start', 'end'], join: ['ids'],
  freeze: ['at', 'length', 'id'],
  group: ['ids'],
  ungroup: ['ids'],
  cut_out: ['pieces'],
  cuts_to_beats: ['beats', 'reach'],
  replace_media: ['id', 'asset', 'source_in'],
  line_up: ['id', 'to', 'shift'],
  switch_camera: ['id', 'camera', 'at', 'to'],
  work: ['id', 'copy', 'work', 'face'], separate: ['id', 'parts'],
  lower_under_speech: ['id', 'speech', 'to', 'fade'],
  crossfade: ['id', 'duration'],
  set_loudness: ['goal', 'peak'],
  fill_room_tone: ['id', 'room'], fit_music: ['id', 'from', 'to', 'plan'],
  set_markers: ['times', 'beats'],
  mark_files: ['assets', 'folder', 'stars', 'color', 'note'], open_timeline: ['timeline'], copy_timeline: ['format', 'name'],
  set_canvas: ['width', 'height', 'background', 'fps'],
  set_transition: ['after', 'kind', 'duration', 'sound'],
  set_caption_look: ['ready', 'rhythm', 'look', 'languages', 'clear_own_looks'],
  set_track: ['track', 'name', 'hidden', 'muted', 'volume', 'balance', 'tone', 'even_volume', 'below', 'above']
};
export const editNames = Object.keys(editFields);

// Applies a list of edits in order. Nothing is kept unless all of them work. `transcripts` are the words that were heard in each
// file. When only the mix of all sounds was heard, `words` are those on the timeline as it is before these edits.
export function applyEdits(original, assets, edits, { transcripts, words } = {}) {
  let project = original;
  const heard = () => words ? project.tracks === original.tracks ? words : [] : transcripts?.size ? timelineWords(talkers(entries(), assets), transcripts) : [];
  const created = [];
  const id = () => crypto.randomUUID();
  const entries = () => project.tracks.flatMap(trackEntries);
  const find = (wanted) => entries().find(({ clip }) => clip.id === wanted) ?? fail(`There is no item with id "${wanted}".`);
  const trackOf = (reference) => project.tracks.find((track) => track.id === reference || track.name === reference);
  const open = (track) => track.locked ? fail(`The track "${track.name}" is locked by the user. Leave it alone or ask them to unlock it.`) : track;

  function span({ start, end }, fallback) {
    number(start, 'start');
    const finish = end ?? (fallback === undefined ? fail('end is required.') : start + fallback);
    number(finish, 'end');
    if (finish - start < 0.03) fail('end must come after start.');
    return { start: roundTime(start), length: roundTime(finish - start) };
  }

  // Finds a free track of the right kind, or makes one. A name that does not exist yet becomes a new track.
  function placeOnTrack(kind, clip, reference) {
    let track = reference === undefined ? undefined : trackOf(reference);
    if (track && track.kind !== kind) fail(`The track "${track.name}" holds ${track.kind} items, not ${kind}.`);
    if (track && track.id !== mainTrackId) open(track);
    if (track && !roomFor(track.clips, clip)) {
      const other = track.clips.map((item) => ({ item, end: item.start + clipLength(item) })).find(({ item, end }) => item.start < clip.start + clipLength(clip) && end > clip.start);
      fail(`The track "${track.name}" already has something from ${round(other.item.start)} to ${round(other.end)}. Pick another time or track.`);
    }
    if (!track && reference === undefined) track = project.tracks.find((lane) => lane.id !== mainTrackId && lane.kind === kind && !lane.locked && !lane.hidden && roomFor(lane.clips, clip));
    if (!track) {
      const result = addTrack(project, kind);
      track = result.track;
      project = result.next;
      if (reference !== undefined) {
        track = { ...track, name: String(reference).slice(0, 60) };
        project = { ...project, tracks: project.tracks.map((lane) => lane.id === track.id ? track : lane) };
      }
    }
    project = withClips(project, track.id, [...track.clips, clip]);
  }

  // Keeps captions, text and sounds in step when the main track gets longer or shorter.
  function ripple(next, boundary, delta, wanted = true) {
    if (!wanted || !delta) return next;
    const moved = adjustRipple({ ...next, rippleOthers: true }, boundary, delta);
    if (!moved) fail('Something on another track is in the way of this change. Move it first, or pass move_others: false.');
    // A look that runs over the change covers it too.
    const tracks = moved.tracks.map((track) => track.kind !== 'filter' || track.locked ? track : { ...track, clips: track.clips.map((clip) => {
      const end = clip.start + clipLength(clip);
      const longer = { ...clip, out: roundTime(clip.out + delta) };
      return clip.start < boundary - 0.000001 && end >= boundary - 0.000001 && longer.out > longer.in && roomFor(track.clips, longer) ? longer : clip;
    }) });
    return { ...moved, tracks, rippleOthers: next.rippleOthers };
  }

  function line2(at, start, end, text) {
    if (at == null) return {};
    if (!text.includes('\n')) fail('line2_at needs a text with two lines, split by a line break.');
    number(at, 'line2_at');
    if (at <= start) return {};
    if (at >= end) fail('line2_at must fall before the end.');
    return { reveal: roundTime(at - start) };
  }

  // A drawn shape, with the look that the ready one of its kind has.
  function addShape(edit, start, length) {
    if (edit.count != null || edit.line2_at != null || edit.preset !== undefined) fail('count, line2_at and preset are not for shapes.');
    const wish = edit.shape ?? {};
    const model = readyShape(wish.ready ?? '') ?? readyShapes.find(({ figure }) => figure.kind === wish.kind);
    const [start_at, point_at] = [wish.start_at, wish.point_at];
    // A line or an arrow between two places stands in the middle between them, unless it is told where.
    const middle = start_at && point_at && { x: (start_at.x + point_at.x) / 2, y: (start_at.y + point_at.y) / 2 };
    const appearance = readLook(edit.look, normalizeCaptionAppearance({ animation: 'none', ...model?.look, layout: { scale: 100, x: 50, y: 50, ...middle, alignment: 5 } }));
    appearance.layout.alignment = 5;
    const shape = readShape(wish, { layout: appearance.layout, canvas: canvasSize(project, assets) });
    const words = hasWords(shape) ? edit.text ?? model?.text ?? '' : '';
    if (!hasWords(shape) && edit.text) fail(`A ${shape.kind} has no words. Use the kinds step or callout, or add the text beside it.`);
    const clip = { id: id(), start, in: 0, out: length, text: words ? text(words) : '', preset: 'hook', by: 'claude', shape, appearance };
    placeOnTrack('title', animate(clip, edit.animate, start), edit.track);
    return [clip.id];
  }
  function text(value) {
    if (typeof value !== 'string' || !value.trim() || value.length > 1000) fail('text must have 1 to 1000 characters.');
    return value;
  }

  function preset(kind, value) {
    if (!Object.hasOwn(layerPresets[kind], value ?? '')) fail(`Unknown ${kind} "${value}". ${unknownLook(`${kind}s`, value)}`);
    return value;
  }

  function zoom(value, base) {
    known(Object.keys(zoomProperties), value, 'zoom');
    return Object.fromEntries(Object.entries(zoomProperties).map(([key, [low, high]]) => [key, value[key] === undefined ? base[key] : number(value[key], `zoom.${key}`, low, high)]));
  }

  // Color sliders and the finer color tools, for a picture or an adjustment layer. Parts of a grade that are left out stay.
  function paintOver(next, edit) {
    if (edit.color !== undefined) {
      known(Object.keys(colorProperties), edit.color ?? {}, 'color');
      Object.assign(next, { keys: undefined }, stillKeys(next, edit.color === null ? ['color'] : Object.keys(edit.color).map((key) => `color.${key}`)));
      next.color = edit.color === null ? undefined : { ...colorAdjustments(next), ...edit.color };
    }
    if (edit.grade === undefined) return;
    const { curves, wheels, colors, lut, log, picks, byColor, vibrance } = edit.grade ?? {};
    known(['curves', 'wheels', 'colors', 'lut', 'log', 'picks', 'byColor', 'vibrance'], edit.grade ?? {}, 'grade');
    if (picks && !(Array.isArray(picks) && picks.length <= pickLimit)) fail(`grade.picks must be a list of up to ${pickLimit} colors, or null.`);
    known(Object.keys(hueCurves), byColor ?? {}, 'grade.byColor');
    if (vibrance) number(vibrance, 'grade.vibrance', -1, 1);
    if (log && !Object.hasOwn(logs, log)) fail(`grade.log must be one of these, or null: ${Object.keys(logs).join(', ')}.`);
    known(Object.keys(curveChannels), curves ?? {}, 'grade.curves');
    known(Object.keys(wheelTones), wheels ?? {}, 'grade.wheels');
    known(Object.keys(singleColors), colors ?? {}, 'grade.colors');
    for (const [name, wheel] of Object.entries(wheels ?? {})) known(['x', 'y', 'level'], wheel ?? {}, `grade.wheels.${name}`);
    for (const [name, color] of Object.entries(colors ?? {})) known(['hue', 'saturation', 'light'], color ?? {}, `grade.colors.${name}`);
    const lines = [['curves', curves], ['byColor', byColor]].flatMap(([part, all]) => Object.entries(all ?? {}).map(([name, points]) => [`${part}.${name}`, points]));
    for (const [name, points] of lines) if (points !== null && !(Array.isArray(points) && points.length > 1 && points.every((point) => Array.isArray(point) && point.length === 2 && point.every((value) => value >= 0 && value <= 1))))
      fail(`grade.${name} must be a list of [in, out] points from 0 to 1, or null.`);
    if (lut) known(['key', 'name', 'strength'], lut, 'grade.lut');
    const old = next.grade ?? {};
    const mixed = (part) => edit.grade[part] === null ? undefined : { ...old[part], ...edit.grade[part] };
    next.grade = edit.grade === null ? undefined : cleanGrade({ curves: mixed('curves'), wheels: mixed('wheels'), colors: mixed('colors'), lut: lut === undefined ? old.lut : lut, log: log === undefined ? old.log : log,
      picks: picks === undefined ? old.picks : picks?.map(readPick), byColor: mixed('byColor'), vibrance: vibrance === undefined ? old.vibrance : vibrance ?? 0 });
  }
  // One color that is changed on its own: named by a color, by "skin" or by the numbers that get_project shows.
  function readPick(pick) {
    known(['color', 'at', 'reach', 'soft', 'skin', ...pickChanges], pick ?? {}, 'grade.picks');
    const hex = /^#([a-f\d]{6})$/i.exec(pick?.color ?? '')?.[1];
    if (pick?.color !== undefined && pick.color !== 'skin' && !hex) fail('grade.picks.color must be a color such as #c03020, or "skin".');
    const start = hex ? pickFrom(Uint8Array.from([0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)).concat(255))) : pick?.color || pick?.skin ? skinPick : {};
    const three = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
    const made = { ...start, ...pick };
    if (![made.at, made.reach].every(three)) fail('Each of grade.picks needs a color, or at and reach: [hue in degrees, saturation, light].');
    for (const name of pickChanges) if (made[name] !== undefined) number(made[name], `grade.picks.${name}`, -1, 1);
    if (made.soft !== undefined) number(made.soft, 'grade.picks.soft', 0, 1);
    return made;
  }

  // The mask of a picture, or of the place where a layer works.
  function maskOver(next, edit, asset) {
    if (edit.masks !== undefined) {
      if (edit.masks !== null && (!Array.isArray(edit.masks) || edit.masks.length > mostMasks - 1)) fail(`masks takes up to ${mostMasks - 1} more masks, or null.`);
      if (edit.masks?.length && !(edit.mask ?? next.mask)) fail('masks are more masks beside mask. Give mask too.');
      const made = (edit.masks ?? []).map((mask) => { const one = {}; maskOver(one, { mask: { ...mask, effect: undefined } }, asset); return one.mask; });
      next.masks = made.length ? made : undefined;
      if (next.keys) next.keys = Object.fromEntries(Object.entries(next.keys).filter(([name]) => !/^mask[2-8]\./.test(name)));
    }
    if (edit.mask === undefined) return;
    if (edit.mask === null) next.masks = undefined;
    const layer = !asset;
    known(['shape', 'invert', ...(layer ? [] : ['effect', 'strength']), 'grow', 'points', 'text', 'font', 'join', 'off', ...Object.keys(maskProperties)], edit.mask ?? {}, 'mask');
    if (edit.mask?.effect && !Object.hasOwn(maskEffects, edit.mask.effect)) fail(`mask.effect must be ${Object.keys(maskEffects).join(' or ')}, or null to show only what is inside.`);
    if (edit.mask?.strength !== undefined) number(edit.mask.strength, 'mask.strength', 0, 1);
    const shape = edit.mask?.shape ?? next.mask?.shape;
    if (edit.mask && !Object.hasOwn(maskKinds, shape ?? '')) fail(`mask.shape must be one of ${Object.keys(maskKinds).join(', ')}.`);
    if (edit.mask?.points !== undefined && !cleanPoints(edit.mask.points)) fail('mask.points takes 3 to 200 points [x, y] or [x, y, inX, inY, outX, outY], from -1 to 1 in the box of the mask.');
    if (edit.mask && shape === 'free' && !(edit.mask.points ?? next.mask?.points)) fail('A free mask needs points.');
    if (edit.mask?.grow !== undefined) number(edit.mask.grow, 'mask.grow', -1, 1);
    if (edit.mask?.join && !Object.hasOwn(maskJoins, edit.mask.join)) fail(`mask.join must be ${Object.keys(maskJoins).join(', ')}.`);
    for (const [name, limits] of Object.entries(maskProperties)) if (edit.mask?.[name] !== undefined) number(edit.mask[name], `mask.${name}`, ...limits);
    const [width, height] = layer ? canvasSize(project, assets) : [];
    next.mask = edit.mask === null ? undefined : { ...(shape === next.mask?.shape ? next.mask : newMask(shape, asset ?? { width, height }, next.mask)), ...edit.mask, ...(edit.mask.points && { points: cleanPoints(edit.mask.points) }) };
    // A mask that is moved by hand no longer follows.
    if (next.mask?.follow && ['x', 'y', 'width', 'height', 'angle'].some((key) => edit.mask[key] !== undefined)) delete next.mask.follow;
  }

  // Corners, turning in space, border and shadow, devices.
  function formOver(next, edit, asset) {
    const still = (...names) => { const { keys } = stillKeys(next, names); next.keys = keys; };
    const part = (name, limits, more = []) => {
      known([...Object.keys(limits), ...more], edit[name], name);
      for (const [key, range] of Object.entries(limits)) if (edit[name][key] !== undefined) number(edit[name][key], `${name}.${key}`, ...range);
      still(...Object.keys(edit[name]).map((key) => `${name}.${key}`));
    };
    if (edit.space !== undefined) { if (edit.space) part('space', spaceLimits); else still('space'); next.space = edit.space ? { ...spaceRest, ...next.space, ...edit.space } : undefined; }
    if (typeof edit.card === 'string') {
      if (!Object.hasOwn(cardLooks, edit.card)) fail(`card must be ${Object.keys(cardLooks).join(', ')}, or an object.`);
      Object.assign(next, cardLook(next, asset, edit.card));
    } else if (edit.card !== undefined) { if (edit.card) part('card', cardLimits, ['color', 'shade']); else still('card'); next.card = edit.card ? { ...cardRest, ...next.card, ...edit.card } : undefined; }
    if (edit.device !== undefined) {
      const { kind, color = 'dark' } = edit.device ?? {};
      if (edit.device && (!Object.hasOwn(deviceKinds, kind ?? '') || !Object.hasOwn(deviceColors, color))) fail(`device takes kind (${Object.keys(deviceKinds).join(', ')}) and color (${Object.keys(deviceColors).join(', ')}).`);
      const [width, height] = canvasSize(project, assets);
      Object.assign(next, deviceOn(next, edit.device && { kind, color }, asset, { width, height }));
    }
    if (edit.corners !== undefined) {
      if (edit.corners !== null && (!Array.isArray(edit.corners) || edit.corners.length !== 4 || !edit.corners.every((point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)) || !isFlat(edit.corners))) fail('corners takes four points [x, y] on the canvas (0-1): top left, top right, bottom right, bottom left. null puts them back.');
      const [width, height] = canvasSize(project, assets);
      still('corners');
      if (edit.corners) still('space');
      Object.assign(next, { pin: undefined, ...(edit.corners && { space: undefined }), corners: edit.corners ? cleanCorners(cornersFor(edit.corners.map(([x, y]) => [x * width, y * height]), pictureGeometry(transformAt(next), asset.width, asset.height, width, height))) : undefined });
    }
    if (edit.space_move !== undefined) {
      if (!Object.hasOwn(spaceMoves, edit.space_move ?? '')) fail(`space_move must be ${Object.keys(spaceMoves).join(', ')}.`);
      Object.assign(next, spaceMoveOn({ clip: next }, edit.space_move));
    }
    if (edit.screen_light !== undefined) { if (!next.pin) fail('screen_light needs a clip on a screen: use the follow tool with what "screen" first.'); next.pin = { ...next.pin, light: number(edit.screen_light, 'screen_light', 0, 1) || undefined }; }
  }

  function readTone(tone, old) {
    known([...Object.keys(toneBands), ...Object.keys(toneTools)], tone ?? {}, 'tone');
    for (const [name, value] of Object.entries(tone ?? {})) number(value, `tone.${name}`, name in toneBands ? -bandLimit : 0, name in toneBands ? bandLimit : 1);
    return tone === null ? undefined : cleanTone({ ...old, ...tone });
  }

  // Settings that video, image and sound clips share.
  function dress(clip, edit, asset, kind) {
    // A value that is set for the whole clip has no keyframes afterwards.
    const gone = [...(edit.volume !== undefined ? ['volume'] : []), ...Object.keys(edit.transform ?? {}), ...(edit.mask === null || edit.mask?.shape ? ['mask'] : Object.keys(edit.mask ?? {}).map((key) => `mask.${key}`)),
      ...(edit.place !== undefined ? ['x', 'y', 'scale', 'tall', 'left', 'right', 'top', 'bottom'] : [])];
    const next = { ...stillKeys(clip, gone) };
    if (edit.volume !== undefined) next.volume = number(edit.volume, 'volume', 0, volumeLimit);
    if (edit.muted !== undefined) next.muted = Boolean(edit.muted);
    if (edit.tone !== undefined) {
      if (edit.tone && !asset?.hasAudio) fail('tone needs a clip with sound.');
      next.tone = readTone(edit.tone, next.tone);
    }
    if ((edit.balance || edit.sides) && !asset?.hasAudio) fail('balance and sides need a clip with sound.');
    if (edit.balance !== undefined) next.balance = cleanBalance(number(edit.balance ?? 0, 'balance', -1, 1));
    if (edit.sides !== undefined) next.sides = edit.sides === null ? undefined : Object.hasOwn(sideKinds, edit.sides) ? edit.sides : fail(`sides must be ${Object.keys(sideKinds).join(', ')}, or null.`);
    if (edit.speed !== undefined) { next.speed = number(edit.speed, 'speed', ...speedLimits); delete next.curve; }
    if (edit.clean_voice !== undefined) {
      if (edit.clean_voice && !asset?.hasAudio) fail('clean_voice needs a clip with sound.');
      next.voice = edit.clean_voice ? true : undefined;
    }
    if (edit.voice_effect !== undefined) {
      if (edit.voice_effect !== null && !Object.hasOwn(voiceEffects, edit.voice_effect)) fail(`Unknown voice_effect "${edit.voice_effect}". ${unknownLook('voice_effects', edit.voice_effect)} null removes it.`);
      if (edit.voice_effect && !asset?.hasAudio) fail('voice_effect needs a clip with sound.');
      next.voiceEffect = edit.voice_effect ?? undefined;
    }
    if (edit.moving !== undefined) {
      if (!asset?.moving) fail('moving is only for GIF files and other moving pictures.');
      if (edit.moving !== false) known(['pace', 'once'], edit.moving ?? {}, 'moving');
      next.moving = edit.moving === false ? undefined : cleanMoving({ ...next.moving, ...(edit.moving?.pace !== undefined && { pace: number(edit.moving.pace, 'moving.pace', ...movingLimits) }), ...(edit.moving?.once !== undefined && { once: Boolean(edit.moving.once) }) });
    }
    if (edit.preserve_pitch !== undefined) next.preservePitch = Boolean(edit.preserve_pitch);
    if (edit.fade_in !== undefined) next.fadeIn = number(edit.fade_in, 'fade_in');
    if (edit.fade_out !== undefined) next.fadeOut = number(edit.fade_out, 'fade_out');
    if (kind !== 'video') {
      for (const key of ['place', 'transform', 'color', 'grade', 'mask', 'blend', 'cutout', 'outline', 'masks', 'corners', 'space', 'space_move', 'card', 'device', 'screen_light', 'enter', 'leave', 'repeat', 'motion_blur']) if (edit[key] !== undefined) fail(`${key} is only for video and images.`);
      return next;
    }
    if (edit.place !== undefined) {
      if (!Object.hasOwn(picturePlaces, edit.place)) fail(`Unknown place "${edit.place}". Use ${Object.keys(picturePlaces).join(', ')}.`);
      const focus = edit.focus && { x: number(edit.focus.x, 'focus.x', 0, 1), y: number(edit.focus.y, 'focus.y', 0, 1) };
      const { angle, opacity, flipX, flipY } = { ...defaultTransform, ...next.transform };
      next.transform = { ...placePicture(edit.place, asset, ...canvasSize(project, assets), focus, angle), angle, opacity, flipX, flipY };
    }
    if (edit.transform !== undefined) {
      known(Object.keys(defaultTransform), edit.transform, 'transform');
      next.transform = { ...defaultTransform, ...next.transform, ...edit.transform };
    }
    paintOver(next, edit);
    if (edit.motion_blur !== undefined) next.motionBlur = number(edit.motion_blur ?? 0, 'motion_blur', 0, 1) || undefined;
    maskOver(next, edit, asset);
    formOver(next, edit, asset);
    if (edit.blend !== undefined) {
      if (edit.blend !== null && edit.blend !== 'normal' && !Object.hasOwn(blendModes, edit.blend)) fail(`Unknown blend "${edit.blend}". Use normal, ${Object.keys(blendModes).slice(1).join(', ')}.`);
      next.blend = edit.blend === null || edit.blend === 'normal' ? undefined : edit.blend;
    }
    if (edit.cutout !== undefined) {
      known(['color', 'strength'], edit.cutout ?? {}, 'cutout');
      if (edit.cutout && !['green', 'blue'].includes(edit.cutout.color)) fail('cutout.color must be green or blue, the color of the screen behind the subject.');
      next.key = edit.cutout === null ? undefined : { color: edit.cutout.color, strength: number(edit.cutout.strength ?? 0.4, 'cutout.strength', 0, 1) };
    }
    if (edit.outline !== undefined) {
      known(['kind', 'color', 'size'], edit.outline ?? {}, 'outline');
      const outline = edit.outline && { ...next.outline, ...edit.outline };
      if (outline && !Object.hasOwn(outlineKinds, outline.kind ?? '')) fail(`outline.kind must be ${Object.keys(outlineKinds).join(' or ')}.`);
      if (outline?.color !== undefined && !/^#[a-f\d]{6}$/i.test(outline.color)) fail('outline.color must look like #ffffff.');
      if (outline?.size !== undefined) number(outline.size, 'outline.size', 0, 1);
      next.outline = cleanOutline(outline);
    }
    for (const [name, field] of [['enter', 'motionIn'], ['leave', 'motionOut']]) {
      if (edit[name] === undefined) continue;
      known(['kind', 'duration'], edit[name] ?? {}, name);
      if (edit[name] && !Object.hasOwn(clipMotions, edit[name].kind ?? '')) fail(`${name}.kind must be one of ${Object.keys(clipMotions).join(', ')}.`);
      next[field] = edit[name] === null ? undefined : { kind: edit[name].kind, duration: number(edit[name].duration ?? 0.5, `${name}.duration`, ...motionLimits) };
    }
    if (edit.repeat !== undefined) {
      known(['kind', 'duration'], edit.repeat ?? {}, 'repeat');
      if (edit.repeat && !Object.hasOwn(clipLoops, edit.repeat.kind ?? '')) fail(`repeat.kind must be one of ${Object.keys(clipLoops).join(', ')}.`);
      if (edit.repeat?.duration !== undefined) number(edit.repeat.duration, 'repeat.duration', ...loopLimits);
      next.motionLoop = edit.repeat === null ? undefined : cleanLoop(edit.repeat);
    }
    return next;
  }

  // Animation points arrive as timeline times and are kept as source times, so they follow the clip.
  // A speed curve runs over the whole clip: a ready one by name, or points from 0 (its start) to 1 (its end).
  function bend(clip, curve, asset) {
    if (curve === undefined) return clip;
    const { curve: old, speed, ...rest } = clip;
    if (curve === null) return rest;
    if (asset.kind === 'image' || isFrozen(clip)) fail('A still picture has no speed.');
    if (typeof curve === 'string') {
      if (!Object.hasOwn(speedCurves, curve)) fail(`Unknown speed_curve "${curve}". Use ${Object.keys(speedCurves).filter((key) => key !== 'custom').join(', ')}, a list of points, or null.`);
      return { ...rest, curve: presetCurve(clip, speedCurves[curve].points) };
    }
    if (!Array.isArray(curve) || curve.length < 2) fail('speed_curve needs at least two points.');
    const points = curve.map((point) => { known(['at', 'speed'], point, 'speed_curve'); return [number(point.at, 'speed_curve.at', 0, 1), number(point.speed, 'speed_curve.speed', ...speedLimits)]; });
    return { ...rest, curve: presetCurve(clip, points) ?? fail('The points of speed_curve must go forward in time.') };
  }

  // Keyframes. Only what a point names gets one there; everything else goes on as it is.
  function animate(clip, points, start, sound = false) {
    if (points === undefined) return clip;
    if (points !== null && !Array.isArray(points)) fail('animate must be a list of points, or null.');
    const plain = stillKeys(clip, Object.keys(clip.keys ?? {}));
    if (!points?.length) return plain;
    if (points.length > keyLimit) fail(`animate takes up to ${keyLimit} points.`);
    const limits = keyLimits(clip, sound);
    const fields = Object.keys(limits).map((name) => shownName(clip, name));
    const ways = `ease must be ${Object.keys(eases).join(', ')}, or four numbers [x1, y1, x2, y2] as in a CSS cubic-bezier`;
    let next = plain;
    const set = [];
    for (const point of points) {
      known(['at', 'ease', ...fields], point ?? {}, 'animate');
      const time = roundTime(sourceAfter(clip, number(point.at, 'animate.at') - start));
      if (time < clip.in - 0.001 || time > clip.out + 0.001) fail(`animate.at ${point.at} falls outside the item.`);
      const { at, ease, ...values } = point;
      if (!Object.keys(values).length) fail(`A point of animate needs a value: ${fields.join(', ')}.`);
      for (const [name, value] of Object.entries(values)) {
        const key = keyName(clip, name);
        if (limits[key] === 'points') { if (cleanPoints(value)?.length !== masksOf(clip)[maskIndex(key.split('.')[0])].points.length) fail(`animate.${name} needs as many points as the mask has.`); }
        else number(value, `animate.${name}`, ...limits[key]);
        const own = ease && typeof ease === 'object' && !Array.isArray(ease) ? ease[name] : ease;
        const clean = cleanEase(own);
        if (own != null && own !== 'even' && clean === undefined) fail(`${ways}.`);
        set.push({ key, time: Math.max(0, time), value, ease: clean });
      }
    }
    for (const { key, time, value } of set) next = putKeys(next, time, { [key]: value });
    const keys = Object.fromEntries(Object.entries(next.keys).map(([name, list]) => [name, list.map((point) => {
      const { ease } = set.findLast((item) => item.key === name && Math.abs(item.time - point.time) < 0.004);
      return { time: point.time, value: point.value, ...(ease !== undefined && { ease }) };
    })]));
    return { ...next, keys };
  }

  const steps = {
    // Captions from what was heard, with the time of every word.
    caption_speech({ from = 0, to, rhythm = 'lines' }) {
      const { duration } = evaluate(project);
      number(from, 'from');
      const until = Math.min(duration, number(to ?? duration, 'to'));
      if (!Object.hasOwn(rhythms, rhythm)) fail(`Unknown rhythm "${rhythm}". Use ${Object.keys(rhythms).join(', ')}.`);
      const said = heard().filter(({ start }) => start >= from - 0.01 && start < until);
      if (!said.length) fail('No words were heard there yet. Call transcribe first.');
      const added = cuesOf(said, rhythm, until).map((cue) => ({ ...cue, by: 'claude' }));
      const all = [...project.captions, ...added].sort((a, b) => a.start - b.start);
      for (const cue of added) separate(cue, all);
      project = { ...project, captions: all };
      return added.map((cue) => cue.id);
    },
    add_captions({ captions }) {
      if (!Array.isArray(captions) || !captions.length) fail('captions must be a list with at least one caption.');
      const defaults = projectCaptionAppearance(project);
      const said = heard();
      const added = captions.map((item) => {
        known(['start', 'end', 'text', 'translation', 'line2_at', 'look'], item, 'A caption');
        const { start, length } = span(item);
        const end = roundTime(start + length);
        return timedCaption({ id: id(), start, end, text: text(item.text), by: 'claude', ...translated(item.translation), ...line2(item.line2_at, start, end, item.text),
          ...(item.look && { appearance: readLook(item.look, defaults) }) }, said);
      });
      const all = [...project.captions, ...added].sort((a, b) => a.start - b.start);
      for (const cue of added) separate(cue, all);
      project = { ...project, captions: all };
      return added.map((cue) => cue.id);
    },
    add_text(edit) {
      const sticker = edit.sticker === undefined ? null : Object.hasOwn(stickers, edit.sticker) && stickers[edit.sticker].look ? stickers[edit.sticker] : fail(`Unknown sticker "${edit.sticker}". ${unknownLook('stickers', edit.sticker)}`);
      if (sticker) edit = { ...edit, text: edit.text ?? sticker.text };
      const { start, length } = span(edit, sticker?.length ?? 3);
      if (edit.preset !== undefined && !Object.hasOwn(titlePresets, edit.preset)) fail(`Unknown preset "${edit.preset}". Use ${Object.keys(titlePresets).join(', ')}.`);
      if (edit.shape !== undefined) return addShape(edit, start, length);
      const base = normalizeCaptionAppearance(sticker ? { animation: 'none', ...sticker.look, layout: { scale: sticker.scale, x: 50, y: 46, alignment: 5 } } : titlePresets[edit.preset ?? 'reel'].appearance);
      const clip = { id: id(), start, in: 0, out: length, text: text(edit.text), preset: edit.preset ?? 'reel', by: 'claude',
        ...line2(edit.line2_at, start, start + length, edit.text), ...(sticker?.count && edit.count === undefined ? { count: sticker.count } : readCount(edit.count, text(edit.text), length)), appearance: readLook(edit.look, base) };
      placeOnTrack('title', animate(clip, edit.animate, start), edit.track);
      return [clip.id];
    },
    add_text_template({ template, texts, ...edit }) {
      if (!Object.hasOwn(textTemplates, template ?? '')) fail(`Unknown template "${template}". ${unknownLook('text_templates', template)}`);
      if (texts !== undefined && !Array.isArray(texts)) fail('texts must be a list, one text for each text of the template.');
      const { start, length } = span(edit, textTemplates[template].length);
      const made = addTextTemplate(project, template, start, (key) => assets.get(`shape-${key}`), assets, length);
      const words = [...texts ?? []];
      const added = new Set(made.ids);
      const order = new Map(made.project.tracks.flatMap(({ clips }) => clips).filter((clip) => added.has(clip.id) && clip.text).map((clip) => [clip.id, clip]));
      const said = new Map(made.ids.filter((item) => order.has(item)).map((item, index) => [item, words[index] == null ? order.get(item).text : text(words[index])]));
      project = { ...made.project, tracks: made.project.tracks.map((track) => ({ ...track, clips: track.clips.map((clip) => added.has(clip.id) ? { ...clip, by: 'claude', ...(said.has(clip.id) && { text: said.get(clip.id) }) } : clip) })) };
      return made.ids;
    },
    add_video_template({ template, assets: ids }) {
      if (!Object.hasOwn(videoTemplates, template ?? '')) fail(`Unknown template "${template}". ${unknownLook('video_templates', template)}`);
      if (!Array.isArray(ids) || !ids.length) fail('assets must be a list of videos and images from the library.');
      const media = ids.map((item) => assets.get(item) ?? fail(`There is no media with id "${item}".`));
      if (media.some(({ kind, missing }) => kind === 'audio' || missing)) fail('A video template takes only videos and images that are on this computer.');
      open(trackOf(mainTrackId));
      const before = new Set(project.tracks.flatMap(({ clips }) => clips.map((clip) => clip.id)));
      const made = addVideoTemplate(project, template, { media, assets, shapeAsset: (key) => assets.get(`shape-${key}`) });
      const fresh = [];
      project = { ...made.project, tracks: made.project.tracks.map((track) => ({ ...track, clips: track.clips.map((clip) => {
        if (before.has(clip.id)) return clip;
        fresh.push(clip.id);
        return { ...clip, by: 'claude' };
      }) })) };
      return fresh;
    },
    // The pictures stay whole: only their places, rows and starts change.
    arrange_layout({ layout, ids, gap = defaultSpacing.gap, round = defaultSpacing.round, next }) {
      if (!Array.isArray(ids) || new Set(ids).size < 2) fail('ids must name the two to nine clips for the layout.');
      for (const wanted of ids) {
        const { clip, track } = find(wanted);
        open(track);
        if (!(assets.get(clip.assetId)?.width > 0) || clip.assetId.startsWith('shape-')) fail(`"${wanted}" is not a video or a picture.`);
      }
      const chosen = { assets, ids: new Set(ids) };
      if (next) {
        if (layout !== undefined) fail('Give layout, or next: true to change the places of a layout that is there.');
        project = nextPlaces(project, chosen).project;
        return [];
      }
      if (!Object.hasOwn(layouts, layout ?? '')) fail(`Unknown layout "${layout}". ${unknownLook('layouts', layout)}`);
      if (layouts[layout].count !== new Set(ids).size) fail(`${layouts[layout].name} is for ${layouts[layout].count} pictures, and ids has ${new Set(ids).size}. find_looks with kind "layouts" says how many each one takes.`);
      project = arrangePictures(project, layout, { ...chosen, gap: number(gap, 'gap', 0, 1), round: number(round, 'round', 0, 1) }).project;
      return [];
    },
    add_move({ move, start, texts }) {
      if (!Object.hasOwn(moves, move ?? '')) fail(`Unknown move "${move}". Use ${Object.keys(moves).join(', ')}.`);
      number(start, 'start');
      const wanted = moves[move].texts?.length ?? 0;
      if (texts !== undefined && (!Array.isArray(texts) || texts.length > wanted)) fail(wanted ? `texts must be a list with ${wanted === 1 ? 'one text' : `up to ${wanted} texts`} for this move.` : 'This move has no texts.');
      const made = addMove(project, move, { assets, time: start, rate: projectRate(project, assets), texts: (texts ?? []).map((item) => text(item)), sound: (key) => assets.get(`sound-${key}`), shape: (key) => assets.get(`shape-${key}`) });
      const added = new Set(made.added);
      project = { ...made.project, tracks: made.project.tracks.map((track) => ({ ...track, clips: track.clips.map((clip) => added.has(clip.id) ? { ...clip, by: 'claude' } : clip) })) };
      return made.added;
    },
    add_filter(edit) { return addLayer('filter', edit); },
    add_effect(edit) { return addLayer('effect', edit); },
    add_sound(edit) {
      if (Object.hasOwn(sounds, edit.sound ?? '') && sounds[edit.sound].old) fail(`"${edit.sound}" is music with instruments, which Cutroom does not offer any more. Use another effect, or one of your_sounds marked halal.`);
      const asset = assets.get(`sound-${edit.sound}`) ?? assets.get(edit.sound) ?? fail(`Unknown sound "${edit.sound}". ${unknownLook('sounds', edit.sound)} An asset id with sound works too.`);
      if (!asset.hasAudio) fail(`${asset.name} has no sound.`);
      const from = number(edit.source_in ?? 0, 'source_in', 0, asset.duration);
      const { start, length } = span(edit, asset.duration - from);
      if (from + length > asset.duration + 0.002) fail(`${asset.name} has only ${round(asset.duration - from)} seconds of sound from there.`);
      const clip = dress({ id: id(), assetId: asset.id, start, in: from, out: Math.min(asset.duration, roundTime(from + length)), volume: startingVolume(asset), muted: false, by: 'claude' }, edit, asset, 'audio');
      if (!project.items.includes(asset.id)) project = { ...project, items: [...project.items, asset.id] };
      placeOnTrack('audio', animate(clip, edit.animate, start, true), edit.track);
      return [clip.id];
    },
    add_clip(edit) {
      const asset = assets.get(edit.asset) ?? fail(`There is no media with id "${edit.asset}". Import the file first.`);
      if (asset.kind === 'audio') fail('Use add_sound for audio files.');
      if (asset.missing) fail(`${asset.name} is missing on this computer.`);
      const main = edit.start === undefined;
      const from = number(edit.source_in ?? 0, 'source_in', 0, asset.kind === 'image' ? 0 : asset.duration);
      const speed = edit.speed ?? 1;
      const whole = asset.kind === 'image' ? 3 : (asset.duration - from) / speed;
      if (main && edit.end !== undefined) fail('Leave end out when adding to the main track, or give a start to place the clip on its own track.');
      const { start, length } = main ? { start: 0, length: whole } : span(edit, whole);
      const out = roundTime(from + length * speed);
      if (out > sourceLimit({}, asset) + 0.002 && asset.kind !== 'image') fail(`${asset.name} has only ${round(whole)} seconds from there.`);
      let clip = dress({ id: id(), assetId: asset.id, ...(asset.moving && { moving: {} }), in: from, out: asset.kind === 'image' ? out : Math.min(out, asset.duration), volume: 1, muted: false, by: 'claude' }, edit, asset, 'video');
      if (edit.speed_curve && edit.end !== undefined) fail('Leave end out with speed_curve. The curve decides how long the clip lasts.');
      clip = bend(clip, edit.speed_curve, asset);
      if (!project.items.includes(asset.id)) project = { ...project, items: [...project.items, asset.id] };
      if (!main) {
        const { start: placed, ...rest } = animate({ ...clip, start }, edit.animate, start);
        placeOnTrack('video', { ...rest, start }, edit.track);
        return [clip.id];
      }
      const track = open(trackOf(mainTrackId));
      const index = edit.before === undefined ? track.clips.length : track.clips.findIndex((item) => item.id === edit.before);
      if (index < 0) fail(`There is no main clip with id "${edit.before}".`);
      const boundary = sequence(track.clips.slice(0, index)).at(-1)?.end ?? 0;
      clip = animate(clip, edit.animate, boundary);
      const next = withClips(project, mainTrackId, [...track.clips.slice(0, index), clip, ...track.clips.slice(index)]);
      project = index === track.clips.length ? next : ripple(next, boundary, clipLength(clip), edit.move_others);
      return [clip.id];
    },
    // The app fills in the file of the logo and the values of the brand kit that are left out here.
    add_logo({ asset, corner = 'topRight', size = 24, opacity = 1 }) {
      if (!assets.has(asset)) fail('There is no logo in the brand kit. The user can add one under Text, Brand kit.');
      if (!Object.hasOwn(brandCorners, corner)) fail(`corner must be one of ${Object.keys(brandCorners).join(', ')}.`);
      const made = withLogo(project, assets, asset, { corner, size: number(size, 'size', ...brandLimits.size), opacity: number(opacity, 'opacity', 0.1, 1) * 100 });
      if (!made) fail('There is no video on the timeline yet.');
      project = { ...made.next, tracks: made.next.tracks.map((track) => ({ ...track, clips: track.clips.map((clip) => clip.id === made.id ? { ...clip, by: 'claude' } : clip) })) };
      return [made.id];
    },
    use_brand({ font, colors = [] }) {
      if (!font && !colors.length) fail('The brand kit has no font and no color yet. The user can add them under Text, Brand kit.');
      project = withBrandLook(project, { font, colors });
      return [];
    },
    // Takes time out of the whole video. Only for a user who asked for it.
    cut_out({ pieces }) {
      if (!Array.isArray(pieces) || !pieces.length) fail('pieces must be a list of [start, end] on the timeline.');
      const wanted = pieces.map((piece) => {
        if (!Array.isArray(piece) || !(number(piece[1], 'end') > number(piece[0], 'start'))) fail('Each piece needs [start, end].');
        return { start: piece[0], end: piece[1] };
      });
      open(trackOf(mainTrackId));
      const before = new Set(entries().map(({ clip }) => clip.id));
      const made = cutTimes(project, assets, wanted, { rate: projectRate(project, assets), through: new Set(talkers(entries(), assets).map(({ clip }) => clip.id)) });
      if (!made.removed) fail('These pieces are too short to cut.');
      if (made.next.tracks.reduce((sum, { clips }) => sum + clips.length, 0) > clipLimit) fail(`That would make more than ${clipLimit} clips. Cut fewer pieces.`);
      project = made.next;
      return entries().map(({ clip }) => clip.id).filter((item) => !before.has(item));
    },
    cuts_to_beats({ beats, reach = 0.5 }) {
      const times = beats === undefined ? (project.markers ?? []).filter(({ beat }) => beat).map(({ time }) => time) : Array.isArray(beats) ? beats.map((beat) => number(beat, 'beats')) : fail('beats must be a list of seconds.');
      if (times.length < 2) fail('There are no beats yet. Call find_beats with the music, and give its beats here or to set_markers.');
      open(trackOf(mainTrackId));
      const { next, cuts, there, stuck } = cutsToBeats(project, assets, times, { rate: projectRate(project, assets), reach: number(reach, 'reach', 0.05, 0.5) });
      const short = stuck ? ` ${stuck} could not move, because a clip beside it has no more footage.` : '';
      if (!next) fail(!cuts ? 'There is no cut between two different shots on the main track.' : there ? `The cuts near a beat are on it already.${short}` : `No cut is close enough to a beat.${short}`);
      project = next;
      return [];
    },
    replace_media({ id: wanted, asset: other, source_in: from = 0 }) {
      open(find(wanted).track);
      const asset = assets.get(other) ?? fail(`There is no media with id "${other}". Import the file first.`);
      project = swapMedia(project, assets, wanted, asset, number(from, 'source_in', 0, asset.kind === 'image' ? 0 : asset.duration));
      return [];
    },
    // The app compares the sound of both and fills in `shift`.
    line_up({ id: moving, to, shift }) {
      if (!Number.isFinite(shift)) fail('The sound of these two was not compared.');
      for (const item of [moving, to]) open(find(item).track);
      project = lineUp(project, assets, to, moving, shift).next;
      return [];
    },
    switch_camera({ id: wanted, camera, at, to }) {
      const entry = find(wanted);
      open(entry.track);
      if (!entry.clip.cams || entry.track.kind !== 'video') fail('This item is not a multi-camera clip. Only items with cameras in get_project are.');
      number(camera, 'camera', 1, entry.clip.cams.length);
      const rate = projectRate(project, assets);
      const inside = (time, name) => { if (number(time, name) < entry.start - 0.02 || time > entry.end + 0.02) fail(`${name} must fall inside the item, between ${round(entry.start)} and ${round(entry.end)}.`); };
      if (at !== undefined) inside(at, 'at');
      if (to !== undefined) inside(to, 'to');
      if (to !== undefined && to - (at ?? entry.start) < 2 / rate) fail('to must be later than at.');
      if (to !== undefined && to < entry.end - 1.5 / rate) project = splitTogether(project, assets, entry, to, rate).next;
      const { next, id: shown } = switchCamera(project, assets, wanted, Math.round(camera) - 1, { at, rate });
      project = next;
      return [shown];
    },
    change(edit) {
      const cue = project.captions.find((item) => item.id === edit.id);
      if (cue) return changeCaption(cue, edit);
      const { clip, track, start, end } = find(edit.id);
      open(track);
      let next = switched(clip, edit.off);
      const refuse = (keys, why) => { for (const key of keys) if (edit[key] !== undefined) fail(`${key} ${why}`); };
      refuse(['translation'], 'belongs to a caption.');
      if (track.kind === 'title' || isLayerKind(track.kind)) {
        const adjusts = track.kind === 'filter' && (edit.preset ?? clip.preset) === 'adjust';
        refuse([...clipFields.filter((key) => key !== 'animate' && (!['mask', 'masks'].includes(key) || track.kind === 'title') && (!adjusts || !['color', 'grade'].includes(key))), 'source_in', 'source_out'], adjusts ? 'is only for clips.' : 'is only for clips. The "adjust" filter takes color and grade.');
        if (edit.start !== undefined || edit.end !== undefined) {
          const moved = span({ start: edit.start ?? start, end: edit.end ?? (edit.start === undefined ? end : edit.start + end - start) });
          // Keyframes stay at their distance from the start.
          next = { ...shiftKeys(next, -next.in), start: moved.start, in: 0, out: moved.length };
        }
        if (track.kind === 'title') {
          refuse(['preset', 'intensity', 'zoom'], 'is not for text.');
          if (edit.text !== undefined) next.text = clip.shape && edit.text === '' ? '' : text(edit.text);
          const line2At = edit.line2_at === undefined ? clip.reveal && next.text.includes('\n') ? next.start + clip.reveal : null : edit.line2_at;
          delete next.reveal;
          Object.assign(next, line2(line2At, next.start, next.start + clipLength(next), next.text));
          if (edit.count !== undefined) { delete next.count; Object.assign(next, readCount(edit.count, next.text, clipLength(next))); }
          next = stillKeys(next, Object.keys(edit.look ?? {}).map((name) => keyNames[name] ?? name));
          next.appearance = readLook(edit.look, normalizeCaptionAppearance(clip.appearance));
          if (edit.shape !== undefined) {
            if (!clip.shape) fail('This text is not a shape. Add a new one with add_text and shape.');
            next.shape = readShape(edit.shape, { before: clip.shape, layout: next.appearance.layout, canvas: canvasSize(project, assets) });
          }
        } else {
          refuse(['text', 'shape', 'line2_at', 'look', 'count'], 'is only for text.');
          if (edit.preset !== undefined && edit.preset !== clip.preset) next = stillKeys({ ...next, preset: preset(track.kind, edit.preset) }, ['zoom', 'color']);
          if (edit.intensity !== undefined) next = { ...stillKeys(next, ['intensity']), intensity: number(edit.intensity, 'intensity', 0, 1) };
          if (adjusts) paintOver(next, edit);
          if (edit.mask !== undefined || edit.masks !== undefined) {
            next = stillKeys(next, edit.mask === null ? ['mask'] : Object.keys(edit.mask ?? {}).map((key) => `mask.${key}`));
            maskOver(next, edit);
          }
          if (edit.zoom !== undefined) next = stillKeys(next, Object.keys(edit.zoom).map((key) => `zoom.${key}`));
          if (edit.zoom !== undefined) next.zoom = zoom(edit.zoom, layerZoom({ ...next, preset: 'zoom' }));
        }
        next = animate(next, edit.animate, next.start);
      } else {
        refuse(['text', 'shape', 'line2_at', 'look', 'count', 'preset', 'intensity', 'zoom'], 'is not for clips.');
        const asset = assets.get(clip.assetId);
        next = dress(next, edit, asset, track.kind);
        const limit = sourceLimit(clip, asset);
        if (edit.source_in !== undefined) next.in = number(edit.source_in, 'source_in', 0, limit);
        if (edit.source_out !== undefined) next.out = Math.min(limit, number(edit.source_out, 'source_out', 0, limit + 0.002));
        if (edit.speed_curve !== undefined && edit.end !== undefined) fail('Set end and speed_curve in two edits. A curve changes how long the clip lasts.');
        if (track.id === mainTrackId) {
          refuse(['start'], 'does not apply to the main track, where clips follow each other.');
          if (edit.end !== undefined) next.out = roundTime(sourceAfter(next, number(edit.end, 'end') - start));
        } else {
          if (edit.start !== undefined) next.start = roundTime(number(edit.start, 'start'));
          if (edit.end !== undefined) next.out = roundTime(sourceAfter(next, number(edit.end, 'end') - next.start));
        }
        if (next.out - next.in < clipStep(asset) - 0.000001 || next.out > limit + 0.002) fail(`The clip must use between one frame and ${round(limit)} seconds of its source.`);
        next = bend(next, edit.speed_curve, asset);
        next = animate(next, edit.animate, next.start ?? start, track.kind === 'audio');
      }
      if (track.id === mainTrackId) {
        refuse(['track'], 'cannot move a main clip. Add it again on another track.');
        const changed = withClips(project, mainTrackId, track.clips.map((item) => item.id === clip.id ? next : item));
        project = ripple(changed, end, clipLength(next) - clipLength(clip), edit.move_others);
        return [];
      }
      project = withClips(project, track.id, track.clips.filter((item) => item.id !== clip.id));
      placeOnTrack(track.kind, next, edit.track ?? track.id);
      return [];
    },
    remove({ ids, move_others: moveOthers }) {
      if (!Array.isArray(ids) || !ids.length) fail('ids must be a list of item ids.');
      for (const wanted of ids) {
        if (project.captions.some((cue) => cue.id === wanted)) {
          project = { ...project, captions: project.captions.filter((cue) => cue.id !== wanted) };
          continue;
        }
        const { clip, track, start, end } = find(wanted);
        open(track);
        const next = withClips(project, track.id, track.clips.filter((item) => item !== clip));
        project = track.id === mainTrackId ? ripple(next, end, start - end, moveOthers) : next;
      }
      return [];
    },
    split({ id: wanted, at }) {
      const entry = find(wanted);
      open(entry.track);
      const asset = assets.get(entry.clip.assetId);
      const step = clipStep(asset) / speedAt(entry.clip, sourceAt(entry, at));
      if (number(at, 'at') - entry.start < step || entry.end - at < step) fail(`at must fall inside the item, between ${round(entry.start)} and ${round(entry.end)}.`);
      const { next, right } = splitTogether(project, assets, entry, at, projectRate(project, assets));
      project = next;
      return [right.id];
    },
    // The four edits below are what the source viewer and the drag tools do by hand.
    insert_part({ asset: wanted, source_in: from = 0, source_out: to, at, way = 'insert', only = 'both', track: reference }) {
      const asset = assets.get(wanted) ?? fail(`There is no media with id "${wanted}". Import the file first.`);
      if (asset.missing) fail(`${asset.name} is missing on this computer.`);
      if (!['insert', 'overwrite', 'top'].includes(way)) fail('way must be insert, overwrite or top.');
      if (!Object.hasOwn(insertParts, only)) fail('only must be picture or sound.');
      if (only === 'sound' && !asset.hasAudio) fail(`${asset.name} has no sound.`);
      const image = asset.kind === 'image';
      const start = number(from, 'source_in', 0, image ? 0 : asset.duration);
      const end = number(to ?? (image ? 3 : asset.duration), 'source_out', 0, image ? 3600 : asset.duration);
      const rate = projectRate(project, assets, asset);
      if (end - start < 1 / rate) fail('source_out must come after source_in.');
      const kind = rowKind(asset, only);
      const row = reference === undefined ? project.tracks.find(({ id }) => kind === 'video' && id === mainTrackId) : trackOf(reference) ?? fail(`There is no track "${reference}".`);
      if (row && row.kind !== kind) fail(`The track "${row.name}" holds ${row.kind} items, not ${kind}.`);
      if (row && way !== 'top') open(row);
      const clip = { id: id(), assetId: asset.id, in: roundTime(start), out: roundTime(end), volume: startingVolume(asset), muted: only === 'picture', by: 'claude', ...(asset.moving && { moving: {} }) };
      const made = insertPart(project, assets, clip, { way, kind, time: number(at, 'at'), target: row?.id });
      if (made.problem) fail(made.problem);
      project = made.next;
      if (!project.items.includes(asset.id)) project = { ...project, items: [...project.items, asset.id] };
      return [made.id];
    },
    slide({ id: wanted, by }) {
      open(find(wanted).track);
      project = slideClip(project, assets, wanted, number(by, 'by', -86400, 86400)) ?? fail('Only a clip with footage or free room beside it can slide.');
      return [];
    },
    stretch({ id: wanted, start, end }) {
      open(find(wanted).track);
      if ((start === undefined) === (end === undefined)) fail('stretch needs start or end, not both.');
      project = stretchClip(project, assets, wanted, end === undefined ? 'in' : 'out', number(end ?? start, end === undefined ? 'start' : 'end'), projectRate(project, assets)) ?? fail('This item cannot be stretched.');
      return [];
    },
    join({ ids }) {
      if (!Array.isArray(ids) || ids.length < 2) fail('ids must name two or more pieces beside each other.');
      const { track } = find(ids[0]);
      open(track);
      const { next, count } = joinClips(project, track.id, new Set(ids));
      if (count !== new Set(ids).size - 1) fail('Only pieces beside each other that run on in the file, such as the two sides of a split, can be joined.');
      project = next;
      return [];
    },
    freeze({ at, length = 1, id: wanted }) {
      number(at, 'at');
      number(length, 'length', 0.03, 600);
      const entry = wanted ? find(wanted) : entries().find(({ track, start, end }) => track.id === mainTrackId && at >= start && at <= end) ?? fail('There is no main clip at that time.');
      const asset = assets.get(entry.clip.assetId);
      open(entry.track);
      if (entry.track.kind !== 'video' || asset?.kind !== 'video' || isFrozen(entry.clip) || at < entry.start || at > entry.end) fail('Choose a moment inside a video clip.');
      const main = entry.track.id === mainTrackId;
      const { next, still, cutTime } = freezeClip({ ...project, rippleOthers: false }, entry, asset, at, length, projectRate(project, assets));
      for (const track of next.tracks) for (const clip of track.clips) if (clip.id === still.id) clip.by = 'claude';
      project = main ? ripple({ ...next, rippleOthers: project.rippleOthers }, cutTime, length) : { ...next, rippleOthers: project.rippleOthers };
      return [still.id];
    },
    work({ id: wanted, copy, work, face }) {
      const { clip, track } = find(wanted);
      open(track);
      const wish = cleanWork(work);
      const asset = wish ? assets.get(copy) ?? fail('Use the reverse_clip or improve_clip tool. They make the new file first.') : null;
      if (!wish && !clip.source) return [];
      if (asset && !project.items.includes(asset.id)) project = { ...project, items: [...project.items, asset.id] };
      const turned = workClip(clip, wish, asset);
      if (turned.face) turned.face = cleanFace({ ...turned.face, key: face });
      project = withClips(project, track.id, track.clips.map((item) => item.id === clip.id ? turned : item));
      return [];
    },
    separate({ id: wanted, parts }) {
      open(find(wanted).track);
      if (!Array.isArray(parts) || !parts.length) fail('Use the separate_audio tool. It makes the new files first.');
      const { next, ids } = withSeparated(project, wanted, parts.map(({ work, copy }) => ({ work: cleanWork(work), ...(copy && { copy: assets.get(copy) ?? fail('Use the separate_audio tool. It makes the new files first.') }) })));
      project = next;
      return ids;
    },
    // Music steps back for speech: ordinary volume points, down before each stretch and up after it.
    lower_under_speech({ id: wanted, speech, to, fade }) {
      const { clip, track, start } = find(wanted);
      open(track);
      if (!assets.get(clip.assetId)?.hasAudio) fail('This item has no sound.');
      if (!Array.isArray(speech) || !speech.length) fail('speech must be a list of [start, end] on the timeline, as analyze gives them.');
      const spoken = speech.map((run) => { if (!Array.isArray(run) || !(run[1] > run[0])) fail('Each stretch of speech needs [start, end].'); return { start: number(run[0], 'speech'), end: number(run[1], 'speech') }; }).sort((a, b) => a.start - b.start);
      const volume = lowerUnder(clip, start, spoken, { to: number(to ?? 0.25, 'to', 0, 1), fade: number(fade ?? 0.3, 'fade', 0.05, 3) });
      if (!volume) fail('There is no speech while this item plays.');
      project = withClips(project, track.id, track.clips.map((item) => item.id === clip.id ? { ...clip, keys: { ...clip.keys, volume } } : item));
      return [];
    },
    crossfade({ id: wanted, duration = 0.5 }) {
      const left = find(wanted);
      open(left.track);
      const next = nextTouching(entries(), left);
      if (!next || ![left, next].every(({ clip }) => assetSound(clip, assets))) fail('A crossfade needs a clip with sound that touches the next clip with sound on the same track.');
      const length = duration ? Math.min(number(duration, 'duration', ...blendLimits), blendLimit(left, next)) : 0;
      project = withClips(project, left.track.id, left.track.clips.map((item) => item.id === wanted ? { ...item, soundBlend: length ? { to: next.clip.id, duration: roundTime(length) } : undefined, ...(length && item.fadeOut && { fadeOut: 0 }) }
        : length && item.id === next.clip.id && item.fadeIn ? { ...item, fadeIn: 0 } : item));
      return [];
    },
    set_loudness({ goal, peak }) {
      if (goal !== undefined && !Object.hasOwn(loudnessGoals, goal)) fail(`goal must be one of ${Object.keys(loudnessGoals).join(', ')}.`);
      if (peak !== undefined) number(peak, 'peak', ...peakLimits);
      const { loudness, ...rest } = project;
      const next = cleanLoudness({ ...goalOf(project), ...(goal !== undefined && { goal }), ...(peak !== undefined && { peak }) });
      project = next ? { ...rest, loudness: next } : rest;
      return [];
    },
    // The app listened to the recording first and made the file.
    fill_room_tone({ id: wanted, room }) {
      const asset = assets.get(room) ?? fail('Use the fill_room_tone tool. It listens to the recording first.');
      find(wanted);
      const plan = roomPlaces(project, assets, wanted);
      if (plan.problem || !plan.places.length) fail(plan.problem ?? 'This recording has no silent places between its clips.');
      const before = new Set(entries().map(({ clip }) => clip.id));
      project = withRoom(project, assets, plan, asset);
      return entries().map(({ clip }) => clip.id).filter((item) => !before.has(item));
    },
    fit_music({ id: wanted, from, to, plan }) {
      if (!plan?.pieces) fail('Use the fit_music tool. It listens to the music first.');
      if (!plan.pieces.length) fail(noFit);
      find(wanted);
      const wish = musicWish(project, assets, wanted, from === undefined ? undefined : { start: from, end: to });
      if (wish.problem) fail(wish.problem);
      const before = new Set(entries().map(({ clip }) => clip.id));
      project = withMusic(project, assets, wish, plan);
      return entries().map(({ clip }) => clip.id).filter((item) => !before.has(item));
    },
    set_markers({ times, beats }) {
      const list = (values, name) => { if (!Array.isArray(values)) fail(`${name} must be a list of seconds.`); return values.map((time) => number(time, name)); };
      const old = project.markers ?? [];
      const extra = ['name', 'color', 'note', 'length'];
      const onClips = [];
      // A mark is a time, or a time with a name and more. One that stays where it was keeps what it had. Those on clips are only added or changed.
      const marks = (values) => {
        const places = list(Array.isArray(values) ? values.map((mark) => mark?.time ?? mark) : values, 'times');
        const wished = (mark, before) => {
          for (const key of ['name', 'note']) if (mark?.[key] !== undefined && typeof mark[key] !== 'string') fail(`The ${key} of a marker must be a text.`);
          if (mark?.color && !cleanMarkColor(mark.color)) fail(`color must be one of ${Object.keys(markColors).join(', ')}.`);
          if (mark?.length !== undefined) number(mark.length, 'length');
          return Object.fromEntries(extra.map((key) => [key, mark?.[key] ?? before?.[key]]).filter(([, value]) => value !== undefined));
        };
        places.forEach((time, index) => { if (values[index]?.on !== undefined) onClips.push({ time, clip: values[index].on, wished: (before) => wished(values[index], before) }); });
        return places.flatMap((time, index) => values[index]?.on === undefined ? [{ time, ...wished(values[index], old.find((mark) => !mark.beat && Math.abs(mark.time - time) < 0.02)) }] : []);
      };
      const { markers, ...rest } = project;
      const next = cleanMarkers([...(times === undefined ? old.filter(({ beat }) => !beat) : marks(times)),
        ...(beats === undefined ? old.filter(({ beat }) => beat) : list(beats, 'beats').map((time) => ({ time, beat: true })))]);
      project = next.length ? { ...rest, markers: next } : rest;
      for (const { time, clip, wished } of onClips) {
        const entry = find(clip);
        if (time < entry.start - 0.001 || time >= entry.end) fail(`${time} is not inside the item ${clip}.`);
        const there = allMarks(project).find((mark) => mark.clip === clip && Math.abs(mark.time - time) < 0.02);
        project = there ? changeMark(project, there, wished(there)) : markOnClip(project, entry, time, wished());
      }
      return [];
    },
    open_timeline: () => fail('open_timeline must be the only edit of its call, outside of a short. Read get_project after it.'),
    copy_timeline: () => fail('copy_timeline must be the only edit of its call, outside of a short. Read get_project after it.'),
    // Sorts and marks files in the library. It never takes one out.
    mark_files({ assets: files, folder, stars, color, note }) {
      if (!Array.isArray(files) || !files.length) fail('assets must be a list of asset ids.');
      for (const file of files) if (!project.items.includes(file)) fail(`There is no file "${file}" in this project.`);
      if (stars !== undefined && !(Number.isInteger(stars) && stars >= 0 && stars <= 5)) fail('stars must be a whole number from 0 to 5.');
      if (color && !cleanMarkColor(color)) fail(`color must be one of ${Object.keys(markColors).join(', ')}.`);
      for (const [key, value] of Object.entries({ folder, note })) if (value !== undefined && typeof value !== 'string') fail(`${key} must be a text.`);
      let home;
      for (const name of folder ? folder.split('/').map((part) => part.trim()).filter(Boolean).slice(0, 2) : []) {
        const there = foldersOf(project).find((one) => one.name === name && one.parent === home);
        if (there) { home = there.id; continue; }
        const made = addFolder(project, name, home);
        if (made.problem) fail(made.problem);
        project = made.next;
        home = made.id;
      }
      project = markFiles(project, files, { ...(folder !== undefined && { folder: home }), ...(stars !== undefined && { stars }), ...(color !== undefined && { color }), ...(note !== undefined && { note }) });
      return [];
    },
    // Grouped items move together when the user drags one of them, or when the main video under them moves.
    group({ ids }) {
      if (!Array.isArray(ids) || ids.length < 2) fail('ids must name two or more clips, texts or sounds.');
      for (const wanted of ids) open(find(wanted).track);
      project = groupItems(project, new Set(ids), id());
      return [];
    },
    ungroup({ ids }) {
      if (!Array.isArray(ids) || !ids.length) fail('ids must be a list of items.');
      for (const wanted of ids) open(find(wanted).track);
      project = ungroupItems(project, new Set(ids));
      return [];
    },
    set_canvas({ width, height, background, fps }) {
      const canvas = { ...defaultCanvas, ...project.canvas };
      if (width !== undefined || height !== undefined) {
        const [w, h] = canvasSize(project, assets);
        const even = (value, name) => Math.round(number(value, name, 16, 4096) / 2) * 2;
        const size = { width: even(width ?? w, 'width'), height: even(height ?? h, 'height') };
        const ready = ['portrait', 'landscape', 'square', 'social'].find((mode) => {
          const [a, b] = canvasSize({ ...project, canvas: { ...canvas, mode } }, assets);
          return a === size.width && b === size.height;
        });
        Object.assign(canvas, size, { mode: ready ?? 'custom' });
      }
      if (background !== undefined) canvas.background = validBackground(background) ? background : fail('background must be a color such as #ffffff, "blur" or an id that find_looks gives for backgrounds.');
      project = { ...project, canvas };
      if (fps !== undefined) project.fps = frameRates.includes(fps) ? fps : fail(`fps must be one of ${frameRates.join(', ')}.`);
      return [];
    },
    set_transition({ after, kind, duration = 0.5, sound = true }) {
      const [left, right] = project.tracks.filter((track) => track.kind === 'video').flatMap(cutPairs).find(([{ clip }]) => clip.id === after) ?? [];
      if (!left) fail('after must be the id of a video clip that touches the next clip on its track.');
      open(trackOf(left.track.id));
      const transitions = project.transitions.filter(({ from }) => from !== after);
      if (kind != null) {
        if (!Object.hasOwn(transitionKinds, kind)) fail(`Unknown transition "${kind}". ${unknownLook('transitions', kind)} null removes it.`);
        number(duration, 'duration', 0.08, 2);
        const limit = transitionLimit(left, right, kind, assets);
        if (limit < 0.08) fail('The clips beside this cut are too short for a transition.');
        transitions.push({ from: after, to: right.clip.id, kind, duration: Math.min(duration, limit), ...(sound && { sound: true }) });
      }
      project = { ...project, transitions };
      return [];
    },
    set_caption_look({ ready, rhythm, look, languages, clear_own_looks: clear }) {
      const { duration } = evaluate(project);
      if (ready !== undefined) {
        if (!Object.hasOwn(captionLooks, ready)) fail(`Unknown look "${ready}". ${unknownLook('caption_looks', ready)}`);
        const [width, height] = canvasSize(project, assets);
        project = applyCaptionLook(project, ready, { aspect: width / height, duration });
      }
      if (rhythm !== undefined) {
        if (!Object.hasOwn(rhythms, rhythm)) fail(`Unknown rhythm "${rhythm}". Use ${Object.keys(rhythms).join(', ')}.`);
        project = { ...project, captions: inRhythm(project.captions, rhythm, duration, project.captionShow) };
      }
      if (languages !== undefined) {
        if (!Object.hasOwn(captionShows, languages)) fail(`languages must be one of ${Object.keys(captionShows).join(', ')}.`);
        const { captionShow, ...rest } = project;
        project = { ...rest, ...(languages !== 'both' && { captionShow: languages }) };
      }
      const appearance = readLook(look, projectCaptionAppearance(project));
      project = { ...project, captionAppearance: appearance, captionStyle: appearance.style, captionLayout: appearance.layout,
        ...(clear && { captions: project.captions.map(({ appearance: own, ...cue }) => cue) }) };
      return [];
    },
    set_track({ track: reference, name, hidden, muted, volume, balance, tone, even_volume: even, below, above }) {
      const track = open(trackOf(reference) ?? fail(`There is no track "${reference}".`));
      const next = { ...track, ...(name !== undefined && { name: String(name).trim().slice(0, 60) || track.name }),
        ...(hidden !== undefined && { hidden: Boolean(hidden) }), ...(muted !== undefined && { muted: Boolean(muted) }) };
      if (volume !== undefined) {
        if (!['video', 'audio'].includes(track.kind)) fail('Only tracks with clips or sounds have a volume.');
        next.volume = number(volume, 'volume', 0, volumeLimit);
      }
      if (balance !== undefined || tone !== undefined || even !== undefined) {
        if (!['video', 'audio'].includes(track.kind)) fail('Only tracks with clips or sounds have these settings.');
        if (balance !== undefined) next.balance = cleanBalance(number(balance ?? 0, 'balance', -1, 1));
        if (tone !== undefined) next.tone = readTone(tone, next.tone);
        if (even !== undefined) next.even = even ? true : undefined;
      }
      let tracks = project.tracks.map((lane) => lane === track ? next : lane);
      if (below !== undefined || above !== undefined) {
        const other = trackOf(below ?? above) ?? fail(`There is no track "${below ?? above}".`);
        if (other === track) fail('A track cannot be placed beside itself.');
        tracks = tracks.filter((lane) => lane !== next);
        tracks.splice(tracks.findIndex((lane) => lane.id === other.id) + (below === undefined ? 0 : 1), 0, next);
      }
      project = { ...project, tracks };
      return [];
    }
  };

  function addLayer(kind, edit) {
    const { start, length } = span(edit, layerPresets[kind][preset(kind, edit.preset)].length ?? 3);
    const clip = { id: id(), start, in: 0, out: length, preset: edit.preset, intensity: number(edit.intensity ?? 1, 'intensity', 0, 1), by: 'claude' };
    if (edit.mask || edit.masks) maskOver(clip, edit);
    if (clip.preset === 'zoom') {
      const base = layerZoom(clip);
      clip.zoom = zoom(edit.zoom ?? {}, { ...base, release: edit.zoom?.ramp ?? base.release });
    }
    else if (edit.zoom) fail('zoom settings are only for the "zoom" effect.');
    if (clip.preset === 'adjust') paintOver(clip, edit);
    else if (edit.color !== undefined || edit.grade !== undefined) fail('color and grade are only for the "adjust" filter.');
    placeOnTrack(kind, animate(clip, edit.animate, start), edit.track);
    return [clip.id];
  }

  function translated(words) {
    if (words == null || words === '') return {};
    if (typeof words !== 'string' || words.length > secondLimit) fail(`translation must be a text of up to ${secondLimit} letters, or null.`);
    const second = cleanSecond(words);
    return second ? { second } : {};
  }

  // Captions may share time when each has its own place on screen.
  function separate(cue, captions) {
    const [width, height] = canvasSize(project, assets);
    const name = ({ text: words, start, end }) => `"${words.replaceAll('\n', ' / ')}" (${round(start)} to ${round(end)})`;
    const other = captions.find((item) => item.id !== cue.id && captionsCollide(cue, item, projectCaptionAppearance(project), width / height));
    if (other) fail(`The caption ${name(cue)} would cover ${name(other)}. End one before the other starts, or give one its own place with look.y.`);
  }

  function changeCaption(cue, edit) {
    known(['do', 'id', 'off', 'text', 'translation', 'start', 'end', 'line2_at', 'look'], edit, 'A caption');
    const { start, length } = span({ start: edit.start ?? cue.start, end: edit.end ?? (edit.start === undefined ? cue.end : edit.start + cue.end - cue.start) });
    const end = roundTime(start + length);
    const { reveal, words, ...rest } = switched(cue, edit.off);
    const next = { ...rest, start, end, text: edit.text === undefined ? cue.text : text(edit.text) };
    if (edit.translation !== undefined) { delete next.second; Object.assign(next, translated(edit.translation)); }
    // Word times belong to the old length. Words that stayed keep theirs in another wording.
    if (words && Math.abs(length - (cue.end - cue.start)) < 0.002) next.words = rewordCaption(cue, next.text).words;
    if (!next.words) next.words = timedCaption(next, heard()).words;
    if (!next.words) delete next.words;
    const line2At = edit.line2_at === undefined ? reveal && next.text.includes('\n') ? start + reveal : null : edit.line2_at;
    Object.assign(next, line2(line2At, start, end, next.text));
    if (edit.look !== undefined) next.appearance = edit.look === null ? undefined : readLook(edit.look, cue.appearance ? normalizeCaptionAppearance(cue.appearance) : projectCaptionAppearance(project));
    if (start !== cue.start || end !== cue.end || edit.look !== undefined) separate(next, project.captions);
    project = { ...project, captions: project.captions.map((item) => item.id === cue.id ? next : item).sort((a, b) => a.start - b.start) };
    return [];
  }

  if (!Array.isArray(edits) || !edits.length || edits.length > 300) fail('edits must be a list of 1 to 300 edits.');
  for (const [index, edit] of edits.entries()) {
    try {
      if (!edit || !Object.hasOwn(editFields, edit.do ?? '')) fail(`"do" must be one of ${editNames.join(', ')}.`);
      known(['do', ...editFields[edit.do]], edit, edit.do);
      created.push(steps[edit.do](edit));
    } catch (error) { throw new Error(`Edit ${index + 1}${edit?.do ? ` (${edit.do})` : ''}: ${error.message} Nothing was changed.`); }
  }
  return { project, created };
}
