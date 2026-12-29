// Color scopes: how bright and how colorful the picture under the playhead is, measured instead of guessed.
const $ = (id) => document.getElementById(id);
const [wide, high] = [256, 128];
export const scopeKinds = { light: 'Brightness', rgb: 'RGB', color: 'Color' };
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Each answer is a count for every point of the scope: [counts, ...] of `width` × `height`, the first row at the top.
export function lightScope(data, w, h, width = wide, height = high) {
  const counts = new Uint16Array(width * height);
  for (let index = 0; index < w * h; index++) {
    const x = Math.floor((index % w) * width / w);
    const level = luma(data[index * 4], data[index * 4 + 1], data[index * 4 + 2]);
    counts[(height - 1 - Math.round(level * (height - 1) / 255)) * width + x]++;
  }
  return counts;
}
export function rgbScope(data, w, h, width = wide, height = high) {
  const third = Math.floor(width / 3);
  return [0, 1, 2].map((channel) => {
    const counts = new Uint16Array(width * height);
    for (let index = 0; index < w * h; index++)
      counts[(height - 1 - Math.round(data[index * 4 + channel] * (height - 1) / 255)) * width + channel * third + Math.floor((index % w) * (third - 2) / w)]++;
    return counts;
  });
}
// Where a color lies: grey in the middle, stronger colors further out. Red is up and to the left, blue to the right.
export function colorPlace(r, g, b) {
  const y = luma(r, g, b);
  return { x: (b - y) / 1.8556 / 255, y: (r - y) / 1.5748 / 255 };
}
export function colorScope(data, w, h, size = high) {
  const counts = new Uint16Array(size * size);
  for (let index = 0; index < w * h; index++) {
    const { x, y } = colorPlace(data[index * 4], data[index * 4 + 1], data[index * 4 + 2]);
    counts[Math.round((0.5 - y) * (size - 1)) * size + Math.round((0.5 + x) * (size - 1))]++;
  }
  return counts;
}

// Light and dark skin have the same hue: that of blood, seen through more or less brown. In the scope it lies on one line, this many
// degrees above the way to the left. The skin of real people lies within the band around it.
export const skinLine = 57;
export const skinBand = [-12, 6];
// What looks like skin in a picture: how much of it there is, and how far its middle is from the line. Above 0 is to red, below to yellow.
export function skinLean(data, w, h) {
  let [count, across, up] = [0, 0, 0];
  for (let index = 0; index < w * h; index++) {
    const { x, y } = colorPlace(data[index * 4], data[index * 4 + 1], data[index * 4 + 2]);
    const strong = Math.hypot(x, y);
    if (strong < 0.035 || strong > 0.26 || Math.abs(Math.atan2(y, -x) * 180 / Math.PI - skinLine) > 27) continue;
    count++;
    // Every point counts the same, however strong its color is.
    across -= x / strong;
    up += y / strong;
  }
  return { share: count / (w * h), lean: count ? Math.atan2(up, across) * 180 / Math.PI - skinLine : 0 };
}

