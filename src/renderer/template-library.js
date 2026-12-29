// More video templates, made of shots. template-maker.js builds them.
// `start` comes once, `loop` as often as the media needs, `end` once. `least` counts the shots it takes to look right, and with `whole`
// the loop always runs to its end. A shot:
//   beats: how long it is
//   move: how the picture moves (see `ways` in template-maker.js), curve: a speed curve for videos
//   layout: several pictures, or [for wide, for upright] with the same number; gap, round, enter (animations), step (seconds between them)
//   soft: only a dark, soft picture, for a text. again: takes the last pictures once more instead of new ones
//   cut, cutLength: the transition into it, effect: [preset, strength] while it lasts
//   say: a text template (`use`, with its own `words`) or `lines` of [words, y, size, look, times]. `y` moves it away from faces.
//        `keep` holds every line exactly at its own place. Two entries are for wide and for upright.
//        `counts` numbers these shots: {n} counts up and {left} counts down. A list of words gives each of them its own.

const big = { style: 'classic', bold: true, animation: 'rise', exit: 'fade' };
const small = { style: 'classic', animation: 'fade', exit: 'fade' };
const boxed = { style: 'boxed', animation: 'left', exit: 'fade' };

export const moreVideoTemplates = Object.freeze({
  beatGrid: { name: 'Beat grid', group: 'Fast', detail: 'Hard cuts, then four pictures that land one by one', pace: 'upbeat', cuts: ['snapZoom'], cut: 0.25, least: 6, best: 3.6, filter: ['colorful', 0.6],
    loop: [{ beats: 2, move: 'push' }, { beats: 2, move: 'back' }, { beats: 4, layout: 'four', enter: 'stamp', step: 0.5, gap: 0.12 }] },
  photoDump: { name: 'Photo dump', group: 'Social', detail: 'Photos fall on a pile, five at a time', pace: 'upbeat', cuts: ['photoStack'], cut: 0.5, least: 4, best: 2, filter: ['crisp', 0.6],
    loop: [{ beats: 7, layout: 'looseFive', enter: 'thrown', step: 0.3 }, { beats: 4, move: 'turn' }] },
  slantedFast: { name: 'Slanted', group: 'Fast', detail: 'Three slanted pictures shoot in from the sides', pace: 'upbeat', cuts: ['slantWipe', 'smear'], cut: 0.35, least: 5, best: 1.6, filter: ['bold', 0.55],
    loop: [{ beats: 5, layout: ['slantedThree', 'slantedThreeRows'], enter: ['up', 'down', 'up'], step: 0.18, gap: 0.2 }, { beats: 2, move: 'left' }, { beats: 2, move: 'right' }] },
  comicBook: { name: 'Comic book', group: 'Fast', detail: 'Drawn like a comic, in uneven frames', pace: 'upbeat', cuts: ['tornPaper'], cut: 0.4, least: 4, best: 1.9, filter: ['colorful', 0.5], effect: ['comic', 0.55],
    start: [{ beats: 4, move: 'push', say: { lines: [['WOW!', 80, 230, { style: 'comic', angle: -6, animation: 'bounce', exit: 'pop' }]] } }],
    loop: [{ beats: 6, layout: 'bricks', enter: ['left', 'right'], step: 0.25, gap: 0.35 }, { beats: 3, move: 'sway' }] },

  slowDrift: { name: 'Slow drift', group: 'Calm', detail: 'Pictures glide sideways through soft clouds', pace: 'calm', cuts: ['clouds', 'softWipe'], cut: 1, least: 4, best: 2.6, filter: ['airy', 0.6],
    loop: ['right', 'left'].map((move) => ({ beats: 6, move, say: { counts: true, lines: [[['a quiet day', 'nothing to do', 'only the wind', 'and all the time in the world'], 82, 140, { style: 'plain', font: 'Georgia', italic: true, animation: 'blur', exit: 'blur' }]] } })) },
  goldenHour: { name: 'Golden hour', group: 'Calm', detail: 'Low sun, light leaks and a slow look upwards', pace: 'calm', cuts: ['lightLeak', 'overexpose'], cut: 0.9, least: 4, best: 2, filter: ['amber', 0.35], effect: ['lowSun', 0.55],
    loop: [{ beats: 5, move: 'up' }, { beats: 5, move: 'in' }] },
  filmRoll: { name: 'Film roll', group: 'Calm', detail: 'Three pictures at a time, like frames of a film', pace: 'calm', cuts: ['dissolve'], cut: 0.8, least: 3, best: 2.6, filter: ['goldFilm', 0.6], effect: ['dust', 0.5],
    loop: [{ beats: 6, layout: 'filmStrip', enter: 'up', step: 0.35, gap: 0.1 }, { beats: 5, move: 'out' }] },

  aboutMe: { name: 'Facts about me', group: 'Social', detail: 'A hello and one numbered fact for every clip', pace: 'calm', cuts: ['phoneSwipe'], cut: 0.45, least: 4, best: 4.4, filter: ['fresh', 0.6],
    start: [{ beats: 5, move: 'in', say: { use: 'hello', y: 78 } }],
    loop: [{ beats: 5, move: 'climb', say: { counts: true, lines: [['{n}', 60, 200, { style: 'marker', x: 12, align: 4, animation: 'pop', exit: 'fade' }], ['Something about me', 83, 130, { ...boxed, x: 12, align: 4 }, { at: 0.25 }]] } }],
    end: [{ beats: 5, move: 'out', say: { use: 'follow', y: 74 } }] },
  storyTaps: { name: 'Story', group: 'Social', detail: 'Like a story on the phone, with a bar that fills at the top', pace: 'upbeat', cuts: ['storyTap'], cut: 0.3, least: 5, filter: ['clean', 0.7], effect: ['progressParts', 1],
    loop: [{ beats: 5, move: 'in', say: { lines: [[['Good morning', 'On my way', 'Look at this', 'Lunch time', 'See you soon'], 78, 145, { style: 'bubble', animation: 'pop', exit: 'fade' }]], counts: true } }] },
  thisOrThat: { name: 'This or that', group: 'Social', detail: 'Two pictures against each other, and people choose', pace: 'calm', cuts: ['swap'], cut: 0.6, least: 3, best: 2.2, filter: ['vivid', 0.5],
    loop: [{ beats: 6, layout: ['sides', 'stack'], enter: ['left', 'right'], step: 0.2, gap: 0.25, say: { lines: [['OR', 50, 170, { style: 'sticker', animation: 'stamp', exit: 'pop' }, { at: 0.6 }]] } }],
    end: [{ beats: 5, soft: true, again: 1, say: { lines: [['Which one is yours?', 45, 170, big], ['Write it in the comments', 60, 120, small, { at: 0.5 }]] } }] },
  myDay: { name: 'A day with me', group: 'Social', detail: 'The time of day stands under every clip', pace: 'calm', cuts: ['slideAway', 'slideOver'], cut: 0.5, least: 5, best: 1.6, filter: ['daylight', 0.6],
    loop: [{ beats: 5, move: 'left', say: { counts: true, lines: [[['07:30', '10:00', '13:00', '17:30', '21:00'], 72, 220, { style: 'classic', bold: true, x: 8, align: 4, animation: 'rise', exit: 'fade' }], [['Good morning', 'At work', 'Lunch', 'Time outside', 'Good night'], 84, 130, { ...small, x: 8, align: 4 }, { at: 0.25 }]] } }] },

  launch: { name: 'New product', group: 'Selling', detail: 'A title, close looks, three framed pictures and where to order', pace: 'calm', cuts: ['dolly', 'glowOver'], cut: 0.6, least: 6, best: 1.6, filter: ['whiteTable', 0.6],
    start: [{ beats: 5, soft: true, say: { use: 'brandNew' } }], loop: [{ beats: 4, move: 'in' }, { beats: 4, move: 'climb' }, { beats: 7, layout: 'gallery', enter: 'fade', step: 0.4, gap: 0.1, round: 0.3 }],
    end: [{ beats: 6, soft: true, again: 1, say: { use: 'orderNow' } }] },
  dayOffer: { name: 'Offer of the day', group: 'Selling', detail: 'Loud and yellow: the offer, the new price and the last chance', pace: 'upbeat', cuts: ['panelsCircle', 'panelsBrush'], cut: 0.6, least: 4, best: 1.4, filter: ['lemonade', 0.5],
    start: [{ beats: 6, move: 'push', say: { use: 'flashSale', y: 74 } }], loop: [{ beats: 4, move: 'back' }, { beats: 7, move: 'in', say: { use: 'priceDrop', y: 74 } }],
    end: [{ beats: 6, soft: true, again: 1, say: { use: 'lastChance' } }] },
  fourReasons: { name: 'Four reasons', group: 'Selling', detail: 'One reason for each clip, then all four at once', pace: 'calm', cuts: ['cube'], cut: 0.6, least: 5, best: 2, filter: ['gadget', 0.55], whole: true,
    loop: [...Array(4).fill({ beats: 5, move: 'right', say: { counts: true, lines: [['Reason {n}', 72, 120, { style: 'tag', x: 8, align: 4, animation: 'left', exit: 'fade' }], [['It is light', 'It is fast', 'It lasts long', 'It is easy'], 83, 170, { ...big, x: 8, align: 4 }, { at: 0.2 }]] } }), { beats: 7, again: 4, layout: 'four', enter: 'grow', step: 0.25, gap: 0.3, round: 0.35 }] },
  happyCustomer: { name: 'Happy customers', group: 'Selling', detail: 'Five stars, a review and the pictures that go with it', pace: 'calm', cuts: ['blurOver'], cut: 0.5, least: 4, best: 2.2, filter: ['lightSkin', 0.35],
    start: [{ beats: 6, move: 'in', say: { use: 'fiveStars', y: 76 } }], loop: [{ beats: 7, soft: true, say: { use: 'reviewCard' } }, { beats: 5, move: 'out' }, { beats: 6, layout: ['offset', 'offset'], enter: ['left', 'right'], step: 0.3, round: 0.4 }] },

  postcards: { name: 'Postcards', group: 'Travel', detail: 'Pairs of framed photos with greetings from the road', pace: 'calm', cuts: ['instantPhotos'], cut: 0.7, least: 4, best: 1.8, filter: ['mediterranean', 0.55],
    start: [{ beats: 6, move: 'in', say: { use: 'postcard', y: 76 } }], loop: [{ beats: 6, layout: 'offset', enter: ['spiral', 'leaf'], step: 0.4, gap: 0.1 }, { beats: 5, move: 'left' }] },
  roadTrip: { name: 'Road trip', group: 'Travel', detail: 'Always to the right, with the next stop on a sign', pace: 'upbeat', cuts: ['whip', 'warpSpeed'], cut: 0.4, least: 5, best: 1.4, filter: ['highSummer', 0.55],
    loop: [{ beats: 6, move: 'left', say: { use: 'nextStop', y: 78 } }, { beats: 4, move: 'left', curve: 'slowDown' }, { beats: 4, move: 'climb' }] },
  cityTrip: { name: 'City trip', group: 'Travel', detail: 'Tall slices of the city between wide looks', pace: 'upbeat', cuts: ['columns', 'blinds'], cut: 0.5, least: 4, best: 2.6, filter: ['glassTowers', 0.45],
    start: [{ beats: 6, move: 'up', say: { use: 'cityDate', y: 76 } }], loop: [{ beats: 6, layout: ['fourColumns', 'fourRows'], enter: ['down', 'up'], step: 0.2, gap: 0.12 }, { beats: 4, move: 'up' }, { beats: 4, move: 'down' }] },
  mapOfDays: { name: 'Travel diary', group: 'Travel', detail: 'Turning pages, with the day written on each', pace: 'calm', cuts: ['pageTurn'], cut: 0.8, least: 4, best: 1.8, filter: ['bazaar', 0.4],
    loop: [{ beats: 6, move: 'sway', say: { counts: true, lines: [['Day {n}', 74, 210, { style: 'hand', x: 10, align: 4, animation: 'type', exit: 'fade' }], [['We arrive', 'The old town', 'By the sea', 'Up the mountain', 'The way home'], 86, 125, { ...small, x: 10, align: 4 }, { at: 0.5 }]] } }] },

  recipeSteps: { name: 'Recipe', group: 'Food', detail: 'The dish, what goes in, and every step', pace: 'calm', cuts: ['slideUp'], cut: 0.5, least: 5, best: 1.6, filter: ['tasty', 0.6],
    start: [{ beats: 6, move: 'in', say: { use: 'recipe', y: 76 } }, { beats: 8, soft: true, say: { use: 'ingredients' } }],
    loop: [{ beats: 6, move: 'out', say: { counts: true, lines: [['{n}', 80, 200, { style: 'block', x: 12, animation: 'pop', exit: 'fade' }], [['Cut everything small', 'Heat the pan', 'Stir it well', 'Let it rest'], 80, 130, { ...small, x: 22, align: 4 }, { at: 0.2 }]] } }],
    end: [{ beats: 5, move: 'push', say: { use: 'yummy', y: 76 } }] },
  plates: { name: 'Plates', group: 'Food', detail: 'Round pictures like plates on a table', pace: 'calm', cuts: ['circle', 'rings'], cut: 0.6, least: 3, best: 2.2, filter: ['salad', 0.45],
    loop: [{ beats: 7, layout: 'threeCircles', enter: 'coinSpin', step: 0.35, say: { lines: [['Fresh every day', 90, 120, { style: 'glass', animation: 'fade', exit: 'fade' }, { at: 1 }]] } }, { beats: 5, move: 'in' }] },

  workout: { name: 'Workout', group: 'Sport', detail: 'Ready, set, go, and a new round with every clip', pace: 'upbeat', cuts: ['shakeOver'], cut: 0.35, least: 5, best: 3.6, filter: ['energy', 0.45],
    start: [{ beats: 6, soft: true, say: { use: 'readySet' } }],
    loop: [{ beats: 6, move: 'push', effect: ['beat', 0.5], say: { counts: true, lines: [['ROUND {n}', 80, 200, { style: 'breaking', animation: 'stamp', exit: 'fade' }]] } }, { beats: 6, layout: ['sides', 'stack'], enter: ['down', 'up'], step: 0.15, gap: 0.15 }] },
  matchDay: { name: 'Match day', group: 'Sport', detail: 'Speed that rushes in and slows down at the best moment', pace: 'upbeat', cuts: ['lightning', 'flyThrough'], cut: 0.35, least: 5, best: 1.6, filter: ['blockbuster', 0.45],
    start: [{ beats: 7, move: 'in', say: { use: 'score', y: 80 } }], loop: [{ beats: 6, move: 'in', curve: 'hero' }, { beats: 5, layout: ['slantedThree', 'slantedThreeRows'], enter: ['left', 'up', 'right'], step: 0.15, gap: 0.2 }, { beats: 5, move: 'climb', curve: 'slowDown' }],
    end: [{ beats: 5, move: 'push', say: { use: 'goalShot', y: 76 } }] },

  weddingDay: { name: 'Wedding day', group: 'Family', detail: 'Two hearts, petals and soft light', pace: 'reflective', cuts: ['heart', 'bokeh'], cut: 0.9, least: 4, best: 7, filter: ['wedding', 0.6], effect: ['petals', 0.6],
    start: [{ beats: 7, move: 'in', say: { use: 'wedding', y: 74 } }], loop: [{ beats: 6, layout: 'hearts', enter: 'heartOpen', step: 0.5 }, { beats: 5, move: 'out' }, { beats: 5, move: 'left' }] },
  birthdayParty: { name: 'Birthday', group: 'Family', detail: 'Balloons, bouncing cards and a wish', pace: 'upbeat', cuts: ['burst', 'flower'], cut: 0.5, least: 4, best: 4.5, filter: ['candy', 0.4], effect: ['balloons', 0.45],
    start: [{ beats: 7, move: 'in', say: { use: 'birthday', y: 76 } }], loop: [{ beats: 6, layout: 'fan', enter: 'hops', step: 0.3 }, { beats: 4, move: 'sway' }] },
  babyBook: { name: 'Baby book', group: 'Family', detail: 'A soft book with one large and two small photos on a page', pace: 'reflective', cuts: ['book'], cut: 0.9, least: 3, best: 6.6, filter: ['peachCream', 0.35],
    start: [{ beats: 6, move: 'in', say: { use: 'baby', y: 76 } }], loop: [{ beats: 6, layout: ['leftAndTwo', 'topAndTwo'], enter: 'softEdge', step: 0.4, gap: 0.45, round: 0.7 }, { beats: 5, move: 'out' }] },

  ramadanNights: { name: 'Ramadan nights', group: 'Ramadan and Eid', detail: 'Lanterns, warm light and the iftar', pace: 'reflective', cuts: ['star', 'glowBloom'], cut: 0.9, least: 4, best: 2.4, filter: ['honey', 0.5], effect: ['lanterns', 0.6],
    start: [{ beats: 7, soft: true, say: { use: 'ramadan' } }], loop: [{ beats: 6, move: 'up' }, { beats: 6, move: 'in' }], end: [{ beats: 6, soft: true, again: 1, say: { use: 'iftar' } }] },
  eidGreeting: { name: 'Eid greeting', group: 'Ramadan and Eid', detail: 'Golden rain and the family in gold light', pace: 'calm', cuts: ['glitter', 'sunburst'], cut: 0.7, least: 4, best: 6.4, filter: ['joy', 0.5], effect: ['goldRain', 0.7],
    start: [{ beats: 7, soft: true, say: { use: 'eidMubarak' } }], loop: [{ beats: 7, layout: 'loose', enter: 'swing', step: 0.4 }, { beats: 5, move: 'in' }],
    end: [{ beats: 6, move: 'out', say: { lines: [['From our family to yours', 80, 150, { style: 'gold', animation: 'fade', exit: 'fade' }]] } }] },
  goodReminder: { name: 'Reminder', group: 'Ramadan and Eid', detail: 'A few good words on a quiet picture', pace: 'reflective', cuts: ['dissolve'], cut: 1.2, least: 3, best: 2.6, filter: ['morning', 0.45],
    loop: [{ beats: 8, soft: true, say: { use: 'reminder' } }, { beats: 7, move: 'in' }] },

  company: { name: 'About the company', group: 'Business', detail: 'Clean halves, three numbers and the website', pace: 'calm', cuts: ['splitSlide', 'middleOut'], cut: 0.6, least: 5, best: 2.4, filter: ['crisp', 0.6],
    start: [{ beats: 7, layout: ['leftAndTwo', 'topAndTwo'], enter: ['right', 'down', 'up'], step: 0.2, gap: 0.12 }], loop: [{ beats: 5, move: 'right' }, { beats: 7, soft: true, say: { use: 'threeNumbers' } }, { beats: 5, move: 'in' }],
    end: [{ beats: 6, soft: true, again: 1, say: { use: 'website' } }] },
  meetTheTeam: { name: 'Meet the team', group: 'Business', detail: 'A name and a job for everyone, then all together', pace: 'calm', cuts: ['accordion'], cut: 0.5, least: 5, best: 1.8, filter: ['studio', 0.55], whole: true,
    loop: [...Array(4).fill({ beats: 5, move: 'in', say: { use: 'nameBars', y: 80 } }), { beats: 7, again: 4, layout: ['fourColumns', 'four'], enter: 'rise', step: 0.2, gap: 0.2 }] },
  newsReport: { name: 'News report', group: 'Business', detail: 'A red news bar, two windows and hard facts', pace: 'calm', cuts: ['wipe', 'bars'], cut: 0.4, least: 4, best: 2, filter: ['concrete', 0.35],
    start: [{ beats: 7, move: 'in', say: { use: 'breakingNews' } }], loop: [{ beats: 6, layout: ['wideLeft', 'highTop'], enter: ['fade', 'right'], step: 0.4, gap: 0.12 }, { beats: 5, move: 'left', say: { use: 'liveReport' } }] },

  beforeAfter: { name: 'Before and after', group: 'Before and after', detail: 'First the old, then the new, then both. Choose them in pairs', pace: 'calm', cuts: ['dissolve'], cut: 0.5, least: 3, best: 8.4, filter: ['clean', 0.3], whole: true,
    loop: [{ beats: 5, move: 'in', say: { lines: [['BEFORE', 82, 170, { style: 'tag', animation: 'down', exit: 'fade' }]] } }, { beats: 5, move: 'in', cut: 'softWipe', cutLength: 1.2, say: { at: 0.7, lines: [['AFTER', 82, 170, { style: 'sticker', animation: 'pop', exit: 'fade' }]] } },
      { beats: 7, again: 2, layout: ['sides', 'stack'], enter: ['left', 'right'], step: 0, gap: 0.1, say: ['wide', 'upright'].map((shape) => ({ at: 0.6, keep: true, lines: [['BEFORE', shape === 'wide' ? 90 : 45, 150, { style: 'tag', x: shape === 'wide' ? 25 : 50, animation: 'fade', exit: 'fade' }], ['AFTER', shape === 'wide' ? 90 : 95, 140, { style: 'sticker', x: shape === 'wide' ? 75 : 50, animation: 'pop', exit: 'fade' }, { at: 0.3 }]] })) }] },
  bigReveal: { name: 'The big reveal', group: 'Before and after', detail: 'Wait for it: a soft picture, a count, and then the result', pace: 'upbeat', cuts: ['shutter'], cut: 0.4, least: 4, best: 1.4, filter: ['crisp', 0.5], whole: true,
    loop: [{ beats: 5, move: 'in', say: { use: 'waitForIt', y: 78 } }, { beats: 6, soft: true, again: 1, say: { lines: [['1', 48, 420, { style: 'comic', animation: 'pop', exit: 'pop' }, { count: { from: 3, time: 2.2 } }]] } }, { beats: 7, move: 'back', cut: 'white', effect: ['sparkles', 0.8] }] },

  topList: { name: 'Down to number one', group: 'Top list', detail: 'Every clip has its number, and the best comes last', pace: 'upbeat', cuts: ['slotMachine'], cut: 0.5, least: 5, best: 1.6, filter: ['punch', 0.45],
    loop: [{ beats: 6, move: 'climb', say: { counts: true, lines: [['{left}', 76, 420, { style: 'block', x: 14, animation: 'stamp', exit: 'pop' }], ['Name of the place', 80, 140, { ...big, x: 27, align: 4 }, { at: 0.25 }]] } }] },
  bestMoments: { name: 'Best moments', group: 'Top list', detail: 'Nine pictures at once, then each of the best ones large', pace: 'upbeat', cuts: ['zoomPinch', 'mosaic'], cut: 0.4, least: 5, best: 2, filter: ['clearNight', 0.25],
    start: [{ beats: 7, layout: 'nine', enter: ['pop', 'flipX'], step: 0.13, gap: 0.12, say: { at: 1.4, lines: [['BEST MOMENTS', 50, 200, { style: 'breaking', animation: 'stamp', exit: 'pop' }]] } }],
    loop: [{ beats: 4, move: 'push' }, { beats: 4, move: 'sway' }] },

  stepByStep: { name: 'Step by step', group: 'Steps', detail: 'A numbered step for every clip and a list at the end', pace: 'calm', cuts: ['rollUp'], cut: 0.6, least: 5, best: 1.8, filter: ['morning', 0.55],
    loop: [{ beats: 6, move: 'right', say: { counts: true, lines: [['STEP {n}', 67, 140, { style: 'marker', x: 8, align: 4, animation: 'left', exit: 'fade' }], ['Say what to do here', 83, 135, { style: 'card', x: 8, align: 4, animation: 'left', exit: 'fade' }, { at: 0.25 }]] } }],
    end: [{ beats: 7, soft: true, again: 1, say: { use: 'ticks' } }] },
  mistakesToAvoid: { name: 'Mistakes to avoid', group: 'Steps', detail: 'The mistake beside the right way', pace: 'calm', cuts: ['topple', 'tornPaper'], cut: 0.6, least: 3, best: 2.2, filter: ['clean', 0.6], whole: true,
    loop: [{ beats: 8, layout: ['sides', 'stack'], enter: ['tumble', 'grow'], step: 0.5, gap: 0.3, round: 0.3, say: ['wide', 'upright'].map((shape) => ({ keep: true, lines: [['WRONG', shape === 'wide' ? 88 : 44, 140, { style: 'breaking', x: shape === 'wide' ? 26 : 50, animation: 'stamp', exit: 'fade' }, { at: 0.5 }], ['RIGHT', shape === 'wide' ? 88 : 93, 140, { style: 'breaking', box: '#1f9d55', x: shape === 'wide' ? 74 : 50, animation: 'stamp', exit: 'fade' }, { at: 1.2 }]] })) }, { beats: 5, move: 'in' }] },

  quietQuote: { name: 'Quote', group: 'Quotes', detail: 'A large quote on a soft picture, then room to think', pace: 'reflective', cuts: ['ink', 'smoke'], cut: 1, least: 3, best: 3, filter: ['fresh', 0.4],
    loop: [{ beats: 9, soft: true, say: { use: 'bigQuote' } }, { beats: 6, move: 'out' }] },
  threeWords: { name: 'One word each', group: 'Quotes', detail: 'One large word under every picture', pace: 'calm', cuts: ['brush', 'splash'], cut: 0.6, least: 4, best: 1.6, filter: ['hope', 0.5],
    loop: [{ beats: 4, move: 'back', say: { counts: true, lines: [[['DREAM', 'START', 'TRY AGAIN', 'ARRIVE'], 80, 300, { style: 'classic', bold: true, spacing: 0.15, animation: 'zoom', exit: 'blur' }]] } }] }
});
