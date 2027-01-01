const { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, nativeImage, net, protocol, safeStorage, session, shell } = require('electron');
const { createHash, randomUUID } = require('node:crypto');
const { createReadStream, readdirSync } = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pathToFileURL } = require('node:url');
const media = require('./media.cjs');
const { seaPicture } = require('./sea-pictures.cjs');
const { createBrand, logoTypes } = require('./brand.cjs');
const { closePages, measureSound, renderGraphic, renderMovie, renderStill, serveRender } = require('./render.cjs');
const { createExports } = require('./exports.cjs');
const { av1Encoder, freeFolder } = require('./export-formats.cjs');
const { writeHandover } = require('./handover.cjs');
const { captionWays, endingOf, exportKinds, flavorOf, kindOf, rawBytes } = require('../renderer/export-kinds.js');
const { cleanLimit } = require('../renderer/file-size.js');
const { stopHelpers, tidyTemporary } = require('./helpers.cjs');
const { createLog } = require('./log.cjs');
const { findFiles, packProject } = require('./pack.cjs');
const { detailsOf, differences, factsOf } = require('./media-details.cjs');
const { assetId, clipId, repairedProject, validatedProject } = require('./project-check.cjs');
const { createVersions } = require('./versions.cjs');
const { setUpSecondScreen } = require('./second-screen.cjs');
const { findBeats, saveRecording, workedCopy } = require('./clip-tools.cjs');
const { useSeparator } = require('./separate.cjs');
const { installedFonts } = require('./fonts.cjs');
const { createActions } = require('./claude-actions.cjs');
const { companies, createAsker, createChat } = require('./claude-chat.cjs');
const { connectTranslator } = require('./translate.cjs');
const { createRecorder } = require('./recorder-window.cjs');
const { createOfflineTranslator } = require('./offline-translator.cjs');
const { createLink } = require('./claude-link.cjs');
const { createSetup, pipeName } = require('./claude-setup.cjs');
const captionEngine = require('./captions.cjs');
const subtitles = require('./subtitles.cjs');
const { createTranscripts } = require('./transcripts.cjs');
const { cuesOf, rhythms } = require('../renderer/caption-rhythm.js');
const { audible, timelineWords, unheard, wordsOfCue } = require('../renderer/transcript.js');
const { defaultCaptionStyle, normalizeCaptionAppearance } = require('../renderer/caption-styles.js');
const { highestValue } = require('../renderer/keyframes.js');
const { audioStems, canvasSize, drawnTransitions, exportSize, exportSizes, gifShape, longestGif, legacyTracks, evaluate, mainTrackId, sourceLimit, projectRate } = require('../renderer/project-model.js');
const { logs } = require('../renderer/camera-logs.js');
const { loudnessWish } = require('../renderer/loudness-goals.js');
const { validLutKey } = require('../renderer/color-grade.js');
const lutFiles = require('./lut-files.cjs');
const { speak, voices } = require('./speech.cjs');
const { fitMusic, measureSides, roomTone } = require('./sound-tools.cjs');
const { findShots, findSpeech } = require('./analyze.cjs');
const { isSoundVariant } = require('../renderer/voice-effects.js');
const { trackMotion } = require('./track-motion.cjs');
const { closePeople, faceFolder, findFaces, followPerson, useModels } = require('./people.cjs');
const { soundFile, sounds } = require('../renderer/sound-library.js');
const mySounds = require('./my-sounds.cjs');
const { busyPart, createOwnPresets } = require('./own-presets.cjs');
const { createReferences } = require('./references.cjs');
const { drawPart, tidyParts } = require('./compounds.cjs');
const { createEmoji, isEmojiFile } = require('./animated-emoji.cjs');
const { createFonts } = require('./online-fonts.cjs');
const { usedParts } = require('./online-parts.cjs');
const { fontsIn } = require('../renderer/font-library.js');
const { createExtras, inWords, packs, sizeOf } = require('./extras.cjs');
const { createSoundMaker } = require('./sound-maker.cjs');
const { shapes } = require('../renderer/shape-library.js');

const renderer = path.join(__dirname, '../renderer');
const sampleDir = app.isPackaged ? path.join(process.resourcesPath, 'sample') : path.join(__dirname, '../../assets/sample');
const soundDir = app.isPackaged ? path.join(process.resourcesPath, 'sounds') : path.join(__dirname, '../../assets/sounds');
const appURL = 'cutroom://editor/index.html';
// Every file of the window lies in one folder, so a new one needs no entry anywhere.
const appFiles = new Set(['', 'fonts/'].flatMap((folder) => readdirSync(path.join(__dirname, '../renderer', folder)).map((name) => folder + name)));
const projectVersion = 16;
const maxProjectBytes = 32_000_000;
const sampleFiles = { basalt: 'Basalt coast.mp4', surf: 'Atlantic surf.mp4', headland: 'Golden headland.mp4' };
const mime = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  mkv: 'video/x-matroska', avi: 'video/x-msvideo', mpeg: 'video/mpeg', mpg: 'video/mpeg',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac',
  ogg: 'audio/ogg', opus: 'audio/ogg', aiff: 'audio/aiff', aif: 'audio/aiff', wma: 'audio/x-ms-wma',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const assets = new Map();
const analysis = new Map();
const recentOutputs = new Set();
const projectType = { name: 'Cutroom project', extensions: ['cutroom'] };
const mediaType = { name: 'Video, audio and image files', extensions: media.extensions };
const subtitleType = { name: 'SubRip subtitle file', extensions: ['srt'] };
let window;
let cache;
// What to open once the window is ready: a file that was double-clicked, or the project that was open before a crash.
let asked;
const log = createLog(path.join(app.getPath('userData'), 'logs', 'cutroom.log'));
let versionStore;
const versions = () => { versionStore ??= createVersions(path.join(app.getPath('userData'), 'versions')); return versionStore; };
const projectIn = (values) => values.slice(1).find((value) => /\.cutroom$/i.test(value) && path.isAbsolute(value));

process.on('uncaughtExceptionMonitor', (error) => log.write('main', error));
process.on('unhandledRejection', (error) => log.write('promise', error));
// Two windows with the same project would overwrite each other's work, so a second start only shows the first window.
if (!app.requestSingleInstanceLock()) app.exit(0);
// Windows starts every new page at the lowest priority. While another program keeps the whole processor busy, the window and each
// export would then wait for half a minute.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
asked = projectIn(process.argv) && { file: projectIn(process.argv) };
app.on('second-instance', (_event, values) => {
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.focus();
  const file = projectIn(values);
  if (file) { asked = { file }; tell('project:asked'); }
});
let captionJob;
let allowedToClose = false;
let recorder;
let routeQueue = Promise.resolve();
let artworkQueue = Promise.resolve();
let stripQueue = Promise.resolve();
const strips = new Map();
let projectSession;
let dropQuestions = () => {};
let projectDirectory;
let recentFile;
let captionPresetFile;
let captionPresetQueue = Promise.resolve();
let recent = [];
let recentQueue = Promise.resolve();
let projectQueue = Promise.resolve();

protocol.registerSchemesAsPrivileged([{ scheme: 'cutroom', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);

async function streamFile(file, request, type) {
  const { size } = await fs.stat(file);
  const range = request.headers.get('range');
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': 'cutroom://editor' };
  let start = 0;
  let end = size - 1;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416 });
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    end = match[1] && match[2] ? Math.min(end, Number(match[2])) : end;
    if (start > end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length'] = String(Math.max(0, end - start + 1));
  const body = request.method === 'HEAD' || size === 0 ? null : Readable.toWeb(createReadStream(file, { start, end }));
  return new Response(body, { status: range ? 206 : 200, headers });
}

const validFaceKey = (key) => typeof key === 'string' && /^[a-f\d]{16}$/.test(key);
async function serve(request) {
  const { hostname, pathname } = new URL(request.url);
  if (hostname === 'editor' && pathname.startsWith('/render/')) return serveRender(request);
  // The page that draws an export reads its LUT files here.
  if (hostname === 'editor' && pathname.startsWith('/lut/')) {
    const key = pathname.slice(5);
    return validLutKey(key) ? streamFile(luts().fileOf(key), request, 'text/plain').catch(() => new Response(null, { status: 404 })) : new Response(null, { status: 404 });
  }
  if (hostname === 'editor' && pathname.startsWith('/font-files/')) {
    try { return await streamFile(onlineFonts().fileOf(pathname.slice(12)), request, 'font/ttf'); } catch { return new Response(null, { status: 404 }); }
  }
  if (hostname === 'editor' && pathname.startsWith('/faces/')) {
    const key = pathname.slice(7);
    return validFaceKey(key) ? streamFile(path.join(faceFolder(), `${key}.faces`), request, 'application/octet-stream').catch(() => new Response(null, { status: 404 })) : new Response(null, { status: 404 });
  }
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
  try {
    if (hostname === 'editor' && appFiles.has(pathname.slice(1))) {
      return net.fetch(pathToFileURL(path.join(renderer, pathname.slice(1))).href);
    }
    // The photos and loops on the cards of the library.
    if (hostname === 'editor' && pathname.startsWith('/sea/')) {
      const picture = await seaPicture(pathname.slice(5), sampleDir, cache);
      if (picture) return await streamFile(picture, request, 'image/jpeg');
    }
    if (hostname === 'sounds' && pathname.startsWith('/mine/')) {
      const { file } = await ownSounds().read(pathname.slice(6));
      return await streamFile(file, request, mime[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream');
    }
    if (hostname === 'sounds') {
      const id = Object.keys(sounds).find((name) => soundFile(name) === pathname.slice(1));
      if (id) return await streamFile(path.join(soundDir, soundFile(id)), request, mime[sounds[id].file]);
    }
    if (hostname === 'presets') return await streamFile(ownPresets().pictureOf(pathname.slice(1)), request, 'image/jpeg');
    if (hostname === 'references') return await streamFile(references().pictureOf(pathname.slice(1)), request, 'image/jpeg');
    if (hostname === 'emoji') return await streamFile(await emoji().find(pathname.slice(1)), request, 'image/webp');
    if (hostname === 'projects') return await streamFile(await coverOf(pathname.slice(1)), request, 'image/jpeg');
    if (hostname === 'media') {
      const [, id, kind] = pathname.split('/');
      const asset = assets.get(id);
      if (asset && !asset.missing) {
        if (kind === 'original') {
          const extension = path.extname(asset.file).slice(1).toLowerCase();
          const type = asset.kind === 'audio' && ['mp4', 'm4v', 'mov'].includes(extension) ? 'audio/mp4' : mime[extension];
          return await streamFile(asset.file, request, type || 'application/octet-stream');
        }
        if (kind === 'proxy') return await streamFile(asset.proxy, request, `${asset.kind}/mp4`);
        const variant = kind?.startsWith('voice-') && kind.slice(6);
        if (variant && isSoundVariant(variant)) return await streamFile(media.voiceFile(asset, variant), request, 'audio/mp4');
        if (kind === 'cover' && asset.kind !== 'audio') {
          const cover = await media.thumbnail(asset, cache, sampleDir);
          return await streamFile(cover, request, 'image/jpeg');
        }
        if (kind === 'strip' && asset.kind === 'video') return await streamFile(await media.filmstrip(asset, cache), request, 'image/jpeg');
      }
    }
  } catch {}
  return new Response(null, { status: 404 });
}

function handle(channel, action) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (event.sender !== window?.webContents || event.senderFrame?.url !== appURL) throw new Error('Invalid request.');
    try { return await action(...args); }
    catch (error) { log.write(channel, error); throw error; }
  });
}

