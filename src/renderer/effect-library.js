// More effects: what they are called, their group and what they are for. preset-library.js takes them into its list.
// effect-shaders.js, effect-drawings.js and effect-frames.js draw them.
//   keeps on   it moves for as long as it lasts, so its speed can be changed
//   carries    it moves the whole picture, and what lies under a picture in a row above moves along
//   once       runs from its start to its end in so many seconds, and has no intensity
//   whole      belongs on the whole video
//   best       the moment that its card shows
const [keeps, carries, fixed, whole] = [{ paced: true }, { carries: true }, { adjustable: false }, { whole: true }];
const once = (length) => ({ length, adjustable: false });
const group = (name, items) => Object.entries(items).map(([id, [label, detail, ...more]]) => [id, Object.freeze({ name: label, group: name, detail, adjustable: true, ...Object.assign({}, ...more) })]);

export const moreEffects = Object.fromEntries([
  ...group('Motion', {
    quake: ['Earthquake', 'Hard shaking that does not stop', keeps, carries],
    dizzy: ['Dizzy', 'Seeing double, slowly turning', keeps, carries],
    heartbeat: ['Heartbeat', 'Two beats and a red edge', keeps, carries],
    punches: ['Zoom steps', 'Jumps closer three times, then back', keeps, carries],
    swipePast: ['Swipe past', 'The picture rushes by to the side', keeps, carries],
    rollPast: ['Roll past', 'The picture rolls down like loose film', keeps, carries],
    echo: ['Echo', 'Larger copies fade around it', keeps, carries],
    slam: ['Slam', 'Falls in from close up and shakes', carries, { length: 0.9, best: 0.2 }],
    stopMotion: ['Stop motion', 'Small jumps, as if moved by hand', keeps, carries],
    bumpyRide: ['Bumpy ride', 'Hops like a car on a bad road', keeps, carries],
    slowTwist: ['Slow twist', 'Turns and comes closer across the layer', carries],
    tiltCard: ['Tilting card', 'The picture turns in space like a card', keeps, carries]
  }),
  ...group('Blur', {
    spinBlur: ['Spin blur', 'Turns around a sharp middle', carries],
    fallBlur: ['Falling blur', 'Streaks up and down', carries],
    lensBlur: ['Lens blur', 'Soft, with bright round spots', carries],
    focusHunt: ['Finding focus', 'Goes soft and sharp again', keeps],
    miniature: ['Toy world', 'A sharp strip and strong color make things look tiny'],
    frosted: ['Frosted glass', 'Seen through rough glass'],
    ribbed: ['Ribbed glass', 'Seen through upright glass ribs', carries],
    heartLights: ['Heart lights', 'Bright spots become hearts', keeps],
    starLights: ['Star lights', 'Bright spots become stars', keeps],
    censor: ['Hidden middle', 'Square dots over the middle only']
  }),
  ...group('Distortion', {
    bulge: ['Bulge', 'The middle swells', keeps, carries],
    pinch: ['Pinch', 'The middle is pulled in', keeps, carries],
    whirlpool: ['Whirlpool', 'The middle turns like water in a sink', keeps, carries],
    funMirror: ['Funny mirror', 'Wide here, thin there', keeps, carries],
    liquid: ['Liquid', 'The picture flows like paint', keeps, carries],
    rings: ['Water rings', 'Rings run out from the middle', keeps, carries],
    brokenGlass: ['Broken glass', 'Cracks run out from one hit'],
    heatHaze: ['Heat haze', 'Hot air shimmers', keeps, carries]
  }),
  ...group('Lens', {
    colorEdges: ['Color edges', 'Red and blue rims, like a cheap lens'],
    flare: ['Lens flare', 'Sun in the lens, with rings', keeps],
    streaks: ['Blue streaks', 'Bright spots pull long blue lines'],
    prismCopies: ['Prism', 'Colored copies around the middle', keeps],
    crystal: ['Crystal', 'Seen through cut glass', keeps],
    magnifier: ['Magnifying glass', 'A lens wanders over the picture', keeps],
    binoculars: ['Binoculars', 'Two round holes', keeps, fixed],
    keyhole: ['Keyhole', 'A look through a door', keeps],
    photoCamera: ['Photo camera', 'Focus marks and settings', keeps, fixed],
    nightVision: ['Night vision', 'Green and grainy', keeps],
    heatPicture: ['Heat picture', 'Bright is hot, dark is cold'],
    xray: ['X-ray', 'Reversed, in cold blue']
  }),
  ...group('Light', {
    coolLeak: ['Cool light leak', 'Blue and violet light drifts in', keeps],
    lowSun: ['Low sun', 'Golden light from the side', keeps],
    windowLight: ['Window light', 'Sun through a window', keeps],
    blindsLight: ['Blinds', 'Stripes of sun and shade', keeps],
    leafShadows: ['Leaf shadows', 'Shade under a tree', keeps],
    waterLight: ['Water light', 'Bright lines as in a pool', keeps],
    shineThrough: ['Shine through', 'Bright parts throw rays', keeps],
    glitter: ['Glitter', 'Bright parts twinkle', keeps],
    pearl: ['Pearl', 'Soft rainbow colors on everything', keeps],
    neonRoom: ['Neon room', 'Pink light from the left, blue from the right', keeps],
    fairyLights: ['Fairy lights', 'Two strings of small lamps', keeps],
    mirrorBall: ['Mirror ball', 'Spots of light wander past', keeps],
    lasers: ['Lasers', 'Beams sweep through the dark', keeps],
    police: ['Police lights', 'Red and blue in turn', keeps],
    photographers: ['Camera flashes', 'Flashes go off in the crowd', keeps],
    passingLights: ['Passing lights', 'Street lamps seen from a car', keeps],
    candle: ['Candle light', 'Warm, dark and flickering', keeps]
  }),
  ...group('Weather', {
    blizzard: ['Snowstorm', 'Thick snow from the side', keeps],
    rainGlass: ['Rain on glass', 'Drops run down a window', keeps],
    fog: ['Fog', 'White fog drifts through', keeps],
    frost: ['Frost', 'Ice grows in from the edges'],
    lightning: ['Thunderstorm', 'Dark sky and lightning', keeps, { best: 1.43 }],
    sandstorm: ['Sandstorm', 'Orange dust flies past', keeps],
    rainbow: ['Rainbow in the sky', 'A bow across the sky']
  }),
  ...group('Nature', {
    autumn: ['Autumn leaves', 'Red and yellow leaves fall', keeps],
    dandelion: ['Dandelion', 'White seeds float past', keeps],
    feathers: ['Feathers', 'White feathers sink down', keeps],
    butterflies: ['Butterflies', 'Colorful wings fly past', keeps],
    bubbles: ['Soap bubbles', 'Shiny bubbles rise', keeps],
    fireflies: ['Fireflies', 'Small lights in the dusk', keeps],
    starSky: ['Starry sky', 'Night and stars from above', keeps],
    meteors: ['Shooting stars', 'Bright trails cross the sky', keeps],
    aurora: ['Northern lights', 'Green curtains of light', keeps],
    deepSea: ['Deep sea', 'Blue water with light from above', keeps],
    flames: ['Flames', 'Fire burns along the bottom', keeps],
    smoke: ['Smoke', 'Grey smoke rises', keeps]
  }),
  ...group('Party', {
    streamers: ['Streamers', 'Curled paper falls', keeps],
    balloons: ['Balloons', 'Colored balloons rise', keeps],
    goldRain: ['Gold rain', 'Gold dust that glints', keeps],
    sparkler: ['Fountain of sparks', 'Sparks shoot up from below', keeps],
    flyingStars: ['Flying stars', 'Stars fly out of the middle', keeps],
    lanterns: ['Lanterns', 'Glowing lanterns hang from above', keeps],
    crescents: ['Moons and stars', 'Golden moons and stars sink down', keeps],
    notes: ['Music notes', 'Colored notes rise', keeps],
    smileys: ['Smileys', 'Yellow faces fall', keeps],
    money: ['Money rain', 'Green notes flutter down', keeps]
  }),
  ...group('Retro', {
    smallFilm: ['Small film', 'Home film with a hole at the side', keeps],
    filmStrip: ['Film strip', 'Holes run along the top and bottom', keeps, fixed],
    filmBurn: ['Film burn', 'Orange light eats into the film', keeps],
    silentFilm: ['Silent film', 'Grey, dark corners, flicker', keeps],
    oldPhoto: ['Old photo', 'Brown, folded and worn'],
    dateStamp: ['Date stamp', 'An orange date, as on prints from the 90s'],
    wornTape: ['Worn tape', 'Smeared color, noise and lines', keeps],
    pausedTape: ['Paused tape', 'Noise bands and the word PAUSE', keeps],
    pictureTube: ['Picture tube', 'Close to an old, round screen'],
    amberScreen: ['Amber screen', 'An early computer, one color', keeps],
    handheldGame: ['Pocket game', 'Four greens, big dots'],
    eightBit: ['Game console', 'Big dots in few bright colors'],
    photocopy: ['Photocopy', 'Hard black and white with dirt'],
    newspaper: ['Newspaper', 'Black print dots on grey paper']
  }),
  ...group('Glitch', {
    tornShift: ['Torn picture', 'Strips tear off and jump', keeps],
    meltPixels: ['Melting pixels', 'Colors run down in lines', keeps, carries],
    badSignal: ['Bad signal', 'Blocks get stuck and change color', keeps],
    lostSync: ['Lost picture', 'Slanted and rolling, as with a bad antenna', keeps, carries],
    interlace: ['Split lines', 'Every second line slides away', keeps],
    hologram: ['Hologram', 'Blue light with fine lines', keeps],
    codeRain: ['Code rain', 'Green signs fall down', keeps]
  }),
  ...group('Drawing', {
    oil: ['Oil paint', 'Thick strokes and full color'],
    watercolor: ['Watercolor', 'Light paint on white paper'],
    inkWash: ['Ink wash', 'Black ink and water'],
    coloredPencil: ['Colored pencils', 'Color strokes on paper'],
    hatching: ['Ink strokes', 'Shade made of crossed lines'],
    chalk: ['Chalk', 'Drawn on a green board'],
    blueprint: ['Blueprint', 'White lines on blue'],
    popArt: ['Pop art', 'Four times, in loud colors'],
    halftone: ['Color print', 'Dots of three inks'],
    twoInks: ['Two inks', 'Pink and blue-green, printed a little off'],
    paperCut: ['Cut paper', 'Layers of colored paper'],
    stainedGlass: ['Stained glass', 'Bright pieces in black lead'],
    triangles: ['Triangles', 'Flat triangles of color'],
    bricks: ['Toy bricks', 'Built from small bricks'],
    ledWall: ['Wall of lamps', 'Round colored lamps on black'],
    letters: ['Letters', 'Made of small signs'],
    crossStitch: ['Cross-stitch', 'Sewn on cloth'],
    woven: ['Woven', 'Thick threads, over and under'],
    relief: ['Stone relief', 'Cut into pale stone'],
    goldStatue: ['Gold', 'Everything made of gold', keeps],
    contours: ['Map lines', 'Lines of equal brightness', keeps]
  }),
  ...group('One color', {
    onlyRed: ['Only red', 'Everything else turns grey'],
    onlyGreen: ['Only green', 'Everything else turns grey'],
    onlyBlue: ['Only blue', 'Everything else turns grey']
  }),
  ...group('Split', {
    onBlur: ['Small on blur', 'The picture floats on a soft copy', keeps],
    roundOnBlur: ['Round on blur', 'A round picture on a soft copy', keeps],
    closeUps: ['Closer and closer', 'Three strips, each nearer', keeps, carries, fixed],
    diagonal: ['Diagonal', 'A close-up in the other half', carries, fixed],
    columns: ['Columns', 'Mirrored strips side by side', carries, fixed],
    colorTiles: ['Colored tiles', 'Six times, colors change on the beat', keeps, carries],
    wallScreens: ['Wall of screens', 'Many screens that switch', keeps, carries, fixed],
    honeycomb: ['Honeycomb', 'Six-sided windows', keeps, carries],
    starKaleido: ['Star kaleidoscope', 'Twelve turning mirrors', keeps, carries, fixed],
    lake: ['Lake', 'The lower part mirrors the upper', keeps, carries],
    tunnel: ['Endless tunnel', 'The picture inside the picture', keeps, carries]
  }),
  ...group('Frames', {
    thinLine: ['Thin line', 'A white line inside the edge'],
    roundedCard: ['Round corners', 'On a bright color run'],
    neonFrame: ['Neon frame', 'Two glowing tubes', keeps],
    goldFrame: ['Gold frame', 'As in a museum'],
    flowers: ['Flowers', 'Blossoms in the corners'],
    tornPaper: ['Torn paper', 'A ripped white edge'],
    tapedPhoto: ['Taped photo', 'Stuck on with tape', fixed],
    notebook: ['Notebook', 'Clipped to a lined page', fixed],
    stamp: ['Postage stamp', 'With teeth and a postmark', fixed],
    darkroom: ['Film border', 'The black edge of a negative', fixed],
    phone: ['Phone', 'On the screen of a phone', fixed],
    browser: ['Browser window', 'With a bar for the address', fixed],
    tvSet: ['Television set', 'With knobs and an antenna', keeps, fixed]
  }),
  ...group('Intro and outro', {
    countdown: ['Film countdown', '3, 2, 1 as in an old cinema', once(3)],
    shutterIn: ['Shutter opens', 'Six blades, like a camera', once(0.8)],
    shutterOut: ['Shutter closes', 'Six blades, like a camera', once(0.8)],
    wakeUp: ['Eyes open', 'Blinks twice, then sees', once(2)],
    fallAsleep: ['Eyes close', 'Blinks, then dark', once(2), { best: 0.5 }],
    tubeOn: ['TV on', 'A line of light opens up', once(0.7), { best: 0.52 }],
    tubeOff: ['TV off', 'Shrinks to a line and a dot', once(0.6), { best: 0.13 }],
    searchlight: ['Searchlight', 'A round light searches, then opens', once(2.4)],
    barsOpen: ['Bars open', 'Black slides away up and down', once(1.2)],
    tilesIn: ['Tiles in', 'Black squares shrink away', once(1.2)],
    tilesOut: ['Tiles out', 'Black squares grow', once(1.2)],
    pixelsIn: ['Pixels in', 'From big dots to the picture', once(1)],
    pixelsOut: ['Pixels out', 'The picture falls into big dots', once(1)],
    whiteIn: ['From white', 'White turns into the picture', once(1)],
    whiteOut: ['To white', 'The picture turns white', once(1)],
    colorIn: ['Color comes', 'From grey to full color', once(2)],
    colorOut: ['Color goes', 'From full color to grey', once(2)],
    inkIn: ['Ink opens', 'The picture spreads like ink', once(1.6)]
  }),
  ...group('Progress', {
    progressParts: ['Progress in parts', 'Eight pieces fill up at the top', whole],
    progressRing: ['Progress ring', 'A circle in the corner closes', whole],
    progressFrame: ['Progress frame', 'A line runs once around the picture', whole],
    progressSide: ['Progress at the side', 'A bar grows upward', whole],
    progressNumber: ['Progress in percent', 'Counts from 0 to 100', whole],
    progressPlayer: ['Player bar', 'Time, a line and a knob', whole],
    progressRunner: ['Rocket', 'Flies along the bottom to the end', whole]
  })
]);
