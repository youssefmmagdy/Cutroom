// Carries out what Claude asks for. Edits go through the open window, so its undo, selection and autosave stay right.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { analyzeFile } = require('./analyze.cjs');
const { base, ffmpeg, imageFormat, inputs, run, stillFile, toSdr } = require('./media.cjs');
const { renderGraphic, renderStill } = require('./render.cjs');
const { endingOf, exportKinds } = require('../renderer/export-kinds.js');
const { cleanLimit } = require('../renderer/file-size.js');
const { findLooks, unknownLook } = require('../renderer/look-search.js');
const { fitNote, musicWish, noFit } = require('../renderer/music-fit.js');
const { roomPlaces } = require('../renderer/room-tone.js');
const { checkProject, speaks } = require('../renderer/check-up.js');
const { cleanWork, elapsedAt, evaluate, faceRange, isFrozen, projectRate, workClip, workRange } = require('../renderer/project-model.js');
const { separateChoices, separateWork } = require('../renderer/separate.js');
const { sounds } = require('../renderer/sound-library.js');
const { shapesIn, shapesInVideo, videoTemplates } = require('../renderer/templates.js');
const { shapesOf, soundsIn } = require('../renderer/moves.js');
const { captionLooks } = require('../renderer/caption-looks.js');
const { soundShift } = require('../renderer/cut-tools.js');
const { talkers, unheard, wordsOfCue } = require('../renderer/transcript.js');
const { spareTime } = require('./spare-time.cjs');

const round = (value) => Number(value.toFixed(3));
// With more words than this, their times are only told for a part of the video.
const timedWords = 900;
const exists = (file) => fs.access(file).then(() => true, () => false);
// Waits for the work, but not longer than this. The timer ends with the work.
async function within(work, ms, late) {
  let timer;
  try { return await Promise.race([work, new Promise((resolve) => { timer = setTimeout(resolve, ms, late); })]); }
  finally { clearTimeout(timer); }
}

function finite(value, name, low, high) {
  if (!Number.isFinite(value) || value < low || value > high) throw new Error(`${name} must be a number from ${low} to ${high}.`);
  return value;
}

async function newFile(file, extensions) {
  if (typeof file !== 'string' || !path.isAbsolute(file)) throw new Error('file must be a full path.');
  if (!extensions.includes(path.extname(file).toLowerCase())) throw new Error(extensions[0] ? `file must end in ${extensions.join(' or ')}.` : 'This kind makes a new folder: give its path without an ending.');
  if (!await exists(path.dirname(file))) throw new Error(`There is no folder ${path.dirname(file)}.`);
  if (await exists(file)) throw new Error('A file with this name exists. Choose a new name: Cutroom does not replace files for you.');
  return file;
}

