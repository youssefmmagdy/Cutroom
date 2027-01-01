// The window with the brand kit. What is changed there is saved at once.
import { brandCorners, brandLimits, cleanBrand, hasLogo, withBrandLook, withLogo } from './brand.js';
import { icon } from './icons.js';
import { fillRange } from './setting-rows.js';
import { chooseFont, fillFonts } from './text-layer.js';

const $ = (id) => document.getElementById(id);

export function createBrandPanel({ bridge, now, addAsset, apply, flash, message }) {
  let brand = cleanBrand();
  let logo;
  const field = (name) => $(`brand-${name}`);
  for (const [id, name] of Object.entries(brandCorners)) field('corner').add(new Option(name, id));
  for (const name of ['size', 'opacity']) [field(name).min, field(name).max] = brandLimits[name];

  const showPercent = (range) => { fillRange(range); range.nextElementSibling.textContent = `${range.value}%`; };

  // Chromium shows the colors of the list first and opens the full picker behind them.
  function offerColors() {
    $('brand-list').replaceChildren(...brand.colors.map((color) => new Option('', color)));
    for (const input of document.querySelectorAll('input[type=color]:not(.brand-color)')) {
      if (brand.colors.length) input.setAttribute('list', 'brand-list'); else input.removeAttribute('list');
    }
  }

  function swatch(color, index) {
    const box = document.createElement('span');
    const input = Object.assign(document.createElement('input'), { type: 'color', className: 'brand-color', value: color });
    input.setAttribute('aria-label', index ? `Color ${index + 1}` : 'First color');
    input.addEventListener('change', () => save({ colors: brand.colors.map((old, place) => place === index ? input.value : old) }));
    const remove = Object.assign(document.createElement('button'), { type: 'button', title: 'Remove this color', innerHTML: `<i class="dynamic-icon">${icon('x')}</i>` });
    remove.setAttribute('aria-label', remove.title);
    remove.addEventListener('click', () => save({ colors: brand.colors.filter((_, place) => place !== index) }));
    box.append(input, remove);
    return box;
  }

  function paint() {
    offerColors();
    field('colors').replaceChildren(...brand.colors.map(swatch), field('add'));
    field('add').hidden = brand.colors.length >= brandLimits.colors;
    fillFonts(field('font'), brand.font ?? '');
    field('font').prepend(new Option('No own font', ''));
    chooseFont(field('font'), brand.font);
    if (!brand.font) field('font').value = '';
    field('corner').value = brand.corner;
    for (const name of ['size', 'opacity']) { field(name).value = brand[name]; showPercent(field(name)); }
    const picture = field('picture');
    picture.hidden = !logo;
    if (logo && picture.src !== logo.preview) picture.src = logo.preview;
    field('choose').textContent = logo ? 'Another picture…' : 'Choose a picture…';
    field('forget').hidden = field('logo-fields').hidden = !logo;
    const { project, total } = now();
    const texts = project.captions.length || project.tracks.some(({ kind, clips }) => kind === 'title' && clips.length);
    field('texts').disabled = !texts || !brand.font && !brand.colors.length;
    field('place').disabled = !logo || !total;
    field('place').textContent = logo && hasLogo(project, logo.id) ? 'Update the logo in this video' : 'Put the logo on this video';
  }

  async function save(change) {
    brand = cleanBrand({ ...brand, ...change });
    paint();
    try { brand = cleanBrand(await bridge.brand('save', { font: null, logo: null, ...brand })); } catch (error) { flash(message(error), true); }
    paint();
  }

  async function open() {
    try {
      brand = cleanBrand(await bridge.brand('get'));
      logo = brand.logo ? await bridge.brand('asset') : undefined;
    } catch (error) { logo = undefined; flash(message(error), true); }
    paint();
    if (!$('brand-dialog').open) $('brand-dialog').showModal();
  }

  field('add').addEventListener('click', () => save({ colors: [...brand.colors, ['#ffd83d', '#ff4d6d', '#2ec4ff', '#7dff6b', '#ffffff', '#101010'].find((color) => !brand.colors.includes(color))] }));
  field('font').addEventListener('change', ({ target }) => save({ font: target.value }));
  field('corner').addEventListener('change', ({ target }) => save({ corner: target.value }));
  for (const name of ['size', 'opacity']) {
    field(name).addEventListener('input', ({ target }) => showPercent(target));
    field(name).addEventListener('change', ({ target }) => save({ [name]: target.valueAsNumber }));
  }
  field('choose').addEventListener('click', async () => {
    try {
      const chosen = await bridge.brand('logo');
      if (!chosen) return;
      brand = cleanBrand(chosen.brand);
      logo = chosen.asset;
      paint();
    } catch (error) { flash(message(error), true); }
  });
  field('forget').addEventListener('click', () => { logo = undefined; save({ logo: null }); });
  field('texts').addEventListener('click', () => {
    apply(withBrandLook(now().project, brand));
    $('brand-dialog').close();
    flash('All unlocked texts and captions use your brand now. Ctrl+Z brings back how they were.');
  });
  field('place').addEventListener('click', () => {
    addAsset(logo);
    const { project, assets } = now();
    const placed = withLogo(project, assets, logo.id, brand);
    if (!placed) return;
    apply(placed.next, placed.id);
    $('brand-dialog').close();
    flash('The logo is on the whole video. You can move and resize it in the preview. If the video gets longer later, ask the AI assistant to check its timing.');
  });
  bridge.brand('get').then((saved) => { brand = cleanBrand(saved); offerColors(); }, () => {});

  return { open, font: () => brand.font };
}
