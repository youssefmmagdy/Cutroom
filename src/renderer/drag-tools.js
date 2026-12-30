// What dragging a clip or its edge on the timeline does. A button with a menu chooses it, so nobody has to know the keys.
import { clipLength, clipSpeed } from './project-model.js';

const drawings = {
  normal: '<path d="m6 3 12 9-5.500 1L10 19z"/>',
  ripple: '<path d="M8 5v14M8 5h4M8 19h4M13 12h7m-3-3 3 3-3 3"/>',
  roll: '<path d="M12 4v16M8 12H3m2-2.500L2.500 12 5 14.500M16 12h5m-2-2.500 2.500 2.500-2.500 2.500"/>',
  slip: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 12h8m-6-2.500L7.500 12l2.500 2.500M14 9.500l2.500 2.500-2.500 2.500"/>',
  slide: '<rect x="8" y="6" width="8" height="12" rx="1.500"/><path d="M5 9.500 2.500 12 5 14.500M19 9.500l2.500 2.500-2.500 2.500"/>',
  stretch: '<path d="M4 5v14M20 5v14M8 12h8m-5.500-2.500L8 12l2.500 2.500M13.500 9.500 16 12l-2.500 2.500"/>'
};
export const dragTools = Object.freeze({ normal: 'Normal: move a clip, trim its edge', ripple: 'Ripple: what comes after follows the edge', roll: 'Roll: move the cut between two clips',
  slip: 'Slip: show another part of the file in the same place', slide: 'Slide: move a clip between its neighbours', stretch: 'Stretch: pull an edge to change the speed' });
const short = (id) => dragTools[id].split(':')[0];
const picture = (id, color, width) => `<g fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${drawings[id]}</g>`;


// `apply(tool, id, edge, at)` does the edit. `openMenu` shows a menu at a place.
export function createDragTools({ apply, openMenu, changed }) {
  const timeline = document.getElementById('timeline');
  const button = document.getElementById('drag-tool');
  let current = 'normal';
  // The cursor of a tool is drawn beside the pointer, where the tool would do something.
  const sign = Object.assign(document.createElement('div'), { id: 'tool-sign', hidden: true });
  sign.setAttribute('aria-hidden', 'true');
  document.body.append(sign);
  timeline.addEventListener('pointermove', (event) => {
    if (current === 'normal') return;
    const place = current === 'slip' || current === 'slide' ? '.timeline-clip' : '[data-trim]';
    if (!event.buttons) sign.hidden = !event.target.closest(place) || Boolean(event.target.closest('.is-locked'));
    if (!sign.hidden) sign.style.transform = `translate(${event.clientX + 9}px, ${event.clientY + 11}px)`;
  });
  timeline.addEventListener('pointerleave', () => { sign.hidden = true; });

  function choose(id) {
    if (!Object.hasOwn(dragTools, id)) return;
    current = id;
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${picture(id, 'currentColor', 1.8)}</svg><span>${id === 'normal' ? '' : short(id)}</span>`;
    button.classList.toggle('is-on', id !== 'normal');
    button.title = `What dragging does: ${dragTools[id]}${id === 'normal' ? '' : '. Esc goes back to normal'}`;
    button.setAttribute('aria-label', `What dragging does. Now: ${short(id)}`);
    timeline.dataset.tool = id;
    sign.innerHTML = `<svg viewBox="0 0 24 24">${picture(id, '#10130d', 5)}${picture(id, '#ffffff', 1.8)}</svg>`;
    sign.hidden = true;
    changed?.(id);
  }
  button.addEventListener('click', () => {
    const { left, bottom } = button.getBoundingClientRect();
    openMenu({ x: left, y: bottom + 5, sections: [Object.entries(dragTools).map(([id, name]) => ({ id: `drag:${id}`, name, checked: id === current }))] });
  });
  choose('normal');

  return {
    choose, apply,
    get current() { return current; },
    // The keys of old come first: Shift on an edge rolls the cut, and on the clip it slips.
    forDrag(edge, shift) {
      if (shift) return edge ? 'roll' : 'slip';
      if (current === 'slip' || current === 'slide') return current;
      return edge && current !== 'normal' ? current : undefined;
    },
    // The words beside the pointer. `before` is the entry when the drag began, `now` the one that would come out.
    tell(tool, before, now) {
      if (!now) return 'Not possible here';
      const signed = (value) => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(2)} s`;
      const [old, length] = [clipLength(before.clip), clipLength(now.clip)];
      if (tool === 'slide') return Math.abs(now.start - before.start) < 0.001 ? 'It cannot slide further' : `${Math.abs(now.start - before.start).toFixed(2)} s ${now.start < before.start ? 'earlier' : 'later'}`;
      return `${length.toFixed(2)} s (${signed(length - old)})${tool === 'stretch' && !now.clip.curve && now.clip.assetId ? ` · ${clipSpeed(now.clip).toFixed(2)}×` : ''}`;
    }
  };
}
