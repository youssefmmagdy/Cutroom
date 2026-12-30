// Rounded corners, a border, a shadow and drawn devices around a picture. Nothing here shows a brand.
export const cardLimits = Object.freeze({ round: [0, 1], border: [0, 1], shadow: [0, 1], distance: [0, 1], soft: [0, 1], direction: [0, 360] });
export const cardRest = Object.freeze({ round: 0, border: 0, shadow: 0, distance: 0.3, soft: 0.5, direction: 90 });
const hex = (color, rest) => /^#[a-f\d]{6}$/i.test(color ?? '') ? color.toLowerCase() : rest;
export function cleanCard(card) {
  if (!card || typeof card !== 'object') return undefined;
  const next = Object.fromEntries(Object.entries(cardLimits).map(([name, [low, high]]) => [name, Number.isFinite(card[name]) ? Math.max(low, Math.min(high, card[name])) : cardRest[name]]));
  const [color, shade] = [hex(card.color, '#ffffff'), hex(card.shade, '#000000')];
  const usual = Object.keys(next).every((name) => next[name] === cardRest[name]) && color === '#ffffff' && shade === '#000000';
  return usual ? undefined : { ...next, color, shade };
}

export const deviceKinds = Object.freeze({ phone: 'Phone', tablet: 'Tablet', laptop: 'Laptop', desktop: 'Desktop screen', browser: 'Browser window' });
// The body, its edge and what is drawn on it.
export const deviceColors = Object.freeze({ dark: ['Dark', '#16181c', '#3a3e46', '#8d949f'], light: ['Light', '#f3f4f6', '#c9ccd2', '#6d737d'], silver: ['Silver', '#c9ced6', '#8f96a1', '#4c525c'],
  blue: ['Blue', '#2f5fd0', '#173a8c', '#dbe6ff'], pink: ['Pink', '#f3a6c0', '#c06a8a', '#5c2138'], gold: ['Gold', '#e3c48f', '#a98549', '#54401d'] });
export function cleanDevice(device) {
  if (!Object.hasOwn(deviceKinds, device?.kind ?? '')) return undefined;
  return { kind: device.kind, color: Object.hasOwn(deviceColors, device.color ?? '') ? device.color : 'dark' };
}

// Everything is measured from the short side of the picture, so a device looks the same at every size.
const parts = {
  phone: { edge: 0.045, round: 0.13 }, tablet: { edge: 0.055, round: 0.045 }, laptop: { edge: 0.035, round: 0.022, below: 0.13, beside: 0.13 },
  desktop: { edge: 0.032, round: 0.012, below: 0.3 }, browser: { edge: 0.004, round: 0.03, above: 0.085, flat: true }
};
const unitOf = (kind, w, h) => ['laptop', 'desktop', 'browser'].includes(kind) ? Math.min(h, w * 0.62) : Math.min(w, h);
// How far a device reaches out of its picture.
export function deviceRoom(device, w, h) {
  if (!device) return { left: 0, right: 0, top: 0, bottom: 0, round: 0 };
  const { edge, round, above = 0, below = 0, beside = 0 } = parts[device.kind];
  const unit = unitOf(device.kind, w, h);
  return { left: (edge + beside) * unit, right: (edge + beside) * unit, top: (edge + above) * unit, bottom: (edge + below) * unit, round: round * unit };
}

export function screenPath(context, device, w, h, round) {
  context.beginPath();
  if (device?.kind === 'browser') context.roundRect(-w / 2, -h / 2, w, h, [0, 0, round, round]);
  else context.roundRect(-w / 2, -h / 2, w, h, round);
}

