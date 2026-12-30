// What one edit did, in a few plain words: "Moved 2 clips", "Changed the color of “Beach”". Nothing is written down while somebody
// works. The project before and after a step says it all, and what did not change is the same object in both, so this is quick.
import { layerPresets, mainTrackId, trackEntries } from './project-model.js';
import { transitionKinds } from './preset-library.js';
import { isSticker } from './caption-styles.js';
import { titleName } from './shape-items.js';

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < 0.002;
const short = (text, most = 28) => { const line = String(text ?? '').replace(/\s+/g, ' ').trim(); return line.length > most ? `${line.slice(0, most - 1).trimEnd()}…` : line; };
const listed = (words) => words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0];
const nouns = { video: ['clip', 'clips'], photo: ['photo', 'photos'], audio: ['sound', 'sounds'], title: ['text', 'texts'], sticker: ['sticker', 'stickers'], shape: ['shape', 'shapes'],
  filter: ['filter', 'filters'], effect: ['effect', 'effects'], caption: ['caption', 'captions'] };
const counted = (count, [one, many]) => count === 1 ? `a${/^[aeiou]/.test(one) ? 'n' : ''} ${one}` : `${count} ${many}`;

// Every setting of an item, with the sentence for it. An entry whose name ends with a preposition gets the item behind it.
const settings = [
  [['text'], 'Changed the words of', 'text'], [['second'], 'Changed the translation of', 'text'], [['words', 'reveal'], 'Changed the timing of the words in', 'text'],
  [['appearance'], 'Changed the look of', 'look'], [['count'], 'Changed the counting number', 'text'], [['shape'], 'Changed the shape of', 'look'],
  [['preset'], 'Changed the kind of', 'look'], [['intensity'], 'Changed the strength of', 'look'], [['pace'], 'Changed the pace of', 'look'], [['zoom'], 'Changed the zoom of', 'look'], [['ink'], 'Changed the color of', 'look'], [['edge'], 'Moved the bar to the other edge', 'look'],
  [['color', 'grade'], 'Changed the color of', 'look'], [['mask', 'masks'], 'Changed the mask of', 'look'], [['blend'], 'Changed the blending of', 'look'], [['opacity'], 'Changed the opacity of', 'look'],
  [['key'], 'Changed the green screen of', 'look'], [['outline'], 'Changed the outline of', 'look'], [['corners'], 'Changed the corners of', 'look'], [['space'], 'Changed the tilt in space of', 'look'], [['pin', 'follow'], 'Changed what is followed by', 'look'],
  [['card'], 'Changed the frame of', 'look'], [['device'], 'Changed the device around', 'look'], [['face'], 'Changed the retouching of', 'look'],
  [['motionIn', 'motionOut', 'motionLoop', 'enter', 'leave', 'repeat'], 'Changed the animation of', 'look'], [['motionBlur'], 'Changed the motion blur of', 'look'], [['moving'], 'Changed how a picture plays:', 'look'],
  [['speed', 'curve', 'preservePitch'], 'Changed the speed of', 'cut'], [['volume'], 'Changed the volume of', 'sound'], [['fadeIn', 'fadeOut'], 'Changed the fades of', 'sound'],
  [['voice'], 'Changed the voice cleanup of', 'sound'], [['voiceEffect'], 'Changed the voice of', 'sound'], [['level'], 'Changed the leveling of', 'sound'], [['tone'], 'Changed the tone of', 'sound'],
  [['balance', 'sides'], 'Changed the sides of', 'sound'], [['soundBlend'], 'Changed the crossfade of', 'sound'], [['cams'], 'Changed the cameras of', 'cut'], [['freeze'], 'Changed the frozen picture of', 'cut']
];
const sentenceOf = new Map(settings.flatMap((entry) => entry[0].map((key) => [key, entry])));
const placeKeys = ['x', 'y', 'scale', 'tall', 'angle', 'opacity', 'fit', 'flipX', 'flipY', 'left', 'top', 'right', 'bottom'];
const ignored = new Set(['id', 'by', 'start', 'in', 'out', 'end', 'group', 'source', 'work', 'assetId', 'muted', 'off', 'transform', 'keys']);
const works = { reverse: ['Reversed', 'Played forward again:'], steady: ['Steadied', 'Took back the steadying of'], noise: ['Removed the noise of', 'Brought back the noise of'], flicker: ['Removed the flicker of', 'Brought back the flicker of'],
  smooth: ['Made smoother:', 'Took back the smoothing of'], only: ['Separated voice and music of', 'Brought back the whole sound of'], person: ['Cut the person out of', 'Brought back the background of'] };