let lutStore;
const luts = () => { lutStore ??= lutFiles(path.join(app.getPath('userData'), 'graphics', 'luts')); return lutStore; };

async function loadSample() {
  const entries = await Promise.all(Object.entries(sampleFiles).map(([key, file]) => media.inspect(path.join(sampleDir, file), key, cache)));
  const cuts = [[0.4, 12.8], [0, 7.4], [0.6, 6.8]];
  return createProject({ name: 'The North Coast', items: entries.map(({ id }) => id),
      clips: entries.map(({ id, duration }, index) => ({ id: randomUUID(), assetId: id, in: cuts[index][0],
        out: Math.min(duration, cuts[index][1]), volume: 1, muted: false })), audioClips: [], captions: [],
      captionLanguage: 'auto', captionStyle: defaultCaptionStyle }, new Map(entries.map((asset) => [asset.id, asset])), 4.2);
}

function importPaths(files) {
  if (!Array.isArray(files) || files.length > 100) throw new Error('Import up to 100 files at a time.');
  const work = routeQueue.catch(() => {}).then(async () => {
    const imported = [];
    const errors = [];
    for (const file of [...new Set(files)]) {
      if (typeof file !== 'string') continue;
      try {
        const asset = await media.inspect(file, null, cache);
        const previous = assets.get(asset.id);
        if (!previous || previous.missing) assets.set(asset.id, asset);
        else if (previous.revision !== asset.revision) {
          throw new Error('The file changed on disk. Reopen the project to refresh its source.');
        }
        imported.push(media.publicAsset(assets.get(asset.id)));
      } catch (error) { errors.push(`${path.basename(file)} · ${error.code ? 'File unavailable.' : error.message}`); }
    }
    return { imported, errors };
  });
  routeQueue = work;
  return work;
}

const ownSounds = () => mySounds(path.join(app.getPath('userData'), 'my-sounds'));

// Keeps sound files for every project. Says which ones could not be kept.
async function keepSounds(files, halal) {
  const errors = [];
  for (const file of files) {
    try { await ownSounds().add(file, (source) => media.inspect(source, null, cache), halal); }
    catch (error) { errors.push(`${path.basename(file)} · ${error.code ? 'File unavailable.' : error.message}`); }
  }
  return { sounds: await ownSounds().list(), errors };
}

async function ownSoundAsset(key) {
  const { imported: [asset], errors } = await importPaths([(await ownSounds().read(key)).file]);
  if (!asset) throw new Error(errors[0]);
  return asset;
}

async function soundAsset(key) {
  if (typeof key === 'string' && key.startsWith('mine-')) return ownSoundAsset(key.slice(5));
  if (!Object.hasOwn(sounds, key ?? '')) throw new Error('This sound is not in the library.');
  const id = `sound-${key}`;
  if (!assets.has(id) || assets.get(id).missing) {
    const found = await media.inspect(path.join(soundDir, soundFile(key)), null, cache);
    assets.set(id, { ...found, id, name: sounds[key].name, soundKey: key });
  }
  return media.publicAsset(assets.get(id));
}

let clipJob;
async function workMedia(id, from, to, work, controller = new AbortController(), advance = () => {}) {
  const asset = assets.get(id);
  if (!asset || asset.missing) throw new Error('This clip cannot be changed this way.');
  if (clipJob) throw new Error('Another clip is being worked on. Wait for it to finish.');
  clipJob = controller;
  try {
    let shown = 0;
    const file = await workedCopy(asset, from, to, work, path.join(app.getPath('userData'), 'graphics', 'clips'), { signal: controller.signal,
      advance(part) { if (part - shown >= 0.01) { shown = part; advance(part); tell('media:work', part); } } });
    return await importPaths([file]);
  } finally { clipJob = null; }
}

const partFolder = () => path.join(app.getPath('userData'), 'graphics', 'compounds');
// Draws the inside of a compound clip into a file of its own.
async function makeCompound(name, wanted, size, controller, advance, jobId) {
  const project = validatedProject({ ...wanted, name: 'Compound clip' }, assets);
  let shown = 0;
  const file = await drawPart({ name: String(name ?? ''), project, assets: evaluate(project).entries.length ? await checkedSources(project) : assets, fps: projectRate(project, assets),
    folder: partFolder(), signal: controller.signal, size,
    advance(part) { if (part - shown >= 0.01) { shown = part; advance(part); tell('compound:progress', { jobId, part }); } } });
  const { imported: [asset], errors } = await importPaths([file]);
  if (!asset) throw new Error(errors[0]);
  return asset;
}

async function drawCompound(name, wanted, controller = new AbortController(), advance = () => {}) {
  if (clipJob) throw new Error('Another clip is being worked on. Wait for it to finish.');
  clipJob = controller;
  try { return await makeCompound(name, wanted, 'source', controller, advance, ''); }
  finally { clipJob = null; }
}

async function drawCompoundPreview(name, wanted, jobId) {
  return makeCompound(name, wanted, 360, new AbortController(), () => {}, jobId);
}

async function drawCompoundBackground(name, wanted, jobId) {
  return makeCompound(name, wanted, 'source', new AbortController(), () => {}, jobId);
}

// Turns a text into a sound file of the project.
async function speakText(wish) {
  return importPaths([await speak(wish ?? {}, path.join(app.getPath('userData'), 'recordings'))]);
}

// Finds the way of one spot of a video through its file.
async function trackSpot(id, options, controller = new AbortController(), advance = () => {}) {
  const asset = assets.get(id);
  const { from, to, at, x, y, size } = options ?? {};
  if (!asset || asset.missing || asset.kind !== 'video') throw new Error('Only something in a video can be followed.');
  if (![from, to, at, x, y, size].every(Number.isFinite) || from < 0 || to <= from || at < from || at > to || x < 0 || x > 1 || y < 0 || y > 1 || size <= 0 || size > 1) throw new Error('Invalid request.');
  if (clipJob) throw new Error('Another clip is being worked on. Wait for it to finish.');
  clipJob = controller;
  try {
    let shown = 0;
    return await trackMotion(asset, { from, to: Math.min(to, asset.duration), at, x, y, size }, { signal: controller.signal,
      advance(part) { if (part - shown >= 0.01) { shown = part; advance(part); tell('media:work', part); } } });
  } finally { clipJob = null; }
}

// Where the picture changes to another shot in a part of a video.
async function shotsOf(id, from, to, controller = new AbortController(), advance = () => {}) {
  const asset = assets.get(id);
  if (!asset || asset.missing || asset.kind !== 'video') throw new Error('Only a video has shots.');
  if (![from, to].every(Number.isFinite) || from < 0 || to <= from) throw new Error('Invalid request.');
  if (clipJob) throw new Error('Another clip is being worked on. Wait for it to finish.');
  clipJob = controller;
  try {
    let shown = 0;
    return await findShots(asset, { from, to: Math.min(to, asset.duration), signal: controller.signal,
      advance(part) { if (part - shown >= 0.01) { shown = part; advance(part); tell('media:work', part); } } });
  } finally { clipJob = null; }
}

// Finds the faces of a clip, or the way of a part of the person in it.
async function findPeople(id, { from, to, part } = {}, controller = new AbortController(), advance = () => {}) {
  const asset = assets.get(id);
  if (!asset || asset.missing || !['video', 'image'].includes(asset.kind)) throw new Error('This works only for a video or a photo.');
  if (![from, to].every(Number.isFinite) || from < 0 || to <= from) throw new Error('Invalid request.');
  if (part && asset.kind !== 'video') throw new Error('Only someone in a video can be followed.');
  if (clipJob) throw new Error('Another clip is being worked on. Wait for it to finish.');
  clipJob = controller;
  try {
    let shown = 0;
    const options = { signal: controller.signal, advance(share) { if (share - shown >= 0.01) { shown = share; advance(share); tell('media:work', share); } } };
    const end = Math.min(to, asset.duration);
    if (part) return await followPerson(asset, { from, to: end, part }, options);
    if (asset.kind === 'video' && end - from > 600) throw new Error('Faces can be found in clips of up to 10 minutes. Split this one first.');
    const key = await findFaces(asset, from, end, faceFolder(), options);
    if (!key) throw new Error('No face was found in this clip.');
    return { key };
  } finally { clipJob = null; }
}

// The brand kit: colors, font and logo for every project.
let brandStore;
const brand = () => {
  const folder = app.getPath('userData');
  brandStore ??= createBrand({ file: path.join(folder, 'brand.json'), folder: path.join(folder, 'graphics', 'brand'), write: writeText, draw: renderGraphic });
  return brandStore;
};
async function readPicture(file) {
  const { imported: [asset], errors } = await importPaths([file]);
  if (!asset) throw new Error(errors[0] ?? 'This picture cannot be read.');
  return asset;
}
async function brandLogo() {
  const file = await brand().logoPath();
  if (!file) throw new Error('There is no logo in the brand kit.');
  return readPicture(file);
}
async function chooseLogo() {
  const { canceled, filePaths: [file] } = await dialog.showOpenDialog(window, { title: 'Choose your logo', filters: [{ name: 'Pictures', extensions: logoTypes }], properties: ['openFile'] });
  if (canceled || !file) return null;
  const logo = await brand().keep(file);
  const asset = await readPicture(brand().place(logo));
  return { brand: await brand().save({ logo }), asset };
}

// Drawn stickers are kept as pictures. A missing one is simply drawn again.
async function shapeFile(key) {
  const { svg, width, height } = shapes[key];
  const file = path.join(app.getPath('userData'), 'graphics', 'shapes', `${key}.png`);
  try { await fs.access(file); } catch {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temp = `${file}.${randomUUID()}.png`;
    await fs.writeFile(temp, await renderGraphic({ svg, width, height }));
    await fs.rename(temp, file);
  }
  return file;
}

async function shapeAsset(key) {
  if (!Object.hasOwn(shapes, key ?? '')) throw new Error('This sticker is not in the library.');
  const id = `shape-${key}`;
  if (!assets.has(id) || assets.get(id).missing) {
    const found = await media.inspect(await shapeFile(key), null, cache);
    assets.set(id, { ...found, id, name: shapes[key].name, shapeKey: key });
  }
  return media.publicAsset(assets.get(id));
}

function nameForFile(name) {
  const safe = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();
  return safe.replace(/[. ]+$/, '') || 'Cutroom project';
}

