// What only changes how the editor listens, never the project or an export: rows that are heard alone, and sound while scrubbing.
const $ = (id) => document.getElementById(id);

export function createListening({ preview, getProject, seek, getTime, awake, flash }) {
  const alone = new Set();
  const sign = $('solo-sign');
  const scrubButton = $('scrub-sound');
  let scrubs = localStorage.getItem('scrub-sound') !== 'off';

  // Rows can go away, so this runs after every change of the project too.
  function render() {
    const tracks = getProject().tracks;
    for (const id of alone) if (!tracks.some((track) => track.id === id)) alone.delete(id);
    preview.setSolo(alone);
    sign.hidden = !alone.size;
    const names = tracks.filter(({ id }) => alone.has(id)).map(({ name }) => name);
    sign.title = `You only hear ${names.join(' and ')}. The export has every row. Click to hear all of them again`;
    sign.setAttribute('aria-label', `Solo is on: ${names.join(', ')}. Hear every row again`);
    for (const button of document.querySelectorAll('[data-action="solo"], [data-solo]')) {
      const on = alone.has(button.dataset.solo ?? button.closest('[data-track]')?.dataset.track);
      button.setAttribute('aria-pressed', String(on));
      button.title = on ? 'Hear every row again' : 'Solo: hear only this row';
    }
  }
  function toggle(id) { if (!alone.delete(id)) alone.add(id); render(); }
  function paintScrub() { scrubButton.classList.toggle('is-on', scrubs); scrubButton.setAttribute('aria-pressed', String(scrubs)); }

  sign.addEventListener('click', () => { alone.clear(); render(); });
  scrubButton.addEventListener('click', () => { scrubs = !scrubs; localStorage.setItem('scrub-sound', scrubs ? 'on' : 'off'); paintScrub(); });
  paintScrub();
  return { alone, render, toggle,
    reset() { alone.clear(); render(); },
    // Moves the playhead by hand, and plays the sound at the new place for a moment.
    scrub(position) {
      const before = getTime();
      seek(position);
      if (scrubs && getTime() !== before) { preview.scrub(getTime()); awake(); }
    },
    toggleScrub() { scrubButton.click(); flash(`Sound while scrubbing is ${scrubs ? 'on' : 'off'}.`); } };
}
