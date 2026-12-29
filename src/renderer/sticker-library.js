import { shapes } from './shape-library.js';
import { readyShapes } from './shape-ready.js';

// Stickers are texts: a color emoji from Windows, a word with a look of its own, or a plain symbol that takes any color.
// Each emoji is followed by the words that find it in the search. The first word group is its name.
const emoji = {
  Popular: `🔥 fire hot|❤️ red heart love|😂 laughing tears funny|👍 thumbs up like good|💯 hundred perfect score|✨ sparkles shine|🎉 party celebrate confetti|👏 clapping applause bravo|😍 heart eyes love|🚀 rocket launch fast|💪 strong muscle arm|🙏 thank you please pray hands|👀 eyes look watch|⭐ star favorite|✅ check done yes correct|❌ cross no wrong|⚠️ warning careful|💡 idea light bulb|📌 pin important|👇 point down below|👆 point up above|💥 boom explosion|🤯 mind blown shocked|🎯 target goal bullseye`,
  Faces: `😀 grinning happy smile|😃 big smile happy|😄 smiling eyes happy|😁 beaming grin|😆 laughing squint|😅 sweat smile relief|🤣 rolling laughing floor|🙂 slight smile|🙃 upside down|😉 wink|😊 blushing smile|😇 angel halo|🥰 loving hearts|🤩 star struck wow|😘 kiss heart|😋 yummy tasty|😜 winking tongue silly|🤪 crazy zany|🤑 money face rich|🤗 hug|🤭 giggle hand over mouth|🤫 quiet secret shush|🤔 thinking hmm|🤨 raised eyebrow doubt|😐 neutral|😑 expressionless|😶 no mouth silent|😏 smirk|😒 unamused|🙄 eye roll|😬 grimace awkward|😌 relieved calm|😔 sad pensive|😴 sleeping tired|😷 mask sick|🤒 fever ill|🤕 hurt bandage|🤢 nausea disgust|🥵 hot sweating|🥶 cold freezing|😵 dizzy|🥳 party face birthday|😎 cool sunglasses|🤓 nerd glasses|🧐 monocle inspect|😕 confused|😟 worried|😮 surprised open mouth|😲 astonished|😳 flushed embarrassed|🥺 pleading please|😢 crying sad|😭 sobbing loud cry|😱 screaming fear|😤 huffing proud|😡 angry red|😠 mad angry|🤬 swearing furious|😈 devil smile|💀 skull dead|👻 ghost|🤡 clown|👽 alien|🤖 robot ai|💩 poop|🙈 monkey see no evil|🙉 monkey hear no evil|🙊 monkey speak no evil`,
  'Hands and people': `👋 waving hello bye|🤚 raised back hand|✋ stop hand high five|👌 ok perfect|🤌 pinched fingers|🤏 small little pinch|✌️ peace victory two|🤞 fingers crossed luck|🤟 love you hand|🤘 rock horns|🤙 call me|👈 point left|👉 point right|☝️ one finger up|👎 thumbs down dislike bad|✊ raised fist|👊 fist bump punch|🙌 raised hands hooray|👐 open hands|🤲 palms up dua pray|🤝 handshake deal agreement|✍️ writing hand|🤳 selfie phone|🧠 brain smart|👂 ear listen|👄 lips mouth|🗣️ speaking head talk|👤 person user|👥 people team|👨‍💻 man computer developer work|👩‍💻 woman computer work|👨‍🍳 cook chef man|👩‍🏫 teacher woman|👨‍⚕️ doctor man|👷 builder worker|👮 police|🕵️ detective|🤷 shrug dont know|🤦 facepalm|🙋 raising hand question|🏃 running|🚶 walking|💃 dancing|🧘 yoga meditate|🤸 cartwheel sport|🏋️ lifting weights gym`,
  'Hearts and feelings': `🧡 orange heart|💛 yellow heart|💚 green heart|💙 blue heart|💜 purple heart|🖤 black heart|🤍 white heart|🤎 brown heart|💔 broken heart|❣️ heart exclamation|💕 two hearts|💞 revolving hearts|💓 beating heart|💗 growing heart|💖 sparkling heart|💘 heart arrow|💝 heart gift ribbon|💋 kiss lips|💌 love letter|💢 anger|💦 sweat drops|💨 dash fast wind|💫 dizzy star|💬 speech bubble chat|💭 thought bubble|💤 sleep zzz`,
  'Arrows and signs': `➡️ arrow right|⬅️ arrow left|⬆️ arrow up|⬇️ arrow down|↗️ arrow up right|↘️ arrow down right|↙️ arrow down left|↖️ arrow up left|↩️ return back arrow|🔄 repeat refresh arrows|🔁 loop repeat|🔀 shuffle|▶️ play|⏸️ pause|⏹️ stop square|⏩ fast forward|⏪ rewind|🔴 red circle live record|🟠 orange circle|🟡 yellow circle|🟢 green circle|🔵 blue circle|🟣 purple circle|⚫ black circle|⚪ white circle|🟥 red square|🟩 green square|🟦 blue square|🔺 red triangle up|🔻 red triangle down|❓ question|❗ exclamation|‼️ double exclamation|⁉️ question exclamation|⛔ no entry stop|🚫 forbidden not allowed|🛑 stop sign|✔️ check mark tick|➕ plus add|➖ minus|➗ divide|✖️ multiply times|♾️ infinity|♻️ recycle|🆕 new|🆓 free|🆒 cool|🆗 ok|🆙 up|🆚 versus against|🔝 top|🔜 soon|🔚 end|🔞 eighteen adults|1️⃣ one number|2️⃣ two number|3️⃣ three number|4️⃣ four number|5️⃣ five number|6️⃣ six number|7️⃣ seven number|8️⃣ eight number|9️⃣ nine number|🔟 ten number`,
  'Work and money': `💰 money bag|💵 dollar cash|💸 flying money spend|💳 credit card pay|🪙 coin|💎 diamond gem|📈 chart up growth|📉 chart down loss|📊 bar chart data|💼 briefcase business|🏆 trophy winner|🥇 gold medal first|🥈 silver medal second|🥉 bronze medal third|🏅 medal|👑 crown king|🎁 gift present|🛒 shopping cart|🛍️ shopping bags|📦 package box delivery|🚚 delivery truck|🏷️ label price tag|🧾 receipt bill|🏪 shop store|🏢 office building|📅 calendar date|⏰ alarm clock time|⏳ hourglass waiting|⌛ hourglass done|⏱️ stopwatch timer|📝 note write|📋 clipboard list|📎 paper clip|✂️ scissors cut|🔒 locked safe|🔓 unlocked open|🔑 key|🔧 wrench fix tool|🔨 hammer build|⚙️ gear settings|🧰 toolbox|🔗 link chain|📣 megaphone announce|📢 loudspeaker|🔔 bell notification|🔕 bell off mute|✉️ envelope mail|📧 email|📥 inbox receive|📤 outbox send|🗑️ trash delete`,
  'Phone and media': `📱 mobile phone|📲 phone call arrow|☎️ telephone|📞 phone receiver call|💻 laptop computer|🖥️ desktop computer screen|⌨️ keyboard|🖱️ mouse|🖨️ printer|📷 camera photo|📸 camera flash photo|📹 video camera|🎥 movie camera film|🎬 clapper action film|📺 television tv|🎙️ studio microphone podcast|🎤 microphone sing|🎧 headphones music|🎵 music note|🎶 music notes|🔊 loud speaker sound|🔇 mute no sound|🔋 battery|🔌 plug power|📡 satellite signal|🛜 wifi internet|💾 save disk|🎮 video game controller|🕹️ joystick|🔍 search magnifier|📰 newspaper news|📚 books study|📖 open book read|🎓 graduation study|✏️ pencil|🖊️ pen`,
  'Food and drink': `☕ coffee hot drink|🍵 tea cup|🧃 juice box|🥤 cup straw soda|🧋 bubble tea|🍼 baby bottle|🍽️ plate fork knife restaurant|🍔 burger|🍟 fries|🍕 pizza|🌭 hot dog|🥪 sandwich|🌮 taco|🌯 wrap shawarma burrito|🥙 pita falafel|🧆 falafel|🥚 egg|🍳 frying egg cooking|🥗 salad|🍲 pot stew|🍜 noodles|🍝 pasta spaghetti|🍚 rice|🍣 sushi|🍗 chicken leg|🥩 meat steak|🍞 bread|🥐 croissant|🧀 cheese|🍎 apple red|🍌 banana|🍓 strawberry|🍉 watermelon|🍇 grapes|🍊 orange|🍋 lemon|🥭 mango|🍍 pineapple|🥑 avocado|🌶️ chili hot pepper|🍅 tomato|🥕 carrot|🍫 chocolate|🍬 candy sweet|🍭 lollipop|🍩 donut|🍪 cookie|🎂 birthday cake|🍰 cake slice|🧁 cupcake|🍦 ice cream|🍯 honey|🍿 popcorn movie|🧂 salt|🧊 ice cube`,
  'Nature and weather': `☀️ sun sunny|🌤️ sun cloud|☁️ cloud|🌧️ rain|⛈️ storm thunder|⚡ lightning electric energy|❄️ snowflake cold winter|☃️ snowman|🌈 rainbow|🌊 wave sea water|💧 water drop|🌙 crescent moon night|🌟 glowing star|🌍 earth world globe|🌵 cactus|🌴 palm tree|🌳 tree|🌱 seedling plant grow|🍀 four leaf clover luck|🍁 maple leaf autumn|🍂 fallen leaves autumn|🌸 blossom pink flower spring|🌹 rose|🌺 hibiscus flower|🌻 sunflower|🌷 tulip|💐 bouquet flowers|🐶 dog|🐱 cat|🐭 mouse animal|🐰 rabbit|🦊 fox|🐻 bear|🐼 panda|🐨 koala|🐯 tiger|🦁 lion|🐮 cow|🐑 sheep|🐪 camel|🐴 horse|🐔 chicken|🐦 bird|🕊️ dove peace|🦅 eagle|🦉 owl|🦋 butterfly|🐝 bee|🐞 ladybug|🐢 turtle|🐍 snake|🐙 octopus|🐠 fish|🐬 dolphin|🦈 shark|🐾 paws`,
  'Places, travel and sport': `🏠 house home|🏡 house garden|🕌 mosque|🕋 kaaba mecca|🏥 hospital|🏫 school|🏨 hotel|🏖️ beach|🏝️ island|🏔️ mountain snow|🏕️ camping|🏙️ city|🌅 sunrise|🌃 night city|🗺️ map|📍 location pin place|🧭 compass|🚗 car|🚕 taxi|🚌 bus|🏍️ motorcycle|🚲 bicycle bike|🚂 train|✈️ airplane travel|🚁 helicopter|🚢 ship|⛵ sailboat|⛽ fuel gas|🚦 traffic light|🧳 suitcase luggage|⚽ football soccer|🏀 basketball|🏐 volleyball|🎾 tennis|🏓 table tennis|🥊 boxing glove|🥋 martial arts|🏊 swimming|🚴 cycling|🎳 bowling|🎲 dice game|♟️ chess|🧩 puzzle|🎨 art paint|🎭 theater masks|🎪 circus`,
  'Holidays and faith': `🎈 balloon|🎊 confetti ball|🎆 fireworks|🎇 sparkler|🎀 ribbon bow|🕯️ candle|🏮 lantern|🪔 oil lamp|📿 prayer beads|☪️ star crescent islam|🤲🏻 dua hands pray|🧕 woman hijab|🎄 christmas tree|🎅 santa|🎃 pumpkin halloween|💍 ring wedding|👰 bride|🤵 groom|👶 baby|🎒 school bag|🏁 finish flag race|🚩 red flag|🏳️ white flag`
};

