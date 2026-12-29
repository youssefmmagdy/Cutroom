// More filters. preset-library.js takes them into its list. Each one is a color and, where one is not enough, a grade: colored
// shadows and highlights as film has them, a curve, or single colors that go their own way.
const [cos, sin] = [Math.cos, Math.sin];
// The way to a color on the wheel in degrees: 0 red, 30 orange, 50 gold, 120 green, 180 blue-green, 220 blue, 280 violet, 330 pink.
const tone = ([degrees, reach, level = 0]) => ({ x: Number((cos(degrees * Math.PI / 180) * reach).toFixed(4)), y: Number((sin(degrees * Math.PI / 180) * reach).toFixed(4)), level });
const each = (table, make) => Object.fromEntries(Object.entries(table).map(([key, value]) => [key, make(value)]));
// `dark`, `middle` and `bright` are [degrees, how far, lighter or darker]. The names of single colors take [hue, saturation, light].
function gradeOf({ dark, middle, bright, curves, ...colors }) {
  const wheels = each(Object.fromEntries(Object.entries({ shadows: dark, mids: middle, highs: bright }).filter(([, value]) => value)), tone);
  return { ...(curves && { curves }), ...(Object.keys(wheels).length && { wheels }),
    ...(Object.keys(colors).length && { colors: each(colors, ([hue, saturation = 0, light = 0]) => ({ hue, saturation, light })) }) };
}
const group = (name, items) => Object.entries(items).map(([id, [label, detail, color, grade]]) => [id, Object.freeze({ name: label, group: name, detail, color, ...(grade && { grade: gradeOf(grade) }) })]);
const grey = { saturation: 0 };
// Lifts the dark parts and leaves white white. Less contrast would make white grey.
const pale = (lift) => ({ all: [[0, lift], [0.5, Number((0.5 + lift * 0.62).toFixed(4))], [1, 1]] });

