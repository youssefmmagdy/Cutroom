// Ready-made arrangements. A text template is a few texts and drawings that belong together. A video template
// lays the user's own videos and photos on the timeline with moves, transitions, a look and text.
// Everything they add is made of normal clips, so every part can be changed afterwards.
import { normalizeCaptionAppearance } from './caption-styles.js';
import { cleanCount, usualCount } from './counting.js';
import { cleanShape } from './shape-items.js';
import { moreTemplates } from './text-templates.js';
import { moreVideoTemplates } from './template-library.js';
import { makeVideo, textsOf } from './template-maker.js';
import { addTrack, canvasSize, clipLength, mainTrackId, placePicture, roomFor, roundTime, sequence, transitionLimit, withClips } from './project-model.js';

export const text = (words, y, size, look = {}, times = {}) => {
  const { x = 50, align = 5, angle, ...rest } = look;
  return { text: words, ...times, look: { ...rest, layout: { x, y, scale: size, alignment: align, ...(angle && { angle }) } } };
};
export const drawing = (shape, x, y, scale, times = {}) => ({ shape, x, y, scale, ...times });

// `at` is when a part comes in, `until` how long before the end it leaves. Without them it is there from start to end.
// With `count` the number in its text counts to its value. A part with a `figure` is a drawn shape; with `fill` it is drawn for the
// width and height of the picture, both in short sides, and keeps its place.
export const textTemplates = Object.freeze({
  bigTitle: { name: 'Big title', group: 'Titles', length: 4, detail: 'A headline with a small line below it', parts: [
    text('YOUR TITLE', 44, 230, { style: 'classic', bold: true, animation: 'zoom', exit: 'fade' }),
    text('a short line about it', 61, 120, { style: 'plain', spacing: 0.08, animation: 'fade', exit: 'fade' }, { at: 0.35 })] },
  cinema: { name: 'Film title', group: 'Titles', length: 5, detail: 'Wide letters that fade in, like a film', parts: [
    text('THE JOURNEY', 47, 170, { style: 'plain', font: 'Georgia', spacing: 0.35, animation: 'blur', exit: 'blur' }),
    text('A FILM BY YOUR NAME', 60, 85, { style: 'plain', spacing: 0.4, animation: 'fade', exit: 'fade', opacity: 0.85 }, { at: 0.8 })] },
  stack: { name: 'Three lines', group: 'Titles', length: 4, detail: 'Three words that land one after another', parts: [
    text('THINK', 32, 210, { style: 'classic', bold: true, animation: 'left', exit: 'left' }),
    text('BIG', 50, 260, { style: 'classic', bold: true, color: '#ffd83d', animation: 'right', exit: 'right' }, { at: 0.3 }),
    text('TODAY', 69, 210, { style: 'classic', bold: true, animation: 'left', exit: 'left' }, { at: 0.6 })] },
  neonSign: { name: 'Neon sign', group: 'Titles', length: 4, detail: 'Two glowing lines that flicker on', parts: [
    text('open', 38, 150, { style: 'neonBlue', animation: 'flicker', exit: 'flicker' }),
    text('All night', 56, 220, { style: 'neon', animation: 'flicker', exit: 'flicker' }, { at: 0.4 })] },
  comicTitle: { name: 'Comic', group: 'Titles', length: 3, detail: 'Loud, tilted and bouncing', parts: [
    drawing('shine-yellow', 50, 46, 0.62),
    text('BOOM!', 47, 260, { style: 'comic', angle: -8, animation: 'bounce', exit: 'pop' }, { at: 0.1 })] },
  chapter: { name: 'Chapter', group: 'Titles', length: 3.5, detail: 'A number and the name of the part', parts: [
    text('01', 38, 300, { style: 'hollow', animation: 'slide', exit: 'fade' }),
    text('Where it begins', 60, 150, { style: 'classic', animation: 'fade', exit: 'fade' }, { at: 0.35 })] },
  nameLine: { name: 'Name and job', group: 'Names', length: 4, detail: 'Bottom left, for the person who speaks', parts: [
    text('Your Name', 73, 160, { style: 'classic', bold: true, x: 8, align: 4, animation: 'left', exit: 'left' }),
    text('what you do', 85, 115, { style: 'boxed', x: 8, align: 4, animation: 'left', exit: 'left' }, { at: 0.2 })] },
  breakingNews: { name: 'News bar', group: 'News', length: 5, detail: 'A red label over a line of text', parts: [
    text('BREAKING', 74, 120, { style: 'breaking', x: 6, align: 4, animation: 'left', exit: 'left' }),
    text('Write the news here', 87, 130, { style: 'card', x: 6, align: 4, animation: 'left', exit: 'left' }, { at: 0.25 })] },
  place: { name: 'Place', group: 'Places', length: 4, detail: 'Where this was filmed', parts: [
    text('📍', 80, 180, { style: 'plain', x: 8, align: 4, animation: 'drop', exit: 'pop' }),
    text('Name of the place', 80, 145, { style: 'classic', x: 18, align: 4, animation: 'left', exit: 'fade' }, { at: 0.25 })] },
  account: { name: 'My account', group: 'Names', length: 4, detail: 'Your account name on glass', parts: [
    text('@yourname', 84, 150, { style: 'glass', animation: 'slide', exit: 'slide' })] },
  follow: { name: 'Follow me', group: 'Social', length: 3.5, detail: 'Asks for a follow, with an arrow', parts: [
    text('Follow for more', 40, 190, { style: 'sticker', animation: 'pop', exit: 'pop' }),
    drawing('down-red', 50, 62, 0.22, { at: 0.35 })] },
  likes: { name: 'Like and share', group: 'Social', length: 3.5, detail: 'Three signs that pop in one by one', parts: [
    text('❤️', 42, 200, { style: 'plain', x: 28, animation: 'bounce', exit: 'pop' }),
    text('💬', 42, 200, { style: 'plain', x: 50, animation: 'bounce', exit: 'pop' }, { at: 0.25 }),
    text('🔁', 42, 200, { style: 'plain', x: 72, animation: 'bounce', exit: 'pop' }, { at: 0.5 }),
    text('Like, comment, share', 62, 140, { style: 'classic', animation: 'slide', exit: 'fade' }, { at: 0.7 })] },
  chat: { name: 'Chat', group: 'Chat', length: 4.5, detail: 'A question and an answer in bubbles', parts: [
    text('Did you see this?', 36, 150, { style: 'bubble', x: 8, align: 4, animation: 'pop', exit: 'fade' }),
    text('Yes! It is amazing', 56, 150, { style: 'bubble', x: 92, align: 6, box: '#2f8cff', color: '#ffffff', animation: 'pop', exit: 'fade' }, { at: 1.2 })] },
  sale: { name: 'Sale', group: 'Selling', length: 4, detail: 'A price cut that nobody misses', parts: [
    text('SALE', 34, 190, { style: 'breaking', animation: 'drop', exit: 'pop' }),
    text('-50%', 56, 320, { style: 'comic', animation: 'zoom', exit: 'pop' }, { at: 0.35 }),
    text('only this week', 77, 140, { style: 'classic', animation: 'slide', exit: 'fade' }, { at: 0.7 })] },
  price: { name: 'Old and new price', group: 'Selling', length: 4, detail: 'The old price is crossed out', parts: [
    text('$49', 40, 200, { style: 'classic', x: 32, animation: 'fade', exit: 'fade' }),
    drawing('cross-red', 32, 40, 0.2, { at: 0.6 }),
    text('$29', 46, 300, { style: 'gold', x: 66, animation: 'bounce', exit: 'pop' }, { at: 1 })] },
  counter: { name: 'Counter', group: 'Numbers', length: 4, detail: 'A number that runs up to its value', parts: [
    text('10,000', 42, 380, { style: 'gold', animation: 'pop', exit: 'pop' }, { count: true }),
    text('followers', 62, 170, { style: 'classic', animation: 'slide', exit: 'fade' }, { at: 0.3 })] },
  percent: { name: 'Percent', group: 'Numbers', length: 4, detail: 'A share that fills up, with what it means', parts: [
    text('87%', 42, 400, { style: 'classic', bold: true, color: '#ffd83d', animation: 'zoom', exit: 'fade' }, { count: true }),
    text('did not know this', 63, 160, { style: 'classic', animation: 'fade', exit: 'fade' }, { at: 0.5 })] },
  priceDrop: { name: 'Price drop', group: 'Selling', length: 4, detail: 'The price runs down to the new one', parts: [
    text('Now only', 30, 160, { style: 'classic', animation: 'slide', exit: 'fade' }),
    text('$29', 52, 400, { style: 'breaking', animation: 'drop', exit: 'pop' }, { at: 0.3, count: { from: 49, time: 1.6 } })] },
  countdown: { name: 'Countdown', group: 'Numbers', length: 5, detail: 'Five, four, three, two, one', parts: [
    text('0', 50, 400, { style: 'comic', animation: 'pop', exit: 'pop' }, { count: true })] },
  timer: { name: 'Timer', group: 'Numbers', length: 10, detail: 'A clock that runs in real seconds', parts: [
    text('0:10', 13, 190, { style: 'glass', animation: 'fade', exit: 'fade' }, { count: true })] },
  question: { name: 'Question', group: 'Questions', length: 4, detail: 'A question on a card', parts: [
    text('?', 27, 300, { style: 'block', animation: 'swing', exit: 'pop' }),
    text('Did you know this?', 56, 150, { style: 'card', animation: 'pop', exit: 'pop' }, { at: 0.3 })] },
  three: { name: 'Three points', group: 'Lists', length: 6, detail: 'A list that builds up line by line', parts: [
    text('3 things to know', 20, 160, { style: 'marker', animation: 'pop', exit: 'fade' }),
    ...['1  First point', '2  Second point', '3  Third point'].map((line, index) =>
      text(line, 42 + 16 * index, 150, { style: 'classic', x: 14, align: 4, animation: 'left', exit: 'fade' }, { at: 0.8 + index }))] },
  ticks: { name: 'Done list', group: 'Lists', length: 5.5, detail: 'Lines that get a tick', parts: ['Easy to make', 'Ready in minutes', 'Looks great'].flatMap((line, index) => [
    text(line, 30 + 20 * index, 165, { style: 'classic', x: 26, align: 4, animation: 'fade', exit: 'fade' }, { at: 0.8 * index }),
    drawing('tick-green', 16, 30 + 20 * index, 0.13, { at: 0.8 * index + 0.35 })]) },
  versus: { name: 'Before and after', group: 'Product', length: 4, detail: 'Two labels, left and right', parts: [
    text('BEFORE', 16, 170, { style: 'tag', x: 26, animation: 'down', exit: 'fade' }),
    text('AFTER', 16, 150, { style: 'sticker', x: 74, animation: 'down', exit: 'fade' }, { at: 0.4 })] },
  quote: { name: 'Quote', group: 'Quotes', length: 5, detail: 'Somebody\'s words and their name', parts: [
    text('“Make it simple,\nbut make it count.”', 45, 155, { style: 'plain', font: 'Georgia', italic: true, animation: 'words', exit: 'fade' }),
    text('— a wise person', 68, 115, { style: 'gold', animation: 'fade', exit: 'fade' }, { at: 1.2 })] },
  thanks: { name: 'Thank you', group: 'Endings', length: 4, detail: 'A warm last word', parts: [
    text('Thank you', 44, 220, { style: 'hand', animation: 'fade', exit: 'fade' }),
    text('for watching', 64, 120, { style: 'plain', spacing: 0.2, animation: 'fade', exit: 'fade' }, { at: 0.5 })] },
  next: { name: 'See you next time', group: 'Endings', length: 4, detail: 'An ending with your account name', parts: [
    text('See you next time', 42, 190, { style: 'sunset', animation: 'bounce', exit: 'pop' }),
    text('@yourname', 60, 135, { style: 'glass', animation: 'slide', exit: 'fade' }, { at: 0.5 })] },
  ...moreTemplates
});