async function writeText(file, content) {
  const temp = path.join(path.dirname(file), `.cutroom-${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temp, content, { encoding: 'utf8', flag: 'wx', flush: true });
    await fs.rename(temp, file);
  } finally { await fs.rm(temp, { force: true }).catch(() => {}); }
}

async function writeProject(project, file, registry, position) {
  const sourceList = project.items.map((id) => {
    const asset = registry.get(id);
    const source = asset.sampleKey ? { sampleKey: asset.sampleKey } : asset.soundKey ? { soundKey: asset.soundKey } : asset.shapeKey ? { shapeKey: asset.shapeKey } : { file: asset.file };
    if (source.file && path.isAbsolute(source.file)) {
      const relative = path.relative(path.dirname(file), source.file);
      if (relative && !relative.startsWith('..') && !path.isAbsolute(relative)) source.relative = relative;
    }
    const { preview, ...metadata } = media.publicAsset(asset);
    return { ...metadata, ...source };
  });
  const data = { version: projectVersion, project, sources: sourceList, position };
  const content = JSON.stringify(data, null, 2);
  await writeText(file, content);
  return { data, content };
}

const printOf = (content) => createHash('sha256').update(content).digest('hex');

const managedPath = () => path.join(projectDirectory, `${randomUUID()}.cutroom`);
const samePath = (a, b) => a?.toLowerCase() === b?.toLowerCase();
const recentEntry = (id) => recent.find((entry) => entry.id === id && !entry.removed);

function writeRecent() {
  const content = JSON.stringify(recent);
  recentQueue = recentQueue.then(() => writeText(recentFile, content)).catch((error) => {
    console.warn('Could not update recent projects:', error.message);
  });
  return recentQueue;
}

async function readCaptionPresets() {
  try {
    const presets = JSON.parse(await fs.readFile(captionPresetFile, 'utf8'));
    if (Array.isArray(presets)) return presets.slice(0, 100)
      .filter((entry) => typeof entry?.name === 'string' && entry.name.trim() && entry.name.length <= 40)
      .map(({ name, appearance, rhythm }) => ({ name, appearance: normalizeCaptionAppearance(appearance), ...(Object.hasOwn(rhythms, rhythm ?? '') && { rhythm }) }));
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
  }
  return [];
}

function captionPresets(action, name, appearance, rhythm) {
  if (action === 'list') return captionPresetQueue.then(readCaptionPresets);
  const label = typeof name === 'string' ? name.trim() : '';
  if (!label || label.length > 40 || !['save', 'remove'].includes(action)) throw new Error('Enter a preset name of up to 40 characters.');
  const work = captionPresetQueue.then(async () => {
    const presets = (await readCaptionPresets()).filter((preset) => preset.name !== label);
    if (action === 'save') {
      if (presets.length >= 100) throw new Error('Delete a caption preset before saving another.');
      presets.push({ name: label, appearance: normalizeCaptionAppearance(appearance), ...(Object.hasOwn(rhythms, rhythm ?? '') && { rhythm }) });
    }
    presets.sort((a, b) => a.name.localeCompare(b.name));
    await writeText(captionPresetFile, JSON.stringify(presets));
    return presets;
  });
  captionPresetQueue = work.catch(() => {});
  return work;
}

function remember(file, name, edited, opened = false, previousFile) {
  const existing = recent.find((entry) => samePath(entry.file, file));
  recent = recent.filter((entry) => entry !== existing && (!previousFile || !samePath(entry.file, previousFile)));
  recent.push({ id: existing?.id ?? randomUUID(), file, name,
    edited: edited ?? existing?.edited ?? Date.now(), opened: opened ? Date.now() : existing?.opened ?? Date.now() });
  return writeRecent();
}

async function loadRecent() {
  try {
    const entries = JSON.parse(await fs.readFile(recentFile, 'utf8'));
    if (Array.isArray(entries)) recent = entries.filter((entry) => entry && clipId(entry.id) &&
      typeof entry.file === 'string' && path.isAbsolute(entry.file) && typeof entry.name === 'string' &&
      Number.isFinite(entry.edited) && Number.isFinite(entry.opened));
  } catch {}
  const known = new Map(recent.map((entry) => [entry.file.toLowerCase(), entry]));
  for (const name of await fs.readdir(projectDirectory)) {
    if (path.extname(name) !== '.cutroom') continue;
    const file = path.join(projectDirectory, name);
    const current = known.get(file.toLowerCase());
    if (current?.removed) continue;
    try {
      const stat = await fs.stat(file);
      if (stat.size > maxProjectBytes || current && stat.mtimeMs <= current.edited) continue;
      const data = JSON.parse(await fs.readFile(file, 'utf8'));
      if (!Number.isInteger(data?.version) || data.version < 5 || data.version > projectVersion || typeof data.project?.name !== 'string') continue;
      if (current) Object.assign(current, { name: data.project.name, edited: stat.mtimeMs });
      else recent.push({ id: randomUUID(), file, name: data.project.name, edited: stat.mtimeMs, opened: stat.mtimeMs });
    } catch {}
  }
  await writeRecent();
}

async function listRecent() {
  return Promise.all(recent.filter((entry) => !entry.removed).sort((a, b) => b.opened - a.opened).map(async ({ file, ...entry }) => {
    const stat = await fs.stat(file).catch(() => null);
    if (!stat?.isFile()) return { ...entry, missing: true };
    const { duration, picture } = await projectSummary(file, stat);
    return { ...entry, missing: false, duration, cover: picture ? `cutroom://projects/${entry.id}?v=${Math.round(stat.mtimeMs)}` : null };
  }));
}

// The length of a saved project and the first picture of its edit, for the start page.
const summaries = new Map();
async function projectSummary(file, stat) {
  const known = summaries.get(file);
  if (known?.time === stat.mtimeMs) return known;
  const summary = { time: stat.mtimeMs, duration: null, picture: null };
  try {
    if (stat.size > maxProjectBytes) return summary;
    const { project, sources } = JSON.parse(await fs.readFile(file, 'utf8'));
    const tracks = project.tracks ?? legacyTracks(project.clips, project.audioClips ?? []);
    summary.duration = evaluate({ ...project, tracks }).duration;
    const shown = tracks.filter(({ kind, hidden }) => kind === 'video' && !hidden);
    const track = shown.find(({ id, clips }) => id === mainTrackId && clips.length) ?? shown.find(({ clips }) => clips.length);
    const clip = track && (track.id === mainTrackId ? track.clips[0] : track.clips.toSorted((a, b) => a.start - b.start)[0]);
    const source = clip && sources.find(({ id }) => id === clip.assetId);
    if (source) {
      const places = source.sampleKey ? [path.join(sampleDir, sampleFiles[source.sampleKey])]
        : [source.relative && path.resolve(path.dirname(file), source.relative), source.file].filter(Boolean);
      for (const place of places) {
        if (!await fs.access(place).then(() => true, () => false)) continue;
        summary.picture = { file: place, hdr: source.hdr, at: source.kind === 'image' ? 0 : Math.max(0, clip.freeze ?? clip.in + Math.min(0.2, (clip.out - clip.in) / 2)) };
        break;
      }
    }
  } catch {}
  summaries.set(file, summary);
  return summary;
}

// Covers are made one after another, so a long list does not keep the computer busy.
let coverQueue = Promise.resolve();
function coverOf(id) {
  const picture = summaries.get(recentEntry(id)?.file)?.picture;
  if (!picture) return Promise.reject(new Error('No picture.'));
  const work = coverQueue.then(() => media.projectCover(picture, cache));
  coverQueue = work.catch(() => {});
  return work;
}

function setActiveProject(project, registry, file, version, content, time = 0) {
  assets.clear();
  for (const [id, asset] of registry) assets.set(id, asset);
  projectSession = { token: randomUUID(), file, version, print: printOf(content) };
  return { project, assets: project.items.map((id) => media.publicAsset(registry.get(id))),
    token: projectSession.token, file, time, legacy: version < projectVersion };
}

async function createProject(data = { name: 'Untitled', items: [], clips: [], audioClips: [] }, registry = new Map(), time = 0) {
  const project = validatedProject(data, registry);
  const file = managedPath();
  const { content } = await writeProject(project, file, registry, time);
  await remember(file, project.name, Date.now(), true);
  return setActiveProject(project, registry, file, projectVersion, content, time);
}

// A new project beside the open one.
async function keepProject(data) {
  const registry = new Map(assets);
  const project = validatedProject(data, registry);
  const file = managedPath();
  await writeProject(project, file, registry, 0);
  await remember(file, project.name, Date.now(), true);
  return { project: recent.find((entry) => samePath(entry.file, file)).id, name: project.name };
}

async function saveProject(projectData, token, saveAs, position) {
  const active = projectSession;
  if (!active || active.token !== token) throw new Error('This project is no longer open.');
  const registry = new Map(assets);
  const project = validatedProject(projectData, registry);
  const upgrade = active.version < projectVersion;
  let file = upgrade ? managedPath() : active.file;
  if (saveAs) {
    const result = await dialog.showSaveDialog(window, { title: 'Save project as',
      defaultPath: `${nameForFile(project.name)}.cutroom`, filters: [projectType] });
    if (result.canceled || !result.filePath) return null;
    file = withExtension(result.filePath, '.cutroom');
    if (upgrade && samePath(file, active.file)) throw new Error('Choose a different filename for the upgraded project.');
    // A copy with a file name of its own is called like that, so the two can be told apart.
    const name = path.basename(file, path.extname(file)).trim().slice(0, 100);
    if (name && name !== nameForFile(project.name)) project.name = name;
  }
  const same = samePath(file, active.file);
  let written;
  try {
    if (same && !saveAs) {
      const there = await fs.readFile(file, 'utf8').catch((error) => { if (error.code === 'ENOENT') return null; throw error; });
      if (there !== null && printOf(there) !== active.print)
        throw new Error('Another program changed this project file. Choose Save as… to keep your version in a new file.');
    }
    written = await writeProject(project, file, registry, Number.isFinite(position) && position >= 0 ? position : 0);
  } catch (error) {
    if (error.code === 'ENOSPC') throw new Error('The destination disk is full. Retry or save to another drive.');
    if (error.code === 'ENOENT') throw new Error('The project folder is unavailable. Retry or choose Save as.');
    if (['EACCES', 'EPERM', 'EBUSY'].includes(error.code))
      throw new Error('Cutroom could not replace the project file. Retry or choose Save as.');
    throw error;
  }
  await remember(file, project.name, Date.now(), !same, upgrade && !saveAs ? active.file : undefined);
  Object.assign(active, { file, version: projectVersion, print: printOf(written.content) });
  await versions().keep(file, written.data, saveAs || upgrade).catch((error) => log.write('versions', error));
  return { file, name: project.name };
}

async function chooseProject() {
  const result = await dialog.showOpenDialog(window, { title: 'Open Cutroom project', filters: [projectType], properties: ['openFile'] });
  return result.canceled ? null : result.filePaths[0];
}

// The files behind a project, looked for at their old places. Without `look` nothing is read from the disk.
async function sourcesOf(data, directory, look = true) {
  const listed = (key) => Array.isArray(data.project?.[key]) ? data.project[key] : [];
  const used = [...(Array.isArray(data.project?.clips) ? data.project.clips : []),
    ...(Array.isArray(data.project?.audioClips) ? data.project.audioClips : []),
    ...[data.project, ...listed('compounds').map((entry) => entry?.project), ...listed('timelines')]
      .flatMap((project) => Array.isArray(project?.tracks) ? project.tracks.flatMap((track) => Array.isArray(track?.clips) ? track.clips : []) : [])];
  const registry = new Map();
  const left = [];
  for (const source of data.sources) {
    if (!source || !assetId(source.id) || registry.has(source.id) || typeof source.name !== 'string' ||
        !Number.isFinite(source.duration) || source.duration <= 0) { left.push(typeof source?.name === 'string' ? `the file “${source.name.slice(0, 80)}”` : 'one media file'); continue; }
    const sampleKey = Object.hasOwn(sampleFiles, source.sampleKey) ? source.sampleKey : null;
    const soundKey = Object.hasOwn(sounds, source.soundKey ?? '') ? source.soundKey : null;
    const shapeKey = Object.hasOwn(shapes, source.shapeKey ?? '') ? source.shapeKey : null;
    const kind = ['audio', 'image'].includes(source.kind) ? source.kind : 'video';
    const relative = typeof source.relative === 'string' && !path.isAbsolute(source.relative) ? path.resolve(directory, source.relative) : null;
    const fallback = typeof source.file === 'string' && path.isAbsolute(source.file) ? source.file : null;
    const candidates = !look ? [] : sampleKey ? [path.join(sampleDir, sampleFiles[sampleKey])]
      : soundKey ? [path.join(soundDir, soundFile(soundKey))] : shapeKey ? [await shapeFile(shapeKey).catch(() => null)] : [relative, fallback, fallback && isEmojiFile(fallback) && path.join(app.getPath('userData'), 'animated-emoji', path.basename(fallback))];
    let asset;
    for (const candidate of candidates.filter(Boolean)) {
      try {
        const found = await media.inspect(candidate, sampleKey, cache, true);
        if (found.kind === kind && !used.some((clip) => clip?.assetId === source.id && clip.out > sourceLimit(clip, found) + 0.002)) {
          asset = { ...found, id: source.id, ...(soundKey && { name: sounds[soundKey].name, soundKey }), ...(shapeKey && { name: shapes[shapeKey].name, shapeKey }) };
          break;
        }
      } catch {}
    }
    registry.set(source.id, asset || {
      id: source.id, name: source.name.slice(0, 250), file: fallback || relative,
      kind, duration: source.duration, width: Number(source.width) || 1920, height: Number(source.height) || 1080,
      fps: Number(source.fps) || 30, sampleRate: Number(source.sampleRate) || 0,
      hasAudio: Boolean(source.hasAudio), sample: Boolean(sampleKey), sampleKey, soundKey, shapeKey, missing: true
    });
  }
  return { registry, left };
}