const word = (text, style, color, box) => ({ text, name: text, look: { style, ...(color && { color }), ...(box && { box }) } });
const red = '#e8364a';
const words = [
  word('NEW', 'card', '#ffffff', red), word('SALE', 'card', '#ffffff', red), word('-50%', 'card', '#17131f', '#ffd43b'), word('FREE', 'card', '#ffffff', '#1f9d57'),
  word('LIVE', 'tag', '#ffffff', red), word('WOW', 'reel', '#ffd43b'), word('OMG', 'reel', '#ff7ab8'), word('LOL', 'reel', '#7fe0c3'),
  word('HOT', 'card', '#ffffff', '#f2711c'), word('TOP 10', 'card', '#17131f', '#ffd43b'), word('BEFORE', 'card', '#ffffff', '#4a5568'), word('AFTER', 'card', '#ffffff', '#1f9d57'),
  word('VS', 'reel', '#ff5a5a'), word('PART 1', 'tag'), word('PART 2', 'tag'), word('PART 3', 'tag'),
  word('FOLLOW', 'card', '#ffffff', '#2f7bf5'), word('SUBSCRIBE', 'card', '#ffffff', '#e02424'), word('LINK IN BIO', 'bubble'), word('WAIT FOR IT', 'boxed'),
  word('STEP 1', 'card', '#ffffff', '#7447d8'), word('STEP 2', 'card', '#ffffff', '#7447d8'), word('STEP 3', 'card', '#ffffff', '#7447d8'), word('THANK YOU', 'gold'),
  word('جديد', 'card', '#ffffff', red), word('عرض خاص', 'card', '#ffffff', red), word('خصم ٥٠٪', 'card', '#17131f', '#ffd43b'), word('مجانًا', 'card', '#ffffff', '#1f9d57'),
  word('قبل', 'card', '#ffffff', '#4a5568'), word('بعد', 'card', '#ffffff', '#1f9d57'), word('تابعنا', 'card', '#ffffff', '#2f7bf5'), word('اشترك', 'card', '#ffffff', '#e02424'),
  word('اللينك في البايو', 'bubble'), word('خد بالك', 'reel', '#ffd43b'), word('يلا', 'reel', '#7fe0c3'), word('قريبًا', 'tag'),
  word('مبروك', 'gold'), word('شكرًا', 'gold'), word('الحمد لله', 'reel'), word('ما شاء الله', 'reel'),
  word('إن شاء الله', 'reel'), word('جمعة مباركة', 'gold'), word('رمضان كريم', 'gold'), word('عيد مبارك', 'gold')
];

