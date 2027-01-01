// The window where a person chooses what to record. Camera and microphone are used only while it is open or a recording runs.
import { icon } from './icons.js';
import { cameraWish, openCamera, openMicrophone } from './screen-recorder.js';

const place = 'record-choice';
const usual = { mode: 'screen', microphone: '', microphoneOn: true, camera: '', cameraOn: false, sound: true, fps: 60, countdown: true };
const make = (html) => { const box = document.createElement('template'); box.innerHTML = html; return box.content.firstElementChild; };

export function createRecordPanel({ bridge, recorder, onError }) {
  document.head.append(make('<link rel="stylesheet" href="recorder.css">'));
  const dialog = make(`<dialog id="record-dialog" aria-labelledby="record-title">
    <div class="dialog-heading"><span class="dialog-icon"><i class="dynamic-icon">${icon('monitor')}</i></span><h2 id="record-title">Record</h2>
      <button class="icon-button dialog-close" type="button" data-record="close" aria-label="Close"><i class="dynamic-icon">${icon('x')}</i></button></div>
    <div class="segments record-modes" role="group" aria-label="What to record">
      <button type="button" data-mode="screen">Whole screen</button><button type="button" data-mode="window">One window</button><button type="button" data-mode="camera">Only the camera</button></div>
    <div class="record-body">
      <div class="record-stage">
        <div class="record-sources" id="record-sources" role="listbox" aria-label="Screens and windows"></div>
        <p class="record-empty" id="record-empty" hidden></p>
        <button type="button" class="record-again" data-record="again">Look again</button>
        <div class="record-camera" id="record-camera"><video id="record-live" muted playsinline></video><span id="record-camera-note"></span></div>
      </div>
      <div class="record-settings">
        <label class="record-row"><span><strong>Microphone</strong></span><input type="checkbox" id="record-mic-on"></label>
        <select id="record-mic" aria-label="Microphone"></select>
        <div class="record-meter" id="record-meter" role="img" aria-label="How loud the microphone is"><i></i></div>
        <p class="record-trouble" id="record-mic-trouble" hidden></p>
        <label class="record-row"><span><strong>Camera</strong><small id="record-camera-hint">As a small picture you can move or hide later</small></span><input type="checkbox" id="record-camera-on"></label>
        <select id="record-cameras" aria-label="Camera"></select>
        <p class="record-trouble" id="record-camera-trouble" hidden></p>
        <label class="record-row" id="record-sound-row"><span><strong>Sound of the computer</strong><small>What plays while you record</small></span><input type="checkbox" id="record-sound"></label>
        <div class="record-row"><span><strong>Pictures a second</strong></span><div class="segments" role="group" aria-label="Pictures a second"><button type="button" data-fps="30">30</button><button type="button" data-fps="60">60</button></div></div>
        <label class="record-row"><span><strong>Countdown</strong><small>3 seconds before it starts</small></span><input type="checkbox" id="record-countdown"></label>
      </div>
    </div>
    <div class="dialog-actions"><p class="record-hint">Everything stays on this computer. A small bar shows the time, and <kbd>Ctrl F9</kbd> stops from anywhere.</p>
      <button class="button primary record-start" type="button" data-record="start"><span class="record-dot"></span>Start recording</button></div>
  </dialog>`);
  document.body.append(dialog);
  const $ = (id) => dialog.querySelector(`#${id}`);
  let choice = { ...usual };
  let sources = [];
  let chosen;
  let camera;
  let microphone;
  let meter;
  let turn = 0;
  let [tries, later] = [0, undefined];
  // Only the newest wish for a device counts. An older one that still comes is closed again.
  const asked = { camera: 0, microphone: 0 };
  // A device that was in use a moment ago, by the last recording or another program, needs a moment.
  async function patient(open) {
    try { return await open(); }
    catch (error) { if (error.message.includes('Allow desktop apps')) throw error; await new Promise((resolve) => { setTimeout(resolve, 700); }); return open(); }
  }

  try { const kept = JSON.parse(localStorage.getItem(place)); for (const key of Object.keys(usual)) if (typeof kept?.[key] === typeof usual[key]) choice[key] = kept[key]; } catch {}
  if (!['screen', 'window', 'camera'].includes(choice.mode)) choice.mode = 'screen';
  if (choice.fps !== 30) choice.fps = 60;
  const change = (values) => { Object.assign(choice, values); localStorage.setItem(place, JSON.stringify(choice)); paint(); };
  const withCamera = () => choice.mode === 'camera' || choice.cameraOn;
  const trouble = (id, text) => { $(id).textContent = text ?? ''; $(id).hidden = !text; };

  function paint() {
    for (const button of dialog.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === choice.mode));
    for (const button of dialog.querySelectorAll('[data-fps]')) button.setAttribute('aria-pressed', String(Number(button.dataset.fps) === choice.fps));
    const only = choice.mode === 'camera';
    dialog.dataset.mode = choice.mode;
    $('record-mic-on').checked = choice.microphoneOn;
    $('record-camera-on').checked = withCamera();
    $('record-camera-on').disabled = only;
    $('record-camera-hint').hidden = only;
    $('record-sound').checked = choice.sound;
    $('record-sound-row').hidden = only;
    $('record-countdown').checked = choice.countdown;
    $('record-mic').hidden = $('record-meter').hidden = !choice.microphoneOn;
    $('record-cameras').hidden = $('record-camera').hidden = !withCamera();
    const shown = sources.filter(({ kind }) => kind === choice.mode);
    if (!only && !shown.some(({ id }) => id === chosen)) chosen = shown[0]?.id;
    for (const card of $('record-sources').children) { card.hidden = card.dataset.kind !== choice.mode; card.setAttribute('aria-selected', String(card.dataset.id === chosen)); }
    $('record-sources').hidden = dialog.querySelector('.record-again').hidden = only;
    $('record-empty').hidden = only || shown.length > 0;
    $('record-empty').textContent = choice.mode === 'window' ? 'No open window was found. Open it, then look again. A minimized window has no picture.' : 'No screen was found. Look again.';
    dialog.querySelector('[data-record=start]').disabled = only ? !camera : !chosen;
  }

  async function look() {
    const own = turn;
    const found = await bridge.sources();
    if (own !== turn) return;
    sources = found;
    const cards = await Promise.all(sources.map(async ({ id, kind, name, picture, width, height }) => {
      const card = make('<button type="button" role="option" class="record-source"><canvas width="384" height="216"></canvas><span></span><small></small></button>');
      Object.assign(card.dataset, { id, kind });
      card.title = name;
      card.querySelector('span').textContent = name;
      card.querySelector('small').textContent = width ? `${width} × ${height}` : '';
      if (picture) {
        const image = await createImageBitmap(new Blob([picture], { type: 'image/jpeg' })).catch(() => undefined);
        if (image) { const scale = Math.min(384 / image.width, 216 / image.height); card.firstElementChild.getContext('2d').drawImage(image, (384 - image.width * scale) / 2, (216 - image.height * scale) / 2, image.width * scale, image.height * scale); }
      }
      return card;
    }));
    $('record-sources').replaceChildren(...cards);
    paint();
  }

  const stopStream = (stream) => { for (const track of stream?.getTracks() ?? []) track.stop(); };
  function fill(select, devices, wanted, none) {
    select.replaceChildren(...devices.map(({ deviceId, label }, index) => new Option(label.replace(/ \([\da-f]{4}:[\da-f]{4}\)$/, '') || `Device ${index + 1}`, deviceId)));
    if (!devices.length) select.append(new Option(none, ''));
    select.disabled = !devices.length;
    select.value = devices.some(({ deviceId }) => deviceId === wanted) ? wanted : devices[0]?.deviceId ?? '';
  }
  async function listDevices() {
    const all = await navigator.mediaDevices.enumerateDevices();
    const real = (kind) => all.filter((device) => device.kind === kind && device.deviceId && device.deviceId !== 'communications');
    const [sounds, pictures] = [real('audioinput'), real('videoinput')];
    // Windows can give an empty list for a moment. What is seen and heard right now stays chosen.
    if (sounds.length || !microphone?.stream.active) fill($('record-mic'), sounds, choice.microphone, 'No microphone is connected');
    if (pictures.length || !camera?.active) fill($('record-cameras'), pictures, choice.camera, tries && withCamera() ? 'Looking for the camera…' : 'No camera is connected');
    if (!pictures.length && withCamera() && !camera?.active) lookAgain();
  }
  // A camera that was just in use can be missing for a few seconds, or end by itself.
  function lookAgain() {
    if (!tries) return;
    tries--;
    clearTimeout(later);
    const own = turn;
    later = setTimeout(async () => {
      if (own !== turn || !dialog.open || !withCamera() || camera?.active) return;
      await listDevices().catch(() => {});
      if (own === turn && $('record-cameras').value) see();
    }, 900);
  }

  function dropMicrophone() { cancelAnimationFrame(meter); microphone?.sound.close(); stopStream(microphone?.stream); microphone = undefined; $('record-meter').firstElementChild.style.transform = 'scaleX(0)'; }
  async function hear() {
    dropMicrophone();
    trouble('record-mic-trouble');
    const [own, id, wish] = [turn, $('record-mic').value, ++asked.microphone];
    if (!choice.microphoneOn || !id) return;
    try {
      const stream = await patient(() => openMicrophone(id));
      if (own !== turn || wish !== asked.microphone || !choice.microphoneOn || id !== $('record-mic').value) { stopStream(stream); return; }
      const sound = new AudioContext();
      const eye = sound.createAnalyser();
      eye.fftSize = 1024;
      sound.createMediaStreamSource(stream).connect(eye);
      microphone = { stream, sound };
      const values = new Float32Array(eye.fftSize);
      let level = 0;
      const show = () => {
        eye.getFloatTimeDomainData(values);
        level = Math.max(level * 0.92, Math.sqrt(values.reduce((most, value) => Math.max(most, Math.abs(value)), 0)));
        $('record-meter').firstElementChild.style.transform = `scaleX(${Math.min(1, level)})`;
        meter = requestAnimationFrame(show);
      };
      show();
    } catch (error) { trouble('record-mic-trouble', error.message); }
  }

  function dropCamera() { stopStream(camera); camera = undefined; $('record-live').srcObject = null; }
  async function see() {
    dropCamera();
    trouble('record-camera-trouble');
    const [own, id, wish] = [turn, $('record-cameras').value, ++asked.camera];
    if (withCamera() && id) try {
      const stream = await patient(() => openCamera(id, choice.fps));
      if (own !== turn || wish !== asked.camera || !withCamera() || id !== $('record-cameras').value) { stopStream(stream); return; }
      camera = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => { if (camera === stream) { dropCamera(); paint(); lookAgain(); } });
      $('record-live').srcObject = stream;
      $('record-live').play().catch(() => {});
    } catch (error) { if (own !== turn || wish !== asked.camera) return; if (tries && /not connected/.test(error.message)) lookAgain(); else trouble('record-camera-trouble', error.message); }
    paint();
  }

  async function open() {
    if (dialog.open || recorder.active) return;
    turn++;
    tries = 8;
    await bridge.open();
    dialog.showModal();
    paint();
    await Promise.all([look().catch(onError), listDevices().then(() => Promise.all([hear(), see()])).catch(onError)]);
    // Windows tells the names of the devices only once one of them was opened.
    if ([...$('record-mic').options, ...$('record-cameras').options].some(({ text }) => text.startsWith('Device '))) await listDevices().catch(() => {});
  }

  let starting = false;
  dialog.addEventListener('close', () => { turn++; dropMicrophone(); dropCamera(); if (!starting) bridge.close().catch(() => {}); });

  async function start() {
    const only = choice.mode === 'camera';
    const wish = { source: only ? undefined : chosen, camera: withCamera() ? $('record-cameras').value : '', microphone: choice.microphoneOn ? $('record-mic').value : '', sound: !only && choice.sound,
      fps: choice.fps, countdown: choice.countdown ? 3 : 0 };
    starting = true;
    dialog.close();
    try { await recorder.start(wish); } finally { starting = false; }
  }

  dialog.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (!button) return;
    if (button.dataset.mode) { change({ mode: button.dataset.mode }); if (withCamera() !== Boolean(camera)) see(); }
    else if (button.dataset.fps) { change({ fps: Number(button.dataset.fps) }); camera?.getVideoTracks()[0].applyConstraints(cameraWish(choice.fps)).catch(() => {}); }
    else if (button.dataset.id) { chosen = button.dataset.id; paint(); }
    else if (button.dataset.record === 'close') dialog.close();
    else if (button.dataset.record === 'again') look().catch(onError);
    else if (button.dataset.record === 'start') start().catch(onError);
  });
  dialog.addEventListener('dblclick', ({ target }) => { if (target.closest('[data-id]') && !dialog.querySelector('[data-record=start]').disabled) start().catch(onError); });
  $('record-mic-on').addEventListener('change', ({ target }) => { change({ microphoneOn: target.checked }); hear(); });
  $('record-mic').addEventListener('change', ({ target }) => { change({ microphone: target.value }); hear(); });
  $('record-camera-on').addEventListener('change', ({ target }) => { change({ cameraOn: target.checked }); see(); });
  $('record-cameras').addEventListener('change', ({ target }) => { change({ camera: target.value }); see(); });
  $('record-sound').addEventListener('change', ({ target }) => change({ sound: target.checked }));
  $('record-countdown').addEventListener('change', ({ target }) => change({ countdown: target.checked }));
  navigator.mediaDevices.addEventListener('devicechange', () => { if (dialog.open) listDevices().then(() => { if (!microphone) hear(); if (!camera) see(); }).catch(() => {}); });

  return { open, get opened() { return dialog.open; } };
}

