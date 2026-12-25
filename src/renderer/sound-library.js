// Sounds and music that ship with Cutroom. The effects and the instrument music are generated. The music without instruments is
// built from recordings of real men and a real frame drum, see scripts/generate-music.py.
const effect = (group) => (name, detail, level = 0.6) => ({ name, detail, level, group, file: 'flac' });
const [move, hit, tension, screen, win, fun, machine, place] = ['moves', 'hits', 'tension', 'screen', 'wins', 'fun', 'machines', 'places'].map(effect);
const music = (name, detail) => ({ name, detail, level: 0.15, group: 'music', file: 'm4a', music: true, instruments: true });
// Music for people who want none with instruments. The detail says exactly what is in it, because opinions differ on what is allowed.
const halal = (name, what, beats, level = 0.15) => ({ name, detail: beats ? `${what} · ${beats} beats a minute` : what, level, group: 'halal', file: 'm4a', music: true });
// An effect that plays a melody or chords.
const plays = (sound) => ({ ...sound, instruments: true });

// The licence of the voices asks for this line where a video with them is published.
export const voiceCredit = 'Voices made with VocalSet by J. Wilkins, P. Seetharaman, A. Wahl and B. Pardo (doi.org/10.5281/zenodo.1442513), CC BY 4.0 (creativecommons.org/licenses/by/4.0), changed.';
export const soundGroups = Object.freeze({ halal: 'Halal music', moves: 'Moves', hits: 'Hits', tension: 'Tension', screen: 'Phone and screen', wins: 'Wins', fun: 'Fun', machines: 'Camera and machines', places: 'Places', music: 'Music' });

export const sounds = Object.freeze({
  'ahat-solo': halal('Solo aah', 'Only one man’s voice, slow and free'),
  'ahat-low': halal('Aah over low voices', 'Only men’s voices, slow and free'),
  'ahat-men': halal('Aah, men together', 'Only men’s voices', 66),
  'ahat-sad': halal('Soft, sad aah', 'Only men’s voices, slow and free'),
  'ahat-epic': halal('Epic aah', 'Men’s voices and drums', 80),
  'beat-duff': halal('Calm duff', 'Only duff', 84, 0.2),
  'beat-khaleeji': halal('Khaleeji duff', 'Only duff and claps', 96, 0.2),
  'beat-lively': halal('Lively duff', 'Only duff', 108, 0.2),
  'beat-fast': halal('Fast duff', 'Only duff and claps', 132, 0.2),
  'beat-epic': halal('Big drums', 'Only drums', 90, 0.25),
  'beat-claps': halal('Claps and stomps', 'Only claps and stomps', 100, 0.2),
  'voices-calm': halal('Calm voices', 'Only men’s voices', 72),
  'voices-hopeful': halal('Hopeful voices', 'Only men’s voices', 84),
  'voices-deep': halal('Deep voices', 'Only men’s voices, slow and free'),
  'nasheed-calm': halal('Calm voices and duff', 'Men’s voices and duff', 84),
  'nasheed-upbeat': halal('Upbeat voices and duff', 'Men’s voices, duff and claps', 117),
  'nasheed-epic': halal('Epic voices and drums', 'Men’s voices and drums', 90),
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
  suspense: plays(tension('Suspense', 'For a slow build', 0.45)),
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
  success: plays(win('Chime', 'For a result')),
  bell: win('Bell', 'For a card or a reveal'),
  coin: win('Coin', 'For a point or a price', 0.25),
  cash: win('Cash register', 'For a sale'),
  'level-up': plays(win('Level up', 'For progress', 0.35)),
  sparkle: plays(win('Sparkle', 'For something new', 0.5)),
  fanfare: plays(win('Fanfare', 'For a winner', 0.45)),
  sad: plays(fun('Sad', 'For a fail')),
  wrong: fun('Wrong', 'For a wrong answer', 0.25),
  boing: fun('Boing', 'For a bounce', 0.45),
  'slide-up': fun('Slide up', 'For something rising', 0.3),
  'slide-down': fun('Slide down', 'For something falling', 0.3),
  rimshot: fun('Rimshot', 'For after a joke'),
  'record-scratch': fun('Record scratch', 'For wait, what?'),
  bubble: fun('Bubbles', 'For something light', 0.5),
  tick: machine('Tick', 'For a count or a step'),
  clock: machine('Clock', 'For time passing', 0.9),
  countdown: machine('Countdown', 'Three, two, one, go', 0.25),
  shutter: machine('Camera shutter', 'For a photo or a freeze', 0.8),
  'focus-beep': machine('Camera focus', 'For a frame that locks', 0.3),
  censor: machine('Beep', 'Over a word', 0.25),
  glitch: machine('Glitch', 'For a broken picture', 0.25),
  static: machine('Static', 'For a lost signal', 0.35),
  'tape-stop': plays(machine('Tape stop', 'For a sudden halt', 0.5)),
  rewind: machine('Rewind', 'For going back', 0.4),
  radar: machine('Radar', 'For a search', 0.4),
  'power-up': machine('Power up', 'For a start', 0.35),
  'power-down': machine('Power down', 'For an end', 0.35),
  laser: machine('Laser', 'For a game', 0.4),
  rain: place('Rain', '10 seconds', 0.3),
  wind: place('Wind', '10 seconds', 0.3),
  waves: place('Waves', '12 seconds', 0.35),
  fire: place('Fire', '10 seconds', 0.35),
  thunder: place('Thunder', '6 seconds'),
  crickets: place('Crickets', '8 seconds, for a night or a silence', 0.25),
  'water-drop': place('Water drop', 'For something small', 0.5),
  vinyl: place('Old record', '10 seconds of crackle', 0.5),
  'music-upbeat': music('Upbeat', '117 beats a minute'),
  'music-calm': music('Calm', '84 beats a minute'),
  'music-reflective': music('Reflective', '72 beats a minute')
});

// The song of a video template. The ones without instruments have the same tempo, so the cuts stay on the beat.
const halalSongs = { upbeat: 'nasheed-upbeat', calm: 'nasheed-calm', reflective: 'voices-calm' };
export const templateSong = (song, noInstruments) => noInstruments ? halalSongs[song] : `music-${song}`;
export const soundFile = (id) => `${id}.${sounds[id].file}`;
export const soundUrl = (id) => `cutroom://sounds/${id.startsWith('mine-') ? `mine/${id.slice(5)}` : soundFile(id)}`;
// Library sounds start at a level that sits under a voice.
export const startingVolume = (asset) => sounds[asset.id.replace(/^sound-/, '')]?.level ?? 1;
