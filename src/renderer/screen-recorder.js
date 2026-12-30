// One recording of the screen or a window, the camera and the sounds, from the first stream to the finished files.
const micWishes = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const plainSound = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
const even = (value) => Math.max(2, Math.floor(value / 2) * 2);
// About a tenth of a bit for each point: letters stay sharp, and an hour of Full HD is about 5 GB.
const bitrateFor = (width, height, fps) => Math.round(Math.min(60e6, Math.max(6e6, width * height * fps * 0.1)));

export const troubleWith = (error, what) => error.name === 'NotAllowedError' ? new Error(`Windows does not let Cutroom use the ${what}. Allow desktop apps in Settings, Privacy, ${what === 'camera' ? 'Camera' : 'Microphone'}.`)
  : error.name === 'NotFoundError' || error.name === 'OverconstrainedError' ? new Error(`The ${what} is not connected any more.`)
  : error.name === 'NotReadableError' ? new Error(`Another program uses the ${what}, or it does not answer.`) : error;
export const openMicrophone = (id) => navigator.mediaDevices.getUserMedia({ audio: { ...micWishes, deviceId: { exact: id } } }).catch((error) => { throw troubleWith(error, 'microphone'); });
export const cameraWish = (fps) => ({ width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: fps } });
export const openCamera = (id, fps = 30) => navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: id }, ...cameraWish(fps) } }).catch((error) => { throw troubleWith(error, 'camera'); });

