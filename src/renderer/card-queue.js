// Cards that are drawn once they come into view, a few in each frame: the first drawing of a look takes the graphics chip a moment,
// and many at once would stop the window.
const longest = 12;
const line = [];
let going = false;

function next() {
  const from = performance.now();
  // A card that cannot be drawn does not hold up the others.
  while (line.length && performance.now() - from < longest) try { line.shift()(); } catch (error) { console.error(error); }
  if (line.length) requestAnimationFrame(next);
  else going = false;
}

export function createCardQueue(margin = '200px') {
  const waiting = new WeakMap();
  const watcher = new IntersectionObserver((seen) => {
    for (const { isIntersecting, target } of seen) {
      if (!isIntersecting) continue;
      watcher.unobserve(target);
      line.push(() => { if (target.isConnected) waiting.get(target)(); });
    }
    if (going || !line.length) return;
    going = true;
    requestAnimationFrame(next);
  }, { rootMargin: margin });
  return (target, draw) => { waiting.set(target, draw); watcher.observe(target); };
}
