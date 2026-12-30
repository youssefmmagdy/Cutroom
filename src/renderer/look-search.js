// Finds looks for the AI by kind and words. The lists have hundreds of items, too many for a guide that is read every time.
import { backgrounds } from './background-library.js';
import { captionLooks } from './caption-looks.js';
import { captionAnimations, captionExits, captionLoops, captionStyles } from './caption-styles.js';
import { layouts } from './layout-library.js';
import { moves } from './moves.js';
import { clipLoops, clipMotions, effectPresets, filterPresets, transitionKinds } from './preset-library.js';
import { shapeGroups, shapeNames } from './shape-library.js';
import { librarySounds, soundGroups } from './sound-library.js';
import { stickerGroups } from './sticker-library.js';
import { textTemplates, videoTemplates } from './templates.js';
import { voiceChoices } from './voice-effects.js';

const quoted = (texts) => texts?.length ? `. Texts: ${texts.map((words) => `"${words.replaceAll('\n', ' / ')}"`).join(', ')}` : '';
const plain = (table) => Object.fromEntries(Object.entries(table).map(([id, value]) => [id, { name: Array.isArray(value) ? value[0] : value.label ?? value.name ?? value }]));
const withTexts = (table, textsOf) => Object.fromEntries(Object.entries(table).map(([id, item]) => [id, { ...item, more: quoted(textsOf(item)) }]));
const shapeWords = { wide: ', for a wide video', upright: ', for an upright video', long: ', not for a square video' };
const lists = {
  transitions: transitionKinds, effects: effectPresets, filters: filterPresets, backgrounds,
  clip_animations: plain(clipMotions), clip_repeats: plain(clipLoops),
  text_styles: plain(captionStyles), text_animations: plain(captionAnimations), text_exits: plain(captionExits), text_repeats: plain(captionLoops), caption_looks: captionLooks,
  text_templates: withTexts(textTemplates, ({ parts }) => parts.filter(({ text }) => text).map(({ text }) => text)),
  moves: withTexts(moves, ({ texts }) => texts), video_templates: videoTemplates,
  stickers: Object.fromEntries(stickerGroups.filter(({ kind }) => kind === 'Moving' || kind === 'Words').flatMap(({ name: group, items }) => items.map(({ id, name, text }) => [id, { name, group, detail: text }]))),
  drawn_stickers: Object.fromEntries(shapeGroups.flatMap(({ name: group, marks }) => marks.map((mark) => [mark, { name: shapeNames[mark], group, more: `, asset shape-${mark}-red or another color` }]))),
  sounds: Object.fromEntries(librarySounds.map(([id, { name, detail, group, level }]) => [id, { name, detail, group: soundGroups[group], more: ` (starts at volume ${level})` }])),
  voice_effects: Object.fromEntries(voiceChoices.map(([id, name, group]) => [id, { name, group }])),
  layouts: Object.fromEntries(Object.entries(layouts).map(([id, item]) => [id, { ...item, more: `. ${item.count} pictures${shapeWords[item.fits] ?? ''}` }]))
};
export const lookKinds = Object.freeze(Object.keys(lists));
const wordsOf = (value) => String(value ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const describe = ({ name, detail, more = '' }) => `${name}${detail ? `: ${detail}` : ''}${more}`;

// "rainy" finds "rain" and "sun" finds "sunset", but "a" does not find everything.
const like = (wanted, word) => word === wanted ? 1 : word.length > 3 && wanted.startsWith(word) || wanted.length > 2 && word.startsWith(wanted) ? 0.7 : 0;
function matchOf(id, { name, group, detail }, wanted) {
  const places = [[4, wordsOf(name)], [3, wordsOf(id)], [2, wordsOf(group)], [2, wordsOf(detail)]];
  return wanted.reduce((sum, word) => sum + Math.max(...places.map(([weight, words]) => weight * Math.max(0, ...words.map((one) => like(word, one))))), 0);
}

export function findLooks({ kind, words, group, limit = 24 } = {}) {
  if (kind !== undefined && !Object.hasOwn(lists, kind)) throw new Error(`kind must be one of ${lookKinds.join(', ')}.`);
  const most = Math.max(1, Math.min(60, Math.round(limit) || 24));
  const wanted = wordsOf(words).filter((word) => word.length > 1);
  const kinds = kind ? [kind] : lookKinds;
  if (!wanted.length && !group) return { groups: Object.fromEntries(kinds.map((name) => [name, groupsOf(name)])), next: 'Search with words, or name a group.' };
  const inGroup = kinds.flatMap((name) => Object.entries(lists[name]).filter(([, item]) => !group || item.group?.toLowerCase() === group.toLowerCase()).map(([id, item]) => ({ name, id, item })));
  if (!inGroup.length) throw new Error(`There is no group "${group}"${kind ? ` in ${kind}. It has: ${Object.keys(groupsOf(kind)).join(', ')}` : ''}.`);
  const found = inGroup.map((entry) => ({ ...entry, match: matchOf(entry.id, entry.item, wanted) })).filter(({ match }) => !wanted.length || match > 0).sort((a, b) => b.match - a.match);
  const looks = {};
  for (const { name, id, item } of found.slice(0, most)) (looks[name] ??= {})[id] = `${describe(item)}${item.group && !group ? ` (${item.group})` : ''}`;
  return { found: found.length, looks, ...(found.length > most && { next: `These are the best ${most}. Use more exact words or a kind for others.` }),
    ...(!found.length && { next: 'Try other words, such as a color, a mood or a thing, or call it with only a kind to see its groups.' }) };
}

function groupsOf(kind) {
  const groups = {};
  for (const { group = 'All' } of Object.values(lists[kind])) groups[group] = (groups[group] ?? 0) + 1;
  return groups;
}

// What the guide says about a list: everything in a short one, the groups with three examples each of a long one.
export function shortList(kind) {
  const items = Object.entries(lists[kind]);
  if (items.length <= 40) return Object.fromEntries(items.map(([id, item]) => [id, describe(item)]));
  const groups = {};
  for (const [id, { group = 'All' }] of items) (groups[group] ??= []).push(id);
  return { [`${items.length} in groups; find_looks shows them`]: Object.fromEntries(Object.entries(groups).map(([name, ids]) => [name, ids.length > 3 ? `${ids.slice(0, 3).join(', ')} … ${ids.length}` : ids.join(', ')])) };
}

// Only the ids by group, where an id says enough.
export function idList(kind) {
  const groups = {};
  for (const [id, { group = 'All' }] of Object.entries(lists[kind])) (groups[group] ??= []).push(id);
  return Object.fromEntries(Object.entries(groups).map(([name, ids]) => [name, ids.join(', ')]));
}

// The words for a wrong id: the closest ones and where to look, not a list of hundreds.
export function unknownLook(kind, id) {
  const all = Object.keys(lists[kind]);
  if (all.length <= 40) return `Use ${all.join(', ')}.`;
  const wanted = wordsOf(id);
  const close = Object.entries(lists[kind]).map(([key, item]) => [key, matchOf(key, item, wanted)]).filter(([, match]) => match).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([key]) => key);
  return `${close.length ? `Close to it: ${close.join(', ')}. ` : ''}find_looks with kind "${kind}" finds others.`;
}
