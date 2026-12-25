import { audioGain, clipSpeed, sourceAfter, speedAt, continues, mustJump, readyAhead, rollIn, sourceAt } from './project-model.js';
import { valueNow } from './keyframes.js';
import { soundVariant } from './voice-effects.js';

export function createAudioPreview(container, makeProxy, makeVoice, onFailure) {
  const players = new Map();
  const proxies = new Map();
  const failed = new Set();
  let entries = [];
  let assets = new Map();
  let position = 0;
  let moving = false;
  let masterMuted = false;
  let mixer;

  // An audio element stops at 100%, so anything louder goes through a gain.
  function setLevel(player, level) {
    if (level > 1 && !player.gain) {
      mixer ??= new AudioContext();
      player.gain = mixer.createGain();
      mixer.createMediaElementSource(player.element).connect(player.gain).connect(mixer.destination);
    }
    if (player.gain) player.gain.gain.value = Math.max(1, level);
    if (level > 1 && mixer.state === 'suspended' && moving) mixer.resume();
    player.element.volume = Math.min(1, level);
  }

  function release(player) {
    player.element.pause();
    player.gain?.disconnect();
    player.element.remove();
    player.element.removeAttribute('src');
    player.element.load();
    players.delete(player.entry.clip.id);
  }

  function sync(player, seek = false) {
    const { element, entry } = player;
    const inside = position >= entry.start && position < entry.end;
    // Shortly before its turn a clip already runs without sound.
    const early = position < entry.start ? rollIn(entry) : 0;
    const running = moving && position >= entry.start - early && position < entry.end;
    if (!running) element.pause();
    element.muted = masterMuted || entry.clip.muted || !inside;
    setLevel(player, (player.volume ?? valueNow(entry.clip, 'volume', sourceAt(entry, position))) * audioGain(entry.clip, position - entry.start));
    if (element.readyState < HTMLMediaElement.HAVE_METADATA) return;
    const target = early ? sourceAfter(entry.clip, -Math.min(early, entry.start - position)) : Math.max(entry.clip.in, sourceAt(entry, position));
    const speed = speedAt(entry.clip, target);
    const rate = Math.min(16, speed * (early && running && !element.seeking && target - element.currentTime > 0.02 ? 1.6 : 1));
    if (element.playbackRate !== rate) element.playbackRate = rate;
    const tolerance = seek || element.paused && !(early && running) ? 0.005 : 0.12 * Math.max(1, speed);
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
  const alike = (a, b) => continues(a, b) && soundVariant(a.clip) === soundVariant(b.clip) && (a.clip.preservePitch !== false) === (b.clip.preservePitch !== false);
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
    const player = { element, entry, usingProxy: false };
    players.set(entry.clip.id, player);
    element.preload = 'auto';
    element.crossOrigin = 'anonymous';
    element.volume = Math.min(1, entry.clip.volume);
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
    setTimeline(nextEntries, nextAssets) {
      for (const player of players.values()) release(player);
      entries = nextEntries;
      assets = nextAssets;
    },
    update(time, playing, muted, seek = false) {
      position = time;
      moving = playing;
      masterMuted = muted;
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
        setLevel(player, value * audioGain(player.entry.clip, position - player.entry.start));
      }
    },
    setMuted(muted) {
      masterMuted = muted;
      for (const { element, entry } of players.values()) element.muted = muted || entry.clip.muted || position < entry.start || position >= entry.end;
    },
    pause() {
      moving = false;
      for (const { element } of players.values()) element.pause();
    }
  };
}
