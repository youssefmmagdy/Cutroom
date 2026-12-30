// The window with nothing but the picture. The page opens it with window.open, so both share one process and the picture gets there
// without a detour (src/renderer/second-screen.js). Here is where it stands: full screen on another display, or free on top.
const fs = require('node:fs');
const { screen } = require('electron');

const address = 'cutroom://editor/second-screen.html';
const inside = (bounds, area) => bounds && bounds.x < area.x + area.width - 40 && bounds.x + bounds.width > area.x + 40 && bounds.y >= area.y - 10 && bounds.y < area.y + area.height - 40;

// Where the window goes. `wish` is what was chosen the last time: { full, display, bounds }.
function placeFor(wish, displays, editorDisplay, size) {
  const others = displays.filter(({ id }) => id !== editorDisplay.id);
  const other = others.find(({ id }) => id === wish.display) ?? others[0];
  if (other && wish.full !== false) return { full: true, display: other.id, bounds: other.bounds };
  const known = wish.full === false && displays.find(({ workArea }) => inside(wish.bounds, workArea));
  if (known) return { full: false, display: known.id, bounds: wish.bounds };
  const { workArea: area } = other ?? editorDisplay;
  const [width, height] = [Math.min(size.width, area.width - 40), Math.min(size.height, area.height - 80)];
  return { full: false, display: (other ?? editorDisplay).id, bounds: { x: area.x + area.width - width - 20, y: area.y + 60, width, height } };
}

function setUpSecondScreen(editor, file) {
  let child;
  let place;
  let timer;
  const wish = () => { try { const value = JSON.parse(fs.readFileSync(file, 'utf8')); return value && typeof value === 'object' ? value : {}; } catch { return {}; } };
  const remember = () => { try { fs.writeFileSync(file, JSON.stringify({ ...wish(), full: place.full, display: place.display, ...(!place.full && { bounds: place.bounds }) })); } catch {} };

  editor.webContents.setWindowOpenHandler(({ url }) => url === address && !child ? { action: 'allow', overrideBrowserWindowOptions: {
    show: false, title: 'Cutroom preview', backgroundColor: '#000000', minWidth: 160, minHeight: 120, autoHideMenuBar: true, fullscreenable: true, minimizable: false, skipTaskbar: false } } : { action: 'deny' });

  editor.webContents.on('did-create-window', (made, { options }) => {
    child = made;
    place = placeFor(wish(), screen.getAllDisplays(), screen.getDisplayMatching(editor.getBounds()), { width: options.width ?? 640, height: options.height ?? 360 });
    made.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    made.webContents.on('will-navigate', (event) => { if (event.url !== address) event.preventDefault(); });
    made.on('page-title-updated', (event) => event.preventDefault());

    const full = (on) => {
      if (on) Object.assign(place, { full: true, display: screen.getDisplayMatching(made.getBounds()).id });
      else {
        const { workArea: area } = screen.getDisplayMatching(made.getBounds());
        const old = wish().bounds;
        Object.assign(place, { full: false, bounds: inside(old, area) ? old : { x: area.x + 60, y: area.y + 60, width: options.width ?? 640, height: options.height ?? 360 } });
      }
      made.setFullScreen(on);
      if (!on) made.setBounds(place.bounds);
      made.setAlwaysOnTop(!on);
      remember();
    };
    made.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || !['Escape', 'F11'].includes(input.key)) return;
      event.preventDefault();
      if (input.key === 'Escape') made.close(); else if (!input.isAutoRepeat) full(!place.full);
    });
    made.on('maximize', () => { made.unmaximize(); full(true); });
    // Windows moves a window by itself when its display goes away. So a new place counts only when it stays.
    const moved = () => { clearTimeout(timer); timer = setTimeout(() => {
      if (made.isDestroyed() || place.full) return;
      place = { full: false, display: screen.getDisplayMatching(made.getBounds()).id, bounds: made.getBounds() };
      remember();
    }, 1500); };
    made.on('moved', moved);
    made.on('resized', moved);
    made.on('closed', () => { clearTimeout(timer); if (child === made) child = undefined; });

    // First the place, then the window, so that nothing jumps.
    made.setBounds(place.bounds);
    made.setAlwaysOnTop(!place.full);
    made.show();
    if (place.full) made.setFullScreen(true);
    remember();
    // The keys go on working in the editor.
    editor.focus();
  });

  const close = () => { if (child && !child.isDestroyed()) child.destroy(); };
  const gone = (_event, display) => { if (child && display.id === place.display) close(); };
  screen.on('display-removed', gone);
  editor.on('closed', () => { screen.off('display-removed', gone); close(); });
  editor.webContents.on('render-process-gone', close);
  editor.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => { if (isMainFrame && !isSameDocument) close(); });
}

module.exports = { placeFor, setUpSecondScreen };