export function createScopes({ picture }) {
  const small = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const canvas = $('scope-picture');
  const context = canvas.getContext('2d');
  let kind = Object.hasOwn(scopeKinds, localStorage.getItem('scope') ?? '') ? localStorage.getItem('scope') : 'light';
  let timer;

  function plot(image, counts, w, h, left, color, strength) {
    for (let index = 0; index < counts.length; index++) {
      if (!counts[index]) continue;
      const at = ((Math.floor(index / w)) * image.width + left + index % w) * 4;
      const light = Math.min(1, 0.25 + counts[index] * strength);
      for (let channel = 0; channel < 3; channel++) image.data[at + channel] = Math.min(255, image.data[at + channel] + color[channel] * light);
    }
  }
  function draw() {
    if (!picture.width || $('monitor-frame').hidden || document.hidden) return;
    // One column of the picture for each column of the scope.
    const [w, h] = [wide, 144];
    if (small.canvas.width !== w || small.canvas.height !== h) { small.canvas.width = w; small.canvas.height = h; }
    small.drawImage(picture, 0, 0, w, h);
    const { data } = small.getImageData(0, 0, w, h);
    canvas.width = wide;
    canvas.height = high;
    const image = context.createImageData(wide, high);
    for (let index = 0; index < image.data.length; index += 4) { image.data[index] = image.data[index + 1] = 16; image.data[index + 2] = 15; image.data[index + 3] = 255; }
    if (kind === 'light') plot(image, lightScope(data, w, h), wide, high, 0, [190, 235, 160], 12 / h);
    if (kind === 'rgb') rgbScope(data, w, h).forEach((counts, channel) => plot(image, counts, wide, high, 0, [[255, 70, 70], [70, 235, 90], [90, 130, 255]][channel], 12 / h));
    if (kind === 'color') plot(image, colorScope(data, w, h), high, high, (wide - high) / 2, [190, 235, 160], 60 / (w * h) * 16);
    context.putImageData(image, 0, 0);
    context.strokeStyle = context.fillStyle = '#ffffff40';
    context.font = '8px system-ui';
    if (kind !== 'color') {
      for (const part of [0, 0.25, 0.5, 0.75, 1]) { const y = Math.round((1 - part) * (high - 1)) + 0.5; context.beginPath(); context.moveTo(0, y); context.lineTo(wide, y); context.stroke(); }
      context.fillStyle = '#ffffff90';
      for (const part of [25, 50, 75]) context.fillText(part, 2, (1 - part / 100) * high - 2);
      return;
    }
    const middle = [wide / 2, high / 2];
    context.beginPath(); context.arc(...middle, high / 2 - 1, 0, 7); context.stroke();
    context.beginPath(); context.arc(...middle, high / 4, 0, 7); context.stroke();
    // Skin of every shade lies along one line, or close to it.
    const turn = (degrees) => Math.PI + (skinLine + degrees) * Math.PI / 180;

    context.fillStyle = '#ffc89a26';
    context.beginPath(); context.moveTo(...middle); context.arc(...middle, high / 2 - 1, turn(skinBand[0]), turn(skinBand[1])); context.fill();
    context.strokeStyle = '#ffc89a';
    context.beginPath(); context.moveTo(...middle); context.lineTo(middle[0] + Math.cos(turn(0)) * high / 2, middle[1] + Math.sin(turn(0)) * high / 2); context.stroke();
    context.fillStyle = '#ffc89a';
    context.textAlign = 'right';
    context.fillText('Skin', middle[0] + Math.cos(turn(skinBand[0])) * high / 2 - 4, middle[1] + Math.sin(turn(skinBand[0])) * high / 2 + 4);
    context.textAlign = 'left';
    const { share, lean } = skinLean(data, w, h);
    if (share > 0.02) {
      context.fillText(`Skin tones ${Math.round(share * 100)}%`, 3, high - 14);
      context.fillText(lean > skinBand[1] ? 'lean to red' : lean < skinBand[0] ? 'lean to yellow' : 'on the line', 3, high - 4);
    }
    context.fillStyle = '#ffffffb0';
    for (const [name, ...rgb] of [['R', 191, 0, 0], ['Y', 191, 191, 0], ['G', 0, 191, 0], ['C', 0, 191, 191], ['B', 0, 0, 191], ['M', 191, 0, 191]]) {
      const { x, y } = colorPlace(...rgb);
      context.fillText(name, middle[0] + x * high - 3, middle[1] - y * high + 3);
    }
  }
  function paint() {
    for (const button of $('scopes').querySelectorAll('[data-scope]')) button.setAttribute('aria-pressed', String(button.dataset.scope === kind));
    canvas.setAttribute('aria-label', `${scopeKinds[kind]} of the picture`);
    draw();
  }
  function show(open) {
    $('scopes').hidden = !open;
    $('scopes-open').classList.toggle('is-on', open);
    $('scopes-open').setAttribute('aria-pressed', String(open));
    clearInterval(timer);
    if (open) { timer = setInterval(draw, 100); paint(); }
  }
  $('scopes-open').addEventListener('click', () => show($('scopes').hidden));
  $('scopes').addEventListener('click', (event) => {
    const next = event.target.closest('[data-scope]')?.dataset.scope;
    if (!next) return;
    kind = next;
    localStorage.setItem('scope', kind);
    paint();
  });
  return { toggle: () => show($('scopes').hidden) };
}
