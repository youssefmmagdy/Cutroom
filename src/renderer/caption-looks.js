// Ready-made looks for all captions: letters, colors, movement and how much is shown at once, in one click.
import { defaultCaptionLayout, normalizeCaptionAppearance, projectCaptionAppearance } from './caption-styles.js';
import { inRhythm, rhythmOf } from './caption-rhythm.js';
import { captionTemplates, templateGroups } from './caption-templates.js';
import { findKeyWords } from './words.js';

// A caption is short, so its words are there quickly.
const quick = (by, time, overlap, order) => ({ by, time, overlap, ...(order && { order }) });
const firstLooks = {
  punch: { group: 'Popular', name: 'Punch', detail: 'Two or three big words, the spoken one in yellow', rhythm: 'few', sample: 'STOP doing THIS',
    look: { style: 'reel', accent: null, letters: 'upper', animation: 'pop', highlight: true, highlightColor: '#ffe03d', layout: { scale: 118 } }, tall: 1.3 },
  box: { group: 'Popular', name: 'Word box', detail: 'A colored box jumps from word to word', rhythm: 'short', sample: 'Follow every word',
    look: { style: 'reel', accent: null, animation: 'none', highlight: true, highlightKind: 'box', highlightColor: '#7c4dff', layout: { scale: 96 } } },
  grow: { group: 'Popular', name: 'Bounce', detail: 'The spoken word gets bigger', rhythm: 'short', sample: 'Feel the beat now',
    look: { style: 'sweet', outline: '#15171a', stroke: 0.09, animation: 'pop', highlight: true, highlightKind: 'grow', highlightColor: '#5dff9b', layout: { scale: 96 } } },
  karaoke: { group: 'Word by word', name: 'Karaoke', detail: 'The line fills with color while it is said', rhythm: 'short', sample: 'Sing it with me',
    look: { style: 'plain', stroke: 0.06, animation: 'fade', highlight: true, highlightKind: 'karaoke', highlightColor: '#2de2ff', layout: { scale: 96 } } },
  one: { group: 'Popular', name: 'One word', detail: 'Every word alone and huge', rhythm: 'one', sample: 'WOW',
    look: { style: 'reel', accent: null, letters: 'upper', animation: 'pop', layout: { scale: 190 } }, tall: 1.2 },
  typed: { group: 'Boxes', name: 'Typed', detail: 'Words appear as they are said', rhythm: 'short', sample: 'It starts with you',
    look: { style: 'card', animation: 'words', layout: { scale: 88 } } },
  marker: { group: 'Boxes', name: 'Marker', detail: 'Dark letters on yellow, the spoken word in red', rhythm: 'short', sample: 'Remember this part',
    look: { style: 'marker', animation: 'pop', highlight: true, highlightColor: '#e0182d', layout: { scale: 96 } } },
  neon: { group: 'Glow', name: 'Neon', detail: 'Glowing letters for the night', rhythm: 'few', sample: 'Tonight only',
    look: { style: 'neonBlue', animation: 'flicker', highlight: true, highlightColor: '#ff5ce1', layout: { scale: 110 } }, tall: 1.25 },
  film: { group: 'Film', name: 'Film', detail: 'Quiet lines at the bottom', rhythm: 'lines', low: true, sample: 'I was never here.',
    look: { style: 'minimal', color: '#ffffff', animation: 'fade', layout: { scale: 100 } } },
  clear: { group: 'Classic', name: 'Easy to read', detail: 'Whole lines on a dark bar', rhythm: 'lines', low: true, sample: 'Whole lines, large',
    look: { style: 'boxed', animation: 'none', layout: { scale: 104 } } },
  slam: { group: 'Popular', name: 'Slam', detail: 'Every word is stamped on the picture', rhythm: 'few', sample: 'READY set GO',
    look: { style: 'hardShadow', letters: 'upper', animation: 'stampWords', inParts: quick('word', 0.4, 0.3), layout: { scale: 116 } }, tall: 1.25 },
  bang: { group: 'Comic', name: 'Comic', detail: 'Drawn letters that hit the picture', rhythm: 'few', sample: 'BOOM right here',
    look: { style: 'bang', animation: 'stamp', inParts: { time: 0.3 }, layout: { scale: 112 } }, tall: 1.25 },
  sport: { group: 'Popular', name: 'Sport', detail: 'Fast slanted letters that skid in', rhythm: 'few', sample: 'FASTER than ever',
    look: { style: 'sport', letters: 'upper', animation: 'skid', inParts: { time: 0.4 }, layout: { scale: 116 } }, tall: 1.25 },
  glitch: { group: 'Retro', name: 'Glitch', detail: 'Broken picture, then clear words', rhythm: 'few', sample: 'ERROR not found',
    look: { style: 'glitch', letters: 'upper', animation: 'glitchIn', inParts: { time: 0.35 }, layout: { scale: 110 } }, tall: 1.25 },
  goldWord: { group: 'Elegant', name: 'Gold word', detail: 'One golden word at a time', rhythm: 'one', sample: 'GOLD',
    look: { style: 'goldBlock', letters: 'upper', animation: 'frontLetters', inParts: quick('letter', 0.3, 0.8), layout: { scale: 175 } }, tall: 1.2 },
  toyWord: { group: 'Colorful', name: 'Toy word', detail: 'One thick word, its letters pop up', rhythm: 'one', sample: 'POP',
    look: { style: 'toy', color: '#ff5ca8', letters: 'upper', animation: 'popcorn', inParts: quick('letter', 0.35, 0.7, 'mixed'), layout: { scale: 175 } }, tall: 1.2 },
  cutOut: { group: 'Popular', name: 'Sticker', detail: 'Letters with a thick white edge', rhythm: 'few', sample: 'Try THIS one',
    look: { style: 'cutOut', animation: 'jelly', inParts: { time: 0.4 }, layout: { scale: 112 } }, tall: 1.25 },
  wordCard: { group: 'Word by word', name: 'Card with marker', detail: 'A white card, the spoken word on yellow', rhythm: 'short', sample: 'Read it with me',
    look: { style: 'card', animation: 'none', highlight: true, highlightKind: 'box', highlightColor: '#ffd84d', layout: { scale: 90 } } },
  karaokeBar: { group: 'Word by word', name: 'Karaoke bar', detail: 'The line fills up on a dark bar', rhythm: 'lines', low: true, sample: 'Sing along with us',
    look: { style: 'darkGlass', animation: 'fade', highlight: true, highlightKind: 'karaoke', highlightColor: '#ff5ca8', layout: { scale: 96 } } },
  comicGrow: { group: 'Comic', name: 'Comic beat', detail: 'Comic letters, the spoken word grows', rhythm: 'short', sample: 'Jump to the beat',
    look: { style: 'comic', animation: 'grow', highlight: true, highlightKind: 'grow', highlightColor: '#ffe03d', layout: { scale: 98 } } },
  lightUp: { group: 'Word by word', name: 'Lights up', detail: 'Pale words turn bright one after another', rhythm: 'short', sample: 'One word lights up',
    look: { style: 'floating', animation: 'dimWords', inParts: quick('word', 0.9, 0.3), layout: { scale: 104 } } },
  rising: { group: 'Word by word', name: 'Rising words', detail: 'Words come up from behind a line', rhythm: 'short', sample: 'Up from the line',
    look: { style: 'classic', animation: 'slotWords', inParts: quick('word', 0.45, 0.6), highlight: true, highlightColor: '#7dff5c', layout: { scale: 100 } } },
  greenBox: { group: 'Word by word', name: 'Green box', detail: 'Thin line letters, a green box on the spoken word', rhythm: 'few', sample: 'Watch the box',
    look: { style: 'doubleLine', animation: 'pop', highlight: true, highlightKind: 'box', highlightColor: '#12b76a', layout: { scale: 106 } }, tall: 1.2 },
  thin: { group: 'Classic', name: 'Thin', detail: 'Light letters that come into focus', rhythm: 'lines', low: true, sample: 'Quiet and slow',
    look: { style: 'thin', animation: 'focusLetters', inParts: quick('letter', 0.6, 0.85, 'mixed'), layout: { scale: 100 } } },
  story: { group: 'Elegant', name: 'Story', detail: 'Book letters for stories', rhythm: 'lines', low: true, sample: 'Once upon a time',
    look: { style: 'serif', animation: 'fade', inParts: quick('word', 0.7, 0.6), layout: { scale: 100 } } },
  magazine: { group: 'Elegant', name: 'Magazine', detail: 'Elegant letters that rise line by line', rhythm: 'lines', low: true, sample: 'The new season',
    look: { style: 'elegant', animation: 'slotLines', inParts: quick('line', 0.5, 0.5), layout: { scale: 104 } } },
  cinema: { group: 'Film', name: 'Cinema yellow', detail: 'Yellow lines as in an old film', rhythm: 'lines', low: true, sample: 'We meet again.',
    look: { style: 'subtitle', animation: 'none', layout: { scale: 100 } } },
  glass: { group: 'Classic', name: 'Glass', detail: 'Lines on a plate of glass', rhythm: 'lines', low: true, sample: 'Soft and clear',
    look: { style: 'glass', animation: 'rise', layout: { scale: 92 } } },
  sideLine: { group: 'Classic', name: 'Side line', detail: 'A colored line beside the words', rhythm: 'lines', low: true, sample: 'Facts, not noise',
    look: { style: 'plain', stroke: 0, animation: 'wipeRight', inParts: { time: 0.4 }, bubble: { shape: 'sideBar' }, layout: { scale: 88 } } },
  note: { group: 'Handwriting', name: 'Sticky note', detail: 'Handwriting on yellow paper', rhythm: 'short', sample: 'Do not forget this',
    look: { style: 'stickyNote', animation: 'unroll', inParts: { time: 0.35 }, layout: { scale: 92 } } },
  chat: { group: 'Boxes', name: 'Chat', detail: 'Every caption is a message', rhythm: 'short', sample: 'Are you coming?',
    look: { style: 'plain', color: '#ffffff', stroke: 0, animation: 'grow', bubble: { shape: 'messageOut' }, layout: { scale: 84 } } },
  news: { group: 'News', name: 'News', detail: 'The strip of a news program', rhythm: 'lines', low: true, sample: 'Report from the city',
    look: { style: 'newsStrip', animation: 'wipeRight', inParts: { time: 0.4 }, layout: { scale: 92 } } },
  terminal: { group: 'Retro', name: 'Terminal', detail: 'Typed on a computer from long ago', rhythm: 'lines', low: true, sample: 'run cutroom.exe',
    look: { style: 'terminal', animation: 'typeBlock', inParts: { time: 0.7 }, layout: { scale: 88 } } },
  tornPaper: { group: 'Boxes', name: 'Torn paper', detail: 'Dark letters on a piece of paper', rhythm: 'few', sample: 'Cut and paste',
    look: { style: 'plain', color: '#17131f', stroke: 0, animation: 'stamp', inParts: { time: 0.35 }, bubble: { shape: 'tornPaper' }, layout: { scale: 96 } }, tall: 1.2 },
  window: { group: 'Boxes', name: 'Window', detail: 'A small window opens for every line', rhythm: 'short', sample: 'Open a new tab',
    look: { style: 'plain', color: '#17131f', stroke: 0, animation: 'grow', bubble: { shape: 'windowBox' }, layout: { scale: 80 } } },
  speech: { group: 'Comic', name: 'Speech bubble', detail: 'A comic bubble with a tail', rhythm: 'short', sample: 'Did you know that?',
    look: { style: 'comicBox', box: undefined, animation: 'springWords', inParts: quick('word', 0.5, 0.7), color: '#17131f', stroke: 0, bubble: { shape: 'comicSpeech' }, layout: { scale: 84 } } },
  brush: { group: 'Boxes', name: 'Brush', detail: 'White letters on a stroke of paint', rhythm: 'few', sample: 'Fresh paint HERE',
    look: { style: 'plain', color: '#ffffff', stroke: 0, animation: 'wipeRight', inParts: { time: 0.35 }, bubble: { shape: 'brush' }, layout: { scale: 98 } }, tall: 1.2 },
  jelly: { group: 'Colorful', name: 'Jelly', detail: 'Soft shining letters that wobble', rhythm: 'few', sample: 'So so sweet',
    look: { style: 'jelly', animation: 'rubber', inParts: quick('letter', 0.5, 0.8), layout: { scale: 116 } }, tall: 1.25 },
  crayon: { group: 'Handwriting', name: 'Crayon', detail: 'Children’s letters that swing in', rhythm: 'short', sample: 'Look what I made',
    look: { style: 'crayon', animation: 'swayWords', inParts: quick('word', 0.6, 0.65), layout: { scale: 108 } } },
  rainbow: { group: 'Colorful', name: 'Rainbow wave', detail: 'Many colors in a wave', rhythm: 'few', sample: 'All the colors',
    look: { style: 'rainbow', animation: 'wave', inParts: quick('letter', 0.5, 0.82), layout: { scale: 112 } }, tall: 1.25 },
  arcade: { group: 'Retro', name: 'Arcade', detail: 'Letters of an old video game', rhythm: 'few', sample: 'LEVEL 2 up',
    look: { style: 'arcade', animation: 'scramble', inParts: { time: 0.4 }, layout: { scale: 104 } }, tall: 1.2 },
  dots: { group: 'Colorful', name: 'Dots', detail: 'Dotted letters that dance', rhythm: 'few', sample: 'Dance with me',
    look: { style: 'polka', animation: 'pop', loop: { kind: 'dance', duration: 0.9 }, layout: { scale: 112 } }, tall: 1.25 },
  tube: { group: 'Glow', name: 'Neon tube', detail: 'A tube that flickers when it goes on', rhythm: 'few', sample: 'Open all night',
    look: { style: 'tube', animation: 'neonOn', inParts: quick('letter', 0.5, 0.55, 'mixed'), layout: { scale: 112 } }, tall: 1.25 },
  electric: { group: 'Glow', name: 'Electric', detail: 'Words under power', rhythm: 'few', sample: 'High voltage NOW',
    look: { style: 'electric', animation: 'signal', inParts: quick('word', 0.45, 0.7, 'mixed'), layout: { scale: 112 } }, tall: 1.25 },
  burning: { group: 'Glow', name: 'Burning', detail: 'Letters on fire', rhythm: 'few', sample: 'Too HOT today',
    look: { style: 'burning', animation: 'bubbles', inParts: quick('letter', 0.5, 0.85), layout: { scale: 112 } }, tall: 1.25 },
  glowBox: { group: 'Glow', name: 'Glowing box', detail: 'A dark box with a shining edge', rhythm: 'short', sample: 'Night drive mix',
    look: { style: 'plain', color: '#ffffff', stroke: 0, animation: 'openMiddle', inParts: { time: 0.4 }, highlight: true, highlightColor: '#2de2ff', bubble: { shape: 'glowBox' }, layout: { scale: 88 } } },
  naskh: { group: 'Arabic', name: 'Naskh', detail: 'Book letters for Arabic, whole lines', rhythm: 'lines', low: true, sample: 'كان يا ما كان',
    look: { style: 'naskh', animation: 'fade', inParts: quick('word', 0.6, 0.6), layout: { scale: 108 } } },
  kufi: { group: 'Arabic', name: 'Kufi', detail: 'Strong Arabic letters, a box on the spoken word', rhythm: 'few', sample: 'شوفوا الفرق',
    look: { style: 'kufi', animation: 'slotWords', inParts: quick('word', 0.35, 0.6), highlight: true, highlightKind: 'box', highlightColor: '#0fa36b', layout: { scale: 112 } }, tall: 1.25 },
  eid: { group: 'Arabic', name: 'Ramadan and Eid', detail: 'White and green letters, a light passes over them', rhythm: 'few', sample: 'كل عام وأنتم بخير',
    look: { style: 'eid', animation: 'lightPass', inParts: quick('letter', 0.6, 0.8), layout: { scale: 108 } }, tall: 1.2 }
};
// All of them in the order of their groups, the ones from the beginning first.
const every = Object.entries({ ...firstLooks, ...captionTemplates });
export const captionLooks = Object.freeze(Object.fromEntries(templateGroups.flatMap((group) => every.filter(([, look]) => look.group === group))));
export { templateGroups };

