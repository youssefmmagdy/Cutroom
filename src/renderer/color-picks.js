// The part of the color settings that changes only one chosen color, or a few of them.
import { pickChanges, pickLimit, skinPick } from './color-tools.js';

const $ = (id) => document.getElementById(id);
const reaches = ['hue', 'saturation', 'light'];

// `now` gives the chosen colors, `show` draws a change and `keep` saves it. `pickColor` waits for a click on the picture. `look`
// shows only what one of them reaches, `looked` says which one that is.
export function createColorPicks({ now, show, keep, pickColor, look, looked, flash }) {
  let chosen = 0;
  const list = () => now() ?? [];
  const changed = (change) => list().map((pick, index) => index === chosen ? { ...pick, ...change } : pick);

  function paint() {
    const picks = list();
    chosen = Math.max(0, Math.min(picks.length - 1, chosen));
    $('pick-chips').replaceChildren(...picks.map((pick, index) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.dataset.chip = index;
      chip.className = pickChanges.some((name) => pick[name]) ? 'changed' : '';
      chip.style.background = pick.skin ? 'linear-gradient(135deg, #f3cdb0 0 33%, #c68a60 33% 66%, #6d4430 66%)' : `hsl(${pick.at[0]} ${Math.round(pick.at[1] * 100)}% ${Math.round(Math.max(0.18, Math.min(0.85, pick.at[2])) * 100)}%)`;
      chip.title = pick.skin ? 'Skin' : `Color ${index + 1}`;
      chip.setAttribute('aria-label', chip.title);
      chip.setAttribute('aria-pressed', String(index === chosen));
      return chip;
    }));
    $('pick-add').disabled = $('pick-skin').disabled = picks.length >= pickLimit;
    const pick = picks[chosen];
    $('pick-fields').hidden = !pick;
    $('pick-look').checked = Boolean(pick) && looked() === chosen;
    if (pick) paintSliders(pick);
  }
  function paintSliders(pick) {
    for (const slider of $('pick-fields').querySelectorAll('[data-change], [data-reach]')) {
      const { change, reach } = slider.dataset;
      const value = change ? pick[change] * 100 : reach === 'soft' ? pick.soft * 100 : reach === 'hue' ? pick.reach[0] : pick.reach[reaches.indexOf(reach)] * 100;
      const shown = Math.round(value);
      slider.value = shown;
      slider.style.setProperty('--fill', `${(slider.value - slider.min) / (slider.max - slider.min) * 100}%`);
      slider.nextElementSibling.value = change && shown > 0 ? `+${shown}` : String(shown);
    }
    const [hue, strong] = [pick.at[0], `${Math.round(Math.max(0.45, pick.at[1]) * 100)}%`];
    $('pick-fields').style.setProperty('--turn', `linear-gradient(90deg, ${[-180, -120, -60, 0, 60, 120, 180].map((turn) => `hsl(${hue + turn} ${strong} 55%)`).join(', ')})`);
  }
  function add(pick) {
    chosen = list().length;
    keep([...list(), pick]);
  }

  $('pick-chips').addEventListener('click', ({ target }) => {
    if (!target.dataset.chip) return;
    chosen = Number(target.dataset.chip);
    if (looked() !== undefined) look(chosen);
    paint();
  });
  $('pick-add').addEventListener('click', async () => {
    look(undefined);
    const pick = await pickColor();
    if (pick && list().length < pickLimit) add(pick);
  });
  $('pick-skin').addEventListener('click', () => {
    const there = list().findIndex(({ skin }) => skin);
    if (there < 0) { add({ ...skinPick }); return; }
    chosen = there;
    flash('Skin is chosen already.');
    paint();
  });
  $('pick-look').addEventListener('change', ({ target }) => look(target.checked ? chosen : undefined));
  $('pick-remove').addEventListener('click', () => { look(undefined); keep(list().filter((_, index) => index !== chosen)); });

  function read({ dataset: { change, reach }, valueAsNumber: value }) {
    const pick = list()[chosen];
    if (change) return { [change]: value / 100 };
    if (reach === 'soft') return { soft: value / 100 };
    return { reach: pick.reach.map((old, index) => index !== reaches.indexOf(reach) ? old : index ? value / 100 : value) };
  }
  $('pick-fields').addEventListener('input', ({ target }) => {
    if (!list()[chosen] || !target.dataset.change && !target.dataset.reach) return;
    // While the rest is gray, a change of the color could not be judged.
    if (target.dataset.change) look(undefined);
    const picks = changed(read(target));
    show(picks);
    paintSliders(picks[chosen]);
    $('pick-look').checked = looked() === chosen;
  });
  $('pick-fields').addEventListener('change', ({ target }) => { if (list()[chosen] && (target.dataset.change || target.dataset.reach)) keep(changed(read(target))); });
  $('pick-fields').addEventListener('dblclick', ({ target }) => { if (list()[chosen] && target.dataset.change) keep(changed({ [target.dataset.change]: 0 })); });
  return { paint, letGo() { chosen = 0; } };
}
