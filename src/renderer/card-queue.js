// Cards that are drawn once they come into view, a few in each frame: the first drawing of a look takes the graphics chip a moment,
// and many at once would stop the window.
const longest = 12;
const line = [];
// Cards that the graphics chip is not ready for. They are tried again with the next picture.
const unready = [];
let going = false;

function next() {
  const from = performance.now();
  // A card that cannot be drawn does not hold up the others.
  while (line.length && performance.now() - from < longest) try { line.shift()(); } catch (error) { console.error(error); }
  line.push(...unready.splice(0));
  if (line.length) requestAnimationFrame(next);
  else going = false;
}

function add(work) {
  line.push(work);
  if (going) return;
  going = true;
  requestAnimationFrame(next);
}

// `draw` gives false when the card has to wait. With `drop` a card gives its picture back when it is far away, and is drawn anew on the way back.
export function createCardQueue(margin = '200px', far = '1200px') {
  const cards = new WeakMap();
  // scrollMargin counts from the edge of the list, which cuts off what rootMargin would add.
  const watch = (distance, seen) => new IntersectionObserver((entries) => { for (const { isIntersecting, target } of entries) seen(cards.get(target), target, isIntersecting); }, { rootMargin: distance, scrollMargin: distance });
  const near = watch(margin, (card, target, isNear) => { card.near = isNear; if (isNear) ask(card, target); });
  const away = watch(far, (card, _target, isNear) => {
    if (isNear || !card.drawn) return;
    card.drawn = false;
    card.drop();
  });
  function ask(card, target) {
    if (card.drawn || card.waiting) return;
    card.waiting = true;
    const work = () => {
      card.waiting = false;
      // Fast scrolling leaves cards behind before their turn comes.
      if (!card.near || !target.isConnected) return;
      card.drawn = true;
      if (card.draw() === false) {
        card.drawn = false;
        card.waiting = true;
        unready.push(work);
      } else if (!card.drop) near.unobserve(target);
    };
    add(work);
  }
  function whenSeen(target, draw, drop) {
    cards.set(target, { draw, drop });
    near.observe(target);
    if (drop) away.observe(target);
  }
  // Draws these cards anew, the ones in view at once.
  whenSeen.again = (targets) => { for (const target of targets) { const card = cards.get(target); card.drawn = false; if (card.near) ask(card, target); } };
  return whenSeen;
}
