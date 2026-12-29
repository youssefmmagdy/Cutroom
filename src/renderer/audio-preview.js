import { audioGain, clipSpeed, sourceAfter, speedAt, continues, mustJump, readyAhead, rollIn, sourceAt } from './project-model.js';
import { valueNow } from './keyframes.js';
import { createScrubber } from './scrub-sound.js';
import { createSides, isPlain, sideMatrix } from './sound-sides.js';
import { soundVariant } from './voice-effects.js';

export function createAudioPreview(container, makeProxy, makeVoice, onFailure, readBlock) {
  const players = new Map();
  const proxies = new Map();
  const failed = new Set();
  let entries = [];
  let assets = new Map();
  let position = 0;
  let moving = false;
  let masterMuted = false;
  let mixer;
  let master;
  // What each track goes through: its volume, and a listener for the level meter.
  const lanes = new Map();
  const laneVolumes = new Map();
  const laneBalances = new Map();
  // Rows that are listened to alone. Only for the preview, never stored.
  let solo = new Set();
  const laneLevel = (id) => solo.size && !solo.has(id) ? 0 : laneVolumes.get(id) ?? 1;
  let loudness = 1;

  // The limiter works from here on, in decibels.
  let ceiling = -2;
  // The browser's limiter adds loudness of its own: 0.6 of what it takes from a full signal. This takes it back.
  const takenBack = (level) => 10 ** ((level - level / 20) * 0.6 / 20);

  const listener = () => Object.assign(mixer.createAnalyser(), { fftSize: 2048 });
  // Everything runs through one mixer: clip, track, then the gain of the export with a limiter, as the export does it.
  function openMixer() {
    if (mixer) return;
    mixer = new AudioContext({ latencyHint: 'interactive' });
    const input = mixer.createGain();
    const limiter = new DynamicsCompressorNode(mixer, { threshold: ceiling, knee: 0, ratio: 20, attack: 0.003, release: 0.08 });
    const back = new GainNode(mixer, { gain: takenBack(ceiling) });
    const meter = listener();
    input.gain.value = loudness;
    input.connect(limiter).connect(back).connect(meter).connect(mixer.destination);
    master = { input, limiter, back, meter };
  }
  function lane(id) {
    if (!lanes.has(id)) {
      const gain = mixer.createGain();
      const meter = listener();
      gain.gain.value = laneLevel(id);
      const sides = createSides(mixer, sideMatrix({ balance: laneBalances.get(id) }));
      gain.connect(sides.input);
      sides.output.connect(meter).connect(master.input);
      lanes.set(id, { gain, sides, meter });
    }
    return lanes.get(id);
  }
  // A value that jumps would click, so it takes a few thousandths of a second.
  const turn = (param, value) => moving && mixer.state === 'running' ? param.setTargetAtTime(value, mixer.currentTime, 0.004) : (param.cancelScheduledValues(0), param.value = value);
  function setLevel(player, level) {
    if (player.level === level) return;
    player.level = level;
    turn(player.gain.gain, level);
  }

  // Most clips have no balance of their own, so theirs is only built when it is needed.
  function turnSides(player, matrix) {
    if (player.sides) return player.sides.set(matrix);
    if (isPlain(matrix)) return;
    player.sides = createSides(mixer, matrix);
    player.source.disconnect();
    player.source.connect(player.sides.input);
    player.sides.output.connect(player.gain);
  }

  function release(player) {
    player.element.pause();
    player.source.disconnect();
    player.gain.disconnect();
    player.sides?.output.disconnect();
    player.element.remove();
    player.element.removeAttribute('src');
    player.element.load();
    players.delete(player.entry.clip.id);
  }

  // Sound while the playhead is moved by hand.
  const scrubber = createScrubber({ read: readBlock, out: (clip) => ({ context: mixer, target: lane(clip.trackId).gain }), awake: () => {
    if (moving || masterMuted) return false;
    openMixer();
    if (mixer.state === 'suspended') mixer.resume();
    return true;
  } });

  let pace = 1;
  function sync(player, seek = false) {
    const { element, entry } = player;
    const inside = position >= entry.start && position < entry.end;
    // Shortly before its turn a clip already runs without sound.
    const early = position < entry.start ? rollIn(entry) : 0;
    const running = moving && position >= entry.start - early && position < entry.end;
    if (!running) element.pause();
    setLevel(player, masterMuted || entry.clip.muted || !inside ? 0 : (player.volume ?? valueNow(entry.clip, 'volume', sourceAt(entry, position))) * audioGain(entry.clip, position - entry.start));
    if (element.readyState < HTMLMediaElement.HAVE_METADATA) return;
    const target = early ? sourceAfter(entry.clip, -Math.min(early, entry.start - position)) : Math.max(entry.clip.in, sourceAt(entry, position));
    const speed = speedAt(entry.clip, target);
    const rate = Math.min(16, speed * pace * (early && running && !element.seeking && target - element.currentTime > 0.02 ? 1.6 : 1));
    if (element.playbackRate !== rate) element.playbackRate = rate;
    const tolerance = seek || element.paused && !(early && running) ? 0.005 : 0.12 * Math.max(1, speed * pace);
    if (mustJump(element, target, tolerance, moving && !seek)) element.currentTime = target;
    if (running && element.paused && !element.ended) element.play().catch(() => {});
  }

  // Cleaned speech and voice effects have their own file. If that fails, the clip plays its normal sound.
  function useVoice(player, asset) {
    const key = `${asset.preview} ${soundVariant(player.entry.clip)}`;
    if (!proxies.has(key)) proxies.set(key, makeVoice(asset.id, soundVariant(player.entry.clip)));
    player.voice = true;
    proxies.get(key).then((source) => { if (players.get(player.entry.clip.id) === player) player.element.src = source; })
      .catch(() => { proxies.delete(key); recover(player, asset); });
  }

  async function recover(player, asset) {
    if (player.voice && players.get(player.entry.clip.id) === player) {
      player.voice = false;
      player.element.src = asset.preview;
      return;
    }
    if (players.get(player.entry.clip.id) !== player) return;
    try {
      if (player.usingProxy) throw new Error('Audio preview failed.');
      let request = proxies.get(asset.preview);
      if (!request) {
        request = makeProxy(asset.id);
        proxies.set(asset.preview, request);
      }
      const source = await request;
      if (players.get(player.entry.clip.id) !== player) return;
      player.usingProxy = true;
      player.element.src = source;
    } catch {
      if (players.get(player.entry.clip.id) !== player) return;
      if (!failed.has(asset.preview)) onFailure(asset.name);
      failed.add(asset.preview);
      release(player);
    }
  }

  // The other half of a split goes on with the player that is already running, without a gap.
  const alike = (a, b) => continues(a, b) && a.clip.trackId === b.clip.trackId && soundVariant(a.clip) === soundVariant(b.clip) && (a.clip.preservePitch !== false) === (b.clip.preservePitch !== false) && String(sideMatrix(a.clip)) === String(sideMatrix(b.clip));
  function takeOver(entry) {
    const donor = entries.find((other) => players.has(other.clip.id) && (position >= other.end || position < other.start) && (alike(other, entry) || alike(entry, other)));
    if (!donor) return;
    const player = players.get(donor.clip.id);
    players.delete(donor.clip.id);
    player.entry = entry;
    player.volume = undefined;
    players.set(entry.clip.id, player);
    return player;
  }

  function prepare(entry, asset) {
    const element = document.createElement('audio');
    openMixer();
    const player = { element, entry, usingProxy: false, source: mixer.createMediaElementSource(element), gain: new GainNode(mixer, { gain: 0 }), level: 0 };
    player.source.connect(player.gain).connect(lane(entry.clip.trackId).gain);
    turnSides(player, sideMatrix(entry.clip));
    players.set(entry.clip.id, player);
    element.preload = 'auto';
    element.crossOrigin = 'anonymous';
    element.playbackRate = clipSpeed(entry.clip);
    element.preservesPitch = entry.clip.preservePitch !== false;
    element.addEventListener('loadedmetadata', () => {
      if (players.get(player.entry.clip.id) === player) sync(player, true);
    });
    element.addEventListener('error', () => recover(player, asset));
    container.append(element);
    const proxy = proxies.get(asset.preview);
    if (soundVariant(entry.clip)) useVoice(player, asset);
    else if (proxy) {
      proxy.then((source) => {
        if (players.get(player.entry.clip.id) !== player) return;
        player.usingProxy = true;
        element.src = source;
      }).catch(() => {
        if (players.get(player.entry.clip.id) !== player) return;
        failed.add(asset.preview);
        release(player);
      });
    } else element.src = asset.preview;
    return player;
  }

  return {
    setPace(value) { pace = value; },
    setTimeline(nextEntries, nextAssets) {
      for (const player of players.values()) release(player);
      entries = nextEntries;
      assets = nextAssets;
      scrubber.setTimeline(entries);
      laneVolumes.clear();
      laneBalances.clear();
      for (const { clip } of entries) { laneVolumes.set(clip.trackId, clip.loud ?? 1); laneBalances.set(clip.trackId, clip.rowBalance); }
      for (const [id, { gain, sides }] of lanes) { gain.gain.value = laneLevel(id); sides.set(sideMatrix({ balance: laneBalances.get(id) })); }
    },
    update(time, playing, muted, seek = false) {
      position = time;
      moving = playing;
      masterMuted = muted;
      if (playing && mixer?.state === 'suspended') mixer.resume();
      const needed = new Set();
      for (const entry of entries) {
        if (time >= entry.end || time + readyAhead < entry.start) continue;
        if (time < entry.start && entries.some((other) => other.end > time && alike(other, entry))) continue;
        const asset = assets.get(entry.clip.assetId);
        if (!asset?.preview || failed.has(asset.preview)) continue;
        needed.add(entry.clip.id);
        const player = players.get(entry.clip.id) ?? (time >= entry.start && takeOver(entry) || prepare(entry, asset));
        sync(player, seek);
      }
      for (const [id, player] of players) {
        if (!needed.has(id)) release(player);
      }
    },
    setVolume(id, value) {
      const player = players.get(id);
      if (player) {
        player.volume = value;
        if (!masterMuted) setLevel(player, value * audioGain(player.entry.clip, position - player.entry.start));
      }
    },
    setTrackVolume(id, value) {
      laneVolumes.set(id, value);
      if (lanes.has(id)) lanes.get(id).gain.gain.value = laneLevel(id);
    },
    setTrackBalance(id, value) { lanes.get(id)?.sides.set(sideMatrix({ balance: value })); },
    setBalance(id, change) { const player = players.get(id); if (player) turnSides(player, sideMatrix({ ...player.entry.clip, ...change })); },
    setSolo(ids) { solo = new Set(ids); for (const [id, { gain }] of lanes) gain.gain.value = laneLevel(id); },
    // How much louder the export makes everything, and how high its peaks may go, in decibels.
    setLoudness(decibels, peak = -1) {
      loudness = 10 ** (decibels / 20);
      ceiling = peak - 1;
      if (!master) return;
      master.input.gain.value = loudness;
      master.limiter.threshold.value = ceiling;
      master.back.gain.value = takenBack(ceiling);
    },
    // Plays a short piece at this place. Call it after `update` with the same time.
    scrub(time) {
      if (!masterMuted && !moving) scrubber.play(time);
    },
    // The loudest sample of the last moment, for the meters.
    levels() {
      const samples = new Float32Array(2048);
      const peak = ({ meter }) => { meter.getFloatTimeDomainData(samples); return samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0); };
      const awake = master && (moving || scrubber.sounding);
      return { playing: moving || scrubber.sounding, master: awake ? peak(master) : 0, tracks: new Map(awake ? [...lanes].map(([id, item]) => [id, peak(item)]) : []) };
    },
    setMuted(muted) {
      masterMuted = muted;
      for (const player of players.values()) sync(player);
    },
    pause() {
      moving = false;
      for (const { element } of players.values()) element.pause();
    }
  };
}
