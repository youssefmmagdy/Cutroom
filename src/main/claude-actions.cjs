// Carries out what Claude asks for. Edits go through the open window, so its undo, selection and autosave stay right.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { analyzeFile } = require('./analyze.cjs');
const { base, ffmpeg, imageFormat, inputs, run, toSdr } = require('./media.cjs');
const { renderGraphic, renderStill } = require('./render.cjs');
const { checkProject, speaks } = require('../renderer/check-up.js');
const { cleanWork, elapsedAt, evaluate, faceRange, isFrozen, projectRate, workClip, workRange } = require('../renderer/project-model.js');
const { sounds } = require('../renderer/sound-library.js');
const { shapesIn, videoTemplates } = require('../renderer/templates.js');
const { shapesOf, soundsIn } = require('../renderer/moves.js');

const round = (value) => Number(value.toFixed(3));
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
  if (!extensions.includes(path.extname(file).toLowerCase())) throw new Error(`file must end in ${extensions.join(' or ')}.`);
  if (!await exists(path.dirname(file))) throw new Error(`There is no folder ${path.dirname(file)}.`);
  if (await exists(file)) throw new Error('A file with this name exists. Choose a new name: Cutroom does not replace files for you.');
  return file;
}

// `ask` runs an action in the editor window. `project` gives its checked project, `media` the files behind it.
function createActions({ speak, voices, ask, project, media, importPaths, soundAsset, ownSounds, shapeAsset, workMedia, findPeople, findBeats, speechOf, wavesOf, wordsOf, publicAsset, exportMovie, transcribe, recentProjects, graphicFolder, announce }) {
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
        await run(ffmpeg, [...base, ...inputs, ...at, ...imageFormat(asset.file), '-i', asset.file, '-an', '-vf', [fit, ...toSdr(asset)].join(','), '-frames:v', '1', '-q:v', '4', file]);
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

  const actions = {
    async get_project({ from, to }) {
      const answer = await ask('read', { from, to });
      for (const item of answer.project.media) item.file = media().get(item.asset)?.file;
      const own = await ownSounds();
      return own.length ? { ...answer, your_sounds: own.slice(0, 200).map(({ key, name, duration, halal }) => ({ sound: `mine-${key}`, name, duration: round(duration), ...(halal && { halal: true }) })) } : answer;
    },
    async edit_project({ revision, summary, edits }) {
      if (typeof summary !== 'string' || !summary.trim()) throw new Error('Say in summary what you are doing.');
      const keys = new Set((Array.isArray(edits) ? edits : []).filter((edit) => edit?.do === 'add_sound' && Object.hasOwn(sounds, edit.sound ?? '')).map((edit) => edit.sound));
      const drawn = new Set((Array.isArray(edits) ? edits : []).filter((edit) => edit?.do === 'add_clip' && String(edit.asset).startsWith('shape-')).map((edit) => edit.asset.slice(6)));
      for (const edit of Array.isArray(edits) ? edits : []) {
        const { open, close } = edit?.do === 'add_video_template' && Object.hasOwn(videoTemplates, edit.template ?? '') ? videoTemplates[edit.template] : {};
        for (const name of [open, close, ...(edit?.do === 'add_text_template' ? [edit.template] : [])]) for (const key of shapesIn(name)) drawn.add(key);
      }
      for (const edit of Array.isArray(edits) ? edits : []) if (edit?.do === 'add_move') {
        for (const key of soundsIn(edit.move)) keys.add(key);
        for (const key of shapesOf(edit.move)) drawn.add(key);
      }
      const known = await Promise.all([...[...keys].map(soundAsset), ...[...drawn].map(shapeAsset)]);
      // A sound the user keeps for all projects becomes a file of this one first.
      const own = new Map();
      for (const edit of Array.isArray(edits) ? edits : []) if (edit?.do === 'add_sound' && String(edit.sound).startsWith('mine-') && !own.has(edit.sound)) own.set(edit.sound, await soundAsset(edit.sound));
      return ask('edit', { revision, summary: summary.trim().slice(0, 200), edits: own.size ? edits.map((edit) => own.has(edit?.sound) ? { ...edit, sound: own.get(edit.sound).id } : edit) : edits, assets: [...known, ...own.values()] });
    },
    reverse_clip: ({ id, revision }) => rework(id, revision, (work) => ({ ...work, reverse: !work.reverse }), 'Play a clip backwards or forwards'),
    improve_clip: ({ id, revision, stabilize, reduce_noise: noise, reduce_flicker: flicker, smooth_slow_motion: smooth, remove_background: person }) => rework(id, revision,
      (work) => ({ ...work, ...(stabilize !== undefined && { steady: stabilize }), ...(noise !== undefined && { noise }),
        ...(flicker !== undefined && { flicker }), ...(smooth !== undefined && { smooth: smooth ? 2 : undefined }), ...(person !== undefined && { person }) }), 'Improve the picture of a clip'),
    // Following and matching run in the editor window, which knows what is on screen where.
    follow: ({ revision, ...task }) => begin('follow', () => ask('follow', { revision, task })),
    retouch_faces: ({ revision, ...task }) => begin('faces', () => ask('faces', { revision, task })),
    put_behind_person: ({ revision, ...task }) => begin('person', () => ask('behind', { revision, task })),
    match_color: ({ revision, ...task }) => ask('match', { revision, task }),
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
    // The same list that the user sees in the Check tab.
    check_video: () => soon(actions.checkAll(), 'check_video'),
    async checkAll() {
      const { project: current, assets } = await project();
      const used = [...new Set(evaluate(current).entries.map(({ clip }) => clip.assetId))].map((id) => assets.get(id)).filter((asset) => asset?.hasAudio && !asset.missing);
      const [runs, waves, transcripts] = [new Map(), new Map(), new Map()];
      for (const asset of used) {
        waves.set(asset.id, await wavesOf(asset));
        if (!speaks(asset)) continue;
        runs.set(asset.id, await speechOf(asset));
        const words = await wordsOf(asset.id, 'auto');
        if (words) transcripts.set(asset.id, words);
      }
      const findings = checkProject(current, assets, { rate: projectRate(current, assets), runs, transcripts, peaksOf: (id) => waves.get(id) });
      const list = (level) => findings.filter((finding) => finding.level === level).map(({ title, detail, places, fix }) => ({ what: title, detail, at: places.slice(0, 40).map(({ time }) => round(time)),
        ...(places.some(({ clip }) => clip) && { items: [...new Set(places.flatMap(({ clip }) => clip ?? []))].slice(0, 40) }), ...(fix && { button: fix.name }) }));
      return { problems: list('problem'), ideas: list('tip'), next: findings.length ? 'Problems are measured, ideas are habits of good editors. button is what the user can press for it under Check. Repair what you made yourself, and ask before you change the user\'s own cut.' : 'Nothing was found. Still look at the frames yourself.' };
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
    transcribe({ language = 'auto' }) {
      return begin('transcript', async (advance, controller) => {
        const { project: current } = await project();
        const lines = await transcribe(current, language, advance, controller);
        return { note: 'A rough machine transcript. Check the wording with the user before using it.', lines: lines.map(({ start, end, text, words = [] }) =>
          ({ start: round(start), end: round(end), text, words: words.map((word) => [text.slice(word.from, word.to), round(start + word.start), round(start + word.end)]) })) };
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
    async export_video({ file, size, fps, quality, hevc, from, to, captions, loudness, hide_tracks: hide = [], show_tracks: show = [] }) {
      await newFile(file, ['.mp4', '.wav', '.mp3', '.gif']);
      const { project: current } = await project();
      const kind = path.extname(file).toLowerCase().slice(1);
      const { duration } = evaluate(current);
      const range = from === undefined && to === undefined ? undefined : { from: finite(from ?? 0, 'from', 0, duration), to: finite(to ?? duration, 'to', 0, round(duration) + 0.05) };
      if (range && range.to <= range.from) throw new Error('to must be later than from.');
      const names = new Map(current.tracks.flatMap((track) => [[track.id, track.id], [track.name, track.id]]));
      for (const name of [...hide, ...show]) if (!names.has(name)) throw new Error(`There is no track "${name}".`);
      const [hidden, shown] = [hide, show].map((list) => new Set(list.map((name) => names.get(name))));
      const tracks = current.tracks.map((track) => hidden.has(track.id) ? { ...track, hidden: true, muted: true } : shown.has(track.id) ? { ...track, hidden: false, muted: false } : track);
      return begin('export', async (advance, controller) => {
        await exportMovie({ ...current, tracks }, file, { size, fps, quality, captions, loudness, range, format: kind === 'mp4' && hevc ? 'hevc' : kind }, advance, controller);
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