// `\ufe0e` keeps a symbol a plain one, so its color can be changed.
const symbols = `★ star #ffd866|♥ heart #ff829a|➜ arrow right #d5f887|✓ check mark #9bf0bd|✦ sparkle #cbb4ff|! exclamation #ffab76|? question #8fd0ff|✕ cross close #ff6b6b|← arrow left #d5f887|↑ arrow up #d5f887|↓ arrow down #d5f887|↗ arrow up right #d5f887|↻ circle arrow again #8fd0ff|● dot circle #ff5a5a|○ ring circle #ffffff|■ square #8fd0ff|▲ triangle up #9bf0bd|▼ triangle down #ff829a|◆ diamond #cbb4ff|✿ flower #ff9ecb|❄ snow #bfe8ff|☀ sun #ffd866|☁ cloud #ffffff|♪ music note #cbb4ff|♫ music notes #cbb4ff|∞ infinity #7fe0c3|“ quote open #ffffff|” quote close #ffffff|✚ plus #9bf0bd|① one number #ffffff|② two number #ffffff|③ three number #ffffff|④ four number #ffffff|⑤ five number #ffffff`;

const split = (line) => { const [text, ...rest] = line.split(' '); return [text, rest.join(' ')]; };
const readable = (name) => name[0].toUpperCase() + name.slice(1);

