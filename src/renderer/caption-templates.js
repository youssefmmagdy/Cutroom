// More ready-made looks for captions, in groups. Every one is made of the same parts as a look that somebody sets by hand, so nothing
// is hidden in it. The fonts are on every Windows 10 and 11, and Arabic letters that a font does not have come from Noto Sans Arabic.
// `keys` looks for the words that matter when no key words were chosen yet. `second` belongs to the translation of a caption.
const by = (part, time, overlap, order) => ({ by: part, time, overlap, ...(order && { order }) });
const words = (time = 0.4, overlap = 0.6, order) => by('word', time, overlap, order);
const letters = (time = 0.4, overlap = 0.8, order) => by('letter', time, overlap, order);
const lines = (time = 0.45, overlap = 0.5) => by('line', time, overlap);
const whole = (time) => ({ time });
const bubble = (shape, color) => ({ shape, color });
const shadow = (distance, softness = 0, color = '#000000', strength = 1, angle = 45) => ({ distance, softness, color, strength, angle });
const soft = shadow(0.03, 0.22, '#000000', 0.75, 90);
const spoken = (highlightColor, highlightKind) => ({ highlight: true, highlightColor, ...(highlightKind && { highlightKind }) });
const [dark, white] = ['#15171a', '#ffffff'];

// Name, what it is, how much is shown at once, words for the card, style, size, movement, and everything else.
const make = (name, detail, rhythm, sample, style, scale, animation, { angle, tall, low, keys, sampleSecond, ...look } = {}) => ({ name, detail, rhythm, sample,
  ...((low ?? rhythm === 'lines') && { low: true }), ...(tall ? { tall } : rhythm === 'few' || rhythm === 'one' ? { tall: 1.2 } : {}), ...(keys && { keys: true }), ...(sampleSecond && { sampleSecond }),
  look: { style, accent: null, animation, ...look, layout: { scale, ...(angle && { angle }) } } });