// Pictures that were kept to compare others with.
let referenceStore;
const references = () => { referenceStore ??= createReferences({ folder: path.join(app.getPath('userData'), 'references'),
  draw(project, time, destination) {
    const [width, height] = canvasSize(project, assets);
    const factor = Math.min(1, 1600 / Math.max(width, height));
    const canvas = { ...project.canvas, mode: 'custom', width: Math.max(16, 2 * Math.round(width * factor / 2)), height: Math.max(16, 2 * Math.round(height * factor / 2)) };
    return renderStill({ ...project, canvas, assets, time, destination });
  } }); return referenceStore; };

// Parts of a timeline that were saved for all projects.
let presetStore;
const ownPresets = () => { presetStore ??= createOwnPresets({ folder: path.join(app.getPath('userData'), 'own-presets'),
  write: (project, file, registry = assets) => writeProject(project, file, registry, 0),
  async read(file) {
    const data = readProject(await fs.readFile(file, 'utf8'));
    const { registry } = await sourcesOf(data, path.dirname(file));
    return { project: repairedProject(data.project, registry).project, registry };
  },
  async draw(project, time, destination) {
    const [width, height] = canvasSize(project, assets);
    const factor = Math.min(1, 1280 / Math.max(width, height));
    const canvas = { ...project.canvas, mode: 'custom', width: Math.max(16, 2 * Math.round(width * factor / 2)), height: Math.max(16, 2 * Math.round(height * factor / 2)) };
    await renderStill({ ...project, canvas, assets, time, destination });
    const picture = nativeImage.createFromPath(destination);
    const part = busyPart(picture.toBitmap(), picture.getSize());
    const shown = part ? picture.crop(part) : picture;
    await fs.writeFile(destination, shown.resize({ width: Math.min(480, shown.getSize().width), quality: 'best' }).toJPEG(86));
  } }); return presetStore; };

function readProject(content) {
  let data;
  try { data = JSON.parse(content); } catch { throw new Error('This is not a readable Cutroom project.'); }
  if (Number.isInteger(data?.version) && data.version > projectVersion) throw Object.assign(new Error('This project was made with a newer version of Cutroom.'), { newer: true });
  if (!Number.isInteger(data?.version) || data.version < 1 || !data.project) throw new Error('This is not a readable Cutroom project.');
  if (!Array.isArray(data.sources)) data.sources = [];
  if (data.sources.length > 500) throw new Error('This project version is unsupported.');
  return data;
}

// The newest copy of a project that opens without a repair.
async function goodVersion(file) {
  const key = versions().keyOf(file);
  for (const { id, time } of await versions().list(key)) {
    try {
      const { data } = await versions().read(key, id);
      const { registry, left } = await sourcesOf(readProject(JSON.stringify(data)), path.dirname(file), false);
      if (left.length) continue;
      validatedProject(data.project, registry);
      return { key, id, time };
    } catch {}
  }
  return null;
}

async function openProject(file, previousFile) {
  const stat = await fs.stat(file).catch(() => null);
  if (!stat?.isFile()) return { missing: true };
  if (stat.size > maxProjectBytes) throw new Error('This project file is too large.');
  const content = await fs.readFile(file, 'utf8');
  let data;
  let registry;
  let repaired;
  try {
    data = readProject(content);
    const found = await sourcesOf(data, path.dirname(file));
    registry = found.registry;
    repaired = repairedProject(data.project, registry);
    repaired.left.unshift(...found.left);
  } catch (error) {
    const version = !error.newer && await goodVersion(file);
    if (!version) throw error;
    log.write('open', error);
    return { damaged: { left: null, version } };
  }
  const { project, left } = repaired;
  await luts().take(path.join(path.dirname(file), 'luts'));
  const position = Number.isFinite(data.position) ? data.position : 0;
  if (left.length) {
    // The damaged file stays as it is. What could be read goes on in a new file.
    log.write('repair', left.join('; '));
    const result = await createProject({ ...project, name: `${project.name.slice(0, 88)} (repaired)` }, registry, position);
    return { ...result, damaged: { left, version: await goodVersion(file) } };
  }
  await remember(file, project.name, stat.mtimeMs, true, previousFile);
  await versions().keep(file, data, true).catch((error) => log.write('versions', error));
  return setActiveProject(project, registry, file, data.version, content, position);
}

// Opens an earlier copy as a new project, so the current one stays.
async function openVersion(key, id) {
  const { file, data: kept, time, title } = await versions().read(key, id);
  const data = readProject(JSON.stringify(kept));
  const { registry } = await sourcesOf(data, path.dirname(file));
  const { project } = repairedProject(data.project, registry);
  const day = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(time);
  return createProject({ ...project, name: `${project.name.replace(/ \([A-Z][a-z]{2} \d+, \d\d:\d\d\)$/, '').slice(0, title ? 36 : 80)} (${title ?? day})` }, registry, Number.isFinite(data.position) ? data.position : 0);
}

// Keeps the project as it was just saved, under a name of the user.
async function keepState(token, name) {
  if (!projectSession || projectSession.token !== token) throw new Error('Open the project again.');
  const title = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  if (!title) throw new Error('Give this state a name.');
  const { file } = projectSession;
  return versions().keep(file, readProject(await fs.readFile(file, 'utf8')), true, title);
}

async function listVersions() {
  if (!projectSession) return { versions: [] };
  const key = versions().keyOf(projectSession.file);
  return { key, versions: (await Promise.all((await versions().list(key)).map(async ({ id, time }) => {
    try {
      const { data: { project }, title } = await versions().read(key, id);
      const tracks = project.tracks ?? legacyTracks(project.clips, project.audioClips ?? []);
      return { id, time, title, duration: evaluate({ ...project, tracks }).duration, clips: tracks.reduce((sum, track) => sum + track.clips.length, 0), captions: project.captions?.length ?? 0 };
    } catch { return null; }
  }))).filter(Boolean) };
}

async function packOpenProject(projectData, position) {
  const registry = new Map(assets);
  const project = validatedProject(projectData, registry);
  const result = await dialog.showOpenDialog(window, { title: 'Choose where to put the project folder', buttonLabel: 'Pack here', properties: ['openDirectory', 'createDirectory'] });
  if (result.canceled) return null;
  const known = new Set((await luts().list()).map(({ key }) => key));
  const keys = new Set([...JSON.stringify([project.tracks, project.compounds, project.timelines]).matchAll(/"([a-f\d]{16})"/g)].map(([, key]) => key).filter((key) => known.has(key)));
  const { folder, project: file, missing } = await packProject({ name: nameForFile(project.name), parent: result.filePaths[0],
    assets: new Map(project.items.map((id) => [id, registry.get(id)])), luts: [...keys].map((key) => luts().fileOf(key)),
    write: (place, moved) => writeProject(project, place, moved, Number.isFinite(position) && position >= 0 ? position : 0),
    advance: (fraction) => tell('media:pack', fraction) });
  recentOutputs.add(file);
  return { file, name: path.basename(folder), missing };
}

// Looks for all missing files at once. A file counts when its name, kind and length are the same.
// The folder in which the last missing file was found again.
let foundIn = '';
const stillMissing = (needs) => [...assets.values()].filter((asset) => asset.missing && Object.hasOwn(needs ?? {}, asset.id) && !asset.sampleKey && !asset.soundKey && !asset.shapeKey && !media.drawnPart(asset));
async function findMissing(needs) {
  const missing = stillMissing(needs);
  if (!missing.length) return { found: [], left: 0 };
  const result = await dialog.showOpenDialog(window, { title: 'Choose a folder to search', buttonLabel: 'Search here', properties: ['openDirectory'] });
  if (result.canceled) return null;
  return missingIn(result.filePaths[0], missing, needs);
}
// The missing files that are in a folder: the same name, kind, length and picture size. Without `take` they are only named.
async function missingIn(folder, missing, needs, take = true) {
  const names = (asset) => [...new Set([asset.name, asset.file && path.basename(asset.file)].filter(Boolean))];
  const places = await findFiles(folder, [...new Set(missing.flatMap(names))]);
  const found = [];
  for (const original of missing) {
    for (const file of names(original).flatMap((name) => places.get(name)).slice(0, 8)) {
      const asset = await media.inspect(file, null, cache).catch(() => null);
      if (!asset || differences(original, asset).length ||
          asset.duration + 0.002 < (Number(needs?.[original.id]) || 0) || assets.get(original.id) !== original) continue;
      if (take) { asset.id = original.id; assets.set(original.id, asset); }
      found.push(take ? media.publicAsset(asset) : { id: original.id, name: original.name });
      break;
    }
  }
  return { found, left: missing.length - found.length };
}

function withExtension(file, extension) {
  return file.toLowerCase().endsWith(extension) ? file : file + extension;
}

async function checkedSources(project, audioOnly = false) {
  const { entries, pictures } = evaluate(project);
  if (!entries.length) throw new Error('Add media to the timeline first.');
  const used = new Map(assets);
  const stems = audioStems(entries, used);
  const affected = new Set(drawnTransitions(project, used).flatMap(({ from, to }) => [from, to]));
  const visual = audioOnly ? [] : pictures.filter(({ clip }) => highestValue(clip, 'opacity') > 0 || affected.has(clip.id)).map(({ clip }) => clip);
  for (const id of new Set([...stems, ...visual].map((clip) => clip.assetId))) {
    const asset = used.get(id);
    if (asset.missing) throw new Error(`Locate ${asset.name} before continuing.`);
    let stat;
    try { stat = await fs.stat(asset.file); } catch { throw new Error(`The source ${asset.name} is unavailable.`); }
    if (`${stat.size}:${stat.mtimeMs}` !== asset.revision) throw new Error(`The source ${asset.name} changed. Reopen the project first.`);
  }
  return used;
}

const tell = (channel, data) => { if (window && !window.isDestroyed()) window.webContents.send(channel, data); };

// Speech recognition and the models for people are not in the installer. They are downloaded here when they are wanted.
let extraStore;
const extras = () => { extraStore ??= createExtras({ folder: path.join(app.getPath('userData'), 'downloads'), fetch: net.fetch,
  included: app.isPackaged ? [] : process.env.CUTROOM_EXTRAS_URL ? [] : [path.join(__dirname, '../../vendor/whisper'), path.join(__dirname, '../../vendor/vision')],
  url: app.isPackaged ? undefined : process.env.CUTROOM_EXTRAS_URL }); return extraStore; };
