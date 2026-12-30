// Shows the picture of the preview in a window of its own, for a second display. It holds only a copy of what the preview has drawn
// and of its texts, so it costs next to nothing, has no sound, and can show nothing else. Where it stands: src/main/second-screen.cjs.
const $ = (id) => document.getElementById(id);

// `onDraw(copy)` calls back right after every new picture, `size()` is the size of the project's canvas.
export function createSecondScreen({ onDraw, size, button, flash }) {
  const [source, stage, frame] = [$('video'), $('text-stage'), $('monitor-frame')];
  let child;
  let page;
  let copied;
  let fresh;
  let shape;
  let fonts;
  let turn;
  let still;
  // How long the copies took, for the check.
  const spent = [];
  const watcher = new MutationObserver(() => { fresh = false; if (copied) texts(); });

  // The new page gets the styles and fonts of this one, and hands its keys over.
  function dress(document) {
    page = { document, frame: document.getElementById('second-frame'), picture: document.getElementById('second-picture'), texts: document.getElementById('second-texts') };
    page.paint = page.picture.getContext('2d', { alpha: false });
    const own = document.querySelector('link');
    for (const link of window.document.querySelectorAll('link[rel=stylesheet]')) own.before(document.importNode(link));
    fonts = undefined;
    shape = undefined;
    copied = fresh = false;
    document.addEventListener('keydown', (event) => {
      const { key, code, ctrlKey, shiftKey, altKey, metaKey, repeat } = event;
      event.preventDefault();
      (window.document.activeElement ?? window.document.body).dispatchEvent(new KeyboardEvent('keydown', { key, code, ctrlKey, shiftKey, altKey, metaKey, repeat, bubbles: true, cancelable: true }));
    });
    const moved = () => { document.body.classList.remove('still'); clearTimeout(still); still = setTimeout(() => document.body.classList.add('still'), 2000); };
    document.addEventListener('mousemove', moved);
    moved();
  }

  function dressFonts() {
    fonts = document.fonts.size;
    for (const face of document.fonts) try { page.document.fonts.add(face); } catch { /* It stands in the styles, which are there already. */ }
  }

  function lenses() {
    const copies = page.texts.querySelectorAll('canvas');
    if (copies.length) for (const [index, canvas] of [...stage.querySelectorAll('canvas')].entries()) if (canvas.width && copies[index]) copies[index].getContext('2d').drawImage(canvas, 0, 0);
  }

  // The picture is copied in the same moment in which it is drawn, so the window is never behind.
  function copy() {
    if (!page || page.document !== child?.document) return;
    const from = performance.now();
    if (page.picture.width !== source.width || page.picture.height !== source.height) Object.assign(page.picture, { width: source.width, height: source.height });
    page.paint.drawImage(source, 0, 0);
    lenses();
    copied = true;
    if (spent.push(performance.now() - from) > 600) spent.shift();
  }
  function texts() {
    if (!page) return;
    page.texts.replaceChildren(...[...stage.childNodes].map((node) => page.document.importNode(node, true)));
    fresh = true;
    lenses();
  }

  // Everything that seldom changes: the size of the window and of the project, the fonts, and whether the window is still there.
  function follow() {
    if (!child) return;
    if (child.closed) return ended();
    turn = requestAnimationFrame(follow);
    if (page?.document !== child.document) {
      if (!child.document.getElementById('second-picture') || child.document.readyState !== 'complete') return;
      dress(child.document);
    }
    page.frame.hidden = frame.hidden;
    if (frame.hidden) return;
    if (fonts !== document.fonts.size) dressFonts();
    const [width, height] = size();
    const room = `${width} ${height} ${child.innerWidth} ${child.innerHeight}`;
    if (shape !== room) {
      shape = room;
      const scale = Math.min(child.innerWidth / width, child.innerHeight / height);
      Object.assign(page.frame.style, { width: `${width * scale}px`, height: `${height * scale}px`, left: `${(child.innerWidth - width * scale) / 2}px`, top: `${(child.innerHeight - height * scale) / 2}px` });
      page.texts.style.cssText = `width: ${width}px; height: ${height}px; --text-scale: ${scale};`;
    }
    if (!copied) copy();
    if (!fresh) texts();
  }

  function ended() {
    cancelAnimationFrame(turn);
    clearTimeout(still);
    watcher.disconnect();
    onDraw();
    child = page = undefined;
    button.setAttribute('aria-pressed', 'false');
  }
  function toggle() {
    if (child && !child.closed) { child.close(); return ended(); }
    const [width, height] = size();
    const scale = 640 / Math.max(width, height);
    child = window.open('second-screen.html', 'second-screen', `popup,width=${Math.round(width * scale)},height=${Math.round(height * scale)}`);
    if (!child) return flash('The window for the second screen could not open.', true);
    spent.length = 0;
    button.setAttribute('aria-pressed', 'true');
    watcher.observe(stage, { subtree: true, childList: true, attributes: true, characterData: true });
    onDraw(copy);
    follow();
  }
  // For scripts/check-second-screen.cjs.
  button.spent = spent;
  button.addEventListener('click', toggle);
  return { toggle, spent, get open() { return Boolean(child && !child.closed); } };
}