const groups = {
  Popular: {
    hype: make('Hype', 'Narrow capitals with a thick edge, the spoken word in yellow', 'few', 'THIS changes all', 'plain', 132, 'pop', { font: 'Impact', letters: 'upper', spacing: 0.03, stroke: 0.06, ...spoken('#ffe600') }),
    bigKey: make('Big key word', 'The word that matters is larger and orange', 'short', 'You need THIS today', 'reel', 92, 'pop', { keys: true, keyScale: 150, highlightColor: '#ff9f1c' }),
    greenPop: make('Green pop', 'Capitals, the spoken word in bright green', 'few', 'WATCH this now', 'reel', 112, 'pop', { letters: 'upper', stroke: 0.1, ...spoken('#3dff5a') }),
    redBox: make('Red box', 'A red box jumps from word to word', 'few', 'DO not SKIP', 'plain', 112, 'pop', { letters: 'upper', stroke: 0.07, ...spoken('#ff2d3f', 'box') }),
    tilted: make('Tilted', 'Slightly turned, the words spring up', 'few', 'Wait for IT', 'reel', 114, 'springWords', { angle: -5, stroke: 0.1, inParts: words(0.35, 0.6), ...spoken('#ffe03d') }),
    allYellow: make('All yellow', 'Fat yellow letters, the spoken word in white', 'few', 'Easy MONEY here', 'plain', 98, 'stampWords', { font: 'Arial Black', color: '#ffe600', stroke: 0.085, outline: '#111111', inParts: words(0.35, 0.4), ...spoken(white) }),
    softClean: make('Soft and clean', 'No edge, only a soft shadow, the spoken word in lime', 'few', 'Keep it SIMPLE', 'plain', 106, 'pop', { font: 'Segoe UI', shadow: soft, ...spoken('#c8ff3d') }),
    blueBeat: make('Blue beat', 'The spoken word grows and turns blue', 'few', 'Turn it UP', 'reel', 108, 'pop', { letters: 'upper', stroke: 0.095, ...spoken('#38c6ff', 'grow') }),
    hardEdge: make('Hard edge', 'White capitals with a hard pink shadow', 'few', 'NO more excuses', 'plain', 104, 'slotUp', { font: 'Arial Black', letters: 'upper', stroke: 0.045, outline: '#2a0716', shadow: shadow(0.11, 0, '#ff2e7e'), inParts: words(0.3, 0.5), highlightColor: '#ffe03d', keys: true })
  },
  Classic: {
    cleanWhite: make('Clean white', 'White lines with a soft shadow', 'lines', 'Good for every video', 'plain', 80, 'fade', { font: 'Segoe UI', shadow: soft }),
    thickEdge: make('Thick edge', 'White with a strong black edge, seen on every picture', 'short', 'Seen on every picture', 'classic', 116, 'none', { font: 'Arial', stroke: 0.12 }),
    darkBar: make('Dark bar', 'White lines on a round dark bar', 'lines', 'Easy on the eyes', 'plain', 76, 'fade', { font: 'Segoe UI', bubble: bubble('round', dark) }),
    whiteBar: make('White bar', 'Dark lines on a round white bar', 'lines', 'Light and friendly', 'plain', 76, 'fade', { font: 'Segoe UI', color: dark, bubble: bubble('round', white) }),
    warmWhite: make('Warm white', 'Friendly letters in warm white', 'lines', 'Come in, sit down', 'plain', 84, 'rise', { font: 'Trebuchet MS', color: '#fff1cf', stroke: 0.05, outline: '#3a2412' }),
    betweenLines: make('Between two lines', 'A thin line above and below the words', 'lines', 'Between the lines', 'plain', 80, 'fade', { font: 'Corbel', shadow: soft, bubble: bubble('twoLines', white) }),
    narrow: make('Narrow capitals', 'Many words in little room', 'lines', 'MORE WORDS IN ONE LINE', 'plain', 98, 'fade', { font: 'Bahnschrift Condensed', letters: 'upper', spacing: 0.03, stroke: 0.05 }),
    wide: make('Wide capitals', 'Small capitals with a lot of air', 'lines', 'ROOM TO BREATHE', 'plain', 62, 'focusLetters', { font: 'Segoe UI Semibold', bold: false, letters: 'upper', spacing: 0.2, shadow: soft, inParts: letters(0.6, 0.85) }),
    onlyEdges: make('Only edges', 'Letters without a filling, the spoken word is filled', 'few', 'Just the EDGES', 'hollow', 112, 'pop', { letters: 'upper', ...spoken(white) })
  },
  'Word by word': {
    pinkBox: make('Pink box', 'A pink box on the spoken word', 'short', 'One word after another', 'reel', 92, 'none', { stroke: 0.07, ...spoken('#ff3d81', 'box') }),
    limeBox: make('Lime box', 'A bright green box with dark letters', 'few', 'Read ALONG here', 'plain', 106, 'none', { font: 'Trebuchet MS', shadow: soft, ...spoken('#b6ff3c', 'box') }),
    whiteBox: make('White box', 'The spoken word turns dark on white', 'few', 'Now THIS one', 'plain', 106, 'pop', { font: 'Bahnschrift', stroke: 0.05, ...spoken(white, 'box') }),
    karaokeGold: make('Golden karaoke', 'Slanted book letters fill with gold', 'short', 'Every line in gold', 'plain', 96, 'fade', { font: 'Georgia', italic: true, stroke: 0.05, ...spoken('#ffd23f', 'karaoke') }),
    karaokeGreen: make('Green karaoke', 'Narrow capitals fill with green', 'short', 'FILL THE WHOLE LINE', 'plain', 118, 'fade', { font: 'Impact', letters: 'upper', spacing: 0.03, stroke: 0.055, ...spoken('#39ff88', 'karaoke') }),
    wordUp: make('Words from below', 'Every word comes up from below', 'short', 'Up they come', 'reel', 98, 'slide', { inParts: words(0.35, 0.65), ...spoken('#ffb52e') }),
    wordZoom: make('Words fly in', 'Every word comes from the front', 'few', 'Right at YOU', 'reel', 114, 'frontLetters', { letters: 'upper', inParts: words(0.35, 0.5), ...spoken('#ff6b6b') }),
    wordFlip: make('Words turn over', 'The words turn over like cards', 'short', 'Turn the cards', 'plain', 98, 'flip', { font: 'Trebuchet MS', stroke: 0.08, outline: '#2b1a66', inParts: words(0.45, 0.65), ...spoken('#8df5ff') }),
    heavy: make('Heavy words', 'Every word falls down with weight', 'few', 'This is HEAVY', 'plain', 110, 'heavyWords', { font: 'Arial Black', letters: 'upper', stroke: 0.07, inParts: words(0.4, 0.45), ...spoken('#ffcf33') }),
    focus: make('Into focus', 'Every word becomes sharp', 'short', 'Now I see it', 'plain', 96, 'blur', { shadow: soft, inParts: words(0.5, 0.6), ...spoken('#ffe9a8') }),
    oneLime: make('One word, lime', 'One huge narrow word at a time', 'one', 'FAST', 'plain', 230, 'zoom', { font: 'Impact', color: '#b6ff3c', letters: 'upper', spacing: 0.02, stroke: 0.06 }),
    oneBox: make('One word in a box', 'One white word on blue at a time', 'one', 'YES', 'plain', 165, 'grow', { letters: 'upper', bubble: bubble('round', '#2f6bff') }),
    oneSoft: make('One quiet word', 'One word at a time, without noise', 'one', 'slowly', 'plain', 160, 'fade', { font: 'Georgia', italic: true, color: '#fff3dc', shadow: soft })
  },
  Glow: {
    pinkGlow: make('Pink glow', 'White letters in pink light', 'few', 'Friday NIGHT out', 'plain', 110, 'pop', { glow: { color: '#ff2ea6', size: 0.55 }, ...spoken('#ff9ad5') }),
    greenGlow: make('Green glow', 'One green word that shines', 'one', 'GO', 'plain', 185, 'flicker', { color: '#eaffe2', letters: 'upper', glow: { color: '#35ff3c', size: 0.6 } }),
    iceGlow: make('Ice light', 'Whole lines in cold light', 'lines', 'Cold as the north', 'plain', 82, 'fade', { font: 'Segoe UI', color: '#f2fbff', glow: { color: '#3aa8ff', size: 0.45 } }),
    candle: make('Candle light', 'Book letters in warm light', 'lines', 'Stay a little longer', 'plain', 84, 'fade', { font: 'Georgia', bold: false, color: '#fff0c9', glow: { color: '#ff8a1f', size: 0.5 } }),
    glowKaraoke: make('Glowing karaoke', 'The line fills up and shines', 'short', 'Sing in the dark', 'plain', 98, 'fade', { stroke: 0.03, outline: '#20104a', glow: { color: '#7a3dff', size: 0.45 }, ...spoken('#5df2ff', 'karaoke') }),
    violetBlock: make('Violet block', 'Stacked lines in violet light', 'short', 'The city never sleeps', 'plain', 92, 'pop', { letters: 'upper', stack: 'block', accent: '#d9b8ff', glow: { color: '#8a2bff', size: 0.5 } }),
    openSign: make('Open sign', 'A sign that goes on letter by letter', 'few', 'OPEN till late', 'neonSign', 100, 'neonOn', { inParts: letters(0.5, 0.55, 'mixed') }),
    laser: make('Laser', 'A laser writes the words', 'few', 'Cut by light', 'laser', 112, 'wipeRight', { inParts: whole(0.4) }),
    twoLights: make('Two lights', 'Blue light from one side, red from the other', 'few', 'Blue or red', 'twoLights', 114, 'pop'),
    goldGlow: make('Gold light', 'Key words shine in gold', 'short', 'A GOLDEN chance', 'warmGlow', 98, 'rise', { keys: true, keyScale: 125, highlightColor: '#ffc21f', inParts: words(0.4, 0.65) }),
    alarm: make('Alarm', 'Red light that pulses', 'few', 'LAST chance now', 'plain', 112, 'pop', { letters: 'upper', glow: { color: '#ff1f2e', size: 0.6 }, loop: { kind: 'pulse', duration: 0.9 } })
  },
  Boxes: {
    yellowSquare: make('Yellow square', 'Dark capitals on a yellow square', 'few', 'READ this first', 'plain', 88, 'stamp', { font: 'Arial Black', color: dark, letters: 'upper', bubble: bubble('square', '#ffe14d'), inParts: whole(0.3) }),
    redSlant: make('Red slant', 'Slanted capitals on a red bar', 'few', 'Only TODAY', 'plain', 96, 'wipeRight', { font: 'Trebuchet MS', italic: true, letters: 'upper', bubble: bubble('slant', '#f2283c'), inParts: whole(0.3) }),
    blackPill: make('Black pill', 'White words on a long round pill', 'short', 'Short and clear', 'plain', 84, 'grow', { font: 'Segoe UI', bubble: bubble('pill', dark), ...spoken('#ffd84d') }),
    limeCut: make('Cut corners', 'Dark letters on bright green', 'few', 'Level UP now', 'plain', 96, 'openMiddle', { font: 'Bahnschrift', color: dark, letters: 'upper', bubble: bubble('cutCorners', '#b6ff3c'), inParts: whole(0.3) }),
    pinkButton: make('Button', 'The words stand on a thick button', 'few', 'Press HERE', 'plain', 92, 'bounce', { bubble: bubble('button', '#ff3d81') }),
    ticketBox: make('Ticket', 'A ticket for every line', 'few', 'Your free ticket', 'plain', 86, 'swing', { font: 'Trebuchet MS', color: '#3a1c00', bubble: bubble('ticket', '#ffb03b') }),
    priceTag: make('Price tag', 'For prices and offers', 'few', 'Now 50% off', 'plain', 88, 'hangingSign', { color: '#1d1300', bubble: bubble('priceTag', '#ffd84d'), ...spoken('#d3122b') }),
    redRibbon: make('Ribbon', 'White words on a ribbon', 'few', 'Number ONE', 'plain', 88, 'openMiddle', { font: 'Georgia', bubble: bubble('foldedRibbon', '#d81f3c'), inParts: whole(0.35) }),
    stackedCards: make('Card on card', 'White cards that lie on each other', 'short', 'One more thing', 'plain', 82, 'rise', { font: 'Segoe UI', color: dark, bubble: bubble('stacked', white), ...spoken('#6b3dff') }),
    cornersOnly: make('Camera corners', 'Four corners around the words, as in a camera', 'few', 'In the FRAME', 'plain', 94, 'grow', { shadow: soft, bubble: bubble('corners', white), ...spoken('#ffe03d') }),
    colorBox: make('Color box', 'White letters on two colors that flow', 'few', 'Fresh and new', 'gradientBox', 98, 'pop'),
    halfBox: make('Two halves', 'A bar in two colors', 'few', 'Before AND after', 'plain', 92, 'openMiddle', { bubble: bubble('halves', '#2f6bff'), inParts: whole(0.35) }),
    blueSquare: make('Blue square', 'White letters on strong blue, the key word in yellow', 'short', 'The FULL story', 'plain', 80, 'wipeRight', { font: 'Verdana', bubble: bubble('square', '#1746ff'), keys: true, highlightColor: '#ffe600', inParts: whole(0.35) })
  },
  'Big and small': {
    blockYellow: make('Block', 'Lines of different sizes that make one block', 'short', 'Make it as big as you can', 'reel', 88, 'slotLines', { letters: 'upper', stack: 'block', accent: '#ffe03d', inParts: lines(0.4, 0.6) }),
    lastBig: make('Big ending', 'Small words first, the last one is huge', 'short', 'and then came the RAIN', 'reel', 92, 'pop', { stack: 'last', accent: '#ff5a5f', inParts: words(0.3, 0.6) }),
    keyBig: make('Key word in the middle', 'The word that matters gets its own large line', 'short', 'three TRICKS for you', 'reel', 92, 'pop', { letters: 'upper', stack: 'key', accent: '#b6ff3c', keys: true, highlightColor: '#b6ff3c' }),
    steps: make('Small, big, small', 'Every second line is large', 'short', 'this is how it really works', 'plain', 92, 'slide', { shadow: soft, stack: 'steps', accent: '#4fd8ff', inParts: lines() }),
    poster: make('Poster', 'Narrow capitals packed into a poster', 'short', 'THE GREAT SUMMER SALE', 'plain', 104, 'stampWords', { font: 'Impact', letters: 'upper', spacing: 0.02, stack: 'block', accent: '#ffd23f', stroke: 0.035, line: 1.12, inParts: words(0.35, 0.5) }),
    blackPoster: make('Dark poster', 'A packed block on black', 'short', 'WE ARE OPEN NOW', 'plain', 78, 'grow', { font: 'Bahnschrift', letters: 'upper', stack: 'block', accent: '#ffd23f', bubble: bubble('square', '#0f1114') }),
    tiltedBlock: make('Tilted block', 'A block that leans to the side', 'short', 'You will not believe it', 'plain', 88, 'springWords', { angle: -7, letters: 'upper', stack: 'block', accent: '#ff8a1f', stroke: 0.09, inParts: words(0.4, 0.65) }),
    bookKey: make('Slanted key word', 'Book letters, the key word is large, slanted and golden', 'short', 'the ART of waiting', 'plain', 88, 'fade', { font: 'Georgia', italic: true, stack: 'key', keys: true, accent: '#ffd98a', highlightColor: '#ffd98a', shadow: soft }),
    quietSteps: make('Quiet steps', 'Small and large lines in white', 'short', 'some days are simply better', 'plain', 84, 'slotLines', { font: 'Segoe UI', stack: 'steps', accent: white, shadow: soft, inParts: lines(0.5, 0.5) }),
    pinkEnding: make('Pink ending', 'The last word is large and pink', 'short', 'guess who is BACK', 'plain', 90, 'whip', { font: 'Trebuchet MS', stack: 'last', accent: '#ff4fa3', stroke: 0.08, inParts: lines(0.35, 0.4) }),
    hardBlock: make('Block with shadow', 'Thick stacked letters with a hard shadow', 'short', 'BIG news for everybody', 'plain', 86, 'stamp', { font: 'Arial Black', letters: 'upper', stack: 'block', accent: '#35e0a1', stroke: 0.04, shadow: shadow(0.08), inParts: lines(0.35, 0.4) }),
    keyBox: make('Large word in a box', 'The key word is large, the spoken one has a box', 'short', 'never do THAT again', 'reel', 88, 'pop', { stack: 'key', keys: true, keyScale: 110, ...spoken('#ff3d5a', 'box') })
  },
  Colorful: {
    sunsetFlow: make('Sunset', 'From pink to orange', 'few', 'Summer FEELING', 'plain', 114, 'pop', { gradient: { colors: ['#ff3d81', '#ffb02e'], angle: 180 }, stroke: 0.05, outline: '#3b0f2b' }),
    ocean: make('Ocean', 'From light to deep blue', 'few', 'Into the blue', 'plain', 114, 'wave', { gradient: { colors: ['#9ff6ff', '#2a7bff'], angle: 180 }, stroke: 0.05, outline: '#071a3d', inParts: letters() }),
    candy: make('Candy', 'Pink and violet with a white edge', 'few', 'Sweet like THIS', 'plain', 110, 'jelly', { gradient: { colors: ['#ff5fb0', '#a14bff'], angle: 120 }, stroke: 0.1, outline: white, shadow: shadow(0.05, 0.1, '#3a1450', 0.6, 90) }),
    lemon: make('Lemon and lime', 'From yellow to green', 'few', 'Fresh every day', 'plain', 114, 'slotUp', { gradient: { colors: ['#fff23d', '#3dff7a'], angle: 90 }, stroke: 0.06, outline: '#0d2b14', inParts: letters() }),
    threeColors: make('Three colors', 'A block in three bright colors', 'short', 'LIFE in full color', 'plain', 88, 'grow', { letters: 'upper', stack: 'block', gradient: { colors: ['#ff4d6d', '#ffd23f', '#36d1ff'], angle: 100 }, stroke: 0.05, outline: '#1a1033' }),
    northLights: make('Northern lights', 'Green and violet like the sky in the north', 'few', 'Look at the sky', 'aurora', 114, 'fade', { inParts: letters(0.5, 0.8) }),
    paintBlocks: make('Color blocks', 'Every letter in hard colors', 'few', 'Play it LOUD', 'colorBlocks', 112, 'popcorn', { inParts: letters(0.4, 0.8, 'mixed') }),
    glossy: make('Glossy', 'Pink letters that shine like plastic', 'few', 'Pretty in pink', 'glossy', 114, 'jelly'),
    party: make('Party', 'White letters with confetti in them', 'few', 'HAPPY birthday', 'confetti', 114, 'bounce'),
    mintWord: make('Mint', 'One fresh word at a time', 'one', 'fresh', 'mint', 170, 'elastic')
  },
  Handwriting: {
    pen: make('White pen', 'Written by hand, line by line', 'short', 'Notes from today', 'plain', 88, 'wipeRight', { font: 'Segoe Print', shadow: soft, inParts: whole(0.5) }),
    yellowInk: make('Yellow ink', 'Loose letters in yellow', 'short', 'a little idea', 'plain', 112, 'typeBlock', { font: 'Ink Free', color: '#ffe45c', stroke: 0.035, outline: '#2a2200', inParts: whole(0.5) }),
    letterScript: make('Letter', 'Fine joined writing', 'lines', 'With love, from home', 'plain', 86, 'wipeRight', { font: 'Segoe Script', color: '#fff6e8', shadow: soft, inParts: whole(0.6) }),
    kidsMarker: make('Thick marker', 'Round letters of a marker, the key word in pink', 'short', 'my FAVORITE place', 'plain', 98, 'pop', { font: 'MV Boli', stroke: 0.07, outline: '#1e2a5a', keys: true, highlightColor: '#ff7ab8', keyScale: 120 }),
    board: make('Blackboard', 'Chalk on a green board', 'short', 'Today we learn', 'chalk', 90, 'typeBlock', { inParts: whole(0.6) }),
    school: make('School book', 'Blue ink on lined paper', 'short', 'Homework is done', 'schoolBook', 84, 'fade'),
    pinkMarker: make('Text marker', 'Words under a pink text marker', 'short', 'This part matters', 'highlighter', 92, 'wipeRight', { inParts: whole(0.4) }),
    handDrawn: make('Drawn frame', 'A frame drawn by hand', 'few', 'Look HERE', 'plain', 92, 'grow', { font: 'Segoe Print', bubble: bubble('handFrame', '#ffd84d'), shadow: soft }),
    pageOfBook: make('Notebook page', 'Loose letters on a page of a notebook', 'short', 'Dear diary, today', 'plain', 88, 'unroll', { font: 'Ink Free', color: '#24324f', bubble: bubble('notebook', white), inParts: whole(0.35) }),
    hearts: make('With heart', 'Joined red letters with a white edge', 'few', 'You and me', 'love', 108, 'pop', { loop: { kind: 'heartbeat', duration: 1.2 } })
  },
  Film: {
    trailer: make('Trailer', 'Wide thin capitals that become sharp', 'lines', 'THIS SUMMER', 'plain', 72, 'focusLetters', { font: 'Segoe UI', bold: false, letters: 'upper', spacing: 0.28, shadow: soft, inParts: letters(0.8, 0.85) }),
    slantedFilm: make('Voice in the dark', 'Slanted lines for a voice that is not seen', 'lines', 'I knew she was right.', 'plain', 76, 'fade', { font: 'Georgia', bold: false, italic: true, shadow: soft }),
    goldTrailer: make('Golden titles', 'Wide capitals in gold', 'short', 'A TRUE STORY', 'plain', 76, 'fade', { font: 'Constantia', letters: 'upper', spacing: 0.16, stroke: 0.04, outline: '#2b1a05', gradient: { colors: ['#fff0b8', '#d69a2d'], angle: 180 }, shadow: soft, inParts: letters(0.6, 0.85) }),
    documentary: make('Documentary', 'Calm lines, the key word in yellow', 'lines', 'Deep in the RAIN forest', 'plain', 80, 'fade', { font: 'Franklin Gothic Medium', keys: true, highlightColor: '#ffd23f', stroke: 0.035 }),
    scary: make('Scary', 'Letters that tremble', 'few', 'Do NOT open it', 'spooky', 112, 'flicker', { loop: { kind: 'shiver', duration: 0.5 } }),
    strip: make('Film strip', 'White letters on a strip of film', 'short', 'Scene one, take two', 'plain', 78, 'wipeRight', { font: 'Bahnschrift', bubble: bubble('filmStrip', '#ffffff'), inParts: whole(0.4) }),
    future: make('Future', 'Thin blue letters that are decoded', 'short', 'SYSTEM ONLINE', 'plain', 84, 'decode', { font: 'Bahnschrift Light', bold: false, letters: 'upper', color: '#c9f6ff', spacing: 0.12, glow: { color: '#19b8ff', size: 0.35 }, inParts: whole(0.6) }),
    credits: make('Credits', 'A small line above a large one', 'short', 'directed by nobody', 'plain', 80, 'fade', { font: 'Cambria', stack: 'steps', accent: white, shadow: soft, inParts: lines(0.6, 0.4) }),
    smoky: make('Smoke', 'Letters that come out of smoke', 'few', 'Gone with the wind', 'smoke', 112, 'blur', { inParts: letters(0.7, 0.8, 'mixed') })
  },
  News: {
    breaking: make('Breaking news', 'White capitals on red', 'short', 'JUST IN: big news', 'breaking', 96, 'wipeRight', { letters: 'upper', inParts: whole(0.3) }),
    frontPage: make('Front page', 'The headline of an old newspaper', 'short', 'Man bites dog', 'headline', 92, 'stamp', { inParts: whole(0.35) }),
    live: make('On air', 'A red light that says live', 'short', 'Live from Cairo', 'onAir', 92, 'openMiddle', { inParts: whole(0.35) }),
    whiteRed: make('Red line', 'Dark letters on white with a red line', 'lines', 'What we know so far', 'redLine', 86, 'wipeRight', { inParts: whole(0.35) }),
    blueReport: make('Report', 'A blue bar, the key word in yellow', 'lines', 'Prices RISE again', 'plain', 70, 'wipeRight', { font: 'Franklin Gothic Medium', bubble: bubble('square', '#0a3a8c'), keys: true, highlightColor: '#ffd23f', inParts: whole(0.35) }),
    quote: make('Quote', 'Slanted book letters beside a red line', 'lines', '“We had no choice.”', 'plain', 76, 'fade', { font: 'Georgia', italic: true, bold: false, bubble: bubble('sideBar', '#ff3b3b'), shadow: soft }),
    twoTone: make('Two bars', 'A red and a dark bar', 'lines', 'Weather and traffic', 'twoToneBar', 86, 'openFlat', { inParts: whole(0.35) }),
    score: make('Score board', 'Yellow lights of a stadium', 'short', 'HOME 2 GUEST 1', 'scoreBoard', 90, 'splitFlap', { inParts: whole(0.5) })
  },
  Comic: {
    hero: make('Super hero', 'Yellow letters with a red shadow', 'few', 'Save the DAY', 'hero', 112, 'stamp', { letters: 'upper', inParts: whole(0.3) }),
    manga: make('Manga', 'Black letters with a thick white edge', 'few', 'NANI what now', 'manga', 112, 'shake'),
    printDots: make('Printed dots', 'Red letters printed in dots', 'few', 'POW right there', 'halftone', 122, 'stamp', { letters: 'upper', inParts: whole(0.3) }),
    storyBox: make('Story box', 'A yellow box as in a comic book', 'short', 'Meanwhile, at home', 'comicBox', 86, 'grow'),
    shout: make('Shout', 'A bubble with teeth for loud words', 'few', 'STOP it now', 'plain', 74, 'shake', { font: 'Comic Sans MS', color: dark, letters: 'upper', bubble: bubble('shout', white) }),
    thinking: make('Thinking', 'A cloud for thoughts', 'few', 'what if we', 'plain', 72, 'grow', { font: 'Comic Sans MS', color: '#24324f', bubble: bubble('cloud', white) }),
    burst: make('Explosion', 'Words in a yellow star', 'few', 'WOW so good', 'plain', 72, 'grow', { font: 'Impact', color: '#d3122b', letters: 'upper', bubble: bubble('burst', '#ffe14d') }),
    funny: make('Funny', 'Round letters that jump, in white and pink', 'few', 'That was FUN', 'plain', 106, 'popcorn', { font: 'Comic Sans MS', stroke: 0.1, outline: '#5b2bd9', inParts: letters(0.4, 0.8), ...spoken('#ff9bd2') }),
    speedLines: make('Fast lines', 'Lines of speed behind the words', 'few', 'Go go GO', 'plain', 94, 'skid', { italic: true, letters: 'upper', bubble: bubble('speedLines', '#ff3b30'), inParts: whole(0.35) })
  },
  Retro: {
    eighties: make('Eighties', 'Pink and blue as on an old cassette', 'few', 'Back to 1985', 'plain', 112, 'wipeRight', { italic: true, letters: 'upper', gradient: { colors: ['#6ff0ff', '#ff5fd2'], angle: 180 }, stroke: 0.06, outline: '#2a0a52', glow: { color: '#c63dff', size: 0.25 }, inParts: whole(0.4) }),
    videoTape: make('Video tape', 'The letters of an old camera', 'lines', 'PLAY  12:30 AM', 'tape', 92, 'oldTv', { letters: 'upper', inParts: whole(0.35) }),
    seventies: make('Seventies', 'Round letters in brown and orange', 'few', 'Peace and love', 'seventies', 112, 'swing'),
    typewriter: make('Typewriter', 'Typed on old paper', 'short', 'Dear Sir or Madam', 'typed', 88, 'typeCursor'),
    pixels: make('Pixel box', 'A box of pixels from an old game', 'short', 'PRESS START', 'plain', 76, 'typeBlock', { font: 'Lucida Console', color: dark, letters: 'upper', bubble: bubble('pixel', white), inParts: whole(0.5) }),
    diner: make('Diner', 'The joined letters of an old sign', 'few', 'Coffee and cake', 'diner', 104, 'neonOn', { inParts: letters(0.5, 0.6, 'mixed') }),
    rubberStamp: make('Rubber stamp', 'Red ink, a little turned', 'few', 'APPROVED by me', 'stamp', 100, 'stamp', { angle: -6, letters: 'upper', inParts: whole(0.3) }),
    oldPoster: make('Old poster', 'Cream letters with a long shadow', 'few', 'Since 1962', 'retro', 112, 'rise'),
    labelMaker: make('Label', 'White letters pressed into red tape', 'short', 'DO NOT TOUCH', 'label', 90, 'typeBlock', { letters: 'upper', inParts: whole(0.4) })
  },
  Elegant: {
    invitation: make('Invitation', 'Fine letters of an invitation', 'lines', 'You are invited', 'invitation', 98, 'fade', { inParts: words(0.7, 0.6) }),
    fashion: make('Fashion', 'Large thin capitals with air', 'short', 'THE NEW COLLECTION', 'plain', 78, 'slotLines', { font: 'Cambria', bold: false, letters: 'upper', spacing: 0.14, stack: 'steps', accent: white, shadow: soft, inParts: lines(0.6, 0.5) }),
    softBook: make('Soft book', 'Slanted book letters, key words in gold', 'lines', 'A moment of PEACE', 'plain', 82, 'fade', { font: 'Palatino Linotype', bold: false, italic: true, keys: true, highlightColor: '#ffd98a', shadow: soft, inParts: words(0.6, 0.65) }),
    pearl: make('Pearl', 'White letters that shine softly', 'few', 'Pure and simple', 'plain', 104, 'fade', { font: 'Constantia', gradient: { colors: ['#ffffff', '#cfd8ea'], angle: 180 }, shadow: soft, inParts: letters(0.6, 0.85) }),
    goldBook: make('Golden book', 'Book letters from light to dark gold', 'few', 'The golden hour', 'plain', 104, 'lightPass', { font: 'Georgia', stroke: 0.03, outline: '#2b1a05', gradient: { colors: ['#fff3c4', '#e0a63a'], angle: 180 }, shadow: soft, inParts: letters(0.6, 0.8) }),
    silk: make('Silk', 'Slanted letters in soft rose', 'short', 'Soft as silk', 'plain', 92, 'fade', { font: 'Palatino Linotype', italic: true, color: '#ffdcd6', shadow: shadow(0.03, 0.2, '#4a1020', 0.9, 90), inParts: words(0.6, 0.6), ...spoken('#ff9c94') }),
    paperCard: make('Paper card', 'Dark book letters on warm paper', 'short', 'A table for two', 'plain', 80, 'fade', { font: 'Constantia', color: '#3a2a1c', bubble: bubble('square', '#f7efe0') }),
    fineFrame: make('Fine frame', 'Two thin lines around the words', 'short', 'House of coffee', 'plain', 76, 'fade', { font: 'Georgia', bold: false, color: '#ffe9c2', bubble: bubble('doubleFrame', '#ffd98a'), shadow: soft })
  },
  Arabic: {
    arPunch: make('Strong', 'Two or three thick words, the spoken one in yellow', 'few', 'استنى لحد الآخر', 'reel', 118, 'pop', { ...spoken('#ffe03d') }),
    arBox: make('Moving box', 'A red box goes from word to word', 'short', 'ركز في كل كلمة', 'reel', 96, 'none', { stroke: 0.07, ...spoken('#ff2d55', 'box') }),
    arKey: make('Big word', 'The word that matters is large and green', 'short', 'السر كله في الصبر', 'reel', 92, 'pop', { stack: 'key', keys: true, accent: '#5dff8f', highlightColor: '#5dff8f' }),
    arBlock: make('Arabic block', 'Lines of different sizes in white and orange', 'short', 'أول مرة في حياتي أشوف كده', 'plain', 92, 'slotLines', { stack: 'block', accent: '#ffb02e', stroke: 0.07, inParts: lines(0.4, 0.55) }),
    arGold: make('Arabic gold', 'Golden letters, one after another', 'few', 'من ذهب', 'goldBlock', 114, 'fade', { inParts: words(0.5, 0.6) }),
    arClear: make('Clear lines', 'Whole lines in plain letters', 'lines', 'كلام واضح وسهل', 'plain', 82, 'fade', { font: 'Tahoma', stroke: 0.05 }),
    arKaraoke: make('Arabic karaoke', 'The line fills with color from the right', 'short', 'غني معايا الليلة', 'plain', 104, 'fade', { font: 'Tahoma', color: '#fff1cf', stroke: 0.07, outline: '#0c3a26', ...spoken('#ff9f1c', 'karaoke') }),
    arGlow: make('Night in Cairo', 'White letters in warm light', 'few', 'سهرة في القاهرة', 'plain', 108, 'flicker', { glow: { color: '#ff9a1f', size: 0.55 } }),
    arLantern: make('Lantern', 'Warm letters on a dark blue sky', 'short', 'رمضان كريم', 'lantern', 94, 'grow'),
    arMosaic: make('Mosaic', 'Letters of blue and green tiles', 'few', 'فن من زمان', 'mosaic', 112, 'rise', { inParts: words(0.45, 0.6) }),
    arBook: make('Old book', 'Brown ink on old paper', 'lines', 'يحكى أن رجلا', 'manuscript', 92, 'fade'),
    arMoon: make('Moonlight', 'Fine letters in pale light', 'lines', 'ليلة هادية وقمر', 'moonlight', 104, 'fade', { inParts: words(0.6, 0.6) }),
    arNews: make('Arabic news', 'White letters on red', 'short', 'خبر عاجل الآن', 'breaking', 92, 'wipeLeft', { inParts: whole(0.35) }),
    arTicket: make('Offer', 'Dark letters on a yellow label', 'few', 'خصم كبير النهاردة', 'plain', 88, 'bounce', { color: dark, bubble: bubble('round', '#ffd23f'), ...spoken('#c4122b') })
  },
  'Two languages': {
    twoClassic: make('Two lines', 'The translation is smaller and yellow', 'short', 'I missed this place', 'reel', 88, 'pop', { second: { place: 'below', size: 68, color: '#ffe03d' }, sampleSecond: 'وحشني المكان ده' }),
    twoFilm: make('Subtitles', 'Quiet lines in two languages for a film', 'lines', 'Where were you?', 'plain', 74, 'fade', { font: 'Segoe UI', shadow: soft, second: { place: 'below', size: 80, color: '#ffe9a8' }, sampleSecond: 'كنت فين؟' }),
    twoAbove: make('Translation on top', 'The translation stands small above the words', 'short', 'This is my home', 'reel', 92, 'pop', { ...spoken('#5dff9b'), second: { place: 'above', size: 58, color: '#d8e4f2' }, sampleSecond: 'ده بيتي' }),
    twoDark: make('Dark card', 'Both languages on one dark card', 'lines', 'See you tomorrow', 'plain', 72, 'fade', { font: 'Segoe UI', bubble: bubble('round', dark), second: { place: 'below', size: 82, color: '#7dd3fc' }, sampleSecond: 'أشوفك بكرة' }),
    twoWhite: make('White card', 'Dark words, the translation in red', 'short', 'Learn a new word', 'plain', 76, 'grow', { color: dark, bubble: bubble('round', white), second: { place: 'below', size: 75, color: '#d3122b' }, sampleSecond: 'اتعلم كلمة جديدة' }),
    twoBox: make('Spoken word, translated', 'A box follows the words, the translation stays', 'short', 'Listen and repeat', 'reel', 86, 'none', { ...spoken('#7c4dff', 'box'), second: { place: 'below', size: 66, color: '#e6dcff' }, sampleSecond: 'اسمع وكرر' }),
    twoLight: make('Two lights at night', 'Both languages shine in blue', 'short', 'The night is young', 'plain', 86, 'flicker', { glow: { color: '#2d8bff', size: 0.45 }, second: { place: 'below', size: 70, color: '#ffd1f0' }, sampleSecond: 'الليل لسه طويل' }),
    twoBook: make('Book in two languages', 'Fine letters for stories', 'lines', 'It was a cold morning', 'plain', 78, 'fade', { font: 'Georgia', bold: false, color: '#fff6e0', shadow: soft, second: { place: 'below', size: 85, color: '#ffd98a' }, sampleSecond: 'كان صباحا باردا' }),
    twoEqual: make('Equal lines', 'Both languages have the same size', 'short', 'Welcome, friends', 'plain', 78, 'rise', { stroke: 0.08, second: { place: 'below', size: 100, color: '#8dff6a' }, sampleSecond: 'أهلا يا أصحابي' }),
    twoNews: make('Report in two languages', 'A blue bar for both languages', 'lines', 'The bridge is open', 'plain', 68, 'wipeRight', { font: 'Trebuchet MS', bubble: bubble('square', '#0a3a8c'), inParts: whole(0.35), second: { place: 'below', size: 84, color: '#ffd23f' }, sampleSecond: 'الكوبري اتفتح' })
  }
};

export const templateGroups = Object.freeze(Object.keys(groups));
export const captionTemplates = Object.freeze(Object.fromEntries(Object.entries(groups).flatMap(([group, all]) => Object.entries(all).map(([id, look]) => [id, { group, ...look }]))));
