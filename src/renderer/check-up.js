// Looks over a finished timeline the way an editor does before an export: what is broken, and what usually works better.
// Nothing here changes a project by itself. A finding can carry a `fix` that is safe to make with one click.
import { inRhythm, rhythms } from './caption-rhythm.js';
import { isSticker, normalizeCaptionAppearance, projectCaptionAppearance, textArea } from './caption-styles.js';
import { joined, rest } from './cuts.js';
import { clipAt } from './keyframes.js';
import { canvasSize, clipFades, clipLength, defaultTransform, drawnTransitions, evaluate, isFrozen, isLayerKind, isShown, mainTrackId, pictureGeometry, roundTime, shownCaptions, sourceAfter, sourceAt, volumeLimit } from './project-model.js';
import { lowerUnder, speechOnTimeline } from './sound-mix.js';
import { oneSided } from './sound-sides.js';
import { audible, spokenFile } from './transcript.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const many = (count, one, more = `${one}s`) => `${count} ${count === 1 ? one : more}`;
export const inSeconds = (seconds) => { const value = seconds < 10 ? Number(seconds.toFixed(1)) : Math.round(seconds); return `${value} ${value === 1 ? 'second' : 'seconds'}`; };
const decibels = (factor) => 20 * Math.log10(Math.max(factor, 1e-6));
const wordsIn = (text) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
const lettersIn = (text) => text.replace(/\s+/g, ' ').trim().length;
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const lengthOf = (list) => list.reduce((sum, { start, end }) => sum + end - start, 0);
const placeOf = ({ clip, start }) => ({ time: start, clip: clip.id });

// The lower part and the edges that the buttons of every one of these apps cover, in parts of an upright picture.
const covered = { left: 0, right: 0.94, top: 0.056, bottom: 0.833 };
// Words that a template or a move starts with. They are there to be written over.
const placeholder = /\b(your (name|title|text|headline)|yourname|name of the place|name or location|the name|and who this is|first line|second line|write the news here|new caption|what you do|a short line about it|a wise person)\b|^(name|message)$/i;
const fastest = 20;
const longest = 84;

// Which files have speech that counts: videos, and voices that were recorded or made here.
export const speaks = (asset) => asset.hasAudio && !asset.missing && !asset.soundKey && !asset.id.startsWith('sound-') && (asset.kind === 'video' || spokenFile.test(asset.name ?? ''));