function itemsOf(project, assets) {
  const items = new Map();
  for (const track of project.tracks) {
    for (const { clip, start, end } of trackEntries(track)) {
      const kind = track.kind === 'title' ? clip.shape ? 'shape' : isSticker(clip.text) ? 'sticker' : 'title' : track.kind === 'video' && assets.get(clip.assetId)?.kind === 'image' ? 'photo' : track.kind;
      items.set(clip.id, { clip, kind, start, end, row: track.id });
    }
  }
  for (const cue of project.captions) items.set(cue.id, { clip: cue, kind: 'caption', start: cue.start, end: cue.end, row: 'captions' });
  return items;
}

function nameOf({ clip, kind }, assets) {
  const name = kind === 'sticker' ? clip.text : kind === 'shape' ? titleName(clip) : clip.text ?? layerPresets[kind]?.[clip.preset]?.name ?? assets.get(clip.assetId)?.name?.replace(/\.\w{2,5}$/, '');
  return name ? `“${short(name)}”` : counted(1, nouns[kind]);
}

// The sound of a video that is linked to it is no second item for the person who sees one clip.
function withoutLinked(list) {
  const pictures = new Set(list.filter(({ kind, clip }) => kind === 'video' && clip.group).map(({ clip }) => `${clip.group} ${clip.source?.assetId ?? clip.assetId}`));
  return pictures.size ? list.filter(({ kind, clip }) => kind !== 'audio' || !pictures.has(`${clip.group} ${clip.source?.assetId ?? clip.assetId}`)) : list;
}

function several(list, assets) {
  const seen = withoutLinked(list);
  if (seen.length === 1) return nameOf(seen[0], assets);
  const counts = new Map();
  for (const { kind } of seen) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return counts.size > 3 ? `${seen.length} items` : listed(Object.keys(nouns).filter((kind) => counts.has(kind)).map((kind) => [kind, counts.get(kind)]).map(([kind, count]) => counted(count, nouns[kind])));
}

// The items that somebody took and put elsewhere. The ones that only made room for them, or moved up behind them, are left out.
function movedItems(before, after, old, now) {
  const main = mainTrackId;
  const moved = [...now.values()].filter((item) => { const was = old.get(item.clip.id); return was && (was.row !== item.row || !near(was.start, item.start)); });
  const order = after.tracks.find(({ id }) => id === main)?.clips.map(({ id }) => id).filter((id) => old.get(id)?.row === main) ?? [];
  const places = new Map((before.tracks.find(({ id }) => id === main)?.clips ?? []).map(({ id }, index) => [id, index]));
  // The longest run that is still in order stayed, and the rest was moved.
  const [tails, back] = [[], new Map()];
  for (const id of order) {
    let at = tails.findIndex((other) => places.get(other) > places.get(id));
    if (at < 0) at = tails.length;
    back.set(id, tails[at - 1]);
    tails[at] = id;
  }
  const stayed = new Set();
  for (let id = tails.at(-1); id !== undefined; id = back.get(id)) stayed.add(id);
  const taken = moved.filter(({ clip, row }) => row === main ? old.get(clip.id).row !== main || !stayed.has(clip.id) : old.get(clip.id).row === main);
  if (taken.length) return taken;
  return moved;
}

const points = (clip) => Object.values(clip.keys ?? {}).reduce((sum, list) => sum + list.length, 0);

