// Runs the real app for a check without showing or playing anything: off-screen, muted, with its own data folder and its own pipe,
// so nothing reaches the Cutroom of the person at this computer.
// node scripts/look.cjs <check.cjs> [seconds=60] [size=1680x1000] [shots=<folder>] [data=<folder>] [app=<folder of another version>] [any=value ...]
// Without data= the folder is a new one that goes away afterwards. Pictures from shot() go to <temp>/cutroom-shots/<check>.
// The check exports async ({ js, until, shot, wait, key, mouse, pick, open, window, app, data, shots, options }) => { ... }
// A mistake is told in words. Without this Electron opens an error window on the screen of the person at this computer.
process.on('uncaughtException', (error) => { console.error(error); process.exit(1); });
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const words = process.argv.slice(process.argv.findIndex((word) => path.resolve(word) === __filename) + 1).filter((word) => !word.startsWith('--'));
const options = Object.fromEntries(words.slice(1).map((word) => [word.split('=')[0], word.slice(word.indexOf('=') + 1)]));
const seconds = Number(options.seconds) || 60;

if (!process.versions.electron) {
  if (!words[0]) throw new Error('Name a check: node scripts/look.cjs <check.cjs>');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const made = options.data ? '' : fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-look-'));
  // The run ends at once when the check is done. What it leaves in the temporary folder goes away with its data.
  const temp = path.join(made || path.resolve(options.data), 'temp');
  fs.mkdirSync(temp, { recursive: true });
  Object.assign(env, { TEMP: temp, TMP: temp });
  // Without the -- Electron takes a second argument with a drive letter for a web address and ends at once.
  spawn(require('electron'), [__filename, '--', ...words, ...(options.shots ? [] : [`shots=${path.join(os.tmpdir(), 'cutroom-shots', path.basename(words[0], path.extname(words[0])))}`]), ...(made ? [`data=${made}`] : [])], { env, stdio: 'inherit', windowsHide: true }).on('exit', async (code) => {
    process.exitCode = code ?? 1;
    // Windows holds the files of an ended program for a moment.
    for (let turn = 0; made && turn < 20; turn++) try { fs.rmSync(made, { recursive: true, force: true }); return; } catch { await new Promise((resolve) => setTimeout(resolve, 500)); }
  });
} else {
  const { app, BrowserWindow, desktopCapturer, dialog, globalShortcut, Notification } = require('electron');
  const root = path.resolve(options.app ?? path.join(__dirname, '..'));
  const data = path.resolve(options.data ?? fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-look-')));
  if (path.dirname(data).toLowerCase() === app.getPath('appData').toLowerCase()) throw new Error('This folder belongs to the real app.');
  const shots = path.resolve(options.shots ?? path.join(os.tmpdir(), 'cutroom-shots', path.basename(words[0], path.extname(words[0]))));
  for (const folder of [data, shots]) fs.mkdirSync(folder, { recursive: true });
  app.setPath('userData', data);
  process.env.CUTROOM_PIPE = `\\\\.\\pipe\\cutroom-look-${process.pid}`;
  app.commandLine.appendSwitch('mute-audio');
  // Cameras and microphones are Chromium's drawn ones, never those of the person at this computer.
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  // camera=<file.y4m or .mjpeg> shows this video instead of the drawn camera, whose helper program in Chromium can crash when it is closed.
  if (options.camera) app.commandLine.appendSwitch('use-file-for-fake-video-capture', path.resolve(options.camera));
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
  const [width, height] = (options.size ?? '1680x1000').split('x').map(Number);
  const showInactive = BrowserWindow.prototype.showInactive;
  // Small windows, such as the bar of the recorder, keep their size. No window ever gets a place on the screen.
  BrowserWindow.prototype.showInactive = function () { this.setSkipTaskbar(true); this.setPosition(-9000, 100); showInactive.call(this); };
  BrowserWindow.prototype.show = function () { this.setSkipTaskbar(true); this.setPosition(-9000, 100); if (this.isResizable()) this.setSize(width, height); this.showInactive(); };
  BrowserWindow.prototype.restore = BrowserWindow.prototype.minimize = () => {};
  // A check never sees the screen or the windows of that person, and takes no key away from them. Both can be replaced by a check.
  desktopCapturer.getSources = async () => [];
  const taken = new Map();
  globalShortcut.register = (key, action) => { taken.set(key, action); return true; };
  globalShortcut.unregister = (key) => taken.delete(key);
  globalShortcut.isRegistered = (key) => taken.has(key);
  BrowserWindow.prototype.maximize = BrowserWindow.prototype.focus = Notification.prototype.show = () => {};
  // Full screen would bring a window back onto the display.
  BrowserWindow.prototype.setFullScreen = () => {};
  let picked = [];
  dialog.showOpenDialog = async () => ({ canceled: !picked.length, filePaths: picked });
  dialog.showSaveDialog = async (...all) => ({ canceled: false, filePath: path.join(data, path.basename(all.at(-1).defaultPath ?? 'file')) });
  dialog.showErrorBox = (title, text) => console.log('ERROR BOX', title, text);
  // Questions of the app get the answer that Escape gives.
  const answered = (...all) => { const { message, cancelId = 0 } = all.at(-1); console.log('QUESTION', message); return { response: cancelId, checkboxChecked: false }; };
  dialog.showMessageBox = async (...all) => answered(...all);
  dialog.showMessageBoxSync = (...all) => answered(...all).response;
  app.on('browser-window-created', (_event, made) => made.webContents.on('console-message', ({ level, message, sourceId, lineNumber }) => {
    if (['error', 'warning'].includes(level)) console.log(`PAGE ${level}: ${message} (${path.basename(sourceId)}:${lineNumber})`);
  }));
  const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
  setTimeout(() => { console.log(`STOPPED after ${seconds} seconds`); app.exit(2); }, seconds * 1000);
  require(path.join(root, 'src/main/index.cjs'));
  app.whenReady().then(async () => {
    let window;
    while (!window) { await wait(100); window = BrowserWindow.getAllWindows().find((one) => one.webContents.getURL().endsWith('index.html')); }
    await wait(1200);
    const js = (code) => window.webContents.executeJavaScript(`(async () => { ${code} })()`, true);
    const until = async (code, time = 20000) => {
      for (const end = Date.now() + time; Date.now() < end; await wait(120)) { const value = await js(`return ${code}`); if (value) return value; }
      throw new Error(`This never came true: ${code}`);
    };
    // The app ignores clicks until it has started, and on a busy computer that takes a while.
    await until(`document.getElementById('status-text')?.textContent !== 'Opening editor…'`, 60000);
    const shot = async (name, box) => { await wait(200); const file = path.join(shots, `${name}.png`); fs.writeFileSync(file, (await window.webContents.capturePage(box)).toPNG()); console.log('picture', file); };
    const key = (keyCode, modifiers = []) => { for (const type of keyCode.length === 1 ? ['keyDown', 'char', 'keyUp'] : ['keyDown', 'keyUp']) window.webContents.sendInputEvent({ type, keyCode, modifiers }); };
    const mouse = (type, x, y, more = {}) => window.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...more });
    const pick = (...files) => { picked = files; };
    // Opens a project file. Without one it opens the sample.
    const open = async (file) => {
      const name = file && JSON.parse(fs.readFileSync(file, 'utf8')).project.name;
      if (file) pick(file);
      const begin = async () => {
        if (await js(`return document.body.classList.contains('at-home')`)) await js(file ? `document.querySelector('[data-home="open"]').click()` : `document.querySelector('[data-home="sample"]').click()`);
        else { await js('document.activeElement?.blur()'); key('o', ['control']); }
      };
      const opened = `!document.body.classList.contains('at-home') && document.querySelector('.timeline-clip') && ${name ? `document.getElementById('project-name').textContent === ${JSON.stringify(name)}` : 'true'}`;
      // While the app is busy a click is lost, so it is tried again. A second one changes nothing while a project opens.
      await begin();
      await until(opened, 8000).catch(async () => { await begin(); await until(opened, 60000); });
      await wait(1500);
    };
    try {
      await require(path.resolve(words[0]))({ app, window, js, until, shot, wait, key, mouse, pick, open, data, shots, options, root, taken });
      app.exit(0);
    } catch (error) { console.log('FAILED', error.stack); await shot('failed').catch(() => {}); app.exit(1); }
  });
}