// Animated emoji and fonts are loaded one by one, when they are wanted.
const onlineSource = (name) => app.isPackaged || !process.env.CUTROOM_ONLINE_URL ? undefined : `${process.env.CUTROOM_ONLINE_URL}${name}/`;
let emojiStore;
const emoji = () => { emojiStore ??= createEmoji({ folder: path.join(app.getPath('userData'), 'animated-emoji'), fetch: net.fetch, url: onlineSource('emoji') }); return emojiStore; };
let fontStore;
const onlineFonts = () => { fontStore ??= createFonts({ folder: path.join(app.getPath('userData'), 'online-fonts'), fetch: net.fetch, url: onlineSource('fonts') }); return fontStore; };
// Everything that is loaded one by one. The page "Optional parts" shows these, see online-sources.js.
const onlineStores = { emoji, fonts: onlineFonts };
const onlineUsage = async () => Object.fromEntries(await Promise.all(Object.entries(onlineStores).map(async ([id, store]) => [id, await store().usage()])));
// Removes what no project of this computer uses. `texts` is what the window has open.
async function cleanOnline(id, texts) {
  if (!Object.hasOwn(onlineStores, id ?? '') || !Array.isArray(texts) || !texts.every((text) => typeof text === 'string')) throw new Error('Invalid request.');
  if (clipJob || exportsList.busy) throw new Error('Wait for the current work to finish.');
  const folder = app.getPath('userData');
  const used = await usedParts({ fontNames: (await onlineFonts().names()), versions: path.join(folder, 'versions'), folders: [projectDirectory, path.join(folder, 'own-presets')],
    projects: [...recent.map(({ file }) => file), path.join(folder, 'brand.json'), captionPresetFile],
    texts: [...texts, JSON.stringify([...assets.values()].map(({ file }) => file ?? ''))] });
  return onlineStores[id]().clean(used[id]);
}
async function loadFont(name) {
  let last = 0;
  await onlineFonts().get(name, (fraction) => { if (Date.now() - last > 80) { last = Date.now(); tell('online-fonts:news', { name, fraction }); } });
  tell('online-fonts:news', { ready: name });
}
const loadFonts = async (value) => { for (const name of fontsIn(value)) await loadFont(name); };
// A video never gets another font than the one that was chosen.
async function fontsThere(project) {
  const wanted = fontsIn(project);
  if (!wanted.size) return;
  const here = new Set(await onlineFonts().names());
  let missing = [...wanted].filter((name) => !here.has(name));
  if (missing.length) { const own = new Set(await installedFonts()); missing = missing.filter((name) => !own.has(name)); }
  if (missing.length) throw new Error(`This project uses ${missing.length === 1 ? 'a font that is' : 'fonts that are'} not on this computer: ${missing.join(', ')}. Load ${missing.length === 1 ? 'it' : 'them'} from the list of fonts, or choose another font, then export again.`);
}
// Any one of these parts is enough. Without one the window with the downloads opens.
function needExtra(ids, what) {
  const ready = ids.find((id) => extras().has(id));
  if (ready) return ready;
  const why = `${what} needs a one-time download. After that it works without internet.`;
  tell('extras:needed', { ids, why });
  throw new Error(`${why} Press Download in the window “Optional parts” (${ids.map((id) => inWords(sizeOf(packs[id]))).join(' or ')}), then try again.`);
}

// Captions and exports both need the whole computer, so they take turns.
let captionsDone = Promise.resolve();
const exportsList = createExports({ write: writeMovie, ready: () => captionsDone, changed: (list) => tell('export:list', list) });
function busyCheck() {
  if (captionJob) throw new Error('Wait for the current caption generation to finish.');
  if (exportsList.busy) throw new Error('Wait for the export to finish, then generate captions.');
}

async function listen(project, language, controller, advance, english) {
  busyCheck();
  const [{ name }] = packs[needExtra(['speech'], 'Speech recognition')].files;
  captionJob = controller;
  let done;
  captionsDone = new Promise((resolve) => { done = resolve; });
  try {
    return await captionEngine.generate({ project, assets: await checkedSources(project, true), language, model: extras().find(name), signal: controller.signal, advance, english });
  } finally { captionJob = null; done(); }
}

// What people say in the files, kept for each file and speech model.
let transcriptStore;
const transcripts = () => { transcriptStore ??= createTranscripts(path.join(app.getPath('userData'), 'transcripts')); return transcriptStore; };
// Where somebody speaks in a file. It is measured once.
const speechRuns = new Map();
function speechOf(asset) {
  const key = asset.fingerprint;
  if (!speechRuns.has(key)) speechRuns.set(key, findSpeech(asset).catch((error) => { speechRuns.delete(key); throw error; }));
  return speechRuns.get(key);
}
// How loud both sides of a file are. It is measured once, too.
const sideLevels = new Map();
function sidesOf(asset) {
  const key = asset.fingerprint;
  if (!sideLevels.has(key)) sideLevels.set(key, measureSides(asset).catch((error) => { sideLevels.delete(key); throw error; }));
  return sideLevels.get(key);
}
// The sound of the room in a recording, as a file of the project. Nothing when it has no quiet place.
async function roomSound(asset, variant) {
  const file = await roomTone(asset, variant, path.join(app.getPath('userData'), 'recordings'));
  if (!file) return null;
  const { imported: [room], errors } = await importPaths([file]);
  if (!room) throw new Error(errors[0]);
  return room;
}
const speechModel = 'best';
const wordsOf = (id, language) => transcripts().read(assets.get(id), language, speechModel);
const hearFiles = (parts, language, controller, advance) => transcripts().hear(parts, assets, { language, model: speechModel }, (project) => listen(project, language, controller, advance));

// Captions for what is heard on the timeline. When only videos talk, their words are kept for each file, and captions after a cut
// need no second wait. With other sound files the whole mix is heard, because nobody knows which of them is a song.
async function captionTimeline(project, language, controller, advance) {
  const { entries, duration } = evaluate(project);
  const files = audible(entries, assets).filter(({ clip }) => !assets.get(clip.assetId).soundKey);
  if (files.length && captionEngine.languages.has(language) && files.every(({ clip }) => assets.get(clip.assetId).kind === 'video')) {
    const known = new Map();
    for (const id of new Set(files.map(({ clip }) => clip.assetId))) {
      const found = await wordsOf(id, language);
      if (found) known.set(id, found);
    }
    const parts = unheard(files, known, assets);
    const [used, wanted] = [files.reduce((sum, { start, end }) => sum + end - start, 0), parts.reduce((sum, { from, to }) => sum + to - from, 0)];
    // A little of a long file is quicker to hear on the timeline.
    if (wanted <= used * 1.3 + 30) {
      if (parts.length) for (const [id, transcript] of await hearFiles(parts, language, controller, advance)) known.set(id, transcript);
      return cuesOf(timelineWords(files, known), 'lines', duration);
    }
  }
  const { captions } = await listen(project, language, controller, advance);
  return cuesOf(captions.flatMap(wordsOfCue), 'lines', duration);
}

const roomFor = async (folder) => { try { const { bavail, bsize } = await fs.statfs(folder); return bavail * bsize; } catch { return Infinity; } };
async function roomCheck(folder, needed, what) {
  const free = await roomFor(folder);
  if (needed > free - 200e6) throw new Error(`${what} needs about ${inWords(needed)}, and only ${inWords(free)} are free on this drive. Choose another drive${what === 'The media' ? ', or save without the media' : ' or a smaller format'}.`);
}
const dateInWords = () => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date());

async function writeMovie({ project, used, options, file: destination, signal, advance }) {
  const { duration } = evaluate(project);
  const { from, to } = options?.range ?? {};
  const format = kindOf(options?.format);
  if (options?.range && !(from >= 0 && to > from && from < duration)) throw new Error('Choose a part inside the timeline.');
  const gif = options?.format === 'gif' && gifShape(options.quality, canvasSize(project, used));
  if (gif && Math.min(to ?? duration, duration) - (from ?? 0) > longestGif + 0.01) throw new Error(`A GIF can be ${longestGif} seconds long at most. Export a part of the video, or an MP4.`);
  // The file gets into its folder at the very end. A folder that takes no file is told before the work.
  const trial = path.join(path.dirname(destination), `.cutroom-${randomUUID()}.tmp`);
  try { await fs.writeFile(trial, ''); } catch (error) {
    if (error.code === 'ENOSPC') throw error;
    throw new Error(`Cutroom cannot write into the folder “${path.basename(path.dirname(destination)) || path.dirname(destination)}”. Choose another one and export again.`);
  } finally { await fs.rm(trial, { force: true }).catch(() => {}); }
  const flavor = flavorOf(format, options?.flavor);
  const review = format === 'review';
  // Captions are drawn into the picture unless something else is asked for. A way that a format does not have falls back to that.
  const way = options?.captions === false || options?.captions === 'none' ? 'none' : captionWays(format, flavor).includes(options?.captions) ? options.captions : 'burn';
  const settings = {
    ...project, captions: way === 'none' ? [] : project.captions, assets: used, signal,
    size: gif ? gif.size : review ? '720' : exportSizes.includes(options?.size) ? options.size : 'source', format, flavor,
    range: options?.range && { from, to },
    fps: gif ? gif.fps : [24, 25, 30, 50, 60].includes(options?.fps) ? options.fps : projectRate(project, used),
    quality: review ? 'small' : options?.quality, ...loudnessWish(project, options?.loudness !== false),
    ...(['track', 'files'].includes(way) && { captionMode: way }), ...(format === 'mp4' && cleanLimit(options?.limit) && { limit: options.limit }),
    ...(review && { review: { name: project.name, date: dateInWords(), text: String(options?.review ?? '').trim().slice(0, 80) } })
  };
  if (exportKinds[format].raw) {
    const [width, height] = exportSize(canvasSize(project, used), settings.size);
    await roomCheck(path.dirname(destination), rawBytes({ format, flavor, width, height, fps: settings.fps, seconds: Math.min(to ?? duration, duration) - (from ?? 0) }), 'This file');
  }
  if (exportKinds[format].handover) await writeHandover({ project, assets: used, format, fps: settings.fps, media: options?.media !== false, compare: options?.compare === true, destination, signal, advance, roomCheck,
    movie: (file, more) => renderMovie({ ...settings, format: 'mp4', quality: 'standard', range: undefined, destination: file, ...more }) });
  else await renderMovie({ ...settings, destination, advance });
  recentOutputs.add(destination);
}

// Sounds from ElevenLabs, with a key the user adds. Windows encrypts it for this account, and the window never gets it back.
function connectSoundMaker() {
  const file = path.join(app.getPath('userData'), 'elevenlabs-key.bin');
  const key = async () => safeStorage.decryptString(await fs.readFile(file));
  const ending = () => key().then((value) => value.slice(-4), () => null);
  const maker = createSoundMaker({ fetch: net.fetch, url: app.isPackaged ? undefined : process.env.CUTROOM_ELEVENLABS_URL, key });
  let making = false;
  handle('maker:status', ending);
  handle('maker:key', async (value) => {
    const next = String(value ?? '').trim();
    await maker.checkKey(next);
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows cannot encrypt the key on this computer, so Cutroom did not save it.');
    await fs.writeFile(file, safeStorage.encryptString(next));
    return ending();
  });
  handle('maker:forget', async () => { await fs.rm(file, { force: true }); return ending(); });
  handle('maker:page', () => shell.openExternal('https://elevenlabs.io/app/settings/api-keys'));
  handle('maker:make', async (wish) => {
    if (making) throw new Error('Another sound is being made. Wait for it to finish.');
    making = true;
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-sound-'));
    try {
      const made = await maker.make(wish ?? {}, folder);
      const key = await ownSounds().add(made, (source) => media.inspect(source, null, cache))
        .catch(() => { throw new Error('ElevenLabs sent something that is not a sound. Look at your account before you try again.'); });
      return { key, sounds: await ownSounds().list() };
    } finally {
      making = false;
      await fs.rm(folder, { recursive: true, force: true }).catch(() => {});
    }
  });
}

