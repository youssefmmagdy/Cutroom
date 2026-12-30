// The recorder beside the window: what may be recorded, the small bar, the key that stops, and where the pointer is.
// A recording starts only from Cutroom's own window after a person pressed the button. The AI has no way here.
const { BrowserWindow, desktopCapturer, globalShortcut, powerSaveBlocker, screen, session } = require('electron');
const path = require('node:path');
const { createRecordings, fullDisk } = require('./recordings.cjs');

const stopKey = 'Control+F9';
const barSizes = { full: [462, 62], small: [40, 40] };
const pointsEvery = 100;

function createRecorder({ window, handle, tell, folder, run, ffmpeg, importPaths, log }) {
  const recordings = createRecordings({ folder, run, ffmpeg });
  let open = false;
  let known = new Map();
  let chosen;
  let bar;
  let live;

  const own = (contents) => contents !== null && contents === window()?.webContents;
  // Which of the wishes of the page are allowed: the microphone as ever, the camera and the screen only while the recorder is open.
  const allows = (contents, permission, types = []) => own(contents) && types.length > 0
    && (permission === 'media' && types.every((type) => type === 'audio' || type === 'video' && open) || permission === 'display-capture' && open);

  async function sources() {
    if (!open) throw new Error('Open the recorder first.');
    const hidden = new Set([window(), bar].filter(Boolean).map((one) => one.getMediaSourceId().split(':')[1]));
    const all = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 384, height: 216 }, fetchWindowIcons: false });
    known = new Map(all.filter(({ id }) => !id.startsWith('window:') || !hidden.has(id.split(':')[1])).map((source) => [source.id, source]));
    const displays = screen.getAllDisplays();
    return [...known.values()].map((source) => {
      const display = displays.find(({ id }) => String(id) === source.display_id);
      const kind = source.id.startsWith('screen:') ? 'screen' : 'window';
      const picture = source.thumbnail?.isEmpty() === false ? new Uint8Array(source.thumbnail.toJPEG(80)) : undefined;
      return { id: source.id, kind, name: source.name, picture, ...(display && { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) }) };
    });
  }

  session.defaultSession.setDisplayMediaRequestHandler((request, answer) => {
    const source = open && request.frame === window()?.webContents.mainFrame && chosen && known.get(chosen.id);
    if (!source) { answer(null); return; }
    // Only the stand-in of a check has a `frame`: Windows gives no steady pictures of a window that lies outside the screens.
    answer({ video: source.frame ?? { id: source.id, name: source.name }, ...(chosen.sound && request.audioRequested && { audio: 'loopback' }) });
  });

  // Where the picture of the recording lies on the desk. Windows does not tell where a window is, so a window counts only when it
  // fills its screen.
  function areaOf(id, width, height) {
    const display = screen.getAllDisplays().find((one) => String(one.id) === known.get(id)?.display_id);
    if (id.startsWith('screen:')) return (display ?? screen.getPrimaryDisplay()).bounds;
    const near = (box, scale) => Math.abs(box.width * scale - width) <= 24 && Math.abs(box.height * scale - height) <= 24;
    for (const one of screen.getAllDisplays()) for (const box of [one.workArea, one.bounds]) if (near(box, one.scaleFactor)) return box;
  }

  // The card shrinks to its right end and grows back from there, so the small button lies where the card was.
  function sizeBar(size) {
    if (!bar || bar.isDestroyed()) return;
    const old = bar.getBounds();
    const [width, height] = barSizes[size];
    let [x, y] = [old.x + old.width - width, Math.round(old.y + (old.height - height) / 2)];
    // After it was moved to an edge, the whole card stays on the screen.
    const { workArea: area } = screen.getDisplayMatching(old);
    if (old.x < area.x + area.width && old.x + old.width > area.x && old.y < area.y + area.height && old.y + old.height > area.y) {
      x = Math.max(area.x, Math.min(x, area.x + area.width - width));
      y = Math.max(area.y, Math.min(y, area.y + area.height - height));
    }
    bar.setBounds({ x, y, width, height });
  }

  function showBar(display) {
    const { workArea } = display;
    const [width, height] = barSizes.full;
    bar = new BrowserWindow({ width, height, x: workArea.x + workArea.width - width - 14, y: workArea.y + workArea.height - height - 14, show: false, frame: false,
      transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Cutroom recorder',
      webPreferences: { preload: path.join(__dirname, 'record-bar-preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
    // The bar is not in the recording.
    bar.setContentProtection(true);
    bar.setAlwaysOnTop(true, 'screen-saver');
    const { webContents } = bar;
    webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    webContents.on('will-navigate', (event) => event.preventDefault());
    webContents.ipc.on('recorder:bar', (_event, command) => { if (['pause', 'stop', 'discard'].includes(command)) tell('recorder:command', { command }); else if (Object.hasOwn(barSizes, command)) sizeBar(command); });
    webContents.once('did-finish-load', () => { if (live?.state && bar && !bar.isDestroyed()) webContents.send('recorder:state', live.state); });
    // The card never shrinks in the hand that moves it.
    let moving = false;
    const move = (now) => { if (moving !== now) webContents.send('recorder:moving', moving = now); };
    bar.on('will-move', () => move(true));
    bar.on('moved', () => move(false));
    const shown = bar;
    bar.once('ready-to-show', () => { if (!shown.isDestroyed()) shown.showInactive(); });
    // Without the bar nobody would see that a recording runs.
    bar.on('closed', () => { if (bar === shown) { bar = undefined; if (live) tell('recorder:command', { command: 'stop' }); } });
    bar.loadURL('cutroom://editor/record-bar.html').catch((error) => log.write('recorder', error));
  }

  function cleanUp() {
    if (!live) return;
    clearInterval(live.timer);
    if (live.key) globalShortcut.unregister(stopKey);
    if (live.blocker !== undefined) powerSaveBlocker.stop(live.blocker);
    const aside = live.aside;
    live = undefined;
    // With the recording the permissions end too.
    open = false;
    chosen = undefined;
    known.clear();
    const old = bar;
    bar = undefined;
    if (old && !old.isDestroyed()) old.destroy();
    const main = window();
    if (!main || main.isDestroyed()) return;
    main.webContents.setBackgroundThrottling(true);
    if (aside) { main.restore(); main.focus(); }
  }

  // Cutroom steps aside before the countdown, so its window is not in the first pictures.
  handle('recorder:prepare', ({ aside, source, width, height } = {}) => {
    if (!open || live) throw new Error('Open the recorder first.');
    const main = window();
    const key = globalShortcut.register(stopKey, () => tell('recorder:command', { command: 'stop' }));
    const area = source && known.has(source) ? areaOf(source, width, height) : undefined;
    live = { key, aside: aside === true, area, at: 0, running: false, since: 0, blocker: powerSaveBlocker.start('prevent-display-sleep') };
    main.webContents.setBackgroundThrottling(false);
    showBar(area ? screen.getDisplayMatching(area) : screen.getDisplayMatching(main.getBounds()));
    if (live.aside) main.minimize();
    return { key: key ? 'Ctrl F9' : '', pointer: Boolean(area) };
  });
  handle('recorder:begin', async (parts) => {
    if (!open || !live) throw new Error('Open the recorder first.');
    const begun = await recordings.begin(Array.isArray(parts) ? parts : [], { onFull: (reason) => tell('recorder:command', { command: 'stop', reason }) });
    live.timer = setInterval(() => {
      if (!live?.running || !live.area) return;
      const { x, y } = screen.getCursorScreenPoint();
      const { area } = live;
      recordings.point(live.at + (performance.now() - live.since) / 1000, (x - area.x) / area.width, (y - area.y) / area.height);
    }, pointsEvery);
    return begun;
  });
  handle('recorder:write', (name, piece, entries, setup) => recordings.write(name, piece, entries, setup));
  // What the bar shows, and the clock of the recording for the pointer.
  handle('recorder:state', (state) => {
    if (!live || !state) return;
    Object.assign(live, { state, running: state.phase === 'running', at: Number(state.time) || 0, since: performance.now() });
    if (bar && !bar.isDestroyed()) bar.webContents.send('recorder:state', state);
  });
  const brought = async ({ files, failed, points }) => {
    const parts = {};
    const errors = [...failed];
    for (const [name, file] of Object.entries(files)) {
      const { imported: [asset], errors: wrong } = await importPaths([file]);
      if (asset) parts[name] = asset; else errors.push(...wrong);
    }
    if (!Object.keys(parts).length) throw new Error(errors[0]);
    return { parts, errors, points };
  };
  handle('recorder:finish', async () => {
    try { return await brought(await recordings.finish()); }
    finally { cleanUp(); }
  });
  handle('recorder:discard', async () => { try { await recordings.discard(); } finally { cleanUp(); } });
  handle('recorder:open', () => { open = true; });
  handle('recorder:close', () => { if (!live) { open = false; chosen = undefined; known.clear(); } });
  handle('recorder:sources', sources);
  handle('recorder:choose', (id, sound) => { if (!open || !known.has(id)) throw new Error('This window is not there any more.'); chosen = { id, sound: sound === true }; });
  handle('recorder:unfinished', () => live ? [] : recordings.unfinished());
  handle('recorder:rescue', async (id) => brought(await recordings.rescue(id)));
  handle('recorder:remove', (id) => recordings.remove(id));

  // The page is gone or new: nothing may go on without it. What was recorded is offered at the next start.
  const drop = async () => { open = false; chosen = undefined; cleanUp(); await recordings.abandon(); };
  return { allows, drop, get running() { return Boolean(live); }, stop: () => tell('recorder:command', { command: 'stop' }) };
}

module.exports = { createRecorder, fullDisk };