// `onDone` gets { parts, errors, points, reason, report }. `onLost` tells that a device went away while the rest goes on.
export function createScreenRecorder({ bridge, onDone, onError, onState = () => {}, beforeSave = async () => {} }) {
  let job;

  const say = (phase, more = {}) => {
    if (!job) return;
    Object.assign(job, { phase, ...more });
    const state = { phase, time: job.time ?? 0, level: job.level ?? 0, key: job.key ?? '', left: job.left, note: job.note };
    onState(state);
    bridge.state(state).catch(() => {});
  };

  const unwatch = (old) => { for (const video of old.watching.splice(0)) video.srcObject = null; };
  // The devices first, and a moment later the worker that may still hold their pictures. The other way round Chromium's helper program
  // for cameras can crash, and then no camera is found for a while.
  function letGo(old) {
    unwatch(old);
    for (const stream of old.streams) for (const track of stream.getTracks()) track.stop();
    const { worker } = old;
    if (worker) { worker.onmessage = worker.onerror = null; setTimeout(() => worker.terminate(), 1000); }
    old.worker = undefined;
    clearTimeout(old.timer);
    if (job === old) job = undefined;
  }

  async function sizeOf(track) {
    // The first picture tells the real size, the settings of a screen can be those that were asked for.
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = new MediaStream([track]);
    await Promise.race([video.play(), new Promise((_, reject) => { setTimeout(() => reject(new Error('No picture arrives from there. Is the window minimized?')), 6000); })]);
    const size = [even(video.videoWidth), even(video.videoHeight)];
    // It goes on until the recording begins, so the source never thinks that nobody looks.
    let seed;
    try { seed = new VideoFrame(video, { timestamp: 0 }); } catch {}
    return { size, seed, video };
  }

  // Camera and microphone are always opened anew: a stream that was on before runs up to an eighth of a second behind.
  async function start({ source, camera, microphone, sound, fps, countdown }) {
    if (job) return;
    const own = job = { streams: [], watching: [], phase: 'opening', worker: undefined };
    try {
      const wanted = [];
      const add = (name, stream, track) => { if (!own.streams.includes(stream)) own.streams.push(stream); wanted.push({ name, track, kind: track.kind }); };
      if (source) {
        await bridge.choose(source, sound);
        // Always 60: a screen that is read 30 times a second comes later than its sound. The newest picture of each place is kept.
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 60, max: 60 } }, audio: sound ? plainSound : false })
          .catch((error) => { throw error.name === 'NotAllowedError' || error.name === 'AbortError' ? new Error('This screen or window cannot be recorded. Choose another one.') : error; });
        add('screen', stream, stream.getVideoTracks()[0]);
        if (stream.getAudioTracks()[0]) add('computer', stream, stream.getAudioTracks()[0]);
        else if (sound) own.note = 'The sound of the computer cannot be recorded here.';
      }
      if (camera) { const stream = await openCamera(camera, Math.min(fps, 60)); add('camera', stream, stream.getVideoTracks()[0]); }
      if (microphone) { const stream = await openMicrophone(microphone); add('microphone', stream, stream.getAudioTracks()[0]); }
      if (!wanted.length) throw new Error('Choose something to record.');
      const orders = [];
      for (const { name, track, kind } of wanted) {
        if (kind === 'video') {
          const { size: [width, height], seed, video } = await sizeOf(track);
          own.watching.push(video);
          // The camera gives its own number of pictures, usually 30.
          const rate = name === 'camera' ? (track.getSettings().frameRate > 45 ? Math.min(fps, 60) : 30) : fps;
          orders.push({ name, kind, track, seed, width, height, fps: rate, bitrate: bitrateFor(width, height, rate) });
        } else {
          const { sampleRate = 48000, channelCount = 1 } = track.getSettings();
          orders.push({ name, kind, track, rate: sampleRate, channels: name === 'computer' ? 2 : Math.min(2, channelCount) });
        }
      }
      if (own !== job) { letGo(own); return; }
      const shown = orders.find(({ name }) => name === 'screen');
      own.key = (await bridge.prepare({ aside: Boolean(source), source, width: shown?.width, height: shown?.height })).key;
      own.prepared = true;
      own.worker = new Worker('record-worker.js');
      const ready = new Promise((resolve, reject) => { own.ready = resolve; own.broken = reject; });
      ready.catch(() => {});
      listen(own, orders.length);
      for (const { track, ...order } of orders) {
        const { readable } = new MediaStreamTrackProcessor({ track, maxBufferSize: order.kind === 'video' ? 4 : 100 });
        own.worker.postMessage({ type: 'add', ...order, readable }, [readable, ...(order.seed ? [order.seed] : [])]);
      }
      for (let left = countdown; left > 0 && !own.command; left--) {
        say('countdown', { left });
        await new Promise((resolve) => { own.skip = resolve; own.timer = setTimeout(resolve, 1000); });
      }
      if (!countdown) await new Promise((resolve) => { setTimeout(resolve, 400); });
      await Promise.race([ready, new Promise((_, reject) => { setTimeout(() => reject(new Error('The recording could not start, because a device sends nothing.')), 8000); })]);
      if (own.command) { await cancel(own); return; }
      await bridge.begin(orders.map(({ track, bitrate, kind, seed, ...part }) => part));
      own.begun = true;
      own.worker.postMessage({ type: 'start' });
      unwatch(own);
      say('running', { time: 0, left: undefined });
    } catch (error) { await cancel(own); onError(error); }
  }

  async function cancel(own) {
    letGo(own);
    // Either way the camera and the screen are closed again.
    await (own.prepared ? bridge.discard() : bridge.close()).catch(() => {});
    onState({ phase: 'idle' });
  }

  function listen(own, count) {
    let added = 0;
    own.saving = Promise.resolve();
    own.worker.onerror = (event) => { own.broken(new Error(event.message)); };
    own.worker.onmessage = ({ data }) => {
      if (data.type === 'added' && ++added === count) own.ready();
      else if (data.type === 'time' && own.phase === 'running') { own.time = data.time; own.level = data.level; say('running'); }
      else if (data.type === 'piece') own.saving = Promise.all([own.saving, bridge.write(data.name, data.piece, data.entries, data.setup)]).catch((error) => { own.saving = Promise.resolve(); halt(error.message.replace(/^.*?Error: /, '')); });
      else if (data.type === 'ended') lost(own, data.name);
      else if (data.type === 'error') { own.broken(new Error(data.message)); if (own.begun) halt(data.message); }
      else if (data.type === 'stopped') own.stopped?.(data);
    };
  }

  // The window that is recorded was closed, or a device was unplugged. Without the main picture there is nothing left to record.
  function lost(own, name) {
    if (own !== job || !own.begun || own.phase === 'saving') return;
    if (name === 'screen' || name === 'camera' && !own.streams.some((stream) => stream.getVideoTracks().some((track) => track.readyState === 'live'))) halt(name === 'screen' ? 'The window that was recorded was closed.' : 'The camera was unplugged.');
    else say(own.phase, { note: `The ${name === 'computer' ? 'sound of the computer' : name} stopped. The rest goes on.` });
  }
  const halt = (reason) => stop(reason);

  async function stop(reason) {
    const own = job;
    if (!own || own.phase === 'saving') return;
    if (!own.begun) { own.command = 'stop'; own.skip?.(); return; }
    say('saving');
    try {
      const ended = await new Promise((resolve, reject) => {
        own.stopped = resolve;
        own.worker.postMessage({ type: 'stop' });
        setTimeout(() => reject(new Error('late')), 15000);
      }).catch(() => undefined);
      await own.saving.catch(() => {});
      letGo(own);
      await beforeSave();
      const result = await bridge.finish();
      onState({ phase: 'idle' });
      await onDone({ ...result, length: ended?.length, report: ended?.report, reason: reason ?? own.note });
    } catch (error) { letGo(own); onState({ phase: 'idle' }); onError(error); }
  }

  function pause() {
    if (job?.phase === 'running') { job.worker.postMessage({ type: 'pause' }); say('paused'); }
    else if (job?.phase === 'paused') { job.worker.postMessage({ type: 'resume' }); say('running'); }
  }

  async function discard() {
    const own = job;
    if (!own || own.phase === 'saving') return;
    if (!own.begun) { own.command = 'discard'; own.skip?.(); return; }
    await cancel(own);
  }

  bridge.onCommand(({ command, reason }) => { if (command === 'pause') pause(); else if (command === 'discard') discard(); else stop(reason); });
  return { start, stop, pause, discard, get active() { return Boolean(job); }, get phase() { return job?.phase ?? 'idle'; } };
}
