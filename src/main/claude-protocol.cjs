// The Model Context Protocol over newline-separated JSON: what Claude may call, and how answers are packed.
// https://modelcontextprotocol.io/specification/2025-11-25
const { catalog, editNames } = require('../renderer/claude-edits.js');
const { lookKinds } = require('../renderer/look-search.js');
const { skills } = require('../renderer/skills.js');
const { guide, editHelp } = require('./claude-guide.cjs');

const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const object = (properties, required = []) => ({ type: 'object', properties, ...(required.length && { required }), additionalProperties: false });
const text = (description) => ({ type: 'string', description });
const amount = (description) => ({ type: 'number', description });
const flag = (description) => ({ type: 'boolean', description });
const list = (items, description) => ({ type: 'array', items, description });
const reads = { readOnlyHint: true, openWorldHint: false };
const writes = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

const tools = [
  { name: 'editing_guide', title: 'Read the editing guide', annotations: reads,
    description: 'How to edit well in Cutroom: working order, caption, zoom, sound and color rules for short videos, and every style, effect, sound and edit you can use. Read it once before your first edit.',
    inputSchema: object({}) },
  { name: 'find_looks', title: 'Find effects, filters and other looks', annotations: reads,
    description: 'Searches everything that can be put on a video: transitions, effects, filters, backgrounds, animations, text styles, templates, layouts, moves, moving stickers, drawn marks, sound effects and voice effects. Answers with ids for edit_project and what each one does. With only a kind it lists the groups of that kind.',
    inputSchema: object({ kind: { type: 'string', enum: [...lookKinds], description: 'Search only here.' }, words: text('English words for what you want: a mood, a thing, a color, such as "warm sunny film" or "rain".'),
      group: text('Only this group, by its name.'), limit: amount('How many at most, 24 when left out, up to 60.') }) },
  { name: 'get_project', title: 'Read the open project', annotations: reads,
    description: 'The project that is open in Cutroom right now, with everything the user changed by hand: tracks, clips, captions, text, effects, sounds and media, their ids and times. Items marked by: "claude" were added by you. Also lists what the user changed since your last read, and the revision that edit_project needs.',
    inputSchema: object({ from: amount('Only items that end after this second.'), to: amount('Only items that start before this second.') }) },
  { name: 'edit_project', title: 'Edit the project', annotations: writes,
    description: `Makes a list of edits in the open project as one step the user can undo. All edits work or none do. Every item stays separate and editable by the user.\n\n${editHelp}`,
    inputSchema: object({
      revision: amount('The revision from your last get_project or edit_project. If the user changed something since, the edit is refused so you can look first.'),
      summary: text('What you are doing, in a few words. The user sees it, so write it in their language.'),
      edits: list({ type: 'object', properties: { do: { type: 'string', enum: editNames } }, required: ['do'], additionalProperties: true }, 'The edits, applied in order.')
    }, ['revision', 'summary', 'edits']) },
  { name: 'undo_last_edit', title: 'Undo your last edit', annotations: writes,
    description: 'Takes back your last edit_project, as long as the user has not changed anything after it.', inputSchema: object({}) },
  { name: 'look', title: 'Look at frames', annotations: reads,
    description: 'Shows up to 12 frames: of the finished picture, exactly as it exports, or of one media file. Look before you edit, and again after. For a sheet of a whole video ask for small frames spread over it.',
    inputSchema: object({ times: list({ type: 'number' }, 'Seconds on the finished timeline, or in the file when asset is given.'),
      asset: text('Look at this media file and not at the timeline.'), size: amount('Longest side of each frame in pixels, 240 to 1280. The default is 720.') }, ['times']) },
  { name: 'analyze', title: 'Measure speech and cuts', annotations: reads,
    description: 'Measures where people speak (start and end of each run of speech) and where the picture cuts, plus loudness. Times are on the finished timeline, or in the file when asset is given. Use it to place captions, zooms and sounds on exact moments. You cannot hear: say so when you report about sound.',
    inputSchema: object({ asset: text('Measure this media file and not the timeline.'), from: amount('Start of the part you need.'), to: amount('End of the part you need.') }) },
  { name: 'check_video', title: 'Check the whole video', annotations: reads,
    description: 'Looks over the whole timeline for what is broken or could be better: black pictures, flickers, voices that jump in loudness, music that is too loud, text that is too fast, too small or under the buttons of the apps, sample words that were left in, long shots without a change. Report measured problems separately from ideas in your reply. Call it when the user asks you to check the video, before you say that you are done, and before an export.',
    inputSchema: object({}) },
  { name: 'transcribe', title: 'Get a rough transcript', annotations: reads,
    description: 'Runs the offline speech recognition on the timeline and returns lines with word times. It takes a while: if it answers "running", call check_job. It mishears names, dialect and laughter, so show the wording to the user before you add captions from it. could_be_cut lists long pauses, filler words and earlier tries of a sentence, as pieces of time that fit the cut_out edit.',
    inputSchema: object({ language: { type: 'string', enum: ['auto', 'ar', 'en', 'de'], description: 'The spoken language.' }, from: amount('Only lines that end after this second.'), to: amount('Only lines that start before this second.') }) },
  { name: 'make_shorts', title: 'Make shorts from a long video', annotations: writes,
    description: 'Makes parts of the open video into projects of their own, ready for phones: upright, filling the screen, with word captions. The open video stays as it is. Call transcribe first, choose parts that stand alone, and tell the user which ones you chose and why. Only when the user asked for shorts or clips.',
    inputSchema: object({ revision: amount('The revision from your last get_project or edit_project.'),
      parts: list({ type: 'object', properties: { from: amount('Second on the timeline where the short starts, just before the first word.'), to: amount('Second where it ends, just after the last word.'),
        name: text('Name of the new project, in the language of the video.'),
        edits: list({ type: 'object', properties: { do: { type: 'string', enum: editNames } }, required: ['do'], additionalProperties: true }, 'Edits for this short, as in edit_project, such as a first line with add_text, zooms and sounds. Their times start at 0 where the short starts.') },
      required: ['from', 'to', 'name'], additionalProperties: false }, 'The parts, each 2 seconds or longer. 20 to 60 seconds work best.'),
      captions: { type: 'string', description: 'The id of a look from caption_looks (find_looks has all of them), keep for the captions as they are, or none. Without it, captions that are there stay, and otherwise they are written from the transcript in the look "punch".' },
      shape: { type: 'string', enum: ['upright', 'same'], description: 'upright (9:16) is the default. same keeps the shape of the long video.' } }, ['revision', 'parts']) },
  { name: 'import_media', title: 'Import files', annotations: writes,
    description: 'Adds video, audio or image files from this computer to the project library.',
    inputSchema: object({ files: list({ type: 'string' }, 'Full file paths.') }, ['files']) },
  { name: 'reverse_clip', title: 'Play a clip backwards', annotations: writes,
    description: 'Makes a clip run backwards, picture and sound. Called again on the same clip, it runs forwards again. Only when the user asked for it.',
    inputSchema: object({ id: text('Id of a video or sound clip, up to 10 minutes long.'), revision: amount('The revision from your last get_project or edit_project.') }, ['id', 'revision']) },
  { name: 'separate_audio', title: 'Take voice and music apart', annotations: writes,
    description: 'Keeps only the voice of a recording, or only the music and sounds behind it, or puts both on rows of their own. The picture stays as it is: the sound of a video gets a linked row of its own. If it answers "running", call check_job. Only when the user asked for it.',
    inputSchema: object({ id: text('Id of a video or sound clip with sound, up to an hour long.'), revision: amount('The revision from your last get_project or edit_project.'),
      keep: { type: 'string', enum: ['voice', 'music', 'both', 'all'], description: 'What stays: only the voice, only the music and sounds, both on two rows, or all for the sound as it was.' } }, ['id', 'revision', 'keep']) },
  { name: 'fill_room_tone', title: 'Fill silence with room tone', annotations: writes,
    description: 'Finds a quiet piece of a recording and lays it under the gaps and muted places between the clips of that recording, on a sound track of its own, so cuts do not fall into complete silence. Called again, it replaces what it laid before.',
    inputSchema: object({ id: text('Id of a clip of the recording, the one that is heard.'), revision: amount('The revision from your last get_project or edit_project.') }, ['id', 'revision']) },
  { name: 'fit_music', title: 'Fit music to the video', annotations: writes,
    description: 'Makes music as long as the video, or as long as from and to. The beginning and the ending of the music stay, and whole bars in the middle go or come twice, joined on the beat. It becomes ordinary clips on the same track. Without a steady beat the music fades out at the right place, and the answer says so. Only for music that is on a sound track already.',
    inputSchema: object({ id: text('Id of the music clip.'), revision: amount('The revision from your last get_project or edit_project.'), from: amount('Second on the timeline where the music should begin. Only together with to.'), to: amount('Second where it should end.') }, ['id', 'revision']) },
  { name: 'improve_clip', title: 'Improve the picture of a clip', annotations: writes,
    description: 'Makes a steadier or cleaner picture, or new in-between frames, from the clip\'s own file. It takes a while: if it answers "running", call check_job. Leave out what should stay as it is.',
    inputSchema: object({ id: text('Id of a video clip, or of a photo for remove_background.'), revision: amount('The revision from your last get_project or edit_project.'),
      stabilize: { type: 'integer', minimum: 0, maximum: 3, description: 'Against shaking: 0 off, 1 light, 2 normal, 3 strong. It crops the edges a little.' },
      reduce_noise: { type: 'integer', minimum: 0, maximum: 3, description: 'Against grain in dark pictures: 0 off to 3 strong.' },
      reduce_flicker: { type: 'boolean', description: 'Against flickering lamps.' },
      remove_background: { type: 'boolean', description: 'Leaves only the people in a video (up to 5 minutes) or a photo, without a green screen. About 2 to 4 seconds of work for each second of video. Put the clip on a track above its new background.' },
      smooth_slow_motion: { type: 'boolean', description: 'New frames for clips that run slower than normal, up to 2 minutes of source.' } }, ['id', 'revision']) },
  { name: 'follow', title: 'Follow something in the video', annotations: writes,
    description: 'Finds the way of a person or a thing through the video. what "item": the text, sticker or clip above the main video with this id moves along with it. what "mask": the mask of this clip, or of this filter or effect in the picture beneath it, stays on it, for example to blur a face or a number plate or to brighten a face (set the mask with edit_project first, right on the spot). what "frame": this clip is zoomed and moved so the spot stays in the middle, good for turning a wide video into a tall one. what "screen": this clip sits on the screen in the shot beneath it; give its corners at that time. what "stop": the item or its mask stays where it is. First look at the frame at that time to find the place. It takes some seconds: if it answers "running", call check_job. Look at several frames afterwards.',
    inputSchema: object({ id: text('Id of the item that should follow, or of the clip to reframe.'), revision: amount('The revision from your last get_project or edit_project.'),
      what: { type: 'string', enum: ['item', 'mask', 'frame', 'screen', 'stop'], description: 'What should move.' },
      at: amount('Second on the timeline at which x and y are right.'), x: amount('Place of the spot on the canvas, from 0 (left) to 1 (right). Not for mask.'), y: amount('From 0 (top) to 1 (bottom). Not for mask.'),
      corners: { type: 'array', items: { type: 'array', items: { type: 'number' } }, description: 'For screen: [x, y] four times, from the top left around.' }, mask: amount('Number of the mask.'),
      part: { type: 'string', enum: ['person', 'head', 'body', 'left_hand', 'right_hand'], description: 'Finds the person by itself, so x and y are not needed. For item: head, body or a hand. For frame: person. Left and right are those of the person.' },
      resize: flag('Also grow and shrink with it, as it comes closer. For item and mask.') }, ['id', 'revision', 'what']) },
  { name: 'retouch_faces', title: 'Touch up or hide faces', annotations: writes,
    description: 'Finds every face in a video or photo clip and touches it up, or hides it. It stays on the faces while they move. Values are from 0 to 1, 0 takes one away, and what is left out stays as it is. Only when the user asked for it. If it answers "running", call check_job.',
    inputSchema: object({ id: text('Id of a video or image clip.'), revision: amount('The revision from your last get_project or edit_project.'),
      smooth: amount('Smoother skin. 0.3 to 0.5 looks natural.'), even: amount('More even skin tone.'), light: amount('Brighter skin.'), eyes: amount('Brighter and clearer eyes.'), teeth: amount('Whiter teeth.'),
      lips: amount('Lip color.'), blush: amount('Blush.'), color: text('Color of lips and blush, like #c2506a.'),
      hide: { type: 'string', enum: ['blur', 'mosaic', 'no'], description: 'Makes all faces unrecognizable. Look at frames of the whole clip afterwards: a face that is turned away or half covered can be missed.' }, strength: amount('Strength of hide.') }, ['id', 'revision']) },
  { name: 'put_behind_person', title: 'Put something behind the person', annotations: writes,
    description: 'Puts a copy of only the person on a track above the clip, and a text, a blur, a dark layer or a black and white layer between the two, all as ordinary items. It takes about 2 to 4 seconds for each second of video. If it answers "running", call check_job.',
    inputSchema: object({ id: text('Id of a video or image clip with a person.'), revision: amount('The revision from your last get_project or edit_project.'),
      put: { type: 'string', enum: ['text', 'blur', 'dark', 'mono'], description: 'What goes behind the person.' }, text: text('The words, for text. Short and large works best.') }, ['id', 'revision', 'put']) },
  { name: 'match_color', title: 'Match the colors of two clips', annotations: writes,
    description: 'Gives one clip the colors of another one, for shots from two cameras or in different light. It is kept as a LUT with its own strength (grade.lut).',
    inputSchema: object({ id: text('The clip that changes.'), like: text('The clip that looks right.'), revision: amount('The revision from your last get_project or edit_project.') }, ['id', 'like', 'revision']) },
  { name: 'white_balance', title: 'Set the white balance from a place in the picture', annotations: writes,
    description: 'Sets warmth and tint of a clip so that the place at x and y becomes neutral gray. Choose something that is white or gray in reality and not burnt out, and look at the frame first. Saturation and all other color stay.',
    inputSchema: object({ id: text('Id of a video or image clip.'), revision: amount('The revision from your last get_project or edit_project.'), at: amount('Second on the timeline at which the place can be seen.'),
      x: amount('Place on the canvas, from 0 (left) to 1 (right).'), y: amount('From 0 (top) to 1 (bottom).') }, ['id', 'revision', 'at', 'x', 'y']) },
  { name: 'speak', title: 'Read a text aloud', annotations: writes,
    description: 'Makes a sound file of a text with a voice of this computer, in the project library. Its answer lists the voices: for a language without one, tell the user to add it in the Windows settings under Time & language, Speech. Only when the user wants a computer voice.',
    inputSchema: object({ text: text('What to say, up to 5000 letters. Use one call for each line that needs its own time.'), voice: text('A name from the list of voices. Without it, one that fits the language of the text.'), speed: amount('0.5 to 3. 1 is normal.') }, ['text']) },
  { name: 'find_beats', title: 'Find the beats of music', annotations: reads,
    description: 'Listens to a music clip on the timeline and returns the time of every beat, for putting cuts, zooms and effects on them.',
    inputSchema: object({ id: text('Id of the clip with the music.') }, ['id']) },
  { name: 'add_graphic', title: 'Draw a graphic', annotations: writes,
    description: 'Turns an SVG drawing into a transparent image in the project library: a card, a chat window, a logo plate, an arrow. Place it with add_clip. Keep words out of the drawing and add them with add_text, so the user can still change them. The drawing cannot load other files.',
    inputSchema: object({ name: text('A short name for the library.'), svg: text('A complete <svg> element with a viewBox.'),
      width: amount('Width in pixels, up to 4096.'), height: amount('Height in pixels, up to 4096.') }, ['name', 'svg', 'width', 'height']) },
  { name: 'export_video', title: 'Export a video', annotations: { ...writes, idempotentHint: false },
    description: 'Exports the project, or a part of it, to a new MP4 file. With a .wav or .mp3 name it exports only the sound, with a .gif name a silent GIF that repeats, of 60 seconds at most: quality then also sets its size. It never replaces a file. It takes a while: if it answers "running", call check_job. Show the user still frames and get their yes before a full export.',
    inputSchema: object({ file: text('Full path of the new .mp4, .gif, .wav or .mp3 file.'), size: { type: 'string', enum: ['source', '2160', '1080', '720'], description: 'The default is source, the canvas size. 2160 is 4K: use it only when the footage is that large.' },
      kind: { type: 'string', enum: ['prores', 'dnxhr', 'clear', 'parts', 'fcpxml', 'xmeml', 'edl'], description: 'Other files: prores and dnxhr .mov, clear (see-through) .mov, or a new folder: parts (voice, music, effects), a timeline for another editor.' }, flavor: text('prores: proxy, lt, 422, hq, 4444. dnxhr: lb, sq, hq. clear: prores, webm, png.'), max_mb: amount('Largest file size, for an MP4.'),
      hevc: flag('A smaller file that newer phones and computers play. The default is false.'), from: amount('Second on the timeline where the export starts. The default is the beginning.'), to: amount('Second where it ends. The default is the end.'),
      fps: { type: 'number', enum: [24, 25, 30, 50, 60] }, quality: { type: 'string', enum: ['high', 'standard', 'small'] },
      captions: { description: 'true burns them in, false leaves them out, "track" can be switched on and off, "files" are SRT and VTT.' }, loudness: flag('Bring the sound to -14 LUFS for social media. The default is true.'),
      hide_tracks: list({ type: 'string' }, 'Track names or ids to leave out of this file only, for example a second language.'),
      show_tracks: list({ type: 'string' }, 'Hidden tracks to include in this file only.') }, ['file']) },
  { name: 'save_cover', title: 'Save a cover image', annotations: writes,
    description: 'Saves one finished frame as a new .jpg or .png file. It never replaces a file.',
    inputSchema: object({ file: text('Full path of the new image.'), time: amount('Second on the timeline.'), captions: flag('Keep the captions. The default is true.') }, ['file', 'time']) },
  { name: 'check_job', title: 'Check a long job', annotations: reads,
    description: 'Waits up to 45 seconds for the running export or transcript and returns the result or its progress.', inputSchema: object({}) },
  { name: 'list_projects', title: 'List projects', annotations: reads, description: 'Recent Cutroom projects with their ids.', inputSchema: object({}) },
  { name: 'open_project', title: 'Open or start a project', annotations: writes,
    description: 'Opens another project in the window, or starts a new one. The current one is saved first. This changes what the user sees, so do it only when they asked for it.',
    inputSchema: object({ id: text('Id from list_projects.'), new_name: text('Start a new project with this name.') }) }
];

