// View-only magnification of the preview frame; the project and export are unaffected.
export function previewWheel(event, viewportHeight) {
  const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewportHeight : 1;
  if (event.altKey) return { pan: (event.deltaX || event.deltaY) * units };
  if (!event.ctrlKey || !event.deltaY) return undefined;
  return { factor: Math.exp(-Math.max(-1000, Math.min(1000, event.deltaY * units)) * 0.002) };
}

export function createPreviewZoom() {
  const monitor = document.getElementById('monitor');
  const frame = document.getElementById('monitor-frame');
  const label = document.getElementById('preview-zoom-level');
  const zoomOut = document.getElementById('preview-zoom-out');
  const zoomIn = document.getElementById('preview-zoom-in');
  const minimum = 0.25;
  const maximum = 8;
  const step = 1.25;
  let zoom = 1;
  let x = 0;
  let y = 0;
  let panning;

  function lowZoomOut() {
    try {
      const context = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(55, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(38, context.currentTime + 0.14);
      gain.gain.setValueAtTime(0.035, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.16);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.17);
      oscillator.addEventListener('ended', () => context.close());
    } catch {}
  }

  const bound = (value, limit) => Math.min(limit, Math.max(-limit, value));

  function paint() {
    // The frame can only be dragged as far as it overflows the monitor.
    const limitX = Math.max(0, (frame.offsetWidth * zoom - monitor.clientWidth) / 2);
    const limitY = Math.max(0, (frame.offsetHeight * zoom - monitor.clientHeight) / 2);
    if (!frame.hidden) { x = bound(x, limitX); y = bound(y, limitY); }
    frame.style.transform = zoom === 1 && !x && !y ? '' : `translate(${x}px, ${y}px) scale(${zoom})`;
    frame.style.setProperty('--preview-zoom', zoom);
    monitor.classList.toggle('pannable', Boolean(limitX || limitY));
    label.textContent = `${Math.round(zoom * 100)}%`;
    zoomOut.disabled = frame.hidden || zoom <= minimum;
    zoomIn.disabled = frame.hidden || zoom >= maximum;
    label.disabled = frame.hidden;
  }

  // Keeps whatever is under (clientX, clientY) in place; defaults to the middle of the monitor.
  function zoomTo(next, clientX, clientY) {
    next = Math.min(maximum, Math.max(minimum, next));
    if (Math.abs(next - 1) < 0.01) next = 1;
    if (next < zoom) lowZoomOut();
    const rect = monitor.getBoundingClientRect();
    const dx = clientX === undefined ? 0 : clientX - rect.left - rect.width / 2;
    const dy = clientY === undefined ? 0 : clientY - rect.top - rect.height / 2;
    x = dx - (dx - x) * next / zoom;
    y = dy - (dy - y) * next / zoom;
    zoom = next;
    paint();
  }

  function reset() {
    zoom = 1;
    x = 0;
    y = 0;
    paint();
  }

  zoomOut.addEventListener('click', () => zoomTo(zoom / step));
  zoomIn.addEventListener('click', () => zoomTo(zoom * step));
  label.addEventListener('click', reset);
  monitor.addEventListener('wheel', (event) => {
    const action = previewWheel(event, monitor.clientHeight);
    if (!action || frame.hidden) return;
    event.preventDefault();
    if (action.pan !== undefined) { x -= action.pan; paint(); return; }
    zoomTo(zoom * action.factor, event.clientX, event.clientY);
  }, { passive: false });

  // Left-drag pans from the picture itself; clip handles, items over the main video, titles and captions keep their own dragging.
  monitor.addEventListener('pointerdown', (event) => {
    const background = event.button === 0 && (event.target === monitor || event.target.id === 'video');
    if (event.defaultPrevented || !monitor.classList.contains('pannable') || panning || !(background || event.button === 1)) return;
    event.preventDefault();
    panning = { id: event.pointerId, x: event.clientX - x, y: event.clientY - y };
    monitor.setPointerCapture(event.pointerId);
    monitor.classList.add('panning');
  });
  monitor.addEventListener('pointermove', (event) => {
    if (panning?.id !== event.pointerId) return;
    x = event.clientX - panning.x;
    y = event.clientY - panning.y;
    paint();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    monitor.addEventListener(type, (event) => {
      if (panning?.id !== event.pointerId) return;
      panning = undefined;
      monitor.classList.remove('panning');
    });
  }

  const observer = new ResizeObserver(paint);
  observer.observe(monitor);
  observer.observe(frame);
  document.addEventListener('fullscreenchange', reset);
  paint();

  return { reset };
}