export const moreFilters = Object.fromEntries([
  ...group('Bright', {
    lemonade: ['Lemonade', 'Sunny yellow light, fresh color', { saturation: 1.35, light: 1.3 }, { bright: [60, 0.75], dark: [130, 0.3], yellow: [0.1, 0.35, 0.1] }],
    morning: ['Morning sun', 'Rosy light, blue shade', { saturation: 1.25, light: 1.26 }, { bright: [12, 0.62], dark: [235, 0.75, 0.08] }],
    milk: ['Milk', 'Creamy white, pale shade', { saturation: 0.7, light: 1.28 }, { curves: pale(0.3), bright: [45, 0.3] }],
    iceClear: ['Clear ice', 'Cold, bright and sharp', { contrast: 1.12, saturation: 1.12, warmth: -0.4, light: 1.28, sharpen: 0.25 }, { bright: [190, 0.3] }],
    colorful: ['Colorful', 'Every color as strong as it goes', { contrast: 1.08, saturation: 1.75, light: 1.24 }],
    almostWhite: ['Almost white', 'Flooded with light', { brightness: 1.16, contrast: 0.95, saturation: 1.02, light: 1.55 }],
    tropical: ['Tropical', 'Golden light, blue-green shade', { saturation: 1.4, light: 1.2 }, { bright: [42, 0.35], dark: [180, 0.5], blue: [-0.6, 0.2] }]
  }),
  ...group('Portrait', {
    rosyCheeks: ['Rosy cheeks', 'Fresh color in the face', { light: 1.22, tint: 0.18, saturation: 1.08 }, { red: [0, 0.35, 0.05], orange: [-0.25, 0.1, 0.12] }],
    velvet: ['Velvet', 'Violet shade, warm skin', { contrast: 1.08, light: 1.1 }, { dark: [290, 0.9], bright: [32, 0.35] }],
    bronze: ['Bronze', 'Deep, shining skin', { contrast: 1.24, warmth: 0.14, light: 1 }, { orange: [-0.1, 0.02, -0.14], dark: [20, 0.4], bright: [38, 0.3] }],
    lightSkin: ['Window seat', 'Light, even skin and quiet colors', { contrast: 0.92, saturation: 0.92, light: 1.3 }, { orange: [0, -0.18, 0.28], bright: [200, 0.1] }],
    magazine: ['Magazine', 'Clear contrast, sharp, cool shade', { contrast: 1.24, saturation: 0.94, light: 1.16, sharpen: 0.45 }, { dark: [215, 0.25], bright: [40, 0.12] }],
    wedding: ['Wedding', 'White and soft, pale greens', { contrast: 0.93, light: 1.32, fade: 0.14 }, { bright: [40, 0.26], green: [-0.3, -0.5, 0.2], yellow: [0, -0.3, 0.1] }],
    pinkLight: ['Pink light', 'As if a pink lamp were on', { light: 1.2, saturation: 1.1 }, { bright: [330, 0.55], middle: [330, 0.25] }]
  }),
  ...group('Food', {
    citrus: ['Citrus', 'Bright yellow and orange', { contrast: 1.04, saturation: 1.25, light: 1.26 }, { yellow: [-0.1, 0.45, 0.15], orange: [0, 0.15, 0.08], bright: [56, 0.3], dark: [70, 0.2] }],
    berries: ['Berries', 'Deep red and violet', { contrast: 1.12, saturation: 1.15, light: 1.12 }, { red: [-0.3, 0.45, -0.05], pink: [0, 0.5], purple: [0, 0.5], dark: [305, 0.35] }],
    coffee: ['Coffee', 'Brown shade, creamy light', { contrast: 1.06, saturation: 0.82, light: 1.08 }, { dark: [22, 0.55], middle: [32, 0.22], bright: [45, 0.2] }],
    iceCream: ['Ice cream', 'Pink light, mint shade', { contrast: 0.86, saturation: 1.3, light: 1.32 }, { bright: [325, 0.32], dark: [170, 0.4, 0.05] }],
    spicy: ['Spicy', 'Hot reds and strong contrast', { contrast: 1.18, saturation: 1.4, light: 1.14 }, { bright: [32, 0.42], dark: [0, 0.4] }],
    herbs: ['Herbs', 'Only the greens glow', { contrast: 1.04, light: 1.2 }, { green: [0.15, 0.6, 0.12], yellow: [0.5, 0.35, 0.05], red: [0, -0.1], dark: [130, 0.2] }],
    grill: ['Grill', 'Dark, smoky and warm', { contrast: 1.32, saturation: 1.12, warmth: 0.32, light: 0.92 }, { dark: [18, 0.25, -0.12] }]
  }),
  ...group('Nature', {
    meadow: ['Meadow', 'Juicy green, bright sky', { saturation: 1.2, light: 1.24 }, { yellow: [0.7, 0.35, 0.05], green: [0.1, 0.4, 0.05], blue: [0, 0.2, 0.1] }],
    jungle: ['Jungle', 'Dark, damp greens', { contrast: 1.16, saturation: 1.12, light: 0.98 }, { dark: [155, 0.6], green: [0.5, 0.3, -0.12], yellow: [0.7, 0.1] }],
    mountains: ['Mountains', 'Dark blue sky, clear rock', { contrast: 1.24, saturation: 1.08, warmth: -0.12, light: 1.08, sharpen: 0.35 }, { blue: [0.1, 0.4, -0.3], aqua: [0.3, 0.2, -0.25] }],
    lavender: ['Lavender', 'Violet haze over everything', { contrast: 0.98, saturation: 1.12, light: 1.18 }, { blue: [0.9, 0.3], purple: [0, 0.4], bright: [275, 0.4], dark: [265, 0.4] }],
    desert: ['Desert', 'Sand, heat and a pale sky', { contrast: 1.04, warmth: 0.35, light: 1.14 }, { bright: [40, 0.45], dark: [12, 0.35], blue: [-0.5, -0.35, 0.15], green: [-0.8, -0.2] }],
    moss: ['Moss', 'Olive greens, faded shade', { contrast: 0.96, saturation: 0.86, light: 1.02, fade: 0.2 }, { dark: [105, 0.6], bright: [70, 0.2], green: [-0.4, 0, -0.15], blue: [-0.5, -0.4], aqua: [-0.6, -0.3] }],
    goldenField: ['Golden field', 'Green turns to ripe yellow', { contrast: 1.04, saturation: 1.2, warmth: 0.2, light: 1.2 }, { green: [-1, 0.3, 0.12], yellow: [-0.4, 0.4], bright: [48, 0.25] }]
  }),
  ...group('Sea', {
    lagoon: ['Lagoon', 'Blue becomes clear turquoise', { saturation: 1.22, light: 1.2 }, { blue: [-0.95, 0.4, 0.12], aqua: [0, 0.45, 0.1] }],
    beachDay: ['Beach day', 'Warm sand, light blue water', { brightness: 1.04, contrast: 1.03, saturation: 1.42, light: 1.38 }, { bright: [46, 0.28], dark: [200, 0.5], blue: [-0.45, 0.2, 0.12], aqua: [0, 0.2, 0.1] }],
    deepBlue: ['Deep blue', 'Heavy, dark water', { contrast: 1.16, warmth: -0.32, light: 0.96 }, { blue: [0.15, 0.5, -0.3], aqua: [0.6, 0.4, -0.25], dark: [232, 0.55] }],
    seaGlass: ['Sea glass', 'Pale green-blue, very soft', { saturation: 1.05, light: 1.18 }, { curves: pale(0.2), dark: [170, 0.6], bright: [175, 0.4], blue: [-0.7, 0, 0.1] }],
    coral: ['Coral', 'Orange-red against blue-green', { contrast: 1.06, saturation: 1.25, light: 1.16 }, { red: [0.5, 0.35, 0.08], pink: [0.8, 0.3], blue: [-0.6, 0.25], bright: [12, 0.38], dark: [185, 0.5] }],
    harbor: ['Harbor', 'Grey-blue and calm', { contrast: 1.12, saturation: 0.62, light: 1.02 }, { dark: [215, 0.55], bright: [45, 0.22] }],
    surf: ['Surf', 'Hard sun, white foam', { brightness: 1.03, contrast: 1.26, saturation: 1.35, warmth: -0.12, light: 1.24, sharpen: 0.35 }]
  }),
  ...group('City', {
    concrete: ['Concrete', 'Hard and almost without color', { contrast: 1.28, saturation: 0.35, light: 1.08 }, { dark: [215, 0.22] }],
    subway: ['Subway', 'Green lamps under the ground', { contrast: 1.12, saturation: 0.85, light: 1.04 }, { middle: [115, 0.35], dark: [170, 0.45], bright: [80, 0.25] }],
    yellowCab: ['Yellow cab', 'Only yellow and red stay strong', { contrast: 1.16, light: 1.12 }, { yellow: [0, 0.5, 0.05], orange: [0.1, 0.1], red: [0, 0.3], green: [0, -0.85], aqua: [0, -0.9], blue: [0, -0.9], purple: [0, -0.9] }],
    rainyStreet: ['Rainy street', 'Wet, blue and dim', { contrast: 0.98, saturation: 0.7, light: 0.98, fade: 0.18 }, { middle: [208, 0.4], bright: [200, 0.2] }],
    glassTowers: ['Glass towers', 'Clean, cold and shiny', { contrast: 1.26, saturation: 1.05, light: 1.26, sharpen: 0.3 }, { bright: [195, 0.42], dark: [225, 0.3] }]
  }),
  ...group('Night', {
    cyber: ['Cyber city', 'Violet shade, blue-green light', { contrast: 1.16, saturation: 1.3, light: 1.1 }, { dark: [268, 0.85], bright: [185, 0.55] }],
    streetLamps: ['Street lamps', 'Orange lamps, blue dark', { contrast: 1.1, saturation: 1.1, light: 1.12 }, { dark: [228, 0.75], bright: [32, 0.7] }],
    club: ['Club', 'Pink light in violet dark', { contrast: 1.12, saturation: 1.4, light: 1.1 }, { dark: [282, 0.9], middle: [320, 0.3], bright: [330, 0.5] }],
    emeraldNight: ['Emerald night', 'Green shade, golden lamps', { contrast: 1.12, saturation: 1.05, light: 1.08 }, { dark: [165, 0.85], bright: [55, 0.4] }],
    blueHour: ['Blue hour', 'Just after the sun is gone', { contrast: 1.02, saturation: 1.08, light: 1.12 }, { middle: [230, 0.5], dark: [235, 0.4], bright: [15, 0.35] }],
    redLight: ['Red light', 'Everything in one red lamp', { contrast: 1.12, light: 1.1, matrix: [[0.42, 0.72, 0.16], [0.06, 0.12, 0.03], [0.06, 0.09, 0.05]] }]
  }),
  ...group('Film', {
    softFilm: ['Portrait film', 'Kind to skin, light shadows', { saturation: 1.12, light: 1.2 }, { curves: pale(0.1), bright: [30, 0.42], dark: [190, 0.45], orange: [0, 0, 0.12] }],
    goldFilm: ['Holiday film', 'Golden light, red shade', { contrast: 1.04, saturation: 1.2, light: 1.14, fade: 0.1 }, { bright: [48, 0.6], dark: [345, 0.4] }],
    coolFilm: ['Cool film', 'Blue-green shade, clean whites', { contrast: 1.04, saturation: 0.98, light: 1.12, fade: 0.12 }, { dark: [195, 0.6], bright: [60, 0.12], green: [0.5, -0.1] }],
    crossFilm: ['Wrong bath', 'Yellow light, blue shade, hard', { contrast: 1.22, saturation: 1.25, light: 1.14 }, { bright: [68, 0.75], dark: [228, 0.8] }],
    silverFilm: ['Silver in film', 'Hard, with little color', { contrast: 1.42, saturation: 0.42, light: 1.14 }],
    redFilm: ['Red film', 'From black to red to yellow', { contrast: 1.08, light: 1.14, matrix: [[0.46, 0.8, 0.14], [0.18, 0.42, 0.04], [0.03, 0.06, 0.03]] }],
    oldRoll: ['Forgotten film', 'Violet shade, green light', { contrast: 0.92, saturation: 0.9, light: 1.1, fade: 0.36 }, { bright: [100, 0.75], dark: [300, 0.95, 0.08] }]
  }),
  ...group('Cinema', {
    blockbuster: ['Blockbuster', 'Orange faces, blue-green dark', { contrast: 1.16, saturation: 1.1, light: 1.08 }, { dark: [190, 0.85], bright: [30, 0.5], blue: [-0.6, 0] }],
    western: ['Western', 'Dust, sun and brown shade', { contrast: 1.16, saturation: 0.75, light: 1.1 }, { bright: [44, 0.65], middle: [36, 0.3], dark: [20, 0.4] }],
    spaceShip: ['Space ship', 'Cold blue-green, few colors', { contrast: 1.24, saturation: 0.62, light: 1.08 }, { middle: [190, 0.45], dark: [208, 0.5], bright: [185, 0.2] }],
    loveStory: ['Love story', 'Rosy and a little faded', { contrast: 0.94, saturation: 1.02, light: 1.2, fade: 0.18 }, { bright: [18, 0.42], middle: [340, 0.32], dark: [310, 0.25] }],
    thriller: ['Thriller', 'Sick green, deep shade', { contrast: 1.28, saturation: 0.55, light: 0.94 }, { middle: [130, 0.35], dark: [175, 0.5, -0.05] }],
    fairyTale: ['Fairy tale', 'Golden light, violet shade', { contrast: 1.02, saturation: 1.28, light: 1.16 }, { bright: [50, 0.55], dark: [280, 0.75], green: [0.3, 0.2] }],
    drama: ['Drama', 'Very deep blacks, strong faces', { contrast: 1.5, saturation: 0.92, light: 1.08, highlights: -0.2 }]
  }),
  ...group('Retro', {
    brownYears: ['Brown years', 'Orange-brown and faded', { contrast: 0.96, saturation: 0.88, light: 1.08, fade: 0.28 }, { bright: [45, 0.7], middle: [30, 0.35], dark: [8, 0.5, 0.05] }],
    arcade: ['Arcade', 'Violet shade, blue-green light', { contrast: 1.04, saturation: 1.28, light: 1.12, fade: 0.12 }, { dark: [295, 0.75, 0.04], bright: [180, 0.4] }],
    postcard: ['Postcard', 'Loud color on old paper', { contrast: 1.1, saturation: 1.55, light: 1.14, fade: 0.36 }, { bright: [50, 0.32], blue: [-0.5, 0.1] }],
    earlyColor: ['Early color film', 'Pure red, green and blue', { contrast: 1.12, light: 1.16, matrix: [[1.5, -0.38, -0.12], [-0.16, 1.32, -0.16], [-0.14, -0.2, 1.34]] }],
    tea: ['Tea stains', 'Between brown and color', { contrast: 0.94, saturation: 0.42, light: 1.1, fade: 0.15 }, { bright: [44, 0.6], dark: [28, 0.6, 0.04] }],
    nineties: ['Nineties TV', 'Sharp edges, a green tint', { contrast: 1.22, saturation: 1.25, light: 1.08, sharpen: 0.7 }, { middle: [105, 0.22], dark: [230, 0.3] }]
  }),
  ...group('Black and white', {
    charcoal: ['Charcoal', 'Dark, heavy greys', { ...grey, contrast: 1.22, light: 0.82 }],
    mistGrey: ['Grey mist', 'Pale, no real black', { ...grey, contrast: 0.68, light: 1.14, fade: 0.55 }],
    darkSky: ['Dark sky', 'As with a red lens: blue turns black', { contrast: 1.18, light: 1.08, matrix: [[1.35, 0.1, -0.5], [1.35, 0.1, -0.5], [1.35, 0.1, -0.5]] }],
    lightLeaves: ['Light leaves', 'As with a green lens: leaves glow', { contrast: 1.08, light: 1.14, matrix: [[-0.35, 1.6, -0.3], [-0.35, 1.6, -0.3], [-0.35, 1.6, -0.3]] }],
    warmGrey: ['Warm grey', 'Greys with brown shade', { ...grey, contrast: 1.04, light: 1.12 }, { dark: [28, 0.6], bright: [44, 0.35] }],
    violetGrey: ['Violet grey', 'Violet shade, creamy light', { ...grey, contrast: 1.1, light: 1.1 }, { dark: [278, 0.65], bright: [46, 0.3] }],
    inkBlack: ['Black or white', 'Hardly any grey', { ...grey, light: 1.12 }, { curves: { all: [[0, 0], [0.34, 0.03], [0.62, 0.96], [1, 1]] } }]
  }),
  ...group('Pastel', {
    mint: ['Mint', 'Pale green', { saturation: 1.1, light: 1.24 }, { curves: pale(0.22), middle: [145, 0.45], bright: [145, 0.3] }],
    peachCream: ['Peach cream', 'Pale orange', { saturation: 1.15, light: 1.24 }, { curves: pale(0.22), bright: [12, 0.62], middle: [14, 0.32] }],
    babyBlue: ['Sky pastel', 'Pale blue', { saturation: 1.15, light: 1.24 }, { curves: pale(0.22), middle: [215, 0.45], bright: [212, 0.34] }],
    lilac: ['Lilac', 'Pale violet', { saturation: 1.15, light: 1.22 }, { curves: pale(0.22), middle: [282, 0.45], bright: [282, 0.32] }],
    vanilla: ['Vanilla', 'Pale yellow', { saturation: 1.05, light: 1.26 }, { curves: pale(0.22), bright: [58, 0.75], middle: [56, 0.25] }],
    macaron: ['Macaron', 'All colors strong and pale at once', { saturation: 2, light: 1.2 }, { curves: pale(0.26) }]
  }),
  ...group('Seasons', {
    blossom: ['Cherry blossom', 'Pink light, pale leaves', { contrast: 0.96, saturation: 1.12, light: 1.28 }, { bright: [335, 0.48], green: [-0.2, -0.45, 0.2], pink: [0, 0.4], dark: [200, 0.15] }],
    april: ['April', 'Young green after rain', { contrast: 1.04, saturation: 1.1, light: 1.16 }, { green: [0.2, 0.45, 0.12], yellow: [0.8, 0.3], dark: [200, 0.45] }],
    highSummer: ['High summer', 'Strong sun, strong color', { contrast: 1.14, saturation: 1.45, warmth: 0.2, light: 1.22 }, { blue: [-0.1, 0.25] }],
    october: ['Golden October', 'Green leaves turn orange', { contrast: 1.06, saturation: 1.22, light: 1.12 }, { green: [-1, 0.35, 0.1], yellow: [-1, 0.4], bright: [32, 0.32], dark: [345, 0.25] }],
    firstFrost: ['First frost', 'White-blue and quiet', { contrast: 1.04, saturation: 0.62, light: 1.28 }, { bright: [208, 0.5], middle: [212, 0.2] }],
    winterEvening: ['Winter evening', 'Blue snow, warm windows', { contrast: 1.08, saturation: 1.15, light: 1.08 }, { dark: [235, 0.7], middle: [225, 0.25], bright: [36, 0.65], red: [0, 0.4] }]
  }),
  ...group('Travel', {
    mediterranean: ['Mediterranean', 'White walls, strong blue', { contrast: 1.08, saturation: 1.2, light: 1.32 }, { blue: [-0.2, 0.55, -0.08], aqua: [0.2, 0.4], bright: [44, 0.22] }],
    bazaar: ['Bazaar', 'Spices, carpets and lamps', { contrast: 1.08, saturation: 1.35, light: 1.1 }, { bright: [38, 0.55], dark: [340, 0.6], red: [0, 0.25] }],
    north: ['The north', 'Clear, cool and quiet', { contrast: 1.02, saturation: 0.66, light: 1.2, fade: 0.1 }, { middle: [200, 0.28], dark: [210, 0.35] }],
    savanna: ['Savanna', 'Dry grass in the evening', { contrast: 1.1, saturation: 1.05, light: 1.12 }, { bright: [44, 0.75], middle: [38, 0.25], green: [-1, 0, 0.05], blue: [-0.6, -0.3] }],
    island: ['Island', 'Palms, turquoise, full sun', { contrast: 1.06, saturation: 1.5, light: 1.28 }, { blue: [-0.9, 0.2, 0.08], green: [0.4, 0.2], dark: [175, 0.45] }],
    oldTown: ['Old town', 'Warm stone, brown shade', { contrast: 0.96, saturation: 0.72, light: 1.14, fade: 0.16 }, { bright: [32, 0.7], middle: [28, 0.25], dark: [24, 0.75, 0.02] }]
  }),
  ...group('Product', {
    whiteTable: ['White table', 'Pale grey becomes pure white', { saturation: 1.12, light: 1.12 }, { curves: { all: [[0, 0], [0.5, 0.52], [0.88, 0.995], [1, 1]] } }],
    gadget: ['Gadget', 'Cool, sharp and dark', { contrast: 1.34, saturation: 0.8, light: 1.02, sharpen: 0.6 }, { dark: [220, 0.55], bright: [200, 0.15] }],
    luxury: ['Luxury', 'Gold on deep black', { contrast: 1.38, saturation: 0.85, light: 1.02 }, { bright: [45, 0.55], dark: [35, 0.3, -0.08] }],
    cosmetics: ['Cosmetics', 'Light, rosy and smooth', { contrast: 0.92, saturation: 1, light: 1.4 }, { bright: [345, 0.36], orange: [-0.2, -0.1, 0.2] }],
    woodLeather: ['Wood and leather', 'Rich browns', { contrast: 1.12, saturation: 1.05, light: 1.08 }, { orange: [-0.1, 0.4, -0.05], red: [0.2, 0.3], dark: [22, 0.5], blue: [0, -0.4], green: [-0.3, -0.35] }]
  }),
  ...group('Mood', {
    joy: ['Joy', 'Sun, pink and full color', { brightness: 1.03, contrast: 1.04, saturation: 1.6, light: 1.32 }, { bright: [50, 0.3], middle: [335, 0.25] }],
    energy: ['Energy', 'Loud and hard', { contrast: 1.34, saturation: 1.65, light: 1.18 }, { bright: [20, 0.2] }],
    hope: ['Hope', 'Golden light, clear blue shade', { contrast: 1.04, saturation: 1.3, light: 1.26 }, { bright: [48, 0.62], dark: [212, 0.85] }],
    calm: ['Calm', 'Soft blue-green, low contrast', { contrast: 0.82, saturation: 0.75, light: 1.16 }, { middle: [185, 0.32], dark: [190, 0.3] }],
    lonely: ['Lonely', 'Blue and nearly grey', { contrast: 1.06, saturation: 0.38, light: 0.96 }, { middle: [220, 0.5], dark: [225, 0.4] }],
    mystery: ['Mystery', 'Dark violet-blue', { contrast: 1.22, saturation: 0.85, light: 0.86 }, { dark: [258, 0.8], middle: [250, 0.35] }],
    nostalgia: ['Nostalgia', 'Warm light, faded violet shade', { contrast: 0.88, saturation: 0.86, light: 1.14, fade: 0.36 }, { bright: [40, 0.55], dark: [285, 0.55, 0.05] }]
  })
]);