const instructions = 'Cutroom is a video editor that is open on the user\'s computer. You edit the same timeline they do. '
  + 'Start with editing_guide, then get_project, then look. Everything you add stays a separate item the user can move, change or undo. '
  + 'Never cut, trim or remove the user\'s footage unless they ask for exactly that, and leave their own changes as they are.';

function createServer({ call, send, version, started }) {
  const reply = (id, result) => send({ jsonrpc: '2.0', id, result });
  const refuse = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });

  async function runTool(id, { name, arguments: args = {} } = {}) {
    if (!tools.some((tool) => tool.name === name)) return refuse(id, -32602, `Unknown tool: ${name}`);
    try {
      if (name === 'editing_guide') return reply(id, { content: [{ type: 'text', text: `${guide}\n\n## What you can use\n\n${JSON.stringify(catalog(), null, 1)}` }] });
      const result = await call(name, args);
      const { images = [], ...facts } = result ?? {};
      reply(id, { content: [...(Object.keys(facts).length || !images.length ? [{ type: 'text', text: JSON.stringify(facts) }] : []),
        ...images.flatMap(({ label, data }) => [{ type: 'text', text: label }, { type: 'image', data, mimeType: 'image/jpeg' }])] });
    } catch (error) { reply(id, { content: [{ type: 'text', text: error.message }], isError: true }); }
  }

  return function receive(line) {
    let message;
    try { message = JSON.parse(line); } catch { return refuse(null, -32700, 'This is not JSON.'); }
    const { id, method, params } = message ?? {};
    if (id === undefined || id === null || !method) return undefined;
    switch (method) {
      case 'initialize':
        started?.(String(params?.clientInfo?.title ?? params?.clientInfo?.name ?? 'Claude').slice(0, 60));
        return reply(id, { protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0],
          capabilities: { tools: {}, prompts: {} }, serverInfo: { name: 'cutroom', title: 'Cutroom', version }, instructions });
      case 'ping': return reply(id, {});
      case 'tools/list': return reply(id, { tools });
      case 'tools/call': return runTool(id, params);
      // The ready requests of the chat in Cutroom are there in other apps too.
      case 'prompts/list': return reply(id, { prompts: skills.map(({ id: name, name: title, detail }) => ({ name, title, description: detail })) });
      case 'prompts/get': {
        const skill = skills.find((item) => item.id === params?.name);
        return skill ? reply(id, { description: skill.detail, messages: [{ role: 'user', content: { type: 'text', text: skill.text } }] }) : refuse(id, -32602, `Unknown prompt: ${params?.name}`);
      }
      default: return refuse(id, -32601, `Unknown method: ${method}`);
    }
  };
}

module.exports = { createServer, instructions, tools };