// Stickers that keep moving. The word after each one is its movement.
const moving = `❤️ heartbeat heart love beating|🔥 tremble fire hot|👋🏻 sway waving hand hello|⭐ sway star|🎉 hop party|👇 hop point down below|👆 hop point up above|👉 float point right|💯 pulse hundred|😂 tremble laughing|😍 pulse heart eyes|🚀 float rocket|⚡ blink lightning|🎈 float balloon|👻 float ghost|🪙 coin coin money|🎁 tremble gift|🔔 pendulum bell subscribe|👏 pulse clapping|💥 pulse boom|⚽ hop football|🌟 turn glowing star turning|🎯 pulse target|🚨 blink alarm light|✨ breathe sparkles|🌸 turn flower|⏰ tremble alarm clock|🦋 float butterfly`;
const movingWords = [['SUBSCRIBE', 'breaking', 'pulse'], ['NEW', 'marker', 'sway'], ['WOW', 'fire', 'heartbeat'], ['SALE', 'breaking', 'tremble'], ['LIVE', 'neon', 'blink'], ['OPEN', 'neonBlue', 'blink'],
  ['POW!', 'comic', 'pulse'], ['OMG', 'sunset', 'tremble'], ['جديد', 'breaking', 'pulse'], ['خصم', 'marker', 'sway'], ['واو', 'fire', 'heartbeat'], ['اشترك', 'breaking', 'pulse']];

export const stickerGroups = [
  { name: 'Pointers and shapes', icon: '➚', wide: true, items: readyShapes },
  { name: 'Moving', icon: '💫', items: moving.split('|').map((line) => {
    const [text, rest] = split(line);
    const [loop, search] = split(rest);
    return { id: `moving-${text}`, text, name: readable(search), look: { style: 'plain', font: 'Segoe UI', bold: false, loop: { kind: loop } }, scale: 260 };
  }) },
  { name: 'Moving words', icon: '📣', wide: true, items: movingWords.map(([text, style, loop]) => ({ id: `moving-word-${text}`, text, name: text, look: { style, loop: { kind: loop } }, scale: 130 })) },
  { name: 'Drawn marks and shapes', items: Object.entries(shapes).map(([key, shape]) => ({ id: `shape-${key}`, name: shape.name, text: '✎', shape: key, ink: shape.ink })) },
  ...Object.entries(emoji).map(([name, list]) => ({ name, items: list.split('|').map((line) => {
    const [text, search] = split(line);
    return { id: `emoji-${text}`, text, name: readable(search), look: { style: 'plain', font: 'Segoe UI', bold: false }, scale: 260 };
  }) })),
  { name: 'Words', icon: '🔤', wide: true, items: words.map((item) => ({ ...item, id: `word-${item.text}`, scale: 130 })) },
  { name: 'Symbols in any color', items: symbols.split('|').map((line) => {
    const [text, rest] = split(line);
    return { id: `symbol-${text}`, text: `${text}\ufe0e`, name: readable(rest.slice(0, -8)), look: { style: 'gold', color: rest.slice(-7) }, scale: 200 };
  }) }
];

export const stickers = Object.fromEntries(stickerGroups.flatMap(({ items }) => items.map((item) => [item.id, item])));
