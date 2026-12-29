// Stickers that keep moving, in groups by what they are for. In a line the first word is the text, the second its movement
// (see `textLoops` and `clipLoops`), and a number behind the movement is the length of one round. The rest finds it in the search.
const groups = {
  'Look here': ['👇', `👇 hop point down below|👆 hop point up above|👉 float point right|👈 sideways point left|🎯 pulse target|🔔 pendulum bell subscribe|🫵 beatZoom:1 you point at the viewer|👀 sideways:1.2 eyes look watch|📍 ball:1 pin here place|🔍 around:2 magnifier search look closer|📢 shiver loudspeaker announce news|🔗 sway link below chain|➡️ sideways:1.1 arrow right next|⬇️ ball:0.9 arrow down link below|⬆️ float:1.4 arrow up swipe up|🔄 turn refresh again repeat|✋ knock stop wait hand|❗ hop:0.7 attention exclamation|❓ pendulum:1.8 question|⚠️ blink:1.2 warning careful|💡 breathe:1.4 idea tip light bulb|💬 jellyLoop:1.2 comment speech bubble|💾 knock:1.8 save this post|🆕 pulse:0.8 new`],
  Reactions: ['😂', `❤️ heartbeat heart love beating|🔥 tremble fire hot|💯 pulse hundred|😂 tremble laughing|😍 pulse heart eyes|👏 pulse clapping|💥 pulse boom|👍🏻 hop:0.9 thumbs up like|🤯 bigShake mind blown shocked|😱 tremble:0.35 screaming fear shock|🤔 tick:2 thinking hmm|😭 shiver:1.2 crying loud|😎 boat cool sunglasses|🥳 dance party face|😡 bigShake:0.8 angry red|🥶 tremble:0.25 cold freezing|🥵 breathe:1.2 hot sweating|😴 breathe:3.5 sleeping tired|🙈 fadeLoop monkey hides eyes embarrassed|🤖 tick:0.8 robot ai|💪🏻 beatZoom:0.9 strong muscle|🙏🏻 breathe:2.4 thank you please|💔 knock:1.2 broken heart|👎🏻 ball:1.1 thumbs down dislike|✅ pulse:1.2 done yes correct check|❌ shiver:1 wrong no cross`],
  'Sale and money': ['💰', `🪙 coin coin money|💰 jellyLoop:1.1 money bag|💸 grass:1.4 flying money spend|🛒 sideways:1.5 shopping cart buy|🛍️ signSwing:1.6 shopping bags|🏷️ signSwing:2.2 price tag label|💳 tick:1.4 card pay|📦 jumpSpin:2.4 package delivery box|📈 beatZoom:1.2 chart up growth|💎 coin:2.2 diamond premium|🏆 breathe:2 trophy winner|👑 float:2.8 crown king best|🥇 pendulum:2 gold medal first`],
  Time: ['⏰', `⏰ tremble alarm clock|🚨 blink alarm light|⏳ quarters hourglass waiting|⏱️ tick:1 stopwatch timer fast|📅 hop:1.2 calendar date|🔜 sideways:1.6 soon coming`],
  Food: ['🍔', `🍔 jellyLoop:1 burger|🍕 sway:1.6 pizza|🍟 hop:0.7 fries|☕ breathe:2.6 coffee hot|🍿 bigShake:1 popcorn movie|🍦 grass:1.8 ice cream|🍩 turn:4 donut|🎂 boat:2.4 birthday cake|🍓 pendulum:1.3 strawberry|🌶️ tremble:0.4 chili hot spicy|🥤 sway:1.3 drink straw|👨🏻‍🍳 dance:1.6 cook chef recipe|😋 pulse:1.4 yummy tasty|🍗 knock:1.5 chicken`],
  'Sport and travel': ['✈️', `⚽ hop football|🚀 float rocket|🏀 ball:0.7 basketball|🎾 ball:0.6 tennis|🥊 beatZoom:0.6 boxing punch|🏋🏻 breathe:1.6 gym weights training|🚴🏻 sideways:2 cycling bike|🎮 shiver:1.3 video game|✈️ eight:4 airplane travel flight|🚗 shiver:0.9 car drive|🚢 boat:4 ship cruise|🚁 handShake:2.5 helicopter|🧳 hop:1.1 suitcase trip|🌍 coin:4 earth world|🏖️ boat:3.6 beach holiday|🗺️ grass:3 map route|🏁 grass:1 finish flag race`],
  'Weather and nature': ['☀️', `⚡ blink lightning|🌸 turn flower|🦋 float butterfly|☀️ turn:6 sun sunny|🌧️ sideways:2.6 rain cloud|⛈️ shiver:1.5 storm thunder|❄️ turnBack:5 snowflake winter|🌈 fadeLoop:4 rainbow|🌊 boat:2 wave sea water|💧 ball:1.2 water drop|🌴 grass:2.6 palm tree wind|🌹 grass:2 rose flower|🍂 pendulum:2.6 autumn leaves|🌱 beatZoom:2 plant grow|🐝 eight:1.8 bee|🐱 tick:1.6 cat|🐶 dance:1 dog`],
  'Work and phone': ['💻', `📱 tremble:0.4 phone vibrates call|💻 float:3 laptop computer|⌨️ shiver:0.8 keyboard typing|🖱️ knock:1 mouse click|📸 beatZoom:1.5 camera flash photo|🎬 signSwing:1.2 clapper action film|🎙️ pulse:1.6 microphone podcast|🎧 dance:1.4 headphones listen|🔋 blink:1.6 battery low|🛜 breathe:1.8 wifi internet signal|⚙️ turn:4 gear settings|🔧 tick:1.2 wrench fix tool|🔒 knock:2.2 locked safe private|📝 sway:2.4 note write list|📚 hop:1.4 books study|🎓 jumpSpin:2.8 graduation|🧠 heartbeat:1.4 brain smart`],
  'Family and parties': ['🎉', `🎉 hop party|🎈 float balloon|👻 float ghost|🎁 tremble gift|🌟 turn glowing star turning|✨ breathe sparkles|⭐ sway star|👋🏻 sway waving hand hello|👶🏻 sway:2.2 baby|👨‍👩‍👧‍👦 breathe:2.8 family|🧸 pendulum:1.8 teddy bear toy|💍 coin:2.6 ring wedding|💐 sway:2.8 bouquet flowers|💝 heartbeat:1.3 gift heart love|🎊 bigShake:1.2 confetti ball|🎆 fadeLoop:1.8 fireworks|🏠 jellyLoop:1.6 house home`],
  'Ramadan and Eid': ['🌙', `🌙 float:3.2 crescent moon ramadan|🏮 signSwing:2.4 lantern fanous ramadan|🕌 breathe:3.4 mosque|🤲🏻 breathe:2.2 dua hands pray|📿 pendulum:2.8 prayer beads|🐑 hop:1 sheep eid adha|🕋 fadeLoop:5 kaaba hajj|🫖 sway:2 tea pot|🌴🌙🌴 waveLetters palms moon ramadan|🌙⭐🌙 drift moon stars ramadan eid|🏮🏮🏮 jumpOne lanterns ramadan|🎈🌙🎈 waveLetters eid balloons moon`],
  'In a row': ['⭐', `👇👇👇 jumpOne point down link below|👆👆👆 waveLetters point up|⬆️⬆️⬆️ lightLetters arrows swipe up|➡️➡️➡️ lightLetters arrows right next|⭐⭐⭐⭐⭐ lightLetters five stars rating review|❤️❤️❤️ ripple hearts love|🔥🔥🔥 waveLetters fire hot|😂😂😂 jumpOne laughing|👏👏👏 ripple clapping applause|💰💰💰 jumpOne money|🚨🚨🚨 lightLetters alarm breaking news|🎉🥳🎉 jumpOne party celebrate`]
};