// `beats` counts beats for each clip, over and over. `moves` are slow zooms: in, out or still.
// `cuts` are the transitions between clips; `least` is how many clips it takes to look right.
export const videoTemplates = Object.freeze({
  quick: { name: 'Quick cuts', group: 'Fast', detail: 'A new clip every second', pace: 'upbeat', beats: [2], moves: ['in', 'out'], cuts: [], least: 8, filter: ['vivid', 0.7], open: 'bigTitle' },
  punchy: { name: 'Punch in', group: 'Fast', detail: 'Zooms from clip to clip', pace: 'upbeat', beats: [4, 2, 2], moves: ['in'], cuts: ['pullIn'], cut: 0.35, least: 6, filter: ['punch', 0.6], open: 'stack' },
  whips: { name: 'Whip round', group: 'Fast', detail: 'The camera swings into every next clip', pace: 'upbeat', beats: [4], moves: ['still'], cuts: ['whip', 'whipUp'], cut: 0.35, least: 5, filter: ['bright', 0.8], open: 'comicTitle' },
  glitchy: { name: 'Glitch', group: 'Fast', detail: 'Broken colors between clips', pace: 'upbeat', beats: [2, 2, 4], moves: ['in', 'still'], cuts: ['glitchOver', 'splitOver'], cut: 0.3, least: 6, filter: ['neon', 0.6], open: 'neonSign' },
  flashes: { name: 'Flashes', group: 'Fast', detail: 'White flashes between clips', pace: 'upbeat', beats: [4, 4, 2, 2], moves: ['out'], cuts: ['white'], cut: 0.3, least: 6, filter: ['fresh', 0.8] },
  memories: { name: 'Memories', group: 'Calm', detail: 'Photos that melt into each other', pace: 'calm', beats: [5], moves: ['in', 'out'], cuts: ['dissolve'], cut: 0.9, least: 4, filter: ['honey', 0.6], close: 'thanks' },
  travel: { name: 'Travel', group: 'Calm', detail: 'Places, sliding by, with a film title', pace: 'calm', beats: [4], moves: ['in', 'still'], cuts: ['slide', 'slideUp'], cut: 0.5, least: 5, filter: ['sky', 0.7], open: 'cinema' },
  story: { name: 'Film', group: 'Calm', detail: 'Slow pictures, film colors and black in between', pace: 'reflective', beats: [5], moves: ['in'], cuts: ['black', 'dissolve'], cut: 0.8, least: 4, filter: ['cinema', 0.8], effect: ['bars', 1], open: 'cinema', close: 'thanks' },
  album: { name: 'Album', group: 'Calm', detail: 'Pages that turn from photo to photo', pace: 'calm', beats: [4], moves: ['still', 'in'], cuts: ['heart', 'circle'], cut: 0.7, least: 4, filter: ['pastel', 0.6], open: 'bigTitle' },
  oldTape: { name: 'Old tape', group: 'Calm', detail: 'Like a video from the eighties', pace: 'reflective', beats: [4], moves: ['still'], cuts: ['white', 'glitchOver'], cut: 0.4, least: 4, filter: ['eighties', 0.8], effect: ['camcorder', 1] },
  product: { name: 'Product', group: 'Selling', detail: 'Your product, its price and a follow', pace: 'upbeat', beats: [4], moves: ['in', 'out'], cuts: ['pullOut', 'blurOver'], cut: 0.4, least: 4, filter: ['clean', 0.8], open: 'sale', close: 'follow' },
  tips: { name: 'Tips', group: 'Selling', detail: 'Three points over your clips', pace: 'calm', beats: [5], moves: ['in'], cuts: ['blurOver'], cut: 0.4, least: 3, filter: ['bright', 0.6], open: 'three', close: 'next' },
  ...moreVideoTemplates
});

