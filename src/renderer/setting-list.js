// Reads every setting from the window: its name, where it is and whether it can be used now. New settings are found without a second list.
const notNames = 'select, input, output, button, kbd, small, textarea, .number, .steps, .key-nav, svg, i, canvas';
const tidy = (text) => text.replace(/\s+/g, ' ').trim();

// The words of a label without its field, its value and its signs.
export function nameIn(element) {
  let text = '';
  for (const node of element.childNodes) {
    if (node.nodeType === 3) text += node.data;
    else if (node.nodeType === 1 && !node.matches(notNames) && !node.hidden) text += ` ${nameIn(node)}`;
  }
  return tidy(text).replace(/\s*\([%°s]\)$/, '').replace(/[:…]$/, '');
}

const heads = 'label, .setting-row > span:first-child, summary, button';
const plumbing = '.steps, .key-nav, .choice-star, .look-groups, .choice-groups, .choice-filter, .segments, .toggles, .curve-channels, .single-colors, .device-colors, .caption-modes, .dialog-heading, .dialog-actions, .fold-tools, .font-button, .switch, .look-colors, .caption-progress-row, [aria-label^="Add a keyframe"]';
const cardName = (button) => button.getAttribute('aria-label') || button.querySelector('small')?.textContent || nameIn(button) || button.title.split(':')[0];
const foldOf = (element) => element.closest('details')?.querySelector(':scope > summary');

// `animated` holds the cards of animations, which the library lists already.
export function readSettings(section, { id = section.id, where, animated = '[data-motion], #motion-loop, #title-animation, #title-exit, #title-loop' }) {
  const found = [];
  const taken = new Set();
  const add = (element, name, more) => {
    const fold = foldOf(element);
    const near = fold && fold !== element ? nameIn(fold) : '';
    const around = where?.endsWith(near) ? '' : near;
    let key = `setting:${id}:${name}`;
    if (taken.has(key)) key = `setting:${id}:${near ? `${near}:` : ''}${name}`;
    for (let again = 2; taken.has(key) && again < 6; again++) key = `setting:${id}:${name} ${again}`;
    if (!name || taken.has(key)) return;
    taken.add(key);
    found.push({ id: key, name, where: [where, around].filter(Boolean).join(' › '), element, sort: 'setting', ...more });
  };
  for (const element of section.querySelectorAll(heads)) {
    if (element.tagName === 'BUTTON') {
      if (element.matches(plumbing) || element.closest(plumbing)) continue;
      const card = !element.className;
      if (card && element.closest('.motion-cards')?.parentElement.matches('#clip-motion-cards, #title-motion-cards')) continue;
      add(element, tidy(card ? cardName(element) : nameIn(element) || element.getAttribute('aria-label') || '').replace(/…$/, ''), card ? { kind: 'choice', more: element.closest('[role=group]')?.getAttribute('aria-label') ?? '' } : { kind: 'setting' });
      continue;
    }
    const field = element.control ?? element.querySelector('input, select, textarea');
    if (field?.matches(animated)) continue;
    // The letters B, I and U say nothing alone.
    const name = element.matches('.toggle') ? field?.getAttribute('aria-label') ?? '' : nameIn(element);
    const choices = field?.tagName === 'SELECT' && field.options.length < 40 ? [...field.options].map(({ text }) => text).join(' ') : '';
    add(element, name || field?.getAttribute('aria-label') || '', { kind: 'setting', more: tidy(`${element.title} ${choices}`) });
  }
  return found;
}

// What hides a setting for now, or nothing when it can be seen. Tabs and folds do not count: they are opened on the way.
export function hiddenBy(element, section) {
  for (let node = element; node && node !== section; node = node.parentElement) if (node.hidden) return node;
}
// A hidden part usually comes with a choice in the row above it.
export function comesWith(part) {
  for (let node = part; node && !node.matches('.inspector-body, .popup, dialog'); node = node.parentElement) {
    for (let before = node.previousElementSibling; before; before = before.previousElementSibling) {
      if (before.hidden || !before.matches('.setting-row, label, summary, [role=group], div')) continue;
      const head = before.matches('label, summary') ? before : before.querySelector('label, .setting-row > span:first-child, summary');
      const name = head ? nameIn(head) : before.getAttribute('aria-label');
      if (name) return name;
    }
  }
  return '';
}
