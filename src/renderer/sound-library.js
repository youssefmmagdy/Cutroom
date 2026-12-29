// Sounds and music that ship with Cutroom. All of them are generated.
import { moreSounds } from './more-sounds.js';

const effect = (group) => (name, detail, level = 0.6) => ({ name, detail, level, group, file: 'flac' });
const [move, hit, tension, screen, win, fun, camera, game, alarm, water, place] = ['moves', 'hits', 'tension', 'screen', 'wins', 'fun', 'camera', 'games', 'alarms', 'water', 'places'].map(effect);
// Music and melodies with instruments are not offered any more. They stay here so that older projects still play them.
const old = (sound) => ({ ...sound, old: true });
const music = (name, detail) => old({ name, detail, level: 0.15, group: 'music', file: 'm4a' });

export const soundGroups = Object.freeze({ moves: 'Moves', hits: 'Hits', tension: 'Tension', screen: 'Phone and buttons', wins: 'Wins', fun: 'Fun', things: 'Paper and things', doors: 'Doors and steps',
  machines: 'Machines', camera: 'Camera and screen', games: 'Games', alarms: 'Clocks and alarms', water: 'Water and weather', places: 'Places' });

export const sounds = Object.freeze({
  zoom: move('Soft zoom', 'For a push in'),
  whoosh: move('Whoosh', 'For a cut or a slide'),
  'whoosh-down': move('Whoosh down', 'For something leaving'),
  'whoosh-fast': move('Fast whoosh', 'For a quick cut'),
  'whoosh-long': move('Long whoosh', 'For a slow slide'),
  'whoosh-deep': move('Deep whoosh', 'For something big'),
  'whoosh-double': move('Double whoosh', 'For there and back'),
  swipe: move('Swipe', 'For a card or a page'),
  spin: move('Spin', 'For a turn'),
  thud: hit('Thud', 'For a slam'),
  boom: hit('Boom', 'For a big reveal', 0.45),
  slam: hit('Metal slam', 'For a title that lands'),
  punch: hit('Punch', 'For a hard zoom'),
  'drum-hit': hit('Drum hit', 'For a beat or a cut'),
  clap: hit('Clap', 'For a rhythm'),
  snap: hit('Finger snap', 'For a sudden change', 0.9),
  crash: hit('Cymbal crash', 'For a finish', 0.45),
  riser: tension('Riser', 'For the moment before'),
  'reverse-cymbal': tension('Reverse cymbal', 'Ends right on the cut', 0.5),
  'drum-roll': tension('Drum roll', 'Ends with a hit'),
  suspense: old(tension('Suspense', 'For a slow build', 0.45)),
  'sub-drop': tension('Deep drop', 'For a fall', 0.4),
  heartbeat: tension('Heartbeat', 'For nerves', 0.5),
  pop: screen('Pop', 'For text or a bubble'),
  'pop-down': screen('Low pop', 'For a reply'),
  message: screen('Message', 'For an incoming chat'),
  send: screen('Message sent', 'For an outgoing chat'),
  notification: screen('Notification', 'For a phone screen', 0.5),
  alert: screen('Knock', 'For a warning'),
  click: screen('Click', 'For a button'),
  toggle: screen('Switch', 'For on and off', 0.9),
  typing: screen('Typing', 'For someone writing'),
  keyboard: screen('Fast typing', 'For a computer', 0.8),
  'phone-ring': screen('Phone ring', 'For a call', 0.3),
  'phone-buzz': screen('Phone buzz', 'For a silent phone', 0.25),
  doorbell: screen('Doorbell', 'For a delivery or a guest', 0.45),
  correct: win('Blip', 'For a small win'),
  success: old(win('Chime', 'For a result')),
  bell: win('Bell', 'For a card or a reveal'),
  coin: win('Coin', 'For a point or a price', 0.25),
  cash: win('Cash register', 'For a sale'),
  'level-up': old(win('Level up', 'For progress', 0.35)),
  sparkle: old(win('Sparkle', 'For something new', 0.5)),
  fanfare: old(win('Fanfare', 'For a winner', 0.45)),
  sad: old(fun('Sad', 'For a fail')),
  wrong: fun('Wrong', 'For a wrong answer', 0.25),
  boing: fun('Boing', 'For a bounce', 0.45),
  'slide-up': fun('Slide up', 'For something rising', 0.3),
  'slide-down': fun('Slide down', 'For something falling', 0.3),
  rimshot: fun('Rimshot', 'For after a joke'),
  'record-scratch': fun('Record scratch', 'For wait, what?'),
  bubble: fun('Bubbles', 'For something light', 0.5),
  tick: alarm('Tick', 'For a count or a step'),
  clock: alarm('Clock', 'For time passing', 0.9),
  countdown: alarm('Countdown', 'Three, two, one, go', 0.25),
  shutter: camera('Camera shutter', 'For a photo or a freeze', 0.8),
  'focus-beep': camera('Camera focus', 'For a frame that locks', 0.3),
  censor: camera('Beep', 'Over a word', 0.25),
  glitch: camera('Glitch', 'For a broken picture', 0.25),
  static: camera('Static', 'For a lost signal', 0.35),
  'tape-stop': old(camera('Tape stop', 'For a sudden halt', 0.5)),
  rewind: camera('Rewind', 'For going back', 0.4),
  radar: game('Radar', 'For a search', 0.4),
  'power-up': game('Power up', 'For a start', 0.35),
  'power-down': game('Power down', 'For an end', 0.35),
  laser: game('Laser', 'For a game', 0.4),
  rain: water('Rain', 'For a street or a window', 0.3),
  wind: water('Wind', 'For a hill or a night', 0.3),
  waves: water('Waves', 'For a beach', 0.35),
  fire: water('Fire', 'For a camp or a stove', 0.35),
  thunder: water('Thunder', 'For a storm'),
  crickets: place('Crickets', 'For a night or a silence', 0.25),
  'water-drop': water('Water drop', 'For something small', 0.5),
  vinyl: place('Old record', 'Crackle, for old pictures', 0.5),
  ...moreSounds,
  'music-upbeat': music('Upbeat', '117 beats a minute'),
  'music-calm': music('Calm', '84 beats a minute'),
  'music-reflective': music('Reflective', '72 beats a minute')
});