// Seconds between two beats.
const beatLength = Object.freeze({ upbeat: 60 / 117, calm: 60 / 84, reflective: 60 / 72 });
const newId = () => globalThis.crypto.randomUUID();

// Puts one more clip on a track of this kind where it has room, or on a new one.
// On the first row of its kind with room, or on a new one.
export function put(next, kind, clip, below) {
  const from = below ? next.tracks.findIndex(({ id }) => id === below) + 1 : 0;
  let track = next.tracks.find((lane, index) => index >= from && lane.kind === kind && lane.id !== mainTrackId && !lane.locked && !lane.hidden && roomFor(lane.clips, clip));
  if (!track) ({ next, track } = addTrack(next, kind, below ? from : undefined));
  return { next: withClips(next, track.id, [...track.clips, clip]), track: track.id };
}

// The drawings of every text in a video template.
export const shapesInVideo = (id) => [...new Set(textsOf(videoTemplates[id] ?? {}).flatMap(shapesIn))];
export const shapesIn = (id) => [...new Set((textTemplates[id]?.parts ?? []).flatMap(({ shape }) => shape ?? []))];

// Adds a text template at `start`: one of the list above, or a list of parts of its own. `shapeAsset(key)` gives the picture of a
// drawing. The first part of the list lies on top.
export function addTextTemplate(project, id, start, shapeAsset, assets, length = (textTemplates[id] ?? id).length) {
  const { parts, length: usual } = textTemplates[id] ?? id;
  // The sizes fit a wide picture. Sizes go by the shorter side, so on a tall one the same text would be too wide.
  const [width, height] = canvasSize(project, new Map(assets));
  const size = Math.min(1, Math.max(0.6, width / height / 1.6));
  // Smaller letters on a taller picture: the lines move together around their middle.
  const heights = parts.map((part) => part.y ?? part.look.layout.y);
  const middle = (Math.min(...heights) + Math.max(...heights)) / 2;
  const row = (y) => middle + (y - middle) * Math.min(1, 1.1 * size * Math.min(1, width / height));
  let next = project;
  const ids = [];
  const items = new Set(project.items);
  const rows = {};
  for (const { text: words, shape, look, x, y, scale, at = 0, until = 0, count, figure, fill } of parts) {
    const pace = Math.min(1, length / usual);
    const from = roundTime(start + at * pace);
    const times = { id: newId(), start: from, in: 0, out: roundTime(start + length - until * pace - from) };
    let kind = 'title';
    let clip = { ...times, text: words, preset: 'hook', ...(look && { appearance: normalizeCaptionAppearance({ ...look, layout: { ...look.layout, y: row(look.layout.y), scale: look.layout.scale * size } }) }) };
    if (fill) clip.appearance.layout = { ...look.layout };
    if (figure) clip.shape = cleanShape(fill ? figure(width / Math.min(width, height), height / Math.min(width, height)) : figure);
    if (count) clip.count = count === true ? usualCount(words, clip.out) : cleanCount(count);
    if (shape) {
      const asset = shapeAsset(shape);
      if (!asset) continue;
      items.add(asset.id);
      kind = 'video';
      clip = { ...times, assetId: asset.id, volume: 1, muted: false, transform: { x: roundTime(x / 100 - 0.5), y: roundTime(row(y) / 100 - 0.5), scale: roundTime(scale * size), tall: 1, angle: 0, opacity: 1, fit: 'fit', left: 0, top: 0, right: 0, bottom: 0, flipX: false, flipY: false },
        motionIn: { kind: 'pop', duration: 0.35 }, motionOut: { kind: 'fade', duration: 0.2 } };
    }
    // Every part goes on a row below the part before it, also where rows are free already.
    ({ next, track: rows[kind] } = put(next, kind, clip, kind === 'title' ? rows.title : undefined));
    ids.push(clip.id);
  }
  return { project: { ...next, items: [...items] }, ids };
}

