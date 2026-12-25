// One row of tabs that scrolls sideways: with the wheel of a mouse, and with an arrow at an end that has more.
import { icon } from './icons.js';

// `selector` names the rows inside `area` that the wheel moves sideways.
export function rollSideways(area, selector) {
  area.addEventListener('wheel', (event) => {
    const row = event.target.closest(selector);
    if (!row || !event.deltaY || row.scrollWidth <= row.clientWidth) return;
    event.preventDefault();
    row.scrollLeft += event.deltaY;
  }, { passive: false });
}

export function createTabStrip(row) {
  const strip = document.createElement('div');
  strip.className = 'tab-strip';
  row.before(strip);
  const [back, more] = [['back', 'Show earlier tabs', -1], ['more', 'Show more tabs', 1]].map(([name, label, way]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `strip-end ${name}`;
    button.tabIndex = -1;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = `<i class="dynamic-icon">${icon('chevron-down')}</i>`;
    button.addEventListener('click', () => row.scrollBy({ left: way * row.clientWidth * 0.7, behavior: 'smooth' }));
    return button;
  });
  strip.append(back, row, more);
  // Call this after the tabs in the row change.
  function paint() {
    back.hidden = row.scrollLeft < 2;
    more.hidden = row.scrollLeft + row.clientWidth > row.scrollWidth - 2;
  }
  row.addEventListener('scroll', paint);
  new ResizeObserver(paint).observe(row);
  return { paint };
}