// The chat uses a Claude or OpenAI API key that the user adds. Windows encrypts it for this account, and the window never gets it back.
function connectChat(call) {
  const fileOf = (company) => {
    if (!Object.hasOwn(companies, company ?? '')) throw new Error('Choose Claude or OpenAI.');
    return path.join(app.getPath('userData'), `${company}-key.bin`);
  };
  const key = async (company) => safeStorage.decryptString(await fs.readFile(fileOf(company)));
  const urls = app.isPackaged ? {} : { claude: process.env.CUTROOM_CLAUDE_URL, openai: process.env.CUTROOM_OPENAI_URL };
  // Each message has a number, so the window can tell late news of an old chat from this one.
  let round = 0;
  // Windows has no Videos folder on some computers.
  let folder = app.getPath('home');
  try { folder = app.getPath('videos'); } catch {}
  const chat = createChat({ fetch: net.fetch, urls, key, call, folder, tell: (event) => tell('claude:chat', { ...event, round }) });
  const status = async () => Object.fromEntries(await Promise.all(Object.entries(companies).map(async ([company, models]) =>
    [company, { models, ending: await key(company).then((value) => value.slice(-4), () => null) }])));
  handle('claude:chat-status', status);
  handle('claude:chat-key', async (company, value) => {
    const file = fileOf(company);
    const next = String(value ?? '').trim();
    await chat.checkKey(company, next);
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows cannot encrypt the key on this computer, so Cutroom did not save it.');
    await fs.writeFile(file, safeStorage.encryptString(next));
    return status();
  });
  handle('claude:chat-forget', async (company) => { chat.fresh(); await fs.rm(fileOf(company), { force: true }); return status(); });
  // The end travels with the other events. An answer to this call could overtake the last words.
  handle('claude:chat-send', async (text, model, next) => {
    await chat.quiet();
    round = next;
    const end = await chat.send(text, model);
    tell('claude:chat', { type: 'end', round: next, ...end });
  });
  handle('claude:chat-stop', () => chat.stop());
  handle('claude:chat-new', () => chat.fresh());
  handle('claude:chat-page', (page) => {
    const pages = { 'openai-keys': 'https://platform.openai.com/api-keys', 'claude-keys': 'https://platform.claude.com/keys/api-keys', credits: 'https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers' };
    if (Object.hasOwn(pages, page ?? '')) return shell.openExternal(pages[page]);
  });
  // Captions are translated with the same key, without the chat.
  const working = async () => Object.entries(await status()).flatMap(([, { models, ending }]) => ending ? models : []);
  const hear = async (project, controller, advance) => (await listen(validatedProject(project, assets), 'auto', controller, ({ fraction }) => advance(fraction), true)).captions;
  const translator = connectTranslator({ handle, tell, ai: { ways: working, ask: createAsker({ fetch: net.fetch, urls, key }) }, hear: Object.assign(hear, { ready: () => extras().has('speech') }), inUse: busyCheck,
    offline: createOfflineTranslator({ extras, need: (ids, why) => tell('extras:needed', { ids, why }) }) });
  window.webContents.on('did-start-loading', () => { chat.fresh(); translator.stop(); });
}

// Everything Claude and Codex can reach. It is off until the user presses Connect.
function connectClaude() {
  const switchFile = path.join(app.getPath('userData'), 'claude.json');
  const setup = createSetup({ command: process.execPath, args: [...(app.isPackaged ? [] : [app.getAppPath()]), '--mcp'] });
  const questions = new Map();
  dropQuestions = () => { for (const { reject } of questions.values()) reject(new Error('The Cutroom window stopped and is opening again. Read the project again, then continue.')); questions.clear(); };
  let count = 0;
  function ask(action, args) {
    if (!window || window.isDestroyed()) throw new Error('Cutroom is closing.');
    const id = ++count;
    return new Promise((resolve, reject) => {
      questions.set(id, { resolve, reject });
      window.webContents.send('claude:ask', { id, action, args });
    });
  }
  async function current({ whole } = {}) {
    const project = validatedProject((await ask('project', { whole })).project, assets);
    return { project, assets: await checkedSources(project) };
  }
  const call = createActions({ speak: speakText, voices, ask, keepProject, brand: { read: () => brand().read(), logo: brandLogo }, project: current, media: () => assets, importPaths, soundAsset, ownSounds: () => ownSounds().list(), shapeAsset, loadFonts, workMedia, findPeople, findBeats, speechOf, sidesOf, roomSound, fitMusic, wordsOf, wavesOf: (asset) => media.waveform(asset, cache), recentProjects: listRecent,
    graphicFolder: path.join(app.getPath('userData'), 'graphics'), announce: (state) => tell('claude:activity', state),
    transcribe: (project, language, advance, controller) => captionTimeline(project, language, controller, ({ fraction }) => advance(fraction)),
    async exportMovie(project, file, options, advance, controller) {
      await fontsThere(project);
      await exportsList.add(file, { project, used: await checkedSources(project), options }, { controller, advance }).work;
    } });
  const link = createLink({ name: pipeName(), call, changed: () => tell('claude:link', link.status()) });
  handle('claude:answer', (id, answer) => {
    const question = questions.get(id);
    questions.delete(id);
    if (answer?.error) question?.reject(new Error(String(answer.error)));
    else question?.resolve(answer?.result);
  });
  // The window sends a new version of the project here before it accepts it.
  handle('claude:check', (projectData) => validatedProject(projectData, assets));
  handle('claude:status', async () => ({ ...await setup.status(), link: link.status() }));
  handle('claude:connect', async (which) => {
    const status = await setup.connect(which);
    await writeText(switchFile, JSON.stringify({ on: true }));
    await link.start();
    return { ...status, link: link.status() };
  });
  // For people who add Cutroom to another app by hand.
  handle('claude:allow', async () => { await writeText(switchFile, JSON.stringify({ on: true })); await link.start(); return { ...await setup.status(), link: link.status() }; });
  // The link stays open while another app still uses it. Without a name, it closes for all.
  handle('claude:disconnect', async (which) => {
    const status = which ? await setup.disconnect(which) : await setup.status();
    if (!which || !status.app.connected && !status.code.connected && !status.codex.connected) {
      await writeText(switchFile, JSON.stringify({ on: false }));
      link.stop();
    }
    return { ...status, link: link.status() };
  });
  handle('claude:copy', async (kind) => {
    const { manual } = await setup.status();
    if (Object.hasOwn(manual, kind ?? '')) clipboard.writeText(manual[kind]);
  });
  window.webContents.on('did-start-loading', () => {
    for (const { reject } of questions.values()) reject(new Error('Cutroom restarted its window. Try again.'));
    questions.clear();
  });
  connectChat(call);
  connectSoundMaker();
  fs.readFile(switchFile, 'utf8').then((data) => { if (JSON.parse(data).on === true) return link.start(); }).catch(() => {});
}

