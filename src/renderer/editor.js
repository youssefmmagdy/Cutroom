import { createBackgroundPicker } from './background-picker.js';
import { fillIcons, icon } from './icons.js';
import { createTimeline, mediaDragType, retimeClip, timecode, timeFrom } from './timeline.js';
import { reachableFonts } from './text-layer.js';
import { createAudioPreview } from './audio-preview.js';
import { createPreviewZoom } from './preview-zoom.js';
import { likeFirst } from './caption-languages.js';
import { createCaptionPanel } from './caption-panel.js';
import { captionPlacement, captionStyles, clearCaption, isSticker, defaultCaptionLayout, defaultCaptionStyle, normalizeCaptionAppearance, projectCaptionAppearance, registerFonts } from './caption-styles.js';
import { addTrack, adjustRipple, adjustRipples, animatedProperties, audioStems, balancedColor, blendModes, canvasSize, cleanLoop, cleanMarkers,
  clipFades, clipLength, clipLoops, clipMotions, clipSpeed, clipStep, elapsedAt, sourceAfter, speedAt, speedLimits, colorAdjustments, colorProperties, defaultCanvas, defaultTransform,
  evaluate, frameEdge, frameRates, onFrame, projectRate, isFrozen, isLayerKind, isMoving, isTimedKind, layerPresets, pacedEffects, paceLimits, layerZoom, legacyTracks, mainTrackId, makeTrack,
  drawnTransitions, isShown, cleanRange, shownCaptions, followParts, followShift, followedSpot, keepInFrame, maskAt, sourceSpot, maskProperties, maskShapes, mediaTime, pictureGeometry, motionLimits,
  neutralColor, newMask, placePicture, retimeCaption, cleanWork, workClip, workRange, roomFor, roundTime as cleanTime, sequence, sourceAt, splitCaption, timedEntry, transformAt, storedTransitions,
  cutPairs, trackEntries, transitionKinds, transitionLimit, trimRoom, followedMask, recordingOf, spotOnCanvas, transitionWindows,
  withClips, zoomProperties, cleanFace, cleanOutline, faceCovers, faceRange, faceTouches, lipColors, outlineKinds, loopLimits } from './project-model.js';
import { changeTogether, closeAllGaps, closeGap, freezeTogether, gapAt, groupItems, keepTogether, moveTogether, near, neighbours, rollCut, slipClip, splitTogether, tidyRow, tidyRows, ungroupItems, withGroups } from './arrange.js';
import { createGuides } from './guides.js';
import { createPanelSizes } from './panel-sizes.js';
import { createPicturePanel } from './picture-panel.js';
import { addSteps, createChoiceCards, dressSlider, fillRange, say } from './setting-rows.js';
import { createTabStrip, rollSideways } from './tab-strip.js';
import { createScopes } from './scopes.js';
import { createCompare } from './compare.js';
import { createCameraPanel } from './camera-panel.js';
import { shiftCamera, soundFrom, soundPart, switchCamera } from './cameras.js';
import { createShortcuts } from './shortcuts.js';
import { createCommandSearch } from './command-search.js';
import { createEditList } from './edit-list.js';
import { createSecondScreen } from './second-screen.js';
import { editName } from './edit-names.js';
import { sounds, startingVolume } from './sound-library.js';
import { createPictureControls, createPicturePreview, createQualityChoice, pictureToGrab, spotInPicture } from './picture-preview.js';
import { cleanMoving, movingLimits } from './moving-pictures.js';
import { clipAt, dropKeys, editValues, highestValue, keyLimits, keysAt, moveKeys, putKeys, sameMoment, stillKeys, valueNow, withRest } from './keyframes.js';
import { createKeyframePanel } from './keyframe-panel.js';
import { clipPose, createMotionCards } from './motion-cards.js';
import { createTitleEditor } from './title-editor.js';
import { soundVariant, voiceChoices } from './voice-effects.js';
import { bandLimit, cleanTone, heightOf, lowerUnder, speechOnTimeline, toneBands, toneTools, volumeAt } from './sound-mix.js';
import { createMixer } from './mixer.js';
import { movedBlend } from './sound-blend.js';
import { createListening } from './listening.js';
import { cleanLoudness, goalOf } from './loudness-goals.js';
import { createSoundPanel } from './sound-panel.js';
import { createVoiceRecorder } from './voice-recorder.js';
import { createSpeedCurve } from './speed-curve.js';
import { cleanGrade, matchGrid } from './color-grade.js';
import { createGradePanel } from './grade-panel.js';
import { faceReach, foundFaces, loadFaces, useFaces, useLuts } from './picture-chip.js';
import { alwaysBeneath, brightLayer, faceWay, followOf, pictureBeneath, rangeBeneath } from './layer-follow.js';
import { recolorPixels } from './picture-painter.js';
import { aroundSpot, pickPlace, pixelsAt } from './color-eye.js';
import { pickFrom, usable, whiteBalance } from './color-tools.js';
import { progressInk } from './picture-effects.js';
import { createLayoutPanel } from './layout-panel.js';
import { picturesFor, sortedLayouts } from './layouts.js';
import { addTextTemplate, addVideoTemplate, shapesIn, shapesInVideo, textTemplates, videoTemplates } from './templates.js';
import { createEditingLibrary } from './editing-library.js';
import { MoveProblem, addMove, moves, shapesOf, soundsIn } from './moves.js';
import { createSoundMaker } from './sound-maker.js';
import { clipLimit, cutTimes } from './cuts.js';
import { talkers } from './transcript.js';
import { createTalkPanel } from './talk-panel.js';
import { createCutMenu } from './cut-menu.js';
import { separateWork, withSeparated } from './separate.js';
import { ToolProblem } from './cut-tools.js';
import { createClipMenu, libraryMenuFor, lookParts } from './clip-menu.js';
import { onlyChosen, pickOut, rangeWith, spanOf, switchOff } from './clip-extras.js';
import { closedTimelines, everyTimeline, alone, openedTimeline, openTimelineId, timelineFormats, timelinesOf, viewOf } from './timelines.js';
import { createTimelineTabs } from './timeline-tabs.js';
import { createMediaView } from './media-view.js';
import { allMarks, chapterMarks, changeMark, clipUnder, markOnClip, removeMark, toggleOnClip } from './markers.js';
import { createMarkerList } from './marker-list.js';
import { changeRows, duplicateRow, rowSizes } from './rows.js';
import { colorName } from './mark-colors.js';
import { createMediaDetails, paintColors } from './media-details.js';
import { markColors, markFiles } from './media-library.js';
import { carried, compoundOf, joinInto, nextName, nextStale, openedInside, redrawn, takeApart, withCompounds, withInside, withoutFiles } from './compounds.js';
import { createOwnPresets } from './own-presets.js';
import { createTrimDialog } from './trim-dialog.js';
import { createSourceViewer } from './source-viewer.js';
import { createCutView } from './cut-view.js';
import { createDragTools } from './drag-tools.js';
import { edgeTo, goesOn, joinClips, nearestEdge, rippleTrim, slideClip, stretchClip } from './trim-tools.js';
import { insertPart, isMarked, markedPart, partClip, rowKind, withItemInfo } from './source-edits.js';
import { logs } from './camera-logs.js';
import { chaptersOf } from './chapters.js';
import { partOf, shortOf } from './shorts.js';
import { createBrandPanel } from './brand-panel.js';
import { createDownloads } from './downloads.js';
import { createExportPanel } from './export-panel.js';
import { onlineFonts } from './font-library.js';
import { createMaskPanel } from './mask-panel.js';
import { createMaskPen } from './mask-pen.js';
import { createCornerPen } from './corner-pen.js';
import { createScreenPanel } from './screen-panel.js';
import { addMask, addPoint, freed, maskExtras, maskGroup, masksOf, moveMask, removeMask, removePoint, swapMask } from './mask-tools.js';
import { boxQuad, cleanCorners, cornersFor, cornersRest, isFlat, maskView, ontoQuad, pictureView, standing, through } from './corners.js';
import { cardRest } from './devices.js';
import { spaceMoves } from './space-moves.js';
import { cardLook, deviceOn, spaceMoveOn } from './form-edits.js';
import { screenPath } from './screen-follow.js';
import { createFontLoader, createFontNotice, createFontPicker } from './font-picker.js';
import { createEmojiCards } from './emoji-cards.js';
import { stickers } from './sticker-library.js';
import { cleanShape, titleName, wholeShape } from './shape-items.js';
import { applyEdits, changesBetween, describeProject } from './claude-edits.js';
import { createAiReplay, editSteps } from './ai-replay.js';
import { createClaudeChat } from './claude-chat.js';
import { createClaudePanel } from './claude-panel.js';
import { createScreenRecorder } from './screen-recorder.js';
import { slider } from './text-look-panel.js';
import { askAboutRest, askWhatNext, createRecordPanel } from './record-panel.js';
import { landRecording } from './record-landing.js';
import { createZoomPanel } from './zoom-panel.js';
import { addZooms, hasIdeas, ideasIn, spotsOf, zoomIdeas } from './zoom-ideas.js';

const $ = (id) => document.getElementById(id);
const bridge = window.cutroom;
const emptyProject = () => ({ name: 'Untitled', items: [], tracks: legacyTracks(), canvas: defaultCanvas, rippleOthers: false, captions: [], transitions: [],
  captionLanguage: 'auto', captionStyle: defaultCaptionStyle, captionLayout: defaultCaptionLayout });
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
const bareTime = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const audio = { muted: false };
const selectedSources = new Set();
let project = emptyProject();
let projectToken = null;
let legacyProject = false;
let saved = JSON.stringify(project);
let saveTimer;
let saving;
let saveError;
let atHome = true;
let assets = new Map();
let artwork = new Map();
let coversRequested = new Set();
let undo = [];
let redo = [];
let captionInputGroup;
let entries = [];
let allEntries = [];
let selected = null;
let selectedClips = new Set();
let selectedCaptions = new Set();
let clipboard;
let time = 0;
let total = 0;
let generation = 0;
let active = null;
let playing = false;
let playbackFrame;
let clock;
let ready = false;
let importBusy = false;
let projectBusy = false;
let navigating = false;
let closeBusy = false;
let toastTimer;
let transitionCut;
// The keyframes of one moment that were clicked on the timeline: { id, time }, with the time in the source.
let chosenKey = null;
let copiedKeys;
let audioLibrary = false;
// Counts every change to the project, whoever makes it, so Claude never edits a version it has not seen.
let revision = Math.floor(Math.random() * 1e5) * 1000;
let seenByClaude;
const aiReplay = createAiReplay({ getTime: () => time, seek, follow: () => timeline.updateTime(time, true),
  exists: (id) => Boolean(findEntry(id)) || project.captions.some((cue) => cue.id === id) });
// Every edit of the AI can be watched later too, so its steps stay with its undo step.
function showAiEdit(before, created) {
  const steps = editSteps(before, project, assets, created);
  if (undo.at(-1)?.claude) undo.at(-1).steps = steps;
  aiReplay.show(steps);
}

fillIcons();

let cleaning = false;
const audioPreview = createAudioPreview($('audio-preview'), (id) => bridge.proxy(id), (id, variant) => bridge.voice(id, variant),
  (name) => flash(`Unable to preview audio from ${name}.`, true), (id, variant, number) => bridge.soundBlock(id, variant, number));
const picturePreview = createPicturePreview($('video'), $('title-overlay'), (id) => bridge.proxy(id), notice,
  (name) => { if (!importBusy) status(name ? `Making a light preview copy of ${name}…` : 'Ready', Boolean(name)); });
createQualityChoice($('preview-quality'), picturePreview);
createPreviewZoom();
createPanelSizes();
const backgroundPicker = createBackgroundPicker({ select: $('canvas-fill'), colorRow: $('canvas-color-row'), color: $('canvas-color'), cards: $('canvas-cards'),
  choose: (background) => commit({ ...project, canvas: { ...project.canvas, background } }) });
const guides = createGuides({ aspect: canvasAspect });
const scopes = createScopes({ picture: $('video') });
const compare = createCompare({ redraw: () => redrawPreview(), bridge, sure: async (heading, question) => await confirmChoice({ heading, question, discard: 'Delete' }) === 'discard', flash: (note) => flash(note instanceof Error ? message(note) : note, note instanceof Error),
  listed: () => { if (project) renderInspector(); }, shot: referenceShot, match: matchReference });
picturePreview.setAround(compare.around);
const cameraPanel = createCameraPanel({ now: () => ({ entry: cameraPiece(), project, assets }), playable: (asset, light) => picturePreview.playable(asset, light || undefined),
  coverOf: (id) => artwork.get(id)?.cover, lent: (video) => picturePreview.shows(video), choose: switchTo, sound: chooseSound, shift: moveCamera,
  opened: () => updatePreview(), closed: () => picturePreview.dropGuests(), seen: () => picturePreview.redraw() });
picturePreview.setGuests((id) => cameraPanel.videoOf(id));
const shortcutKeys = createShortcuts();
// The frame rate that cuts, steps and the time display use.
const rate = () => projectRate(project, assets);
const removeItem = () => { chosenKey = null; removeClip(); };
const pictureControls = createPictureControls({
  guides, remove: removeItem,
  pause, refresh: paintPictureControls,
  draft(entry, moved) {
    const transform = unshifted(moved, shiftOfClip(entry));
    draftClip(entry, { transform });
  },
  finish(entry, moved) {
    const transform = unshifted(moved, shiftOfClip(entry));
    if (currentEntry()?.clip === entry.clip) {
      const before = transformAt(entry.clip, keyframeTime(entry));
      const changes = Object.fromEntries(Object.keys(animatedProperties)
        .filter((key) => transform[key] !== before[key]).map((key) => [key, transform[key]]));
      setValues(entry, changes, bothWays(entry.clip, changes));
    }
    updatePreview();
    paintPictureControls();
  },
  draftMask(real, mask) { const entry = onMask(real); draftMasked(entry, restingMask(entry, mask)); },
  finishMask(real, mask) {
    if (currentEntry()?.clip === real.clip) {
      const entry = onMask(real);
      const [next, before] = [restingMask(entry, mask), clipAt(entry.clip, keyframeTime(entry)).mask];
      setMasked(entry, Object.fromEntries(['x', 'y', 'width', 'height'].filter((key) => next[key] !== before[key]).map((key) => [`mask.${key}`, next[key]])));
    }
    updatePreview();
    paintPictureControls();
  },
  cancel() { updatePreview(); paintPictureControls(); }
});
$('transition-style').append(...presetOptions(transitionKinds));
// Text is laid out at the full canvas size and scaled down to the preview, so it matches the export exactly.
function fitText() {
  const [width] = canvasSize(project, assets);
  $('text-stage').style.setProperty('--text-scale', $('monitor-frame').clientWidth / width);
}
new ResizeObserver(fitText).observe($('monitor-frame'));
const secondScreen = createSecondScreen({ button: $('second-screen'), flash: (...words) => flash(...words), onDraw: (copy) => picturePreview.onDraw(copy), size: () => canvasSize(project, assets) });
const mainTrack = () => project.tracks.find(({ id }) => id === mainTrackId);

let visuals = [];
let previewProject = null;
function clearPreviewProject() {
  if (!previewProject) return;
  previewProject = null;
  const evaluated = evaluate(project);
  const [width, height] = canvasSize(project, assets);
  picturePreview.setTimeline(evaluated.visuals, assets, width, height, total, drawnTransitions(project, assets), project.canvas.background, evaluated.titles);
  timeline.render(state());
}
function state() {
  return { fileColor: (id) => fileColors ? markColors[outerProject().itemInfo?.[id]?.color] : undefined, tracks: previewProject?.tracks ?? project.tracks, captions: previewProject?.captions ?? project.captions, transitions: previewProject?.transitions ?? project.transitions, markers: allMarks(project), range: cleanRange(project.range, total), speedLines,
    selectedCaption: captionPanel.opened ? captionPanel.selection : null, chosenKey: keyEntry() && chosenKey, assets, artwork, selectedClips, selectedCaptions, time, targetTrack, rate: rate(), solo: listening.alone,
    compounds: new Map(project.compounds?.map((entry) => [entry.assetId, entry])) };
}

// The row that new items go to first, chosen by a click on its name or by adding it.
let targetTrack = null;
// Whether clips with a speed curve show it on the timeline.
let speedLines = localStorage.getItem('speed-lines') === 'on';
// While something is dragged, the real edit runs as a trial: nothing is saved, and the timeline shows what would come out.
let trial;
// The choices of a table of presets, under the names of their groups.
function presetOptions(presets) {
  return Object.entries(Object.groupBy(Object.entries(presets), ([, { group }]) => group)).map(([label, entries]) => {
    const group = Object.assign(document.createElement('optgroup'), { label });
    group.append(...entries.map(([id, { name }]) => new Option(name, id)));
    return group;
  });
}

function simulate(action) {
  trial = {};
  try { action(); } catch {}
  const { next, selection, group } = trial;
  trial = undefined;
  return next && { ...state(), tracks: next.tracks, captions: next.captions, transitions: next.transitions, selectedClips: group ?? new Set(selection ? [selection] : []) };
}
// What is being dragged from the library: { kind, length, drop(position) }.
let dragItem = null;
document.addEventListener('dragend', () => { dragItem = null; });

const dragTools = createDragTools({ openMenu: (menu) => clipMenu.open(menu), apply(tool, id, edge, at) {
  const entry = findEntry(id);
  if (!entry || entry.track.locked) return;
  if (tool === 'slide') {
    const next = slideClip(project, assets, id, at - entry.start);
    if (next || trial) return next && applyEdit(next, selected);
    return flash('A clip slides between two others that touch it. Here it has none on both sides.', true);
  }
  if (tool === 'stretch') return applyEdit(stretchClip(project, assets, id, edge, at, rate()), selected);
  // The start of the clip stays, so the end is what has to land on a picture.
  const value = frameEdge(edge === 'in' ? { ...entry, track: mainTrack() } : entry, edge, at, rate());
  applyEdit(rippleTrim(project, assets, id, edge, value), selected);
} });

const timeline = createTimeline({ tools: dragTools,
  state, seek: (position) => listening.scrub(position), select, selectRegion, pause, add, importFiles, trim, trimPreview, trimCaption, moveCaption, moveClip, trackAction, changeFade, editTransition, chooseKey, moveKey, changeVolume, toggleVolumePoint, tip: showTip,
  openCaption: openTimelineCaption, renameRow, trackMenu, editMenu, moveTrack, aimTrack, rowMenu, dragged: () => dragItem, simulate,
  restorePreview: () => { seek(time); renderInspector(); },
  slip: slipBy, roll: (id, edge, at) => applyEdit(rollCut(project, assets, id, edge, at), selected),
  pairAt: (id, edge) => neighbours(project, id, edge)?.map(({ clip }) => clip.id),
  // Shows one moment of a clip while it is dragged.
  showFrame(id, value) { const entry = findEntry(id); if (entry?.track.kind === 'video') updatePreview(entry, value); },
  removeMarker: (at) => setMarkers((project.markers ?? []).filter((mark) => mark.time !== at)),
  openMarker, setRange, openCompound
});

const captionPanel = createCaptionPanel({
  bridge, project: () => project, commit, commitCaptionInput, seek, flash, message, duration: () => total,
  canGenerate: () => allEntries.some(({ clip, track }) => {
    const source = assets.get(clip.assetId);
    return source?.hasAudio && !source.missing && !track.muted && !clip.muted && highestValue(clip, 'volume') > 0;
  }),
  parseTime: parseTrim, formatTime: trimTime, aspect: canvasAspect, guides, connect: () => claudeChat.toggle(true),
  updateInspector: () => { renderInspector(); paintPictureControls(); }, updateTrack: () => timeline.render(state())
});
const titleEditor = createTitleEditor({ guides, remove: removeItem, rehearse, selection: currentEntry, update: replaceClip, select, pause,
  edit(values) { const entry = currentEntry(); if (entry) setValues(entry, values, bothWays(entry.clip, values)); },
  now: (entry) => clipAt(entry.clip, keyframeTime(entry)).appearance,
  invalid: (message, bad = true) => flash(message, bad),
  shiftOf(cue, position) {
    const [width, height] = canvasSize(project, assets);
    return followShift(cue.follow, position, { width, height, assets }, onScreen(position));
  } });
// What people say, as a text that can be cut.
const talkPanel = createTalkPanel({ bridge, seek, flash, message, cut: cutOut, makeVideo: openAsVideo, now: () => ({ allEntries, assets, total, time, playing }),
  peaksOf: (id) => artwork.get(id)?.peaks, shade: (pieces) => timeline.shade(pieces) });

const cutMenu = createCutMenu({ bridge, flash, message, status, longWork, artOf: (id) => artwork.get(id), importMore: () => performImport(() => bridge.import()),
  now: () => ({ project, assets, allEntries, selectedClips, rate: rate() }),
  apply: (next, id = selected, together) => commit(next, id, time, together && withGroups(next, new Set(together))) });

// The colors, the font and the logo that every project can use.
const brandPanel = createBrandPanel({ bridge, flash, message, now: () => ({ project, assets, total }), apply: (next, id = selected) => commit(next, id),
  addAsset(asset) {
    if (!assets.has(asset.id) || assets.get(asset.id).missing) assets.set(asset.id, asset);
    loadArt(assets.get(asset.id));
  } });

// Takes pieces of time out of the whole project in one step. `through` names the clips that talk. The answer is false when nothing
// was cut, or the names of locked rows that stayed as they were.
function cutOut(pieces, through) {
  const result = cutTimes(project, assets, pieces, { rate: rate(), through });
  const problem = !result ? 'Unlock the main video first.' : !result.removed ? 'These pieces are too short to cut.'
    : result.next.tracks.reduce((sum, { clips }) => sum + clips.length, 0) > clipLimit ? `That would make more than ${clipLimit} clips. Mark fewer pieces.` : null;
  if (problem) { flash(problem, true); return false; }
  commit(result.next, selected, result.after(time));
  return result.locked;
}

// A part of this video as a project of its own. This project stays as it is. `transcripts` are only there for a short.
function openAsVideo(range, through, name, transcripts) {
  const options = { rate: rate(), through, name };
  return projectAction('part', transcripts ? shortOf(project, assets, range, { ...options, transcripts }) : partOf(project, assets, range, options));
}

// Which file of the project a library sound became.
const soundAssets = new Map();
// Items that were saved for all projects.
const ownPresets = createOwnPresets({ bridge, flash, message, place: placePreset,
  sure: async (heading, question) => await confirmChoice({ heading, question, discard: 'Delete' }) === 'discard',
  pick() {
    const chosen = pickOut(project, assets, selectedClips, selectedCaptions);
    if (!chosen) { flash('Select something on the timeline first.', true); return undefined; }
    const [first] = chosenEntries();
    const count = selectedClips.size + selectedCaptions.size;
    const cue = project.captions.find(({ id }) => selectedCaptions.has(id));
    const name = count > 1 ? `${count} items` : first ? first.track.kind === 'title' ? titleName(first.clip) : (assets.get(first.clip.assetId)?.name ?? layerPresets[first.track.kind]?.[first.clip.preset]?.name ?? 'Preset').replace(/\.\w{2,5}$/, '') : cue.text;
    return { name: name.replace(/\s+/g, ' ').trim().slice(0, 60), project: { ...chosen.project, ...(chosen.compounds.length && { compounds: chosen.compounds }) } };
  } });
// Puts the items of a preset at the playhead. Its files belong to this project from now on.
function placePreset({ project: inner, assets: files }) {
  for (const asset of files) { if (!assets.has(asset.id) || assets.get(asset.id).missing) assets.set(asset.id, asset); loadArt(assets.get(asset.id)); }
  const { entries: chosen, duration } = evaluate(inner);
  pasteClips({ chosen, captions: inner.captions, main: chosen.filter(({ track }) => track.id === mainTrackId), anchor: 0, end: duration, transitions: inner.transitions, items: inner.items, compounds: inner.compounds });
  const lost = files.filter(({ missing }) => missing);
  if (lost.length) flash(`“${lost[0].name}” is not where it was. Right-click its clip and choose “Link to media”.`, true);
}

const trimDialog = createTrimDialog({ artOf: (id) => artwork.get(id), proxy: (id) => bridge.proxy(id), parseTime: parseTrim, formatTime: trimTime, pause,
  apply(id, from, to) {
    const entry = findEntry(id);
    if (!entry || entry.track.locked) return;
    const next = { ...entry.clip, in: from, out: to };
    const others = entry.track.clips.filter((clip) => clip.id !== id);
    if (entry.track.id === mainTrackId || roomFor(others, next)) { replaceClip(entry.clip, { in: from, out: to }); return; }
    // It is too long for its row now, so it goes onto another one.
    const { next: made, track } = rowFor(entry.track.kind, [next], undefined, changeTrack(entry.track.id, others));
    commit(changeTrack(track.id, [...track.clips, next], made), id);
    flash('It is longer than the room on its row, so it has another row now.');
  } });

const emojiCards = createEmojiCards({ bridge, flash, message, add: (code) => addEmoji(code), drag: (code, data) => editingLibrary.drag('emoji', code, data) });
// Several pictures at once: the Layouts tab and the entry in the right-click menu.
const layoutPanel = createLayoutPanel({ flash, clock: trimTime, now: () => ({ project, assets, time, selectedClips }), takeBack: () => history(undo, redo),
  commit(next, ids, at) { captionPanel.close(); commit(next, ids[0], at, new Set(ids)); }, changed: () => editingLibrary.redraw('layouts') });

const editingLibrary = createEditingLibrary({
  shown: { stickers: (tools) => emojiCards.show(tools) },
  extra: { templates: () => ownPresets.section(), layouts: () => layoutPanel.section() },
  frame: () => canvasSize(project, assets),
  spacing: () => layoutPanel.spacing,
  change(type) {
    audioLibrary = type === 'audio';
    $('speech').hidden = $('sound-maker').hidden = !audioLibrary;
    talkPanel.show(type === 'talk');
    $('caption-looks-tools').hidden = type !== 'captions';
    renderMedia();
  },
  apply: applyLibraryItem,
  preview: previewLibraryItem,
  // The sounds kept for all projects. Each answers with the new list, or nothing when it did not change.
  own: {
    list: () => bridge.mySounds(),
    async add(halal) {
      try {
        const { sounds: list, errors } = await bridge.addMySounds(halal);
        if (errors.length) flash(errors[0], true);
        return list;
      } catch (error) { flash(message(error), true); }
    },
    async keep() {
      const ids = selectedMediaIds().filter((id) => assets.get(id)?.kind === 'audio' && !assets.get(id).missing && !id.startsWith('sound-'));
      if (!ids.length) { flash('Select one or more audio files above first.', true); return; }
      try {
        const { sounds: list, errors } = await bridge.keepSounds(ids);
        flash(errors[0] ?? (ids.length === 1 ? 'Kept for all projects.' : `Kept ${ids.length} sounds for all projects.`), Boolean(errors.length));
        return list;
      } catch (error) { flash(message(error), true); }
    },
    async remove(key) {
      try { return await bridge.removeMySound(key); } catch (error) { flash(message(error), true); }
    }
  },
  // The cover of the picture under the playhead, or of any other picture in the project. The main video comes first: a logo
  // or a drawn mark over it shows nothing of a filter.
  sample() {
    const rank = ({ track, start, end }) => 2 * Number(time >= start && time < end) + Number(track.id === mainTrackId);
    const inView = allEntries.filter(({ track, clip }) => track.kind === 'video' && !clip.assetId.startsWith('shape-')).sort((a, b) => rank(b) - rank(a));
    return inView.map(({ clip }) => artwork.get(clip.assetId)?.picture).find((image) => image?.naturalWidth);
  },
  busy: () => playing,
  drag(type, id, data) {
    const shape = type === 'stickers' && stickers[id].shape;
    const kind = shape ? 'video' : { filters: 'filter', effects: 'effect', sounds: 'audio', transitions: 'transition', emoji: 'video' }[type] ?? 'title';
    const length = kind === 'audio' ? assets.get(soundAssets.get(id))?.duration ?? 1 : kind === 'transition' ? 0 : ({ texts: textTemplates, stickers }[type] ?? layerPresets[kind])?.[id]?.length ?? 3;
    data.setData(mediaDragType, '');
    data.effectAllowed = 'copy';
    if (kind === 'audio') bridge.sound(id).then((asset) => {
      if (!assets.has(asset.id)) assets.set(asset.id, asset);
      soundAssets.set(id, asset.id);
      if (dragItem?.sound === id) dragItem.length = asset.duration;
      loadArt(assets.get(asset.id));
    }).catch(() => {});
    if (shape) loadShapes([shape]);
    if (type === 'texts') loadShapes(shapesIn(id));
    dragItem = { kind, length, ...(kind === 'audio' && { sound: id }), drop: (position) => applyLibraryItem(type, id, position) };
  }
});

createSoundMaker({ bridge, flash, message, made: (list) => editingLibrary.showOwnSounds(list), add: (id) => applyLibraryItem('sounds', id) });

function setIcon(element, name) {
  element.querySelector('i').innerHTML = icon(name);
}

function title(element, label, tip = label) {
  element.setAttribute('aria-label', label);
  element.title = tip;
}

let statusMessage = 'Opening editor…';
let statusBusy = true;
let compoundActivity;
function paintStatus() {
  const message = clipWork ? `${clipWork.label} ${Math.round(clipWork.part * 100)}%`
    : compoundActivity ? `${compoundActivity.label}${compoundActivity.part === null ? '…' : ` ${Math.round(compoundActivity.part * 100)}%`}`
      : statusMessage;
  $('status-text').textContent = message;
  $('status-dot').classList.toggle('busy', Boolean(clipWork || compoundActivity || statusBusy));
}
function status(message, busy = false) {
  statusMessage = message;
  statusBusy = busy;
  paintStatus();
}
function setCompoundActivity(activity) {
  compoundActivity = activity;
  paintStatus();
}
bridge.onCompoundProgress(({ jobId, part }) => {
  if (compoundActivity?.jobId !== jobId) return;
  compoundActivity.part = part;
  paintStatus();
});

function message(error) {
  return String(error?.message || error).replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
}

function flash(text, error = false) {
  if (trial) return;
  const toast = $('toast');
  toast.replaceChildren();
  const glyph = document.createElement('i');
  glyph.className = 'dynamic-icon';
  glyph.innerHTML = icon(error ? 'info' : 'check');
  const label = document.createElement('span');
  label.textContent = text.length > 530 ? `${text.slice(0, 527)}…` : text;
  toast.append(glyph, label);
  toast.classList.toggle('error', error);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, error ? 7500 : 3400);
}

function loadArt(asset) {
  if (asset.missing || coversRequested.has(asset.id)) return;
  const currentGeneration = generation;
  coversRequested.add(asset.id);
  bridge.artwork(asset.id).then((images) => {
    if (generation !== currentGeneration || assets.get(asset.id) !== asset) return;
    images.strip = null;
    setTimeout(() => sourceViewer.render(inProject));
    if (images.cover) Object.assign(images.picture = new Image(), { crossOrigin: 'anonymous', src: images.cover });
    artwork.set(asset.id, images);
    renderMedia();
    renderInspector();
    timeline.render(state());
    if (asset.kind === 'video') return bridge.strip(asset.id).then((strip) => {
      if (!strip || artwork.get(asset.id) !== images) return;
      const image = new Image();
      image.onload = () => {
        if (artwork.get(asset.id) !== images) return;
        images.strip = { image, count: strip.count };
        timeline.render(state());
        sourceViewer.render(inProject);
      };
      image.src = strip.url;
    });
  }).catch(() => {});
}

// Files that the user has to find: of the library and of all clips. What compound clips show is drawn again instead, and a file
// that nothing uses any more does not count.
const goneFiles = () => {
  if (![...assets.values()].some(({ missing }) => missing)) return [];
  const whole = wholeProject();
  const used = new Set([...whole.items, ...carried(whole).items]);
  return [...assets.values()].filter((asset) => asset.missing && used.has(asset.id) && !compoundOf(whole, asset.id));
};

function mediaCard(id) {
  const asset = assets.get(id);
  const current = active?.clip.assetId;
  const independent = asset.kind === 'audio';
  const card = document.createElement('div');
  card.className = `media-card${id === current ? ' active' : ''}`;
  card.dataset.asset = id;
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', asset.name);
  card.draggable = !asset.missing;
  card.title = asset.missing ? `${asset.name} · Source missing` : `${asset.name} · Double-click to watch it and mark a part`;
  card.innerHTML = `<button class="media-select" type="button">
      <span class="media-card-cover${independent ? ' audio-cover' : ''}"><i class="dynamic-icon">${icon(independent ? 'wave' : 'film')}</i><span class="media-card-time"></span></span>
      <span class="media-card-name"></span>
    </button>
    <span class="media-check" aria-hidden="true" hidden><i class="dynamic-icon">${icon('check')}</i></span>
    <button class="media-add" type="button"><i class="dynamic-icon">${icon(asset.missing ? 'folder' : 'plus')}</i></button>
    ${asset.missing ? '' : `<button class="media-watch" type="button"><i class="dynamic-icon">${icon('eye')}</i></button>`}`;
  const watch = card.querySelector('.media-watch');
  if (watch) { title(watch, `Watch ${asset.name} and mark a part`); watch.addEventListener('click', () => sourceViewer.open(asset)); }
  const pick = card.querySelector('.media-select');
  pick.setAttribute('aria-label', asset.name);
  const cover = artwork.get(id)?.cover;
  if (cover) {
    const img = document.createElement('img');
    img.src = cover;
    img.alt = '';
    img.draggable = false;
    card.querySelector('.media-card-cover').prepend(img);
  }
  card.querySelector('.media-card-time').textContent = asset.missing ? 'Missing' : asset.moving ? 'Moving' : asset.kind === 'image' ? 'Still' : bareTime(asset.duration);
  card.querySelector('.media-card-name').textContent = asset.name;
  if (!asset.missing && asset.kind !== 'image' && isMarked(project, id)) paintMarkedPart(card, asset);
  const action = card.querySelector('.media-add');
  title(action, asset.missing ? `Locate ${asset.name}` : `Add ${asset.name} at the playhead`);
  action.addEventListener('click', () => asset.missing ? relink(id) : add(id));
  pick.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey) {
      if (selectedSources.has(id)) selectedSources.delete(id);
      else selectedSources.add(id);
    } else {
      selectedSources.clear();
      selectedSources.add(id);
    }
    paintMediaSelection();
  });
  pick.addEventListener('dblclick', (event) => {
    if (!event.ctrlKey && !event.metaKey) asset.missing ? relink(id) : sourceViewer.open(asset);
  });
  pick.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (asset.missing) relink(id);
    else add(id);
  });
  card.addEventListener('dragstart', (event) => {
    const sources = selectedSources.has(id) ? selectedMediaIds() : [id];
    event.dataTransfer.setData(mediaDragType, '');
    const audio = sources.every((assetId) => assets.get(assetId).kind === 'audio');
    dragItem = { ids: sources, kind: audio ? 'audio' : 'video', drop: (position) => add(sources, position),
      length: sources.reduce((sum, assetId) => sum + clipLength(sourceClip(assets.get(assetId))), 0) };
    event.dataTransfer.effectAllowed = 'copy';
  });
  card.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    // The menu key of the keyboard has no place of its own.
    const box = card.getBoundingClientRect();
    openLibraryMenu(id, event.button === 2 ? event.clientX : box.left + 20, event.button === 2 ? event.clientY : box.top + 20);
  });
  return card;
}

function renderMedia() {
  const ids = librarySourceIds();
  const gone = goneFiles().length;
  $('missing-files').hidden = !gone;
  $('missing-files-text').textContent = `${gone} file${gone === 1 ? ' is' : 's are'} missing`;
  mediaView.render();
  $('media-count').textContent = ids.length;
  $('media-tip').hidden = !ids.length;
  $('media-caption').hidden = !ids.length;
  const inLibrary = new Set(project.items);
  for (const id of selectedSources) if (!inLibrary.has(id)) selectedSources.delete(id);
  paintMediaSelection();
}

// The card of a file shows which part of it is marked.
function paintMarkedPart(card, asset) {
  const part = markedPart(project, assets, asset);
  const line = Object.assign(document.createElement('span'), { className: 'media-card-part', innerHTML: '<b></b>' });
  Object.assign(line.firstChild.style, { left: `${part.in / asset.duration * 100}%`, width: `${(part.out - part.in) / asset.duration * 100}%` });
  card.querySelector('.media-card-cover').append(line);
  card.querySelector('.media-card-time').textContent = `${bareTime(part.out - part.in)} of ${bareTime(asset.duration)}`;
  card.title = `${asset.name} · Only the marked part is used: ${trimTime(part.in)} to ${trimTime(part.out)}`;
}

function librarySourceIds() {
  // Copies that belong to a clip are not shown; the file they were made from is.
  return project.items.filter((id) => !assets.get(id)?.made && !compoundOf(project, id) && (!audioLibrary || assets.get(id)?.kind === 'audio'));
}

function selectedMediaIds() {
  return librarySourceIds().filter((id) => selectedSources.has(id) && assets.has(id) && !assets.get(id).missing);
}

// Folders and marks belong to the whole project, so they are changed there.
const outerProject = () => levels.length ? levels[0].project : project;
function changeLibrary(next) {
  if (levels.length) { flash('Go back to the whole video first.', true); return false; }
  if (navigating || trial) return false;
  if (next !== project) commit(next, selected, time, selectedClips, selectedCaptions);
  return true;
}
async function jumpTo({ timeline: id, clip }) {
  if (id && id !== openTimelineId(outerProject()) || levels.length) { if (id ? showTimeline(id) === false : !timelinesReady()) return; }
  const entry = findEntry(clip);
  if (entry) { select(clip, false, true); seek(entry.start); }
}
const showDetails = createMediaDetails({ bridge, project: outerProject, assets: () => assets, change: changeLibrary, jump: jumpTo, trimTime });
const mediaView = createMediaView({ bridge, project: outerProject, assets: () => assets, shown: librarySourceIds, flat: () => audioLibrary, card: mediaCard, change: changeLibrary, details: showDetails,
  sign: (id) => [assets.get(id), artwork.get(id), artwork.get(id)?.cover, active?.clip.assetId === id], painted: paintMediaSelection, flash, menu: { open: (wish) => clipMenu.open(wish) },
  dragType: mediaDragType, dragged: () => dragItem?.ids, chosen: { list: () => chosenSources(), clear: () => selectedSources.clear(), remove(ids) { selectedSources.clear(); for (const id of ids) selectedSources.add(id); removeSources(); } } });
// Whether clips show the color of their file.
let fileColors = localStorage.getItem('file-colors') === 'on';
window.addEventListener('filecolors', () => { fileColors = !fileColors; localStorage.setItem('file-colors', fileColors ? 'on' : 'off'); timeline.render(state()); });

function paintMediaSelection() {
  for (const card of $('media-grid').children) {
    const selected = selectedSources.has(card.dataset.asset);
    card.classList.toggle('selected', selected);
    card.querySelector('.media-select').setAttribute('aria-pressed', String(selected));
    card.querySelector('.media-check').hidden = !selected;
  }
  const count = librarySourceIds().filter((id) => selectedSources.has(id)).length;
  $('media-caption-label').textContent = count ? `${count} selected` : audioLibrary ? 'PROJECT AUDIO' : 'PROJECT MEDIA';
  $('add-selected-media').hidden = !count;
  $('add-selected-media').disabled = !selectedMediaIds().length;
}

// Files go out of the project with a right-click or the Delete key. Nothing on the disk is touched.
const chosenSources = () => librarySourceIds().filter((id) => selectedSources.has(id));
function openLibraryMenu(id, x, y) {
  if (navigating) return;
  if (!selectedSources.has(id)) { selectedSources.clear(); selectedSources.add(id); paintMediaSelection(); }
  const ids = chosenSources();
  const asset = assets.get(id);
  clipMenu.open({ x, y, sections: libraryMenuFor({ count: ids.length, missing: ids.every((item) => assets.get(item).missing), file: asset.own, inside: levels.length > 0, free: withoutFiles(project, ids).gone.size > 0 }).toSpliced(1, 0, ...mediaView.menuOf(ids)) });
}
function removeSources() {
  if (levels.length) return flash('Go back to the whole video first.', true);
  const ids = chosenSources();
  const { next, gone } = withoutFiles(project, ids);
  const kept = ids.length - gone.size;
  if (!gone.size) return flash(kept === 1 ? 'The timeline shows this file. Delete its clips first.' : 'The timeline shows these files. Delete their clips first.', true);
  commit(next, selected, time, selectedClips, selectedCaptions);
  flash(`${gone.size === 1 ? `“${assets.get([...gone][0]).name}” is` : `${gone.size} files are`} no longer in the project. Nothing was deleted from your computer.${kept ? ` The timeline still shows the other ${kept === 1 ? 'one' : kept}.` : ''}`);
}

function currentEntry() {
  return findEntry(selected);
}

function findEntry(id) {
  return allEntries.find(({ clip }) => clip.id === id);
}

function trimTime(seconds) {
  const centiseconds = Math.round(seconds * 100);
  const minutes = String(Math.floor(centiseconds / 6000)).padStart(2, '0');
  return `${minutes}:${String(Math.floor(centiseconds / 100) % 60).padStart(2, '0')}.${String(centiseconds % 100).padStart(2, '0')}`;
}

function parseTrim(value) {
  const parts = value.trim().split(':');
  if (parts.length > 3 || !parts.every((part, index) => (index < parts.length - 1 ? /^\d+$/ : /^\d+(?:\.\d+)?$/).test(part))) return NaN;
  return parts.reduce((value, part) => value * 60 + Number(part), 0);
}

// The settings of the selected item are sorted into tabs, and each kind of item has its own. Some tabs have parts, in a
// row of their own below the tabs.
const inspectorTabs = {
  video: { Video: { Basic: ['picture-settings', 'keep-settings', 'improve-settings', 'keyframe-settings', 'order-section'], 'Remove BG': ['person-settings', 'cutout-settings'], Mask: ['mask-settings', 'keyframe-settings'], Screen: ['form-settings', 'keyframe-settings'], Retouch: ['face-settings'] },
    Audio: { Basic: ['clip-audio-settings', 'keyframe-settings'], 'Voice changer': ['voice-settings'] }, Speed: ['speed-settings'], Animation: ['motion-settings', 'keyframe-settings'], Tracking: ['tracking-settings'], Adjust: ['color-settings', 'keyframe-settings'] },
  audio: { Basic: ['clip-audio-settings', 'keyframe-settings'], 'Voice changer': ['voice-settings'], Speed: ['speed-settings'] },
  title: { Text: { Basic: ['title-settings', 'keyframe-settings'], Bubble: ['title-bubbles'], Effects: ['title-effects'] }, Animation: ['title-moves', 'keyframe-settings'], Tracking: ['tracking-settings'], 'Text to speech': ['title-speech'] },
  filter: { Filter: { Basic: ['layer-settings', 'color-settings', 'keyframe-settings'], Mask: ['mask-settings', 'keyframe-settings'] } },
  effect: { 'Special effects': { Basic: ['layer-settings', 'keyframe-settings'], Mask: ['mask-settings', 'keyframe-settings'] } }
};
const tabbed = [...new Set(Object.values(inspectorTabs).flatMap((tabs) => Object.values(tabs).flatMap((tab) => Array.isArray(tab) ? tab : Object.values(tab).flat())))];
const chosenTabs = {};
const chosenParts = {};
const tabStrip = createTabStrip($('inspector-tabs'));
rollSideways($('inspector-tabs'), '.inspector-tabs');

const stickerEntry = ({ track, clip }) => track.kind === 'title' && (Boolean(clip.shape) || isSticker(clip.text));
function tabsFor(entry) {
  const { track, clip } = entry;
  const asset = assets.get(clip.assetId);
  return Object.keys(inspectorTabs[track.kind] ?? {}).filter((name) => !(name === 'Audio' && (!asset?.hasAudio || isFrozen(clip)) || name === 'Speed' && isFrozen(clip) || name === 'Tracking' && track.id === mainTrackId ||
    name === 'Text to speech' && stickerEntry(entry)));
}

function openTab(entry) {
  const tabs = tabsFor(entry);
  return tabs.includes(chosenTabs[entry.track.kind]) ? chosenTabs[entry.track.kind] : tabs[0];
}
const partsOf = (entry, tab) => Array.isArray(inspectorTabs[entry.track.kind][tab]) ? [] : Object.keys(inspectorTabs[entry.track.kind][tab]).filter((name) => name !== 'Bubble' && !(name === 'Effects' && entry.clip.shape) || !stickerEntry(entry));
function openPart(entry, tab = openTab(entry)) {
  const parts = partsOf(entry, tab);
  const chosen = chosenParts[`${entry.track.kind} ${tab}`];
  return parts.includes(chosen) ? chosen : parts[0];
}

function paintTabs(bar, names, open) {
  bar.hidden = !names.length;
  if (bar.dataset.tabs !== names.join()) {
    bar.dataset.tabs = names.join();
    bar.replaceChildren(...names.map((name) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.role = 'tab';
      button.dataset.tab = name;
      button.textContent = name;
      return button;
    }));
  }
  for (const button of bar.children) {
    button.setAttribute('aria-selected', String(button.dataset.tab === open));
    button.tabIndex = button.dataset.tab === open ? 0 : -1;
  }
}

function renderTabs(entry) {
  const tabs = entry && !captionPanel.opened ? tabsFor(entry) : [];
  const kind = entry?.track.kind;
  const open = tabs.length ? openTab(entry) : undefined;
  const part = open && openPart(entry, open);
  paintTabs($('inspector-tabs'), tabs, open);
  const parts = open ? partsOf(entry, open) : [];
  paintTabs($('inspector-parts'), parts.length > 1 ? parts : [], part);
  const text = $('inspector-tabs').querySelector('[data-tab=Text]');
  if (text) text.textContent = entry.clip.shape ? 'Shape' : stickerEntry(entry) ? 'Sticker' : 'Text';
  tabStrip.paint();
  const shown = !open ? tabbed : part ? inspectorTabs[kind][open][part] : inspectorTabs[kind][open];
  for (const id of tabbed) $(id).classList.toggle('other-tab', !shown.includes(id));
  // What a chosen color reaches is shown only while its settings are open.
  if (compare.pick && (compare.pick.id !== entry?.clip.id || !shown.includes('color-settings'))) compare.showPick();
  $('title-save').hidden = open !== 'Text' || !entry || stickerEntry(entry);
  $('speed-reset').hidden = open !== 'Speed';
  $('inspector-foot').hidden = $('title-save').hidden && $('speed-reset').hidden;
  if (open === 'Text to speech') fillTitleVoices();
}

for (const bar of [$('inspector-tabs'), $('inspector-parts')]) {
  bar.addEventListener('click', (event) => {
    const entry = currentEntry();
    const button = event.target.closest('[data-tab]');
    if (!entry || !button) return;
    const { tab } = button.dataset;
    if (bar.id === 'inspector-tabs') chosenTabs[entry.track.kind] = tab;
    else chosenParts[`${entry.track.kind} ${openTab(entry)}`] = tab;
    $('inspector-content').scrollTop = 0;
    renderTabs(entry);
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    paintPictureControls();
  });
  bar.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const tabs = [...bar.children];
    const next = tabs[(tabs.indexOf(event.target) + step + tabs.length) % tabs.length];
    next.click();
    next.focus();
  });
}

for (const [id, name] of Object.entries(blendModes)) $('picture-blend').add(new Option(name, id));
for (const field of document.querySelectorAll('[data-motion]')) {
  field.add(new Option('None', ''));
  for (const [id, name] of Object.entries(clipMotions)) field.add(new Option(name, id));
}
$('motion-loop').add(new Option('None', ''));
for (const [id, [name]] of Object.entries(clipLoops)) $('motion-loop').add(new Option(name, id));
const motionField = (name) => $('motion-settings').querySelector(`[data-motion=${name}]`);
// How long an animation takes. After a change it plays once.
function lengthSlider(part, field, name, [low, high], step, hint) {
  const made = slider({ name, low, high, step, factor: 1, unit: 's', hint }, (value, done) => {
    const entry = done && pictureEntry();
    if (!entry?.clip[field]) return;
    const next = { ...entry.clip[field], duration: clamp(value, low, high) };
    replaceClip(entry.clip, { [field]: field === 'motionLoop' ? cleanLoop(next) : next });
    renderInspector();
    rehearse(part);
  });
  addSteps(made.element);
  return made;
}
const motionLengths = {
  motionIn: lengthSlider('in', 'motionIn', 'Length', motionLimits, 0.05, 'How long the clip takes to come in. Shorter is faster.'),
  motionOut: lengthSlider('out', 'motionOut', 'Length', motionLimits, 0.05, 'How long the clip takes to go out. Shorter is faster.'),
  motionLoop: lengthSlider('loop', 'motionLoop', 'One round', loopLimits, 0.1, 'How long one round takes. The slow camera goes once over the whole clip: the shorter this time, the farther it goes.')
};
const clipCards = createMotionCards($('clip-motion-cards'), [{ id: 'in', name: 'In', select: motionField('motionIn'), time: motionLengths.motionIn.element },
  { id: 'out', name: 'Out', select: motionField('motionOut'), time: motionLengths.motionOut.element }, { id: 'loop', name: 'Loop', select: $('motion-loop'), time: motionLengths.motionLoop.element }], clipPose, rehearse);
// Which mask of the selected item the settings are for.
let maskPick = {};
const pickedMask = (clip) => maskPick.id === clip.id && maskPick.index < masksOf(clip).length ? maskPick.index : 0;
// The settings work on `clip.mask`, so the chosen mask takes that place while they do. `real` is the clip as it is stored.
const onMask = (entry, index = pickedMask(entry.clip)) => ({ ...entry, clip: swapMask(entry.clip, index), real: entry.clip, index });
function putMasked(entry, changes) {
  const { mask, masks, keys } = swapMask({ ...entry.clip, ...changes }, entry.index ?? 0);
  replaceClip(entry.real ?? entry.clip, { mask, masks, keys });
}
const setMasked = (entry, values) => putMasked(entry, { keys: undefined, ...editValues(entry.clip, keyframeTime(entry), values) });
const draftMasked = (entry, mask) => { const { keys, ...clip } = swapMask({ ...clipAt(entry.clip, keyframeTime(entry)), mask }, entry.index ?? 0); draftClip(entry, clip); };
// Puts a changed list of masks into the item and shows one of them.
function listMasks(entry, made, index) {
  maskPick = { id: made.id ?? entry.clip.id, index };
  replaceClip(entry.real ?? entry.clip, { mask: made.mask, masks: made.masks, keys: made.keys });
  renderInspector();
  paintPictureControls();
}
const wholeMask = () => ({ shape: 'free', x: 0, y: 0, width: 1, height: 1, angle: 0, feather: 0, round: 0, invert: false });
function drawMask(entry) {
  if (time < entry.start || time >= entry.end) seek(entry.start);
  pause();
  const { g, form, width, height } = standingNow(entry);
  pictureControls.render(null);
  maskPen.draw(maskView(wholeMask(), g, form), width, height);
  flash('Click on the preview to set points, pull for a curve, and click on the first point to close the shape. Escape stops.');
}
const renderMasks = createMaskPanel({
  choose(shape) {
    const entry = maskEntry();
    if (!entry || shape && entry.clip.mask?.shape === shape) return;
    maskPen.close();
    if (shape === 'free') { drawMask(entry); return; }
    if (!shape) { if (entry.clip.mask) listMasks(entry, { ...stillKeys(entry.real, masksOf(entry.real).map((_, index) => maskGroup(index))), mask: undefined, masks: undefined }, 0); return; }
    putMasked(entry, { ...keysWithout(entry.clip, ['mask.points']), mask: newMask(shape, assets.get(entry.clip.assetId) ?? canvasAsset(), entry.clip.mask) });
    paintPictureControls();
  },
  pick(index) { const entry = currentEntry(); if (!entry) return; maskPick = { id: entry.clip.id, index }; maskPen.close(); renderInspector(); paintPictureControls(); },
  add() {
    const entry = maskEntry();
    if (!entry) return;
    try { const made = addMask(entry.real, newMask('circle', assets.get(entry.clip.assetId) ?? canvasAsset())); listMasks(entry, made, masksOf(made).length - 1); } catch (error) { flash(message(error), true); }
  },
  remove(index) { const entry = maskEntry(); if (!entry) return; maskPen.close(); listMasks(entry, removeMask(entry.real, index), Math.max(0, entry.index - Number(index <= entry.index))); },
  move(index, to) { const entry = maskEntry(); if (entry) listMasks(entry, moveMask(entry.real, index, to), to); },
  change(values, index) { const now = currentEntry(); const entry = maskEntry() && onMask(now, index); if (entry?.clip.mask) putMasked(entry, { mask: { ...entry.clip.mask, ...values } }); },
  free() { const entry = maskEntry(); if (entry?.clip.mask) { putMasked(entry, { mask: freed(entry.clip.mask, assets.get(entry.clip.assetId) ?? canvasAsset()) }); paintPictureControls(); } },
  redraw() { const entry = maskEntry(); if (entry) drawMask(entry); }
});
const maskPen = createMaskPen({
  flash, cancel() { updatePreview(); paintPictureControls(); },
  draft(points) { const entry = maskEntry(); if (entry?.clip.mask) draftMasked(entry, { ...clipAt(entry.clip, keyframeTime(entry)).mask, points }); },
  finish(points) { const entry = maskEntry(); if (entry?.clip.mask) setMasked(entry, { 'mask.points': points }); updatePreview(); paintPictureControls(); },
  add(index, part) { const entry = maskEntry(); if (entry?.clip.mask) putMasked(entry, { keys: undefined, ...addPoint(entry.clip, 0, index, part) }); paintPictureControls(); },
  remove(index) { const entry = maskEntry(); if (entry?.clip.mask) putMasked(entry, { keys: undefined, ...removePoint(entry.clip, 0, index) }); paintPictureControls(); },
  drawn(made) {
    const entry = maskEntry();
    if (!entry) return;
    const { points, text, font, follow, ...before } = entry.clip.mask ?? newMask('box', canvasAsset());
    putMasked(entry, { ...keysWithout(entry.clip, ['mask.points', 'mask.x', 'mask.y', 'mask.width', 'mask.height', 'mask.angle']), mask: { ...before, round: 0, ...made, shape: 'free' } });
    paintPictureControls();
  }
});
// Where the picture of an item stands now, without its animations.
function standingNow(entry) {
  const [width, height] = canvasSize(project, assets);
  if (isLayerKind(entry.track.kind)) return { g: { x: width / 2, y: height / 2, w: width, h: height, angle: 0 }, form: {}, width, height };
  const { width: w, height: h } = assets.get(entry.clip.assetId);
  const clip = clipAt(entry.clip, keyframeTime(entry));
  const g = pictureGeometry(shifted(transformAt(entry.clip, keyframeTime(entry)), shiftOfClip(entry)), w, h, width, height);
  const shown = onScreen(time);
  return { g, form: standing(clip, g, time, sceneNow(), shown, shown.find((other) => other.clip.id === entry.clip.id)), clip, width, height };
}
// The four corners on the canvas.
const cornersNow = ({ g, form }) => form.pinned ?? boxQuad(g.w, g.h).map((point) => through(pictureView(g, form), point));
// What was dragged as changes of the four corner values. A turn in space is worked in, because the corners say everything then.
function cornerValues(entry, quad) {
  const { g, form } = standingNow(entry);
  if (form.pinned) {
    const was = cornersNow({ g, form });
    const { corners = cornersRest } = clipAt(entry.clip, keyframeTime(entry));
    return Object.fromEntries(quad.flatMap(([x, y], index) => ['x', 'y'].map((side, at) => { const name = `${['tl', 'tr', 'br', 'bl'][index]}${side}`; return [`corners.${name}`, clamp(corners[name] + ((at ? y : x) - was[index][at]) / (at ? g.h : g.w), -3, 3)]; })));
  }
  return Object.fromEntries(Object.entries(cornersFor(quad, g)).map(([name, value]) => [`corners.${name}`, value]));
}
const flatAgain = (clip) => ({ ...keysWithout(clip, ['space']), space: undefined });
const cornerPen = createCornerPen({
  cancel() { updatePreview(); paintPictureControls(); },
  draft(quad) { const entry = pictureEntry(); if (entry) draftClip(entry, { ...(!entry.clip.pin && { space: undefined }), corners: Object.fromEntries(Object.entries(cornerValues(entry, quad)).map(([name, value]) => [name.slice(8), value])) }); },
  finish(quad) {
    const entry = pictureEntry();
    if (entry) {
      const values = cornerValues(entry, quad);
      const next = entry.clip.pin || !entry.clip.space && !Object.keys(entry.clip.keys ?? {}).some((name) => name.startsWith('space.')) ? entry.clip : flatAgain(entry.clip);
      // When one corner moves with keyframes, all of them do.
      const names = Object.keys(values);
      const moving = names.find((name) => next.keys?.[name]);
      setValues(entry, values, moving ? { ...next, keys: { ...next.keys, ...Object.fromEntries(names.filter((name) => !next.keys[name]).map((name) => [name, next.keys[moving].map(({ time: at }) => ({ time: at, value: valueNow(next, name, at) }))])) } } : next);
    }
    updatePreview();
    paintPictureControls();
  }
});
const screenPanel = createScreenPanel({
  draft(values) {
    const entry = pictureEntry();
    if (!entry || time < entry.start || time >= entry.end) return;
    pause();
    const { keys, ...clip } = withRest(clipAt(entry.clip, keyframeTime(entry)), values);
    draftClip(entry, clip);
  },
  set(values) { const entry = pictureEntry(); if (entry) setValues(entry, values); renderInspector(); paintPictureControls(); },
  change(part, values) { const entry = pictureEntry(); if (entry) replaceClip(entry.clip, { [part]: { ...(part === 'card' ? { ...cardRest, color: '#ffffff', shade: '#000000' } : {}), ...entry.clip[part], ...values } }); renderInspector(); },
  reset(part) { const entry = pictureEntry(); if (entry) replaceClip(entry.clip, { ...keysWithout(entry.clip, [part]), [part]: undefined }); renderInspector(); paintPictureControls(); },
  look(id) { const entry = pictureEntry(); if (entry) replaceClip(entry.clip, cardLook(entry.clip, assets.get(entry.clip.assetId), id)); renderInspector(); paintPictureControls(); },
  device(values) {
    const entry = pictureEntry();
    if (!entry) return;
    replaceClip(entry.clip, deviceOn(entry.clip, values && { color: 'dark', ...entry.clip.device, ...values }, assets.get(entry.clip.assetId), canvasAsset()));
    renderInspector();
    paintPictureControls();
  },
  move(id) { const entry = pictureEntry(); if (entry) { replaceClip(entry.clip, spaceMoveOn(entry, id)); flash(`${spaceMoves[id].name}: change it with the keyframes below.`); } renderInspector(); paintPictureControls(); },
  async pin() {
    const entry = pictureEntry();
    if (!entry) return;
    if (time < entry.start || time >= entry.end) seek(entry.start);
    const made = await longWork(entry.clip.id, 'Following the screen', () => pinToScreen(entry, time));
    const now = made && findEntry(entry.clip.id);
    if (!now || now.track.locked) return;
    replaceClip(now.clip, made.changes);
    flash(`It is on the screen now.${lostTimes(made.lost)}`);
    paintPictureControls();
  },
  unpin() {
    const entry = pictureEntry();
    if (!entry?.clip.pin) return;
    replaceClip(entry.clip, unpinned(entry));
    renderInspector();
    paintPictureControls();
  }
});
function unpinned(entry) {
  const { g, form } = standingNow(entry);
  return { ...keysWithout(entry.clip, ['corners', 'space']), pin: undefined, space: undefined, corners: form.pinned ? cleanCorners(cornersFor(form.pinned, g)) : entry.clip.corners };
}
const lostTimes = (lost) => lost.length ? ` The screen was out of sight for a while (${lost.slice(0, 3).map(([from, to]) => `${formatTime(from)} to ${formatTime(to)}`).join(', ')}${lost.length > 3 ? ' and more' : ''}). The picture waits there: set its corners by hand.` : '';

// Follows the screen in the shot beneath, from the place where the four corners are now. `quad` are other corners on the canvas.
async function pinToScreen(entry, moment, quad, advance) {
  const shown = onScreen(moment);
  const self = shown.find(({ clip }) => clip.id === entry.clip.id);
  const scene = sceneNow();
  const corners = quad ?? cornersNow(standingNow(entry));
  const middle = through(ontoQuad([0, 0, 1, 1], corners), [0.5, 0.5]);
  const target = shown.slice(shown.indexOf(self) + 1).find((other) => {
    const asset = assets.get(other.clip.assetId);
    return other.track.kind === 'video' && ['video', 'image'].includes(asset?.kind) && !asset.missing && !other.clip.follow && !other.clip.pin && sourceSpot(other, { x: middle[0] / scene.width, y: middle[1] / scene.height }, moment, scene, shown, self).inside;
  });
  if (!target) throw new Error('There is no shot under this picture. Put it on a row above the shot with the screen first.');
  const { clip } = target;
  const asset = assets.get(clip.assetId);
  const spots = corners.map(([x, y]) => sourceSpot(target, { x: x / scene.width, y: y / scene.height }, moment, scene, shown, self));
  const still = [Math.max(0, mediaTime(target, moment)), ...spots.flatMap(({ x, y }) => [x, y])];
  const changes = (path) => ({ ...keysWithout(entry.clip, ['corners', 'space']), corners: undefined, space: undefined, pin: { assetId: clip.assetId, ...(entry.clip.pin?.light && { light: entry.clip.pin.light }), path } });
  if (asset.kind === 'image' || isFrozen(clip)) return { changes: changes([still]), lost: [] };
  const outside = spots.filter(({ x, y }) => x < 0.005 || x > 0.995 || y < 0.005 || y > 0.995).length;
  if (outside > 1) throw new Error('Go to a moment where at least three corners of the screen can be seen, and start there.');
  const [from, to] = [Math.max(entry.start, target.start), Math.min(entry.end, target.end)].map((edge) => sourceAfter(clip, edge - target.start)).sort((a, b) => a - b);
  const at = clamp(sourceAt(target, moment), from, to);
  const side = Math.min(...corners.map((point, index) => Math.hypot(point[0] - corners[(index + 1) % 4][0], point[1] - corners[(index + 1) % 4][1]))) / Math.min(scene.width, scene.height);
  const ways = [];
  for (const { x, y } of spots) {
    const seen = x > 0.005 && x < 0.995 && y > 0.005 && y < 0.995;
    ways.push(seen ? (await bridge.track(asset.id, { from: Math.max(0, from - 0.05), to: to + 0.05, at, x, y, size: clamp(side * 0.5, 0.07, 0.16) })).path : [[at, x, y, 1]]);
  }
  const { path, lost } = screenPath(ways, from, to, Math.min(30, asset.fps || 30));
  return { changes: changes(path), lost };
}

const slide = (input, value) => {
  input.value = value;
  input.style.setProperty('--fill', `${value}%`);
  input.nextElementSibling.value = `${Math.round(value)}%`;
};
// A slider that goes below zero is filled up to its own place.
function slideMask(input, value) { slide(input, value); if (Number(input.min) < 0) input.style.setProperty('--fill', `${(value - input.min) / (input.max - input.min) * 100}%`); }
// The mask of a picture, or of the place where a filter or an effect works.
function renderMask(real, asset, layer) {
  const index = pickedMask(real);
  const clip = swapMask(real, index);
  const { mask } = clip;
  renderMasks(real, index);
  $('mask-fields').hidden = !mask;
  for (const input of mask ? $('mask-fields').querySelectorAll('[data-mask]') : []) {
    const value = mask[input.dataset.mask] ?? { strength: 0.5, grow: 0 }[input.dataset.mask] ?? '';
    if (input.type === 'checkbox') input.checked = value;
    else if (input.type === 'range') slideMask(input, value * 100);
    else if (input.tagName === 'SELECT') input.value = value;
    else input.value = input.dataset.percent !== undefined ? Math.round(value * 1000) / 10 : value;
  }
  for (const box of $('mask-fields').querySelectorAll('[data-size]')) box.hidden = mask?.shape === 'split' || mask?.shape === 'strip' && Boolean(box.querySelector('[data-mask=width]'));
  $('mask-fields').querySelector('[data-sizes]').hidden = mask?.shape === 'split';
  $('mask-fields').querySelector('[data-round]').hidden = mask?.shape !== 'box';
  $('mask-effect-row').hidden = layer;
  $('mask-strength').hidden = !mask?.effect;
  $('mask-invert-name').textContent = mask?.effect ? 'Do it outside the mask instead' : layer ? 'Leave the inside as it is instead' : 'Hide the inside instead';
  $('mask-unfollow').hidden = $('mask-resize-row').hidden = !mask?.follow;
  $('mask-resize').checked = Boolean(mask?.follow?.resize);
  $('mask-follow').textContent = mask?.follow ? 'Follow again from here' : 'Follow what is inside';
  $('mask-follow').disabled = !layer && (asset?.kind !== 'video' || isFrozen(clip)) || Boolean(clipWork);
  $('mask-follow').title = layer ? 'The mask stays on what it covers now in the picture beneath it' : 'The mask stays on what it covers now, through the whole clip';
  const followed = layer && mask?.follow?.assetId;
  $('mask-follow-hint').hidden = !followed;
  if (followed) $('mask-follow-hint').textContent = `It follows something in “${assets.get(followed)?.name ?? 'a file that is gone'}”.${alwaysBeneath(visuals, findEntry(clip.id), followed) ? '' : ' Where another picture is on screen, this layer rests.'}`;
}

// Mask, cutout, blend mode and animations of the selected picture.
function renderLooks({ clip, track }, asset) {
  const locked = track.locked || asset?.missing;
  const layer = isLayerKind(track.kind);
  $('mask-settings').hidden = track.kind !== 'video' && !layer;
  $('mask-settings').disabled = locked;
  if (track.kind === 'video' || layer) renderMask(clip, asset, layer);
  for (const id of ['cutout-settings', 'motion-settings', 'person-settings', 'face-settings']) {
    $(id).hidden = track.kind !== 'video';
    $(id).disabled = locked;
  }
  $('form-settings').hidden = track.kind !== 'video';
  $('form-settings').disabled = locked;
  if (track.kind !== 'video') return;
  screenPanel.render(clip, { busy: Boolean(clipWork), still: track.id === mainTrackId });
  const { key } = clip;
  $('picture-blend').value = clip.blend ?? 'source-over';
  $('key-color').value = key?.color ?? '';
  $('key-strength-row').hidden = !key;
  if (key) slide($('key-strength'), key.strength * 100);
  $('outline-kind').value = clip.outline?.kind ?? '';
  for (const part of $('cutout-settings').querySelectorAll('[data-outline]')) part.hidden = !clip.outline;
  $('outline-color').value = clip.outline?.color ?? '#ffffff';
  slide($('outline-size'), (clip.outline?.size ?? 0.3) * 100);
  const busy = Boolean(clipWork);
  const cut = Boolean(clip.work?.person);
  $('person-settings').disabled = locked || busy || isFrozen(clip) || Boolean(asset?.id.startsWith('shape-')) || asset?.transparent && !cut;
  // The box stays ticked while the background is being removed, so the click is seen to have worked.
  const cutting = clipWork?.id === clip.id && clipWork.label === cutLabel;
  $('person-cut').checked = cut || cutting;
  $('person-progress').hidden = !cutting;
  $('person-behind').hidden = cut;
  $('face-settings').disabled = locked || busy;
  for (const input of $('face-touches').querySelectorAll('input')) slide(input, (clip.face?.[input.dataset.face] ?? 0) * 100);
  $('face-color-row').hidden = !clip.face?.lips && !clip.face?.blush;
  $('face-color').value = clip.face?.color ?? lipColors.Rose;
  $('face-cover').value = clip.face?.cover ?? '';
  $('face-strength-row').hidden = !clip.face?.cover;
  slide($('face-strength'), (clip.face?.strength ?? 0.5) * 100);
  for (const field of $('motion-settings').querySelectorAll('[data-motion]')) field.value = clip[field.dataset.motion]?.kind ?? '';
  for (const [name, { show }] of Object.entries(motionLengths)) show(clip[name]?.duration ?? (name === 'motionLoop' ? 1 : 0.5));
  paintBlur((clip.motionBlur ?? 0) * 100);
  $('motion-loop').value = clip.motionLoop?.kind ?? '';
  clipCards.render();
}

const maskEntry = () => { const entry = currentEntry(); return entry && (entry.track.kind === 'video' || isLayerKind(entry.track.kind)) && !entry.track.locked ? onMask(entry) : undefined; };
const pictureEntry = () => { const entry = currentEntry(); return entry?.track.kind === 'video' && !entry.track.locked ? entry : undefined; };
// Filters and effects cover the whole canvas, so their masks are measured on it.
function canvasAsset() { const [width, height] = canvasSize(project, assets); return { width, height }; }
function maskFrom({ clip }, field) {
  const name = field.dataset.mask;
  if (field.type === 'checkbox') return { ...clip.mask, [name]: field.checked };
  if (name === 'effect') return { ...clip.mask, effect: field.value || undefined, strength: field.value ? clip.mask.strength ?? 0.5 : undefined };
  if (!Number.isFinite(field.valueAsNumber)) return clip.mask;
  return { ...clip.mask, [name]: clamp(field.valueAsNumber / (field.dataset.percent !== undefined ? 100 : 1), ...maskProperties[name] ?? maskExtras[name] ?? [0, 1]) };
}
$('mask-fields').addEventListener('change', (event) => {
  const entry = maskEntry();
  const name = event.target.dataset.mask;
  if (entry?.clip.mask && name) {
    const made = maskFrom(entry, event.target);
    if (`mask.${name}` in keyLimits(entry.clip) && event.target.type !== 'checkbox') setMasked(entry, { [`mask.${name}`]: made[name] });
    else putMasked(entry, { mask: made });
  }
  renderInspector();
});
// Sliders show their result while they move.
for (const id of ['mask-fields', 'cutout-settings']) $(id).addEventListener('input', (event) => {
  const entry = maskEntry();
  if (!entry || event.target.type !== 'range') return;
  const { value } = event.target;
  slideMask(event.target, value);
  if (time < entry.start || time >= entry.end) return;
  pause();
  const look = event.target.id === 'key-strength' ? { key: { ...entry.clip.key, strength: value / 100 } }
    : event.target.id === 'outline-size' ? { outline: { ...entry.clip.outline, size: value / 100 } } : { mask: maskFrom(entry, event.target) };
  const { mask } = look;
  if (mask) draftMasked(entry, { ...clipAt(entry.clip, keyframeTime(entry)).mask, [event.target.dataset.mask]: mask[event.target.dataset.mask] });
  else draftClip(entry, look);
});
$('cutout-settings').addEventListener('change', ({ target }) => {
  const entry = pictureEntry();
  if (target.id.startsWith('outline')) {
    const kind = $('outline-kind').value;
    if (entry) replaceClip(entry.clip, { outline: cleanOutline({ kind, color: $('outline-color').value, size: $('outline-size').valueAsNumber / 100 }) });
    renderInspector();
    return;
  }
  const color = $('key-color').value;
  if (entry) replaceClip(entry.clip, { key: color ? { color, strength: entry.clip.key ? $('key-strength').valueAsNumber / 100 : 0.4 } : undefined });
  renderInspector();
});
$('picture-blend').addEventListener('change', (event) => {
  const entry = pictureEntry();
  if (entry) replaceClip(entry.clip, { blend: event.target.value === 'source-over' ? undefined : event.target.value });
});
function paintBlur(value) {
  $('motion-blur').value = value;
  $('motion-blur').style.setProperty('--fill', `${value}%`);
  $('motion-blur').nextElementSibling.value = String(Math.round(value));
}
$('motion-blur').addEventListener('input', ({ target }) => {
  const entry = pictureEntry();
  if (!entry) return;
  paintBlur(target.valueAsNumber);
  draftColor(entry, { motionBlur: target.valueAsNumber / 100 || undefined });
});
$('motion-blur').addEventListener('change', (event) => {
  const entry = pictureEntry();
  event.stopPropagation();
  if (entry) replaceClip(entry.clip, { motionBlur: event.target.valueAsNumber / 100 || undefined });
});
$('motion-settings').addEventListener('change', ({ target }) => {
  const entry = pictureEntry();
  if (entry && target.id === 'motion-loop') {
    replaceClip(entry.clip, { motionLoop: cleanLoop({ kind: target.value }) });
    renderInspector();
    return;
  }
  const name = target.dataset.motion;
  if (!entry || !name) return;
  replaceClip(entry.clip, { [name]: target.value ? { kind: target.value, duration: entry.clip[name]?.duration ?? 0.5 } : undefined });
  renderInspector();
});

function renderInspector() {
  const entry = currentEntry();
  renderTabs(entry);
  $('inspector-content').hidden = !entry || captionPanel.opened;
  $('inspector-empty').hidden = Boolean(entry) || captionPanel.opened;
  if (!entry || captionPanel.opened) return;
  const { clip, track } = entry;
  $('off-note').hidden = !clip.off;
  $('off-back').disabled = Boolean(track.locked);
  const isTitle = track.kind === 'title';
  const isLayer = isLayerKind(track.kind);
  const timedOnly = isTitle || isLayer;
  titleEditor.render(isTitle ? entry : null);
  $('clip-audio-settings').hidden = $('voice-settings').hidden = $('speed-settings').hidden = timedOnly || isFrozen(clip);
  $('title-speech').hidden = !isTitle;
  $('title-speech').disabled = track.locked || Boolean(clipWork);
  $('layer-settings').hidden = !isLayer;
  if (isLayer) renderLayerSettings(entry);
  renderColor(entry);
  renderFollow(entry);
  const asset = assets.get(clip.assetId);
  if (!asset && !timedOnly) return;
  renderLooks(entry, asset);
  const independent = track.kind === 'audio';
  $('missing-source').hidden = !asset?.missing || Boolean(compoundOf(project, asset.id));
  $('order-section').hidden = track.id !== mainTrackId;
  $('clip-audio').checked = Boolean(asset?.hasAudio && !clip.muted);
  $('clip-audio').disabled = !asset?.hasAudio || asset.missing || track.locked;
  $('volume').disabled = !asset?.hasAudio || clip.muted || asset.missing || track.locked;
  if (!$('volume').matches(':active')) paintVolume(clip.volume ?? 1);
  $('voice-control').hidden = !asset?.hasAudio;
  $('clean-voice').checked = Boolean(clip.voice);
  $('clean-voice').disabled = asset?.missing || track.locked || clip.muted || cleaning;
  $('level-row').hidden = $('mark-beats').hidden = $('cuts-to-beats').hidden = !asset?.hasAudio;
  $('level-sound').checked = Boolean(clip.level);
  $('level-sound').disabled = $('voice-settings').disabled = $('clean-voice').disabled;
  voiceCards.render({ items: [['', 'Original'], ...voiceChoices], group: 'voices', value: clip.voiceEffect ?? '' });
  $('tone-settings').parentElement.hidden = $('lower-row').hidden = !asset?.hasAudio;
  $('tone-settings').disabled = $('clean-voice').disabled;
  if (!$('tone-sliders').querySelector(':active')) paintTone(clip.tone ?? {});
  $('lower-music').disabled = $('clean-voice').disabled;
  $('mark-beats').disabled = asset?.missing || cleaning;
  $('detach-audio').hidden = independent || !asset?.hasAudio;
  $('separate-row').hidden = !asset?.hasAudio;
  $('separate-sound').disabled = asset?.missing || track.locked || clip.muted && !independent || Boolean(clipWork);
  if (!$('separate-sound').matches(':focus')) paintSeparate();
  $('detach-audio').disabled = asset?.missing || track.locked || clip.muted;
  const fades = clipFades(clip);
  for (const field of $('audio-fade-fields').querySelectorAll('[data-fade]')) {
    field.disabled = !asset?.hasAudio || asset.missing || track.locked;
    field.max = Math.min(clipLength(clip), Math.max(10, fades[field.dataset.fade]));
    paintFade(field, fades[field.dataset.fade]);
  }
  soundPanel.render(entry, asset);
  const index = entries.findIndex((item) => item.clip.id === clip.id);
  $('move-left').disabled = track.locked || index < 1;
  $('move-right').disabled = track.locked || index < 0 || index >= entries.length - 1;
  paintSpeed(clip.curve ? undefined : clipSpeed(clip));
  $('speed-reset').disabled = track.locked || (isMoving(clip, asset) ? !clip.moving.pace && !clip.moving.once : !clip.curve && clipSpeed(clip) === 1 && clip.preservePitch !== false);
  $('speed-curve').hidden = asset?.kind === 'image';
  $('moving-settings').hidden = !asset?.moving;
  // The speed of a moving picture is its own. The clip keeps its length.
  $('speed-row').hidden = $('speed-duration-row').hidden = isMoving(clip, asset);
  $('moving-pace-row').hidden = !isMoving(clip, asset);
  $('moving-play').value = !clip.moving ? 'still' : clip.moving.once ? 'once' : 'again';
  paintMovingPace(clip.moving?.pace ?? 1);
  const workable = track.kind === 'video' && asset?.kind === 'video' && !isFrozen(clip) && (!asset.transparent || clip.work?.person);
  $('improve-settings').hidden = $('smooth-row').hidden = !workable;
  $('improve-settings').disabled = $('smooth-slow').disabled = track.locked || asset?.missing || Boolean(clipWork);
  $('steady').value = clip.work?.steady ?? 0;
  $('noise').value = clip.work?.noise ?? 0;
  $('flicker').checked = Boolean(clip.work?.flicker);
  $('smooth-slow').checked = Boolean(clip.work?.smooth);
  $('speed-curve-length').textContent = `${clipLength(clip).toFixed(2)} s`;
  speedCurve.paint(entry);
  $('speed-duration').value = Number(clipLength(clip).toFixed(3));
  $('change-pitch').setAttribute('aria-checked', String(clip.preservePitch === false));
  $('pitch-control').hidden = !asset?.hasAudio;
  $('speed-settings').disabled = track.locked || asset?.missing;
  $('picture-settings').hidden = independent || timedOnly;
  $('picture-settings').disabled = track.locked || asset?.missing;
  if (track.kind === 'video') picturePanel.paint(entry, transformAt(clip, keyframeTime(entry)));
  $('picture-place').value = placeOf(entry) ?? '';
  $('keep-settings').hidden = track.kind !== 'video' || asset?.kind !== 'video' || isFrozen(clip);
  $('keep-settings').disabled = track.locked || asset?.missing || Boolean(clipWork);
  keyframePanel.paint(entry?.clip.masks ? undefined : entry);
}

// Numbers read from the resting place of each slider, so 0 always means unchanged.
const takesColor = ({ track, clip }) => track.kind === 'video' || track.kind === 'filter' && clip.preset === 'adjust';
const colorEntry = () => { const entry = currentEntry(); return entry && takesColor(entry) && !entry.track.locked ? entry : undefined; };

function renderColor(entry) {
  const { clip, track } = entry;
  const picture = track.kind === 'video';
  $('color-settings').hidden = !takesColor(entry);
  if (!takesColor(entry)) return;
  $('color-settings').disabled = track.locked || picture && assets.get(clip.assetId)?.missing;
  $('color-auto').hidden = $('color-everywhere').hidden = !picture;
  for (const field of $('color-settings').querySelectorAll('[data-color]')) paintColor(field, colorAdjustments(clip)[field.dataset.color] * 100);
  const others = picture ? allEntries.filter((other) => other.track.kind === 'video' && other.clip.id !== clip.id && !assets.get(other.clip.assetId)?.missing && !other.clip.assetId.startsWith('shape-')) : [];
  gradePanel.render(entry, [...others.map((other) => ({ id: other.clip.id, name: `${trimTime(other.start)} ${assets.get(other.clip.assetId).name}` })),
    ...(picture ? compare.references.list.map(({ id, name }) => ({ id: `reference ${id}`, name, reference: true })) : [])]);
}

function paintColor(field, value) {
  field.value = value;
  const [low, high] = [Number(field.min), Number(field.max)];
  const rest = neutralColor[field.dataset.color] * 100;
  field.style.setProperty('--fill', `${(value - low) / (high - low) * 100}%`);
  const shown = Math.round(value - rest);
  field.nextElementSibling.value = shown > 0 ? `+${shown}` : String(shown);
}

function keyframeTime(entry) {
  return cleanTime(clamp(sourceAt(entry, time), entry.clip.in, entry.clip.out));
}

// The clip as it looks now, with a change that is not saved yet.
function draftClip(entry, changes) { updatePreview({ ...entry, clip: { ...clipAt(entry.clip, sourceAt(entry, time)), ...changes } }, sourceAt(entry, time)); }
const keysWithout = (clip, names, source) => { const next = stillKeys(clip, names, source); return { ...next, keys: next.keys }; };

// Values that can move: the ones with keyframes get a keyframe at the playhead, the others change for the whole item.
function setValues(entry, values, next = entry.clip) {
  if (!Object.keys(values).length || entry.track.locked) return;
  const clip = editValues(next, keyframeTime(entry), values);
  const { left = 0, right = 0, top = 0, bottom = 0 } = clip.transform ?? {};
  if (left + right >= 1 || top + bottom >= 1) { flash('Crop must leave part of the picture visible.', true); return; }
  replaceClip(entry.clip, { keys: undefined, ...clip });
}
// Something that is dragged moves in both directions at once, so both get keyframes when one of them has some.
function bothWays(clip, values, pair = ['x', 'y']) {
  if (!clip.keys || !pair.some((name) => name in values)) return clip;
  const [one, other] = clip.keys[pair[0]] ? pair : pair.toReversed();
  if (!clip.keys[one] || clip.keys[other]) return clip;
  // The other direction stands still at the keyframes that are there already.
  return { ...clip, keys: { ...clip.keys, [other]: clip.keys[one].map(({ time: at }) => ({ time: at, value: valueNow(clip, other, at) })) } };
}

const soundPanel = createSoundPanel({ getProject: () => project, getEntries: () => allEntries, getEntry: () => currentEntry(), getAssets: () => assets, change: replaceClip, commit, flash, preview: audioPreview, bridge, status, message, getRange: () => cleanRange(project.range, total),
  addAsset(asset) { if (!assets.has(asset.id)) assets.set(asset.id, asset); loadArt(assets.get(asset.id)); } });
const listening = createListening({ preview: audioPreview, getProject: () => project, seek, getTime: () => time, awake: () => mixer.playing(), flash });
const mixer = createMixer({ getProject: () => project, getAssets: () => assets, preview: audioPreview, measure: (value) => bridge?.measureSound(value), flash, solo: listening, setRowSound,
  setGoal: (change) => commit({ ...project, loudness: cleanLoudness({ ...goalOf(project), ...change }) }),
  setTrack: (id, change) => commit({ ...project, tracks: project.tracks.map((track) => track.id === id ? { ...track, ...change } : track) }) });
const keyframePanel = createKeyframePanel({
  getEntry: () => { const entry = captionPanel.opened ? undefined : currentEntry(); return entry?.clip.masks && openPart(entry) === 'Mask' ? onMask(entry) : entry; },
  getEntries: () => {
    if (captionPanel.opened) return [];
    const chosen = selectedClips.size > 1 ? allEntries.filter(({ clip }) => selectedClips.has(clip.id)) : [currentEntry()].filter(Boolean);
    return chosen.map((entry) => entry.clip.masks && openPart(entry) === 'Mask' ? onMask(entry) : entry);
  },
  getTime: () => time, sourceOf: keyframeTime, seek, flash, show: showValue,
  change(clip, next) { const now = currentEntry(); if (now?.clip.masks && openPart(now) === 'Mask' && now.clip.id === clip.id) putMasked(onMask(now), { keys: undefined, ...next }); else replaceClip(clip, { keys: undefined, ...next }); },
  changeMany(changes) {
    const updates = new Map();
    for (const { entry, next } of changes) {
      const current = findEntry(entry.clip.id);
      if (!current || current.track.locked) continue;
      if (entry.real) {
        const { mask, masks, keys } = swapMask({ ...entry.clip, keys: undefined, ...next }, entry.index ?? 0);
        updates.set(current.clip.id, { ...current.clip, keys: undefined, mask, masks, keys });
      } else updates.set(current.clip.id, { ...current.clip, keys: undefined, ...next });
    }
    if (!updates.size) return 0;
    const next = { ...project, tracks: project.tracks.map((track) => {
      const clips = track.clips.map((clip) => updates.get(clip.id) ?? clip);
      return clips.some((clip, index) => clip !== track.clips[index]) ? { ...track, clips } : track;
    }) };
    commit(next, selected, time, selectedClips, selectedCaptions);
    return updates.size;
  }
});
// Shows the value of a property in its field, without changing anything.
function showValue(field, name, value) {
  if (field.dataset.form) { screenPanel.paintField(field, value); return; }
  if (field.dataset.color) paintColor(field, value * 100);
  else if (field.id === 'volume') paintVolume(value);
  else if (field.id.startsWith('layer-')) slide(field, value * 100);
  else if (field.id.startsWith('title-')) { field.value = Math.round(value * (field.id === 'title-opacity' ? 100 : 10)) / (field.id === 'title-opacity' ? 1 : 10); titleEditor.paintTwin(field); }
  else if (field.closest('[data-own-keys]')) {
    const entry = currentEntry();
    const whole = field.dataset.tall === undefined ? value : value * transformAt(entry.clip, keyframeTime(entry)).scale;
    field.value = Math.round(whole * (field.dataset.percent === undefined ? 10 : 1000)) / 10;
    if (field.type === 'range') fillRange(field);
    if (name === 'angle') $('angle-dial').style.setProperty('--angle', `${value}deg`);
  } else if (field.type === 'range') {
    field.value = value * 100;
    field.style.setProperty('--fill', `${value * 100}%`);
    field.nextElementSibling.value = `${Math.round(value * 100)}%`;
  } else field.value = field.dataset.percent === undefined ? Math.round(value * 10) / 10 : Math.round(value * 1000) / 10;
}
// The size of the canvas, while the path of a movement can be shown on it.
showValue.scene = (entry) => {
  if (playing || captionPanel.opened || !isShown(entry) || !['video', 'title'].includes(entry.track.kind) || time < entry.start || time > entry.end) return undefined;
  const [width, height] = canvasSize(project, assets);
  return { width, height };
};

function editPictureTransform(entry, changes) {
  if (!Object.keys(changes).length || entry.track.locked || entry.track.kind !== 'video') return;
  const values = Object.fromEntries(Object.entries(changes).filter(([key]) => Object.hasOwn(animatedProperties, key)));
  const others = Object.fromEntries(Object.entries(changes).filter(([key]) => !Object.hasOwn(animatedProperties, key)));
  if (Object.keys(others).length) replaceClip(entry.clip, { transform: { ...defaultTransform, ...entry.clip.transform, ...others } });
  else setValues(entry, values, 'tall' in values ? bothWays(entry.clip, values, ['scale', 'tall']) : undefined);
}

const picturePanel = createPicturePanel({
  getEntry: () => pictureEntry(),
  now: ({ clip }) => transformAt(clip, keyframeTime(findEntry(clip.id))),
  box({ clip }, transform) {
    const { width: w, height: h } = assets.get(clip.assetId);
    const [width, height] = canvasSize(project, assets);
    const g = pictureGeometry(transform, w, h, width, height);
    const [cos, sin] = [Math.abs(Math.cos(g.angle)), Math.abs(Math.sin(g.angle))];
    return { wide: (g.w * cos + g.h * sin) / width, high: (g.w * sin + g.h * cos) / height };
  },
  change(entry, values) { editPictureTransform(entry, values); renderInspector(); },
  draft(entry, transform) {
    if (time < entry.start || time >= entry.end) return;
    pause();
    draftClip(entry, { transform });
    // The outline on the preview goes along.
    if (openPart(entry) !== 'Mask') pictureControls.render(entry, assets.get(entry.clip.assetId), ...canvasSize(project, assets), shifted(transform, shiftOfClip(entry)));
  },
  reset(entry, values, others = {}) {
    const kept = keysWithout(entry.clip, Object.keys(values).filter((name) => entry.clip.keys?.[name]));
    replaceClip(entry.clip, { ...kept, transform: { ...defaultTransform, ...kept.transform, ...values }, ...others });
    renderInspector();
  },
  blend(entry, blend, opacity) { replaceClip(entry.clip, { blend, transform: { ...defaultTransform, ...entry.clip.transform, opacity } }); renderInspector(); }
});

// The slider gives quiet volumes more room, the way the volume line on the timeline does.
const decibels = (volume) => volume > 0 ? 20 * Math.log10(volume) : -60;
function paintVolume(volume) {
  $('volume').value = Math.round(heightOf(volume) * 1000);
  fillRange($('volume'));
  $('volume').nextElementSibling.value = volume > 0.001 ? `${decibels(volume).toFixed(1).replace('-0.0', '0.0')} dB` : 'Silent';
}
const volumeOf = (range) => { const volume = volumeAt(range.valueAsNumber / 1000); return Math.abs(volume - 1) < 0.004 ? 1 : volume; };
function paintFade(range, seconds) {
  range.value = seconds;
  fillRange(range);
  range.nextElementSibling.value = `${seconds.toFixed(1)} s`;
}
// Half speed is as far from normal as double speed is.
const speedOf = (range) => Number((10 ** (range.valueAsNumber / 100)).toFixed(2));
function paintMovingPace(pace) {
  $('moving-pace').value = Math.log10(pace) * 100;
  fillRange($('moving-pace'));
  $('moving-pace').nextElementSibling.value = `${pace.toFixed(2)}×`;
}
function changeMoving(change) {
  const entry = currentEntry();
  if (!entry || entry.track.locked) return;
  replaceClip(entry.clip, { moving: change && cleanMoving({ ...entry.clip.moving, ...change }) });
  renderInspector();
}
function paintSpeed(speed) {
  $('speed').value = speed === undefined ? 0 : Math.log10(speed) * 100;
  fillRange($('speed'));
  $('speed').nextElementSibling.value = speed === undefined ? 'Curve' : `${speed.toFixed(2)}×`;
}

function availableSplit(entry) {
  if (!entry) return false;
  const asset = assets.get(entry.clip.assetId);
  const frame = clipStep(asset) / speedAt(entry.clip, sourceAt(entry, time));
  return !entry.track.locked && !asset?.missing && time - entry.start >= frame - 0.000001 && entry.end - time >= frame - 0.000001;
}

function entryToSplit() {
  const choice = currentEntry();
  return choice?.clip.start !== undefined ? choice : allEntries.find((entry) =>
    entry.track.id === mainTrackId && time >= entry.start && time < entry.end);
}

// The caption that Split acts on, if the current selection is a caption.
function captionToSplit() {
  const id = (captionPanel.opened && captionPanel.selection) ||
    (!selectedClips.size && selectedCaptions.size === 1 ? [...selectedCaptions][0] : null);
  return id ? project.captions.find((cue) => cue.id === id) : undefined;
}

function splitPieces(cue) {
  if (captionPanel.busy || project.captions.length >= 20000) return null;
  return splitCaption(cue, time, crypto.randomUUID());
}

function paintSplit() {
  const cue = captionToSplit();
  const entry = currentEntry();
  $('crop').disabled = !entry || entry.track.kind !== 'video' || entry.track.locked;
  $('reverse').disabled = !allEntries.length;
  $('split').disabled = cue ? !splitPieces(cue) : !availableSplit(entryToSplit());
}

function paintTime(follow) {
  say($('current-time'), timecode(time, rate()));
  say($('total-time'), timecode(total, rate()));
  timeline.updateTime(time, follow);
  captionPanel.showTime(time);
  talkPanel.showTime();
  titleEditor.showTime(time);
  paintPictureControls();
  const selection = currentEntry();
  keyframePanel.paint(selection?.clip.masks ? undefined : selection);
  speedCurve.paintTime();
  paintSplit();
}

// What is on screen at a moment, the top row first.
const onScreen = (position) => visuals.filter(({ start, end }) => position >= start && position < end);
const sceneNow = () => { const [width, height] = canvasSize(project, assets); return { width, height, assets }; };
// A clip that follows something is drawn away from its own place. Its handles are shown where it is.
function shiftOfClip(entry) {
  if (!entry.clip.follow) return { x: 0, y: 0, scale: 1 };
  const shown = onScreen(time);
  return followShift(entry.clip.follow, time, sceneNow(), shown, shown.find(({ clip }) => clip.id === entry.clip.id));
}
const shifted = (transform, { x, y, scale }) => ({ ...transform, x: transform.x + x, y: transform.y + y, scale: transform.scale * scale });
const unshifted = (transform, { x, y, scale }) => ({ ...transform, x: cleanTime(transform.x - x), y: cleanTime(transform.y - y), scale: scale === 1 ? transform.scale : transform.scale / scale });
// Where the mask of a clip or a layer is now. A layer that follows something has none while that is not on screen.
function maskNow(entry, moment = clamp(time, entry.start, entry.end - 0.001)) {
  if (!isLayerKind(entry.track.kind)) return maskAt(entry.clip, moment === clamp(time, entry.start, entry.end - 0.001) ? keyframeTime(entry) : sourceAt(entry, moment));
  const { mask } = clipAt(entry.clip, sourceAt(entry, moment));
  const shown = onScreen(moment);
  return mask?.follow ? followedMask(mask, moment, sceneNow(), shown, shown.find(({ clip }) => clip.id === entry.clip.id)) : mask;
}
// The same for a mask that is dragged while it follows something.
function restingMask(entry, mask) {
  const now = maskNow(entry) ?? clipAt(entry.clip, keyframeTime(entry)).mask;
  const { x, y, width, height } = clipAt(entry.clip, keyframeTime(entry)).mask;
  return entry.clip.mask.follow ? { ...mask, x: clamp(x + mask.x - now.x, ...maskProperties.x), y: clamp(y + mask.y - now.y, ...maskProperties.y), width: width * mask.width / now.width, height: height * mask.height / now.height } : mask;
}

function paintPictureControls() {
  const entry = currentEntry();
  titleEditor.frame(entry?.track.kind === 'title' && isShown(entry) && !entry.track.locked && !playing && !captionPanel.opened && time >= entry.start && time < entry.end ? entry : null);
  const point = entry?.track.kind === 'effect' && entry.clip.preset === 'zoom' && !entry.track.locked && isShown(entry) && !playing &&
    !captionPanel.opened && time >= entry.start && time < entry.end ? layerZoom(clipAt(entry.clip, keyframeTime(entry))) : null;
  $('zoom-point').hidden = !point;
  if (point && !zoomDrag) placeZoomPoint(point);
  const asset = entry && assets.get(entry.clip.assetId);
  const visible = entry?.track.kind === 'video' && isShown(entry) && !entry.track.locked &&
    asset && !asset.missing && !playing && !captionPanel.opened && time >= entry.start && time < entry.end;
  const ready = entry && !entry.track.locked && isShown(entry) && !playing && !captionPanel.opened && time >= entry.start && time < entry.end;
  const part = entry && openPart(entry);
  const masked = ready && part === 'Mask' && (isLayerKind(entry.track.kind) || visible) ? onMask(entry) : undefined;
  // A shape that is being drawn stays while its clip is selected and at rest.
  if (maskPen.drawing) {
    if (masked) { const { g, form, width, height } = standingNow(entry); maskPen.place(maskView(wholeMask(), g, form), width, height); pictureControls.render(null); cornerPen.render(null); return; }
    maskPen.close();
  }
  const bent = visible ? standingNow(entry) : undefined;
  const formed = Boolean(bent?.form.quad || bent?.form.pinned);
  cornerPen.render(visible && part === 'Screen' ? cornersNow(bent) : null, ...canvasSize(project, assets));
  const free = masked?.clip.mask?.shape === 'free' ? maskNow(masked) : undefined;
  if (free) { const { g, form, width, height } = bent ?? standingNow(entry); maskPen.edit(free.points, maskView(free, g, form), width, height); } else maskPen.close();
  if (pictureControls.cropping && (!visible || masked || formed)) setCropMode(false);
  if (entry && isLayerKind(entry.track.kind) && entry.clip.mask && openPart(entry) === 'Mask' && isShown(entry) && !entry.track.locked && !playing && !captionPanel.opened && time >= entry.start && time < entry.end) {
    const mask = maskNow(onMask(entry));
    if (mask) { pictureControls.render(entry, canvasAsset(), ...canvasSize(project, assets), defaultTransform, mask); return; }
  }
  pictureControls.render(visible ? entry : null, asset, ...canvasSize(project, assets),
    visible ? shifted(transformAt(entry.clip, keyframeTime(entry)), shiftOfClip(entry)) : undefined, masked && !formed ? maskAt(masked.clip, keyframeTime(entry)) : undefined, formed || part === 'Screen');
}

// The picture that a press at this place of the preview takes, or undefined.
function pictureUnder(event, look = true) {
  if (captionPanel.opened) return undefined;
  const rect = $('monitor-frame').getBoundingClientRect();
  if (!rect.width || !rect.height) return undefined;
  const [width, height] = canvasSize(project, assets);
  const [x, y] = [(event.clientX - rect.left) * width / rect.width, (event.clientY - rect.top) * height / rect.height];
  const under = onScreen(time).flatMap((entry) => {
    const asset = assets.get(entry.clip.assetId);
    if (entry.track.kind !== 'video' || !isShown(entry) || entry.track.locked || !asset || asset.missing) return [];
    const g = pictureGeometry(shifted(transformAt(entry.clip, keyframeTime(entry)), shiftOfClip(entry)), asset.width, asset.height, width, height);
    const spot = spotInPicture(g, x, y);
    return spot ? [{ id: entry.clip.id, entry, solid: !look || picturePreview.solidAt(entry.clip.id, g, asset, spot, 5 * width / rect.width) }] : [];
  });
  const id = pictureToGrab(under, selected);
  const entry = under.find((item) => item.id === id)?.entry;
  // While the video plays or the preview is magnified, the main video is left alone: double-click and panning need it.
  return entry?.track.id === mainTrackId && (playing || $('monitor').classList.contains('pannable')) ? undefined : entry;
}
$('monitor').addEventListener('pointerdown', (event) => {
  if (event.defaultPrevented || event.button !== 0 || $('monitor-frame').contains(event.target) && event.target !== $('video')) return;
  const entry = pictureUnder(event);
  if (!entry) return;
  event.preventDefault();
  if (playing) pause();
  if (entry.clip.id !== selected) select(entry.clip.id);
  paintPictureControls();
  pictureControls.grab(event);
}, { capture: true });
$('monitor').addEventListener('pointermove', (event) => {
  if (event.buttons) return;
  const entry = pictureUnder(event, false);
  $('monitor-frame').classList.toggle('grabbable', event.target === $('video') && Boolean(entry));
  $('monitor').classList.toggle('grabbable', Boolean(entry) && (event.target === $('video') || event.target === $('monitor')));
});
$('monitor').addEventListener('pointerleave', () => {
  $('monitor-frame').classList.remove('grabbable');
  $('monitor').classList.remove('grabbable');
});

let faceCheck;
let layoutShape;
function refresh() {
  const evaluated = evaluate(project);
  entries = evaluated.tracks.find(({ track }) => track.id === mainTrackId).entries;
  allEntries = evaluated.entries;
  total = evaluated.duration;
  time = clamp(time, 0, total);
  const there = new Set(allEntries.map(({ clip }) => clip.id));
  selectedClips = new Set([...selectedClips].filter((id) => there.has(id)));
  if (selected && !selectedClips.has(selected)) selected = [...selectedClips].at(-1) ?? null;
  if (selectedCaptions.size) {
    const visibleCaptions = new Set(project.captions.filter(({ start }) => start < total).map(({ id }) => id));
    selectedCaptions = new Set([...selectedCaptions].filter((id) => visibleCaptions.has(id)));
  }
  $('project-name').textContent = project.name;
  timelineTabs.render();
  clearTimeout(faceCheck);
  faceCheck = setTimeout(checkFaces, 700);
  clearTimeout(fontCheck);
  if (fontsKnown) fontCheck = setTimeout(fontNotice.paint, 500);
  paintSaveStatus();
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  editList.changed();
  paintSelection();
  $('export').disabled = !allEntries.length;
  for (const id of ['play', 'previous-cut', 'previous-frame', 'next-cut', 'next-frame', 'preview-audio', 'fullscreen', 'save-cover']) $(id).disabled = !allEntries.length;
  const [width, height] = canvasSize(project, assets);
  if (layoutShape !== `${width}x${height}`) editingLibrary.redraw('layouts', true);
  layoutShape = `${width}x${height}`;
  const aspect = width / height;
  $('aspect').textContent = Math.abs(aspect - 16 / 9) < 0.015 ? '16:9'
    : Math.abs(aspect - 9 / 16) < 0.015 ? '9:16'
      : Math.abs(aspect - 1) < 0.01 ? '1:1'
        : Math.abs(aspect - 4 / 5) < 0.01 ? '4:5' : `${Number(aspect.toFixed(2))}:1`;
  $('preview-size').textContent = allEntries.length ? `${width} × ${height}` : '';
  guides.paint();
  $('canvas-rate').value = project.fps ?? 'auto';
  $('canvas-rate').options[0].text = `Like the video (${projectRate({ ...project, fps: undefined }, assets)})`;
  $('canvas-mode').value = project.canvas.mode;
  $('canvas-custom').hidden = project.canvas.mode !== 'custom';
  $('canvas-width').value = project.canvas.width;
  $('canvas-height').value = project.canvas.height;
  const filmed = allEntries.some(({ clip, track }) => clip.cams && track.kind === 'video');
  $('cameras-open').hidden = !filmed;
  if (!filmed) cameraPanel.show(false);
  $('ripple-other').checked = project.rippleOthers;
  $('monitor-frame').style.setProperty('--aspect', aspect);
  const { background } = project.canvas;
  backgroundPicker.show(background, !$('canvas-settings').hidden);
  $('text-stage').style.width = `${width}px`;
  $('text-stage').style.height = `${height}px`;
  fitText();
  audioPreview.setTimeline(audioStems(allEntries, assets, project.transitions).map(timedEntry), assets);
  mixer.projectChanged();
  visuals = evaluated.visuals;
  picturePreview.setTimeline(evaluated.visuals, assets, width, height, total, drawnTransitions(project, assets), background, evaluated.titles);
  titleEditor.setTimeline(evaluated.titles);
  updatePreview();
  renderMedia();
  renderInspector();
  sourceViewer.render(inProject);
  cutView.render();
  captionPanel.render();
  timeline.render(state());
  markerList.render();
  listening.render();
  talkPanel.update();
  paintTime(false);
}

// The timelines around the one that is open, the outermost first. There are some only while the inside of a compound clip is open.
const levels = [];
// The project as it is saved: with the open inside put back into it.
const wholeProject = () => levels.reduceRight((inner, level) => inner === level.open ? level.project : withInside(level.project, level.id, inner), project);

// The project as text, written once for each version of it: an edit asks several times whether it is saved.
let written = {};
function dirty() {
  const whole = wholeProject();
  if (written.whole !== whole) written = { whole, text: JSON.stringify(whole) };
  return written.text !== saved;
}

function snapshot() {
  return { project, selected, selectedClips, selectedCaptions, time: aiReplay.home ?? time };
}

// A step for undo keeps the moment of the edit too, for the list of past edits.
const undoLimit = 200;
// `to` is the timeline that is open after the step.
function remember(next) {
  undo.push({ ...snapshot(), to: openTimelineId(next), at: Date.now() });
  if (undo.length > undoLimit) undo.shift();
}

function commit(nextProject, selection = selected, nextTime = time,
  group = selection === selected ? selectedClips : withGroups(nextProject, new Set(selection ? [selection] : [])),
  captionGroup = selection === selected ? selectedCaptions : new Set(), inputGroup) {
  nextProject = keepTogether(project, nextProject);
  // Another timeline has rows of its own.
  if (openTimelineId(project) === openTimelineId(nextProject)) nextProject = tidyRows(project, nextProject);
  if (trial) { Object.assign(trial, { next: nextProject, selection, group }); return; }
  if (navigating) return;
  if (nextProject.tracks !== project.tracks || nextProject.transitions !== project.transitions) {
    nextProject = { ...nextProject, transitions: storedTransitions(nextProject, assets) };
  }
  if (!inputGroup && JSON.stringify(project) === JSON.stringify(nextProject)) return;
  pause();
  if (!inputGroup || inputGroup !== captionInputGroup) remember(nextProject);
  captionInputGroup = inputGroup;
  redo = [];
  project = nextProject;
  revision++;
  selected = selection;
  selectedClips = group;
  selectedCaptions = captionGroup;
  time = nextTime;
  if (inputGroup) {
    paintSaveStatus();
    $('undo').disabled = false;
    $('redo').disabled = true;
    if (inputGroup.kind === 'title-text') refresh();
    else {
      captionPanel.render(true);
      timeline.renderCaptions(state());
      paintPictureControls();
      editList.changed();
    }
  } else refresh();
  scheduleSave();
}

function commitCaptionInput(captions, inputGroup) {
  commit({ ...project, captions }, selected, time, selectedClips, selectedCaptions, inputGroup);
}

// Another camera while the video plays: only the picture changes, and playing goes on. All changes from one run are one step for
// undo. Everything else is brought up to date when it stops.
let onTheRun = false;
function commitPlaying(nextProject) {
  if (navigating) return;
  nextProject = keepTogether(project, nextProject);
  nextProject = { ...nextProject, transitions: storedTransitions(nextProject, assets) };
  if (!onTheRun) {
    remember(nextProject);
    onTheRun = true;
  }
  captionInputGroup = undefined;
  redo = [];
  project = nextProject;
  revision++;
  const evaluated = evaluate(project);
  ({ entries: allEntries, duration: total, visuals } = evaluated);
  entries = evaluated.tracks.find(({ track }) => track.id === mainTrackId).entries;
  picturePreview.setTimeline(visuals, assets, ...canvasSize(project, assets), total, drawnTransitions(project, assets), project.canvas.background, evaluated.titles);
  timeline.render(state());
  paintSaveStatus();
  $('undo').disabled = false;
  $('redo').disabled = true;
  scheduleSave();
}

// The piece of a multi-camera clip at a moment, the highest one first.
function cameraPiece(at = time) {
  const moment = Math.min(at, total - 0.001);
  return allEntries.find((entry) => entry.clip.cams && entry.track.kind === 'video' && isShown(entry) && moment >= entry.start - 0.0001 && moment < entry.end - 0.0001);
}
const cameraLooks = new Map();
// In the last moment of a piece the next one is meant.
function switchTo(number, { whole = false } = {}) {
  const entry = (whole ? undefined : cameraPiece(time + 1.5 / rate())) ?? cameraPiece();
  if (!entry) return flash('Put the playhead on a multi-camera clip first.', true);
  if (number >= entry.clip.cams.length) return;
  if (allEntries.length + 4 > clipLimit) return flash('This project has reached its clip limit.', true);
  let result;
  try { result = switchCamera(project, assets, entry.clip.id, number, { ...(!whole && { at: time }), rate: rate(), looks: cameraLooks }); }
  catch (error) {
    if (!(error instanceof ToolProblem)) throw error;
    return flash(error.message, true);
  }
  if (result.same) return;
  if (playing && pace > 0) commitPlaying(result.next); else commit(result.next, result.id, time);
  if (result.short) flash(`Camera ${number + 1} stops before the end of this piece. Then the camera from before goes on.`);
}
function chooseSound(assetId) {
  const entry = cameraPiece();
  if (!entry) return;
  const { next, changed, left } = soundFrom(project, assets, entry.clip, assetId);
  if (!changed) { flash(left ? 'This recording started later or stopped earlier than the pieces here, so their sound stays.' : 'It is heard already.', Boolean(left)); refresh(); return; }
  commit(next);
  flash(`The sound comes from ${assets.get(assetId).name} now.${left ? ` ${left} ${left === 1 ? 'piece keeps its' : 'pieces keep their'} old sound, because this recording does not run there.` : ''}`);
}
function moveCamera(number, frames) {
  const entry = cameraPiece();
  if (!entry) return;
  try { commit(shiftCamera(project, assets, entry.clip, number, frames / rate())); }
  catch (error) {
    if (!(error instanceof ToolProblem)) throw error;
    flash(error.message, true);
  }
}
async function createCameras() { if (await cutMenu.cameras()) cameraPanel.show(true); }
function toggleCameras(id) {
  const all = allEntries.filter(({ clip, track }) => clip.cams && track.kind === 'video');
  if (!all.length) return flash('There is no multi-camera clip yet. Select videos of the same moment, right-click one of them and choose “Create multi-camera clip”.', true);
  const wanted = id && findEntry(id);
  if (wanted ? time < wanted.start || time >= wanted.end : !cameraPanel.open && !cameraPiece()) seek((wanted ?? all.toSorted((a, b) => a.start - b.start)[0]).start);
  cameraPanel.show(Boolean(id) || !cameraPanel.open);
}

// Several steps at once are shown only at their end. Going to another timeline is no step: the step back is seen in the timeline where it was
// made, and the step forward brings the same back.
function history(source, destination, steps = 1) {
  if (navigating || !source.length) return;
  pause();
  const now = openTimelineId(project);
  let [state, view] = [snapshot(), timelineView()];
  for (let left = Math.min(steps, source.length); left > 0; left--) {
    const { project, selected, selectedClips, selectedCaptions, time, to, at, claude } = source.pop();
    const kept = openedTimeline(state.project, to, view);
    destination.push({ ...state, project: kept, ...(kept !== state.project && { time: viewOf(state.project, to).time }), to: openTimelineId(project), at, claude });
    [state, view] = [{ project, selected, selectedClips, selectedCaptions, time }, { time }];
  }
  captionInputGroup = undefined;
  if (openTimelineId(state.project) !== now) { showLevel({ ...state, undo, redo }); scheduleSave(); return; }
  ({ project, selected, selectedClips, selectedCaptions, time } = state);
  revision++;
  refresh();
  scheduleSave();
}

// Every step has its name from the project before and after it, both seen in the timeline where it was made.
function pastEdits() {
  const step = (before, after, { at, claude }) => ({ ...editName(before, after, { assets, summary: claude }), at });
  return { past: undo.map((state, index) => step(state.project, openedTimeline(undo[index + 1]?.project ?? project, state.to), state)),
    next: redo.map((state, index) => step(openedTimeline(redo[index + 1]?.project ?? project, state.to), state.project, state)).reverse(),
    start: undo.length + redo.length >= undoLimit ? 'Earlier edits are not kept' : levels.length ? `Opened “${levels.at(-1).name}”` : 'Opened the project' };
}
const editList = createEditList({ steps: pastEdits, flash, message, go: (by) => by < 0 ? history(undo, redo, -by) : history(redo, undo, by),
  async keep(name) { return await save(false, true) && bridge.keepState(projectToken, name); } });
const timelineView = () => ({ time: aiReplay.home ?? time, zoom: $('zoom').valueAsNumber });
// Opens a state of the project in which another timeline is open, where that one was left.
function showTimelineOf(next, { time: at, zoom }) {
  showLevel({ project: next, undo, redo, selected: null, selectedClips: new Set(), selectedCaptions: new Set(), time: at });
  if (zoom !== undefined) { $('zoom').value = zoom; $('zoom').dispatchEvent(new Event('input', { bubbles: true })); }
  scheduleSave();
  redrawCompounds();
}
function timelinesReady() {
  if (navigating || trial || atHome || !ready) return false;
  if (captionPanel.busy || talkPanel.busy) { flash('Finish the current caption job first.'); return false; }
  if (clipWork && clipWork.id !== compoundWork) { flash('Another clip is being worked on. Wait for it, or press Cancel at the bottom left.', true); return false; }
  if (levels.length) leaveCompound(0);
  return true;
}
function showTimeline(id) {
  if (!timelinesReady()) return false;
  const next = openedTimeline(project, id, timelineView());
  if (next === project) return true;
  const last = undo.at(-1);
  const at = viewOf(project, id);
  if (last?.after === project) last.after = next;
  showTimelineOf(next, at);
  return true;
}
function changeTimelines(next) {
  if (next === project) return;
  if (openTimelineId(next) === openTimelineId(project)) { commit(next); return; }
  remember(next);
  redo = [];
  const from = openTimelineId(next) && closedTimelines(project).some(({ id }) => id === openTimelineId(next)) ? viewOf(project, openTimelineId(next)) : { time: Math.min(time, evaluate(next).duration) };
  showTimelineOf(next, from);
}
// Where heads are in some clips, looked up in a short piece of each file. What is not found is framed as usual.
async function headsIn(clips) {
  if (!(await bridge.extras('list').catch(() => []))?.find?.(({ id }) => id === 'people')?.ready) return new Map();
  return longWork('timeline', 'Looking for faces', async () => {
    const [found, known] = [new Map(), new Map()];
    for (const { id, assetId, from, to } of clips) {
      const key = `${assetId} ${Math.round(from)}`;
      if (!known.has(key)) known.set(key, await bridge.findPeople(assetId, { from, to, part: 'head' }).then(({ path }) => path[path.length >> 1], (error) => { if (/cancel|abort/i.test(message(error))) throw error; return null; }));
      if (known.get(key)) found.set(id, { x: known.get(key)[1], y: known.get(key)[2] });
    }
    return found;
  });
}

function newClip(asset) {
  // A video ends on a whole frame of the project, so the next clip starts on one too.
  const fps = projectRate(project, assets, asset);
  const whole = asset.kind === 'video' ? cleanTime(Math.floor(asset.duration * fps + 0.01) / fps) : 0;
  // A longer moving picture plays through once.
  const shown = asset.moving ? cleanTime(clamp(asset.moving.length, 3, 10)) : 3;
  return { id: crypto.randomUUID(), assetId: asset.id, in: 0, out: asset.kind === 'image' ? shown : whole || asset.duration, ...(asset.moving && { moving: {} }),
    volume: startingVolume(asset), muted: false };
}

// A clip from the library: only the marked part of its file, where there is one.
const sourceClip = (asset, parts) => partClip(project, assets, newClip(asset), asset, parts);

const sourceViewer = createSourceViewer({ artOf: (id) => artwork.get(id), proxy: (id) => bridge.proxy(id), formatTime: trimTime, pausePreview: () => pause(),
  marksOf: (id) => project.itemInfo?.[id] ?? {},
  mark: (id, marks) => commit(withItemInfo(project, id, marks), selected, time, selectedClips, selectedCaptions),
  insert: insertSource,
  startDrag(event, asset, parts) {
    event.dataTransfer.setData(mediaDragType, '');
    event.dataTransfer.effectAllowed = 'copy';
    dragItem = { kind: rowKind(asset, parts), drop: (position) => insertSources([asset], project.items, position, parts), length: clipLength(sourceClip(asset, parts)) };
  } });

shortcutKeys.paint();
const inProject = (id) => project.items.includes(id) && !assets.get(id)?.missing;

// Puts the marked part of the file in the source viewer, or of the one that is chosen in the library, at the playhead.
function insertSource(way) {
  const chosen = selectedMediaIds();
  const asset = sourceViewer.asset ?? (chosen.length === 1 ? assets.get(chosen[0]) : undefined);
  if (!asset || asset.missing) return flash('Double-click a file in the library first. The part that you mark there goes to the playhead.', true);
  const parts = sourceViewer.asset ? sourceViewer.parts : 'both';
  const clip = sourceClip(asset, parts);
  const { next, id, at, note, problem } = insertPart(project, assets, clip, { way, kind: rowKind(asset, parts), time, target: targetTrack });
  if (problem) return flash(problem, true);
  // The playhead goes behind the new clip, so several parts one after another keep their order.
  const placed = next.tracks.flatMap(({ clips }) => clips).find((item) => item.id === id);
  commit(next, id, cleanTime(at + clipLength(placed)));
  if (note) flash(note);
}

// The two pictures at a cut in place of the preview.
let loopRange;
const cutView = createCutView({ now: () => ({ allEntries, assets, rate: rate() }), proxy: (id) => bridge.proxy(id), formatTime: trimTime, seek,
  trim(side, [left, right], frames) {
    const by = frames / rate();
    const next = side === 'both' ? rollCut(project, assets, left.clip.id, 'out', left.end + by)
      : side === 'left' ? rippleTrim(project, assets, left.clip.id, 'out', sourceAfter(left.clip, left.end - left.start + by)) : rippleTrim(project, assets, right.clip.id, 'in', sourceAfter(right.clip, by));
    if (!next) return blockedEdit(left.track);
    const now = trackEntries(next.tracks.find(({ id }) => id === left.track.id)).find(({ clip }) => clip.id === right.clip.id);
    commit(next, selected, cleanTime(now.start));
  },
  loop(range) {
    loopRange = undefined;
    if (playing) pause();
    if (!range) return seek(cutView.cut ?? time);
    seek(range.from);
    play(1);
    loopRange = range;
  } });
// The row that a person works on: that of the selected clip, the chosen one, or the main video.
const workRow = () => currentEntry()?.track.id ?? (project.tracks.some(({ id, clips }) => id === targetTrack && clips.length) ? targetTrack : mainTrackId);
function toggleCutView() {
  if (cutView.opened) return cutView.close();
  const pairs = (id) => project.tracks.filter((track) => track.id === id && track.kind === 'video').flatMap(cutPairs);
  const all = [workRow(), mainTrackId, ...project.tracks.map(({ id }) => id)].map(pairs).find((list) => list.length);
  if (!all) return flash('There is no cut yet. It is where two clips on the same row meet.', true);
  sourceViewer.aside();
  cutView.open(all.toSorted((a, b) => Math.abs(a[1].start - time) - Math.abs(b[1].start - time))[0]);
}
function cutToPlayhead() {
  const entry = currentEntry();
  const found = nearestEdge(project, workRow(), time, entry?.clip.id);
  if (!found) return flash('There is no cut or edge on this row to move.', true);
  if (found.entry.track.locked) return blockedEdit(found.entry.track);
  const { next, reached } = edgeTo(project, assets, found, time, rate()) ?? {};
  if (!next) return blockedEdit(found.entry.track);
  commit(next, selected, time, selectedClips, selectedCaptions);
  if (!reached) flash('The cut went as far as the footage goes. It does not reach the playhead.');
}
// Joins what a split took apart: the selected clips with each other or with their neighbour, or a whole row.
function join(row) {
  const entry = currentEntry();
  const { next, count, lost, id } = joinClips(project, entry?.track.id ?? workRow(), row ? undefined : new Set(chosenEntries().filter(({ track }) => track === entry?.track).map(({ clip }) => clip.id)));
  if (!count) return flash(row ? 'No two neighbours on this row are one running shot.' : 'Select a clip whose neighbour goes on with the same shot. Speed and file have to be the same.', true);
  commit(next, id, time);
  const gone = lost.map((what) => ({ look: 'the look of the first clip was kept for all of it', fades: 'fades and animations at the cut are gone', transition: 'the transition at the cut is gone' })[what]);
  flash(`${count === 1 ? 'Joined into one clip' : `${count} cuts joined`}${gone.length ? `: ${gone.join(', ')}. Undo brings it back` : ''}.`);
}

// The clip that a person means at the playhead: the selected one, or the picture on top.
function clipAtPlayhead() {
  const here = ({ start, end }) => time >= start - 0.000001 && time < end - 0.000001;
  const entry = currentEntry();
  return entry?.clip.assetId && here(entry) ? entry : allEntries.find((item) => item.track.kind === 'video' && isShown(item) && here(item)) ?? (entry?.clip.assetId ? entry : undefined);
}
function fileOf(entry) {
  if (!entry) return void flash('Put the playhead on a clip first.', true);
  if (compoundOf(project, entry.clip.assetId)) return void flash('A compound clip has no file of its own. Double-click it to see what is inside.', true);
  const recording = recordingOf(entry.clip);
  const asset = assets.get(recording.assetId) ?? assets.get(entry.clip.assetId);
  if (!asset || asset.missing) return void flash('The file of this clip is missing. Right-click the clip and choose “Link to media”.', true);
  return { asset, recording };
}
function showSource(entry = clipAtPlayhead()) {
  const { asset, recording } = fileOf(entry) ?? {};
  if (!asset) return;
  const inside = clamp(time, entry.start, Math.max(entry.start, entry.end - 0.0001));
  sourceViewer.open(asset, asset.kind === 'image' ? undefined : recording.at(mediaTime(entry, inside)));
}
function findCard(entry = currentEntry()) {
  const { asset } = fileOf(entry) ?? {};
  if (!asset) return;
  editingLibrary.select('media');
  selectedSources.clear();
  selectedSources.add(asset.id);
  const card = mediaView.reveal(asset.id);
  paintMediaSelection();
  if (!card) return flash('This file is not in the library of the project.', true);
  card.scrollIntoView({ block: 'center' });
  card.querySelector('.media-select').focus({ preventScroll: true });
}

function blockedEdit(track = chosenEntries().find((entry) => entry.track.locked)?.track) {
  flash(track?.locked ? `The track “${track.name}” is locked. Press its lock first.` : 'There is no room for this edit on the track. Move the clip first.', true);
}

const changeTrack = (id, clips, next = project) => withClips(next, id, clips);

function applyEdit(next, id, at, inputGroup) {
  if (next) commit(next, id, at, undefined, undefined, inputGroup);
  else if (!trial) { blockedEdit(); seek(time); renderInspector(); }
}

// The row for a new clip: where it was dropped, the chosen row, another one with room, or a new one.
function rowFor(kind, clips, position, next = project) {
  const free = (lane) => lane.kind === kind && lane.id !== mainTrackId && !lane.locked && clips.every((clip) => roomFor(lane.clips, clip));
  if (position?.row !== undefined) return addTrack(next, kind, position.row);
  const wanted = next.tracks.find((lane) => lane.id === (position?.track ?? targetTrack) && lane.kind === kind);
  // A picture goes above every picture shown at the same time, so it is never hidden behind one.
  const from = Math.min(...clips.map(({ start }) => start));
  const until = Math.max(...clips.map((clip) => clip.start + clipLength(clip)));
  const highest = kind !== 'video' ? Infinity : Math.min(...allEntries.filter((entry) => entry.track.kind === 'video' && entry.start < until - 0.002 && entry.end > from + 0.002)
    .map((entry) => next.tracks.findIndex(({ id }) => id === entry.track.id)));
  const track = wanted && free(wanted) ? wanted : position?.track ? undefined : next.tracks.find((lane, index) => free(lane) && !lane.hidden && index < highest);
  return track ? { next, track } : addTrack(next, kind, wanted ? next.tracks.indexOf(wanted) : undefined);
}

function addText(sticker, position) {
  if (project.tracks.reduce((count, track) => count + track.clips.length, 0) >= 1500) {
    flash('This project has reached its clip limit.', true);
    return;
  }
  const { text, appearance } = sticker ? {
    text: sticker.text,
    appearance: { animation: 'none', ...sticker.look, layout: { scale: sticker.scale, x: 50, y: 46, alignment: 5 } }
  } : { text: 'Your text', appearance: { style: 'classic', font: brandPanel.font(), layout: { scale: 120, x: 50, y: 50, alignment: 5 } } };
  const clip = { id: crypto.randomUUID(), start: cleanTime(position?.time ?? time), in: 0, out: sticker?.length ?? 3, text, preset: 'hook', ...(sticker?.count && { count: sticker.count }), ...(sticker?.figure && { shape: cleanShape(sticker.figure) }),
    appearance: normalizeCaptionAppearance(appearance) };
  const { next, track } = rowFor('title', [clip], position);
  if (!trial) captionPanel.close();
  // A shape that draws itself is not there yet at its first moment, so the playhead goes to where it is finished.
  const drawn = clip.shape ? (wholeShape(clip.shape).draw?.in ?? 0.3) + 0.05 : 0;
  commit(changeTrack(track.id, [...track.clips, clip], next), clip.id, clip.start + drawn);
  if (!sticker && !trial) {
    $('title-text').focus();
    $('title-text').select();
  }
}

function previewLibraryItem(type, id) {
  if (type !== 'filters' && type !== 'effects') return;
  const kind = type === 'filters' ? 'filter' : 'effect';
  const preset = layerPresets[kind][id];
  if (!preset) return;
  const { length = 3, whole } = preset;
  const place = whole && total > 0 ? { start: 0, in: 0, out: total } : { start: cleanTime(time), in: 0, out: length };
  const clip = { id: `preview-${kind}-${id}`, ...place, preset: id, intensity: whole ? 0.4 : 1 };
  const { next, track } = rowFor(kind, [clip]);
  previewProject = changeTrack(track.id, [...track.clips, clip], next);
  timeline.render(state());
  const previewed = evaluate(previewProject);
  const [width, height] = canvasSize(previewProject, assets);
  picturePreview.setTimeline(previewed.visuals, assets, width, height, previewed.duration, drawnTransitions(previewProject, assets), previewProject.canvas.background, previewed.titles);
  updatePreview();
  flash(`Previewing ${preset.name}. Click + to add it.`);
}

function applyLibraryItem(type, id, position) {
  if (navigating) return;
  if (type === 'text') { if (id === 'brand') brandPanel.open(); else addText(undefined, position); return; }
  if (type === 'texts') { applyTextTemplate(id, position); return; }
  if (type === 'templates') { applyVideoTemplate(id); return; }
  if (type === 'moves') { applyMove(id); return; }
  if (type === 'layouts') { layoutPanel.apply(id); return; }
  if (type === 'stickers') { stickers[id].shape ? addShape(stickers[id].shape, position) : addText(stickers[id], position); return; }
  if (type === 'captions') { openCaptionTool(id); return; }
  if (type === 'sounds') { addSound(id, position); return; }
  if (type === 'canvas') {
    $('canvas-mode').value = id;
    $('canvas-mode').dispatchEvent(new Event('change'));
    if (id === 'custom') { canvasMenu(true); $('canvas-width').focus(); }
    return;
  }
  if (type === 'emoji') { addEmoji(id, position).catch((error) => flash(message(error), true)); return; }
  if (type === 'filters' || type === 'effects') {
    addLayer(type === 'filters' ? 'filter' : 'effect', id, position);
    return;
  }
  const entry = currentEntry();
  if (type === 'transitions') {
    // The cut nearest to where it was dropped, or to the playhead.
    const at = position?.time ?? time;
    // It goes on the row under the pointer. Without one on the row of the selected clip, or on the main video.
    const rows = [position ? position.track : entry?.track.id, position ? undefined : targetTrack, mainTrackId].map((id) => project.tracks.find((track) => track.id === id && track.kind === 'video'));
    const pairs = rows.map((track) => track ? cutPairs(track) : []).find((list) => list.length) ?? project.tracks.filter(({ kind }) => kind === 'video').flatMap(cutPairs);
    const [cut, right] = pairs.reduce((closest, pair) => !closest || Math.abs(pair[0].end - at) < Math.abs(closest[0].end - at) ? pair : closest, undefined) ?? [];
    if (!cut || cut.track.locked) {
      flash(cut ? `The track “${cut.track.name}” is locked.` : 'A transition goes between two clips that touch. Split a clip or add another one first.', true);
      return;
    }
    const duration = Math.min(project.transitions.find(({ from }) => from === cut.clip.id)?.duration ?? 0.5, transitionLimit(cut, right, id, assets));
    if (duration < 0.08) { flash('The clips beside this cut are too short for a transition.', true); return; }
    commit({ ...project, transitions: [...project.transitions.filter(({ from }) => from !== cut.clip.id), { from: cut.clip.id, to: right.clip.id, kind: id, duration, sound: project.transitions.find(({ from }) => from === cut.clip.id)?.sound ?? true }] },
      selected, position ? time : Math.max(0, cut.end - duration / 2));
    flash(`Added ${transitionKinds[id].name}. Click the sign on the cut to change it.`);
    return;
  }
  const source = assets.get(entry?.clip.assetId);
  const eligible = type === 'audio' ? source?.hasAudio : entry?.track.kind === 'video' && source;
  if (!eligible || source.missing || entry.track.locked) {
    flash(type === 'audio' ? 'Select an unlocked clip with sound.' : 'Select an unlocked video or image clip.', true);
    return;
  }
  const { clip } = entry;
  captionPanel.close();
  if (type === 'audio') {
    if (id === 'bed' || id === 'full') replaceClip(clip, { volume: id === 'bed' ? 0.25 : 1 });
    else {
      const fade = id === 'fade' ? cleanTime(Math.min(0.5, clipLength(clip) / 2)) : 0;
      replaceClip(clip, { fadeIn: fade, fadeOut: fade });
    }
  }
}

// A drawn sticker is a picture on a row above the video, at a third of the frame.
const shapeAsset = (key) => assets.get(`shape-${key}`);
const loadShapes = (keys) => Promise.all(keys.map(async (key) => {
  const asset = await bridge.shape(key);
  if (!assets.has(asset.id) || assets.get(asset.id).missing) assets.set(asset.id, asset);
  loadArt(assets.get(asset.id));
})).catch(() => {});

// Texts and drawings that belong together, at the playhead or where they were dropped.
async function applyTextTemplate(id, position) {
  const currentGeneration = generation;
  if (!trial) await loadShapes(shapesIn(id));
  if (generation !== currentGeneration) return;
  const start = cleanTime(position?.time ?? time);
  const { project: next, ids } = addTextTemplate(project, id, start, shapeAsset, assets);
  if (!trial) captionPanel.close();
  // The moment where the whole template can be seen.
  commit(next, ids[0], trial || playing ? start : start + textTemplates[id].length * 0.6);
}

// Turns the marked media, or everything in the library, into a finished video.
let lastTemplate;
async function applyVideoTemplate(id) {
  const usable = () => [...new Set(selectedSources.size ? selectedSources : project.items)].map((item) => assets.get(item))
    .filter((asset) => asset && !asset.missing && !asset.made && asset.kind !== 'audio' && !asset.emoji && !asset.id.startsWith('shape-'));
  if (!usable().length) await performImport(() => bridge.import(false));
  const media = usable();
  if (!media.length) { flash('Import your videos or photos first, then choose a template.', true); return; }
  if (mainTrack().locked) { flash('The main track is locked.', true); return; }
  const currentGeneration = generation;
  const { name } = videoTemplates[id];
  try { await loadShapes(shapesInVideo(id)); } catch (error) { flash(message(error), true); return; }
  if (generation !== currentGeneration) return;
  // A second template takes the place of the first one, as long as nothing was changed in between.
  const swap = lastTemplate?.after === project;
  if (swap) history(undo, redo);
  const { project: next, start, ids } = addVideoTemplate(project, id, { media, assets, shapeAsset });
  captionPanel.close();
  commit(next, ids[0], start);
  lastTemplate = { after: project };
  flash(`${name} is on the timeline. Press Space to watch it, or choose another template to swap it.`);
}

function placeSticker(asset, position) {
  const clip = { ...newClip(asset), start: cleanTime(position?.time ?? time), transform: { ...defaultTransform, scale: 0.4 } };
  const { next, track } = rowFor('video', [clip], position, { ...project, items: [...new Set([...project.items, asset.id])] });
  commit(changeTrack(track.id, [...track.clips, clip], next), clip.id, clip.start);
}
// An animated emoji is a file like any other. It is loaded first if it is not on this computer yet.
async function addEmoji(code, position) {
  const currentGeneration = generation;
  const { imported: [asset], errors } = await bridge.emoji('add', code);
  if (!asset) throw new Error(errors[0] ?? 'This emoji could not be added.');
  if (generation !== currentGeneration) return false;
  if (!assets.has(asset.id) || assets.get(asset.id).missing) assets.set(asset.id, asset);
  loadArt(assets.get(asset.id));
  captionPanel.close();
  placeSticker(assets.get(asset.id), position);
  return true;
}
async function addShape(key, position) {
  const place = (asset) => placeSticker(asset, position);
  const known = assets.get(`shape-${key}`);
  if (trial) { if (known) place(known); return; }
  const currentGeneration = generation;
  try {
    const asset = await bridge.shape(key);
    if (generation !== currentGeneration) return;
    if (!assets.has(asset.id) || assets.get(asset.id).missing) assets.set(asset.id, asset);
    loadArt(assets.get(asset.id));
    captionPanel.close();
    place(assets.get(asset.id));
  } catch (error) { flash(message(error), true); }
}

// A sound of the library becomes a file of this project when it is used.
async function loadSound(id) {
  const currentGeneration = generation;
  const asset = await bridge.sound(id);
  if (generation !== currentGeneration) return;
  if (!assets.has(asset.id) || assets.get(asset.id).missing) assets.set(asset.id, asset);
  loadArt(assets.get(asset.id));
  return assets.get(asset.id);
}

// A move is several items at once. It plays once, so people see and hear what they got.
async function applyMove(id) {
  const currentGeneration = generation;
  try {
    const [heard] = await Promise.all([Promise.all(soundsIn(id).map(async (key) => [key, await loadSound(key)])), loadShapes(shapesOf(id))]);
    if (generation !== currentGeneration || navigating) return;
    const soundOf = new Map(heard);
    const made = addMove(project, id, { assets, time, rate: rate(), selected: new Set(selectedClips), sound: (key) => soundOf.get(key), shape: shapeAsset });
    captionPanel.close();
    commit(made.project, made.chosen ?? selected, made.best);
    flash(`Added ${moves[id].name}. ${made.told ?? 'Every part of it is on the timeline.'} Ctrl+Z takes it back.`);
    playPiece(made.start, made.end, made.best);
  } catch (error) { flash(error instanceof MoveProblem ? error.message : message(error), true); }
}

async function addSound(id, position = { time }) {
  if (trial) {
    const known = assets.get(soundAssets.get(id));
    if (known) insertSources([known], [...new Set([...project.items, known.id])], position);
    return;
  }
  try {
    const asset = await loadSound(id);
    if (!asset) return;
    insertSources([asset], [...new Set([...project.items, asset.id])], position);
    flash(`Added ${sounds[id]?.name ?? asset.name} at ${trimTime(position.time)}.`);
  } catch (error) { flash(message(error), true); }
}

// The video clip that Freeze and Detach act on: the selected one, or the main clip under the playhead.
function pictureClip() {
  const choice = currentEntry();
  if (choice?.track.kind === 'video') return choice;
  return allEntries.find((entry) => entry.track.id === mainTrackId && time >= entry.start && time < entry.end);
}

const freezeLength = 1;

function freezeFrame() {
  const entry = pictureClip();
  const asset = entry && assets.get(entry.clip.assetId);
  if (!entry || entry.track.locked || asset?.kind !== 'video' || asset.missing || isFrozen(entry.clip) || time < entry.start || time > entry.end) {
    flash('Move the playhead over an unlocked video clip to freeze its frame.', true);
    return;
  }
  const { next, still, cutTime } = freezeTogether(project, assets, entry, time, freezeLength, rate());
  applyEdit(next, still.id, cutTime);
}

// Playing backwards, a steadier or cleaner picture and new frames need a new file. The clip changes when it is ready.
let clipWork;
const cutLabel = 'Removing the background';
async function reworkClip(change, label) {
  const entry = currentEntry()?.clip.assetId ? currentEntry() : pictureClip();
  const asset = entry && assets.get(entry.clip.assetId);
  if (!entry || entry.track.locked || !asset || asset.missing || isFrozen(entry.clip) || asset.kind === 'image' && label !== cutLabel) {
    flash('Select an unlocked video or audio clip first.', true);
    return;
  }
  if (clipWork) { flash('Another clip is being worked on. Wait for it, or press Cancel at the bottom left.', true); renderInspector(); return; }
  const { clip } = entry;
  const work = cleanWork(change(clip.work ?? {}, clip));
  const cleared = { source: undefined, work: undefined, keys: undefined, curve: undefined };
  const range = workRange(clip);
  if (!project.items.includes(range.assetId) || assets.get(range.assetId)?.missing) { flash('The original file of this clip is missing.', true); renderInspector(); return; }
  if (!work) {
    const original = workClip(clip);
    const face = clip.face ? await longWork(clip.id, 'Finding faces', () => movedFace(original)) : {};
    if (findEntry(clip.id)?.clip === clip) replaceClip(clip, { ...cleared, ...original, face: undefined, ...face });
    if (clip.face && !face?.face) flash('No face was found in the clip, so its face settings are gone.', true);
    return;
  }
  const currentGeneration = generation;
  clipWork = { id: clip.id, label, part: 0 };
  paintClipWork();
  renderInspector();
  try {
    const { imported: [copy], errors } = await bridge.work(range.assetId, range.in, range.out, work);
    if (!copy) throw new Error(errors[0]);
    if (currentGeneration !== generation) return;
    if (!assets.has(copy.id) || assets.get(copy.id).missing) assets.set(copy.id, copy);
    loadArt(assets.get(copy.id));
    const face = clip.face ? await movedFace(workClip(clip, work, assets.get(copy.id), range)).catch(() => ({ face: undefined })) : {};
    if (currentGeneration !== generation) return;
    const now = findEntry(clip.id);
    if (!now) return;
    const mine = workRange(now.clip);
    if (now.track.locked || mine.assetId !== range.assetId || mine.in < range.in - 0.001 || mine.out > range.out + 0.001) { flash('The clip changed in the meantime. Please try again.', true); return; }
    project = { ...project, items: [...new Set([...project.items, copy.id])] };
    replaceClip(now.clip, { ...cleared, ...workClip(now.clip, work, assets.get(copy.id), range), ...face });
    flash(clip.face && !face.face ? `The clip is ready, but no face was found in it. ${clip.face.cover ? 'Its faces are not hidden any more.' : 'Its touch-ups are gone.'}` : 'The clip is ready.', Boolean(clip.face && !face.face));
  } catch (error) { if (!/cancelled/i.test(message(error))) flash(message(error), true); }
  finally { clipWork = undefined; status('Ready'); paintClipWork(); renderInspector(); }
}

function paintClipWork() {
  $('work-cancel').hidden = !clipWork;
  if (!clipWork) { setTimeout(redrawCompounds, 0); return; }
  const progress = `${clipWork.label} ${Math.round(clipWork.part * 100)}%`;
  status(progress, true);
  if (clipWork.label === cutLabel) $('person-progress').textContent = `${progress}. Cancel is at the bottom left.`;
}
bridge.onWork((part) => { if (clipWork) { clipWork.part = part; paintClipWork(); } });

// Shows another timeline of this project: the inside of a compound clip, or what is around it.
function showLevel(next) {
  aiReplay.drop();
  pause();
  ({ project, undo, redo, selected, selectedClips, selectedCaptions, time } = next);
  targetTrack = null;
  captionInputGroup = undefined;
  seenByClaude = undefined;
  revision++;
  refresh();
  captionPanel.reset();
  talkPanel.reset();
  paintLevels();
  timeline.fit();
}

function paintLevels() {
  const bar = $('level-bar');
  bar.hidden = !levels.length;
  bar.replaceChildren(...levels.flatMap((level, depth) => {
    const back = Object.assign(document.createElement('button'), { type: 'button', title: depth ? `Back to “${levels[depth - 1].name}”` : 'Back to the whole video' });
    back.innerHTML = `${depth ? '' : `<i class="dynamic-icon">${icon('arrow-left')}</i>`}<span></span>`;
    back.lastElementChild.textContent = depth ? levels[depth - 1].name : 'Whole video';
    back.addEventListener('click', () => leaveCompound(depth));
    const arrow = document.createElement('i');
    arrow.className = 'dynamic-icon';
    arrow.innerHTML = icon('chevron-right');
    return [back, arrow];
  }), ...(levels.length ? [Object.assign(document.createElement('b'), { textContent: levels.at(-1).name })] : []));
}

const compoundWork = 'compound';
function openCompound(id = selected) {
  const entry = findEntry(id);
  const compound = entry && compoundOf(project, entry.clip.assetId);
  if (!compound || navigating) return;
  if (captionPanel.busy || talkPanel.busy) { flash('Finish the current caption job first.'); return; }
  if (clipWork && clipWork.id !== compoundWork) { flash('Another clip is being worked on. Wait for it, or press Cancel at the bottom left.', true); return; }
  // It is drawn again after this anyway.
  if (clipWork) bridge.cancelWork();
  const open = openedInside(project, compound);
  const at = time >= entry.start && time < entry.end ? mediaTime(entry, time) : 0;
  const first = open.tracks.flatMap(({ clips }) => clips)[0]?.id ?? null;
  levels.push({ id: compound.id, name: compound.name, clip: id, open, project, undo, redo, selected, selectedClips, selectedCaptions, time });
  showLevel({ project: open, undo: [], redo: [], selected: first, selectedClips: new Set(first ? [first] : []), selectedCaptions: new Set(), time: clamp(cleanTime(at), 0, evaluate(open).duration) });
}

// Goes back out, to the whole video or to the compound clip around this one. What was changed inside is drawn anew.
function leaveCompound(depth = levels.length - 1) {
  if (navigating) return;
  if (captionPanel.busy || talkPanel.busy) { flash('Finish the current caption job first.'); return; }
  while (levels.length > Math.max(0, depth)) {
    const [level, inner, at] = [levels.pop(), project, time];
    showLevel(level);
    const next = inner === level.open ? project : withInside(project, level.id, inner);
    if (next !== project) commit(next);
    // The playhead stays on the moment that was seen inside.
    const entry = findEntry(level.clip);
    if (entry && !isFrozen(entry.clip) && at >= entry.clip.in && at < entry.clip.out) seek(cleanTime(entry.start + elapsedAt(entry.clip, at)));
  }
  notDrawn = undefined;
  redrawCompounds();
}

// One clip instead of everything that is selected.
let makingCompoundPreview = false;
async function createCompound() {
  if (makingCompoundPreview) { flash('A compound preview is already being made. You can keep editing while it finishes.', true); return; }
  if (!selectedClips.size && !selectedCaptions.size) { flash('Select what belongs together first.', true); return; }
  if (chosenEntries().some(({ track }) => track.locked)) { blockedEdit(); return; }
  const [clips, captions] = [new Set(selectedClips), new Set(selectedCaptions)];
  const pick = () => pickOut(project, assets, clips, captions, { exact: true });
  const picked = pick();
  if (picked.apart) { flash('The clips of the main video must lie next to each other for this. Select the ones between them too.', true); return; }
  const same = () => { const now = [...allEntries.filter(({ clip }) => clips.has(clip.id)).map(({ clip, start, track }) => [clip, start, track.id]), ...project.captions.filter(({ id }) => captions.has(id)).map((cue) => [cue, cue.start])];
    const first = Math.min(...now.map(([, start]) => start)); return JSON.stringify(now.map(([item, start, row]) => [{ ...item, start: 0, end: 0 }, cleanTime(start - first), row])); };
  const [before, name, currentGeneration, currentToken, levelCount, levelId] = [same(), nextName(project), generation, projectToken, levels.length, levels.at(-1)?.id];
  const jobId = crypto.randomUUID();
  let asset;
  makingCompoundPreview = true;
  setCompoundActivity({ jobId, label: `Making compound preview “${name}”`, part: null });
  try { asset = await bridge.drawCompoundPreview(name, picked.project, jobId); }
  catch (error) { if (currentGeneration === generation) flash(message(error), true); return; }
  finally {
    makingCompoundPreview = false;
    if (compoundActivity?.jobId === jobId) setCompoundActivity(undefined);
  }
  if (currentGeneration !== generation || currentToken !== projectToken || levels.length !== levelCount || levels.at(-1)?.id !== levelId) return;
  const selectionUnchanged = clips.size === selectedClips.size && [...clips].every((id) => selectedClips.has(id)) &&
    captions.size === selectedCaptions.size && [...captions].every((id) => selectedCaptions.has(id));
  if (!asset) { flash('Cutroom could not make a compound preview.', true); return; }
  if (!selectionUnchanged || same() !== before) { flash('The selection changed while its preview was being made. Please try again.', true); return; }
  takeAsset(asset);
  const now = pick();
  const { next: joined, id } = joinInto(project, { clips, captions, picked: { ...picked, start: now.start, end: now.end }, asset, name });
  const next = { ...joined, compounds: joined.compounds.map((entry) => entry.assetId === asset.id ? { ...entry, stale: true } : entry) };
  commit(next, id);
  flash(`This is one clip now. Its full-quality version is drawing in the background. Double-click it to open it.${picked.shorter ? ` ${picked.shorter === 1 ? 'One item' : `${picked.shorter} items`} reached past the main clips and ${picked.shorter === 1 ? 'is' : 'are'} shorter inside it.` : ''}`);
  redrawCompounds();
}

function takeAsset(asset) {
  if (!assets.has(asset.id) || assets.get(asset.id).missing) assets.set(asset.id, asset);
  loadArt(assets.get(asset.id));
}

function undoCompound() {
  const entry = currentEntry();
  if (!entry || !compoundOf(project, entry.clip.assetId)) return;
  if (entry.track.locked) { blockedEdit(entry.track); return; }
  const { next, clips, captions, lost, problem } = takeApart(project, assets, entry.clip.id, apartFrom);
  if (!problem && next.tracks.reduce((sum, track) => sum + track.clips.length, 0) > clipLimit) { flash('This project has reached its clip limit.', true); return; }
  if (problem) { flash(problem, true); return; }
  commit(next, [...clips][0] ?? null, time, clips, captions);
  flash(lost ? 'The items are back. What you had changed on the whole clip, such as its speed or its color, is gone.' : 'The items are back.');
}

// Draws the compound clips whose inside was changed or whose file is gone, one after the other. An inside that could not be drawn
// waits until someone opens it again.
let notDrawn;
const backgroundCompoundRenders = new Map();
function redrawCompounds() {
  if (atHome || !projectToken) return;
  const entry = nextStale(project, assets);
  if (!entry || entry.project === notDrawn) return;
  const token = projectToken;
  const key = `${token}:${entry.id}`;
  if (backgroundCompoundRenders.has(key)) return backgroundCompoundRenders.get(key);
  const jobId = crypto.randomUUID();
  setCompoundActivity({ jobId, label: `Rendering full-quality compound “${entry.name}”`, part: 0 });
  const render = (async () => {
    try {
      const asset = await bridge.drawCompoundBackground(entry.name, entry.project, jobId);
      if (!asset) throw new Error('Cutroom could not draw the compound clip.');
      if (projectToken !== token) return;
      takeAsset(asset);
      // The new file takes its place in every state of the project, so that Undo does not bring the old picture back.
      const change = (state) => redrawn(state, entry.id, entry.project, asset);
      const before = project;
      const after = change(project);
      for (const list of [undo, redo, ...levels.flatMap((level) => [level.undo, level.redo])]) for (const state of list) { state.project = change(state.project); if (state.after === before) state.after = after; }
      for (const level of levels) level.project = change(level.project);
      if (after !== before) {
        project = { ...after, transitions: storedTransitions(after, assets) };
        revision++;
        refresh();
        scheduleSave();
        notDrawn = undefined;
        flash(`The full-quality version of “${entry.name}” is ready.`);
      }
    } catch (error) {
      if (projectToken === token) { notDrawn = entry.project; flash(message(error), true); }
    } finally {
      backgroundCompoundRenders.delete(key);
      if (compoundActivity?.jobId === jobId) setCompoundActivity(undefined);
      if (projectToken === token && !atHome) setTimeout(redrawCompounds, 0);
    }
  })();
  backgroundCompoundRenders.set(key, render);
  return render;
}

// Text to speech with the voices of Windows. The chosen voice is used everywhere a text is read aloud.
const speechWish = () => ({ voice: $('speech-voice').value || undefined, rate: clamp(($('speech-rate').valueAsNumber || 100) / 100, 0.5, 3) });
async function fillVoices() {
  const chosen = $('speech-voice').value || localStorage.getItem('speech-voice');
  const list = await bridge.voices().catch(() => []);
  const language = new Intl.DisplayNames(['en'], { type: 'language' });
  $('speech-voice').replaceChildren(new Option(list.length ? 'Fits the text' : 'No voice found', ''), ...list.map(({ id, name, language: code, gender }) => new Option(`${name}, ${language.of(code)}, ${gender}`, id)));
  if (list.some(({ id }) => id === chosen)) $('speech-voice').value = chosen;
}
let voicesWanted;
async function fillTitleVoices() {
  if (!$('speech-voice').options.length) await (voicesWanted ??= fillVoices());
  const field = $('title-voice');
  if (field === document.activeElement) return;
  field.replaceChildren(...[...$('speech-voice').options].map(({ text, value }) => new Option(text, value)));
  field.value = $('speech-voice').value;
}
$('title-voice').addEventListener('change', ({ target }) => { $('speech-voice').value = target.value; localStorage.setItem('speech-voice', target.value); });
function paintVoiceRate() { fillRange($('title-voice-rate')); $('title-voice-rate').nextElementSibling.value = `${$('title-voice-rate').value}%`; }
$('title-voice-rate').addEventListener('input', () => { paintVoiceRate(); $('speech-rate').value = $('title-voice-rate').value; });
$('speech-rate').addEventListener('change', () => { $('title-voice-rate').value = $('speech-rate').value; paintVoiceRate(); });
paintVoiceRate();
$('speech').addEventListener('toggle', () => { if ($('speech').open) fillVoices(); });
$('speech-voice').addEventListener('change', ({ target }) => localStorage.setItem('speech-voice', target.value));

// Adds a voice for each of `lines` ({ text, start, room }). A line that takes longer than its room is spoken faster.
let stopSpeech = false;
async function readAloud(lines) {
  stopSpeech = false;
  if (!lines.length) return;
  if (!$('speech-voice').options.length) await fillVoices();
  const clips = [];
  const files = [];
  const done = await longWork('speech', 'Reading aloud', async () => {
    for (const [index, { text, start, room }] of lines.entries()) {
      if (stopSpeech) break;
      const { imported: [voice], errors } = await bridge.speak({ text, ...speechWish() });
      if (!voice) throw new Error(errors[0]);
      files.push(voice);
      const speed = room ? clamp(Math.ceil(voice.duration / room * 100) / 100, 1, 1.6) : 1;
      clips.push({ ...newClip(voice), start: cleanTime(start), ...(speed > 1 && { speed }) });
      if (clipWork) { clipWork.part = (index + 1) / lines.length; paintClipWork(); }
    }
    return true;
  });
  if (!done || !clips.length) return;
  for (const file of files) { if (!assets.has(file.id)) assets.set(file.id, file); loadArt(assets.get(file.id)); }
  let next = { ...project, items: [...new Set([...project.items, ...files.map(({ id }) => id)])] };
  for (const clip of clips) {
    const row = rowFor('audio', [clip], undefined, next);
    next = changeTrack(row.track.id, [...row.next.tracks.find(({ id }) => id === row.track.id).clips, clip], row.next);
  }
  commit(next, clips[0].id, clips[0].start);
  flash(clips.length === 1 ? 'The voice is on the timeline.' : `${clips.length} spoken lines are on the timeline.`);
}
$('speech-add').addEventListener('click', () => {
  const text = $('speech-text').value.trim();
  if (text) readAloud([{ text, start: time }]);
  else $('speech-text').focus();
});
$('title-speak').addEventListener('click', () => {
  const entry = currentEntry();
  if (entry?.track.kind === 'title') readAloud([{ text: entry.clip.text.replaceAll('\n', ' '), start: entry.start }]);
});
$('off-back').addEventListener('click', () => { const entry = currentEntry(); if (entry?.clip.off) replaceClip(entry.clip, { off: undefined }); });
$('caption-speak').addEventListener('click', () => {
  readCaptions(shownCaptions(project).filter(({ start }) => start < total));
});
function readCaptions(cues) {
  if (cues.length > 300) return flash('Only 300 captions can be read aloud at once.', true);
  return readAloud(cues.map((cue) => ({ text: cue.text.replaceAll('\n', ' '), start: cue.start,
    room: Math.max(0.3, Math.min(...cues.filter(({ start }) => start > cue.start + 0.05).map(({ start }) => start), Infinity) - cue.start) })));
}

// Runs a longer job that shows its progress in the status bar and can be cancelled there.
async function longWork(id, label, work) {
  if (clipWork) { flash('Another clip is being worked on. Wait for it, or press Cancel at the bottom left.', true); return undefined; }
  const currentGeneration = generation;
  clipWork = { id, label, part: 0 };
  paintClipWork();
  renderInspector();
  try {
    const result = await work();
    return currentGeneration === generation ? result : undefined;
  } catch (error) { if (!/cancel|abort/i.test(message(error))) flash(message(error), true); return undefined; }
  finally { clipWork = undefined; status('Ready'); paintClipWork(); renderInspector(); }
}

// Touch-ups need to know where the faces are. A file that was looked through once is not looked through again.
for (const [id, name] of Object.entries(outlineKinds)) $('outline-kind').add(new Option(name, id));
for (const [id, name] of Object.entries(faceCovers)) $('face-cover').add(new Option(name, id));
for (const [name, color] of Object.entries(lipColors)) $('face-color').add(new Option(name, color));
$('face-touches').append(...Object.entries(faceTouches).map(([id, name]) => {
  const label = document.createElement('label');
  label.className = 'slider-row';
  label.innerHTML = `${name} <input type="range" data-face="${id}" min="0" max="100" step="1"><output></output>`;
  return label;
}));
async function facesOf(clip) {
  const asset = assets.get(clip.assetId);
  if (isMoving(clip, asset)) throw new Error('This works for a video or a photo, not for a moving picture.');
  return (await bridge.findPeople(asset.id, faceRange(clip, asset))).key;
}
function faceFrom(clip, field) {
  const face = { ...clip.face };
  if (field.dataset.face) face[field.dataset.face] = field.valueAsNumber / 100;
  else if (field.id === 'face-color') face.color = field.value;
  else if (field.id === 'face-cover') face.cover = field.value || undefined;
  else if (field.id === 'face-strength') face.strength = field.valueAsNumber / 100;
  return face;
}
$('face-settings').addEventListener('input', ({ target }) => {
  const entry = pictureEntry();
  if (!entry || target.type !== 'range') return;
  target.style.setProperty('--fill', `${target.value}%`);
  target.nextElementSibling.value = `${target.value}%`;
  const face = cleanFace(faceFrom(entry.clip, target));
  if (!entry.clip.face || time < entry.start || time >= entry.end) return;
  pause();
  draftClip(entry, { face });
});
$('face-settings').addEventListener('change', async ({ target }) => {
  const entry = pictureEntry();
  if (!entry) return;
  const wanted = faceFrom(entry.clip, target);
  if (!cleanFace({ ...wanted, key: '0'.repeat(16) })) { replaceClip(entry.clip, { face: undefined }); renderInspector(); return; }
  const key = await longWork(entry.clip.id, 'Finding faces', () => facesOf(entry.clip));
  const now = key && findEntry(entry.clip.id);
  if (now && !now.track.locked && now.clip.assetId === entry.clip.assetId) replaceClip(now.clip, { face: cleanFace({ ...wanted, key }) });
  renderInspector();
});
// Looks again when a clip shows a part of its file in which no faces were looked for, or when they are not on this computer.
// The places of the faces are no change by the user, so this is no step to undo.
const facesTried = new Set();
async function checkFaces() {
  if (clipWork || trial || navigating) { if (clipWork) { clearTimeout(faceCheck); faceCheck = setTimeout(checkFaces, 1500); } return; }
  for (const { clip } of allEntries) {
    const asset = assets.get(clip.assetId);
    if (!clip.face || !asset || asset.missing) continue;
    await loadFaces(clip.face.key);
    const reach = faceReach(clip.face.key);
    const [first, last] = isFrozen(clip) ? [clip.freeze, clip.freeze] : [clip.in, Math.min(clip.out, asset.duration)];
    if (reach && (reach.still && asset.kind === 'image' || reach.from <= first + 0.05 && reach.to >= last - 0.05)) continue;
    const { from, to } = faceRange(clip, asset);
    const attempt = `${clip.id} ${clip.assetId} ${from} ${to} ${clip.face.key}`;
    if (facesTried.has(attempt)) continue;
    facesTried.add(attempt);
    const key = await longWork(clip.id, 'Finding faces', () => facesOf(clip));
    const now = key && findEntry(clip.id);
    if (now?.clip.face?.key !== clip.face.key || now.clip.assetId !== clip.assetId) return;
    project = changeTrack(now.track.id, now.track.clips.map((item) => item.id === clip.id ? { ...item, face: { ...item.face, key } } : item));
    revision++;
    await loadFaces(key);
    refresh();
    scheduleSave();
    return;
  }
}
// A new file has its faces at other places.
async function movedFace(clip) {
  if (!clip.face) return {};
  return { face: { ...clip.face, key: await facesOf(clip) } };
}

// Puts a copy of only the person on a row above a clip, and something between the two.
const behindPerson = { blur: 'Blurred background', dark: 'Dark background', mono: 'Background without color', text: 'Text' };
for (const [id, name] of Object.entries(behindPerson)) $('person-kind').add(new Option(name, id));
$('person-cut').addEventListener('change', ({ target }) => reworkClip((work) => ({ ...work, person: target.checked }), cutLabel));
async function cutPerson(clip) {
  const asset = assets.get(clip.assetId);
  if (!asset || asset.missing || isFrozen(clip) || isMoving(clip, asset) || asset.id.startsWith('shape-') || asset.transparent || clip.work?.person) throw new Error('This works for a video or a photo with its background.');
  const range = workRange(clip);
  const work = { ...clip.work, person: true };
  const { imported: [copy], errors } = await bridge.work(range.assetId, range.in, range.out, work);
  if (!copy) throw new Error(errors[0]);
  if (!assets.has(copy.id) || assets.get(copy.id).missing) assets.set(copy.id, copy);
  loadArt(assets.get(copy.id));
  const made = { ...workClip(clip, work, assets.get(copy.id), range), muted: true, fadeIn: undefined, fadeOut: undefined };
  return { ...made, ...await movedFace(made).catch(() => ({ face: undefined })) };
}
function withPerson(entry, person, kind, text = 'YOUR TEXT', mark = {}) {
  if (project.tracks.reduce((count, track) => count + track.clips.length, 0) >= 1498) throw new Error('This project has reached its clip limit.');
  const row = project.tracks.findIndex(({ id }) => id === entry.track.id);
  const start = cleanTime(entry.start);
  const length = clipLength(entry.clip);
  const between = kind === 'text' ? { kind: 'title', clip: { in: 0, out: length, text, preset: 'hook', appearance: normalizeCaptionAppearance({ style: 'plain', bold: true, layout: { scale: clamp(Math.round(2340 / Math.max(...text.split('\n').map((line) => line.length))), 80, 480), x: 50, y: 24, alignment: 5 } }) } }
    : kind === 'blur' ? { kind: 'effect', clip: { in: 0, out: length, preset: 'blur', intensity: 0.8 } }
      : kind === 'dark' ? { kind: 'filter', clip: { in: 0, out: length, preset: 'adjust', intensity: 1, color: { ...neutralColor, brightness: 0.42 } } } : { kind: 'filter', clip: { in: 0, out: length, preset: 'mono', intensity: 1 } };
  const middle = { ...between.clip, ...mark, id: crypto.randomUUID(), start };
  const above = Object.fromEntries(Object.entries({ ...person, id: crypto.randomUUID(), start, marks: undefined }).filter(([, value]) => value !== undefined));
  let next = { ...project, items: [...new Set([...project.items, above.assetId])] };
  let track;
  ({ next, track } = addTrack(next, between.kind, row));
  next = changeTrack(track.id, [middle], next);
  ({ next, track } = addTrack(next, 'video', row));
  next = { ...next, tracks: next.tracks.map((lane) => lane.id === track.id ? { ...lane, name: 'Person', clips: [above] } : lane) };
  return { next, middle, above };
}
$('person-add').addEventListener('click', async () => {
  const entry = pictureEntry();
  if (!entry) return;
  const kind = $('person-kind').value;
  const person = await longWork(entry.clip.id, 'Finding the person', () => cutPerson(entry.clip));
  const now = person && findEntry(entry.clip.id);
  if (!now) return;
  if (now.clip !== entry.clip) { flash('The clip changed in the meantime. Please try again.', true); return; }
  try {
    const { next, middle } = withPerson(now, person, kind);
    commit(next, middle.id, clamp(time, now.start, now.end - 0.01));
    flash('The person is on a row of their own now. Everything between the two rows appears behind them.');
  } catch (error) { flash(message(error), true); }
});

// Follows a part of the person in the video beneath an item, or keeps the person of a clip in the middle.
async function followPart(entry, part, moment) {
  const shown = onScreen(moment);
  const self = shown.find(({ clip }) => clip.id === entry.clip.id);
  const target = shown.slice(self ? shown.indexOf(self) + 1 : 0).find((other) => {
    const asset = assets.get(other.clip.assetId);
    return other.track.kind === 'video' && asset?.kind === 'video' && !asset.missing && !isFrozen(other.clip) && !other.clip.follow;
  });
  if (!target) throw new Error('There is no video beneath this item at the playhead.');
  const { clip } = target;
  const [from, to] = [Math.max(entry.start, target.start), Math.min(entry.end, target.end)].map((edge) => sourceAfter(clip, edge - target.start));
  const found = await bridge.findPeople(clip.assetId, { from: Math.max(0, from - 0.05), to: to + 0.05, part });
  const follow = { assetId: clip.assetId, resize: entry.clip.follow?.resize ?? false, part, path: found.path };
  const { x, y, size } = followedSpot(follow, moment, sceneNow(), shown, self);
  return { follow: { ...follow, base: { x, y, size } }, lost: found.lost };
}
async function framePerson({ clip }) {
  const found = await bridge.findPeople(clip.assetId, { from: clip.in, to: clip.out, part: 'person' });
  return { changes: keepInFrame(clip, assets.get(clip.assetId), found.path, ...canvasSize(project, assets)), lost: found.lost };
}
$('keep-person').addEventListener('click', async () => {
  const entry = pictureEntry();
  if (!entry) return;
  const made = await longWork(entry.clip.id, 'Reframing', () => framePerson(entry));
  const now = made && findEntry(entry.clip.id);
  if (!now || now.track.locked) return;
  replaceClip(now.clip, made.changes);
  flash('The person stays in the middle now. You can change or remove the keyframes.');
});

const lostNote = (lost) => lost.length ? ' It went out of sight for a part of the clip, and the item waits there.' : '';

async function followInMask() {
  const entry = maskEntry();
  if (!entry) return;
  if (isLayerKind(entry.track.kind) && (time < entry.start || time >= entry.end)) seek(entry.start);
  const made = await longWork(entry.clip.id, 'Following', () => isLayerKind(entry.track.kind) ? layerFollow(entry, time) : maskFollow(entry));
  const now = made && findEntry(entry.clip.id);
  if (!now?.clip.mask || now.track.locked) return;
  putMasked(onMask(now, entry.index), made.changes);
  flash(`The mask follows it now.${lostNote(made.lost)}`);
}

// Finds the way of what is inside the mask. Returns what to change in the clip.
async function maskFollow(entry, moment = keyframeTime(entry)) {
  const asset = entry && assets.get(entry.clip.assetId);
  if (!entry?.clip.mask || asset?.kind !== 'video') throw new Error('This clip has no mask.');
  const { clip } = entry;
  const at = clamp(moment, clip.in, clip.out);
  const mask = maskAt(clip, at);
  const { left, right, top, bottom, flipX, flipY } = transformAt(clip, at);
  const [w, h] = [1 - left - right, 1 - top - bottom];
  const spot = { x: left + w * (0.5 + mask.x * (flipX ? -1 : 1)), y: top + h * (0.5 + mask.y * (flipY ? -1 : 1)) };
  if (spot.x <= 0 || spot.x >= 1 || spot.y <= 0 || spot.y >= 1) throw new Error('Move the middle of the mask onto the picture first.');
  // A little less than the mask, so what lies behind the thing plays no part.
  const size = clamp(0.85 * Math.min(mask.width * w * asset.width, mask.height * h * asset.height) / Math.min(asset.width, asset.height), 0.05, 0.45);
  const found = await bridge.track(asset.id, { from: clip.in, to: clip.out, at, ...spot, size });
  const { x, y, width, height } = mask;
  return { changes: { ...keysWithout(clip, ['mask.x', 'mask.y', 'mask.width', 'mask.height'], at), mask: { ...clip.mask, x, y, width, height, follow: { base: { ...spot, size: 1 }, resize: clip.mask.follow?.resize ?? false, path: found.path } } }, lost: found.lost };
}
// The same for the mask of a layer: it follows what is inside it in the uppermost picture beneath it.
async function layerFollow(entry, moment) {
  const shown = onScreen(moment);
  const self = shown.find(({ clip }) => clip.id === entry.clip.id);
  if (!self?.clip.mask) throw new Error('This layer has no mask.');
  const scene = sceneNow();
  const mask = maskNow(self, moment) ?? clipAt(self.clip, sourceAt(self, moment)).mask;
  const found = pictureBeneath(shown, self, { x: mask.x + 0.5, y: mask.y + 0.5 }, moment, scene);
  if (!found) throw new Error('Move the middle of the mask onto a picture beneath this layer first.');
  const { entry: target, spot } = found;
  const { clip } = target;
  const resize = self.clip.mask.follow?.resize ?? false;
  const still = assets.get(clip.assetId).kind === 'image';
  let [follow, lost] = [{ assetId: recordingOf(clip).assetId, path: [[0, spot.x, spot.y, 1], [1e6, spot.x, spot.y, 1]] }, []];
  if (!still) {
    const range = rangeBeneath(visuals, self, target, assets);
    const asset = assets.get(range.assetId);
    const zoom = spotOnCanvas(target, [spot.x, spot.y, 1], moment, scene, shown, self).size * assets.get(clip.assetId).width / asset.width;
    const size = clamp(0.85 * Math.min(mask.width * scene.width, mask.height * scene.height) / zoom / Math.min(asset.width, asset.height), 0.05, 0.45);
    const at = clamp(range.at(sourceAt(target, moment)), range.from, range.to);
    const way = await bridge.track(asset.id, { from: range.from, to: range.to, at, x: spot.x, y: spot.y, size });
    [follow, lost] = [{ assetId: asset.id, path: way.path }, way.lost];
  }
  const { x, y, width, height } = mask;
  return { changes: { ...keysWithout(self.clip, ['mask.x', 'mask.y', 'mask.width', 'mask.height'], sourceAt(self, moment)),
    mask: { ...self.clip.mask, x, y, width, height, follow: followOf({ ...follow, resize }, [spot.x, spot.y, 1], target, self, moment, shown, scene) } }, lost };
}

// One click for the most common use: an adjustment layer with a soft oval that stays on the largest face of a clip.
async function brightFace(entry, moment) {
  const asset = assets.get(entry.clip.assetId);
  const key = await facesOf(entry.clip);
  await loadFaces(key);
  const at = isFrozen(entry.clip) ? entry.clip.freeze : clamp(sourceAt(entry, moment), entry.clip.in, entry.clip.out);
  const way = foundFaces(key) && faceWay(foundFaces(key), at, asset.kind === 'image');
  if (!way) throw new Error('No face was found in this clip.');
  // Kept in times of the recording, so it stays right when a tool makes a copy of the clip.
  const recording = recordingOf(entry.clip);
  const path = asset.kind === 'image' ? way.path : way.path.map(([time, ...spot]) => [cleanTime(recording.at(time)), ...spot]);
  if (path.length > 1 && path[0][0] > path[1][0]) path.reverse();
  const { box } = way;
  const base = spotOnCanvas(entry, [box.x, box.y, box.height], clamp(moment, entry.start, entry.end - 0.01), sceneNow(), [entry]);
  return { clip: { ...brightLayer(box, base, asset, base.size / box.height, sceneNow(), path, recording.assetId), start: cleanTime(entry.start), in: 0, out: clipLength(entry.clip) }, lost: way.lost };
}
function withBrightFace(entry, clip, mark = {}) {
  const made = { ...clip, ...mark, id: crypto.randomUUID() };
  const { next, track } = addTrack(project, 'filter', project.tracks.findIndex(({ id }) => id === entry.track.id));
  return { made, next: changeTrack(track.id, [made], next) };
}
$('face-light').addEventListener('click', async () => {
  const entry = pictureEntry();
  if (!entry) return;
  const moment = clamp(time, entry.start, entry.end - 0.01);
  const found = await longWork(entry.clip.id, 'Finding faces', () => brightFace(entry, moment));
  const now = found && findEntry(entry.clip.id);
  if (!now) return;
  if (now.clip !== entry.clip) { flash('The clip changed in the meantime. Please try again.', true); return; }
  try {
    const { next, made } = withBrightFace(now, found.clip);
    commit(next, made.id, moment);
    flash(`The face has a layer of its own light now. Change it under Adjust, or its place and size under Mask.${found.lost.length ? ' The face is not seen all the time, and the light waits there.' : ''}`);
  } catch (error) { flash(message(error), true); }
});
$('mask-follow').addEventListener('click', followInMask);
$('mask-unfollow').addEventListener('click', () => {
  const entry = maskEntry();
  if (!entry?.clip.mask?.follow) return;
  const { follow, ...mask } = maskNow(entry) ?? clipAt(entry.clip, keyframeTime(entry)).mask;
  putMasked(entry, { ...keysWithout(entry.clip, ['mask']), mask });
});
$('mask-resize').addEventListener('change', ({ target }) => {
  const entry = maskEntry();
  if (entry?.clip.mask?.follow) putMasked(entry, { mask: { ...entry.clip.mask, follow: { ...entry.clip.mask.follow, resize: target.checked } } });
});

// Texts, stickers and clips above the main video follow something in the video beneath them.
const trackingGlyphs = { none: '<circle cx="12" cy="12" r="9"/><path d="m5.700 5.700 12.600 12.600"/>', spot: '<path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><circle cx="12" cy="12" r="3.500"/>',
  head: '<circle cx="12" cy="8.500" r="4.500"/><path d="M4 21c0-4 3.500-6 8-6s8 2 8 6"/>', left_hand: '<path d="M8 21c-2-2-4-5-4-7 0-1.500 2-1.500 2.500 0L8 16V6a1.500 1.500 0 0 1 3 0v5-7a1.500 1.500 0 0 1 3 0v7-5a1.500 1.500 0 0 1 3 0v8-4a1.500 1.500 0 0 1 3 0v5c0 3-2 5-3 6"/>',
  body: '<circle cx="12" cy="4.500" r="2.500"/><path d="M12 7v7M5 10h14M12 14l-4 7M12 14l4 7"/>' };
const trackingKinds = { none: 'None', spot: 'Motion tracking', ...followParts };
$('tracking-cards').append(...Object.entries(trackingKinds).map(([id, name]) => {
  const card = document.createElement('button');
  card.type = 'button';
  card.dataset.track = id;
  card.innerHTML = `<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${id === 'right_hand' ? ' style="scale:-1 1"' : ''}>${trackingGlyphs[id === 'right_hand' ? 'left_hand' : id]}</svg></span><small>${name}</small>`;
  return card;
}));
const followEntry = () => { const entry = currentEntry(); return entry && ['title', 'video'].includes(entry.track.kind) && entry.track.id !== mainTrackId && !entry.track.locked ? entry : undefined; };
function renderFollow({ clip, track }) {
  $('tracking-settings').hidden = !['title', 'video'].includes(track.kind) || track.id === mainTrackId;
  $('tracking-settings').disabled = track.locked || Boolean(clipWork);
  const now = clip.follow ? clip.follow.part ?? 'spot' : 'none';
  for (const card of $('tracking-cards').children) card.setAttribute('aria-pressed', String(card.dataset.track === now));
  $('tracking-resize-row').hidden = !clip.follow;
  $('tracking-resize').checked = Boolean(clip.follow?.resize);
  $('tracking-hint').textContent = now === 'none' ? 'Motion tracking: click on something in the video, and this moves with it. Head, hands and body are found without a click.'
    : now === 'spot' ? 'It moves with what you clicked. Press Motion tracking again to choose something else.' : `It moves with the ${followParts[now].toLowerCase()}. Press the card again to look for it from the playhead.`;
}
let picking;
function stopPicking() {
  picking = undefined;
  $('follow-pick').hidden = true;
  status('Ready');
}
function startPicking(entry = followEntry(), keep = false) {
  if (!entry) return;
  pause();
  if (time < entry.start || time >= entry.end) seek(entry.start);
  picking = { id: entry.clip.id, keep };
  $('follow-pick').hidden = false;
  status(keep ? 'Click on what should stay in the middle. Esc stops.' : 'Click on what it should follow. Esc stops.', true);
}

// Follows what is at a place of the canvas (parts of its width and height) from now on. Returns what was found.
async function followSpot(entry, place, moment) {
  const shown = onScreen(moment);
  const self = shown.find(({ clip }) => clip.id === entry.clip.id);
  const scene = sceneNow();
  let spot;
  const target = shown.slice(self ? shown.indexOf(self) + 1 : 0).find((other) => {
    const asset = assets.get(other.clip.assetId);
    if (other.track.kind !== 'video' || asset?.kind !== 'video' || asset.missing || isFrozen(other.clip) || other.clip.follow) return false;
    spot = sourceSpot(other, place, moment, scene, shown, self);
    return spot.inside && spot.x > 0 && spot.x < 1 && spot.y > 0 && spot.y < 1;
  });
  if (!target) throw new Error('There is no video at that place to follow.');
  const { clip } = target;
  const [from, to] = [Math.max(entry.start, target.start), Math.min(entry.end, target.end)].map((edge) => sourceAfter(clip, edge - target.start));
  const at = clamp(sourceAt(target, moment), from, to);
  const found = await bridge.track(clip.assetId, { from: Math.max(0, from - 0.05), to: to + 0.05, at, x: spot.x, y: spot.y, size: 0.16 });
  const follow = { assetId: clip.assetId, resize: entry.clip.follow?.resize ?? false, path: found.path };
  const { x, y, size } = followedSpot(follow, moment, scene, shown, self);
  return { follow: { ...follow, base: { x, y, size } }, lost: found.lost };
}

// An item that already follows something keeps the place it has on screen now.
function withFollow(entry, follow, moment) {
  const shown = onScreen(moment);
  const { x, y } = followShift(entry.clip.follow, moment, sceneNow(), shown, shown.find(({ clip }) => clip.id === entry.clip.id));
  if (entry.track.kind === 'title') {
    const appearance = structuredClone(entry.clip.appearance);
    appearance.layout.x = clamp(appearance.layout.x + x * 100, 0, 100);
    appearance.layout.y = clamp(appearance.layout.y + y * 100, 0, 100);
    return { appearance, ...movedKeys(entry.clip, { x: x * 100, y: y * 100 }), follow };
  }
  const move = (place) => ({ ...place, x: clamp(place.x + x, -2, 2), y: clamp(place.y + y, -2, 2) });
  return { transform: move({ ...defaultTransform, ...entry.clip.transform }), ...movedKeys(entry.clip, { x, y }), follow };
}
// The position keyframes of an item that is put somewhere else as a whole.
function movedKeys(clip, by) {
  if (!clip.keys) return {};
  const limits = keyLimits(clip);
  return { keys: Object.fromEntries(Object.entries(clip.keys).map(([name, points]) => [name, name in by ? points.map((point) => ({ ...point, value: clamp(point.value + by[name], ...limits[name]) })) : points])) };
}

// Reframes a clip around what is at a place of the canvas.
async function keepSpot(entry, place, moment) {
  const made = await longWork(entry.clip.id, 'Reframing', () => frameFollow(entry, place, moment));
  const now = made && findEntry(entry.clip.id);
  if (!now || now.track.locked) return;
  replaceClip(now.clip, made.changes);
  flash(`The picture moves with it now. You can change or remove the keyframes.${made.lost.length ? ' It went out of sight for a part of the clip.' : ''}`);
}
async function frameFollow({ clip, ...entry }, place, moment) {
  const asset = assets.get(clip.assetId);
  const shown = onScreen(moment);
  const spot = sourceSpot({ clip, ...entry }, place, moment, sceneNow(), shown);
  if (!spot.inside || spot.x <= 0 || spot.x >= 1 || spot.y <= 0 || spot.y >= 1) throw new Error('That place is not on the picture of this clip.');
  const at = clamp(sourceAt({ clip, ...entry }, moment), clip.in, clip.out);
  const found = await bridge.track(asset.id, { from: clip.in, to: clip.out, at, x: spot.x, y: spot.y, size: 0.2 });
  return { changes: keepInFrame(clip, asset, found.path, ...canvasSize(project, assets)), lost: found.lost };
}
$('keep-pick').addEventListener('click', () => startPicking(pictureEntry(), true));

$('follow-pick').addEventListener('pointerdown', async (event) => {
  const entry = picking && findEntry(picking.id);
  const keep = picking?.keep;
  const box = $('follow-pick').getBoundingClientRect();
  stopPicking();
  if (!entry || event.button) return;
  event.preventDefault();
  const moment = time;
  const place = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  if (keep) { keepSpot(entry, place, moment); return; }
  const found = await longWork(entry.clip.id, 'Following', () => followSpot(entry, place, moment));
  const now = found && findEntry(entry.clip.id);
  if (!now || now.track.locked) return;
  replaceClip(now.clip, withFollow(now, found.follow, moment));
  flash(`It follows that now.${lostNote(found.lost)}`);
});
$('tracking-cards').addEventListener('click', async (event) => {
  const kind = event.target.closest('[data-track]')?.dataset.track;
  const entry = followEntry();
  if (!entry || !kind) return;
  stopPicking();
  if (kind === 'spot') return startPicking();
  if (kind === 'none') { if (entry.clip.follow) replaceClip(entry.clip, withFollow(entry, undefined, time)); return; }
  const moment = clamp(time, entry.start, entry.end - 0.01);
  const found = await longWork(entry.clip.id, 'Tracking', () => followPart(entry, kind, moment));
  const now = found && findEntry(entry.clip.id);
  if (!now || now.track.locked) return;
  replaceClip(now.clip, withFollow(now, found.follow, moment));
  flash(`It follows the ${followParts[kind].toLowerCase()} now.${lostNote(found.lost)}`);
});
$('tracking-resize').addEventListener('change', ({ target }) => {
  const entry = followEntry();
  if (entry?.clip.follow) replaceClip(entry.clip, { follow: { ...entry.clip.follow, resize: target.checked } });
});
window.addEventListener('keydown', (event) => { if (picking && event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); stopPicking(); } }, true);

const reverseSelected = () => reworkClip((work) => ({ ...work, reverse: !work.reverse }), 'Playing backwards');

// Recorded speech goes on an audio track, at the place where the recording began.
let recordStart = 0;
const recorder = createVoiceRecorder({
  onStart() {
    recordStart = time;
    if (allEntries.length && time < total - 0.05) togglePlayback();
    status('Recording. Press the microphone or R to stop.', true);
  },
  onStop() {
    $('record').setAttribute('aria-pressed', 'false');
    pause();
    status('Ready');
  },
  async onDone(data, skip) {
    const currentGeneration = generation;
    status('Saving the recording…', true);
    const { imported: [voice], errors } = await bridge.record(data, skip);
    status('Ready');
    if (!voice) throw new Error(errors[0]);
    if (currentGeneration !== generation) return;
    if (!assets.has(voice.id)) assets.set(voice.id, voice);
    loadArt(assets.get(voice.id));
    const clip = { ...newClip(assets.get(voice.id)), start: cleanTime(recordStart) };
    const { next, track } = rowFor('audio', [clip], undefined, { ...project, items: [...new Set([...project.items, voice.id])] });
    commit(changeTrack(track.id, [...track.clips, clip], next), clip.id, recordStart);
  },
  onError: (error) => { status('Ready'); flash(message(error), true); }
});

function record() {
  if (recorder.active) { recorder.stop(); return; }
  if (!ready || atHome || importBusy) return;
  pause();
  $('record').setAttribute('aria-pressed', 'true');
  recorder.start();
}

// The recorder of the screen and the camera. What it brings lands on the timeline as ordinary clips, in one step.
const zoomPanel = createZoomPanel({ addressOf: (id) => assets.get(id).preview, onShow: (moment) => listening.scrub(moment),
  onAdd(entry, ideas, strength) {
    const now = allEntries.find(({ clip }) => clip.id === entry.clip.id);
    if (!now || !ideas.length) return;
    const { next, ids } = addZooms(project, now, ideas, strength, sceneNow(), rate());
    commit(next, ids[0], ideas[0].start, new Set(ids));
    flash(`Added ${ids.length} ${ids.length === 1 ? 'zoom' : 'zooms'}. Undo takes ${ids.length === 1 ? 'it' : 'all of them'} back.`);
  } });
function openZoomIdeas(entry) {
  const ideas = entry ? ideasIn(project, entry) : [];
  if (ideas.length) zoomPanel.open(entry, ideas);
  else flash('No part with a suggested zoom is left in this clip.');
}
// The files belong to the project that is open, so a new one is made first.
async function placeForRecording(fresh = atHome) {
  if (fresh) await projectAction('new');
  if (atHome) throw new Error('A new project could not be made. Cutroom offers the recording again at its next start.');
}
async function takeRecording({ parts, errors, points, reason }) {
  const files = Object.values(parts);
  addAssets(files);
  for (const asset of files) loadArt(assets.get(asset.id));
  let { next, id, at } = landRecording(project, assets, parts, newClip);
  const ideas = parts.screen ? zoomIdeas(points, parts.screen.duration) : [];
  if (ideas.length) next = withItemInfo(next, parts.screen.id, { spots: spotsOf(ideas) });
  commit(next, id, at);
  return { id, parts, clips: new Set(selectedClips), ideas: ideas.length, words: [reason, ...errors].filter(Boolean).join(' ') };
}
// The recording is on the timeline by now, so no answer loses it.
async function afterRecording({ id, parts, clips, ideas, words }) {
  if (await askWhatNext({ parts, words }) === 'save') {
    const [{ name }] = Object.values(parts);
    exportOnly(clips, new Set(), name.replace(/^.*?(?=\d{4}-\d\d-\d\d)/, 'Recording ').replace(/\.\w+$/, ''), 'Only the recording');
  } else if (ideas) openZoomIdeas(allEntries.find(({ clip }) => clip.id === id));
}
const recorderFailed = (error) => flash(message(error), true);
const screenRecorder = createScreenRecorder({ bridge: bridge.recorder, onDone: async (result) => { afterRecording(await takeRecording(result)).catch(recorderFailed); }, onError: recorderFailed, beforeSave: () => placeForRecording() });
const recordPanel = createRecordPanel({ bridge: bridge.recorder, recorder: screenRecorder, onError: recorderFailed });
function recordScreen() {
  if (!ready || importBusy || projectBusy || recorder.active || document.querySelector('dialog[open]')) return;
  pause();
  recordPanel.open().catch(recorderFailed);
}
// Recordings that a crash interrupted are whole until the last second or so.
async function offerRest() {
  for (const rest of await bridge.recorder.unfinished()) {
    const wish = await askAboutRest(rest);
    if (wish === 'remove') await bridge.recorder.remove(rest.id);
    if (wish !== 'rescue') continue;
    status('Saving the recording…', true);
    try {
      await placeForRecording(true);
      const { id, ideas, words } = await takeRecording(await bridge.recorder.rescue(rest.id));
      flash(words ? `${words} What was recorded until then is on the timeline.` : 'The recording is on the timeline.', Boolean(words));
      if (ideas) openZoomIdeas(allEntries.find(({ clip }) => clip.id === id));
    } catch (error) { recorderFailed(error); }
    finally { status('Ready'); }
    return;
  }
}

function setMarkers(markers) {
  const { markers: old, ...rest } = project;
  const next = cleanMarkers(markers);
  commit(next.length ? { ...rest, markers: next } : rest);
}

function toggleMarker() {
  const marks = project.markers ?? [];
  const onClip = allMarks(project).filter((mark) => mark.clip && Math.abs(mark.time - time) < 0.02);
  if (onClip.length) { commit(onClip.reduce(removeMark, project)); return; }
  const near = marks.filter((mark) => Math.abs(mark.time - time) < 0.02);
  setMarkers(near.length ? marks.filter((mark) => !near.includes(mark)) : [...marks, { time }]);
  if (!near.length && !marks.some(({ beat }) => !beat)) flash('Marker added. Double-click it to give it a name.');
}

// The small card where a marker gets its name. Leaving it keeps the name, Escape does not.
let namedMarker;
let markerColor;
const paintMarkerColors = () => paintColors($('marker-colors'), markerColor, (color) => { markerColor = color; });
function openMarker(at, { left, bottom }) {
  closeMarker();
  const mark = allMarks(project).find((item) => item.key === at);
  if (!mark) return;
  namedMarker = at;
  const card = $('marker-card');
  markerColor = mark.color;
  paintMarkerColors();
  card.hidden = false;
  card.style.left = `${clamp(left - 14, 8, innerWidth - card.offsetWidth - 8)}px`;
  card.style.top = `${Math.min(bottom + 6, innerHeight - card.offsetHeight - 8)}px`;
  $('marker-name').value = mark.name ?? '';
  $('marker-note').value = mark.note ?? '';
  $('marker-length').value = mark.length ?? '';
  $('marker-on-clip').checked = Boolean(mark.clip);
  $('marker-on-clip').disabled = !mark.clip && !clipUnder(project, mark.time);
  $('marker-name').select();
}
function closeMarker(keep = true) {
  if (namedMarker === undefined) return;
  const mark = allMarks(project).find(({ key }) => key === namedMarker);
  const seconds = Number($('marker-length').value.replace(',', '.'));
  const now = { name: $('marker-name').value.trim() || undefined, color: markerColor, note: $('marker-note').value.trim() || undefined, length: seconds >= 0.05 ? seconds : undefined };
  namedMarker = undefined;
  $('marker-card').hidden = true;
  if (!keep || !mark) return;
  const moved = $('marker-on-clip').checked !== Boolean(mark.clip);
  if (!moved && Object.entries(now).every(([key, value]) => mark[key] === value)) return;
  const next = moved ? toggleOnClip(project, { ...mark, ...now }, selectedClips) : changeMark(project, mark, now);
  commit(next, selected, time, selectedClips, selectedCaptions);
}
async function copyChapters() {
  closeMarker();
  const { list, text, problems } = chaptersOf(chapterMarks(project), total);
  if (!list.length) return flash('Give your markers names first. Each name starts a chapter.', true);
  try { await navigator.clipboard.writeText(text); } catch { return flash('The chapters could not be copied.', true); }
  flash(`${list.length} ${list.length === 1 ? 'chapter' : 'chapters'} copied. Paste them into the description on YouTube.${problems.length ? ` But: ${problems.join(' ')}` : ''}`, problems.length > 0);
}
$('marker-card').addEventListener('submit', (event) => { event.preventDefault(); closeMarker(); });
$('marker-card').addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Escape') closeMarker(false); });
$('marker-chapters').addEventListener('click', copyChapters);
$('marker-remove').addEventListener('click', () => { const mark = allMarks(project).find(({ key }) => key === namedMarker); closeMarker(false); if (mark) commit(removeMark(project, mark)); });
const markerList = createMarkerList({ project: () => project, commit: (next) => commit(next, selected, time, selectedClips, selectedCaptions), seek: (at) => seek(clamp(at, 0, total)), formatTime: trimTime, openMark: openMarker, copyChapters });

// Beats belong to the music under them, so marking them again replaces the ones in the clip's place.
async function markBeats() {
  const entry = currentEntry();
  if (!entry || cleaning) return;
  const { id, assetId } = entry.clip;
  $('mark-beats').disabled = true;
  status('Listening for the beats…', true);
  try {
    const beats = await bridge.beats(assetId);
    const now = findEntry(id);
    if (!now) return;
    const { clip, start, end } = now;
    const placed = beats.filter((beat) => beat >= clip.in && beat <= clip.out).map((beat) => ({ time: start + elapsedAt(clip, beat), beat: true }));
    if (!placed.length) { flash('No steady beat was found in this sound.', true); return; }
    setMarkers([...(project.markers ?? []).filter((mark) => !mark.beat || mark.time < start || mark.time > end), ...placed]);
    flash(`${placed.length} beats marked. Clips snap to them.`);
  } catch (error) { flash(message(error), true); }
  finally { status('Ready'); refresh(); }
}

function detachAudio() {
  const chosen = allEntries.filter(({ clip, track }) => track.kind === 'video' && selectedClips.has(clip.id));
  const list = (chosen.length ? chosen : [pictureClip()]).filter((entry) => {
    const asset = entry && assets.get(entry.clip.assetId);
    return asset?.hasAudio && !entry.track.locked && !asset.missing && !entry.clip.muted && !isFrozen(entry.clip);
  });
  if (!list.length) return flash('Select an unlocked video clip with sound.', true);
  if (allEntries.length + list.length > clipLimit) return flash('This project has reached its clip limit.', true);
  let next = project;
  const added = [];
  const pieces = new Map();
  for (const { clip, track: home, start } of list) {
    const piece = { ...soundPart(clip), id: crypto.randomUUID(), start: cleanTime(start) };
    // The sound stays with its picture until the user unlinks it.
    piece.group = clip.group ?? crypto.randomUUID();
    next = changeTrack(home.id, next.tracks.find(({ id }) => id === home.id).clips.map((item) => item.id === clip.id ? { ...item, muted: true, group: piece.group } : item), next);
    let track = next.tracks.find((lane) => lane.kind === 'audio' && !lane.locked && roomFor(lane.clips, piece));
    if (!track) ({ next, track } = addTrack(next, 'audio'));
    next = changeTrack(track.id, [...track.clips, piece], next);
    added.push(piece.id);
    pieces.set(clip.id, piece.id);
  }
  next = { ...next, tracks: next.tracks.map((track) => track.kind === 'audio' ? { ...track, clips: track.clips.map((clip) => clip.soundBlend && added.includes(clip.id) ? movedBlend(clip, pieces) : clip) } : track) };
  commit(next, added[0], time, new Set(added));
  flash(list.length === 1 ? `The sound is on its own row and moves with its picture. ${shortcutKeys.label('ungroup')} unlinks them.`
    : `The sound of ${list.length} clips is on its own row, and each moves with its picture. ${shortcutKeys.label('ungroup')} unlinks them.`);
}

// Keeps only the voice or the music of the chosen clips, or puts both on rows of their own. Several clips are done one after another.
async function separateSound(keep) {
  const chosen = chosenEntries();
  const usable = ({ clip, track }) => { const asset = assets.get(clip.assetId); return asset?.hasAudio && !asset.missing && !track.locked && !isFrozen(clip) && !(track.kind === 'video' && clip.muted) && ['video', 'audio'].includes(track.kind); };
  // A picture that is chosen together with its own sound row is not meant twice.
  const list = chosen.filter((entry) => usable(entry) && (keep !== 'all' || entry.clip.work?.only));
  if (!list.length) { flash(keep === 'all' ? 'This is the whole sound already.' : 'Select an unlocked clip with sound. When the sound of a video has its own row, select that.', true); paintSeparate(); return; }
  if (clipWork) { flash('Another clip is being worked on. Wait for it, or press Cancel at the bottom left.', true); paintSeparate(); return; }
  if (allEntries.length + list.length * 2 > clipLimit) { flash('This project has reached its clip limit.', true); return; }
  if (list.some(({ clip }) => { const { assetId } = workRange(clip); return !project.items.includes(assetId) || assets.get(assetId)?.missing; })) { flash('The original file of this clip is missing.', true); return; }
  const currentGeneration = generation;
  const ready = [];
  clipWork = { id: list[0].clip.id, label: 'Separating voice and music', part: 0 };
  paintClipWork();
  renderInspector();
  try {
    for (const [index, { clip }] of list.entries()) {
      const range = workRange(clip);
      Object.assign(clipWork, { id: clip.id, part: 0, label: `Separating voice and music${list.length > 1 ? ` ${index + 1} of ${list.length}` : ''}` });
      const parts = [];
      for (const work of separateWork(clip, keep)) {
        const { imported: [copy], errors } = work ? await bridge.work(range.assetId, range.in, range.out, work) : { imported: [], errors: [] };
        if (work && !copy) throw new Error(errors[0]);
        if (currentGeneration !== generation) return;
        if (copy && (!assets.has(copy.id) || assets.get(copy.id).missing)) assets.set(copy.id, copy);
        if (copy) loadArt(assets.get(copy.id));
        parts.push({ work, ...(copy && { copy: assets.get(copy.id) }) });
      }
      ready.push({ id: clip.id, range, work: JSON.stringify(clip.work), parts });
    }
    let next = project;
    const made = [];
    for (const { id, range, work, parts } of ready) {
      const now = findEntry(id);
      const mine = now && workRange(now.clip);
      if (!now || now.track.locked || JSON.stringify(now.clip.work) !== work || mine.assetId !== range.assetId || mine.in < range.in - 0.001 || mine.out > range.out + 0.001) continue;
      const { next: changed, ids } = withSeparated(next, id, parts, range);
      next = changed;
      made.push(...ids);
    }
    if (!made.length) { flash('The clip changed in the meantime. Please try again.', true); return; }
    commit(next, made[0], time, new Set(made));
    flash({ voice: 'Only the voice is left. The music is gone.', music: 'Only the music and sounds are left. The voice is gone.', both: 'Voice and music are on rows of their own. Mute, delete or change each one.', all: 'The whole sound is back.' }[keep]);
  } catch (error) { if (!/cancelled/i.test(message(error))) flash(message(error), true); }
  finally { clipWork = undefined; status('Ready'); paintClipWork(); renderInspector(); }
}
function paintSeparate() {
  const entry = currentEntry();
  $('separate-sound').value = entry?.clip.work?.only ?? 'all';
}

// The range is a part of the timeline that can be exported alone.
function setRange(range) {
  const { range: old, ...plain } = project;
  commit(range ? { ...plain, range } : plain);
}
function markRange(edge) {
  const range = rangeWith(cleanRange(project.range, total), { [edge]: onFrame(time, rate()) }, total);
  if (!range) return flash(edge === 'start' ? 'Put the playhead before the end of the video first.' : 'Put the playhead after the start of the video first.', true);
  setRange(range);
  flash(`Range: ${trimTime(range.start)} to ${trimTime(range.end)}. The export window offers it.`);
}
function rangeAround() {
  const range = spanOf(project, selectedClips, selectedCaptions);
  if (!range) return flash('Select something on the timeline first.', true);
  setRange(range);
  flash(`Range: ${trimTime(range.start)} to ${trimTime(range.end)}. The export window offers it.`);
}
function clearRange() {
  if (!project.range) return flash('There is no range.');
  setRange();
}

// What is switched off keeps its place and is neither seen nor heard, also in the export.
function switchSelected() {
  const { next, off, count } = switchOff(project, selectedClips, selectedCaptions);
  if (!count) return selectedClips.size || selectedCaptions.size ? blockedEdit() : flash('Select something on the timeline first.', true);
  commit(next, selected, time, selectedClips, selectedCaptions);
  flash(`${count === 1 ? off ? 'Deactivated' : 'Active again' : `${count} items ${off ? 'deactivated' : 'active again'}`}.${off ? ` ${shortcutKeys.label('off')} brings ${count === 1 ? 'it' : 'them'} back.` : ''}`);
}

function groupSelected() {
  if (selectedClips.size < 2) return flash('Select two or more clips, texts or sounds first.', true);
  commit(groupItems(project, selectedClips), selected, time, selectedClips, selectedCaptions);
  flash(`Grouped ${selectedClips.size} items. They move together. Alt+click chooses one of them.`);
}
function ungroupSelected() {
  const next = ungroupItems(project, selectedClips);
  if (JSON.stringify(next.tracks) === JSON.stringify(project.tracks)) return flash('These items are not in a group.', true);
  commit(next, selected, time, selectedClips, selectedCaptions);
  flash('Ungrouped. Each item moves on its own again.');
}

function slipBy(id, by) {
  const next = slipClip(project, assets, id, by);
  if (next) applyEdit(next, selected);
  else if (!trial) flash('Choose a video or sound that has more of its source.', true);
}
function slipSelected(frames) {
  const entry = currentEntry();
  if (!entry) return flash('Select a clip first.', true);
  slipBy(entry.clip.id, frames * clipSpeed(entry.clip) / rate());
}

// Closes the gap around a time, on one row or on the first one that has a gap there.
function closeGapAt(at, trackId) {
  if (trackId === 'all') {
    const next = closeAllGaps(project);
    if (JSON.stringify(next) === JSON.stringify(project)) return flash('There are no gaps to close.', true);
    commit(next, selected);
    seek(at);
    flash('Closed all gaps.');
    return;
  }
  const rows = trackId ? [trackId] : [currentEntry()?.track.id, targetTrack, ...project.tracks.map(({ id }) => id)];
  const row = rows.find((id) => id && gapAt(project, id, at));
  if (!row) return flash('Put the playhead in an empty space before an item.', true);
  const gap = gapAt(project, row, at);
  const next = closeGap(project, row, at);
  if (next) {
    commit(next, selected);
    seek(gap.from);
  }
  else flash('What comes after this gap belongs to the main video, so it stays.', true);
}

function selectAll(from = 0) {
  const clips = new Set(allEntries.filter(({ start, track }) => start >= from - 0.002 && !track.locked).map(({ clip }) => clip.id));
  const captions = new Set(project.captions.filter(({ start }) => start >= from - 0.002 && start < total).map(({ id }) => id));
  if (!clips.size && !captions.size) return flash('Nothing starts after the playhead.');
  pause();
  selectRegion(clips, captions);
}

const places = ['full', 'top', 'bottom', 'left', 'right', 'corner'];
const placement = (entry, place) => placePicture(place, assets.get(entry.clip.assetId), ...canvasSize(project, assets), undefined, transformAt(entry.clip, keyframeTime(entry)).angle);

function placeOf(entry) {
  if (entry.track.kind !== 'video' || ['x', 'y', 'scale', 'left', 'right', 'top', 'bottom'].some((name) => entry.clip.keys?.[name]) || !assets.get(entry.clip.assetId)?.width) return undefined;
  const { transform } = entry.clip;
  if (!transform || (transform.tall ?? 1) !== 1 || entry.clip.keys?.tall) return undefined;
  return places.find((place) => {
    const target = placement(entry, place);
    // The crop may slide along its long side and still be the same place.
    return ['x', 'y', 'scale'].every((key) => Math.abs(target[key] - transform[key]) < 0.002) &&
      Math.abs(target.left + target.right - transform.left - transform.right) < 0.002 &&
      Math.abs(target.top + target.bottom - transform.top - transform.bottom) < 0.002;
  });
}

let zoomDrag;

function placeZoomPoint({ x, y }) {
  $('zoom-point').style.left = `${x * 100}%`;
  $('zoom-point').style.top = `${y * 100}%`;
}

function addLayer(kind, preset, position) {
  clearPreviewProject();
  if (project.tracks.reduce((count, track) => count + track.clips.length, 0) >= 1500) {
    flash('This project has reached its clip limit.', true);
    return;
  }
  // A bar that shows how much is left belongs to the whole video.
  const { length = 3, whole } = layerPresets[kind][preset];
  const place = whole && total > 0 ? { start: 0, in: 0, out: total } : { start: cleanTime(position?.time ?? time), in: 0, out: length };
  const clip = { id: crypto.randomUUID(), ...place, preset, intensity: whole ? 0.4 : 1 };
  const { next, track } = rowFor(kind, [clip], position);
  if (!trial) captionPanel.close();
  commit(changeTrack(track.id, [...track.clips, clip], next), clip.id, whole ? time : clip.start);
  flash(`Added ${layerPresets[kind][preset].name}${whole ? ' over the whole video' : position ? '' : ' at the playhead'}. Drag its edges on the timeline to change when it runs.`);
}

function paintPace(value) {
  $('layer-pace').value = value;
  fillRange($('layer-pace'));
  $('layer-pace').nextElementSibling.value = `${Math.round(value)}%`;
}

function renderLayerSettings(entry) {
  const { clip, track } = entry;
  const presets = layerPresets[track.kind];
  const choice = $('layer-preset');
  choice.replaceChildren(...presetOptions(presets));
  choice.value = clip.preset;
  $('layer-intensity-row').hidden = track.kind === 'effect' && !presets[clip.preset].adjustable;
  slide($('layer-intensity'), (clip.intensity ?? 1) * 100);
  slide($('layer-opacity'), (clip.opacity ?? 1) * 100);
  $('layer-pace-row').hidden = track.kind !== 'effect' || !pacedEffects.has(clip.preset);
  paintPace((clip.pace ?? 1) * 100);
  $('layer-ink-row').hidden = !presets[clip.preset].whole;
  $('layer-edge-row').hidden = clip.preset !== 'progress';
  $('layer-ink').value = clip.ink ?? progressInk;
  $('layer-edge').value = clip.edge ?? 'top';
  $('layer-settings').disabled = track.locked;
  const zoom = clip.preset === 'zoom' && track.kind === 'effect' ? layerZoom(clip) : null;
  $('zoom-fields').hidden = !zoom;
  if (zoom) for (const field of $('zoom-fields').querySelectorAll('[data-zoom]')) {
    const value = zoom[field.dataset.zoom];
    field.value = field.dataset.percent === undefined ? Number(value.toFixed(3)) : Math.round(value * 1000) / 10;
  }
}

function canvasAspect() {
  const [width, height] = canvasSize(project, assets);
  return width / height;
}

// A caption that joins others on screen gets a place of its own, so both can be read.
const apartFrom = (cue, captions) => clearCaption(cue, captions, projectCaptionAppearance(project), canvasAspect());

function openCaptionTool(id) {
  const selection = captionPanel.selection;
  if (id !== 'manual') {
    captionPanel.open(selection);
    $(id === 'appearance' ? 'caption-appearance-mode' : 'caption-text-mode').click();
    if (id === 'auto') $('caption-language').focus();
    if (id === 'load-srt') $('caption-import').click();
    if (id === 'srt') {
      if ($('caption-srt').disabled) flash('There are no captions ready to save.');
      else $('caption-srt').click();
    }
    return;
  }
  const start = cleanTime(time);
  // Fill a gap between captions when there is one, and go on top of the others when there is not.
  const next = project.captions.find((cue) => cue.start > start);
  const free = next && next.start - start >= 0.5 && !project.captions.some((cue) => cue.start <= start && cue.end > start);
  const end = Math.min(start + 2, free ? next.start : total, total);
  if (captionPanel.busy || project.captions.length >= 20000 || end - start < 0.1) {
    flash(captionPanel.busy ? 'Wait for caption generation to finish.' : project.captions.length >= 20000
      ? 'This project has reached its caption limit.' : 'Move the playhead away from the end of the video first.', true);
    return;
  }
  const cue = apartFrom({ id: crypto.randomUUID(), start, end, text: 'New caption' }, project.captions);
  const captions = [...project.captions, cue].sort((a, b) => a.start - b.start);
  commit({ ...project, captions }, null, start, new Set(), new Set([cue.id]));
  captionPanel.open(cue.id);
  $('caption-text-mode').click();
  $('caption-text').focus();
  $('caption-text').select();
}

function trackAction(id, action) {
  const track = project.tracks.find((lane) => lane.id === id);
  if (!track) return;
  if (action === 'solo') return listening.toggle(id);
  if (action === 'remove') {
    if (!track.locked && !track.clips.length && id !== mainTrackId)
      commit({ ...project, tracks: project.tracks.filter((lane) => lane.id !== id) });
  } else if (action === 'up' || action === 'down') {
    const tracks = project.tracks.slice();
    const from = tracks.indexOf(track);
    const to = from + (action === 'up' ? -1 : 1);
    if (!tracks[to]) return;
    [tracks[from], tracks[to]] = [tracks[to], tracks[from]];
    commit({ ...project, tracks });
  } else if (['locked', 'hidden', 'muted'].includes(action)) {
    commit({ ...project, tracks: project.tracks.map((lane) => lane === track ? { ...lane, [action]: !lane[action] } : lane) });
  }
}

function moveTrack(id, row) {
  const from = project.tracks.findIndex((track) => track.id === id);
  const to = row > from ? row - 1 : row;
  if (from < 0 || to === from) return;
  const tracks = project.tracks.toSpliced(from, 1);
  tracks.splice(to, 0, project.tracks[from]);
  commit({ ...project, tracks });
}

function aimTrack(id) {
  targetTrack = id === targetTrack ? null : id;
  timeline.render(state());
}

// The menu of a row: its name, its color, its height, and a copy of it.
let menuRow;
function trackMenu(id, x, y) {
  if (navigating) return;
  menuRow = id;
  const track = project.tracks.find((one) => one.id === id);
  const sizes = (all) => Object.entries(rowSizes).map(([size, name]) => ({ id: `rows:${all}=${size}`, name, ...(all === 'size' && (track.size ?? 'usual') === size && { checked: true }) }));
  clipMenu.open({ x, y, sections: [[{ id: 'rows:rename', name: 'Rename' }, { id: 'rows:color', name: 'Color', items: [Object.keys(markColors).map((color) => ({ id: `rows:color=${color}`, name: colorName(color), ...(track.color === color && { checked: true }) })), [{ id: 'rows:color=', name: 'No color' }]] },
    { id: 'rows:height', name: 'Height', items: [sizes('size')] }, { id: 'rows:heights', name: 'Height of all rows', items: [sizes('sizes')] }], [{ id: 'rows:copy', name: 'Duplicate with its clips', why: track.clips.length ? '' : 'It is empty.' }]] });
}
function runRow(choice) {
  const [name, value] = choice.split('=');
  const keep = (next) => commit(next, selected, time, selectedClips, selectedCaptions);
  if (name === 'rename') renameRow(menuRow);
  else if (name === 'color') keep(changeRows(project, menuRow, { color: value || undefined }));
  else if (name === 'size' || name === 'sizes') keep(changeRows(project, name === 'size' ? menuRow : undefined, { size: value }));
  else if (name === 'copy') {
    const { next, clips } = duplicateRow(project, menuRow);
    if (next.tracks.reduce((sum, { clips: list }) => sum + list.length, 0) > clipLimit) flash('This project has reached its clip limit.', true); else commit(next, [...clips][0], time, clips);
  }
}
function renameRow(id) {
  const track = project.tracks.find((one) => one.id === id);
  const place = document.querySelector(`.media-track[data-track="${CSS.escape(id)}"] .track-name`);
  if (!track || !place || navigating) return;
  const field = Object.assign(document.createElement('input'), { className: 'track-rename', value: track.name, maxLength: 60, dir: 'auto' });
  field.setAttribute('aria-label', 'Name of the row');
  let done = false;
  const finish = (keep) => {
    if (done) return;
    done = true;
    if (field.isConnected) field.replaceWith(place);
    if (keep) commit(changeRows(project, id, { name: field.value }), selected, time, selectedClips, selectedCaptions);
  };
  for (const type of ['pointerdown', 'dblclick', 'click']) field.addEventListener(type, (event) => event.stopPropagation());
  field.addEventListener('blur', () => finish(true));
  field.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Enter') finish(true); if (event.key === 'Escape') finish(false); });
  place.replaceWith(field);
  field.focus();
  field.select();
}

// Asks what the new row is for.
function rowMenu({ x, y, row }) {
  if (navigating) return;
  const menu = $('row-menu');
  menu.dataset.row = row;
  menu.hidden = false;
  menu.style.left = `${Math.min(x, innerWidth - menu.offsetWidth - 8)}px`;
  menu.style.top = `${Math.min(y, innerHeight - menu.offsetHeight - 8)}px`;
  menu.querySelector('button').focus();
}

$('row-menu').addEventListener('click', (event) => {
  const kind = event.target.closest('[data-kind]')?.dataset.kind;
  if (!kind) return;
  $('row-menu').hidden = true;
  const { next, track } = addTrack(project, kind, Number($('row-menu').dataset.row));
  targetTrack = track.id;
  commit(next);
});
$('row-menu').addEventListener('keydown', (event) => {
  const items = [...$('row-menu').querySelectorAll('button')];
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
  if (step) items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
  if (event.key === 'Escape') $('row-menu').hidden = true;
  if (step || event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); }
});
document.addEventListener('pointerdown', (event) => { if (!event.target.closest('#row-menu')) $('row-menu').hidden = true; }, true);

function insertSources(sources, items, position, parts) {
  const groups = { video: [], audio: [] };
  for (const asset of sources) groups[rowKind(asset, parts)].push(sourceClip(asset, parts));
  let next = { ...project, items };
  let first;
  let at = time;
  for (const [kind, clips] of Object.entries(groups)) {
    if (!clips.length) continue;
    const requested = next.tracks.find((track) => track.id === position?.track && track.kind === kind);
    const aimed = position?.row !== undefined || !position?.track && next.tracks.some((track) => track.id === targetTrack && track.kind === kind);
    const startTime = cleanTime(position?.time ?? time);
    // Without a drop position: at the end of the main video a new one continues it, anywhere else it goes on top.
    // With the main row chosen it goes between the main clips, at the cut nearest to the playhead.
    const atEnd = startTime === cleanTime(entries.at(-1)?.end ?? 0);
    const intoMain = !position && targetTrack === mainTrackId;
    const cutIndex = intoMain ? entries.filter(({ start, end }) => (start + end) / 2 <= startTime).length : entries.length;
    let track = requested ?? (kind === 'video' && (intoMain || !aimed && (position || atEnd)) ? mainTrack() : undefined);
    if (track?.locked) { blockedEdit(track); return commit({ ...project, items }); }
    const length = clips.reduce((sum, clip) => sum + clipLength(clip), 0);
    if (track?.id === mainTrackId) {
      const index = clamp(position?.index ?? cutIndex, 0, track.clips.length);
      const boundary = entries[index]?.start ?? entries.at(-1)?.end ?? 0;
      next = changeTrack(track.id, [...track.clips.slice(0, index), ...clips, ...track.clips.slice(index)], next);
      next = adjustRipple(next, boundary, length);
      if (!next) { blockedEdit(); return commit({ ...project, items }); }
      first ??= clips[0];
      at = boundary;
    } else {
      let start = startTime;
      for (const clip of clips) { clip.start = start; start = cleanTime(start + clipLength(clip)); }
      ({ next, track } = rowFor(kind, clips, requested || position?.row !== undefined ? position : undefined, next));
      next = changeTrack(track.id, [...track.clips, ...clips], next);
      if (!first) { first = clips[0]; at = first.start; }
    }
  }
  commit(next, first?.id ?? selected, at);
}

function add(ids, position) {
  const known = new Set(project.items);
  const sources = [...new Set(Array.isArray(ids) ? ids : [ids])]
    .filter((id) => known.has(id)).map((id) => assets.get(id)).filter((asset) => asset && !asset.missing);
  if (sources.length) insertSources(sources, project.items, position);
  // From here on Delete means the new clip again.
  selectedSources.clear();
  paintMediaSelection();
}

// Chooses an item with everything in its group, or with `alone` only the item itself.
function select(id, toggle = false, alone = false) {
  const entry = findEntry(id);
  if (!entry) return;
  const group = new Set(toggle ? selectedClips : []);
  const chosen = alone ? new Set([id]) : withGroups(project, new Set([id]));
  const remove = group.has(id);
  for (const item of chosen) if (remove) group.delete(item); else group.add(item);
  selectedClips = group;
  if (!toggle) {
    selectedCaptions = new Set();
    captionPanel.clearSelection();
  }
  selected = group.has(id) ? id : [...group].at(-1) ?? null;
  chosenKey = null;
  // The settings of the item take the place of the captions.
  if (captionPanel.opened) captionPanel.close();
  pause();
  renderInspector();
  paintSelection();
  timeline.render(state());
  paintTime(false);
}

function paintSelection() {
  const count = selectedClips.size + selectedCaptions.size;
  $('delete').disabled = !count || allEntries.some(({ clip, track }) => selectedClips.has(clip.id) && track.locked);
  const summary = count > 1 ? `${count} selected` : `${allEntries.length} ${allEntries.length === 1 ? 'clip' : 'clips'}`;
  $('edit-summary').textContent = `${summary}  ·  ${total.toFixed(2)} s`;
}

function selectRegion(clips, captions) {
  selectedClips = withGroups(project, clips);
  selectedCaptions = captions;
  if (!clips.has(selected)) selected = [...clips][0] ?? null;
  captionPanel.clearSelection();
  if (clips.size && captionPanel.opened) captionPanel.close();
  renderInspector();
  paintSelection();
  timeline.render(state());
  paintTime(false);
}

function openTimelineCaption(id, toggle) {
  if (toggle) {
    const captions = new Set(selectedCaptions);
    if (captionPanel.opened && captionPanel.selection) captions.add(captionPanel.selection);
    if (captions.has(id)) captions.delete(id);
    else captions.add(id);
    selectRegion(selectedClips, captions);
  } else {
    pause();
    selectRegion(new Set(), new Set([id]));
    captionPanel.open(id);
    paintSplit();
  }
}

function moveClip(id, position) {
  if (selectedClips.has(id) || selectedCaptions.has(id)) {
    if (selectedClips.size + selectedCaptions.size > 1) {
      const next = moveTogether(project, selectedClips, selectedCaptions, id, position);
      if (next) commit(next, selected, time, selectedClips, selectedCaptions); else applyEdit(null);
      return;
    }
  }
  const entry = findEntry(id);
  if (!entry || entry.track.locked) return;
  const { track: origin, clip } = entry;
  if (position.row !== undefined) return moveToNewRow(entry, position);
  const target = project.tracks.find((track) => track.id === position.track);
  if (!target || target.kind !== origin.kind || target.locked) { blockedEdit(target); return; }
  const length = clipLength(clip);
  const same = target.id === origin.id;
  let next = changeTrack(origin.id, origin.clips.filter((item) => item.id !== id));
  if (!same && origin.id === mainTrackId) next = adjustRipple(next, entry.end, -length);
  if (!next) return applyEdit(null);
  const destination = next.tracks.find((track) => track.id === target.id);
  const clips = destination.clips.slice();
  if (target.id === mainTrackId) {
    const from = same ? origin.clips.indexOf(clip) : -1;
    const index = clamp(position.index - (from >= 0 && position.index > from ? 1 : 0), 0, clips.length);
    const boundary = sequence(clips)[index]?.start ?? clips.reduce((end, item) => end + clipLength(item), 0);
    const { start, ...untimed } = clip;
    clips.splice(index, 0, untimed);
    next = changeTrack(target.id, clips, next);
    if (!same) next = adjustRipple(next, boundary, length);
    applyEdit(next, id);
  } else {
    const moved = { ...clip, start: cleanTime(Math.max(0, position.time)) };
    if (!roomFor(clips, moved)) return applyEdit(null);
    applyEdit(tidyRow(changeTrack(target.id, [...clips, moved], next), origin.id), id);
  }
}

// A row that a move left empty goes away, except the main one and the last one for sound.
function moveToNewRow({ clip, track: origin, end }, { row, time: at }) {
  const moved = { ...clip, start: cleanTime(Math.max(0, at)) };
  const from = project.tracks.indexOf(origin);
  if (origin.id !== mainTrackId && origin.clips.length === 1) {
    // The only clip of a row takes its row along.
    const tracks = project.tracks.toSpliced(from, 1);
    tracks.splice(row > from ? row - 1 : row, 0, { ...origin, clips: [moved] });
    return applyEdit({ ...project, tracks }, clip.id);
  }
  let next = changeTrack(origin.id, origin.clips.filter((item) => item.id !== clip.id));
  if (origin.id === mainTrackId) next = adjustRipple(next, end, -clipLength(clip));
  if (!next) return applyEdit(null);
  const added = addTrack(next, origin.kind, row);
  applyEdit(changeTrack(added.track.id, [moved], added.next), clip.id);
}

function moveOne(direction) {
  const index = entries.findIndex(({ clip }) => clip.id === selected);
  if (index < 0 || index + direction < 0 || index + direction >= entries.length) return;
  moveClip(selected, { track: mainTrackId, index: index + (direction > 0 ? 2 : -1) });
}

function removeClip() {
  const keyed = keyEntry();
  if (keyed) return removeKey(keyed);
  if (!selectedClips.size && !selectedCaptions.size) return;
  const chosen = allEntries.filter(({ clip }) => selectedClips.has(clip.id));
  if (chosen.some(({ track }) => track.locked)) return blockedEdit();
  const changes = chosen.filter(({ track }) => track.id === mainTrackId)
    .map(({ start, end }) => ({ boundary: end, delta: start - end }));
  const tracks = project.tracks.map((track) => track.clips.some(({ id }) => selectedClips.has(id))
    ? { ...track, clips: track.clips.filter(({ id }) => !selectedClips.has(id)) } : track);
  const captions = project.captions.filter(({ id }) => !selectedCaptions.has(id));
  const next = adjustRipples({ ...project, tracks, captions }, changes);
  if (!next) return blockedEdit();
  commit(next, null, time, new Set(), new Set());
}

function copySelection() {
  const chosen = allEntries.filter(({ clip }) => selectedClips.has(clip.id));
  const captions = project.captions.filter(({ id }) => selectedCaptions.has(id));
  const items = [...chosen, ...captions];
  if (!items.length) return;
  const main = chosen.filter(({ track }) => track.id === mainTrackId);
  const anchor = main[0]?.start ?? Math.min(...items.map(({ start }) => start));
  const end = Math.max(...items.map(({ end }) => end));
  return { chosen, captions, main, anchor, end, compounds: project.compounds, transitions: project.transitions.filter(({ from, to }) => selectedClips.has(from) && selectedClips.has(to)) };
}

// Files that were copied in the Explorer after the last clips count as the newer copy.
let copiedOutside = false;
let copiedFile = '';
async function lookOutside() {
  const file = await bridge.copiedFile().catch(() => '');
  if (file !== copiedFile) copiedOutside = Boolean(file);
  copiedFile = file;
}
window.addEventListener('focus', lookOutside);
lookOutside();
document.addEventListener('paste', (event) => {
  if (!event.clipboardData?.files.length || event.target.matches?.(typingField) || atHome || !ready) return;
  event.preventDefault();
  importFiles(Array.from(event.clipboardData.files));
});
function pasteHere() {
  if (copiedOutside) bridge.pasteFiles();
  else pasteClips();
}
function copyClips() {
  const keyed = keyEntry();
  if (keyed) return copyKey(keyed);
  copiedKeys = undefined;
  const copy = copySelection();
  if (!copy) return;
  clipboard = copy;
  copiedOutside = false;
  const count = copy.chosen.length + copy.captions.length;
  flash(`Copied ${count} ${count === 1 ? 'item' : 'items'}.`);
}

// The look of a clip without its place, its length and its source.
let copiedLook;
const lookKeys = { title: ['appearance'], layer: ['intensity', 'opacity', 'pace', 'mask', 'masks', 'zoom', 'color', 'grade'], sound: ['volume', 'fadeIn', 'fadeOut', 'voice', 'voiceEffect', 'tone', 'level'], picture: ['color', 'grade', 'transform', 'mask', 'masks', 'blend', 'key', 'outline', 'corners', 'space', 'card', 'device', 'motionIn', 'motionOut', 'motionLoop', 'motionBlur'] };
const partKeys = { place: ['transform'], color: ['color', 'grade'], mask: ['mask', 'masks', 'blend', 'key', 'outline'], screen: ['corners', 'space', 'card', 'device'], movement: ['motionIn', 'motionOut', 'motionLoop', 'motionBlur'], sound: lookKeys.sound };
const lookKind = (kind) => isLayerKind(kind) ? 'layer' : kind;
const looksOf = (kind) => kind === 'video' ? [...lookKeys.picture, ...lookKeys.sound] : kind === 'audio' ? lookKeys.sound : lookKeys[lookKind(kind)];

function copyLook() {
  const entry = currentEntry();
  if (!entry) return flash('Select a clip to copy its attributes.', true);
  const { track } = entry;
  // A look that moves is copied as it is at the playhead.
  const clip = clipAt(entry.clip, keyframeTime(entry));
  copiedLook = { kind: lookKind(track.kind), preset: clip.preset, values: Object.fromEntries(looksOf(track.kind).map((key) => [key, structuredClone(clip[key])])) };
  flash(`Copied the attributes. Select other clips and press ${shortcutKeys.label('paste-look')}.`);
}

// Whether what was copied fits an item: the same kind, or the sound of a video and a sound.
const lookFits = (track, clip) => {
  const { kind, preset } = copiedLook;
  const wanted = lookKind(track.kind);
  return kind === wanted ? kind !== 'layer' || preset === clip.preset : ['video', 'audio'].includes(kind) && ['video', 'audio'].includes(wanted);
};
function pasteLook(part) {
  if (!copiedLook) return flash(`Copy the attributes of a clip first, with ${shortcutKeys.label('copy-look')}.`, true);
  const { values } = copiedLook;
  let count = 0;
  const tracks = project.tracks.map((track) => {
    if (track.locked) return track;
    return { ...track, clips: track.clips.map((clip) => {
      if (!selectedClips.has(clip.id) || !lookFits(track, clip)) return clip;
      const audible = assets.get(clip.assetId)?.hasAudio;
      const keys = looksOf(track.kind).filter((key) => key in values && (audible || !lookKeys.sound.includes(key)) && (!part || partKeys[part].includes(key)));
      if (!keys.length) return clip;
      const gone = keys.flatMap((key) => key === 'transform' ? Object.keys(animatedProperties) : key === 'appearance' ? ['scale', 'angle', 'opacity', 'x', 'y'] : [key]);
      const next = { ...stillKeys(clip, gone), ...structuredClone(Object.fromEntries(keys.map((key) => [key, values[key]]))) };
      if (next.fadeIn || next.fadeOut) Object.assign(next, clipFades(next));
      count++;
      return next;
    }) };
  });
  if (!count) return flash('Select clips of the same kind to paste these attributes.', true);
  commit({ ...project, tracks });
  flash(`Pasted ${part ? `“${lookParts[part]}”` : 'the attributes'} on ${count} ${count === 1 ? 'item' : 'items'}.`);
}

function pasteClips(copy = clipboard, duplicate = false) {
  if (copiedKeys && !duplicate && copy === clipboard) return pasteKey();
  if (!copy) return;
  if (allEntries.length + copy.chosen.length > 1500) return flash('This project has reached its clip limit.', true);
  if (project.captions.length + copy.captions.length > 20000) return flash('This project has reached its caption limit.', true);
  let at = duplicate ? copy.end : time;
  let next = copy.items ? { ...project, items: [...new Set([...project.items, ...copy.items])] } : project;
  if (next.items.length > 500) return flash('This project has reached its limit of 500 files.', true);
  const ids = new Map(copy.chosen.map(({ clip }) => [clip.id, crypto.randomUUID()]));
  // Copies are a group of their own.
  const copied = new Map(copy.chosen.filter(({ clip }) => clip.group).map(({ clip }) => [clip.group, crypto.randomUUID()]));
  const clone = (clip) => ({ ...clip, id: ids.get(clip.id), ...(clip.group && { group: copied.get(clip.group) }) });
  if (copy.main.length) {
    const track = mainTrack();
    if (track.locked) return blockedEdit(track);
    const cuts = [0, ...entries.map(({ end }) => end)];
    const index = duplicate ? entries.findIndex(({ clip }) => clip.id === copy.main.at(-1).clip.id) + 1
      : cuts.reduce((best, cut, i) => Math.abs(cut - at) <= Math.abs(cuts[best] - at) ? i : best, 0);
    at = cuts[index];
    const inserted = copy.main.map(({ clip }) => clone(clip));
    const clips = [...track.clips.slice(0, index), ...inserted, ...track.clips.slice(index)];
    next = adjustRipple(changeTrack(track.id, clips, next), at, inserted.reduce((sum, clip) => sum + clipLength(clip), 0));
    if (!next) return blockedEdit();
  }
  const groups = new Map();
  for (const { track, clip, start } of copy.chosen) {
    if (track.id === mainTrackId) continue;
    if (!groups.has(track.id)) groups.set(track.id, { kind: track.kind, clips: [] });
    groups.get(track.id).clips.push({ ...clone(clip), start: cleanTime(at + start - copy.anchor) });
  }
  // Use the original track when it has room, otherwise another free one of the same kind or a new one.
  for (const [source, { kind, clips }] of groups) {
    const fits = (lane) => lane && lane.id !== mainTrackId && lane.kind === kind && !lane.locked &&
      clips.every((clip) => roomFor(lane.clips, clip));
    let lane = next.tracks.find((track) => track.id === source);
    if (!fits(lane)) lane = next.tracks.find((track) => !track.hidden && fits(track));
    if (!lane) ({ next, track: lane } = addTrack(next, kind));
    next = changeTrack(lane.id, [...lane.clips, ...clips], next);
  }
  const addedCaptions = new Set();
  if (copy.captions.length) {
    const duration = evaluate(next).duration;
    const shift = at - copy.anchor;
    const captions = copy.captions.map((cue) => apartFrom({ ...cue, id: crypto.randomUUID(),
      start: cleanTime(cue.start + shift), end: cleanTime(cue.end + shift) }, next.captions));
    if (captions.some(({ start, end }) => start < 0 || end > duration + 0.000001))
      return flash('Paste the selection where all captions fit on the timeline.', true);
    for (const { id } of captions) addedCaptions.add(id);
    next = { ...next, captions: [...next.captions, ...captions].sort((a, b) => a.start - b.start) };
  }
  const added = new Set(ids.values());
  next = withCompounds(next, copy.chosen.map(({ clip }) => clip), copy.compounds);
  next = { ...next, tracks: next.tracks.map((track) => ({ ...track, clips: track.clips.map((clip) => clip.soundBlend && added.has(clip.id) ? movedBlend(clip, ids) : clip) })) };
  const transitions = [...next.transitions, ...copy.transitions.map((edit) => ({ ...edit, from: ids.get(edit.from), to: ids.get(edit.to) }))];
  commit({ ...next, transitions }, [...added][0] ?? null, at, added, addedCaptions);
}

function cutClips() {
  const copy = copySelection();
  if (!copy || copy.chosen.some(({ track }) => track.locked)) return copy && blockedEdit();
  clipboard = copy;
  removeClip();
}

function duplicateClips() {
  const copy = copySelection();
  if (copy) pasteClips(copy, true);
}

// Right-click on the timeline: acts on what was clicked, or pastes where an empty spot was clicked.
let clickedGap;
const clipMenu = createClipMenu({ keyOf: (command) => shortcutKeys.key(command), run: runMenu });
function editMenu({ x, y, clip, caption, position, track, free }) {
  if (navigating) return;
  if (clip && !selectedClips.has(clip)) select(clip);
  else if (clip && selected !== clip) { selected = clip; renderInspector(); paintPictureControls(); }
  else if (caption && !selectedCaptions.has(caption)) openTimelineCaption(caption, false);
  else if (!clip && !caption) { selectRegion(new Set(), new Set()); seek(position); }
  clickedGap = !clip && !caption && track && gapAt(project, track, free) ? { at: free, track } : undefined;
  const log = findEntry(clip)?.clip.grade?.log;
  clipMenu.open({ x, y, facts: menuFacts(clip, caption), restore: [[{ id: 'none', name: 'None', checked: !log }], Object.entries(logs).map(([id, name]) => ({ id, name, checked: log === id }))], layouts: layoutMenu() });
}

// The first layouts for as many pictures as are selected, and the way to all of them.
function layoutMenu() {
  const { pictures } = picturesFor(project, assets, selectedClips, time);
  const list = pictures.length > 1 ? sortedLayouts(...canvasSize(project, assets), pictures.length).slice(0, 12) : [];
  return [list.map(([id, { name }]) => ({ id, name })), [...pictures.length > 1 ? [{ id: 'next', name: 'Next place for every picture' }] : [], { id: 'all', name: 'All layouts…' }]];
}

const chosenEntries = () => allEntries.filter(({ clip }) => selectedClips.has(clip.id));
// What the menu needs to know about the clicked item and about everything that is selected.
function menuFacts(clipId, captionId) {
  const chosen = chosenEntries();
  const captions = project.captions.filter(({ id }) => selectedCaptions.has(id));
  const facts = { count: selectedClips.size + captions.length, clipboard: Boolean(clipboard), range: Boolean(cleanRange(project.range, total)), gap: Boolean(clickedGap), speedLines,
    off: chosen.length + captions.length > 0 && chosen.every(({ clip }) => clip.off) && captions.every((cue) => cue.off) };
  const cue = captionId && project.captions.find(({ id }) => id === captionId);
  if (cue) return { ...facts, kind: 'caption', inside: Boolean(splitPieces(cue)), spoken: true };
  const entry = findEntry(clipId);
  if (!entry) return { ...facts, kind: 'gap' };
  const { clip, track } = entry;
  const asset = assets.get(clip.assetId);
  const frozen = isFrozen(clip);
  const there = chosen.filter((item) => { const source = assets.get(item.clip.assetId); return source && !source.missing && !isFrozen(item.clip); });
  const files = (list) => new Set(list.map((item) => item.clip.assetId)).size;
  return { ...facts, kind: track.kind === 'audio' ? 'audio' : track.kind === 'video' && !asset?.id.startsWith('shape-') ? 'video' : 'item',
    media: Boolean(asset), missing: Boolean(asset?.missing), frozen, video: asset?.kind === 'video' && !frozen, runs: asset ? asset.kind !== 'image' && !frozen : false,
    sound: Boolean(asset?.hasAudio), muted: Boolean(clip.muted), separated: Boolean(clip.work?.only), talks: !asset?.id.startsWith('sound-'), file: Boolean(asset?.own),
    zooms: hasIdeas(project, entry), onMain: track.id === mainTrackId, compound: Boolean(compoundOf(project, clip.assetId)), cameras: Boolean(clip.cams), locked: Boolean(track.locked), inside: availableSplit(entry), shots: cutMenu.offers('shots', clipId),
    joins: allEntries.some((other) => other.track === track && other !== entry && (goesOn(entry, other) || goesOn(other, entry))),
    look: copiedLook && { fits: lookFits(track, clip), parts: Object.keys(partKeys).filter((part) => partKeys[part].some((key) => copiedLook.values[key] !== undefined)) },
    recordings: files(there.filter((item) => assets.get(item.clip.assetId).hasAudio)), pictures: files(there.filter((item) => item.track.kind === 'video' && assets.get(item.clip.assetId).kind === 'video')),
    others: allEntries.some((other) => other.track.kind === 'video' && other.clip.id !== clipId && !assets.get(other.clip.assetId)?.missing && !other.clip.assetId.startsWith('shape-')),
    grouped: chosen.some((item) => item.clip.group), spoken: track.kind === 'title' && !stickerEntry(entry) };
}

// Changes every chosen picture at once. Locked rows stay as they are.
function changePictures(change) {
  const chosen = chosenEntries().filter(({ track }) => track.kind === 'video' && !track.locked);
  if (!chosen.length) return blockedEdit();
  const made = new Map(chosen.map((entry) => [entry.clip.id, change(entry)]));
  commit({ ...project, tracks: project.tracks.map((track) => track.clips.some(({ id }) => made.has(id)) ? { ...track, clips: track.clips.map((clip) => made.get(clip.id) ?? clip) } : track) });
}
const mirrored = ({ clip }) => ({ ...clip, transform: { ...defaultTransform, ...clip.transform, flipX: !clip.transform?.flipX } });
function quarterTurn({ clip }) {
  const { angle } = clip.keys ?? {};
  const most = Math.max(...(angle?.map(({ value }) => value) ?? [clip.transform?.angle ?? 0]));
  const by = most + 90 > 180 ? -270 : 90;
  return angle ? { ...clip, keys: { ...clip.keys, angle: angle.map((key) => ({ ...key, value: Math.max(-360, key.value + by) })) } }
    : { ...clip, transform: { ...defaultTransform, ...clip.transform, angle: most + by } };
}
function filling(entry) {
  const { angle, opacity, flipX, flipY } = { ...defaultTransform, ...entry.clip.transform };
  return { ...keysWithout(entry.clip, ['x', 'y', 'scale', 'tall', 'left', 'right', 'top', 'bottom']), transform: { ...placement(entry, 'full'), angle, opacity, flipX, flipY } };
}

// Opens the settings of the selected clip where something can be changed, and points at it for a moment.
function showSetting(tab, part, place) {
  const entry = currentEntry();
  if (!entry) return;
  if (captionPanel.opened) captionPanel.close();
  chosenTabs[entry.track.kind] = tab;
  if (part) chosenParts[`${entry.track.kind} ${tab}`] = part;
  renderInspector();
  paintPictureControls();
  const target = typeof place === 'string' ? $('inspector-content').querySelector(place) : place;
  if (target) pointAt(target);
}
function setCropMode(enabled) {
  pictureControls.setCrop(enabled);
  $('crop').setAttribute('aria-pressed', String(enabled));
}
function openCrop() {
  showSetting('Video', 'Basic', '[data-fold=frame]');
  setCropMode(true);
}
// Grows once and gets a lime border for a moment. Small things grow more, so that they are seen as well.
function pulse(shown) {
  shown.classList.remove('pointed');
  void shown.offsetWidth;
  shown.style.setProperty('--grow', Math.min(1.4, 1 + 14 / Math.max(1, shown.offsetWidth)));
  shown.classList.add('pointed');
  setTimeout(() => shown.classList.remove('pointed'), 1800);
}
// Where something that was chosen in the search lives: its button, its card in the library or its tab.
function homeOf({ id, kind, action, item }) {
  const named = (name, value) => document.querySelector(`[data-${name}="${CSS.escape(value)}"]`);
  if (item) {
    const [type, key] = item;
    if (type === 'backgrounds') return $('canvas-button');
    const tab = !atHome && named('library', { sounds: 'audio', emoji: 'stickers', looks: 'captions', texts: 'text' }[type] ?? type);
    if (!tab) return undefined;
    editingLibrary.select(tab.dataset.library);
    const card = () => type === 'looks' ? $('caption-looks').querySelector(`[value="${CSS.escape(key)}"]`)
      : type === 'stickers' ? named('sticker', id.slice('stickers:'.length)) : named('card', `${type}:${key}`);
    if (type === 'sounds') for (const part of key.startsWith('mine-') ? ['mine', 'halal'] : ['all']) if (!card()) editingLibrary.showAudio(part);
    return card() ?? tab;
  }
  const [place, name, part] = id.split(':');
  if (place === 'tab') return [...$('inspector-content').querySelectorAll('.segments:not(.motion-parts) [aria-selected=true]')].find((one) => part && one.checkVisibility()) ?? $('inspector-tabs').querySelector('[aria-selected=true]');
  if (place === 'library') return named('library', name);
  if (place === 'audio') return $('audio-nav').querySelector(`[data-part="${CSS.escape(name)}"]`);
  if (place === 'window') return $(name);
  if (place === 'project') return named('project', name);
  return ['command', 'menu'].includes(kind) ? $(action) ?? named('command', action) : undefined;
}
function pointOut(entry) {
  if (document.querySelector('dialog[open]')) return;
  let home = homeOf(entry);
  // What is in a closed menu is behind the button of that menu.
  const menu = home?.closest('.popup');
  if (menu && !home.checkVisibility()) home = document.querySelector(`[aria-controls="${menu.id}"]`);
  // Tools without a button are in the right-click menu of the clip.
  if (!home?.checkVisibility() && entry.inMenu) {
    home = $('timeline').querySelector('.timeline-clip.selected');
    if (home && $('toast').hidden) flash(`You also find this with a right-click on the clip${entry.kind === 'menu' && entry.around.length ? `, under ${entry.where}` : ''}.`);
  }
  if (!home?.checkVisibility()) return;
  const card = home.closest('.look-card, .sound-card, .sticker-card');
  (card ?? home).scrollIntoView({ block: card ? 'center' : 'nearest', inline: 'nearest' });
  pulse(card ?? home);
}
function pointAt(target) {
  for (let fold = target.closest('details'); fold; fold = fold.parentElement.closest('details')) fold.open = true;
  const shown = target.closest('label') ?? target;
  shown.scrollIntoView({ block: 'center' });
  pulse(shown);
  (target.matches('input,select,button') ? target : target.querySelector('input:not(:disabled),select:not(:disabled),button:not(:disabled)'))?.focus({ preventScroll: true });
}
const toolPlaces = { cutout: ['Video', 'Remove BG', '#person-cut'], retouch: ['Video', 'Retouch', '#face-touches'], hide: ['Video', 'Retouch', '#face-cover'], follow: ['Tracking', undefined, '#tracking-cards'],
  keep: ['Video', 'Basic', '#keep-person'], improve: ['Video', 'Basic', '[data-fold=improve-settings]'], match: ['Adjust', undefined, '#match-choice'], smooth: ['Speed', undefined, '#smooth-slow'] };

// What is selected, in words for the AI: names and places on the timeline.
function chosenInWords() {
  const named = ({ clip, track, start, end }) => {
    const name = track.kind === 'title' ? titleName(clip).replaceAll('\n', ' ') : assets.get(clip.assetId)?.name ?? layerPresets[track.kind]?.[clip.preset]?.name ?? 'the item';
    return `“${name.slice(0, 60)}” (${trimTime(start)} to ${trimTime(end)})`;
  };
  const list = chosenEntries().sort((a, b) => a.start - b.start);
  return `${list.slice(0, 5).map(named).join(', ')}${list.length > 5 ? ` and the ${list.length - 5} other selected items up to ${trimTime(Math.max(...list.map(({ end }) => end)))}` : ''}`;
}

function exportChosen() {
  const count = selectedClips.size + selectedCaptions.size;
  exportOnly(selectedClips, selectedCaptions, `${project.name} selection`, count === 1 ? 'Only the selected clip' : `Only the ${count} selected items`);
}

function exportOnly(clips, captions, name, title) {
  exportPanel.open((scene) => {
    const alone = { ...onlyChosen(project, assets, clips, captions, rate()), name };
    const { entries: left, duration } = evaluate(alone);
    return { ...scene, project: alone, timelines: undefined, entries: left.filter(({ clip }) => !clip.off), total: duration, time: 0, markers: [], selectedClips: new Set(), title };
  });
}

async function showFile(id) {
  try { await bridge.showFile(id); } catch (error) { flash(message(error), true); }
}

function toggleSpeedLines() {
  speedLines = !speedLines;
  localStorage.setItem('speed-lines', speedLines ? 'on' : 'off');
  timeline.render(state());
  if (speedLines && !allEntries.some(({ clip }) => clip.curve)) flash('Clips with a speed curve show it from now on. You make one under Speed.');
}

const timelineTabs = createTimelineTabs({ project: () => levels.length ? levels[0].project : project, assets: () => assets, view: timelineView, ready: timelinesReady, change: changeTimelines, show: showTimeline, heads: headsIn, menu: clipMenu, flash });
function runMenu(choice) {
  const [name, part] = choice.split(':');
  if (name === 'timelines') { timelineTabs.run(part); return; }
  if (name === 'files') { mediaView.run(part); return; }
  if (name === 'rows') { runRow(part); return; }
  if (name === 'mark-clip') { const entry = findEntry(selected); if (entry && time >= entry.start && time < entry.end) commit(markOnClip(project, entry, time)); else flash('Put the playhead on this clip first.', true); return; }
  const entry = currentEntry();
  const only = {
    layout: () => part === 'all' ? editingLibrary.select('layouts') : part === 'next' ? layoutPanel.next() : layoutPanel.apply(part),
    'paste-look': () => pasteLook(part), reverse: reverseSelected, mirror: () => changePictures(mirrored), turn: () => changePictures(quarterTurn), fill: () => changePictures(filling),
    crop: openCrop, tool: () => showSetting(...toolPlaces[part]),
    'ai-edit': () => claudeChat.prepare(`Edit only ${chosenInWords()}: `), shots: cutMenu.split,
    transcript: () => { editingLibrary.select('talk'); talkPanel.openAt(entry.clip.id); },
    'sound-effects': () => claudeChat.request(`Add fitting sound effects to ${chosenInWords()}. Look at what happens in the picture first, then place a few sounds exactly at the moments where something happens. Do not cut or move anything.`),
    'sound-maker': () => { editingLibrary.select('audio'); editingLibrary.showAudio('maker'); ($('maker-form').hidden ? $('maker-key') : $('maker-text')).focus(); },
    separate: () => separateSound(part), crossfade: () => soundPanel.crossfade(selectedClips.has(entry.clip.id) ? selectedClips : new Set([entry.clip.id])), align: cutMenu.align, 'on-beat': () => cutMenu.toBeats(entry.clip.id),
    'read-aloud': () => selectedCaptions.size && !selectedClips.size ? readCaptions(project.captions.filter(({ id }) => selectedCaptions.has(id)))
      : readAloud(chosenEntries().filter((item) => item.track.kind === 'title' && !stickerEntry(item)).map(({ clip, start }) => ({ text: clip.text.replaceAll('\n', ' '), start }))),
    'open-compound': () => openCompound(), cameras: createCameras, 'switch-cameras': () => toggleCameras(entry.clip.id), 'save-preset': ownPresets.save, trim: () => trimDialog.open(entry, assets.get(entry.clip.assetId)),
    'export-chosen': exportChosen, swap: () => cutMenu.openSwap(entry.clip.id), relink: () => relink(entry.clip.assetId), 'zoom-ideas': () => openZoomIdeas(entry), reveal: () => showFile(entry.clip.assetId),
    restore: () => changePictures(({ clip }) => ({ ...clip, grade: cleanGrade({ ...clip.grade, log: part === 'none' ? undefined : part }) })),
    'speed-lines': toggleSpeedLines, 'close-gap': () => clickedGap && closeGapAt(clickedGap.at, clickedGap.track),
    drag: () => dragTools.choose(part), 'join-row': () => join(true), 'find-card': () => findCard(), 'media-watch': () => sourceViewer.open(assets.get(chosenSources()[0])), 'media-add': () => add(selectedMediaIds()), 'media-relink': () => relink(chosenSources()[0]), 'media-reveal': () => showFile(chosenSources()[0]), 'media-remove': removeSources
  };
  (only[name] ?? actions[name])();
}

// A short two-note chime, generated here so no sound file is needed.
function chime() {
  const context = new AudioContext();
  [[880, 0], [1318.5, 0.16]].forEach(([frequency, delay]) => {
    const tone = context.createOscillator();
    const volume = context.createGain();
    const start = context.currentTime + delay;
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.25, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
    tone.connect(volume).connect(context.destination);
    tone.start(start);
    tone.stop(start + 0.6);
  });
  setTimeout(() => context.close(), 1200);
}

function replaceClip(clip, changes, nextTime = time, inputGroup) {
  const entry = findEntry(clip.id);
  if (!entry || entry.track.locked) return;
  const { track } = entry;
  const updated = { ...clip, ...changes };
  if (clip.fadeIn || clip.fadeOut || changes.fadeIn || changes.fadeOut) Object.assign(updated, clipFades(updated));
  applyEdit(changeTogether(project, assets, clip.id, updated, selectedClips.has(clip.id) ? selectedClips : withGroups(project, new Set([clip.id]))), clip.id, nextTime, inputGroup);
}

function changeFade(id, edge, value) {
  const entry = findEntry(id);
  if (!entry || entry.track.locked || !assets.get(entry.clip.assetId)?.hasAudio || !Number.isFinite(value)) return;
  const { clip } = entry;
  const fades = clipFades(clip);
  const other = edge === 'fadeIn' ? 'fadeOut' : 'fadeIn';
  replaceClip(clip, { ...fades, [edge]: cleanTime(clamp(value, 0, clipLength(clip) - fades[other])) });
}

function refreshTransitionLimit() {
  const [left, right] = transitionCut;
  const current = $('transition-duration');
  const limit = transitionLimit(left, right, $('transition-style').value, assets);
  current.max = limit;
  if (limit >= 0.08) current.value = Math.min(limit, current.valueAsNumber || 0.5);
  current.disabled = $('transition-apply').disabled = $('transition-everywhere').disabled = limit < 0.08;
  $('transition-limit').textContent = limit < 0.08
    ? 'The clips beside this cut are too short.'
    : `Up to ${Number(limit.toFixed(3))} seconds. The cut stays at ${trimTime(left.end)}.`;
}

function editTransition(id, kind) {
  const pair = project.tracks.filter(({ kind, locked }) => kind === 'video' && !locked).flatMap(cutPairs).find(([left]) => left.clip.id === id);
  if (!pair) return;
  transitionCut = pair;
  const existing = project.transitions.find(({ from }) => from === id);
  $('transition-style').value = kind ?? existing?.kind ?? 'dissolve';
  $('transition-duration').value = existing?.duration ?? 0.5;
  $('transition-sound').checked = !existing || Boolean(existing.sound);
  $('transition-remove').hidden = !existing;
  refreshTransitionLimit();
  seek(transitionCut[0].end);
  $('transition-dialog').showModal();
}

function applyTransitionEverywhere() {
  const kind = $('transition-style').value;
  const wanted = $('transition-duration').valueAsNumber || 0.5;
  const sound = $('transition-sound').checked && { sound: true };
  // Everywhere on the row of this cut. Other rows keep what they have.
  const pairs = cutPairs(project.tracks.find(({ id }) => id === transitionCut[0].track.id));
  const own = new Set(pairs.map(([left]) => left.clip.id));
  const transitions = pairs.flatMap(([left, right]) => {
    const duration = Math.min(wanted, transitionLimit(left, right, kind, assets));
    return duration < 0.08 ? [] : [{ from: left.clip.id, to: right.clip.id, kind, duration, ...sound }];
  });
  commit({ ...project, transitions: [...project.transitions.filter(({ from }) => !own.has(from)), ...transitions] });
  $('transition-dialog').close();
  flash(`${transitionKinds[kind].name} is on ${transitions.length} ${transitions.length === 1 ? 'cut' : 'cuts'}.`);
}

function applyTransition(remove) {
  const [left, right] = transitionCut;
  const transitions = project.transitions.filter(({ from }) => from !== left.clip.id);
  if (!remove) transitions.push({ from: left.clip.id, to: right.clip.id, kind: $('transition-style').value,
    duration: $('transition-duration').valueAsNumber, ...($('transition-sound').checked && { sound: true }) });
  commit({ ...project, transitions });
  $('transition-dialog').close();
}

function trim(id, edge, value) {
  const entry = findEntry(id);
  const asset = entry && assets.get(entry.clip.assetId);
  if (!entry || !asset && !isTimedKind(entry.track.kind) || asset?.missing || entry.track.locked || !Number.isFinite(value)) return;
  const { clip } = entry;
  const next = retimeClip(clip, edge, trimRoom(entry.track, clip, edge, value), asset);
  if (next[edge] === clip[edge] && next.start === clip.start) {
    if (trial) return;
    seek(time);
    renderInspector();
    return;
  }
  replaceClip(clip, next);
}

function trimPreview(id, edge, value) {
  const entry = findEntry(id);
  if (!entry || entry.track.locked) return;
  pause();
  const frame = clipStep(assets.get(entry.clip.assetId));
  if (entry.track.kind === 'video') {
    const visual = edge === 'in' ? value : Math.max(entry.clip.in, value - frame);
    updatePreview(entry, visual);
  }
}

function mark(edge) {
  const entry = currentEntry();
  if (!entry || entry.track.locked || assets.get(entry.clip.assetId)?.missing) return;
  if (edge === 'in' ? time < entry.start || time >= entry.end : time <= entry.start || time > entry.end + 0.000001) return;
  trim(entry.clip.id, edge, frameEdge(entry, edge, time, rate()));
}

function splitSelectedCaption(cue) {
  const pieces = splitPieces(cue);
  if (!pieces) return;
  const [left, right] = pieces;
  const captions = project.captions.flatMap((item) => item.id === cue.id ? [left, right] : item)
    .sort((a, b) => a.start - b.start);
  commit({ ...project, captions }, selected, time, selectedClips, new Set([right.id]));
  if (captionPanel.opened) captionPanel.open(right.id);
  paintSplit();
}

// Whether a caption now shares time with one that it did not share time with before.
const joins = (before, after) => project.captions.some((other) => other.id !== after.id &&
  other.start < after.end - 0.002 && after.start < other.end - 0.002 && !(other.start < before.end - 0.002 && before.start < other.end - 0.002));

function moveCaption(id, value) {
  const cue = project.captions.find((item) => item.id === id);
  if (!cue || captionPanel.busy || !Number.isFinite(value)) return;
  const start = cleanTime(value);
  if (start === cue.start) return;
  const moved = { ...cue, start, end: cleanTime(start + cue.end - cue.start) };
  const next = joins(cue, moved) ? apartFrom(moved, project.captions) : moved;
  const captions = project.captions.map((item) => item === cue ? next : item).sort((a, b) => a.start - b.start);
  commit({ ...project, captions }, selected, time, selectedClips, new Set([id]));
}

function trimCaption(id, edge, value) {
  const cue = project.captions.find((item) => item.id === id);
  if (!cue || captionPanel.busy || !Number.isFinite(value)) return;
  const changed = retimeCaption(cue, edge, value, total);
  if (changed === cue) return;
  const next = joins(cue, changed) ? apartFrom(changed, project.captions) : changed;
  const captions = project.captions.map((item) => item === cue ? next : item).sort((a, b) => a.start - b.start);
  commit({ ...project, captions }, selected, time, selectedClips, new Set([id]));
}

function split() {
  const cue = captionToSplit();
  if (cue) { splitSelectedCaption(cue); return; }
  const selected = allEntries.filter(({ clip }) => selectedClips.has(clip.id));
  const entries = selected.length ? selected : [entryToSplit()];
  const usable = entries.filter((entry) => entry && availableSplit(entry) && time > entry.start + 0.002 && time < entry.end - 0.002);
  if (!usable.length) return;
  let next = project;
  let lastRight;
  let lastCut = time;
  for (const entry of usable) {
    const found = evaluate(next).entries.find(({ clip }) => clip.id === entry.clip.id);
    if (!found) continue;
    const cut = splitTogether(next, assets, found, time, rate());
    if (!cut.next) continue;
    next = cut.next;
    lastRight = cut.right;
    lastCut = cut.cutTime;
  }
  if (next === project) return;
  commit(next, lastRight?.id ?? null, lastCut);
}

// Removes the part of a clip or caption on one side of the playhead. On the main track the gap closes.
function removeSide(edge) {
  const cue = captionToSplit();
  if (cue && time > cue.start + 0.002 && time < cue.end - 0.002) { trimCaption(cue.id, edge, time); return; }
  const candidates = cue ? [] : allEntries.filter(({ clip }) => selectedClips.has(clip.id));
  const entries = candidates.length ? candidates : [cue ? undefined : entryToSplit()];
  const usable = entries.filter((entry) => entry && availableSplit(entry) && time > entry.start + 0.002 && time < entry.end - 0.002);
  if (!usable.length) { flash('Put the playhead inside the clip you want to cut.', true); return; }
  let next = project;
  for (const entry of usable) {
    const { clip, track, start } = entry;
    if (track.locked) continue;
    const asset = assets.get(clip.assetId);
    const changed = retimeClip(clip, edge, frameEdge(entry, edge, time, rate()), asset);
    next = changeTogether(next, assets, clip.id, changed, new Set(usable.map(({ clip: item }) => item.id))) ?? next;
  }
  pause();
  commit(next, selected, edge === 'in' ? usable[0].start : time);
}

function entryAt(position) {
  const last = entries.at(-1);
  return entries.find(({ end }) => position < end - 0.000001) || (last && last.end >= total - 0.000001 ? last : undefined);
}

function seek(position, keepPlaying = false) {
  if (!keepPlaying) pause();
  clearPreviewProject();
  time = clamp(position, 0, total);
  updatePreview();
  paintTime(keepPlaying);
}

// Draws the same moment again, also while it plays.
function redrawPreview() { if (total) updatePreview(); }

function notice(text) {
  const notice = $('preview-notice');
  if (notice.textContent === text) return;
  notice.textContent = text;
  notice.hidden = !text;
}

function updatePreview(entry, sourceTime) {
  const previous = active?.clip.id;
  active = entry ?? entryAt(time);
  $('monitor-frame').hidden = !total;
  $('preview-empty').hidden = Boolean(total);
  picturePreview.update(time, playing && pace > 0, entry && sourceTime !== undefined ? { entry, sourceTime } : null);
  if (previous !== active?.clip.id) {
    for (const card of $('media-grid').children) card.classList.toggle('active', card.dataset.asset === active?.clip.assetId);
  }
  audioPreview.update(time, playing && pace > 0, audio.muted || playing && pace < 0, !playing);
  cameraPanel.update(time, playing && pace > 0, Math.max(1, pace));
}

// Plays an animation that was just chosen once, and stops where the item can be seen.
let rehearsal;
function rehearse(part) {
  const entry = currentEntry();
  if (!entry) return;
  const { clip, start, end } = entry;
  const { inParts, outParts } = clip.appearance ?? {};
  const takes = { in: clip.motionIn?.duration ?? inParts?.time ?? 0.8, out: clip.motionOut?.duration ?? outParts?.time ?? 0.8, loop: clamp(clip.motionLoop?.duration ?? 1.4, 1.4, 4) }[part] + 0.3;
  const length = Math.min(takes, end - start);
  const from = part === 'out' ? end - length : start;
  playPiece(from, from + length, part === 'out' ? from : Math.max(from, Math.min(from + length, end - 0.05)));
}
// Plays from one moment to another and stops at a third.
function playPiece(from, until, rest) {
  seek(from);
  play(1);
  rehearsal = { until: Math.min(until, total - 0.001), rest };
}
function syncMotion(now) {
  if (!playing) return;
  time = clamp(clock.position + (now - clock.at) / 1000 * pace, 0, total);
  if (rehearsal && time >= rehearsal.until) { seek(rehearsal.rest); return; }
  if (loopRange && time >= loopRange.to) { const range = loopRange; seek(range.from); play(1); loopRange = range; return; }
  const done = pace > 0 ? time >= total : time <= 0;
  if (done) pause();
  // Backwards there are only single pictures. The next one is asked for when the last one is on screen.
  if (pace > 0 || done || !picturePreview.waiting || now - clock.shown > 500) { updatePreview(); clock.shown = now; }
  paintTime(true);
  if (playing) playbackFrame = requestAnimationFrame(syncMotion);
}

function setPlaying(value) {
  playing = value;
  if (value) mixer.playing();
  setIcon($('play'), value ? 'pause' : 'play');
  const key = shortcutKeys.label('play');
  title($('play'), value ? 'Pause' : 'Play', `${value ? 'Pause' : 'Play'}${key && ` (${key})`}`);
}

function pause() {
  rehearsal = loopRange = undefined;
  if (playing) {
    setPlaying(false);
    if (time < total) time = Math.min(total, Math.floor(time * rate() + 0.0001) / rate());
  }
  setPace(1);
  cancelAnimationFrame(playbackFrame);
  picturePreview.pause();
  audioPreview.pause();
  if (onTheRun) { onTheRun = false; refresh(); }
}

function togglePlayback() {
  if (playing) pause();
  else play(1);
}

// How fast the preview plays: 1 is normal, 2 and 4 are faster, and below 0 it goes backwards.
let pace = 1;
function setPace(value) {
  pace = value;
  picturePreview.setPace(Math.max(1, value));
  audioPreview.setPace(Math.max(1, value));
  $('pace').textContent = value === 1 ? '' : `${value}×`;
}
function play(value) {
  if (!allEntries.length) return;
  if (!playing && value > 0 && time >= total - 0.000001) seek(0);
  if (value < 0 && time <= 0) return;
  sourceViewer.stop();
  cancelAnimationFrame(playbackFrame);
  setPace(value);
  clock = { position: time, at: performance.now(), shown: 0 };
  setPlaying(true);
  updatePreview();
  playbackFrame = requestAnimationFrame(syncMotion);
}
// J and L: each press doubles the speed, and the other key turns around.
const shuttle = (direction) => play(playing && Math.sign(pace) === direction ? direction * Math.min(4, Math.abs(pace) * 2) : direction);

function cut(direction) {
  const cuts = allEntries.flatMap(({ start, end }) => [start, end]).sort((a, b) => a - b);
  const target = direction < 0 ? cuts.findLast((cut) => cut < time - 0.025) ?? 0
    : cuts.find((cut) => cut > time + 0.025) ?? total;
  seek(target);
  timeline.updateTime(time, true);
}

function step(direction) {
  // From between two frames, the first step goes to the nearest one on that side.
  const place = time * rate();
  listening.scrub((direction > 0 ? Math.floor(place + 0.01) + 1 : Math.ceil(place - 0.01) - 1) / rate());
  timeline.updateTime(time, true);
}

async function performImport(work) {
  if (importBusy || !ready || navigating) return;
  importBusy = true;
  const currentGeneration = generation;
  $('import').disabled = true;
  status('Importing media…', true);
  try {
    const { imported, errors } = await work();
    if (currentGeneration !== generation) return;
    const items = new Set(project.items);
    for (const asset of imported) {
      if (!assets.has(asset.id) || assets.get(asset.id).missing) assets.set(asset.id, asset);
      items.add(asset.id);
    }
    const next = { ...project, items: [...items] };
    // New files land in the folder that is open.
    const fresh = imported.map(({ id }) => id).filter((id) => !project.items.includes(id));
    commit(!levels.length && mediaView.folder ? markFiles(next, fresh, { folder: mediaView.folder }) : next);
    if (imported.length) editingLibrary.showAudio('import');
    for (const asset of imported) loadArt(assets.get(asset.id));
    if (errors.length) flash(errors.join('\n'), true);
    else if (imported.length) flash(`Imported ${imported.length} ${imported.length === 1 ? 'file' : 'files'}.`);
  } catch (error) { flash(message(error), true); }
  finally {
    importBusy = false;
    $('import').disabled = false;
    status('Ready');
  }
}

function importFiles(files) {
  return performImport(() => bridge.importDropped(files));
}

// Also those inside compound clips.
const everyClip = () => { const whole = wholeProject(); return [whole, ...closedTimelines(whole), ...(whole.compounds ?? []).map((entry) => entry.project)].flatMap(({ tracks }) => tracks.flatMap(({ clips }) => clips)); };

// Files that were found again at another place.
function replaceSources(found) {
  if (!found.length) return;
  for (const asset of found) {
    assets.set(asset.id, asset);
    artwork.delete(asset.id);
    coversRequested.delete(asset.id);
  }
  saved = '';
  refresh();
  scheduleSave();
  for (const asset of found) loadArt(asset);
  notDrawn = undefined;
  redrawCompounds();
}

const missingNeeds = () => { const needs = Object.fromEntries(goneFiles().map(({ id }) => [id, 0])); for (const clip of everyClip()) if (clip.assetId in needs) needs[clip.assetId] = Math.max(needs[clip.assetId], clip.out); return needs; };
// Where one missing file was, the others often are too.
async function offerNearby() {
  const needs = missingNeeds();
  if (!Object.keys(needs).length) return;
  const { found } = await bridge.findNearby(needs, false);
  if (!found.length) return;
  const names = found.slice(0, 6).map(({ name }) => name).join(', ');
  const heading = `${found.length} more missing ${found.length === 1 ? 'file is' : 'files are'} in this folder`;
  if (await confirmChoice({ heading, question: `${names}${found.length > 6 ? ` and ${found.length - 6} more` : ''}. The name, the length and the size are the same.`, discard: found.length === 1 ? 'Use it' : 'Use all', cancel: 'Not now', canSave: false }) !== 'discard') return;
  replaceSources((await bridge.findNearby(needs, true)).found);
  flash(`${found.length} more ${found.length === 1 ? 'file is' : 'files are'} back.`);
}

async function relink(id) {
  if (importBusy || navigating) return;
  importBusy = true;
  try {
    const inUse = everyClip().filter((clip) => clip.assetId === id);
    const result = await bridge.relink(id, Math.max(0, ...inUse.map((clip) => clip.out)));
    if (!result || !project.items.includes(id)) return;
    replaceSources([result]);
    await offerNearby();
  } catch (error) { flash(message(error), true); }
  finally { importBusy = false; }
}

function setProject(result) {
  aiReplay.drop();
  pause();
  clearTimeout(saveTimer);
  saveError = null;
  generation++;
  project = result?.project || emptyProject();
  levels.length = 0;
  notDrawn = undefined;
  paintLevels();
  revision++;
  seenByClaude = undefined;
  claudeChat.fresh();
  targetTrack = null;
  projectToken = result?.token ?? null;
  legacyProject = Boolean(result?.legacy);
  saved = JSON.stringify(project);
  atHome = !result;
  document.body.classList.toggle('at-home', atHome);
  $('project-home').hidden = !atHome;
  assets = new Map((result?.assets || []).map((asset) => [asset.id, asset]));
  artwork = new Map();
  coversRequested = new Set();


  selectedSources.clear();
  mediaView.fresh();
  listening.reset();
  undo = [];
  redo = [];
  captionInputGroup = undefined;
  selected = mainTrack().clips[0]?.id ?? project.tracks.find((track) => track.clips.length)?.clips[0]?.id ?? null;
  selectedClips = new Set(selected ? [selected] : []);
  selectedCaptions = new Set();
  clipboard = undefined;
  time = result?.time ?? 0;
  editingLibrary.select('media');
  refresh();
  captionPanel.reset();
  talkPanel.reset();
  timeline.fit();
  for (const asset of assets.values()) loadArt(asset);
  redrawCompounds();
}

function paintSaveStatus() {
  const field = $('project-status');
  field.textContent = projectToken ? saveError ? 'Save failed' : saving || dirty() ? 'Saving…' : 'Saved' : '';
  field.title = saveError || '';
  field.classList.toggle('save-error', Boolean(saveError));
  $('retry-save').hidden = $('recover-save').hidden = !saveError;
}

function scheduleSave() {
  clearTimeout(saveTimer);
  if (projectToken && dirty()) saveTimer = setTimeout(() => save(), 750);
}

async function save(saveAs = false, flush = false, force = false) {
  clearTimeout(saveTimer);
  if (saving) await saving;
  if (saving) return save(saveAs, flush, force);
  if (!projectToken) return true;
  if (!dirty() && !saveAs && (!force || legacyProject)) {
    saveError = null;
    paintSaveStatus();
    return true;
  }
  const pending = wholeProject();
  const serialized = JSON.stringify(pending);
  saveError = null;
  saving = (async () => {
    try {
      const result = await bridge.save(pending, projectToken, saveAs, time);
      if (!result) return false;
      saved = saveAs ? JSON.stringify({ ...pending, name: result.name }) : serialized;
      if (saveAs) { project = { ...project, name: result.name }; $('project-name').textContent = project.name; }
      legacyProject = false;
      return true;
    } catch (error) {
      saveError = message(error);
      flash(saveError, true);
      return false;
    }
  })();
  paintSaveStatus();
  const success = await saving;
  saving = null;
  paintSaveStatus();
  if (success && dirty()) {
    if (flush) return save(false, true);
    scheduleSave();
  }
  return success;
}

function confirmChoice({ heading, question, discard, canSave, cancel = 'Cancel' }) {
  const dialog = $('confirm-dialog');
  $('confirm-title').textContent = heading;
  $('confirm-message').textContent = question;
  $('confirm-discard').textContent = discard;
  $('confirm-discard').hidden = !discard;
  $('confirm-cancel').textContent = cancel;
  $('confirm-save').hidden = !canSave;
  dialog.returnValue = 'cancel';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
  });
}

async function renderRecent() {
  const recent = await bridge.recentProjects();
  const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  $('project-search').hidden = !recent.length;
  $('recent-projects').replaceChildren(...recent.map((item) => {
    const card = document.createElement('li');
    card.className = 'project-card';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'recent-title';
    open.dataset.home = item.missing ? 'locate' : 'recent';
    open.dataset.id = item.id;
    open.title = item.missing ? 'The project file was moved or deleted. Click to find it.' : item.name;
    const cover = document.createElement('span');
    cover.className = 'project-cover';
    cover.innerHTML = icon(item.missing ? 'folder' : 'film');
    if (item.cover) {
      const picture = new Image();
      picture.alt = '';
      picture.loading = 'lazy';
      picture.draggable = false;
      picture.addEventListener('error', () => picture.remove());
      picture.src = item.cover;
      cover.append(picture);
    }
    const name = document.createElement('strong');
    name.textContent = item.name;
    name.dir = 'auto';
    const detail = document.createElement('small');
    const length = Math.round(item.duration ?? 0);
    const two = (value) => String(value).padStart(2, '0');
    const clock = `${length >= 3600 ? `${Math.floor(length / 3600)}:` : ''}${two(Math.floor(length / 60) % 60)}:${two(length % 60)}`;
    detail.textContent = item.missing ? 'File not found' : `${clock} | ${formatDate.format(item.edited)}`;
    open.append(cover, name, detail);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'project-remove';
    remove.dataset.home = 'remove';
    remove.dataset.id = item.id;
    remove.title = 'Remove from this list. The project file stays.';
    remove.setAttribute('aria-label', `Remove ${item.name} from this list`);
    remove.innerHTML = icon('x');
    card.append(open, remove);
    return card;
  }));
  searchProjects();
}

function searchProjects() {
  const words = $('project-search').value.trim().toLocaleLowerCase();
  const cards = [...$('recent-projects').children];
  for (const card of cards) card.hidden = !card.querySelector('strong').textContent.toLocaleLowerCase().includes(words);
  $('recent-empty').hidden = cards.some((card) => !card.hidden);
  $('recent-empty').textContent = cards.length ? 'No project has this name.' : 'Your projects will appear here.';
}
$('project-search').addEventListener('input', searchProjects);

function projectMenu(open, focus = false) {
  $('project-menu').hidden = !open;
  $('project-button').setAttribute('aria-expanded', String(open));
  if (open && focus) $('project-menu').querySelector('button').focus();
}

async function projectAction(action, id) {
  projectMenu(false);
  if (action === 'downloads') { downloads.open().catch((error) => flash(message(error), true)); return; }
  if (action === 'brand') { await brandPanel.open(); return; }
  if (action === 'log') { if (!await bridge.showLog()) flash('No errors have been written down.'); return; }
  let damaged;
  if (!ready || projectBusy || importBusy) return;
  if (action === 'find-missing') return findMissing();
  if (action === 'timeline') { if (atHome) flash('Open a project first.'); else timelineTabs.run('add'); return; }
  projectBusy = true;
  try {
    if (action === 'versions') { if (await save(false, true)) await showVersions(); return; }
    if (action === 'pack') { await packProject(); return; }
    if (action === 'save' || action === 'save-as') {
      if (await save(action === 'save-as', true, true)) flash('Project saved.');
      return;
    }
    if (action === 'rename') {
      $('rename-value').value = project.name;
      $('rename-dialog').showModal();
      $('rename-value').select();
    }
    if (['new', 'part', 'open', 'sample', 'home', 'recent', 'locate', 'remove', 'asked', 'version'].includes(action)) {
      if (captionPanel.busy || talkPanel.busy) { flash('Finish the current caption job first.'); return; }
      navigating = true;
      if (!await save(false, true)) return;
      if (action === 'home') { setProject(null); await renderRecent(); return; }
      if (action === 'remove') { await bridge.removeRecent(id); await renderRecent(); flash('Removed from the list. The project file is still there.'); return; }
      const result = action === 'new' ? await bridge.newProject() : action === 'part' ? await bridge.newPart(id) : action === 'sample' ? await bridge.sample()
        : action === 'asked' ? await bridge.askedProject() : action === 'version' ? await bridge.openVersion(id.key, id.id)
        : await bridge.open(id, action === 'locate');
      if (result?.missing) { await renderRecent(); flash('Project file is unavailable.', true); }
      else if (result) {
        if (result.project) setProject(result);
        if (action === 'part') flash('This part is a project of its own now. The long video is under Projects.');
        if (result.crashed) flash('The window stopped and opened again. This is your project as it was last saved.');
        damaged = result.damaged;
      }
    }
  } catch (error) { flash(message(error), true); }
  finally { projectBusy = navigating = false; }
  if (damaged) await tellDamage(damaged);
}

// Says what a damaged project lost, and offers the last copy that was whole.
async function tellDamage({ left, version }) {
  const when = version && new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(version.time);
  const list = left && [...new Set(left)];
  const choice = await confirmChoice({ heading: left ? 'This project was damaged' : 'This project cannot be read',
    question: [left && `Everything else opened as a new project, and the original file was not changed. Left out: ${list.slice(0, 8).join(', ')}${list.length > 8 ? ` and ${list.length - 8} more` : ''}.`,
      version && `There is a whole copy from ${when}.`].filter(Boolean).join('\n\n'),
    discard: version ? 'Open that copy' : '', cancel: !left ? 'Cancel' : version ? 'Keep this one' : 'Close', canSave: false });
  if (choice === 'discard' && version) await projectAction('version', version);
}

async function showVersions() {
  const { key, versions } = await bridge.versions();
  const days = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const hours = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
  // What somebody kept under a name comes first.
  $('versions-list').replaceChildren(...versions.toSorted((a, b) => Boolean(b.title) - Boolean(a.title)).map((version) => {
    const item = document.createElement('li');
    const text = document.createElement('div');
    const name = document.createElement('strong');
    const moment = `${days.format(version.time)}, ${hours.format(version.time)}`;
    name.textContent = version.title ?? moment;
    item.classList.toggle('kept-state', Boolean(version.title));
    const detail = document.createElement('small');
    detail.textContent = `${version.title ? `Kept on ${moment} · ` : ''}${bareTime(version.duration)} long · ${version.clips} item${version.clips === 1 ? '' : 's'}${version.captions ? ` · ${version.captions} captions` : ''}`;
    text.append(name, detail);
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'button secondary';
    open.textContent = 'Open';
    open.setAttribute('aria-label', `Open the version of ${name.textContent}`);
    open.addEventListener('click', () => { $('versions-dialog').close(); projectAction('version', { key, id: version.id }); });
    item.append(text, open);
    return item;
  }));
  $('versions-empty').hidden = versions.length > 0;
  $('versions-dialog').showModal();
}

async function packProject() {
  status('Packing the project…', true);
  try {
    const result = await bridge.pack(wholeProject(), time);
    if (!result) return;
    flash(`Packed into the folder “${result.name}”.${result.missing.length ? ` These files are missing and not in it: ${result.missing.slice(0, 5).join(', ')}${result.missing.length > 5 ? '…' : ''}` : ''}`, result.missing.length > 0);
    bridge.reveal(result.file);
  } finally { status('Ready'); }
}

async function findMissing() {
  if (!goneFiles().length) { flash('No file of this project is missing.'); return; }
  importBusy = true;
  status('Searching for the missing files…', true);
  try {
    const result = await bridge.findMissing(missingNeeds());
    if (!result) return;
    replaceSources(result.found);
    flash(`Found ${result.found.length} of ${result.found.length + result.left} missing files.${result.left ? ' Try another folder, or click a missing file to choose it yourself.' : ''}`, !result.found.length);
  } catch (error) { flash(message(error), true); }
  finally { importBusy = false; status('Ready'); }
}
$('find-missing').addEventListener('click', findMissing);

const downloads = createDownloads({ bridge, message, flash,
  open: () => [JSON.stringify(wholeProject()), ...Object.values(localStorage)],
  removed(id, { names }) { if (id === 'fonts') { fontLoader.gone(names); fontNotice.paint(); fontPicker.paint(); } else emojiCards.reload(); },
  confirm: async (heading, question) => await confirmChoice({ heading, question, discard: 'Remove', canSave: false }) === 'discard' });

const fontLoader = createFontLoader({ bridge, changed() { titleEditor.refreshFonts(); captionPanel.refreshFonts(); fontPicker.paint(); refresh(); } });
const fontPicker = createFontPicker({ loader: fontLoader, message });
for (const id of ['title-font', 'caption-font', 'brand-font', 'mask-font']) fontPicker.dress($(id));
fontPicker.dress($('caption-second-font'), likeFirst);
const fontNotice = createFontNotice({ loader: fontLoader, project: () => wholeProject(), flash, message,
  confirm: async (heading, question, yes) => await confirmChoice({ heading, question, discard: yes, canSave: false }) === 'discard' });
// The fonts of Windows are known a moment after the start.
let fontsKnown = false;
let fontCheck;

const claudePanel = createClaudePanel({ bridge, message, status });
const lastClaudeEdit = () => undo.at(-1)?.claude && undo.at(-1).after === project ? undo.at(-1) : undefined;
const claudeChat = createClaudeChat({ bridge, message, flash, seek, lastEdit: lastClaudeEdit,
  undoEdit(edit) { if (!edit || lastClaudeEdit() !== edit) return false; aiReplay.stop(); history(undo, redo); return true; },
  watch: ({ steps }) => aiReplay.show(steps, true) });

// Claude waits while the user is dragging or typing, so an edit never lands under their hands.
const hands = { down: false, key: 0 };
window.addEventListener('pointerdown', () => { hands.down = true; }, true);
for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, () => { hands.down = false; }, true);
window.addEventListener('keydown', () => { hands.key = performance.now(); }, true);

async function handsFree() {
  const until = performance.now() + 15000;
  while (hands.down || performance.now() - hands.key < 1200 && document.activeElement?.matches(typingField) && !document.activeElement.closest('#claude-chat')) {
    if (performance.now() > until) throw new Error('The user is in the middle of a change. Try again in a moment.');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

function claudeCanWork(changing) {
  if (!ready || projectBusy || navigating) throw new Error('Cutroom is busy opening a project. Try again in a moment.');
  if (atHome) throw new Error('No project is open. Ask the user to open one, or use list_projects and open_project if they asked for that.');
  if (changing && document.querySelector('dialog[open]:not(#claude-dialog, #downloads-dialog)')) throw new Error('The user has a window open in Cutroom. Ask them to finish it, or try again in a moment.');
}

function addAssets(list) {
  for (const asset of list) if (!assets.has(asset.id) || assets.get(asset.id).missing) assets.set(asset.id, asset);
}

// Lines that are too long for their place wrap by themselves, which looks like a mistake.
async function wrappedLines(ids) {
  const [width, height] = canvasSize(project, assets);
  const defaults = projectCaptionAppearance(project);
  const context = document.createElement('canvas').getContext('2d');
  const texts = [...project.captions.map((cue) => [cue.id, cue.text, cue.appearance ? normalizeCaptionAppearance(cue.appearance) : defaults]),
    ...allEntries.filter(({ track }) => track.kind === 'title').map(({ clip }) => [clip.id, clip.text, normalizeCaptionAppearance(clip.appearance)])].filter(([id]) => ids.has(id));
  const found = [];
  for (const [id, text, look] of texts) {
    const style = captionStyles[look.style];
    const size = style.size * look.layout.scale / 100 * Math.min(width, height);
    const { left, right } = captionPlacement(look.layout);
    const room = width * (100 - left - right) / 100 - (style.box?.padding ?? 0) * 2 * size;
    const lines = text.split('\n');
    for (const [index, line] of lines.entries()) {
      const weight = !look.bold ? 400 : index ? style.accentWeight ?? style.weight ?? 700 : style.weight ?? 700;
      const px = size * (index ? (look.accentScale ?? 100) / 100 : 1);
      context.font = `${look.italic ? 'italic ' : ''}${weight} ${px}px "${look.font}", sans-serif`;
      await document.fonts.load(context.font, line).catch(() => {});
      if (context.measureText(line).width > room) found.push(`"${line}" is wider than its place and will wrap (${id}). Break it, shorten it or make it smaller.`);
    }
  }
  return found;
}

function sameRevision(expected) {
  if (expected === revision) return;
  const changes = seenByClaude?.token === projectToken ? changesBetween(seenByClaude.project, project) : [];
  throw new Error(`Nothing was changed: the project is not the version you read (it is now revision ${revision}). ${changes.length ? `Since then the user ${changes.join('; ')}. ` : ''}Call get_project and work with what is there now.`);
}

// A change to one item that first needs some work, such as following something. The item may have changed by the time it is done.
// It answers with changes to the item, or with `next`, which makes the new project.
// Opens another timeline, or a copy of this one in another format. Neither changes what is on the one that was open.
async function timelineForClaude({ do: what, timeline: wanted, format, name, ...rest }, summary) {
  if (Object.keys(rest).length) throw new Error(`${what} does not know ${Object.keys(rest).join(', ')}. Nothing was changed.`);
  if (!timelinesReady()) throw new Error('This cannot be done at the moment. Try again when nothing else is running.');
  if (what === 'open_timeline') {
    const found = timelinesOf(project).find((entry) => entry.id === wanted || entry.name === wanted);
    if (!found) throw new Error(`There is no timeline "${wanted}". There are: ${timelinesOf(project).map((entry) => entry.name).join(', ')}.`);
    if (!found.open && !showTimeline(found.id)) throw new Error('This cannot be done at the moment. Try again when nothing else is running.');
  } else {
    if (!Object.hasOwn(timelineFormats, format ?? '')) throw new Error(`format must be one of ${Object.keys(timelineFormats).join(', ')}.`);
    const id = await timelineTabs.duplicate(format, typeof name === 'string' ? name : undefined);
    if (!id) throw new Error('No copy was made: the timeline was changed at the same moment, or there are too many. Try again.');
    Object.assign(undo.at(-1), { claude: summary, after: project });
  }
  seenByClaude = { token: projectToken, project };
  claudePanel.log(summary);
  flash(`AI: ${summary.replace(/[.\s]+$/, '')}.`);
  return { revision, open: timelinesOf(project).find(({ open }) => open), duration: cleanTime(total), next: 'Read get_project before the next edit.' };
}
async function changeForClaude(expected, id, summary, work) {
  await handsFree();
  claudeCanWork(true);
  sameRevision(expected);
  const entry = findEntry(id);
  if (!entry) throw new Error(`There is no item with id "${id}".`);
  if (entry.track.locked) throw new Error('This track is locked.');
  if (clipWork) throw new Error('Another clip is being worked on. Try again in a moment.');
  const currentGeneration = generation;
  clipWork = { id, label: summary, part: 0 };
  paintClipWork();
  renderInspector();
  let made;
  try { made = await work(entry); } finally { clipWork = undefined; status('Ready'); paintClipWork(); renderInspector(); }
  await handsFree();
  const now = currentGeneration === generation && findEntry(id);
  if (!now || now.clip !== entry.clip) throw new Error('Nothing was changed: the user changed this item meanwhile. Call get_project and try again.');
  const before = project;
  if (made.next) commit(made.next(now), selected, time, selectedClips, selectedCaptions);
  else replaceClip(now.clip, made.changes);
  if (project === before) return { revision, note: 'Nothing changed.' };
  Object.assign(undo.at(-1), { claude: summary, after: project });
  seenByClaude = { token: projectToken, project };
  claudePanel.log(summary);
  flash(`AI edit: ${summary}. Press Ctrl+Z to undo it.`);
  showAiEdit(before, made.created);
  return { revision, ...(made.created && { created: made.created }), ...(made.lost?.length && { lost_at_source_seconds: made.lost.map(cleanTime), note: 'It went out of sight there, and what follows it waits at that place.' }) };
}

const claudeRequests = {
  faces({ revision: expected, task: { id, hide, ...wish } }) {
    const { strength, color, ...touches } = wish;
    for (const name of Object.keys(touches)) if (!Object.hasOwn(faceTouches, name)) throw new Error(`There is no touch-up "${name}". Use ${Object.keys(faceTouches).join(', ')}.`);
    for (const [name, value] of Object.entries({ ...touches, ...(strength !== undefined && { strength }) })) if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${name} must be a number from 0 to 1.`);
    if (color !== undefined && !/^#[a-f\d]{6}$/i.test(color)) throw new Error('color must look like #c2506a.');
    if (hide !== undefined && hide !== 'no' && !Object.hasOwn(faceCovers, hide)) throw new Error('hide must be blur, mosaic or no.');
    return changeForClaude(expected, id, hide && hide !== 'no' ? 'Hide the faces' : 'Touch up the faces', async ({ clip, track }) => {
      if (track.kind !== 'video' || !clip.assetId || assets.get(clip.assetId)?.missing) throw new Error('This works only for a video or an image clip.');
      const wanted = { ...clip.face, ...wish, ...(hide !== undefined && { cover: hide === 'no' ? undefined : hide }) };
      return { changes: { face: cleanFace({ ...wanted, key: '0'.repeat(16) }) && cleanFace({ ...wanted, key: await facesOf(clip) }) } };
    });
  },
  behind({ revision: expected, task: { id, put, text } }) {
    if (!Object.hasOwn(behindPerson, put ?? '')) throw new Error(`put must be one of ${Object.keys(behindPerson).join(', ')}.`);
    if (put === 'text' && (typeof text !== 'string' || !text.trim() || text.length > 200)) throw new Error('Give the text, up to 200 letters.');
    return changeForClaude(expected, id, 'Put something behind the person', async (entry) => {
      if (entry.track.kind !== 'video' || !entry.clip.assetId) throw new Error('This works only for a video or an image clip.');
      const person = await cutPerson(entry.clip);
      const created = [];
      return { created, next(now) {
        const made = withPerson(now, { ...person, by: 'claude' }, put, text?.trim(), { by: 'claude' });
        created.push(made.middle.id, made.above.id);
        return made.next;
      } };
    });
  },
  follow({ revision: expected, task: { id, what, at, x, y, resize, part, corners, mask: number = 1 } }) {
    const place = { x, y };
    if (part !== undefined && !(what === 'frame' ? part === 'person' : what === 'item' && Object.hasOwn(followParts, part))) throw new Error('part must be head, body, left_hand or right_hand for item, and person for frame.');
    const placed = !part && (what === 'item' || what === 'frame');
    if (!['item', 'mask', 'frame', 'screen', 'stop'].includes(what)) throw new Error('what must be item, mask, frame, screen or stop.');
    if (corners !== undefined && (!Array.isArray(corners) || corners.length !== 4 || !corners.every((point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)) || !isFlat(corners))) throw new Error('corners takes four points [x, y] on the canvas (0-1): top left, top right, bottom right, bottom left.');
    if (what !== 'stop' && !(part && what === 'frame') && !Number.isFinite(at)) throw new Error('Give at, the second on the timeline where the spot can be seen.');
    if (placed && ![x, y].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) throw new Error('x and y must be from 0 to 1.');
    return changeForClaude(expected, id, what === 'stop' ? 'Stop following' : what === 'frame' ? 'Keep it in the middle' : 'Follow something', async (real) => {
      // Another mask than the first takes its place while it is worked on.
      const index = what === 'mask' || what === 'stop' ? number - 1 : 0;
      if (index && !real.clip.masks?.[index - 1]) throw new Error('There is no mask with this number.');
      const entry = index ? onMask(real, index) : real;
      const back = (made) => { if (!index) return made; const { mask, masks, keys } = swapMask({ ...entry.clip, ...made.changes }, index); return { ...made, changes: { mask, masks, keys } }; };
      if (what !== 'stop' && at !== undefined && (at < entry.start || at >= entry.end)) throw new Error('at must be a moment when this item is on screen.');
      if (what === 'stop') {
        if (entry.clip.pin) return { changes: unpinned(entry) };
        if (entry.clip.follow) return { changes: withFollow(entry, undefined, clamp(time, entry.start, entry.end - 0.01)) };
        if (!entry.clip.mask?.follow) throw new Error('This item follows nothing.');
        const { follow, ...mask } = maskNow(entry) ?? entry.clip.mask;
        return back({ changes: { mask } });
      }
      if (what === 'screen') {
        if (entry.track.kind !== 'video' || entry.track.id === mainTrackId) throw new Error('Put the app picture on a row above the shot first (add_clip with start and end).');
        const [width, height] = canvasSize(project, assets);
        const made = await pinToScreen(entry, at, corners?.map(([px, py]) => [px * width, py * height]));
        return { ...made, lost: made.lost.flat() };
      }
      if (what === 'item') {
        if (!['title', 'video'].includes(entry.track.kind) || entry.track.id === mainTrackId) throw new Error('Only text, stickers and clips above the main video can follow something. Use what "frame" for a main clip.');
        const { follow, lost } = part ? await followPart(entry, part, at) : await followSpot(entry, place, at);
        return { changes: withFollow(entry, { ...follow, ...(resize !== undefined && { resize }) }, at), lost };
      }
      if (what === 'mask' && isLayerKind(entry.track.kind)) {
        if (!entry.clip.mask) throw new Error('Give this layer a mask first, with its middle on what it should follow.');
        const made = await layerFollow(entry, at);
        if (resize !== undefined) made.changes.mask.follow.resize = resize;
        return back(made);
      }
      if (entry.track.kind !== 'video' || assets.get(entry.clip.assetId)?.kind !== 'video' || isFrozen(entry.clip)) throw new Error('This works only for a video clip.');
      if (what === 'frame') return part ? framePerson(entry) : frameFollow(entry, place, at);
      const made = await maskFollow(entry, sourceAt(entry, at));
      if (resize !== undefined) made.changes.mask.follow.resize = resize;
      return back(made);
    });
  },
  white({ revision: expected, task: { id, at, x, y } }) {
    if (![at, x, y].every(Number.isFinite) || x < 0 || x > 1 || y < 0 || y > 1) throw new Error('Give at, and x and y from 0 to 1.');
    return changeForClaude(expected, id, 'White balance', async (entry) => {
      if (entry.track.kind !== 'video' || assets.get(entry.clip.assetId)?.missing) throw new Error('This works only for a video or an image clip.');
      if (at < entry.start || at >= entry.end) throw new Error('at must be a moment when this clip is on screen.');
      const spot = sourceSpot(entry, { x, y }, at, sceneNow(), onScreen(at));
      if (!spot.inside || spot.x < 0 || spot.x > 1 || spot.y < 0 || spot.y > 1) throw new Error('That place is not on the picture of this clip.');
      const small = await bridge.pixels(entry.clip.assetId, mediaTime(entry, at));
      const { warmth, tint } = balanceFrom(entry, aroundSpot(small, spot, entry.clip.grade?.log), sourceAt(entry, at));
      return { changes: { ...keysWithout(entry.clip, ['color.warmth', 'color.tint']), color: { ...colorAdjustments(entry.clip), warmth, tint } } };
    });
  },
  match({ revision: expected, task: { id, like } }) {
    return changeForClaude(expected, id, 'Match the colors', async (entry) => {
      const other = findEntry(like);
      for (const item of [entry, other]) if (item?.track.kind !== 'video' || !item.clip.assetId) throw new Error('Both ids must be video or image clips.');
      const saved = await matchColor(like, entry);
      return { changes: { grade: { ...entry.clip.grade, lut: { ...saved, strength: 1 } } } };
    });
  },
  read({ from, to }) {
    claudeCanWork();
    const changes = seenByClaude?.token === projectToken && seenByClaude.project !== project ? changesBetween(seenByClaude.project, project) : [];
    seenByClaude = { token: projectToken, project };
    return { revision, playhead: cleanTime(aiReplay.home ?? time), selected_by_user: [...selectedClips, ...selectedCaptions],
      ...(levels.length && { open_inside: `The inside of the compound clip “${levels.at(-1).name}” is open, and this project is only what is in it. The user goes back to the whole video at the top of the timeline.` }),
      ...(changes.length && { user_changes_since_your_last_read: changes }), project: describeProject(project, assets, { from, to }) };
  },
  async edit({ revision: expected, summary, edits, assets: extra, heard, words }) {
    await handsFree();
    claudeCanWork(true);
    sameRevision(expected);
    addAssets(extra);
    if (edits.length === 1 && ['open_timeline', 'copy_timeline'].includes(edits[0]?.do)) return timelineForClaude(edits[0], summary);
    const before = project;
    const { project: next, created } = applyEdits(project, assets, edits, { transcripts: new Map(heard), words });
    const checked = await bridge.claude('check', next);
    if (project !== before || navigating) throw new Error('Nothing was changed: the user edited the project at the same moment. Call get_project and try again.');
    commit(checked, selected, time, selectedClips, selectedCaptions);
    if (project === before) return { revision, created, note: 'The project already looked like this, so nothing changed.' };
    Object.assign(undo.at(-1), { claude: summary, after: project });
    seenByClaude = { token: projectToken, project };
    for (const { id } of extra) loadArt(assets.get(id));
    const lost = next.transitions.length - project.transitions.length;
    const warnings = [...await wrappedLines(new Set([...created.flat(), ...edits.map(({ id }) => id)])),
      ...(lost > 0 ? [`${lost} transition${lost > 1 ? 's' : ''} did not fit and went away.`] : [])];
    claudePanel.log(summary);
    showAiEdit(before, created.flat());
    flash(`AI edit: ${summary.replace(/[.\s]+$/, '')}. Press Ctrl+Z to undo it.`);
    return { revision, created, duration: cleanTime(total), ...(warnings.length && { warnings }) };
  },
  async undo() {
    await handsFree();
    claudeCanWork(true);
    const last = undo.at(-1);
    if (!last?.claude || last.after !== project) throw new Error('Your last edit cannot be undone alone: something was changed after it, or there is none. Use edit_project to correct it.');
    aiReplay.stop();
    history(undo, redo);
    seenByClaude = { token: projectToken, project };
    claudePanel.log(`Undid: ${last.claude}`);
    return { undone: last.claude, revision };
  },
  async media({ assets: extra }) {
    await handsFree();
    claudeCanWork(true);
    addAssets(extra);
    const known = seenByClaude?.project === project;
    commit({ ...project, items: [...new Set([...project.items, ...extra.map(({ id }) => id)])] }, selected, time, selectedClips, selectedCaptions);
    if (known) seenByClaude = { token: projectToken, project };
    for (const { id } of extra) loadArt(assets.get(id));
    return { revision };
  },
  // Parts of this video as new projects. The main process keeps them, and this one does not change.
  async shorts({ revision: expected, parts, look, tall, assets: extra, heard }) {
    claudeCanWork();
    sameRevision(expected);
    addAssets(extra);
    const through = new Set(talkers(allEntries, assets).map(({ clip }) => clip.id));
    const transcripts = new Map(heard);
    return { projects: parts.map(({ from, to, name, edits }, index) => {
      const short = shortOf(project, assets, { start: from, end: to }, { rate: rate(), through, name, look, tall, transcripts });
      try { return edits?.length ? applyEdits(short, assets, edits, { transcripts }).project : short; }
      catch (error) { throw new Error(`Part ${index + 1}: ${error.message}`); }
    }) };
  },
  note({ text }) { claudePanel.log(text); flash(text); return {}; },
  ready() { claudeCanWork(true); return {}; },
  async project({ whole } = {}) {
    claudeCanWork();
    // An export shows the newest picture of every compound clip, so it waits for the drawing.
    const token = projectToken;
    const late = Date.now() + 45000;
    if (whole) notDrawn = undefined;
    while (whole && !levels.length && !notDrawn && nextStale(project, assets) && token === projectToken && Date.now() < late) {
      redrawCompounds();
      await new Promise((resolve) => { setTimeout(resolve, 200); });
    }
    claudeCanWork();
    if (whole && levels.length) throw new Error('The inside of a compound clip is open. Ask the user to go back to the whole video first, at the top of the timeline.');
    if (whole && nextStale(project, assets)) throw new Error(notDrawn ? 'A compound clip could not be drawn. Ask the user to open it and look at what is inside.' : 'A compound clip is still being drawn. Try again in a moment.');
    return { project };
  },
  async open({ id, name }) {
    await handsFree();
    if (document.querySelector('dialog[open]:not(#claude-dialog, #downloads-dialog)')) throw new Error('The user has a window open in Cutroom. Try again in a moment.');
    const before = projectToken;
    await projectAction(name ? 'new' : 'recent', id);
    if (projectToken === before || atHome) throw new Error('Cutroom could not open this project now.');
    if (name) commit({ ...project, name: String(name).trim().slice(0, 100) || project.name });
    return { name: project.name, revision };
  }
};

bridge?.onClaude('ask', async ({ id, action, args }) => {
  let answer;
  try { answer = { result: await claudeRequests[action](args) }; } catch (error) { answer = { error: message(error) }; }
  bridge.claude('answer', id, answer);
});

const exportPanel = createExportPanel({ bridge: { ...bridge, export: async (project, options) => await fontNotice.ready(project) ? bridge.export(project, options) : { canceled: true },
  exportSeveral: async (project, wanted) => await fontNotice.ready(wanted.map((one) => one.project ?? project)) ? bridge.exportSeveral(project, wanted) : { canceled: true } }, message, flash, chime,
  setSoundPart: (id, soundPart) => commit({ ...project, tracks: project.tracks.map((track) => track.id === id ? { ...track, soundPart } : track) }), ready() {
  if (levels.length) { flash('This is the inside of a compound clip. Go back to the whole video to export it.', true); return false; }
  const old = nextStale(project, assets);
  if (old) { flash(`“${old.name}” is still being drawn. Export when it is ready.`, true); notDrawn = undefined; redrawCompounds(); }
  return !old;
}, current() {
  pause();
  return { project: alone(project), timelines: everyTimeline(project), assets, entries: allEntries, selectedClips, total, time, range: cleanRange(project.range, total),
    showCheck: () => claudeChat.request('Check my video for problems and ideas. Use check_video, separate measured problems from suggestions, and do not edit anything.'),
    markers: (project.markers ?? []).filter(({ beat }) => !beat).map((mark) => mark.time).sort((a, b) => a - b) };
} });

// Fields where Space types a character or opens a list; anywhere else Space plays and pauses.
const typingField = 'textarea,select,[contenteditable],input:not([type=range],[type=checkbox],[type=radio],[type=color],[type=button])';
const spaceTakesPlayback = (event) => event.key === ' ' && shortcutKeys.commandFor(event) === 'play' && !event.ctrlKey && !event.metaKey && !event.altKey &&
  !atHome && ready && !document.querySelector('dialog[open]') && $('project-menu').hidden && !event.target.closest(typingField);

function shortcuts(event) {
  if (event.defaultPrevented) return;
  if (spaceTakesPlayback(event)) {
    // Stop the focused button, checkbox or slider from also reacting to Space.
    event.preventDefault();
    if (!event.repeat && !sourceViewer.command('play') && !cutView.command('play')) togglePlayback();
    return;
  }
  if (event.repeat && event.key === ' ') return;
  const key = event.key.toLowerCase();
  const wanted = shortcutKeys.commandFor(event);
  if (key === 'escape' && clipMenu.opened) { clipMenu.close(); return; }
  if (key === 'escape' && !$('project-menu').hidden) {
    projectMenu(false);
    $('project-button').focus();
    return;
  }
  if (document.querySelector('dialog[open]') || !ready) return;
  if (key === 'escape' && !event.target.matches(typingField)) {
    if (dragTools.current !== 'normal') return dragTools.choose('normal');
    if (cutView.opened) return cutView.close();
    if (sourceViewer.active) return sourceViewer.close();
  }
  const command = event.ctrlKey || event.metaKey;
  // Text selected in the chat is copied as text.
  if (wanted === 'copy' && String(getSelection())) return;
  if (atHome) {
    if (['new', 'open'].includes(wanted)) { event.preventDefault(); projectAction(wanted); }
    return;
  }
  // Sliders and checkboxes keep their own keys but still let Ctrl shortcuts through.
  if (event.target.matches(command ? typingField : 'input,textarea,select,[contenteditable]') &&
      !(wanted === 'save' && event.target.closest('#caption-edit'))) return;
  // While the cameras are shown, the numbers belong to them.
  if (cameraPanel.open && /^(Digit|Numpad)[1-9]$/.test(event.code) && !command && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) switchTo(Number(event.code.at(-1)) - 1, { whole: event.shiftKey });
    return;
  }
  if (!sourceViewer.active && cutView.command(wanted, event)) { event.preventDefault(); return; }
  // Holding a key down repeats steps, but nothing that changes a lot at once.
  if (!wanted || event.repeat && !['previous-frame', 'next-frame', 'previous-cut', 'next-cut', 'slip-back', 'slip-on', 'previous-key', 'next-key', 'zoom-in', 'zoom-out', 'undo', 'redo'].includes(wanted)) return;
  event.preventDefault();
  if (!sourceViewer.command(wanted)) actions[wanted]();
}
const actions = {
  play: togglePlayback, backward: () => shuttle(-1), stop: pause, forward: () => shuttle(1), 'previous-frame': () => step(-1), 'next-frame': () => step(1),
  'previous-cut': () => cut(-1), 'next-cut': () => cut(1), start: () => seek(0), end: () => seek(total),
  split, 'remove-left': () => removeSide('in'), 'remove-right': () => removeSide('out'), 'mark-in': () => mark('in'), 'mark-out': () => mark('out'),
  'source-insert': () => insertSource('insert'), 'source-overwrite': () => insertSource('overwrite'), 'source-top': () => insertSource('top'), 'source-fit': () => insertSource('fit'), 'show-source': () => showSource(),
  'cut-here': cutToPlayhead, 'cut-view': toggleCutView, join: () => join(false),
  'slip-back': () => slipSelected(-1), 'slip-on': () => slipSelected(1), freeze: freezeFrame, 'close-gap': () => closeGapAt(time), 'close-all-gaps': () => closeGapAt(time, 'all'), delete: removeClip,
  'select-all': () => selectAll(), 'select-after': () => selectAll(time), group: groupSelected, ungroup: ungroupSelected,
  cut: cutClips, copy: copyClips, paste: pasteHere, duplicate: duplicateClips, 'copy-look': copyLook, 'paste-look': () => pasteLook(),
  compound: createCompound, 'undo-compound': undoCompound, off: switchSelected, extract: detachAudio, 'range-start': () => markRange('start'), 'range-end': () => markRange('end'), 'range-around': rangeAround, 'range-clear': clearRange,
  'previous-key': () => keyframePanel.step(-1), 'next-key': () => keyframePanel.step(1), marker: toggleMarker, record, 'record-screen': recordScreen,
  guides: () => guides.toggle(), scopes: () => scopes.toggle(), compare: () => compare.toggle(), cameras: () => toggleCameras(),
  'zoom-in': () => $('zoom-in').click(), 'zoom-out': () => $('zoom-out').click(), 'zoom-fit': () => $('zoom-fit').click(), fullscreen: () => $('fullscreen').click(),
  snap: () => { $('snap').click(); flash(`Snapping is ${$('snap').classList.contains('is-on') ? 'on' : 'off'}.`); },
  'scrub-sound': () => listening.toggleScrub(),
  search: () => commandSearch.open(), undo: () => history(undo, redo), redo: () => history(redo, undo), edits: () => editList.toggle(), 'second-screen': () => secondScreen.toggle(), 'keep-state': () => editList.keep(), import: () => performImport(() => bridge.import(audioLibrary)),
  save: () => projectAction('save'), 'save-as': () => projectAction('save-as'), new: () => projectAction('new'), open: () => projectAction('open'), shortcuts: () => shortcutKeys.open()
};

$('project-button').addEventListener('click', () => projectMenu($('project-menu').hidden, true));
$('project-button').addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') { event.preventDefault(); projectMenu(true, true); }
});
$('project-menu').addEventListener('click', (event) => {
  const action = event.target.closest('[data-project]')?.dataset.project;
  if (action) projectAction(action);
});
$('project-menu').addEventListener('keydown', (event) => {
  const items = [...$('project-menu').querySelectorAll('button')];
  const direction = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
  if (direction) {
    event.preventDefault();
    items[(items.indexOf(event.target) + direction + items.length) % items.length].focus();
  }
});
document.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('.project-control')) projectMenu(false);
  if (!event.target.closest('#marker-card')) closeMarker();
});
// The timeline does not take focus on click, so leave the text field here or Ctrl+C would still copy from it.
// The same goes for a file in the library and the Delete key.
$('timeline').addEventListener('pointerdown', () => {
  if (document.activeElement?.matches(typingField) || $('media-grid').contains(document.activeElement)) document.activeElement.blur();
}, true);
document.addEventListener('keydown', shortcuts);
// Buttons fire their click on Space keyup, so swallow that too when Space is playback.
document.addEventListener('keyup', (event) => { if (spaceTakesPlayback(event)) event.preventDefault(); });
$('project-home').addEventListener('click', (event) => {
  const button = event.target.closest('[data-home]');
  if (button?.dataset.home === 'record') recordScreen();
  else if (button) projectAction(button.dataset.home, button.dataset.id);
});
$('retry-save').addEventListener('click', () => projectAction('save'));
$('recover-save').addEventListener('click', () => projectAction('save-as'));
$('import').addEventListener('click', () => performImport(() => bridge.import(audioLibrary)));
const mediaPanel = document.querySelector('.media-panel');
$('add-selected-media').addEventListener('click', () => add(selectedMediaIds()));
mediaPanel.addEventListener('click', (event) => {
  if (event.target.closest('.media-card, button') || !selectedSources.size) return;
  selectedSources.clear();
  paintMediaSelection();
});
$('media-grid').addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault();
    for (const id of mediaView.ids) selectedSources.add(id);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    selectedSources.clear();
  } else if (selectedSources.size && shortcutKeys.commandFor(event) === 'delete') {
    event.preventDefault();
    event.stopPropagation();
    return removeSources();
  } else return;
  paintMediaSelection();
});
mediaPanel.addEventListener('dragover', (event) => {
  if (event.dataTransfer.types.includes('Files')) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    mediaPanel.classList.add('drag-over');
  }
});
mediaPanel.addEventListener('dragleave', (event) => {
  if (!mediaPanel.contains(event.relatedTarget)) mediaPanel.classList.remove('drag-over');
});
mediaPanel.addEventListener('drop', (event) => {
  event.preventDefault();
  mediaPanel.classList.remove('drag-over');
  if (event.dataTransfer.files.length) importFiles(Array.from(event.dataTransfer.files));
});
document.addEventListener('dragover', (event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); });
document.addEventListener('drop', (event) => event.preventDefault());

$('undo').addEventListener('click', () => history(undo, redo));
$('redo').addEventListener('click', () => history(redo, undo));
$('split').addEventListener('click', split);
$('crop').addEventListener('click', () => {
  if (pictureControls.cropping) setCropMode(false);
  else openCrop();
});
$('reverse').addEventListener('click', reverseSelected);
$('work-cancel').addEventListener('click', () => { stopSpeech = clipWork?.id === 'speech'; bridge.cancelWork(); });
for (const [id, key, label] of [['steady', 'steady', 'Stabilizing'], ['noise', 'noise', 'Less noise'], ['flicker', 'flicker', 'Less flicker']])
  $(id).addEventListener('change', ({ target }) => reworkClip((work) => ({ ...work, [key]: target.type === 'checkbox' ? target.checked : Number(target.value) }), label));
// Four times the frames for very slow parts, twice as many for the rest.
$('smooth-slow').addEventListener('change', ({ target }) => reworkClip((work, clip) => ({ ...work,
  smooth: target.checked ? Math.min(...(clip.curve ?? [{ speed: clipSpeed(clip) }]).map(({ speed }) => speed)) < 0.34 ? 4 : 2 : undefined }), 'Smooth slow motion'));
$('marker').addEventListener('click', toggleMarker);
$('record').addEventListener('click', record);
$('mark-beats').addEventListener('click', markBeats);
$('cuts-to-beats').addEventListener('click', () => cutMenu.toBeats(selected));
$('detach-audio').addEventListener('click', detachAudio);
$('separate-sound').addEventListener('change', ({ target }) => { target.blur(); separateSound(target.value).finally(paintSeparate); });
$('save-cover').addEventListener('click', async () => {
  pause();
  status('Saving the cover image…', true);
  try {
    const result = await bridge.saveCover(project, Math.min(time, Math.max(0, total - 0.001)), true);
    if (!result.canceled) flash(`Saved ${result.name}.`);
  } catch (error) { flash(message(error), true); }
  finally { status('Ready'); }
});
$('picture-place').addEventListener('change', (event) => {
  const entry = currentEntry();
  if (entry?.track.kind !== 'video' || !event.target.value) return;
  const { angle, opacity, flipX, flipY } = transformAt(entry.clip, keyframeTime(entry));
  replaceClip(entry.clip, { ...keysWithout(entry.clip, ['x', 'y', 'scale', 'tall', 'left', 'right', 'top', 'bottom']), transform: { ...placement(entry, event.target.value), angle, opacity, flipX, flipY } });
});
$('zoom-fields').addEventListener('change', (event) => {
  event.stopPropagation();
  const entry = currentEntry();
  const field = event.target;
  const key = field.dataset.zoom;
  if (entry?.clip.preset !== 'zoom' || !key) return;
  if (Number.isFinite(field.valueAsNumber)) changeZoom(entry, { [key]: field.valueAsNumber / (field.dataset.percent === undefined ? 1 : 100) });
  renderInspector();
});
function changeZoom(entry, changes) {
  if (['x', 'y'].some((key) => key in changes)) {
    setValues(entry, Object.fromEntries(Object.entries(changes).map(([key, value]) => [`zoom.${key}`, Number(clamp(value, ...zoomProperties[key]).toFixed(4))])));
    return;
  }
  const before = layerZoom(entry.clip);
  const zoom = { ...before, ...changes };
  // In and out stay alike until the user gives them different times.
  if (changes.ramp > 0 && before.release === before.ramp) zoom.release = changes.ramp;
  replaceClip(entry.clip, { zoom: Object.fromEntries(Object.entries(zoomProperties)
    .map(([key, range]) => [key, Number(clamp(zoom[key], ...range).toFixed(4))])) });
}
const zoomPoint = $('zoom-point');
zoomPoint.addEventListener('pointerdown', (event) => {
  const entry = currentEntry();
  if (!entry || event.button !== 0) return;
  event.preventDefault();
  zoomDrag = { id: event.pointerId, entry, rect: $('monitor-frame').getBoundingClientRect() };
  zoomPoint.setPointerCapture(event.pointerId);
});
zoomPoint.addEventListener('pointermove', (event) => {
  if (zoomDrag?.id !== event.pointerId) return;
  const { rect } = zoomDrag;
  zoomDrag.point = { x: clamp((event.clientX - rect.left) / rect.width, 0, 1), y: clamp((event.clientY - rect.top) / rect.height, 0, 1) };
  placeZoomPoint(zoomDrag.point);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) zoomPoint.addEventListener(type, (event) => {
  if (zoomDrag?.id !== event.pointerId) return;
  const { entry, point } = zoomDrag;
  zoomDrag = undefined;
  if (type === 'pointerup' && point) changeZoom(entry, point);
  paintPictureControls();
});
$('transition-style').addEventListener('change', refreshTransitionLimit);
$('transition-form').addEventListener('submit', (event) => {
  event.preventDefault();
  applyTransition(false);
});
$('transition-remove').addEventListener('click', () => applyTransition(true));
$('transition-everywhere').addEventListener('click', applyTransitionEverywhere);
$('audio-fade-fields').addEventListener('change', (event) => {
  if (!selected) return;
  changeFade(selected, event.target.dataset.fade, event.target.valueAsNumber);
  renderInspector();
});
$('delete').addEventListener('click', removeClip);
$('play').addEventListener('click', togglePlayback);
$('monitor-frame').addEventListener('dblclick', () => $('fullscreen').click());
$('previous-cut').addEventListener('click', () => cut(-1));
$('next-cut').addEventListener('click', () => cut(1));
$('previous-frame').addEventListener('click', () => step(-1));
$('next-frame').addEventListener('click', () => step(1));
$('preview-audio').addEventListener('click', () => {
  audio.muted = !audio.muted;
  audioPreview.setMuted(audio.muted);
  setIcon($('preview-audio'), audio.muted ? 'volume-off' : 'volume');
  title($('preview-audio'), audio.muted ? 'Unmute preview' : 'Mute preview');
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !document.fullscreenElement) return;
  event.preventDefault();
  event.stopPropagation();
  document.exitFullscreen().catch(() => {});
}, true);
// The time beside the play button becomes a field when it is clicked.
$('current-time').addEventListener('click', () => {
  if (!ready || atHome || !total) return;
  pause();
  const button = $('current-time');
  const field = Object.assign(document.createElement('input'), { type: 'text', className: 'time-typed', value: button.textContent, spellcheck: false });
  field.setAttribute('aria-label', 'Go to this time');
  let done = false;
  const close = (go) => {
    if (done) return;
    done = true;
    const wanted = go && field.value !== button.textContent ? timeFrom(field.value, rate(), time) : undefined;
    const unread = go && wanted === undefined && field.value !== button.textContent && field.value.trim();
    field.remove();
    button.hidden = false;
    if (wanted !== undefined) { seek(Math.round(wanted * rate()) / rate()); timeline.updateTime(time, true); }
    else if (unread) flash('Type a time like 12.5, 1:30 or 00:07:10.', true);
  };
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close(event.key === 'Enter');
  });
  field.addEventListener('blur', () => close(true));
  button.hidden = true;
  button.before(field);
  field.select();
});
$('fullscreen').addEventListener('click', () => {
  const change = document.fullscreenElement ? document.exitFullscreen() : $('monitor').requestFullscreen();
  change.catch((error) => flash(message(error), true));
});
$('relink').addEventListener('click', () => { const entry = currentEntry(); if (entry) relink(entry.clip.assetId); });
$('move-left').addEventListener('click', () => moveOne(-1));
$('move-right').addEventListener('click', () => moveOne(1));
$('ripple-other').addEventListener('change', (event) => commit({ ...project, rippleOthers: event.target.checked }));
function canvasMenu(open) {
  $('canvas-settings').hidden = !open;
  $('canvas-button').setAttribute('aria-expanded', String(open));
  if (project) backgroundPicker.show(undefined, open);
}
$('canvas-button').addEventListener('click', () => {
  const open = $('canvas-settings').hidden;
  canvasMenu(open);
  if (open) $('canvas-mode').focus();
});
$('canvas-settings').addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  canvasMenu(false);
  $('canvas-button').focus();
});
// The click that opens it from the library must not close it again.
document.addEventListener('pointerdown', (event) => { if (!event.target.closest('.canvas-holder')) canvasMenu(false); }, true);
$('canvas-mode').addEventListener('change', (event) => {
  commit({ ...project, canvas: { ...project.canvas, mode: event.target.value } });
});
$('canvas-rate').append(...frameRates.map((value) => new Option(value, value)));
$('canvas-rate').addEventListener('change', (event) => commit({ ...project, fps: event.target.value === 'auto' ? undefined : Number(event.target.value) }));
for (const dimension of ['width', 'height']) {
  const field = $(`canvas-${dimension}`);
  field.addEventListener('change', () => {
    const value = field.valueAsNumber;
    if (Number.isFinite(value)) commit({
      ...project, canvas: { ...project.canvas, [dimension]: Math.round(clamp(value, 16, 4096) / 2) * 2 }
    });
    field.value = project.canvas[dimension];
  });
}
const curveEntry = () => { const entry = currentEntry(); return entry && !entry.track.locked && entry.clip.assetId ? entry : undefined; };
curveEntry.source = (entry) => sourceAt(entry, time);
const speedCurve = createSpeedCurve({ getEntry: curveEntry, getTime: () => time, change(clip, changes) {
  // What was on screen stays on screen while the clip gets longer or shorter.
  const entry = findEntry(clip.id);
  const source = clamp(sourceAt(entry, time), clip.in, clip.out);
  const next = { ...clip, ...changes };
  replaceClip(clip, changes, time >= entry.start && time <= entry.end ? entry.start + elapsedAt(next, source) : undefined);
  renderInspector();
} });
function changeSpeed(speed) {
  const entry = currentEntry();
  if (!entry || entry.track.locked) return;
  const { clip, start } = entry;
  if (Number.isFinite(speed) && speed >= speedLimits[0] && speed <= speedLimits[1])
    replaceClip(clip, { speed, curve: undefined }, start + (clamp(sourceAt(entry, time), clip.in, clip.out) - clip.in) / speed);
  else flash('Choose a speed between 0.1× and 10×.', true);
  renderInspector();
}
$('speed').addEventListener('input', () => paintSpeed(speedOf($('speed'))));
$('speed').addEventListener('change', () => changeSpeed(speedOf($('speed'))));
$('speed-duration').addEventListener('change', ({ target }) => { const clip = currentEntry()?.clip; if (clip) changeSpeed((clip.out - clip.in) / target.valueAsNumber); });
$('moving-pace').addEventListener('input', () => paintMovingPace(speedOf($('moving-pace'))));
$('moving-pace').addEventListener('change', () => changeMoving({ pace: speedOf($('moving-pace')) }));
$('moving-play').addEventListener('change', ({ target }) => changeMoving(target.value === 'still' ? undefined : { once: target.value === 'once' }));
$('change-pitch').addEventListener('click', () => {
  const entry = currentEntry();
  if (!entry || entry.track.locked) return;
  replaceClip(entry.clip, { preservePitch: entry.clip.preservePitch === false });
  renderInspector();
});
$('speed-reset').addEventListener('click', () => {
  const entry = currentEntry();
  if (!entry || entry.track.locked) return;
  const { clip, start } = entry;
  if (isMoving(clip, assets.get(clip.assetId))) return changeMoving({ pace: 1, once: false });
  replaceClip(clip, { speed: 1, curve: undefined, preservePitch: true }, start + clamp(sourceAt(entry, time), clip.in, clip.out) - clip.in);
  renderInspector();
});
// A short note beside the pointer while something is dragged.
function showTip(text, event) {
  const tip = $('drag-tip');
  tip.hidden = !text;
  tip.textContent = text;
  if (event) Object.assign(tip.style, { left: `${Math.min(event.clientX + 12, innerWidth - 90)}px`, top: `${event.clientY - 30}px` });
}
// The volume line of a clip after a drag. The points are [seconds of the clip, volume].
function changeVolume(id, points, moved) {
  const entry = findEntry(id);
  if (!entry || entry.track.locked) return;
  const { clip } = entry;
  if (!clip.keys?.volume) return replaceClip(clip, { volume: points[0][1] });
  const volume = clip.keys.volume.map((point, index) => ({ ...point, value: points[index][1], ...(index === moved && { time: cleanTime(clamp(sourceAfter(clip, points[index][0]), clip.in, clip.out)) }) }));
  if (moved !== undefined) chosenKey = { id, time: volume[moved].time, names: ['volume'] };
  // The playhead goes along with the point, so Delete and Ctrl+C mean this point.
  replaceClip(clip, { keys: { ...clip.keys, volume } }, moved === undefined ? time : clamp(entry.start + elapsedAt(clip, volume[moved].time), 0, total));
}
function toggleVolumePoint(id, elapsed, index) {
  const entry = findEntry(id);
  if (!entry || entry.track.locked) return;
  const { clip } = entry;
  const source = index === undefined ? cleanTime(clamp(sourceAfter(clip, elapsed), clip.in, clip.out)) : clip.keys.volume[index].time;
  const next = index === undefined ? putKeys(clip, source, { volume: valueNow(clip, 'volume', source) }) : dropKeys(clip, source, ['volume']);
  chosenKey = index === undefined ? { id, time: source, names: ['volume'] } : null;
  replaceClip(clip, { keys: undefined, ...next }, index === undefined ? clamp(entry.start + elapsedAt(clip, source), 0, total) : time);
}

// The keyframes of one moment on the timeline.
function chooseKey(id, source, names) {
  const entry = findEntry(id);
  if (!entry) return;
  if (selected !== id || selectedClips.size > 1) select(id);
  chosenKey = { id, time: source, names };
  seek(entry.start + elapsedAt(entry.clip, source));
  timeline.render(state());
}
function moveKey(id, from, to) {
  const entry = findEntry(id);
  if (!entry || entry.track.locked) return;
  chosenKey = { id, time: to };
  replaceClip(entry.clip, { keys: undefined, ...moveKeys(entry.clip, from, to) }, clamp(entry.start + elapsedAt(entry.clip, to), 0, total));
}
const chosenNames = (clip) => keysAt(clip, chosenKey.time).filter((name) => !chosenKey.names || chosenKey.names.includes(name));
const keyEntry = () => { const entry = chosenKey && findEntry(chosenKey.id); return entry && selected === chosenKey.id && sameMoment(keyframeTime(entry), chosenKey.time) && chosenNames(entry.clip).length ? entry : undefined; };
function removeKey(entry) {
  if (entry.track.locked) return blockedEdit(entry.track);
  const { time: at } = chosenKey;
  const next = dropKeys(entry.clip, at, chosenNames(entry.clip));
  chosenKey = null;
  replaceClip(entry.clip, { keys: undefined, ...next });
}
function copyKey(entry) {
  const { clip } = entry;
  copiedKeys = Object.fromEntries(chosenNames(clip).map((name) => [name, clip.keys[name].find((point) => sameMoment(point.time, chosenKey.time))]));
  flash('Copied the keyframe. Move the playhead and press Ctrl+V.');
}
function pasteKey() {
  const entry = currentEntry();
  if (!entry || entry.track.locked || time < entry.start || time > entry.end) return flash('Select an item and put the playhead on it first.', true);
  const limits = keyLimits(entry.clip, entry.track.kind === 'audio');
  const values = Object.fromEntries(Object.entries(copiedKeys).filter(([name]) => limits[name]).map(([name, { value }]) => [name, value]));
  if (!Object.keys(values).length) return flash('This item has none of these settings.', true);
  const source = keyframeTime(entry);
  const next = putKeys(entry.clip, source, values);
  for (const name of Object.keys(values)) {
    const { ease: old, ...point } = next.keys[name].find((item) => sameMoment(item.time, source));
    next.keys[name] = next.keys[name].map((item) => sameMoment(item.time, source) ? { ...point, ...(copiedKeys[name].ease !== undefined && { ease: copiedKeys[name].ease }) } : item);
  }
  chosenKey = { id: entry.clip.id, time: source };
  replaceClip(entry.clip, { keys: undefined, ...next });
}
// Sliders show their result while they move.
$('layer-settings').addEventListener('input', ({ target }) => {
  const entry = currentEntry();
  const name = { 'layer-intensity': 'intensity', 'layer-opacity': 'opacity', 'layer-pace': 'pace' }[target.id];
  if (!name || !isLayerKind(entry?.track.kind) || entry.track.locked) return;
  if (name === 'pace') paintPace(target.valueAsNumber); else slide(target, target.valueAsNumber);
  draftColor(entry, { [name]: target.valueAsNumber / 100 });
});
$('layer-settings').addEventListener('change', (event) => {
  const entry = currentEntry();
  if (!isLayerKind(entry?.track.kind)) return;
  const { id, value, valueAsNumber } = event.target;
  if (id === 'layer-preset' && Object.hasOwn(layerPresets[entry.track.kind], value)) replaceClip(entry.clip, { ...keysWithout(entry.clip, ['zoom', 'color']), preset: value });
  else if (id === 'layer-intensity') setValues(entry, { intensity: clamp(valueAsNumber / 100, 0, 1) });
  else if (id === 'layer-opacity') setValues(entry, { opacity: clamp(valueAsNumber / 100, 0, 1) });
  else if (id === 'layer-ink') replaceClip(entry.clip, { ink: value });
  else if (id === 'layer-edge') replaceClip(entry.clip, { edge: value === 'bottom' ? 'bottom' : undefined });
  else if (id === 'layer-pace') replaceClip(entry.clip, { pace: valueAsNumber === 100 ? undefined : clamp(valueAsNumber / 100, ...paceLimits) });
  renderInspector();
});
// The round arrow of a section puts its settings back.
$('inspector-content').addEventListener('click', (event) => {
  const name = event.target.closest('[data-clear]')?.dataset.clear;
  if (!name) return;
  event.preventDefault();
  const entry = currentEntry();
  if (!entry || entry.track.locked) return;
  const { clip } = entry;
  if (name === 'layer') replaceClip(clip, { ...keysWithout(clip, ['intensity', 'opacity', 'zoom']), intensity: 1, opacity: undefined, pace: undefined, ...(clip.preset === 'zoom' && { zoom: undefined }) });
  else if (name === 'sound') replaceClip(clip, { ...keysWithout(clip, ['volume']), volume: 1, fadeIn: undefined, fadeOut: undefined });
  else titleEditor.reset(name);
  renderInspector();
});
const colorOf = ({ valueAsNumber, dataset }) => ({ [`color.${dataset.color}`]: clamp(valueAsNumber / 100, ...colorProperties[dataset.color]) });
$('color-settings').addEventListener('input', ({ target }) => {
  const entry = colorEntry();
  if (!entry || !target.dataset.color) return;
  paintColor(target, target.valueAsNumber);
  draftColor(entry, { color: withRest(clipAt(entry.clip, keyframeTime(entry)), colorOf(target)).color });
});
// Shows a change while the mouse still holds it.
function draftColor(entry, change) {
  if (time < entry.start || time >= entry.end) return;
  pause();
  draftClip(entry, change);
}
useLuts(bridge.readLut, () => picturePreview.redraw());
useFaces(async (key) => { const bytes = await bridge.readFaces(key); return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); }, () => picturePreview.redraw());
// Lets the user click a place of the selected clip and gives the pixels there, as they are before its grade, or before all its color.
async function readColor(hint, options) {
  const entry = colorEntry();
  if (!entry) return undefined;
  pause();
  if (time < entry.start || time >= entry.end) seek(entry.start);
  const { id } = entry.clip;
  const place = await pickPlace({ hint: `${hint} Esc stops.`, status });
  const now = place && colorEntry();
  if (now?.clip.id !== id || !picturePreview.drawn) return undefined;
  const pixels = pixelsAt(picturePreview.drawn, now, place, options);
  if (!pixels?.some((value, index) => index % 4 === 3 && value > 250)) { flash('Click on the picture of this clip.', true); return undefined; }
  return { entry: now, pixels };
}
// What makes a gray of these pixels, with the saturation that the clip has now.
function balanceFrom(entry, pixels, moment = keyframeTime(entry)) {
  const seen = usable(pixels);
  if (seen.length < pixels.length / 4 * 0.15) throw new Error('That place is burnt out or black, so its color cannot be read. Choose something gray, or white that is not pure white.');
  const color = [0, 1, 2].map((channel) => seen.reduce((sum, point) => sum + point[channel], 0) / seen.length);
  const found = whiteBalance(color, colorAdjustments(clipAt(entry.clip, moment)).saturation);
  return { ...found, note: found.left > 0.02 ? `Warmth and Tint go only this far. It stays a little ${found.toward}. A second color setting, such as an adjustment layer above, can do the rest.` : '' };
}
$('white-pick').addEventListener('click', async () => {
  const read = await readColor('Click something that should be white or gray.', { before: true });
  if (!read) return;
  try {
    const { warmth, tint, note } = balanceFrom(read.entry, read.pixels);
    setValues(read.entry, { 'color.warmth': warmth, 'color.tint': tint });
    renderInspector();
    flash(note || 'White and gray have no color cast now.');
  } catch (error) { flash(message(error), true); }
});
const gradePanel = createGradePanel({ getEntry: colorEntry, flash: (error) => flash(message(error), true),
  eye: { note: (text) => flash(text), look: (index) => { const entry = colorEntry(); compare.showPick(entry && index !== undefined ? { id: entry.clip.id, index } : undefined); }, looked: () => compare.pick?.index,
    async pickColor() { const read = await readColor('Click a color in the picture.'); return read && pickFrom(read.pixels); } },
  draft(grade) { const entry = colorEntry(); if (entry) draftColor(entry, { grade }); },
  save(grade) { const entry = colorEntry(); if (entry) replaceClip(entry.clip, { grade }); renderInspector(); },
  luts: { list: bridge.listLuts, choose: bridge.chooseLut, match: matchColor } });

// Makes a LUT that brings the selected clip to the color another clip shows.
async function matchColor(otherId, mine = colorEntry()) {
  const reference = otherId.startsWith('reference ') && otherId.slice(10);
  const other = reference || findEntry(otherId);
  if (!mine || !other) throw new Error('Choose two clips to match.');
  const look = async (entry, grade) => {
    const moment = clamp(time, entry.start + 0.05, Math.max(entry.start + 0.05, entry.end - 0.1));
    const pixels = await bridge.pixels(entry.clip.assetId, mediaTime(entry, time >= entry.start && time < entry.end ? moment : (entry.start + entry.end) / 2));
    return recolorPixels(pixels, { ...entry.clip, grade });
  };
  const { lut, ...own } = mine.clip.grade ?? {};
  const [from, to] = await Promise.all([look(mine, own), reference ? compare.references.pixels(reference) : look(other, other.clip.grade)]);
  return bridge.saveLut({ ...matchGrid(from, to), title: `Like ${reference ? compare.references.nameOf(reference) : assets.get(other.clip.assetId).name}`.slice(0, 80) });
}
// The picture at the playhead with its color, to be kept for comparing. Texts would only be in the way.
function referenceShot() {
  if (!visuals.some(({ start, end, track }) => track.kind === 'video' && time >= start && time < end)) { flash('Move the playhead to a picture first.', true); return undefined; }
  const minutes = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
  return { name: `${project.name.slice(0, 45)} ${minutes}`, time, project: { ...project, captions: [], tracks: project.tracks.filter(({ kind }) => kind !== 'title') } };
}
async function matchReference(id) {
  const entry = pictureEntry();
  if (!entry) { flash('Select the clip that should take over its color first.', true); return; }
  const lut = await matchColor(`reference ${id}`, entry);
  await gradePanel.refreshLuts();
  const now = findEntry(entry.clip.id);
  if (!now || now.track.locked) return;
  replaceClip(now.clip, { grade: { ...now.clip.grade, lut: { ...lut, strength: 1 } } });
  flash('The clip has the color of the reference now. Under Adjust, LUTs and color match, you set how strong.');
}
$('color-settings').addEventListener('change', ({ target }) => {
  const entry = colorEntry();
  if (!entry || !target.dataset.color) return;
  setValues(entry, colorOf(target));
  renderInspector();
});
// A double click puts one slider back.
$('color-settings').addEventListener('dblclick', ({ target }) => {
  const entry = colorEntry();
  if (entry && target.dataset.color) setValues(entry, { [`color.${target.dataset.color}`]: neutralColor[target.dataset.color] });
});
$('color-reset').addEventListener('click', () => { const entry = colorEntry(); if (entry) replaceClip(entry.clip, { ...keysWithout(entry.clip, ['color']), color: undefined, grade: undefined }); });
$('color-auto').addEventListener('click', async () => {
  const entry = pictureEntry();
  if (!entry) return;
  const { id, assetId } = entry.clip;
  try {
    const color = balancedColor(await bridge.measure(assetId, mediaTime(entry, clamp(time, entry.start, entry.end - 0.05)), entry.clip.grade?.log));
    const now = findEntry(id);
    if (now && !now.track.locked) replaceClip(now.clip, { ...keysWithout(now.clip, ['color']), color });
  } catch (error) { flash(message(error), true); }
});
$('color-everywhere').addEventListener('click', () => {
  const entry = pictureEntry();
  if (!entry) return;
  const { color, grade } = clipAt(entry.clip, keyframeTime(entry));
  let count = 0;
  const tracks = project.tracks.map((track) => track.kind !== 'video' || track.locked ? track : { ...track, clips: track.clips.map((clip) => {
    count++;
    // The clip itself keeps its moving color.
    if (clip.id === entry.clip.id) return clip;
    const { color: old, grade: before, ...rest } = stillKeys(clip, ['color']);
    return { ...rest, ...(color && { color }), ...(grade && { grade }) };
  }) });
  commit({ ...project, tracks });
  flash(`${count} ${count === 1 ? 'clip has' : 'clips have'} this color now.`);
});
$('clip-audio').addEventListener('change', () => {
  const entry = currentEntry();
  if (entry) replaceClip(entry.clip, { muted: !entry.clip.muted });
});
const voiceCards = createChoiceCards($('voice-cards'), { key: 'stars-voices', label: 'voices', draw(id, name) { return Object.assign(document.createElement('span'), { textContent: name, className: 'word-card' }); },
  choose(id) { if ($('voice-everywhere').checked) voiceEverywhere(id || undefined); else finishVoice({ voiceEffect: id || undefined }); } });
// Every clip that can be heard gets the same voice, as one step to undo.
async function voiceEverywhere(voiceEffect) {
  const wanted = () => allEntries.filter(({ clip, track }) => ['video', 'audio'].includes(track.kind) && !track.locked && !isFrozen(clip) && !clip.muted && assets.get(clip.assetId)?.hasAudio && !assets.get(clip.assetId).missing);
  if (cleaning) return;
  cleaning = true;
  renderInspector();
  status('Changing the sound…', true);
  try {
    const files = new Map(wanted().map(({ clip }) => { const variant = soundVariant({ ...clip, voiceEffect }); return [`${clip.assetId} ${variant}`, [clip.assetId, variant]]; }));
    for (const [asset, variant] of files.values()) if (variant) await bridge.voice(asset, variant);
    const ids = new Set(wanted().filter(({ clip }) => { const variant = soundVariant({ ...clip, voiceEffect }); return !variant || files.has(`${clip.assetId} ${variant}`); }).map(({ clip }) => clip.id));
    commit({ ...project, tracks: project.tracks.map((track) => ({ ...track, clips: track.clips.map((clip) => ids.has(clip.id) ? { ...clip, voiceEffect } : clip) })) });
    flash(`${ids.size} ${ids.size === 1 ? 'clip has' : 'clips have'} this voice now.`);
    status('Ready');
  } catch (error) { status('Ready'); flash(message(error), true); }
  cleaning = false;
  refresh();
}
$('level-sound').addEventListener('change', (event) => finishVoice({ level: event.target.checked || undefined }));
// The equalizer and its two tools. The new sound is made when a slider is let go.
for (const [key, [label]] of [...Object.entries(toneBands), ...Object.entries(toneTools).map(([key, label]) => [key, [label]])]) {
  const band = key in toneBands;
  const row = Object.assign(document.createElement('label'), { className: 'slider-row', textContent: label, title: { even: 'Quiet parts come up, loud parts go down', soften: 'Takes the sharpness out of S and T sounds' }[key] ?? `${label}: ${toneBands[key][1]} Hz` });
  const slider = Object.assign(document.createElement('input'), { type: 'range', min: band ? -bandLimit : 0, max: band ? bandLimit : 100, step: band ? 1 : 10 });
  slider.dataset.tone = key;
  row.append(slider, document.createElement('output'));
  $('tone-sliders').append(row);
}
const toneFrom = () => cleanTone(Object.fromEntries([...$('tone-sliders').querySelectorAll('[data-tone]')].map(({ dataset, valueAsNumber }) => [dataset.tone, dataset.tone in toneBands ? valueAsNumber : valueAsNumber / 100])));
function paintTone(tone) {
  for (const slider of $('tone-sliders').querySelectorAll('[data-tone]')) {
    const band = slider.dataset.tone in toneBands;
    if (tone !== undefined) slider.value = (tone[slider.dataset.tone] ?? 0) * (band ? 1 : 100);
    slider.style.setProperty('--fill', `${band ? (slider.valueAsNumber + bandLimit) / (2 * bandLimit) * 100 : slider.value}%`);
    slider.nextElementSibling.textContent = band ? `${slider.valueAsNumber > 0 ? '+' : ''}${slider.value} dB` : `${slider.value}%`;
  }
  $('tone-reset').disabled = !toneFrom();
}
$('tone-sliders').addEventListener('input', () => paintTone());
$('tone-sliders').addEventListener('change', () => finishVoice({ tone: toneFrom() }));
$('tone-sliders').addEventListener('dblclick', ({ target }) => { if (target.dataset.tone) { target.value = 0; paintTone(); finishVoice({ tone: toneFrom() }); } });
$('tone-reset').addEventListener('click', () => finishVoice({ tone: undefined }));

// Music steps back while somebody speaks. The result is ordinary volume points that can be changed or removed.
$('lower-music').addEventListener('click', async () => {
  const chosen = allEntries.filter(({ clip, track }) => selectedClips.has(clip.id) && !track.locked && !clip.muted && assets.get(clip.assetId)?.hasAudio && !isFrozen(clip));
  if (!chosen.length || cleaning) return;
  const ids = new Set(chosen.map(({ clip }) => clip.id));
  // Speech can be in every other clip with sound. Built-in effects and music are left out.
  const others = audioStems(allEntries, assets).map(timedEntry).filter(({ clip }) => !ids.has(clip.id) && !clip.assetId.startsWith('sound-') && chosen.some(({ start, end }) => clip.start < end && clip.start + clipLength(clip) > start));
  if (!others.length) return flash('There is no other clip with speech at the same time.', true);
  const [to, fade] = [clamp($('lower-to').valueAsNumber || 0, 0, 100) / 100, clamp($('lower-fade').valueAsNumber || 0.3, 0.05, 3)];
  cleaning = $('lower-music').disabled = true;
  status('Listening for speech…', true);
  try {
    const sources = [...new Set(others.map(({ clip }) => clip.assetId))];
    const runs = new Map(await Promise.all(sources.map(async (id) => [id, await bridge.speech(id)])));
    // A sound file without any pause is music, not speech.
    for (const id of sources) { const spoken = runs.get(id).reduce((sum, run) => sum + run.end - run.start, 0); if (assets.get(id).kind === 'audio' && spoken > assets.get(id).duration * 0.95) runs.delete(id); }
    const speech = speechOnTimeline(others, runs);
    let count = 0;
    let next = project;
    for (const { clip, start } of allEntries.filter((entry) => ids.has(entry.clip.id))) {
      const volume = lowerUnder(clip, start, speech, { to, fade });
      if (!volume) continue;
      count++;
      next = { ...next, tracks: next.tracks.map((track) => ({ ...track, clips: track.clips.map((item) => item.id === clip.id ? { ...item, keys: { ...item.keys, volume } } : item) })) };
    }
    status('Ready');
    if (count) { commit(next); flash('The music is lower while somebody speaks. Drag the points on its volume line to change it.'); }
    else flash('No speech was found at the same time as this clip.', true);
  } catch (error) { status('Ready'); flash(message(error), true); }
  cleaning = false;
  refresh();
});
$('clean-voice').addEventListener('change', (event) => finishVoice({ voice: event.target.checked || undefined }));

// The tone or the even volume of a whole row. Every recording in it is made ready first.
async function setRowSound(id, change) {
  const track = project.tracks.find((lane) => lane.id === id);
  const row = { tone: track.tone, even: track.even, ...change };
  const wanted = new Map(track.clips.filter((clip) => assets.get(clip.assetId)?.hasAudio && !assets.get(clip.assetId).missing && !isFrozen(clip)).map((clip) => { const variant = soundVariant({ ...clip, row }); return [`${clip.assetId} ${variant}`, [clip.assetId, variant]]; }));
  status('Changing the sound…', true);
  try { for (const [asset, variant] of wanted.values()) if (variant) await bridge.voice(asset, variant); } finally { status('Ready'); }
  if (project.tracks.some((lane) => lane.id === id)) commit({ ...project, tracks: project.tracks.map((lane) => lane.id === id ? { ...lane, ...change } : lane) });
}

// The finished sound is made first, so the clip never plays without it.
async function finishVoice(change) {
  const entry = currentEntry();
  if (!entry) return;
  const { id, assetId } = entry.clip;
  const variant = soundVariant({ ...entry.clip, ...change, row: entry.track });
  if (!variant) return replaceClip(entry.clip, change);
  cleaning = $('clean-voice').disabled = $('level-sound').disabled = $('voice-settings').disabled = true;
  status(change.voice ? 'Cleaning the voice…' : 'Changing the sound…', true);
  try {
    await bridge.voice(assetId, variant);
    const now = findEntry(id);
    if (now) replaceClip(now.clip, change);
    status('Ready');
  } catch (error) { status('Ready'); flash(message(error), true); }
  cleaning = false;
  refresh();
}
$('volume').addEventListener('input', () => {
  const value = volumeOf($('volume'));
  paintVolume(value);
  audioPreview.setVolume(selected, value);
});
$('volume').addEventListener('change', () => {
  const entry = currentEntry();
  if (entry) setValues(entry, { volume: Number(volumeOf($('volume')).toFixed(4)) });
});
$('audio-fade-fields').addEventListener('input', ({ target }) => paintFade(target, target.valueAsNumber));
// Every slider of the panel gets its number box, once all of them are there.
addSteps($('inspector-content'));
const uneven = { volume: { read: () => Math.max(-60, decibels(volumeOf($('volume')))), write: (number) => heightOf(number <= -60 ? 0 : 10 ** (number / 20)) * 1000 },
  'moving-pace': { read: () => speedOf($('moving-pace')), write: (number) => Math.log10(clamp(number, ...movingLimits)) * 100 },
  speed: { read: () => speedOf($('speed')), write: (number) => Math.log10(clamp(number, ...speedLimits)) * 100 } };
$('speed').dataset.step = '0.1';
$('speed').step = $('volume').step = 'any';
for (const row of $('inspector-content').querySelectorAll('.slider-row')) dressSlider(row, uneven[row.querySelector('input')?.id]);
$('shortcuts').addEventListener('click', () => shortcutKeys.open());
$('rename-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = $('rename-value').value.trim();
  if (!name) return;
  commit({ ...project, name });
  $('rename-dialog').close();
});
for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => $(button.dataset.close).close());
}

// ---- The search for everything. What it finds and how it looks is in command-search.js.

// The item whose settings are meant: the selected one, or one of this kind at the playhead.
function holderOf(kind) {
  const entry = currentEntry();
  return entry?.track.kind === kind ? entry : allEntries.find(({ track, start, end }) => track.kind === kind && time >= start && time < end);
}
function howThingsStand() {
  const count = selectedClips.size + selectedCaptions.size;
  const entry = selectedClips.size ? currentEntry() : count ? undefined : clipAtPlayhead();
  const cue = count && !entry ? [...selectedCaptions][0] : undefined;
  const files = chosenSources();
  const held = pictureClip();
  const heldFile = held && assets.get(held.clip.assetId);
  return { home: atHome, total, count, own: count > 0, kind: currentEntry()?.track.kind, facts: total && (entry || cue) ? menuFacts(entry?.clip.id, cue) : undefined,
    splits: !$('split').disabled, holds: Boolean(held && !held.track.locked && heldFile?.kind === 'video' && !heldFile.missing && !isFrozen(held.clip)), gap: project.tracks.some(({ id }) => gapAt(project, id, time)),
    undo: undo.length > 0, redo: redo.length > 0, paste: Boolean(clipboard || copiedOutside), range: Boolean(project.range), source: sourceViewer.active, cameras: allEntries.some(({ clip }) => clip.cams),
    cuts: project.tracks.some((track) => track.kind === 'video' && cutPairs(track).length), pictures: total ? picturesFor(project, assets, selectedClips, time).pictures.length : 0,
    files: { count: files.length, missing: files.length > 0 && files.every((id) => assets.get(id).missing), file: Boolean(assets.get(files[0])?.own), inside: levels.length > 0, free: files.length > 0 && withoutFiles(project, files).gone.size > 0 },
    timelines: closedTimelines(levels.length ? levels[0].project : project), captions: project.captions, titles: allEntries.filter((item) => item.track.kind === 'title' && item.clip.text && !stickerEntry(item)), markers: project.markers ?? [],
    holders: Object.fromEntries(Object.keys(inspectorTabs).map((kind) => [kind, Boolean(holderOf(kind))])),
    offers({ kind, tab, part }) { const item = holderOf(kind); return Boolean(item) && tabsFor(item).includes(tab) && (!part || partsOf(item, tab).includes(part)); } };
}
const commandSearch = createCommandSearch({
  tabs: inspectorTabs, typing: typingField, clock: trimTime, now: howThingsStand,
  isSearch: (event) => shortcutKeys.commandFor(event) === 'search', keyOf: (command) => shortcutKeys.key(command),
  blocked: () => !ready || navigating || recorder.active || screenRecorder.active || Boolean(document.querySelector('dialog[open]')),
  command(id) { if (!sourceViewer.command(id)) actions[id](); },
  menu(choice) {
    // Without a choice the picture at the playhead is meant.
    if (!selectedClips.size && !selectedCaptions.size && clipAtPlayhead() && !choice.startsWith('media-') && choice !== 'speed-lines') select(clipAtPlayhead().clip.id);
    runMenu(choice);
  },
  library(tab, part) { editingLibrary.select(tab); if (part) editingLibrary.showAudio(part); },
  timeline: showTimeline, timelines: (choice) => timelineTabs.run(choice), markers: () => markerList.open(true),
  project: projectAction, recent: () => bridge.recentProjects(), sounds: async () => atHome ? [] : bridge.mySounds(),
  goTo(at, clip) { if (clip) select(clip); seek(at); },
  add(type, id) {
    if (type === 'backgrounds') return commit({ ...project, canvas: { ...project.canvas, background: id } });
    if (type !== 'looks') return applyLibraryItem(type, id);
    editingLibrary.select('captions');
    const card = $('caption-looks').querySelector(`[value="${CSS.escape(id)}"]`);
    card.scrollIntoView({ block: 'center' });
    card.click();
  },
  animation(part, choices) {
    const kind = ['title', 'video'].find((one) => choices[one] && currentEntry()?.track.kind === one) ?? ['title', 'video'].find((one) => choices[one] && holderOf(one));
    const cards = $(kind === 'title' ? 'title-motion-cards' : 'clip-motion-cards');
    if (currentEntry() !== holderOf(kind)) select(holderOf(kind).clip.id);
    showSetting('Animation', undefined, cards);
    cards.querySelectorAll('.motion-parts button')[['in', 'out', 'loop'].indexOf(part)].click();
    const card = cards.querySelector(`[data-kind="${CSS.escape(choices[kind])}"]`);
    card.click();
    card.scrollIntoView({ block: 'center' });
    pulse(card);
  },
  point: pointOut,
  async setting({ kind, tab, part, mode, opener, section }, find, press) {
    if (kind) {
      const entry = holderOf(kind);
      if (currentEntry() !== entry) select(entry.clip.id);
      showSetting(tab, part, find?.());
    } else if (mode) {
      captionPanel.open(captionPanel.selection);
      $(mode).click();
    } else if (opener && (section.hidden || section.matches('dialog:not([open])'))) {
      $(opener).click();
      for (let tries = 0; tries < 60 && section.matches('dialog:not([open])'); tries++) await new Promise(requestAnimationFrame);
    }
    const target = find?.();
    if (target && !kind) pointAt(target);
    if (target && press) target.click();
  }
});

async function initialize() {
  const overlay = navigator.windowControlsOverlay;
  function windowGeometry() {
    const dimensions = overlay?.getTitlebarAreaRect();
    const reserve = overlay?.visible ? innerWidth - dimensions.x - dimensions.width : 0;
    document.documentElement.style.setProperty('--window-controls', `${Math.max(0, reserve)}px`);
  }
  windowGeometry();
  overlay?.addEventListener('geometrychange', windowGeometry);
  refresh();
  if (!bridge) { status('Open Cutroom using the desktop launcher.'); return; }
  bridge.fonts().then(async (names) => { registerFonts(await reachableFonts(names)); titleEditor.refreshFonts(); captionPanel.refreshFonts(); }).catch(() => {});
  // All fonts of Windows take seconds. Whether a project misses one of the list is known at once.
  bridge.fonts().then(async (names) => registerFonts(await reachableFonts(names.filter((name) => onlineFonts.has(name))))).catch(() => {})
    .finally(async () => { await fontLoader.known; fontsKnown = true; fontNotice.paint(); });
  bridge.onCaptionProgress(captionPanel.setProgress);
  bridge.onExports(exportPanel.show);
  bridge.onClose(async () => {
    if (closeBusy) return;
    closeBusy = true;
    try {
      if (exportPanel.busy) {
        const choice = await confirmChoice({ heading: 'Stop exporting?', question: 'Closing Cutroom will cancel the export.',
          discard: 'Stop and close', canSave: false });
        if (choice !== 'discard') return;
      }
      if (captionPanel.busy || talkPanel.busy) {
        const choice = await confirmChoice({ heading: 'Stop listening to the speech?',
          question: 'Closing Cutroom will stop the current transcription.', discard: 'Stop and close', canSave: false });
        if (choice !== 'discard') return;
      }
      if (projectBusy || importBusy) return;
      if (await save(false, true)) await bridge.close();
    } finally { closeBusy = false; }
  });
  bridge.onPack((fraction) => status(`Packing the project… ${Math.floor(fraction * 100)}%`, true));
  bridge.onAsked(() => { if (!document.querySelector('dialog[open]')) projectAction('asked'); });
  try { await renderRecent(); status('Ready'); }
  catch (error) { status('Ready'); flash(message(error), true); }
  finally { ready = true; }
  exportPanel.show(await bridge.exports('list'));
  await projectAction('asked');
  await offerRest().catch(recorderFailed);
}

initialize();
