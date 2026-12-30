// The Screen settings of a picture: ready looks, rounded corners, border and shadow, devices, turning in space, the four corners and
// putting it on a screen in the shot beneath it. Fields carry the name of their value: data-form="card.round".
import { cardLooks, deviceColors, deviceKinds } from './devices.js';
import { spaceMoves } from './space-moves.js';
import { restValue } from './keyframes.js';

const $ = (id) => document.getElementById(id);
const glyphs = { '': '<path d="M5.5 5.5l13 13"/><circle cx="12" cy="12" r="9"/>', phone: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M10.500 5h3"/>', tablet: '<rect x="4.500" y="3" width="15" height="18" rx="2"/>',
  laptop: '<rect x="4.500" y="5" width="15" height="10.500" rx="1.200"/><path d="M2 18.500h20"/>', desktop: '<rect x="2.500" y="4" width="19" height="12" rx="1.200"/><path d="M12 16v4M8.500 20.500h7"/>', browser: '<rect x="2.500" y="4.500" width="19" height="15" rx="2"/><path d="M2.500 9h19M5.500 6.800h.1M8 6.800h.1"/>' };
const degrees = new Set(['space.turn', 'space.tilt', 'card.direction']);

export function createScreenPanel({ look, draft, set, change, device, move, pin, unpin, reset }) {
  const panel = $('form-settings');
  const choice = (id, name, inside) => { const button = Object.assign(document.createElement('button'), { type: 'button', title: name, innerHTML: `${inside}<span>${name}</span>` }); button.dataset.id = id; return button; };
  $('card-looks').append(...Object.entries(cardLooks).map(([id, { name, square, card }]) => choice(id, name,
    `<i style="border-radius:${square ? 50 : card.round * 60}%;border:${(card.border ?? 0) * 7}px solid ${card.color ?? '#fff'};box-shadow:${card.shadow ? `${card.direction ? 3 : 0}px 3px ${card.soft * 9}px #000${card.soft ? 'a' : ''}` : 'none'};${square ? 'width:30px' : ''}"></i>`)));
  $('device-kinds').append(...Object.entries({ '': 'None', ...deviceKinds }).map(([id, name]) => choice(id, name, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">${glyphs[id]}</svg>`)));
  $('device-colors').append(...Object.entries(deviceColors).map(([id, [name, body, rim]]) => { const button = Object.assign(document.createElement('button'), { type: 'button', title: name, ariaLabel: name }); button.dataset.id = id; button.style.background = `linear-gradient(135deg, ${body} 60%, ${rim})`; return button; }));
  $('space-moves').append(...Object.entries(spaceMoves).map(([id, { name }]) => choice(id, name, '')));
  const click = (id, act) => $(id).addEventListener('click', (event) => { const button = event.target.closest('[data-id]'); if (button) act(button.dataset.id); });
  click('card-looks', look);
  click('device-kinds', (kind) => device(kind ? { kind } : undefined));
  click('device-colors', (color) => device({ color }));
  click('space-moves', move);
  $('screen-pin').addEventListener('click', pin);
  $('screen-unpin').addEventListener('click', unpin);
  panel.addEventListener('click', (event) => { const button = event.target.closest('[data-form-reset]'); if (button) { event.preventDefault(); reset(button.dataset.formReset); } });

  const fields = [...panel.querySelectorAll('[data-form]')];
  const read = (field) => { const value = field.valueAsNumber; return Number.isFinite(value) ? value / (degrees.has(field.dataset.form) ? 1 : 100) : undefined; };
  function paintField(field, value) {
    const shown = value * (degrees.has(field.dataset.form) ? 1 : 100);
    if (field.type !== 'range') { if (field !== document.activeElement) field.value = Math.round(shown * 10) / 10; return; }
    field.value = shown;
    field.style.setProperty('--fill', `${(field.value - field.min) / (field.max - field.min) * 100}%`);
    field.nextElementSibling.value = `${Math.round(shown)}${degrees.has(field.dataset.form) ? '°' : '%'}`;
  }
  panel.addEventListener('input', ({ target }) => {
    if (target.type === 'range' && target.dataset.form) { paintField(target, read(target)); draft({ [target.dataset.form]: read(target) }); }
    else if (target.id === 'screen-light') { target.style.setProperty('--fill', `${target.value}%`); target.nextElementSibling.value = `${target.value}%`; }
  });
  panel.addEventListener('change', ({ target }) => {
    if (target.dataset.form) { const value = read(target); if (value !== undefined) set({ [target.dataset.form]: value }); }
    else if (target.dataset.paint) change('card', { [target.dataset.paint]: target.value });
    else if (target.id === 'screen-light') change('pin', { light: target.valueAsNumber / 100 || undefined });
  });

  return {
    paintField,
    render(clip, { busy, still }) {
      for (const field of fields) if (!clip.keys?.[field.dataset.form]) paintField(field, restValue(clip, field.dataset.form));
      for (const field of panel.querySelectorAll('[data-paint]')) field.value = clip.card?.[field.dataset.paint] ?? { color: '#ffffff', shade: '#000000' }[field.dataset.paint];
      for (const button of $('device-kinds').children) button.setAttribute('aria-pressed', String(button.dataset.id === (clip.device?.kind ?? '')));
      for (const button of $('device-colors').children) button.setAttribute('aria-pressed', String(button.dataset.id === clip.device?.color));
      $('device-colors').hidden = !clip.device;
      $('screen-pin').textContent = clip.pin ? 'Follow again from here' : 'Follow the screen from here';
      $('screen-pin').disabled = busy || still;
      $('screen-pin').title = still ? 'Put this clip on a row above the shot first' : '';
      $('screen-unpin').hidden = $('screen-light-row').hidden = !clip.pin;
      const light = $('screen-light');
      light.value = (clip.pin?.light ?? 0) * 100;
      light.style.setProperty('--fill', `${light.value}%`);
      light.nextElementSibling.value = `${Math.round(light.value)}%`;
    }
  };
}