// How many seconds each sound of the library runs.
const lengths = {
  zoom: 0.6, whoosh: 0.4, 'whoosh-down': 0.6, 'whoosh-fast': 0.2, 'whoosh-long': 1.3, 'whoosh-deep': 0.9, 'whoosh-double': 0.6, swipe: 0.2, spin: 1.1,
  thud: 0.6, boom: 2.7, slam: 1.3, punch: 0.3, 'drum-hit': 0.9, clap: 0.5, snap: 0.3, crash: 2.4, riser: 1.6, 'reverse-cymbal': 1.8, 'drum-roll': 2.9,
  'sub-drop': 1.9, heartbeat: 3.4, pop: 0.1, 'pop-down': 0.1, message: 0.9, send: 0.3, notification: 1.1, alert: 0.8, click: 0.1, toggle: 0.1,
  typing: 1.6, keyboard: 3.2, 'phone-ring': 2.5, 'phone-buzz': 1.4, doorbell: 2.4, correct: 0.2, bell: 3, coin: 0.8, cash: 1.5, wrong: 0.6, boing: 0.8,
  'slide-up': 0.6, 'slide-down': 0.8, rimshot: 1.8, 'record-scratch': 0.6, bubble: 0.8, tick: 0.1, clock: 4, countdown: 3.7, shutter: 0.2,
  'focus-beep': 0.3, censor: 1, glitch: 0.6, static: 1.2, rewind: 1.3, radar: 1.8, 'power-up': 1, 'power-down': 1.2, laser: 0.3, rain: 10, wind: 10,
  waves: 12, fire: 10, thunder: 6, crickets: 8, 'water-drop': 1.1, vinyl: 10
};
// What the library offers, as pairs of an id and a sound.
export const librarySounds = Object.entries(sounds).filter(([, sound]) => !sound.old).map(([id, sound]) => [id, { length: lengths[id], ...sound }]);
export const soundFile = (id) => `${id}.${sounds[id].file}`;
export const soundUrl = (id) => `cutroom://sounds/${id.startsWith('mine-') ? `mine/${id.slice(5)}` : soundFile(id)}`;
// Library sounds start at a level that sits under a voice.
export const startingVolume = (asset) => sounds[asset.id.replace(/^sound-/, '')]?.level ?? 1;