function changesOf(was, item) {
  const [a, b] = [was.clip, item.clip];
  if (a === b) return [];
  const found = [];
  const add = (sentence, sort, what) => { if (!found.some((entry) => entry.sentence === sentence)) found.push({ sentence, sort, what, item }); };
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (ignored.has(key) || same(a[key], b[key])) continue;
    const entry = sentenceOf.get(key);
    add(entry?.[1] ?? 'Changed the settings of', entry?.[2] ?? 'look');
  }
  if (Boolean(a.off) !== Boolean(b.off)) add(b.off ? 'Turned off' : 'Turned on', 'look');
  if (Boolean(a.muted) !== Boolean(b.muted)) add(b.muted ? 'Muted' : 'Unmuted', 'sound');
  if (!same(a.work, b.work)) {
    const key = Object.keys(works).find((name) => a.work?.[name] !== b.work?.[name]);
    add(key ? works[key][b.work?.[key] ? 0 : 1] : 'Improved', 'look');
  } else if (a.assetId !== b.assetId) add('Replaced the file of', 'add');
  const [from, to] = [points(a), points(b)];
  if (!same(a.keys, b.keys)) add(to > from ? 'Set a keyframe for' : to < from ? to ? 'Removed a keyframe from' : 'Removed the keyframes of' : 'Changed the keyframes of', 'move');
  else if (!same(a.transform, b.transform)) {
    const keys = placeKeys.filter((key) => (a.transform ?? {})[key] !== (b.transform ?? {})[key]);
    const only = (...names) => keys.length > 0 && keys.every((key) => names.includes(key));
    add(only('opacity') ? 'Changed the opacity of' : only('flipX', 'flipY') ? 'Flipped' : only('angle') ? 'Turned' : only('left', 'top', 'right', 'bottom') ? 'Cropped'
      : only('scale', 'tall') ? 'Changed the size of' : only('x', 'y') ? 'Changed the place of' : 'Changed the place and size of', 'look');
  }
  return found;
}

// The part of its file, or its length: trimmed, slipped, or as it was.
function trimOf(was, item) {
  const [a, b] = [was.clip, item.clip];
  if (item.kind === 'caption') return near(a.end - a.start, b.end - b.start) ? '' : 'trim';
  if (a.assetId !== b.assetId || !same(a.work, b.work) || near(a.in, b.in) && near(a.out, b.out)) return '';
  return a.assetId && near(a.out - a.in, b.out - b.in) ? 'slip' : 'trim';
}