// `sides` holds how loud the left and the right side of a file are, in dB.
// `runs` holds where each file has speech, `transcripts` its words, `peaksOf` its waves (100 values a second, up to 255).
// `area` is the part of the picture that an app leaves free, when a person has chosen one app.
export function checkProject(project, assets, { rate = 30, runs = new Map(), sides = new Map(), transcripts = new Map(), peaksOf = () => undefined, area, app } = {}) {
  const { entries, pictures, visuals, titles, duration } = evaluate(project);
  const main = entries.filter(({ track, clip }) => track.id === mainTrackId && !clip.off);
  const findings = [];
  const add = (level, id, title, detail, places, fix) => findings.push({ id, level, title, detail, places: places.sort((a, b) => a.time - b.time), ...(fix && { fix }) });
  const problem = (...rest) => add('problem', ...rest);
  const tip = (...rest) => add('tip', ...rest);
  if (!entries.length || duration <= 0) return findings;
  const [width, height] = canvasSize(project, assets);
  const aspect = width / height;
  const heard = audible(entries, assets);
  const talking = heard.filter(({ clip }) => speaks(assets.get(clip.assetId)));
  const speech = joined(speechOnTimeline(talking, runs), 0.5);
  const defaults = projectCaptionAppearance(project);
  const captions = shownCaptions(project).filter(({ start }) => start < duration).sort((a, b) => a.start - b.start);
  const shown = pictures.filter(({ clip }) => assets.has(clip.assetId) && !assets.get(clip.assetId).missing);

  // Broken things first.
  const lost = entries.filter(({ clip }) => clip.assetId && !clip.off && (!assets.has(clip.assetId) || assets.get(clip.assetId).missing));
  if (lost.length) problem('missing', `${many(new Set(lost.map(({ clip }) => clip.assetId)).size, 'file')} cannot be found`, 'The video has a hole where they belong. Select the clip and press Locate file.', lost.map(placeOf));

  if (pictures.length) {
    const lastPicture = Math.max(...pictures.map(({ end }) => end));
    const black = rest(pictures.map(({ start, end }) => ({ start, end })), duration).filter(({ start, end }) => end - start > 1.5 / rate);
    const inside = black.filter(({ start }) => start < lastPicture - 0.01);
    if (inside.length) problem('black', `The picture is black for ${inSeconds(lengthOf(inside))}`, 'No clip lies there.', inside.map(({ start }) => ({ time: start })));
    if (duration - lastPicture > 1.5 / rate) {
      const over = entries.filter(({ end }) => end > lastPicture + 0.001);
      const locked = over.some(({ track }) => track.locked);
      const changes = Object.fromEntries(over.filter(({ start }) => start < lastPicture - 0.05).map(({ clip, start }) => {
        const out = clip.assetId && !isFrozen(clip) ? roundTime(sourceAfter(clip, lastPicture - start)) : roundTime(clip.in + (lastPicture - start) * (clip.speed ?? 1));
        return [clip.id, { out, ...clipFades({ ...clip, out }) }];
      }));
      problem('tail', `The picture is black for the last ${inSeconds(duration - lastPicture)}`, `${over.some(({ track }) => track.kind === 'audio') ? 'The sound' : 'Something on another row'} goes on after the last clip.`, [{ time: Math.max(0, lastPicture - 0.5) }],
        locked ? undefined : { name: 'End it with the picture', clips: changes, gone: over.filter(({ start }) => start >= lastPicture - 0.05).map(({ clip }) => clip.id) });
    }
  }

  // A logo or a frame that is there from the start belongs to the whole video. It is left behind when the video gets longer.
  const lags = visuals.filter(({ clip, track, start, end }) => track.id !== mainTrackId && track.kind === 'video' && assets.get(clip.assetId)?.kind === 'image' && start < 0.1
    && end > duration * 0.4 && end < duration - 0.3 && end - start > 4);
  if (lags.length) {
    const open = lags.filter(({ clip, track, end }) => !track.locked && !track.clips.some((other) => other !== clip && other.start >= end - 0.01));
    problem('logo', `A picture on top stops ${inSeconds(duration - lags[0].end)} before the end`, 'A logo or a frame usually stays until the end. The video got longer after it was added.', lags.map(({ clip, end }) => ({ time: end, clip: clip.id })),
      open.length ? { name: 'Let it stay to the end', clips: Object.fromEntries(open.map(({ clip, end }) => [clip.id, { out: roundTime(clip.out + duration - end) }])) } : undefined);
  }

  const splinters = pictures.filter(({ start, end }) => end - start < 3.5 / rate);
  if (splinters.length) problem('short', splinters.length === 1 ? 'One shot is only a flicker' : `${splinters.length} shots are only a flicker`, 'They last three frames or less. That is usually a rest of a cut. Select them and press Delete.', splinters.map(placeOf));

  const pairs = new Map();
  for (const entry of heard) pairs.set(entry.clip.assetId, [...(pairs.get(entry.clip.assetId) ?? []), entry]);
  const twice = [];
  for (const list of pairs.values()) for (let index = 1; index < list.length; index++) {
    // Rows are searched against the ones before them; a file that is used very often is a sound effect.
    if (index > 60) break;
    for (const other of list.slice(0, index)) {
      const entry = list[index];
      const [from, to] = [Math.max(entry.start, other.start), Math.min(entry.end, other.end)];
      if (to - from < 0.5 || Math.abs(sourceAt(entry, from + 0.1) - sourceAt(other, from + 0.1)) > 0.4 || (entry.clip.speed ?? 1) !== (other.clip.speed ?? 1)) continue;
      twice.push({ time: from, clip: (entry.track.kind === 'video' ? entry : other).clip.id, locked: (entry.track.kind === 'video' ? entry : other).track.locked });
    }
  }
  if (twice.length) problem('echo', 'The same sound plays twice', 'Two clips of the same file are heard at the same moment. That sounds hollow, like an echo.', twice.map(({ time, clip }) => ({ time, clip })),
    twice.some(({ locked }) => locked) ? undefined : { name: 'Mute one of them', clips: Object.fromEntries(twice.map(({ clip }) => [clip, { muted: true }])) });

  // Cuts through a word, for files whose words are known.
  const torn = [];
  for (const [index, { clip, start, end }] of main.entries()) {
    const words = !clip.muted && !isFrozen(clip) && transcripts.get(clip.assetId)?.words;
    if (!words) continue;
    const through = (time) => words.some((word) => time > word.start + 0.07 && time < word.end - 0.07);
    const [before, after] = [main[index - 1], main[index + 1]];
    const goesOn = (left, right) => left && right && left.clip.assetId === right.clip.assetId && Math.abs(left.clip.out - right.clip.in) < 0.05;
    if (through(clip.in) && !goesOn(before, main[index])) torn.push({ time: start, clip: clip.id });
    if (through(clip.out) && !goesOn(main[index], after)) torn.push({ time: Math.max(start, end - 0.05), clip: clip.id });
  }
  if (torn.length) problem('torn', torn.length === 1 ? 'One cut goes through a word' : `${torn.length} cuts go through a word`, 'Drag the edge of the clip to the quiet place beside the word.', torn);

  const forgotten = [...entries.filter((entry) => entry.track.kind === 'title' && isShown(entry) && placeholder.test(entry.clip.text)).map((entry) => ({ ...placeOf(entry), text: entry.clip.text })), ...captions.filter(({ text }) => placeholder.test(text)).map(({ id, start, text }) => ({ time: start, caption: id, text }))];
  if (forgotten.length) problem('placeholder', forgotten.length === 1 ? 'One text still has its sample words' : `${forgotten.length} texts still have their sample words`, `${[...new Set(forgotten.map(({ text }) => `“${text.replaceAll('\n', ' ')}”`))].slice(0, 3).join(', ')}. Write your own words over them.`, forgotten.map(({ text, ...place }) => place));

  // Sound.
  const levels = talking.flatMap((entry) => {
    const { clip } = entry;
    const list = (runs.get(clip.assetId) ?? []).filter(({ start, end, level }) => end > clip.in && start < clip.out && Number.isFinite(level));
    const seconds = lengthOf(list);
    if (seconds < 1 || clip.keys?.volume || clip.voice || clip.tone?.even || !(clip.volume > 0)) return [];
    return [{ entry, level: list.reduce((sum, { start, end, level }) => sum + level * (end - start), 0) / seconds + decibels(clip.volume) }];
  });
  if (levels.length > 1) {
    const usual = median(levels.map(({ level }) => level));
    const uneven = levels.filter(({ level }) => Math.abs(level - usual) > 6);
    const open = uneven.filter(({ entry }) => !entry.track.locked);
    if (uneven.length) problem('levels', uneven.length === 1 ? 'One clip is much louder or quieter than the others' : `${uneven.length} clips are much louder or quieter than the others`, 'People reach for the volume when a voice jumps.', uneven.map(({ entry }) => placeOf(entry)),
      open.length ? { name: 'Make them even', clips: Object.fromEntries(open.map(({ entry: { clip }, level }) => [clip.id, { volume: roundTime(clamp(clip.volume * 10 ** ((usual - level) / 20), 0.02, volumeLimit)) }])) } : undefined);
  }

  // A microphone on one side only is heard in one ear.
  const lopsided = heard.filter(({ clip }) => !clip.sides && !(clip.balance) && oneSided(sides.get(clip.assetId)));
  if (lopsided.length) {
    const open = lopsided.filter(({ track }) => !track.locked);
    problem('sides', lopsided.length === 1 ? 'One clip is heard in one ear only' : `${lopsided.length} clips are heard in one ear only`, 'The recording has its sound on one side. With headphones the other ear hears nothing.', lopsided.map(placeOf),
      open.length ? { name: 'Play it on both sides', clips: Object.fromEntries(open.map(({ clip }) => [clip.id, { sides: oneSided(sides.get(clip.assetId)) }])) } : undefined);
  }

  // The waves of what is heard, in steps of a twentieth of a second.
  const step = 0.05;
  const known = heard.length > 0 && heard.every(({ clip }) => peaksOf(clip.assetId)?.length);
  const waveOf = (entry) => {
    const peaks = peaksOf(entry.clip.assetId);
    const steady = !entry.clip.keys?.volume;
    return (time) => {
      const source = sourceAt(entry, time);
      const at = Math.floor(source * 100);
      let top = 0;
      for (let index = at; index < at + 6; index++) top = Math.max(top, peaks[index] ?? 0);
      return top / 255 * (steady ? entry.clip.volume : clipAt(entry.clip, source).volume);
    };
  };
  const music = heard.filter(({ clip, track, start, end }) => { const asset = assets.get(clip.assetId); return track.kind === 'audio' && !speaks(asset) && !asset.soundKey && !asset.id.startsWith('sound-') && end - start >= 5; });
  if (known && music.length && lengthOf(speech) > 1) {
    const average = (wave, from, to) => { let sum = 0; let count = 0; for (let time = from; time < to; time += step) { sum += wave(time) ** 2; count++; } return { sum, count }; };
    const voice = { sum: 0, count: 0 };
    for (const entry of talking) for (const { start, end } of speech) { const [from, to] = [Math.max(start, entry.start), Math.min(end, entry.end)]; if (to > from) { const { sum, count } = average(waveOf(entry), from, to); voice.sum += sum; voice.count += count; } }
    const loud = music.flatMap((entry) => {
      const under = speech.map(({ start, end }) => ({ start: Math.max(start, entry.start), end: Math.min(end, entry.end) })).filter(({ start, end }) => end - start > 0.1);
      if (lengthOf(under) < 1 || !voice.count) return [];
      const total = under.reduce((all, { start, end }) => { const { sum, count } = average(waveOf(entry), start, end); return { sum: all.sum + sum, count: all.count + count }; }, { sum: 0, count: 0 });
      const below = decibels(Math.sqrt(voice.sum / voice.count)) - decibels(Math.sqrt(total.sum / total.count));
      return below < 9 ? [{ entry, below, first: under[0].start }] : [];
    });
    const open = loud.filter(({ entry }) => !entry.track.locked && !entry.clip.keys?.volume);
    if (loud.length) problem('music', 'The music is loud under the voice', `${loud[0].below < 1 ? 'It is as loud as the voice' : `It is only ${Math.round(loud[0].below)} dB quieter than the voice`}. 12 to 20 dB is usual.`, loud.map(({ entry, first }) => ({ time: first, clip: entry.clip.id })),
      open.length ? { name: 'Lower it while someone talks', clips: Object.fromEntries(open.flatMap(({ entry: { clip, start }, below }) => { const volume = lowerUnder(clip, start, speech, { to: clamp(10 ** ((below - 16) / 20), 0.02, 1) }); return volume ? [[clip.id, { keys: { ...clip.keys, volume } }]] : []; })) } : undefined);
  }
  if (known) {
    const cells = new Uint8Array(Math.ceil(duration / step) + 1);
    for (const entry of heard) {
      const wave = waveOf(entry);
      for (let cell = Math.ceil(entry.start / step); cell * step < entry.end; cell++) if (!cells[cell] && wave(cell * step) > 0.012) cells[cell] = 1;
    }
    const silent = [];
    for (let cell = 0, from = -1; cell < cells.length; cell++) {
      if (!cells[cell] && from < 0) from = cell;
      if ((cells[cell] || cell === cells.length - 1) && from >= 0) { silent.push({ start: from * step, end: cell * step }); from = -1; }
    }
    const [first] = silent;
    if (first?.start === 0 && first.end > 0.7 && first.end < duration - 1) tip('quietStart', `It starts with ${inSeconds(first.end)} of silence`, 'Most people decide in the first moments whether they stay. Let the first word or a sound come at once.', [{ time: 0 }]);
    const holes = silent.filter(({ start, end }) => start > 0 && end - start > 1.5 && end < duration - 0.3);
    if (holes.length) tip('silence', holes.length === 1 ? `Nothing is heard for ${inSeconds(lengthOf(holes))}` : `Nothing is heard in ${holes.length} places`, 'Complete silence sounds like a mistake, unless it is meant. A little room sound helps.', holes.map(({ start }) => ({ time: start })));
  } else if (!heard.length && shown.length) tip('mute', 'The video has no sound', 'Even a quiet background sound makes a video feel finished.', [{ time: 0 }]);
  const chopped = music.filter(({ clip, track, start, end }) => {
    const asset = assets.get(clip.assetId);
    if (clip.fadeOut || clip.keys?.volume || track.locked || !(asset.duration - clip.out > 0.3)) return false;
    if (entries.some((other) => other.track.id === track.id && Math.abs(other.start - end) < 0.05 && other.clip.assetId === clip.assetId)) return false;
    return !peaksOf(clip.assetId)?.length || Math.max(...Array.from({ length: 20 }, (_, index) => peaksOf(clip.assetId)[Math.floor(clip.out * 100) - 1 - index] ?? 0)) > 20;
  });
  if (chopped.length) tip('chopped', 'The music stops suddenly', 'It is cut off while it is still playing.', chopped.map(({ clip, end }) => ({ time: Math.max(0, end - 1.5), clip: clip.id })),
    { name: 'Let it fade out', clips: Object.fromEntries(chopped.map(({ clip }) => [clip.id, clipFades({ ...clip, fadeOut: roundTime(Math.min(1.5, clipLength(clip) / 3)) })])) });

  // Text.
  // Captions of a few words follow the voice and are read like one line, so they count together with their neighbours.
  const few = (cue) => cue && wordsIn(cue.text) <= rhythms.few.words;
  const speedOf = (cue, index) => {
    if (!few(cue)) return lettersIn(cue.text) / (cue.end - cue.start);
    let [first, last] = [index, index];
    while (captions[last].end - captions[first].start < 2.5) {
      if (few(captions[last + 1]) && captions[last + 1].start - captions[last].end < 0.3) last++;
      else if (few(captions[first - 1]) && captions[first].start - captions[first - 1].end < 0.3) first--;
      else break;
    }
    const letters = captions.slice(first, last + 1).reduce((sum, { text }) => sum + lettersIn(text) + 1, -1);
    // Words that light up while they are said are heard and read at once.
    return letters / (captions[last].end - captions[first].start) * (last > first && cue.words ? fastest / 24 : 1);
  };
  const rushed = captions.map((cue, index) => ({ cue, next: captions[index + 1]?.start ?? duration, needed: lettersIn(cue.text) / 17, speed: speedOf(cue, index) })).filter(({ cue, speed }) => wordsIn(cue.text) >= 3 && speed > fastest);
  const roomy = rushed.filter(({ cue, next, needed }) => Math.min(next, cue.start + needed) - cue.end > 0.1);
  if (rushed.length) problem('fast', rushed.length === 1 ? 'One caption is gone before it can be read' : `${rushed.length} captions are gone before they can be read`, `They have more than ${fastest} letters a second. Shorten the words, or let them stay longer.`, rushed.map(({ cue }) => ({ time: cue.start, caption: cue.id })),
    roomy.length ? { name: `Give ${roomy.length === rushed.length ? 'them' : `${roomy.length} of them`} more time`, captions: Object.fromEntries(roomy.map(({ cue, next, needed }) => [cue.id, { end: roundTime(Math.min(next, cue.start + needed)) }])) } : undefined);
  const heavy = captions.filter((cue) => lettersIn(cue.text) > longest);
  if (heavy.length) tip('long', heavy.length === 1 ? 'One caption is very long' : `${heavy.length} captions are very long`, 'Two lines are enough to read at once.', heavy.map(({ id, start }) => ({ time: start, caption: id })),
    { name: 'Make shorter ones', captions: Object.fromEntries(heavy.map((cue) => [cue.id, inRhythm([cue], 'lines', cue.end)])) });

  const texts = entries.filter((entry) => entry.track.kind === 'title' && isShown(entry) && !entry.clip.shape && !isSticker(entry.clip.text));
  const hurried = texts.filter(({ clip, start, end }) => wordsIn(clip.text) >= 2 && end - start < 0.35 + wordsIn(clip.text) * 0.2);
  if (hurried.length) {
    const free = hurried.flatMap(({ clip, track, start, end }) => {
      const next = Math.min(duration, ...entries.filter((other) => other.track.id === track.id && other.start >= end - 0.001 && other.clip.id !== clip.id).map((other) => other.start));
      const until = Math.min(next, start + 0.5 + wordsIn(clip.text) * 0.3);
      return !track.locked && until - end > 0.1 ? [[clip.id, { out: roundTime(clip.out + until - end) }]] : [];
    });
    problem('hurried', hurried.length === 1 ? 'One text is gone before it can be read' : `${hurried.length} texts are gone before they can be read`, 'People need about a third of a second for every word.', hurried.map(placeOf), free.length ? { name: 'Let them stay longer', clips: Object.fromEntries(free) } : undefined);
  }

  // Under the buttons of the apps. Only an upright video is shown under them.
  if (Math.abs(aspect - 9 / 16) < 0.02) {
    const free = area ?? covered;
    const hidden = (text, look) => {
      const { top, bottom } = textArea(text, look, aspect);
      const tall = Math.max(0.1, bottom - top);
      if (bottom / 100 > free.bottom + 0.3 * tall / 100) return Math.floor(free.bottom * 100 - bottom);
      return top / 100 < free.top - 0.3 * tall / 100 ? Math.ceil(free.top * 100 - top) : 0;
    };
    const moved = (look, by) => normalizeCaptionAppearance({ ...look, layout: { ...look.layout, y: look.layout.y + by } });
    const lows = captions.flatMap((cue) => { const by = hidden(cue.second ? `${cue.text}\n${cue.second}` : cue.text, cue.appearance ? normalizeCaptionAppearance(cue.appearance) : defaults); return by ? [{ cue, by }] : []; });
    const covers = texts.flatMap((entry) => { const look = normalizeCaptionAppearance(entry.clip.appearance); const by = entry.clip.follow ? 0 : hidden(entry.clip.text, look); return by ? [{ entry, look, by }] : []; });
    const count = lows.length + covers.length;
    if (count) {
      const plain = lows.filter(({ cue }) => !cue.appearance);
      const by = plain.length ? plain.reduce((most, { by: next }) => Math.abs(next) > Math.abs(most) ? next : most, 0) : 0;
      const open = covers.filter(({ entry }) => !entry.track.locked && !entry.clip.keys?.y);
      problem('buttons', count === 1 ? 'One text lies under the buttons of the app' : `${count} texts lie under the buttons of the app`, `${app ? `${app} puts its` : 'TikTok, Instagram and YouTube put their'} own text and buttons over that part of an upright video.`, [...lows.map(({ cue }) => ({ time: cue.start, caption: cue.id })), ...covers.map(({ entry }) => placeOf(entry))],
        plain.length || open.length || lows.length ? { name: 'Move them into view', ...(by && { look: moved(defaults, by) }), captions: Object.fromEntries(lows.filter(({ cue }) => cue.appearance).map(({ cue, by: way }) => [cue.id, { appearance: moved(normalizeCaptionAppearance(cue.appearance), way) }])),
          clips: Object.fromEntries(open.map(({ entry, look, by: way }) => [entry.clip.id, { appearance: moved(look, way) }])) } : undefined);
    }
  }
  const smallest = 2.7;
  const tiny = [...texts.filter(({ clip }) => textArea(clip.text, normalizeCaptionAppearance(clip.appearance), aspect).size < smallest).map(placeOf),
    ...captions.filter((cue) => textArea(cue.text, cue.appearance ? normalizeCaptionAppearance(cue.appearance) : defaults, aspect).size < smallest).map(({ id, start }) => ({ time: start, caption: id }))];
  if (tiny.length) tip('tiny', tiny.length === 1 ? 'One text is very small' : `${tiny.length} texts are very small`, 'It cannot be read on a phone.', tiny);

  if (captions.length) {
    const spoken = speech.flatMap((run) => rest(captions.filter(({ start, end }) => end > run.start && start < run.end).map(({ start, end }) => ({ start: clamp(start - run.start - 0.4, 0, run.end - run.start), end: clamp(end - run.start + 0.4, 0, run.end - run.start) })), run.end - run.start)
      .map(({ start, end }) => ({ start: start + run.start, end: end + run.start }))).filter(({ start, end }) => end - start > 1.2);
    if (spoken.length) tip('uncaptioned', `${inSeconds(lengthOf(spoken))} of speech have no caption`, 'The other parts have captions, so something seems to be missing here.', spoken.map(({ start }) => ({ time: start })));
  } else if (lengthOf(speech) > 5) tip('captions', 'There are no captions', 'Many people watch without sound.', [{ time: speech[0].start }], { name: 'Make captions', open: 'captions' });

  // Picture.
  const drawn = (id) => id.startsWith('shape-');
  const soft = shown.flatMap((entry) => {
    const asset = assets.get(entry.clip.assetId);
    if (drawn(asset.id) || !asset.width) return [];
    const { w, cw } = pictureGeometry(entry.clip.transform, asset.width, asset.height, width, height);
    return w / cw > 1.6 ? [{ ...placeOf(entry), times: w / cw }] : [];
  });
  if (soft.length) tip('soft', soft.length === 1 ? 'One picture is enlarged a lot' : `${soft.length} pictures are enlarged a lot`, `The largest is shown at ${Number(Math.max(...soft.map(({ times }) => times)).toFixed(1))} times its size, so it looks soft.`, soft.map(({ time, clip }) => ({ time, clip })));
  if ((project.canvas?.background ?? '#000000') === '#000000') {
    const bars = shown.filter(({ clip, track }) => {
      const asset = assets.get(clip.assetId);
      const place = { ...defaultTransform, ...clip.transform };
      if (track.id !== mainTrackId || !asset.width || place.fit === 'fill' || place.scale !== 1 || place.x || place.y || place.angle || clip.keys?.scale || clip.mask || clip.corners || clip.space || clip.pin || clip.device) return false;
      const { w, h } = pictureGeometry(clip.transform, asset.width, asset.height, width, height);
      return w < width * 0.97 || h < height * 0.97;
    });
    const open = bars.filter(({ track }) => !track.locked);
    if (bars.length) tip('bars', bars.length === 1 ? 'One clip has black bars' : `${bars.length} clips have black bars`, 'Its shape is different from the shape of the video. Filling cuts off a little at the edges.', bars.map(placeOf),
      open.length ? { name: 'Fill the frame', clips: Object.fromEntries(open.map(({ clip }) => [clip.id, { transform: { ...defaultTransform, ...clip.transform, fit: 'fill' } }])) } : undefined);
  }

  // Rhythm. These are habits of good editors, not rules.
  const windows = drawnTransitions(project, assets);
  const layers = visuals.filter(({ track, start, end }) => isLayerKind(track.kind) && end - start < duration * 0.8);
  const near = (time, list, room = 0.12) => list.some((other) => Math.abs(other - time) < room);
  const edges = [...layers.flatMap(({ start, end }) => [start, end]), ...pictures.filter(({ track }) => track.id !== mainTrackId).flatMap(({ start, end }) => [start, end])];
  const jumps = main.slice(1).filter((entry, index) => {
    const before = main[index];
    const gap = entry.clip.in - before.clip.out;
    const scale = ({ clip }) => clip.transform?.scale ?? 1;
    return entry.clip.assetId === before.clip.assetId && entry.start - before.end < 0.01 && !isFrozen(entry.clip) && !isFrozen(before.clip) && Math.abs(gap) > 0.05 && Math.abs(gap) < 30 && Math.abs(scale(entry) - scale(before)) < 0.03 && !entry.clip.keys?.scale && !before.clip.keys?.scale &&
      !near(entry.start, edges) && !windows.some(({ start, end }) => entry.start >= start - 0.05 && entry.start <= end + 0.05);
  });
  if (jumps.length > 1) tip('jumps', `${jumps.length} jump cuts look like mistakes`, 'The picture jumps a little, and the framing stays the same. When every second shot is a bit closer, the cuts look meant.', jumps.map(placeOf), main[0].track.locked ? undefined : { name: 'Bring every second shot closer', move: 'secondCamera' });

  const changes = new Set([0, duration]);
  for (const { start, end } of [...main, ...layers, ...pictures.filter(({ track }) => track.id !== mainTrackId), ...titles.filter(({ start, end }) => end - start < duration * 0.8)]) { changes.add(start); changes.add(end); }
  for (const { clip, start, end, track } of visuals) {
    const moving = track.kind === 'effect' && (clip.preset === 'zoom' || end - start < duration * 0.8) || Object.keys(clip.keys ?? {}).some((name) => name !== 'volume') || clip.motionLoop;
    if (moving) for (let time = start; time < end; time += 2) changes.add(time);
  }
  const moments = [...changes].filter((time) => time <= duration).sort((a, b) => a - b);
  const patience = duration <= 90 ? 12 : 40;
  const same = moments.slice(1).map((end, index) => ({ start: moments[index], end })).filter(({ start, end }) => end - start > patience);
  if (same.length && main.length) tip('same', same.length === 1 ? `The same shot stays for ${inSeconds(lengthOf(same))}` : `${same.length} shots stay for more than ${patience} seconds`, 'A closer shot, a picture or a slow zoom keeps people watching.', same.map(({ start }) => ({ time: start })), main[0].track.locked ? undefined : { name: 'Add a slow zoom', move: 'slowPush', time: roundTime(same[0].start + 0.05) });
  if (duration >= 8 && main.length && !moments.some((time) => time > 0 && time < 3) && !titles.some(({ start }) => start < 3) && !captions.some(({ start }) => start < 3))
    tip('start', 'Not much happens in the first 3 seconds', 'People decide now whether they stay. Begin with the best moment, a question or a line of text.', [{ time: 0 }], { name: 'Add a hook', move: 'hook', time: 0 });

  const asleep = [...entries.filter(({ clip, track }) => clip.off && !track.hidden).map(placeOf), ...project.captions.filter(({ off, start }) => off && start < duration).map(({ id, start }) => ({ time: start, caption: id }))];
  if (asleep.length) tip('off', `${many(asleep.length, 'item')} ${asleep.length === 1 ? 'is' : 'are'} deactivated`, 'They keep their place and will not be in the video. Select them and press V to bring them back.', asleep);
  for (const track of project.tracks) {
    if (!track.clips.length || !(track.hidden || track.muted && track.kind === 'audio')) continue;
    tip(`row:${track.id}`, `The row “${track.name}” is ${track.hidden ? 'hidden' : 'muted'}`, `${many(track.clips.length, 'item')} on it will not be in the video.`, [{ time: Math.min(...entries.filter((entry) => entry.track.id === track.id).map(({ start }) => start)) }], { name: track.hidden ? 'Show it' : 'Turn the sound on', rows: { [track.id]: track.hidden ? { hidden: false } : { muted: false } } });
  }
  return findings.sort((a, b) => (a.level === 'tip') - (b.level === 'tip'));
}

// Carries out a fix that changes items. What is not named in it stays the very same.
export function applyFix(project, { clips = {}, gone = [], captions = {}, rows = {}, look }) {
  const away = new Set(gone);
  const touched = (track) => rows[track.id] || track.clips.some(({ id }) => clips[id] || away.has(id));
  return { ...project, ...(look && { captionAppearance: look, captionStyle: look.style, captionLayout: look.layout }),
    tracks: project.tracks.map((track) => touched(track) ? { ...track, ...rows[track.id], clips: track.clips.filter(({ id }) => !away.has(id)).map((clip) => clips[clip.id] ? { ...clip, ...clips[clip.id] } : clip) } : track),
    captions: Object.keys(captions).length ? project.captions.flatMap((cue) => Array.isArray(captions[cue.id]) ? captions[cue.id] : [captions[cue.id] ? { ...cue, ...captions[cue.id] } : cue]).sort((a, b) => a.start - b.start) : project.captions };
}