// Draws the device with an empty screen around 0, 0. The picture lies on top of it, and `over` is what lies on the picture.
export function drawDevice(context, { kind, color }, w, h, over = false) {
  const [, body, rim, sign] = deviceColors[color];
  const unit = unitOf(kind, w, h);
  const { edge, round, above = 0 } = parts[kind];
  const [e, r] = [edge * unit, round * unit];
  const [left, top] = [-w / 2, -h / 2];
  const box = (x, y, wide, high, corner, fill) => { context.beginPath(); context.roundRect(x, y, wide, high, corner); context.fillStyle = fill; context.fill(); };
  if (over) {
    if (kind === 'phone' && h > w) box(-unit * 0.13, top + unit * 0.028, unit * 0.26, unit * 0.062, unit * 0.031, '#050607');
    return;
  }
  const line = unit * 0.008;
  if (kind === 'phone' || kind === 'tablet') {
    if (kind === 'phone') for (const [y, high] of h > w ? [[0.2, 0.08], [0.31, 0.08]] : []) {
      box(left - e - line * 1.4, top + h * y, line * 3, h * high, line, rim);
      if (y === 0.2) box(-left + e - line * 1.6, top + h * 0.25, line * 3, h * 0.12, line, rim);
    }
    box(left - e, top - e, w + 2 * e, h + 2 * e, r + e, rim);
    box(left - e + line, top - e + line, w + 2 * (e - line), h + 2 * (e - line), r + e - line, body);
    if (kind === 'tablet') { context.beginPath(); context.arc(w >= h ? 0 : 0, top - e / 2, unit * 0.007, 0, Math.PI * 2); context.fillStyle = sign; context.fill(); }
  } else if (kind === 'browser') {
    const bar = above * unit;
    box(left - e, top - bar - e, w + 2 * e, h + bar + 2 * e, r + e, rim);
    box(left, top - bar, w, h + bar, r, body);
    for (const [index, dot] of ['#ff5f57', '#febc2e', '#28c840'].entries()) { context.beginPath(); context.arc(left + bar * (0.55 + index * 0.42), top - bar / 2, bar * 0.13, 0, Math.PI * 2); context.fillStyle = dot; context.fill(); }
    context.globalAlpha *= 0.22;
    box(left + bar * 2.1, top - bar * 0.76, Math.max(bar, w - bar * 3), bar * 0.52, bar * 0.26, sign);
  } else {
    const foot = h / 2 + e;
    if (kind === 'desktop') {
      context.beginPath();
      for (const [x, y] of [[-0.11, 0], [0.11, 0], [0.14, 0.24], [-0.14, 0.24]]) context.lineTo(x * unit, foot + y * unit);
      context.closePath(); context.fillStyle = rim; context.fill();
      box(-unit * 0.26, foot + unit * 0.235, unit * 0.52, unit * 0.028, unit * 0.014, rim);
    }
    box(left - e, top - e, w + 2 * e, h + 2 * e, r + e, rim);
    box(left - e + line, top - e + line, w + 2 * (e - line), h + 2 * (e - line), r + e - line, '#0b0c0e');
    if (kind === 'desktop') { context.save(); context.beginPath(); context.rect(left - e, h / 2, w + 2 * e, e); context.clip(); box(left - e + line, top - e + line, w + 2 * (e - line), h + 2 * (e - line), r + e - line, body); context.restore(); }
    context.beginPath(); context.arc(0, top - e / 2, unit * 0.005, 0, Math.PI * 2); context.fillStyle = '#5a606b'; context.fill();
    if (kind === 'laptop') {
      const side = 0.13 * unit + e;
      const deep = unit * 0.075;
      box(left - side, foot, w + 2 * side, deep, [unit * 0.008, unit * 0.008, unit * 0.05, unit * 0.05], body);
      box(left - side, foot, w + 2 * side, unit * 0.012, unit * 0.006, rim);
      box(-unit * 0.12, foot, unit * 0.24, unit * 0.024, [0, 0, unit * 0.02, unit * 0.02], rim);
    }
  }
}

// Ready looks for a small picture. `square` crops the picture to its middle.
export const cardLooks = Object.freeze({
  circle: { name: 'Circle with a ring', square: true, card: { round: 1, border: 0.35, color: '#ffffff', shadow: 0.45, distance: 0.2, soft: 0.5 } },
  color: { name: 'Bright ring', square: true, card: { round: 1, border: 0.5, color: '#ffd23e' } },
  card: { name: 'Rounded card', card: { round: 0.16, shadow: 0.55, distance: 0.3, soft: 0.65 } },
  framed: { name: 'Framed', card: { round: 0.05, border: 0.4, color: '#ffffff', shadow: 0.4, distance: 0.2, soft: 0.4 } },
  sticker: { name: 'Hard shadow', card: { round: 0.12, border: 0.22, color: '#17131f', shadow: 1, distance: 0.3, soft: 0, direction: 45, shade: '#17131f' } }
});