function itemEdit(before, after, assets) {
  if (before.tracks === after.tracks && before.captions === after.captions) return;
  const [old, now] = [itemsOf(before, assets), itemsOf(after, assets)];
  const added = [...now.values()].filter(({ clip }) => !old.has(clip.id));
  const removed = [...old.values()].filter(({ clip }) => !now.has(clip.id));
  // A new item that goes on where an old one now stops is its other half.
  const halves = added.filter((item) => [...old.values()].some((was) => was.kind === item.kind && was.clip.assetId === item.clip.assetId && was.clip.preset === item.clip.preset &&
    item.start > was.start - 0.001 && (item.clip.assetId ? item.clip.in > was.clip.in + 0.001 && item.clip.out < was.clip.out + 0.002 && !item.clip.freeze && !was.clip.freeze
      : was.row === item.row && item.start > was.start + 0.001 && was.end > item.start + 0.001 && (was.clip.text === undefined || was.clip.text === item.clip.text || was.kind === 'caption'))
    && (!now.has(was.clip.id) || now.get(was.clip.id).end < was.end - 0.001 || now.get(was.clip.id).clip.out < was.clip.out - 0.001)));
  const frozen = added.filter(({ clip }) => clip.freeze !== undefined);
  if (frozen.length && added.every((item) => halves.includes(item) || frozen.includes(item) || item.kind === 'audio')) return { text: 'Froze a picture', sort: 'cut' };
  if (halves.length && halves.length === added.length) {
    const length = (items) => [...items.values()].reduce((sum, item) => sum + item.end - item.start, 0);
    const cut = length(old) - length(now) > 0.01;
    const seen = withoutLinked(halves);
    const split = new Set(seen.map((item) => [...old.values()].find((was) => was.clip.assetId === item.clip.assetId && was.start <= item.start && was.kind === item.kind)));
    return { text: cut ? removed.length || split.size > 1 ? 'Cut out a part' : `Cut a part out of ${several([...split], assets)}` : split.size === 1 ? `Split ${several([...split], assets)}` : `Split ${several(seen, assets)}`, sort: 'cut' };
  }
  if (added.length && removed.length) {
    const kinds = new Set([...added, ...removed].map(({ kind }) => kind));
    if (kinds.size === 1 && kinds.has('caption')) return { text: added.length === removed.length ? `Changed ${counted(added.length, nouns.caption)}` : `Changed the captions: ${added.length} in place of ${removed.length}`, sort: 'text' };
    return { text: `Replaced ${several(removed, assets)} with ${several(added, assets)}`, sort: 'add' };
  }
  if (added.length) {
    const taken = added.length === 1 && added[0].kind === 'audio' && [...old.values()].find(({ kind, clip }) => kind === 'video' && clip.assetId === added[0].clip.assetId && !clip.muted && now.get(clip.id)?.clip.muted);
    if (taken) return { text: `Took the sound out of ${nameOf(taken, assets)}`, sort: 'sound' };
    return { text: `Added ${several(added, assets)}`, sort: 'add' };
  }
  if (removed.length) return { text: `Deleted ${several(removed, assets)}`, sort: 'remove' };

  const both = [...now.values()].map((item) => [old.get(item.clip.id), item]).filter(([was, item]) => was.clip !== item.clip || was.row !== item.row || !near(was.start, item.start));
  const changes = both.flatMap(([was, item]) => changesOf(was, item));
  if (changes.length) {
    const sentences = [...new Set(changes.map(({ sentence }) => sentence))];
    const items = [...new Set(changes.map(({ item }) => item))];
    if (sentences.length === 1) {
      const translated = sentences[0] === 'Changed the translation of' && items.length > 1;
      if (translated && items.every(({ clip }) => clip.second && !old.get(clip.id).clip.second)) return { text: `Translated ${several(items, assets)}`, sort: 'text' };
      // Of new words the new ones are shown.
      return { text: / (of|by|from|for|in|around)$|:$|^\w+$|^Turned o/.test(sentences[0]) ? `${sentences[0]} ${several(items, assets)}` : sentences[0], sort: changes[0].sort };
    }
    const things = sentences.map((sentence) => /^Changed the (.+?)(?: of| in)?$/.exec(sentence)?.[1]);
    if (sentences.length <= 3 && things.every(Boolean)) return { text: `Changed the ${listed(things)} of ${several(items, assets)}`, sort: changes[0].sort };
    return { text: `Changed several settings of ${several(items, assets)}`, sort: changes[0].sort };
  }
  const groups = both.filter(([was, item]) => was.clip.group !== item.clip.group).map(([, item]) => item);
  if (groups.length) return { text: groups.some(({ clip }) => clip.group) ? `Grouped ${groups.length} items` : `Ungrouped ${groups.length} items`, sort: 'move' };
  const trims = both.map(([was, item]) => [trimOf(was, item), was, item]).filter(([way]) => way);
  if (trims.length) {
    const items = trims.map(([, , item]) => item);
    const seen = withoutLinked(items);
    if (trims.every(([way]) => way === 'slip')) return { text: `Slipped ${several(items, assets)}`, sort: 'cut' };
    // Both sides of a cut change by the same amount when it is rolled.
    const grown = seen.map((item) => (item.end - item.start) - (old.get(item.clip.id).end - old.get(item.clip.id).start));
    if (seen.length === 2 && seen[0].row === seen[1].row && near(grown[0], -grown[1])) return { text: 'Moved a cut', sort: 'cut' };
    return { text: `${seen.length === 1 && grown[0] > 0.002 ? 'Made longer:' : 'Trimmed'} ${several(items, assets)}`, sort: 'cut' };
  }
  const moved = movedItems(before, after, old, now);
  if (!moved.length) return;
  const by = moved[0].start - old.get(moved[0].clip.id).start;
  const together = moved.length > 1 && moved.every((item) => item.row === old.get(item.clip.id).row && near(item.start - old.get(item.clip.id).start, by));
  const first = Math.min(...moved.map((item) => item.start));
  const last = [...now.values()].every((item) => moved.includes(item) || item.row !== moved.find(({ start }) => start === first).row || item.end <= first + 0.002);
  const touches = [...now.values()].some((item) => !moved.includes(item) && near(item.end, first));
  if (together && by < 0 && last && (touches || first < 0.002)) return { text: 'Closed a gap', sort: 'move' };
  return { text: `Moved ${several(moved, assets)}`, sort: 'move' };
}

function transitionEdit(before, after) {
  if (before.transitions === after.transitions) return;
  const [old, now] = [before, after].map(({ transitions }) => new Map(transitions.map((cut) => [`${cut.from} ${cut.to}`, cut])));
  const name = (cut) => transitionKinds[cut.type]?.name ? `the transition “${transitionKinds[cut.type].name}”` : 'a transition';
  const added = [...now].filter(([key]) => !old.has(key)).map(([, cut]) => cut);
  const removed = [...old].filter(([key]) => !now.has(key)).map(([, cut]) => cut);
  const changed = [...now].filter(([key, cut]) => old.has(key) && !same(old.get(key), cut)).map(([, cut]) => cut);
  const say = (verb, list) => ({ text: `${verb} ${list.length === 1 ? name(list[0]) : `${list.length} transitions`}`, sort: verb === 'Deleted' ? 'remove' : 'look' });
  return added.length ? say('Added', added) : changed.length ? say('Changed', changed) : removed.length ? say('Deleted', removed) : undefined;
}