// Where captions belong: above the buttons of the apps in a tall video, near the lower edge in a wide one. Whole lines grow upwards.
const placeOf = ({ low }, aspect) => aspect < 0.9 ? low ? { x: 50, y: 82, alignment: 2 } : { x: 50, y: 70, alignment: 5 } : { x: 50, y: low ? 93 : 88, alignment: 2 };

// Tall videos are watched on small screens, so their letters are larger there.
const sizeOf = ({ look, tall = 1.12 }, aspect) => Math.round(look.layout.scale * (aspect < 0.9 ? tall : 1));

const places = (aspect) => [true, false].map((low) => placeOf({ low }, aspect));
// The one in the middle is where earlier versions put whole lines.
const usualPlaces = [defaultCaptionLayout, { x: 50, y: 78, alignment: 5 }, ...places(0.5), ...places(2)];
const stands = (layout) => ({ x, y, alignment }) => layout.x === x && layout.y === y && layout.alignment === alignment;

// Where captions go when a video gets another shape. Those that somebody moved keep their place.
export const usualPlace = (layout, aspect) => usualPlaces.some(stands(layout)) ? { ...layout, ...placeOf({}, aspect) } : layout;

// The look as it is used in a video of this shape. Captions that somebody moved keep their place, key words stay chosen, and the
// second language stays where it is unless the look has an own idea for it.
export function captionLook(id, aspect, now = {}) {
  const wanted = captionLooks[id];
  const { layout = defaultCaptionLayout, keywords, second } = now;
  const usual = usualPlaces.some(stands(layout));
  return normalizeCaptionAppearance({ ...wanted.look, keywords, second: wanted.look.second ?? (second && { place: second.place, size: second.size }), layout: { ...(wanted.look.layout.angle && { angle: wanted.look.layout.angle }), ...(usual ? placeOf(wanted, aspect) : { x: layout.x, y: layout.y, alignment: layout.alignment }), scale: sizeOf(wanted, aspect) } });
}

const wear = (project, appearance, rhythm, duration) => ({ ...project, captions: inRhythm(project.captions.map(({ appearance: own, ...cue }) => cue), rhythm, duration, project.captionShow),
  captionAppearance: appearance, captionStyle: appearance.style, captionLayout: appearance.layout });

// A look that somebody saved. It goes to the usual place of this video unless it was made for another one.
export const ownLook = (appearance, aspect, now = {}) => normalizeCaptionAppearance({ ...appearance, keywords: now.keywords, layout: usualPlace(appearance.layout, aspect) });
export const applyOwnLook = (project, { appearance, rhythm }, { aspect, duration }) =>
  wear(project, ownLook(appearance, aspect, projectCaptionAppearance(project)), rhythm ?? rhythmOf(project.captions) ?? 'lines', duration);

export function applyCaptionLook(project, id, { aspect, duration }) {
  const now = projectCaptionAppearance(project);
  const found = captionLooks[id].keys && !now.keywords?.length ? findKeyWords(project.captions.map(({ text }) => text)) : [];
  const appearance = captionLook(id, aspect, found.length ? { ...now, keywords: found } : now);
  return wear(project, appearance, captionLooks[id].rhythm, duration);
}