function connect() {
  function projectAction(channel, action) {
    handle(channel, (...args) => {
      const work = projectQueue.then(() => action(...args));
      projectQueue = work.catch(() => {});
      return work;
    });
  }
  projectAction('sample:load', loadSample);
  projectAction('project:new', () => createProject());
  // A part of the open project becomes a project of its own.
  projectAction('project:part', (data) => createProject(data, new Map(assets)));
  projectAction('project:recent', listRecent);
  projectAction('project:remove', async (id) => {
    const entry = recentEntry(id);
    if (entry) { entry.removed = true; await writeRecent(); }
  });
  projectAction('project:open', async (id, locate) => {
    if (id == null) {
      const file = await chooseProject();
      return file ? openProject(file) : null;
    }
    const entry = recentEntry(id);
    if (!entry) return null;
    if (!locate) return openProject(entry.file);
    const file = await chooseProject();
    return file ? openProject(file, entry.file) : null;
  });
  projectAction('project:asked', async () => {
    const wish = asked;
    asked = undefined;
    if (!wish) return null;
    const result = await openProject(wish.file);
    return wish.crashed ? { ...result, crashed: true } : result;
  });
  projectAction('project:versions', listVersions);
  projectAction('project:version', openVersion);
  projectAction('project:keep', keepState);
  projectAction('project:pack', packOpenProject);
  handle('project:missing', findMissing);
  handle('log:show', async () => {
    if (!await fs.access(log.file).then(() => true, () => false)) return false;
    shell.showItemInFolder(log.file);
    return true;
  });
  handle('media:choose', async (audioOnly) => {
    const audio = audioOnly === true;
    const result = await dialog.showOpenDialog(window, { title: audio ? 'Import audio' : 'Import media',
      filters: audio ? [{ name: 'Audio files', extensions: media.audioExtensions }] : [mediaType],
      properties: ['openFile', 'multiSelections'] });
    return result.canceled ? { imported: [], errors: [] } : importPaths(result.filePaths);
  });
  handle('media:drop', importPaths);
  // Which file was copied in the Explorer, if any. Its first name is enough to see that it is another one.
  handle('media:copied', async () => {
    const kind = 'electron application/osclipboard;format="FileNameW"';
    if (!await clipboard.has(kind)) return '';
    const name = await clipboard.read().then(([item]) => item.getType(kind)).then((blob) => blob.arrayBuffer()).catch(() => null);
    return name ? Buffer.from(name).toString('utf16le').replace(/\0.*$/s, '') : 'files';
  });
  // The window gets the files of the clipboard with the event that this makes.
  handle('media:paste', () => window.webContents.paste());
  handle('media:sound', soundAsset);
  handle('sounds:list', () => ownSounds().list());
  handle('sounds:add', async (halal) => {
    const result = await dialog.showOpenDialog(window, { title: halal === true ? 'Add halal tracks' : 'Add to your sounds', filters: [{ name: 'Audio files', extensions: media.audioExtensions }],
      properties: ['openFile', 'multiSelections'] });
    return keepSounds(result.canceled ? [] : result.filePaths, halal === true);
  });
  handle('sounds:keep', (ids) => {
    if (!Array.isArray(ids)) throw new Error('Invalid request.');
    return keepSounds(ids.map((id) => assets.get(id)).filter((asset) => asset?.kind === 'audio' && !asset.missing && !asset.soundKey).map(({ file }) => file));
  });
  handle('sounds:remove', async (key) => {
    await ownSounds().remove(key);
    return ownSounds().list();
  });
  handle('media:shape', shapeAsset);
  handle('brand:get', () => brand().read());
  handle('brand:save', (change) => brand().save(change));
  handle('brand:logo', chooseLogo);
  handle('brand:asset', brandLogo);
  handle('emoji:list', () => emoji().codes());
  handle('emoji:get', async (code) => { await emoji().get(code); return true; });
  handle('emoji:add', async (code) => importPaths([await emoji().get(code)]));
  handle('fonts:list', installedFonts);
  handle('online:usage', onlineUsage);
  handle('online:clean', cleanOnline);
  handle('online-fonts:list', () => onlineFonts().names());
  handle('online-fonts:get', loadFont);
  handle('media:relink', async (id, minimumDuration) => {
    const original = assets.get(id);
    if (!original?.missing || !Number.isFinite(minimumDuration) || minimumDuration < 0) return null;
    const result = await dialog.showOpenDialog(window, { title: 'Locate source media',
      filters: [mediaType], properties: ['openFile'] });
    if (result.canceled) return null;
    const asset = await media.inspect(result.filePaths[0], null, cache);
    if (asset.kind !== original.kind) throw new Error(`Choose a replacement ${original.kind} file.`);
    if (asset.duration + 0.002 < minimumDuration) throw new Error('The replacement is shorter than the timeline trim points.');
    // Another file can be wanted, but never without saying so.
    const other = differences(original, asset);
    if (other.length || asset.name.toLowerCase() !== original.name.toLowerCase()) {
      const { response } = await dialog.showMessageBox(window, { type: 'question', title: 'Cutroom', message: `Use “${asset.name}” for “${original.name}”?`, detail: other.length ? `It is not the same file: ${other.join(', ')}.` : 'The length and the size are the same, only the name is another one.', buttons: ['Use it', 'Cancel'], defaultId: other.length ? 1 : 0, cancelId: 1 });
      if (response !== 0 || assets.get(id) !== original) return null;
    }
    foundIn = path.dirname(result.filePaths[0]);
    asset.id = id;
    assets.set(id, asset);
    return media.publicAsset(asset);
  });
  handle('media:nearby', async (needs, take) => foundIn ? missingIn(foundIn, stillMissing(needs), needs, take === true) : { found: [], left: 0 });
  handle('media:facts', () => factsOf(assets));
  handle('media:details', async (id) => {
    const asset = assets.get(id);
    if (!asset) throw new Error('This file is not part of the project.');
    return asset.missing ? { missing: true, folder: asset.file ? path.dirname(asset.file) : '' } : detailsOf(asset);
  });
  handle('media:artwork', async (id) => {
    const asset = assets.get(id);
    if (!asset || asset.missing) return { cover: null, peaks: [] };
    if (!analysis.has(asset.fingerprint)) {
      const work = artworkQueue.then(() => Promise.allSettled([
        asset.kind !== 'audio' ? media.thumbnail(asset, cache, sampleDir) : null, media.waveform(asset, cache)
      ])).then(([cover, wave]) => ({ available: Boolean(cover.value), peaks: wave.status === 'fulfilled' ? wave.value : [] }));
      artworkQueue = work;
      analysis.set(asset.fingerprint, work);
    }
    const { available, peaks } = await analysis.get(asset.fingerprint);
    return { cover: available ? `cutroom://media/${id}/cover?v=${asset.fingerprint}` : null, peaks };
  });
  // The small pictures along a clip have a line of their own: a large file takes half a minute, and nothing else should wait for it.
  handle('media:strip', async (id) => {
    const asset = assets.get(id);
    if (!asset || asset.missing || asset.kind !== 'video') return null;
    if (!strips.has(asset.fingerprint)) {
      stripQueue = Promise.all([stripQueue, artworkQueue]).then(() => media.filmstrip(asset, cache)).then(Boolean, () => false);
      strips.set(asset.fingerprint, stripQueue);
    }
    return await strips.get(asset.fingerprint) ? { url: `cutroom://media/${id}/strip?v=${asset.fingerprint}`, count: media.stripFrames(asset) } : null;
  });
  handle('media:proxy', async (id) => {
    const asset = assets.get(id);
    if (!asset || asset.missing) throw new Error('Source media unavailable.');
    return media.makePreview(asset);
  });
  handle('media:measure', async (id, time, log) => {
    const asset = assets.get(id);
    if (!asset || asset.missing || asset.kind === 'audio' || !Number.isFinite(time) || time < 0) throw new Error('This clip has no picture to look at.');
    return media.measure(asset, time, Object.hasOwn(logs, log ?? '') ? log : undefined);
  });
  handle('media:pixels', async (id, time) => {
    const asset = assets.get(id);
    if (!asset || asset.missing || asset.kind === 'audio' || !Number.isFinite(time) || time < 0) throw new Error('This clip has no picture to look at.');
    return media.smallPicture(asset, time);
  });
  handle('lut:choose', async () => {
    const result = await dialog.showOpenDialog(window, { title: 'Add LUT files', filters: [{ name: 'LUT files', extensions: ['cube'] }], properties: ['openFile', 'multiSelections'] });
    const added = [];
    for (const file of result.canceled ? [] : result.filePaths) added.push(await luts().add(file));
    return added;
  });
  handle('lut:list', () => luts().list());
  handle('lut:read', (key) => luts().read(key));
  handle('lut:save', (lut) => {
    if (!Number.isInteger(lut?.size) || lut.size < 2 || lut.size > 65 || !(lut.data instanceof Float32Array) || lut.data.length !== lut.size ** 3 * 3 || !lut.data.every(Number.isFinite)) throw new Error('Invalid request.');
    return luts().save(lut);
  });
  handle('media:work', (id, from, to, work) => workMedia(id, from, to, work));
  handle('media:track', (id, options) => trackSpot(id, options));
  handle('media:shots', (id, from, to) => shotsOf(id, from, to));
  useModels((name) => extras().find(name), () => needExtra(['people'], 'This tool'));
  useSeparator((name) => extras().find(name), () => needExtra(['separate'], 'Separating voice and music'));
  handle('extras:list', () => extras().status());
  handle('extras:get', (id) => extras().download(id, (news) => tell('extras:progress', news)));
  handle('extras:stop', () => extras().stop());
  handle('extras:remove', async (id) => { if (captionJob || clipJob || exportsList.busy) throw new Error('Wait for the current work to finish.'); await closePeople(); await extras().remove(id); });
  handle('people:find', (id, options) => findPeople(id, options));
  handle('people:faces', async (key) => {
    if (!validFaceKey(key)) throw new Error('Invalid request.');
    return fs.readFile(path.join(faceFolder(), `${key}.faces`));
  });
  handle('media:work-cancel', () => clipJob?.abort());
  handle('media:beats', async (id) => {
    const asset = assets.get(id);
    if (!asset || asset.missing || !asset.hasAudio) throw new Error('This clip has no sound to listen to.');
    return findBeats(asset);
  });
  handle('media:record', async (data, skip) => {
    if (!(data instanceof Uint8Array) || !data.length || data.length > 300e6 || !Number.isFinite(skip) || skip < 0 || skip > 1) throw new Error('The recording is empty.');
    return importPaths([await saveRecording(data, skip, path.join(app.getPath('userData'), 'recordings'))]);
  });
  handle('speech:voices', () => voices(true));
  handle('speech:speak', (wish) => speakText(wish));
  handle('media:block', (id, variant, number) => {
    const asset = assets.get(id);
    if (!asset || asset.missing || !asset.hasAudio || variant !== '' && !isSoundVariant(variant) || !Number.isInteger(number) || number < 0) throw new Error('This sound is unavailable.');
    return media.soundBlock(asset, variant, number);
  });
  handle('media:voice', async (id, variant) => {
    const asset = assets.get(id);
    if (!asset || asset.missing || !asset.hasAudio) throw new Error('This clip has no sound to clean.');
    if (!isSoundVariant(variant)) throw new Error('This voice effect does not exist.');
    return media.voicePreview(asset, variant);
  });
  const sounding = (id) => {
    const asset = assets.get(id);
    if (!asset || asset.missing || !asset.hasAudio) throw new Error('This clip has no sound to listen to.');
    return asset;
  };
  handle('media:sides', (id) => sidesOf(sounding(id)));
  handle('media:room', (id, variant) => {
    if (variant !== '' && !isSoundVariant(variant)) throw new Error('This sound is unavailable.');
    return roomSound(sounding(id), variant);
  });
  handle('media:fit', (id, wish) => {
    const asset = sounding(id);
    if (![wish?.from, wish?.length].every(Number.isFinite) || wish.from < 0 || wish.from >= asset.duration || wish.length < 0.5 || wish.length > 6 * 3600) throw new Error('This length is not possible.');
    return fitMusic(asset, { from: wish.from, length: wish.length });
  });
  handle('media:speech', async (id) => {
    const asset = assets.get(id);
    return !asset || asset.missing || !asset.hasAudio ? [] : speechOf(asset);
  });
  // Only the newest wish counts. An older one stops.
  let measuring;
  handle('sound:measure', async (projectData) => {
    measuring?.abort();
    const controller = measuring = new AbortController();
    const project = validatedProject(projectData, assets);
    const stems = audioStems(evaluate(project).entries, assets);
    if (stems.some((clip) => assets.get(clip.assetId).missing)) return null;
    try { return await measureSound({ ...project, assets, ...loudnessWish(project), signal: controller.signal }); }
    catch (error) { if (controller.signal.aborted) return null; throw error; }
  });
  projectAction('project:save', saveProject);
  handle('captions:run', async (projectData, language) => {
    const controller = new AbortController();
    try {
      const captions = await captionTimeline(validatedProject(projectData, assets), language, controller, (progress) => tell('captions:progress', progress));
      return controller.signal.aborted ? { canceled: true } : { captions };
    } catch (error) {
      if (controller.signal.aborted) return { canceled: true };
      throw error;
    }
  });
  handle('captions:cancel', () => captionJob?.abort());
  handle('speech:words', async (ids, language) => {
    if (!Array.isArray(ids) || !captionEngine.languages.has(language)) throw new Error('Invalid request.');
    const found = [];
    for (const id of new Set(ids)) {
      const asset = assets.get(id);
      const transcript = asset?.hasAudio && !asset.missing && await wordsOf(id, language);
      if (transcript) found.push([id, transcript]);
    }
    return found;
  });
  handle('speech:hear', async (parts, language) => {
    if (!Array.isArray(parts) || !parts.length || !captionEngine.languages.has(language) || new Set(parts.map((part) => part?.id)).size !== parts.length || parts.some(({ id, from, to }) => {
      const asset = assets.get(id);
      return !asset?.hasAudio || !(from >= 0) || !(to > from) || to > asset.duration + 0.01;
    })) throw new Error('Invalid request.');
    const controller = new AbortController();
    try { return { heard: [...await hearFiles(parts.map(({ id, from, to }) => ({ id, from, to })), language, controller, (progress) => tell('speech:progress', progress))] }; }
    catch (error) {
      if (controller.signal.aborted) return { canceled: true };
      throw error;
    }
  });
  handle('captions:presets', captionPresets);
  handle('compound:draw', (name, project) => drawCompound(name, project));
  handle('compound:preview', (name, project, jobId) => drawCompoundPreview(name, project, jobId));
  handle('compound:draw-background', (name, project, jobId) => drawCompoundBackground(name, project, jobId));
  handle('presets:list', () => ownPresets().list());
  handle('presets:save', async (name, project) => { await ownPresets().save(name, validatedProject({ ...project, name: 'Preset' }, assets)); return ownPresets().list(); });
  handle('presets:rename', async (id, name) => { await ownPresets().rename(id, name); return ownPresets().list(); });
  handle('presets:remove', async (id) => { await ownPresets().remove(id); return ownPresets().list(); });
  handle('references:list', () => references().list());
  handle('references:save', async (name, project, time) => {
    if (!Number.isFinite(time) || time < 0) throw new Error('There is no picture at this moment.');
    await references().save(name, validatedProject(project, assets), time);
    return references().list();
  });
  handle('references:rename', async (id, name) => { await references().rename(id, name); return references().list(); });
  handle('references:remove', async (id) => { await references().remove(id); return references().list(); });
  // The files of a preset come into the open project with it.
  handle('presets:open', async (id) => {
    const { project, registry } = await ownPresets().open(id);
    for (const [key, asset] of registry) if (!assets.has(key) || assets.get(key).missing) assets.set(key, asset);
    return { project, assets: project.items.map((key) => media.publicAsset(assets.get(key))) };
  });
  handle('captions:read', async () => {
    const result = await dialog.showOpenDialog(window, { title: 'Load captions', filters: [{ name: 'Subtitle files', extensions: ['srt', 'vtt'] }], properties: ['openFile'] });
    if (result.canceled || !result.filePaths[0]) return null;
    const file = result.filePaths[0];
    if ((await fs.stat(file)).size > 10e6) throw new Error('This file is too large for captions.');
    const cues = subtitles.parse(subtitles.decode(await fs.readFile(file)));
    if (!cues.length) throw new Error(`No captions with times were found in ${path.basename(file)}.`);
    if (cues.length > 20000) throw new Error('This file has more than 20,000 captions.');
    return cues;
  });
  handle('captions:save', async (projectData, show) => {
    const project = validatedProject(projectData, assets);
    const { duration } = evaluate(project);
    if (!project.captions.some((cue) => cue.start < duration)) throw new Error('There are no captions in the current timeline.');
    const result = await dialog.showSaveDialog(window, { title: 'Save captions as SRT',
      defaultPath: `${nameForFile(project.name)}.srt`, filters: [subtitleType] });
    if (result.canceled || !result.filePath) return null;
    await writeText(withExtension(result.filePath, '.srt'), subtitles.srt(project.captions, duration, ['first', 'second'].includes(show) ? show : 'both', project.captionAppearance));
    return true;
  });
  handle('export:run', async (projectData, options) => {
    const project = validatedProject(projectData, assets);
    const format = kindOf(options?.format);
    const { name } = exportKinds[format];
    const { ending, folder } = endingOf(format, options?.flavor);
    await fontsThere(project);
    const used = await checkedSources(project);
    // What becomes several files gets a folder of its own, and the person types the name of that.
    const result = await dialog.showSaveDialog(window, folder ? { title: `Name of the new folder`, buttonLabel: 'Make folder', defaultPath: `${nameForFile(project.name)} ${folder}` }
      : { title: `Export ${name}`, defaultPath: `${nameForFile(project.name)}.${ending}`, filters: [{ name, extensions: [ending] }] });
    if (result.canceled || !result.filePath) return { canceled: true };
    const destination = folder ? result.filePath : withExtension(result.filePath, `.${ending}`);
    if (folder) await freeFolder(destination);
    const resolved = await fs.realpath(destination).catch(() => destination);
    if ([...used.values()].some((asset) => asset.file?.toLowerCase() === resolved.toLowerCase())) {
      throw new Error('Choose a destination other than an imported source video.');
    }
    const { id, work } = exportsList.add(destination, { project, used, options });
    work.catch(() => {}); // The list tells how it ended.
    return { id, name: path.basename(destination) };
  });
  // Several presets at once: each becomes a file in the chosen folder and waits its turn on the list.
  handle('export:several', async (projectData, wanted) => {
    const project = validatedProject(projectData, assets);
    if (!Array.isArray(wanted) || !wanted.length || wanted.length > 50) throw new Error('Tick at least one preset.');
    // Another timeline of the project comes with its file.
    const films = [];
    for (const { project: other } of wanted) films.push(other === undefined ? project : validatedProject(other, assets));
    const usedBy = new Map();
    for (const film of new Set(films)) { await fontsThere(film); usedBy.set(film, await checkedSources(film)); }
    const { canceled, filePaths: [chosen] = [] } = await dialog.showOpenDialog(window, { title: 'Folder for the files', buttonLabel: 'Save here', properties: ['openDirectory', 'createDirectory'] });
    if (canceled || !chosen) return { canceled: true };
    const taken = new Set(exportsList.list().filter(({ state }) => ['waiting', 'running'].includes(state)).map(({ file }) => path.resolve(file).toLowerCase()));
    for (const [index, { name, options }] of wanted.entries()) {
      const { ending } = endingOf(kindOf(options?.format), options?.flavor);
      const stem = path.join(chosen, nameForFile(String(name ?? '').slice(0, 180)));
      // A file that is there is never replaced here, because nobody was asked about it.
      let destination;
      for (let turn = 1; !destination || taken.has(destination.toLowerCase()) || await fs.access(destination).then(() => true, () => false); turn++) destination = `${stem}${turn > 1 ? ` ${turn}` : ''}${ending ? `.${ending}` : ''}`;
      taken.add(destination.toLowerCase());
      exportsList.add(destination, { project: films[index], used: usedBy.get(films[index]), options }).work.catch(() => {});
    }
    return { count: wanted.length };
  });
  // Whether the chip can make AV1, and how large the files of a project are.
  handle('export:abilities', async (projectData) => {
    const project = validatedProject(projectData, assets);
    const ids = new Set(project.tracks.flatMap(({ clips }) => clips.map(({ assetId }) => assetId)));
    const sizes = await Promise.all([...ids].map(async (id) => [id, await fs.stat(assets.get(id)?.file ?? '').then(({ size }) => size, () => 0)]));
    return { av1: Boolean(await av1Encoder()), sizes: Object.fromEntries(sizes) };
  });
  handle('export:list', () => exportsList.list());
  handle('export:clear', () => exportsList.clear());
  handle('export:cover', async (projectData, time, captions) => {
    const project = validatedProject(projectData, assets);
    if (!Number.isFinite(time) || time < 0) throw new Error('Move the playhead to the frame you want.');
    const used = await checkedSources(project);
    const result = await dialog.showSaveDialog(window, { title: 'Save cover image', defaultPath: `${nameForFile(project.name)} cover.jpg`,
      filters: [{ name: 'JPEG image', extensions: ['jpg'] }, { name: 'PNG image', extensions: ['png'] }] });
    if (result.canceled || !result.filePath) return { canceled: true };
    const destination = /\.(jpe?g|png)$/i.test(result.filePath) ? result.filePath : `${result.filePath}.jpg`;
    const resolved = await fs.realpath(destination).catch(() => destination);
    if ([...used.values()].some((asset) => samePath(asset.file, resolved))) throw new Error('Choose a destination other than an imported source.');
    await renderStill({ ...project, captions: captions === false ? [] : project.captions, assets: used, time, destination });
    recentOutputs.add(destination);
    return { file: destination, name: path.basename(destination) };
  });
  handle('export:cancel', (id) => exportsList.cancel(id));
  handle('export:reveal', (file) => { if (recentOutputs.has(file)) shell.showItemInFolder(file); });
  // Shows the file of a clip in its folder.
  handle('media:show', async (id) => {
    const asset = assets.get(id);
    if (!asset?.file || asset.sampleKey || asset.soundKey || asset.shapeKey) throw new Error('This one comes with Cutroom and has no file of its own.');
    if (!await fs.access(asset.file).then(() => true, () => false)) throw new Error('The file is not there any more. Use “Link to media” to find it again.');
    shell.showItemInFolder(asset.file);
  });
  // The window goes at once. What was still at work stops and removes its unfinished files.
  handle('window:close', async () => {
    allowedToClose = true;
    window.hide();
    captionJob?.abort();
    await Promise.race([Promise.all([exportsList.stop(), stopHelpers()]), new Promise((resolve) => { setTimeout(resolve, 4000); })]);
    window.close();
  });
}