function rowEdit(before, after) {
  if (before.tracks === after.tracks) return;
  const old = new Map(before.tracks.map((track) => [track.id, track]));
  const now = new Map(after.tracks.map((track) => [track.id, track]));
  const row = (track) => `the row “${short(track.name)}”`;
  const added = after.tracks.filter(({ id }) => !old.has(id));
  const removed = before.tracks.filter(({ id }) => !now.has(id));
  if (added.length) return { text: added.length === 1 ? `Added ${row(added[0])}` : `Added ${added.length} rows`, sort: 'add' };
  if (removed.length) return { text: removed.length === 1 ? `Deleted ${row(removed[0])}` : `Deleted ${removed.length} rows`, sort: 'remove' };
  for (const track of after.tracks) {
    const was = old.get(track.id);
    const key = [...new Set([...Object.keys(was), ...Object.keys(track)])].find((name) => name !== 'clips' && !same(was[name], track[name]) && (was[name] || track[name]));
    if (!key) continue;
    if (key === 'name') return { text: `Renamed ${row(was)} to “${short(track.name)}”`, sort: 'text' };
    const switched = { locked: ['Locked', 'Unlocked'], hidden: ['Hid', 'Showed'], muted: ['Muted', 'Unmuted'], solo: ['Listened only to', 'Listened to more than'] }[key];
    if (switched) return { text: `${switched[track[key] ? 0 : 1]} ${row(track)}`, sort: key === 'muted' || key === 'solo' ? 'sound' : 'look' };
    return ['volume', 'balance', 'tone', 'even'].includes(key) ? { text: `Changed the ${key === 'volume' ? 'volume' : 'sound'} of ${row(track)}`, sort: 'sound' } : { text: `Changed ${row(track)}`, sort: 'look' };
  }
  if (!same(before.tracks.map(({ id }) => id), after.tracks.map(({ id }) => id))) return { text: 'Moved a row', sort: 'move' };
}

function markerEdit(before, after) {
  const [old, now] = [before.markers ?? [], after.markers ?? []];
  if (same(old, now)) return;
  const what = (count) => count === 1 ? 'a marker' : `${count} markers`;
  if (now.length !== old.length) return { text: `${now.length > old.length ? 'Set' : 'Deleted'} ${what(Math.abs(now.length - old.length))}`, sort: now.length > old.length ? 'add' : 'remove' };
  return same(old.map(({ time }) => time), now.map(({ time }) => time)) ? { text: 'Changed a marker', sort: 'text' } : { text: 'Moved a marker', sort: 'move' };
}