// `ask` runs an action in the editor window. `project` gives its checked project, `media` the files behind it.
function createActions({ speak, voices, ask, project, media, importPaths, soundAsset, ownSounds, shapeAsset, loadFonts, workMedia, findPeople, findBeats, speechOf, sidesOf, roomSound, fitMusic, wavesOf, wordsOf, publicAsset, exportMovie, transcribe, recentProjects, keepProject, brand, graphicFolder, announce }) {
  const measured = new Map();
  let frames = Promise.resolve();
  let job = null;

  function measure(asset) {
    if (asset.missing) throw new Error(`${asset.name} is missing on this computer.`);
    if (!measured.has(asset.fingerprint)) {
      const work = analyzeFile(asset);
      work.catch(() => measured.delete(asset.fingerprint));
      measured.set(asset.fingerprint, work);
    }
    return measured.get(asset.fingerprint);
  }

  // Long files take longer than Claude may wait. The work goes on, and the next call picks it up.
  const soon = (work, name = 'analyze') => within(work, 40000, { status: 'running', next: `This file is long. Call ${name} again with the same values.` });

  const assetOf = (id) => media().get(id) ?? (() => { throw new Error(`There is no media with id "${id}".`); })();

  async function shot(time, asset, size, current) {
    const file = path.join(os.tmpdir(), `cutroom-look-${process.pid}-${Math.random().toString(36).slice(2)}.jpg`);
    try {
      if (asset) {
        const at = asset.kind === 'image' ? [] : ['-ss', Math.min(time, Math.max(0, asset.duration - 1.5 / (asset.fps || 30))).toFixed(3)];
        const fit = `scale='if(gt(iw,ih),min(${size},iw),-2)':'if(gt(iw,ih),-2,min(${size},ih))'`;
        await run(ffmpeg, [...base, ...inputs, ...at, ...imageFormat(stillFile(asset)), '-i', stillFile(asset), '-an', '-vf', [fit, ...toSdr(asset)].join(','), '-frames:v', '1', '-q:v', '4', file]);
      } else await renderStill({ ...current.project, assets: current.assets, time, size, quality: 0.82, destination: file });
      return { label: `${round(time)} s`, data: (await fs.readFile(file)).toString('base64') };
    } finally { await fs.rm(file, { force: true }).catch(() => {}); }
  }

  // Exports and transcripts take minutes, so Claude gets an answer early and asks again.
  function begin(name, work) {
    if (job?.running) throw new Error(`A ${job.name} is still running. Use check_job first.`);
    const current = { name, running: true, progress: 0, controller: new AbortController() };
    job = current;
    current.done = Promise.resolve().then(() => work((fraction) => { current.progress = fraction; }, current.controller))
      .then((result) => { current.result = result; }, (error) => { current.error = error.message; })
      .finally(() => { current.running = false; announce({ running: null }); });
    announce({ running: name });
    return check(20000);
  }

  async function check(wait = 45000) {
    if (!job) return { status: 'idle' };
    const current = job;
    await within(current.done, wait);
    if (current.running) return { status: 'running', job: current.name, progress: round(current.progress), next: 'Call check_job again.' };
    if (current.error) throw new Error(current.error);
    return { status: 'done', job: current.name, ...current.result };
  }

  // Work that needs a new file for the clip. Everything asked for so far is done again from the original.
  async function rework(id, revision, change, summary) {
    // Touch-ups of faces need the places of the faces in the new file.
    const facesIn = async (clip, assetId, controller) => {
      if (!clip.face) return {};
      const range = faceRange(clip, media().get(assetId));
      return { face: await findPeople(assetId, range, controller).then(({ key }) => key, () => null) };
    };
    const { project: current } = await project();
    const clip = current.tracks.flatMap((track) => track.clips).find((item) => item.id === id && item.assetId);
    if (!clip || clip.freeze !== undefined) throw new Error(`There is no video or sound clip with id "${id}".`);
    const work = cleanWork(change(clip.work ?? {}));
    if (JSON.stringify(work) === JSON.stringify(clip.work)) return { revision, note: 'The clip is like that already.' };
    const { assetId, in: from, out: to } = workRange(clip);
    if (!media().get(assetId) || media().get(assetId).missing) throw new Error('The original file of this clip is missing.');
    const finish = async (found, edit, assets) => ({ ...await ask('edit', { revision, summary, edits: [{ do: 'work', id, ...edit, ...found }], assets }),
      ...(found.face === null && { warning: 'No face was found in the new version, so its face settings are gone. Hidden faces are not hidden any more. Tell the user.' }) });
    const undone = async (controller) => finish(await facesIn(workClip(clip), assetId, controller), {}, []);
    if (!work && !clip.face) return undone();
    return begin('clip', async (advance, controller) => {
      if (!work) return undone(controller);
      const { imported: [copy], errors } = await workMedia(assetId, from, to, work, controller, advance);
      if (!copy) throw new Error(errors[0]);
      return finish(await facesIn(workClip(clip, work, copy), copy.id, controller), { copy: copy.id, work }, [copy]);
    });
  }

  // Two recordings of one moment are compared by their sound. The answer says how much later that moment comes in the first one.
  async function shiftBetween(ids) {
    const { project: current, assets } = await project();
    const clips = current.tracks.flatMap((track) => track.clips);
    const files = ids.map((id) => assets.get(clips.find((clip) => clip.id === id)?.assetId) ?? (() => { throw new Error(`There is no video or sound with id "${id}" on the timeline.`); })());
    for (const { name, hasAudio, missing } of files) if (!hasAudio || missing) throw new Error(`${name} has no sound to compare.`);
    const waves = [];
    for (const file of files) waves.push(await wavesOf(file));
    const { shift, sure } = soundShift(...waves);
    if (sure < 0.5) throw new Error('No common sound was found in these two. They need to be recordings of the same moment.');
    return shift;
  }

  // What the window needs before it can make some edits: sounds and drawings of the library, sounds that the user keeps for all
  // projects, the brand kit, and how far apart two recordings are.
  async function prepared(edits) {
    const list = Array.isArray(edits) ? edits : [];
    const [keys, drawn, extra] = [new Set(), new Set(), new Map()];
    for (const edit of list) {
      if (edit?.do === 'add_sound' && Object.hasOwn(sounds, edit.sound ?? '')) keys.add(edit.sound);
      if (edit?.do === 'add_clip' && String(edit.asset).startsWith('shape-')) drawn.add(edit.asset.slice(6));
      if (edit?.do === 'add_text_template') for (const key of shapesIn(edit.template)) drawn.add(key);
      if (edit?.do === 'add_video_template' && Object.hasOwn(videoTemplates, edit.template ?? '')) for (const key of shapesInVideo(edit.template)) drawn.add(key);
      if (edit?.do === 'add_move') { for (const key of soundsIn(edit.move)) keys.add(key); for (const key of shapesOf(edit.move)) drawn.add(key); }
    }
    await loadFonts?.(edits);
    for (const asset of await Promise.all([...[...keys].map(soundAsset), ...[...drawn].map(shapeAsset)])) extra.set(asset.id, asset);
    const ready = [];
    for (const edit of list) {
      if (edit?.do === 'add_sound' && String(edit.sound).startsWith('mine-')) {
        const asset = await soundAsset(edit.sound);
        extra.set(asset.id, asset);
        ready.push({ ...edit, sound: asset.id });
      } else if (edit?.do === 'add_logo') {
        const { corner, size, opacity, logo } = await brand.read();
        if (edit.asset === undefined && !logo) throw new Error('There is no logo in the brand kit. The user can add one under Text, Brand kit, or you can give a picture as asset.');
        const asset = edit.asset === undefined ? await brand.logo() : assetOf(edit.asset);
        extra.set(asset.id, asset);
        ready.push({ corner, size, opacity: opacity / 100, ...edit, asset: asset.id });
      } else if (edit?.do === 'use_brand') {
        const { font, colors } = await brand.read();
        ready.push({ font, colors, ...edit });
      } else if (edit?.do === 'line_up') ready.push({ ...edit, shift: await shiftBetween([edit.to, edit.id]) });
      else ready.push(edit);
    }
    return { edits: Array.isArray(edits) ? ready : edits, assets: [...extra.values()] };
  }

  // What was heard so far: the words of each file, or those of all sounds together when only the mix was heard.
  let mix;
  let spoken = 'auto';
  const printOf = (entries) => JSON.stringify(entries.map(({ clip: { assetId, in: from, out, volume, muted, off, speed, curve }, track, start }) => [assetId, from, out, volume, muted, off, speed, curve, track.muted, start]));
  async function heardWords() {
    const { project: current, assets } = await project();
    const { entries } = evaluate(current);
    const talking = talkers(entries, assets);
    const heard = [];
    for (const id of new Set(talking.map(({ clip }) => clip.assetId))) { const words = await wordsOf(id, spoken) ?? await wordsOf(id, 'auto'); if (words) heard.push([id, words]); }
    const all = talking.length && !unheard(talking, new Map(heard), assets).length;
    return { heard, ...(!all && mix?.print === printOf(entries) && { words: mix.words }) };
  }

  const actions = {
    async get_project({ from, to }) {
      const answer = await ask('read', { from, to });
      for (const item of answer.project.media) item.file = media().get(item.asset)?.file;
      const own = await ownSounds();
      const { colors, font, logo } = await brand.read();
      return { ...answer, ...(own.length && { your_sounds: own.slice(0, 200).map(({ key, name, duration, halal }) => ({ sound: `mine-${key}`, name, duration: round(duration), ...(halal && { halal: true }) })) }),
        ...((colors.length || font || logo) && { brand_kit: { ...(colors.length && { colors }), ...(font && { font }), logo: Boolean(logo) } }) };
    },
    async edit_project({ revision, summary, edits }) {
      if (typeof summary !== 'string' || !summary.trim()) throw new Error('Say in summary what you are doing.');
      const captions = Array.isArray(edits) && edits.some((edit) => ['add_captions', 'caption_speech'].includes(edit?.do) || edit?.do === 'change' && (edit.end ?? edit.start) !== undefined);
      return ask('edit', { revision, summary: summary.trim().slice(0, 200), ...await prepared(edits), ...(captions && await heardWords()) });
    },
    // Parts of a long video become projects of their own. The open one stays as it is.
    async make_shorts({ revision, parts, captions, shape = 'upright' }) {
      if (!Array.isArray(parts) || !parts.length || parts.length > 20) throw new Error('parts must be a list of 1 to 20 parts.');
      if (captions !== undefined && !['keep', 'none'].includes(captions) && !Object.hasOwn(captionLooks, captions)) throw new Error(`captions must be one of the caption_looks, keep or none. ${unknownLook('caption_looks', captions)}`);
      const { duration } = evaluate((await project()).project);
      const wanted = [];
      const extra = [];
      for (const [index, { from, to, name, edits }] of parts.entries()) {
        const where = `Part ${index + 1}`;
        finite(from, `${where}: from`, 0, duration);
        finite(to, `${where}: to`, 0, round(duration) + 0.05);
        if (to - from < 2) throw new Error(`${where} is shorter than two seconds.`);
        if (typeof name !== 'string' || !name.trim()) throw new Error(`${where} needs a name.`);
        const made = edits === undefined ? { assets: [] } : await prepared(edits);
        extra.push(...made.assets);
        wanted.push({ from, to: Math.min(to, duration), name: name.trim().slice(0, 100), edits: made.edits });
      }
      const { heard } = await heardWords();
      const { projects } = await ask('shorts', { revision, parts: wanted, look: captions, tall: shape === 'upright', assets: extra, heard });
      const made = [];
      for (const short of projects) made.push({ ...await keepProject(short), duration: round(evaluate(short).duration), captions: short.captions.length });
      await ask('note', { text: `Made ${made.length === 1 ? 'a new video' : `${made.length} new videos`}: ${made.map(({ name }) => name).join(', ')}. ${made.length === 1 ? 'It is' : 'They are'} under Projects.` });
      return { made, next: `Each one is a project of its own now, under Projects. The long video is still open and did not change.${captions !== 'none' && made.some(({ captions: count }) => !count) ? ' The ones without captions have none because nobody listened to this video yet: call transcribe first.' : ''}` };
    },
    reverse_clip: ({ id, revision }) => rework(id, revision, (work) => ({ ...work, reverse: !work.reverse }), 'Play a clip backwards or forwards'),
    improve_clip: ({ id, revision, stabilize, reduce_noise: noise, reduce_flicker: flicker, smooth_slow_motion: smooth, remove_background: person }) => rework(id, revision,
      (work) => ({ ...work, ...(stabilize !== undefined && { steady: stabilize }), ...(noise !== undefined && { noise }),
        ...(flicker !== undefined && { flicker }), ...(smooth !== undefined && { smooth: smooth ? 2 : undefined }), ...(person !== undefined && { person }) }), 'Improve the picture of a clip'),
    async separate_audio({ id, revision, keep }) {
      if (!Object.hasOwn(separateChoices, keep ?? '')) throw new Error('keep must be voice, music, both or all.');
      const { project: current } = await project();
      const track = current.tracks.find(({ clips }) => clips.some((item) => item.id === id && item.assetId));
      const clip = track?.clips.find((item) => item.id === id);
      const range = clip && workRange(clip);
      if (!clip || clip.freeze !== undefined || !media().get(range.assetId)?.hasAudio) throw new Error(`There is no clip with sound and the id "${id}".`);
      if (track.kind === 'video' && clip.muted) throw new Error('The sound of this video is off. When it has its own row, use the id of that sound.');
      if (media().get(range.assetId).missing) throw new Error('The original file of this clip is missing.');
      if (keep === 'all' && !clip.work?.only) return { revision, note: 'This is the whole sound already.' };
      return begin('clip', async (advance, controller) => {
        const parts = [];
        const copies = [];
        for (const work of separateWork(clip, keep)) {
          const { imported: [copy], errors } = work ? await workMedia(range.assetId, range.in, range.out, work, controller, advance) : { imported: [], errors: [] };
          if (work && !copy) throw new Error(errors[0]);
          if (copy) copies.push(copy);
          parts.push({ work, copy: copy?.id });
        }
        return ask('edit', { revision, summary: 'Separate voice and music', edits: [{ do: 'separate', id, parts }], assets: copies });
      });
    },
    async fill_room_tone({ id, revision }) {
      const { project: current, assets } = await project();
      const plan = roomPlaces(current, assets, id);
      if (plan.problem || !plan.places.length) throw new Error(plan.problem ?? 'This recording has no silent places between its clips.');
      const asset = media().get(evaluate(current).entries.find(({ clip }) => clip.id === id).clip.assetId);
      return begin('clip', async () => {
        const room = await roomSound(asset, plan.variant);
        if (!room) throw new Error('No quiet piece was found in this recording. Nobody may speak for at least half a second, and the room must be heard.');
        return ask('edit', { revision, summary: 'Fill the silence with room tone', edits: [{ do: 'fill_room_tone', id, room: room.id }], assets: [room] });
      });
    },
    async fit_music({ id, revision, from, to }) {
      if ((from === undefined) !== (to === undefined)) throw new Error('Give both from and to, or neither.');
      if (from !== undefined) { finite(from, 'from', 0, 1e5); finite(to, 'to', from + 1, 1e5); }
      const { project: current, assets } = await project();
      const wanted = musicWish(current, assets, id, from === undefined ? undefined : { start: from, end: to });
      if (wanted.problem) throw new Error(wanted.problem);
      const asset = media().get(wanted.chain[0].clip.assetId);
      return begin('clip', async () => {
        const plan = await fitMusic(asset, wanted.wish);
        if (!plan.pieces.length) throw new Error(noFit);
        return { ...await ask('edit', { revision, summary: 'Fit the music', edits: [{ do: 'fit_music', id, ...(from !== undefined && { from, to }), plan }], assets: [] }), result: fitNote(plan, wanted) };
      });
    },
    // Following and matching run in the editor window, which knows what is on screen where.
    follow: ({ revision, ...task }) => begin('follow', () => ask('follow', { revision, task })),
    retouch_faces: ({ revision, ...task }) => begin('faces', () => ask('faces', { revision, task })),
    put_behind_person: ({ revision, ...task }) => begin('person', () => ask('behind', { revision, task })),
    match_color: ({ revision, ...task }) => ask('match', { revision, task }),
    white_balance: ({ revision, ...task }) => ask('white', { revision, task }),
    async speak({ text, voice, speed = 1 }) {
      const list = await voices(true);
      const names = list.map(({ name, language }) => `${name} (${language})`);
      const chosen = voice === undefined ? undefined : list.find(({ name }) => name.toLowerCase() === String(voice).toLowerCase());
      if (voice !== undefined && !chosen) throw new Error(`There is no voice "${voice}". This computer has: ${names.join(', ') || 'none'}.`);
      await ask('ready', {});
      const { imported: [file], errors } = await speak({ text, voice: chosen?.id, rate: speed });
      if (!file) throw new Error(errors[0]);
      await ask('media', { assets: [file] });
      return { asset: file.id, duration: round(file.duration), voices: names, next: 'Place it with add_sound: sound is this asset id.' };
    },
    find_looks: findLooks,
    async find_beats({ id }) {
      const { project: current } = await project();
      const entry = evaluate(current).entries.find(({ clip }) => clip.id === id);
      const asset = entry && media().get(entry.clip.assetId);
      if (!asset?.hasAudio) throw new Error(`There is no clip with sound and id "${id}".`);
      const beats = (await findBeats(asset)).filter((beat) => beat >= entry.clip.in && beat <= entry.clip.out)
        .map((beat) => round(entry.start + elapsedAt(entry.clip, beat)));
      return { beats, ...(beats.length > 1 && { beats_per_minute: Math.round(60 * (beats.length - 1) / (beats.at(-1) - beats[0])) }), next: 'Times are seconds on the timeline. To show them to the user, pass them to set_markers as beats.' };
    },
    undo_last_edit: () => ask('undo', {}),
    async look({ times, asset: id, size = 720 }) {
      if (!Array.isArray(times) || !times.length || times.length > 12) throw new Error('times must be a list of 1 to 12 moments.');
      finite(size, 'size', 240, 1280);
      const asset = id === undefined ? null : assetOf(id);
      if (asset?.kind === 'audio' || asset?.missing) throw new Error(`${asset.name} has no picture to show.`);
      const current = asset ? null : await project();
      const length = asset ? asset.duration : evaluate(current.project).duration;
      for (const time of times) finite(time, 'Each time', 0, asset?.kind === 'image' ? 1e6 : round(length) + 0.05);
      const work = frames.catch(() => {}).then(async () => {
        const images = [];
        for (const time of times) images.push(await shot(time, asset, Math.round(size), current));
        return { images };
      });
      frames = work;
      return work;
    },
    analyze: (args) => soon(actions.measureAll(args)),
    // The local measurements used by the AI assistant's check_video tool.
    check_video: () => soon(actions.checkAll(), 'check_video'),
    async checkAll() {
      const { project: current, assets } = await project();
      const used = [...new Set(evaluate(current).entries.map(({ clip }) => clip.assetId))].map((id) => assets.get(id)).filter((asset) => asset?.hasAudio && !asset.missing);
      const [runs, waves, transcripts, sides] = [new Map(), new Map(), new Map(), new Map()];
      for (const asset of used) {
        waves.set(asset.id, await wavesOf(asset));
        sides.set(asset.id, await sidesOf?.(asset).catch(() => undefined));
        if (!speaks(asset)) continue;
        runs.set(asset.id, await speechOf(asset));
        const words = await wordsOf(asset.id, 'auto');
        if (words) transcripts.set(asset.id, words);
      }
      const findings = checkProject(current, assets, { rate: projectRate(current, assets), runs, sides, transcripts, peaksOf: (id) => waves.get(id) });
      const list = (level) => findings.filter((finding) => finding.level === level).map(({ title, detail, places, fix }) => ({ what: title, detail, at: places.slice(0, 40).map(({ time }) => round(time)),
        ...(places.some(({ clip }) => clip) && { items: [...new Set(places.flatMap(({ clip }) => clip ?? []))].slice(0, 40) }), ...(fix && { suggested_fix: fix.name }) }));
      return { problems: list('problem'), ideas: list('tip'), next: findings.length ? 'Problems are measured, ideas are habits of good editors. Report findings in the chat. Repair only changes you made yourself, and ask before you change the user\'s own cut.' : 'Nothing was found. Still look at the frames yourself.' };
    },
    async measureAll({ asset: id, from = 0, to = 1e6 }) {
      const inside = (start, end = start) => end > from && start < to;
      if (id !== undefined) {
        const { speech, cuts, loudness } = await measure(assetOf(id));
        return { times: 'seconds in the file', loudness_lufs: loudness, speech: speech.filter(({ start, end }) => inside(start, end)).map(({ start, end, level }) => [round(start), round(end), level]),
          speech_columns: ['start', 'end', 'level_db'], cuts: cuts.filter((time) => inside(time)).map(round) };
      }
      const { project: current, assets } = await project();
      const speech = [];
      const cuts = [];
      const loudness = {};
      for (const { clip, track, start, end } of evaluate(current).entries) {
        const asset = assets.get(clip.assetId);
        if (!asset || asset.kind === 'image' || asset.soundKey || asset.missing || !inside(start, end)) continue;
        const found = await measure(asset);
        const place = (time) => round(start + elapsedAt(clip, time));
        if (clip.off) continue;
        if (track.kind === 'video' && !track.hidden) {
          cuts.push(round(start));
          if (!isFrozen(clip)) cuts.push(...found.cuts.filter((time) => time > clip.in + 0.02 && time < clip.out - 0.02).map(place));
        }
        if (isFrozen(clip) || clip.muted || track.muted || !asset.hasAudio) continue;
        loudness[asset.name] = found.loudness;
        speech.push(...found.speech.filter((part) => part.end > clip.in && part.start < clip.out).map((part) =>
          [place(Math.max(clip.in, part.start)), place(Math.min(clip.out, part.end)), part.level, clip.id]));
      }
      return { times: 'seconds on the finished timeline', loudness_lufs_of_sources: loudness, speech_columns: ['start', 'end', 'level_db', 'item'],
        speech: speech.filter(([start, end]) => inside(start, end)).sort((a, b) => a[0] - b[0]),
        cuts: [...new Set(cuts)].filter((time) => time > 0 && inside(time)).sort((a, b) => a - b) };
    },
    transcribe({ language = 'auto', from = 0, to = 1e6 }) {
      return begin('transcript', async (advance, controller) => {
        const { project: current, assets } = await project();
        const lines = await transcribe(current, language, advance, controller);
        const [runs, waves] = [new Map(), new Map()];
        for (const { clip: { assetId } } of talkers(evaluate(current).entries, assets)) if (!runs.has(assetId)) {
          runs.set(assetId, await speechOf(assets.get(assetId)));
          waves.set(assetId, await wavesOf(assets.get(assetId)));
        }
        spoken = language;
        const words = lines.flatMap(wordsOfCue);
        mix = { print: printOf(evaluate(current).entries), words };
        const spare = spareTime(current, assets, words, { runs, peaksOf: (id) => waves.get(id) });
        const shown = lines.filter((line) => line.end > from && line.start < to);
        const timed = shown.reduce((sum, line) => sum + (line.words?.length ?? 0), 0) <= timedWords;
        return { note: `A rough machine transcript. Check the wording with the user before using it. For captions use caption_speech, which keeps the time of every word, and correct them with change.${timed ? '' : ' This is a long one, so words have no times here: ask again with from and to for the part you need.'}`, ...(Object.keys(spare).length && { could_be_cut: { ...spare, note: 'Pieces of the timeline for cut_out, only when the user asks for a tighter video. long_silences may be scenes without words, so look at them first. maybe_empty_words often matter.' } }), lines: shown.map(({ start, end, text, words: said = [] }) =>
          ({ start: round(start), end: round(end), text, ...(timed && { words: said.map((word) => [text.slice(word.from, word.to), round(start + word.start), round(start + word.end)]) }) })) };
      });
    },
    async import_media({ files }) {
      if (!Array.isArray(files) || !files.length || !files.every((file) => typeof file === 'string' && path.isAbsolute(file))) throw new Error('files must be a list of full paths.');
      const { imported, errors } = await importPaths(files);
      if (imported.length) await ask('media', { assets: imported });
      return { imported: imported.map(({ id, name, kind, duration, width, height }) => ({ asset: id, name, kind, duration: kind === 'image' ? undefined : round(duration), size: kind === 'audio' ? undefined : `${width}x${height}` })),
        ...(errors.length && { problems: errors }) };
    },
    async add_graphic({ name, svg, width, height }) {
      finite(width, 'width', 16, 4096);
      finite(height, 'height', 16, 4096);
      if (typeof svg !== 'string' || !/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/.test(svg) || svg.length > 2_000_000) throw new Error('svg must be a complete <svg> element.');
      const label = String(name ?? '').replace(/[<>:"/\\|?*\u0000-\u001f.]/g, ' ').trim().slice(0, 60) || 'Graphic';
      await ask('ready', {});
      const folder = path.join(graphicFolder, createHash('sha256').update(`${Math.round(width)}x${Math.round(height)}${svg}`).digest('hex').slice(0, 16));
      await fs.mkdir(folder, { recursive: true });
      const file = path.join(folder, `${label}.png`);
      if (!await exists(file)) await fs.writeFile(file, await renderGraphic({ svg, width: Math.round(width), height: Math.round(height) }));
      return actions.import_media({ files: [file] });
    },
    async export_video({ file, size, fps, quality, hevc, kind: wish, flavor, max_mb: limit, from, to, captions, loudness, hide_tracks: hide = [], show_tracks: show = [] }) {
      if (wish !== undefined && !Object.hasOwn(exportKinds, wish)) throw new Error(`kind must be one of ${Object.keys(exportKinds).join(', ')}.`);
      const { ending, folder } = endingOf(wish ?? 'mp4', flavor);
      await newFile(file, !wish ? ['.mp4', '.wav', '.mp3', '.gif'] : [folder ? '' : `.${ending}`]);
      if (limit !== undefined && (!cleanLimit(limit) || hevc || wish && wish !== 'mp4' || !/\.mp4$/i.test(file))) throw new Error('max_mb is a number of MB from 0.1, and only for a normal MP4.');
      const { project: current } = await project({ whole: true });
      const kind = path.extname(file).toLowerCase().slice(1);
      const { duration } = evaluate(current);
      const range = from === undefined && to === undefined ? undefined : { from: finite(from ?? 0, 'from', 0, duration), to: finite(to ?? duration, 'to', 0, round(duration) + 0.05) };
      if (range && range.to <= range.from) throw new Error('to must be later than from.');
      const names = new Map(current.tracks.flatMap((track) => [[track.id, track.id], [track.name, track.id]]));
      for (const name of [...hide, ...show]) if (!names.has(name)) throw new Error(`There is no track "${name}".`);
      const [hidden, shown] = [hide, show].map((list) => new Set(list.map((name) => names.get(name))));
      const tracks = current.tracks.map((track) => hidden.has(track.id) ? { ...track, hidden: true, muted: true } : shown.has(track.id) ? { ...track, hidden: false, muted: false } : track);
      return begin('export', async (advance, controller) => {
        await exportMovie({ ...current, tracks }, file, { size, fps, quality, captions, loudness, range, format: wish ?? (kind === 'mp4' && hevc ? 'hevc' : kind), flavor, limit }, advance, controller);
        return { file };
      });
    },
    async save_cover({ file, time, captions }) {
      await newFile(file, ['.jpg', '.png']);
      const { project: current, assets } = await project();
      finite(time, 'time', 0, evaluate(current).duration);
      await renderStill({ ...current, captions: captions === false ? [] : current.captions, assets, time, destination: file });
      return { file };
    },
    check_job: () => check(),
    async list_projects() {
      return { projects: (await recentProjects()).slice(0, 40).map(({ id, name, edited, missing }) => ({ id, name, edited: new Date(edited).toISOString(), ...(missing && { missing }) })) };
    },
    open_project({ id, new_name: name }) {
      if (Boolean(id) === Boolean(name)) throw new Error('Give either id or new_name.');
      return ask('open', { id, name });
    }
  };

  const quiet = new Set(['check_job', 'list_projects', 'get_project']);
  const act = async (tool, args) => {
    if (!Object.hasOwn(actions, tool) || tool === 'measureAll' || tool === 'checkAll') throw new Error('This version of Cutroom does not know this request. Restart the Claude or Codex app to refresh the connection.');
    if (!quiet.has(tool) && !job?.running) announce({ running: tool });
    try { return await actions[tool](args); }
    finally { if (!quiet.has(tool) && !job?.running) announce({ running: null }); }
  };
  return Object.assign(act, { stop: () => job?.controller.abort() });
}

module.exports = { createActions };