app.whenReady().then(async () => {
  cache = path.join(app.getPath('userData'), 'media-cache');
  projectDirectory = path.join(app.getPath('userData'), 'projects');
  recentFile = path.join(app.getPath('userData'), 'recent-projects.json');
  captionPresetFile = path.join(app.getPath('userData'), 'caption-presets.json');
  await Promise.all([fs.mkdir(cache, { recursive: true }), fs.mkdir(projectDirectory, { recursive: true })]);
  await loadRecent();
  tidyParts(partFolder()).catch(() => {});
  tidyTemporary().catch(() => {});
  // A copy that was being written when the app closed is no use.
  for (const name of await fs.readdir(cache)) if (/\.[a-f\d-]{36}\.\w+$/.test(name)) await fs.rm(path.join(cache, name), { force: true }).catch(() => {});
  protocol.handle('cutroom', serve);
  recorder = createRecorder({ window: () => window, handle, tell, folder: path.join(app.getPath('userData'), 'recordings', 'screen'), run: media.run, ffmpeg: media.ffmpeg, importPaths, log });
  // The page may fill the screen with the preview and listen to the microphone for a voice-over. The camera and the screen are there
  // only while the recorder is open. Everything else stays off.
  session.defaultSession.setPermissionRequestHandler((contents, permission, respond, details) =>
    respond(contents === window?.webContents && (permission === 'fullscreen' || recorder.allows(contents, permission, permission === 'display-capture' ? ['screen'] : details.mediaTypes))));
  session.defaultSession.setPermissionCheckHandler((contents, permission, _origin, details) =>
    recorder.allows(contents, permission, [details.mediaType]));
  Menu.setApplicationMenu(null);
  app.setAppUserModelId('studio.cutroom.editor');
  connect();
  window = new BrowserWindow({
    width: 1440, height: 900, minWidth: 940, minHeight: 680, show: false,
    title: 'Cutroom', backgroundColor: '#151613',
    ...(process.platform === 'win32' && { titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#181a16', symbolColor: '#dadcd2', height: 54 } }),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false }
  });
  // Electron shows no right-click menu of its own, so offer one for text fields and selected text.
  window.webContents.on('context-menu', (_event, { isEditable, selectionText, editFlags }) => {
    if (!isEditable && !selectionText) return;
    const item = (role, enabled) => ({ role, enabled });
    Menu.buildFromTemplate(isEditable ? [item('cut', editFlags.canCut), item('copy', editFlags.canCopy),
      item('paste', editFlags.canPaste), { type: 'separator' }, item('selectAll', editFlags.canSelectAll)]
      : [item('copy', editFlags.canCopy)]).popup({ window });
  });
  // Only the preview on a second screen may open as a window of its own.
  setUpSecondScreen(window, path.join(app.getPath('userData'), 'second-screen.json'));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.on('close', (event) => {
    if (allowedToClose || window.webContents.isCrashed()) return;
    event.preventDefault();
    if (recorder.running) { recorder.stop(); return; }
    window.webContents.send('window:close-request');
  });
  // Whatever closed the window, nothing goes on unseen: hidden pages would keep the program running.
  window.on('closed', () => {
    recorder.drop();
    exportsList.stop();
    captionJob?.abort();
    closePages();
    closePeople();
    stopHelpers();
  });
  window.webContents.on('console-message', ({ level, message, sourceId, lineNumber }) => {
    if (level === 'error') log.write('window', `${message} (${sourceId}:${lineNumber})`);
  });
  // A window that stopped comes back with the project as it was last saved, unless it stops again and again.
  const crashes = [];
  window.webContents.on('render-process-gone', (_event, { reason, exitCode }) => {
    if (reason === 'clean-exit' || allowedToClose) return;
    log.write('crash', `${reason} ${exitCode}`);
    crashes.push(Date.now());
    captionJob?.abort();
    recorder.drop();
    dropQuestions();
    if (crashes.filter((time) => Date.now() - time < 60_000).length > 3) {
      dialog.showErrorBox('Cutroom keeps stopping', `Your project is saved. Restart the computer, then open Cutroom again. The details are in ${log.file}`);
      app.exit(1);
      return;
    }
    asked = projectSession && { file: projectSession.file, crashed: true };
    setImmediate(() => window.loadURL(appURL).catch((error) => log.write('crash', error)));
  });
  app.on('child-process-gone', (_event, { type, reason, exitCode }) => { if (reason !== 'clean-exit') log.write('crash', `${type} ${reason} ${exitCode}`); });
  window.once('ready-to-show', () => window.show());
  connectClaude();
  await window.loadURL(appURL);
}).catch((error) => {
  log.write('start', error);
  dialog.showErrorBox('Cutroom could not start', error.message);
  app.exit(1);
});

app.on('window-all-closed', () => app.quit());