function projectEdit(before, after, assets) {
  const differs = (key) => !same(before[key], after[key]);
  const made = (text, sort = 'project') => ({ text, sort });
  if (differs('timelines')) {
    const [had, has] = [before.timelines ?? [], after.timelines ?? []];
    const [added, gone] = [has.filter(({ id }) => !had.some((entry) => entry.id === id)), had.filter(({ id }) => !has.some((entry) => entry.id === id))];
    // The first timeline gets its entry only when there is a second one.
    if (has.length > had.length) return made(`Added the timeline “${short(added.at(-1).name)}”`, 'add');
    if (has.length < had.length) return made(gone.length === 1 ? `Deleted the timeline “${short(gone[0].name)}”` : 'Deleted a timeline', 'remove');
    const renamed = has.find(({ id, name }) => had.some((entry) => entry.id === id && entry.name !== name));
    if (renamed) return made(`Renamed a timeline to “${short(renamed.name)}”`, 'text');
    if (!same(had.map(({ id }) => id), has.map(({ id }) => id))) return made('Moved a timeline', 'move');
  }
  if (differs('compounds')) {
    const old = new Map((before.compounds ?? []).map((entry) => [entry.id, entry]));
    const changed = (after.compounds ?? []).find((entry) => old.has(entry.id) && !same(old.get(entry.id).project, entry.project));
    if (changed) return made(`Changed the inside of “${short(changed.name)}”`, 'cut');
  }
  if (differs('canvas') || differs('fps')) {
    const [a, b] = [before.canvas ?? {}, after.canvas ?? {}];
    if (a.width !== b.width || a.height !== b.height || a.mode !== b.mode) return made(b.mode === 'source' ? 'Set the canvas to the size of the first clip' : `Set the canvas to ${b.width} × ${b.height}`);
    return made(differs('canvas') ? 'Changed the background' : 'Changed the frame rate');
  }
  if (differs('captionAppearance') || differs('captionStyle') || differs('captionLayout')) return made('Changed the look of the captions', 'look');
  if (differs('captionShow')) return made('Changed how much the captions show at once', 'look');
  if (differs('captionSecond') || differs('captionLanguage')) return made('Changed the language of the captions', 'text');
  if (differs('range')) return made(after.range ? 'Marked the part to export' : 'Removed the marks for the export');
  if (differs('loudness')) return made('Changed the loudness of the export', 'sound');
  const [had, has] = [new Set(before.items), new Set(after.items)];
  const [more, less] = [after.items.filter((id) => !had.has(id)), before.items.filter((id) => !has.has(id))];
  const file = (list) => list.length === 1 && assets.get(list[0]) ? `“${short(assets.get(list[0]).name)}”` : `${list.length} files`;
  if (more.length) return made(`Imported ${file(more)}`, 'add');
  if (less.length) return made(`Took ${file(less)} out of the library`, 'remove');
  if (differs('items')) return made('Sorted the library');
  if (differs('folders')) {
    const [count, now] = [(before.folders ?? []).length, (after.folders ?? []).length];
    return made(now > count ? 'Added a folder to the library' : now < count ? 'Deleted a folder of the library' : 'Changed a folder of the library', now > count ? 'add' : now < count ? 'remove' : 'text');
  }
  if (differs('itemInfo')) {
    const ids = [...new Set([...Object.keys(before.itemInfo ?? {}), ...Object.keys(after.itemInfo ?? {})])].filter((id) => !same(before.itemInfo?.[id], after.itemInfo?.[id]));
    const changed = (key) => ids.some((id) => !same(before.itemInfo?.[id]?.[key], after.itemInfo?.[id]?.[key]));
    if (changed('folder')) return made(`Sorted ${file(ids)} into a folder`, 'move');
    if (changed('stars') || changed('color')) return made(`Marked ${file(ids)} in the library`, 'look');
    if (changed('note')) return made(`Wrote a note on ${file(ids)}`, 'text');
    return made('Marked a part of a file', 'cut');
  }
  if (differs('chapterColor')) return made('Chose the markers that become chapters');
  if (differs('name')) return made(`Renamed the project to “${short(after.name)}”`, 'text');
  if (differs('rippleOthers')) return made(`Turned “Ripple other tracks” ${after.rippleOthers ? 'on' : 'off'}`);
}

// `summary` is what the AI wrote about its own edit.
export function nameEdit(before, after, { assets = new Map(), summary } = {}) {
  if (summary) {
    const text = summary.replace(/\s+/g, ' ').replace(/[.\s]+$/, '');
    return { text: `AI: ${/^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text}`, sort: 'ai' };
  }
  // A new timeline is open at once, so everything in it looks changed.
  if ((before.timelines?.length ?? 1) !== (after.timelines?.length ?? 1)) return projectEdit(before, after, assets);
  const items = itemEdit(before, after, assets);
  const rest = () => transitionEdit(before, after) ?? markerEdit(before, after) ?? projectEdit(before, after, assets) ?? rowEdit(before, after) ?? { text: 'Changed the project', sort: 'project' };
  // A transition pulls two clips over each other, so the move of the clips is not the edit.
  if (items?.sort === 'move' || items?.sort === 'cut' && /^(Trimmed|Made longer)/.test(items.text)) {
    const compound = before.compounds !== after.compounds && projectEdit(before, after, assets);
    if (compound && compound.sort === 'cut') return compound;
    return !/^Moved|^Closed/.test(items.text) ? items : transitionEdit(before, after)?.text.startsWith('Deleted') === false ? transitionEdit(before, after) : items;
  }
  return items ?? rest();
}

const known = new WeakMap();
// The same, remembered for as long as the project before the step is.
export function editName(before, after, options) {
  const found = known.get(before);
  if (found?.after === after && found.summary === options.summary) return found.name;
  const name = nameEdit(before, after, options);
  known.set(before, { after, summary: options.summary, name });
  return name;
}