const readable = (name) => name[0].toUpperCase() + name.slice(1);
const loopOf = (words) => { const [kind, duration] = words.split(':'); return { kind, ...(duration && { duration: Number(duration) }) }; };
const wide = 'In a row';
const cutter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const graphemes = (text) => [...cutter.segment(text)].length;

export const movingGroups = Object.entries(groups).map(([name, [icon, lines]]) => ({ kind: 'Moving', name, icon, ...(name === wide && { wide: true }), items: lines.split('|').map((line) => {
  const [text, loop, ...search] = line.split(' ');
  return { id: `moving-${text}`, text, name: readable(search.join(' ')), look: { style: 'plain', font: 'Segoe UI', bold: false, loop: loopOf(loop) }, scale: graphemes(text) > 1 ? 170 : 260 };
}) }));

// A look of its own for each word: text, style, movement and what else its look has.
const word = ([text, style, loop, more]) => ({ id: `moving-word-${text}`, text, name: text.replace('\n', ' '), look: { style, ...more, loop: loopOf(loop) }, scale: 130 });
const english = [['SUBSCRIBE', 'breaking', 'pulse'], ['NEW', 'marker', 'sway'], ['WOW', 'fire', 'heartbeat'], ['SALE', 'breaking', 'tremble'], ['LIVE', 'neon', 'blink'], ['OPEN', 'neonBlue', 'blink'],
  ['POW!', 'comic', 'pulse'], ['OMG', 'sunset', 'tremble'], ['LINK BELOW', 'card', 'hop:1', { color: '#ffffff', box: '#2f7bf5' }], ['SWIPE UP', 'speed', 'float:1.4'], ['LOOK HERE', 'hardShadow', 'knock', { color: '#ffd43b' }],
  ['WAIT…', 'typed', 'tick:1.6'], ['-50%', 'brutal', 'pendulum:1.4'], ['FREE', 'mint', 'jumpOne'], ['LAST CHANCE', 'stripeBand', 'blink:1.4'], ['GAME OVER', 'glitch', 'glitchLoop'], ['GOAL!', 'sport', 'ball'],
  ['YUMMY', 'sweet', 'jellyLoop'], ['QUIZ', 'toy', 'dance'], ['HELLO', 'neonSign', 'brokenNeon'], ['HAPPY BIRTHDAY', 'rainbow', 'waveLetters'], ['LEVEL UP', 'aurora', 'ripple'], ['FAIL', 'stamp', 'knock:1.8'],
  ["LET'S GO", 'retro', 'wordBeat'], ['SO COLD', 'ice', 'shiver'], ['FOLLOW', 'gradientBox', 'heartbeat:1.3']];
