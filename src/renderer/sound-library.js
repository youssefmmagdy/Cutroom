// Sounds and music that ship with Cutroom. All of them are generated, so there is nothing to license.
const effect = (name, detail, level = 0.6) => ({ name, detail, level, file: 'flac' });
const music = (name, detail) => ({ name, detail, level: 0.15, file: 'm4a', music: true });

export const sounds = Object.freeze({
  zoom: effect('Soft zoom', 'For a push in'),
  whoosh: effect('Whoosh', 'For a cut or a slide'),
  'whoosh-down': effect('Whoosh down', 'For something leaving'),
  pop: effect('Pop', 'For text or a bubble'),
  'pop-down': effect('Low pop', 'For a reply'),
  message: effect('Message', 'For an incoming chat'),
  alert: effect('Knock', 'For a warning'),
  click: effect('Click', 'For a button'),
  typing: effect('Typing', 'For someone writing'),
  tick: effect('Tick', 'For a count or a step'),
  correct: effect('Blip', 'For a small win'),
  success: effect('Chime', 'For a result'),
  bell: effect('Bell', 'For a card or a reveal'),
  thud: effect('Thud', 'For a slam'),
  riser: effect('Riser', 'For the moment before'),
  sad: effect('Sad', 'For a fail'),
  'music-upbeat': music('Upbeat', '117 beats a minute'),
  'music-calm': music('Calm', '84 beats a minute'),
  'music-reflective': music('Reflective', '72 beats a minute')
});

export const soundFile = (id) => `${id}.${sounds[id].file}`;
export const soundUrl = (id) => `cutroom://sounds/${soundFile(id)}`;
// Library sounds start at a level that sits under a voice.
export const startingVolume = (asset) => sounds[asset.id.replace(/^sound-/, '')]?.level ?? 1;
