// Ready-made looks for all captions: letters, colors, movement and how much is shown at once, in one click.
import { defaultCaptionLayout, normalizeCaptionAppearance, projectCaptionAppearance } from './caption-styles.js';
import { inRhythm } from './caption-rhythm.js';

export const captionLooks = Object.freeze({
  punch: { name: 'Punch', detail: 'Two or three big words, the spoken one in yellow', rhythm: 'few', sample: 'STOP doing THIS',
    look: { style: 'reel', accent: null, letters: 'upper', animation: 'pop', highlight: true, highlightColor: '#ffe03d', layout: { scale: 118 } }, tall: 1.3 },
  box: { name: 'Word box', detail: 'A colored box jumps from word to word', rhythm: 'short', sample: 'Follow every word',
    look: { style: 'reel', accent: null, animation: 'none', highlight: true, highlightKind: 'box', highlightColor: '#7c4dff', layout: { scale: 96 } } },
  grow: { name: 'Bounce', detail: 'The spoken word gets bigger', rhythm: 'short', sample: 'Feel the beat now',
    look: { style: 'sweet', outline: '#15171a', stroke: 0.09, animation: 'pop', highlight: true, highlightKind: 'grow', highlightColor: '#5dff9b', layout: { scale: 96 } } },
  karaoke: { name: 'Karaoke', detail: 'The line fills with color while it is said', rhythm: 'short', sample: 'Sing it with me',
    look: { style: 'plain', stroke: 0.06, animation: 'fade', highlight: true, highlightKind: 'karaoke', highlightColor: '#2de2ff', layout: { scale: 96 } } },
  one: { name: 'One word', detail: 'Every word alone and huge', rhythm: 'one', sample: 'WOW',
    look: { style: 'reel', accent: null, letters: 'upper', animation: 'pop', layout: { scale: 190 } }, tall: 1.2 },
  typed: { name: 'Typed', detail: 'Words appear as they are said', rhythm: 'short', sample: 'It starts with you',
    look: { style: 'card', animation: 'words', layout: { scale: 88 } } },
  marker: { name: 'Marker', detail: 'Dark letters on yellow, the spoken word in red', rhythm: 'short', sample: 'Remember this part',
    look: { style: 'marker', animation: 'pop', highlight: true, highlightColor: '#e0182d', layout: { scale: 96 } } },
  neon: { name: 'Neon', detail: 'Glowing letters for the night', rhythm: 'few', sample: 'Tonight only',
    look: { style: 'neonBlue', animation: 'flicker', highlight: true, highlightColor: '#ff5ce1', layout: { scale: 110 } }, tall: 1.25 },
  film: { name: 'Film', detail: 'Quiet lines at the bottom', rhythm: 'lines', low: true, sample: 'I was never here.',
    look: { style: 'minimal', color: '#ffffff', animation: 'fade', layout: { scale: 100 } } },
  clear: { name: 'Easy to read', detail: 'Whole lines on a dark bar', rhythm: 'lines', low: true, sample: 'Whole lines, large',
    look: { style: 'boxed', animation: 'none', layout: { scale: 104 } } }
});

// Where captions belong: above the buttons of the apps in a tall video, near the lower edge in a wide one.
const placeOf = ({ low }, aspect) => aspect < 0.9 ? { x: 50, y: low ? 78 : 70, alignment: 5 } : { x: 50, y: low ? 93 : 88, alignment: 2 };

// Tall videos are watched on small screens, so their letters are larger there.
const sizeOf = ({ look, tall = 1.12 }, aspect) => Math.round(look.layout.scale * (aspect < 0.9 ? tall : 1));

const places = (aspect) => [true, false].map((low) => placeOf({ low }, aspect));
const stands = (layout) => ({ x, y, alignment }) => layout.x === x && layout.y === y && layout.alignment === alignment;

// Where captions go when a video gets another shape. Those that somebody moved keep their place.
export const usualPlace = (layout, aspect) => [defaultCaptionLayout, ...places(0.5), ...places(2)].some(stands(layout)) ? { ...layout, ...placeOf({}, aspect) } : layout;

// The look as it is used in a video of this shape. Captions that somebody moved keep their place, and key words stay chosen.
export function captionLook(id, aspect, now = {}) {
  const wanted = captionLooks[id];
  const { layout = defaultCaptionLayout, keywords } = now;
  const usual = [defaultCaptionLayout, ...places(0.5), ...places(2)].some(stands(layout));
  return normalizeCaptionAppearance({ ...wanted.look, keywords, layout: { ...(usual ? placeOf(wanted, aspect) : { x: layout.x, y: layout.y, alignment: layout.alignment }), scale: sizeOf(wanted, aspect) } });
}

export function applyCaptionLook(project, id, { aspect, duration }) {
  const appearance = captionLook(id, aspect, projectCaptionAppearance(project));
  return { ...project, captions: inRhythm(project.captions.map(({ appearance: own, ...cue }) => cue), captionLooks[id].rhythm, duration),
    captionAppearance: appearance, captionStyle: appearance.style, captionLayout: appearance.layout };
}