const lasting = (length) => `${length >= 60 ? `${Math.floor(length / 60)} min ` : ''}${Math.floor(length % 60)} s`;

// Resolves with the value of the button. Closing the question counts as `otherwise`.
function question(id, title, note, answers, otherwise) {
  const dialog = make(`<dialog id="${id}"><form method="dialog"><div class="dialog-heading"><span class="dialog-icon"><i class="dynamic-icon">${icon('monitor')}</i></span><h2>${title}</h2></div>
    <p class="dialog-note"></p><div class="dialog-actions">${answers.map(([value, name, main]) => `<button class="button ${main ? 'primary' : 'secondary'}" value="${value}"${main ? ' autofocus' : ''}>${name}</button>`).join('')}</div></form></dialog>`);
  dialog.querySelector('p').textContent = note;
  document.body.append(dialog);
  dialog.returnValue = otherwise;
  dialog.showModal();
  return new Promise((resolve) => { dialog.addEventListener('close', () => { dialog.remove(); resolve(dialog.returnValue); }, { once: true }); });
}

// What an interrupted recording left. Resolves with 'rescue', 'remove' or 'later'.
export function askAboutRest({ started, length }) {
  const when = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(started));
  return question('record-rest', 'A recording was not finished', `Cutroom stopped while you recorded on ${when}. ${lasting(length)} were saved.`,
    [['remove', 'Delete it'], ['later', 'Later'], ['rescue', 'Put it in a new project', true]], 'later');
}

// A finished recording. Resolves with 'edit' or 'save'.
export function askWhatNext({ parts, words }) {
  const names = { screen: 'screen', camera: 'camera', microphone: 'microphone', computer: 'computer sound' };
  const what = new Intl.ListFormat('en').format(Object.keys(parts).map((part) => names[part]));
  const length = Math.max(...Object.values(parts).map(({ duration }) => duration));
  return question('record-next', 'Your recording is ready', `${words ? `${words} ` : ''}${lasting(length)} with ${what}. It stays in this project, whatever you choose.`,
    [['save', 'Save as a video'], ['edit', 'Edit it', true]], 'edit');
}
