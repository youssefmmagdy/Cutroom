// A card plays while the pointer is over it or the keyboard is on it. A click gives it the focus too, which starts nothing anew.
export function playWhile(card, play, rest) {
  let over = false;
  let chosen = false;
  let playing = false;
  const change = () => {
    if (playing === (over || chosen)) return;
    playing = !playing;
    if (playing) play(); else rest();
  };
  card.addEventListener('pointerenter', () => { over = true; change(); });
  card.addEventListener('focus', () => { chosen = card.matches(':focus-visible'); change(); });
  card.addEventListener('pointerleave', () => { over = false; change(); });
  card.addEventListener('blur', () => { chosen = false; change(); });
  // While something is dragged, the page hears nothing of the pointer.
  card.addEventListener('dragstart', () => { over = chosen = false; change(); });
}