const arabic = [['جديد', 'breaking', 'pulse'], ['خصم', 'marker', 'sway'], ['واو', 'fire', 'heartbeat'], ['اشترك', 'breaking', 'pulse'],
  ['اللينك تحت', 'card', 'hop:1', { color: '#ffffff', box: '#2f7bf5' }], ['بص هنا', 'hardShadow', 'knock', { color: '#ffd43b' }], ['اسحب لفوق', 'glass', 'float:1.4'], ['عرض محدود', 'stripeBand', 'blink:1.4'], ['خصم ٥٠٪', 'brutal', 'pendulum:1.4'],
  ['مجانًا', 'mint', 'jellyLoop'], ['آخر فرصة', 'block', 'tremble:0.7'], ['شكرًا', 'metal', 'breathe:2'], ['مبروك', 'rainbow', 'signSwing'], ['عيد ميلاد سعيد', 'sweet', 'wordWave'], ['أهلًا وسهلًا', 'neonSign', 'boat'],
  ['رمضان كريم', 'warmGlow', 'breathe:3'], ['عيد مبارك', 'roseGold', 'float:3'], ['كل عام وأنتم بخير', 'aurora', 'wordWave'], ['جمعة مباركة', 'silver', 'focusLoop'], ['يلا بينا', 'retro', 'wordBeat'],
  ['استنى', 'sport', 'tick:1.6'], ['لذيذ', 'sunset', 'jellyLoop:1.2'], ['جووول', 'electric', 'beatZoom:0.8'], ['سؤال؟', 'toy', 'sway:1.8'], ['حصري', 'neon', 'blink:1.2']];

// These count while they are shown, one step a second or up to their number. `face` is what their card shows.
const counter = (id, name, face, text, count, length, look) => ({ id: `moving-count-${id}`, text, face, name, count, length, look, scale: 260 });
const counters = [
  counter('three', 'Countdown 3 2 1', '3', '0', { from: 3, time: 3, even: true }, 3, { style: 'comic', loop: loopOf('beatZoom:1') }),
  counter('five', 'Countdown from 5 seconds', '5', '0', { from: 5, time: 5, even: true }, 5, { style: 'neonBlue', loop: loopOf('beatZoom:1') }),
  counter('ten', 'Countdown from 10 seconds', '10', '0', { from: 10, time: 10, even: true }, 10, { style: 'fire', loop: loopOf('beatZoom:1') }),
  counter('minute', 'Clock 30 seconds timer', '0:30', '0:00', { from: 30, time: 30, even: true }, 30, { style: 'boxed' }),
  counter('arabic', 'Countdown 3 2 1 in Arabic digits', '٣', '٠', { from: 3, time: 3, even: true }, 3, { style: 'sunset', loop: loopOf('beatZoom:1') }),
  counter('percent', 'Percent up to 100', '100%', '100%', { from: 0, time: 2 }, 3, { style: 'mint' })
];

export const movingWordGroups = [
  { kind: 'Words', name: 'Moving words', icon: '📣', wide: true, items: english.map(word) },
  { kind: 'Words', name: 'Moving words in Arabic', icon: 'ض', wide: true, items: arabic.map(word) },
  { kind: 'Words', name: 'Counting', icon: '🔢', wide: true, items: counters }
];