// Builds a whole video out of `media`, after whatever is on the main track already.
export function addVideoTemplate(project, id, { media, assets, shapeAsset }) {
  const template = videoTemplates[id];
  const beat = beatLength[template.pace];
  const count = Math.min(60, Math.max(media.length, template.least));
  const main = project.tracks.find((track) => track.id === mainTrackId);
  const before = sequence(main.clips).at(-1)?.end ?? 0;
  const canvas = canvasSize(before ? project : withClips(project, mainTrackId, [{ id: 'first', assetId: media[0].id, in: 0, out: 1 }]), new Map([...assets, ...media.map((asset) => [asset.id, asset])]));
  if (template.loop) return makeVideo(project, template, { media, assets, shapeAsset, beat, canvas, before, help: { put, text, addTextTemplate, textTemplates } });
  const uses = (index) => Math.ceil((count - index) / media.length);
  const clips = Array.from({ length: count }, (_, index) => {
    const asset = media[index % media.length];
    const still = asset.kind === 'image';
    const wanted = template.beats[index % template.beats.length] * beat;
    const have = still ? Infinity : asset.duration;
    // A video shorter than its place on the beat is slowed down a little to fill it.
    const speed = have < wanted ? Math.max(0.5, Math.floor(have / wanted * 1000) / 1000) : 1;
    const length = Math.min(wanted * speed, have);
    const round = Math.floor(index / media.length);
    const from = still ? 0 : roundTime((have - length) * (round + 0.5) / uses(index % media.length));
    const transform = placePicture('full', asset, ...canvas);
    // A cropped picture is a hair larger than the canvas, so rounding never leaves a line at its edge.
    if (['left', 'right', 'top', 'bottom'].some((edge) => transform[edge])) transform.scale = roundTime(transform.scale * 1.006);
    const move = template.moves[index % template.moves.length];
    const clip = { id: newId(), assetId: asset.id, ...(asset.moving && { moving: {} }), in: from, out: roundTime(from + length), volume: 1, muted: Boolean(asset.hasAudio), ...(speed !== 1 && { speed }), transform };
    if (move === 'still') return clip;
    const [first, last] = (move === 'in' ? [1, 1.12] : [1.12, 1]).map((zoom) => roundTime(transform.scale * zoom));
    return { ...clip, keys: { scale: [{ time: clip.in, value: first }, { time: clip.out, value: last }] } };
  });
  let next = withClips(project, mainTrackId, [...main.clips, ...clips]);
  next = { ...next, items: [...new Set([...project.items, ...media.map((asset) => asset.id)])] };
  const known = new Map([...assets, ...media.map((asset) => [asset.id, asset])]);
  const entries = sequence(next.tracks.find((track) => track.id === mainTrackId).clips).slice(main.clips.length);
  if (template.cuts.length) next.transitions = [...(project.transitions ?? []), ...entries.slice(1).flatMap((right, index) => {
    const left = entries[index];
    const kind = template.cuts[index % template.cuts.length];
    const duration = Math.min(template.cut, transitionLimit(left, right, kind, known));
    return duration >= 0.08 ? [{ from: left.clip.id, to: right.clip.id, kind, duration, sound: true }] : [];
  })];
  const end = entries.at(-1).end;
  const layer = (kind, [preset, intensity]) => { ({ next } = put(next, kind, { id: newId(), start: roundTime(before), in: 0, out: roundTime(end - before), preset, intensity })); };
  if (template.filter) layer('filter', template.filter);
  if (template.effect) layer('effect', template.effect);
  const part = (name, start, length) => { ({ project: next } = addTextTemplate(next, name, start, shapeAsset, known, length)); };
  const room = end - before;
  if (template.open) part(template.open, before, Math.min(textTemplates[template.open].length, template.close ? room / 2 : room));
  if (template.close) { const length = Math.min(textTemplates[template.close].length, room / 2); part(template.close, end - length, length); }
  return { project: next, start: before, end, ids: clips.map((clip) => clip.id), length: clipLength(clips[0]) };
}
