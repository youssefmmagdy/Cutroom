// Records the microphone while the timeline plays. Nothing is recorded before the button is pressed.
const longest = 60 * 60;

export function createVoiceRecorder({ onStart, onStop, onDone, onError }) {
  let running;

  async function start() {
    const job = running = { chunks: [] };
    try {
      job.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (job.stopped) { end(job); return; }
      job.recorder = new MediaRecorder(job.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 160000 });
      job.recorder.addEventListener('dataavailable', ({ data }) => { if (data.size) job.chunks.push(data); });
      job.recorder.addEventListener('start', () => {
        const begun = performance.now();
        onStart();
        // The timeline starts a moment after the recorder, and that moment is cut off again.
        job.skip = Math.min(0.5, (performance.now() - begun) / 1000);
      });
      job.recorder.addEventListener('stop', async () => {
        end(job);
        onStop();
        try { if (job.chunks.length) await onDone(new Uint8Array(await new Blob(job.chunks).arrayBuffer()), job.skip ?? 0); }
        catch (error) { onError(error); }
      });
      job.recorder.start(1000);
      job.timer = setTimeout(stop, longest * 1000);
    } catch (error) {
      end(job);
      onStop();
      onError(error.name === 'NotAllowedError' ? new Error('Windows does not let Cutroom use the microphone. Allow desktop apps in Settings, Privacy, Microphone.')
        : error.name === 'NotFoundError' ? new Error('No microphone is connected.') : error);
    }
  }

  function end(job) {
    clearTimeout(job.timer);
    for (const track of job.stream?.getTracks() ?? []) track.stop();
    if (running === job) running = undefined;
  }

  function stop() {
    if (!running) return;
    running.stopped = true;
    if (running.recorder?.state === 'recording') running.recorder.stop();
  }

  return { start, stop, get active() { return Boolean(running); } };
}
