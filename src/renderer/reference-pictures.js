// Finished pictures to compare with, kept on this computer for every project: the lower part of the comparison menu.
const $ = (id) => document.getElementById(id);
// As many points as Cutroom looks at when it matches two clips.
const side = 96;

// `shot()` gives { name, project, time } of the picture on screen. `match(reference)` gives its color to the chosen clip.
// `changed()` is called when another picture is compared with, `listed()` when the collection is another one.
export function createReferencePictures({ bridge, flash, sure, chosen, changed, listed, shot, match }) {
  let list = [];
  let busy = false;
  const images = new Map();
  const find = (id) => list.find((reference) => reference.id === id);

  // An image that is there already, or nothing while it loads.
  function imageOf(id) {
    if (!images.has(id)) {
      const image = Object.assign(new Image(), { crossOrigin: 'anonymous' });
      const made = { image, ready: false };
      made.loaded = new Promise((done, fail) => { image.onload = () => { made.ready = true; done(image); changed(); }; image.onerror = () => fail(new Error('This reference picture could not be opened.')); });
      made.loaded.catch(() => {});
      images.set(id, made);
      image.src = find(id).picture;
    }
    return images.get(id);
  }

  function paint() {
    const reference = find(chosen());
    const select = $('compare-with');
    select.replaceChildren(new Option('The picture before its color', ''), ...list.map(({ id, name }) => new Option(name, id)));
    select.value = reference?.id ?? '';
    $('reference-fields').hidden = !reference;
    if (reference) {
      if ($('reference-picture').getAttribute('src') !== reference.picture) $('reference-picture').src = reference.picture;
      if (document.activeElement !== $('reference-name')) $('reference-name').value = reference.name;
    }
    $('reference-keep').disabled = busy;
    $('reference-match').disabled = busy;
  }
  function take(next) { list = next; paint(); listed(); }
  async function run(work) {
    if (busy) return;
    busy = true;
    paint();
    try { await work(); } catch (error) { flash(error); }
    busy = false;
    paint();
  }

  $('reference-keep').addEventListener('click', () => run(async () => {
    const wanted = shot();
    if (!wanted) return;
    const before = new Set(list.map(({ id }) => id));
    take(await bridge.references('save', wanted.name, wanted.project, wanted.time));
    const made = list.find(({ id }) => !before.has(id));
    flash(`Kept as “${made.name}”. You can compare with it in every project.`);
    changed(made.id);
    $('reference-name').focus();
    $('reference-name').select();
  }));
  $('reference-name').addEventListener('change', ({ target }) => {
    const reference = find(chosen());
    const name = target.value.trim();
    if (!reference || !name || name === reference.name) { if (reference) target.value = reference.name; return; }
    run(async () => take(await bridge.references('rename', reference.id, name)));
  });
  $('reference-name').addEventListener('keydown', (event) => { if (event.key === 'Enter') event.target.blur(); });
  $('reference-remove').addEventListener('click', async () => {
    const reference = find(chosen());
    if (!reference || !await sure(`Delete “${reference.name}”?`, 'Clips that were matched to it keep their color.')) return;
    run(async () => { const next = await bridge.references('remove', reference.id); images.delete(reference.id); take(next); changed(''); });
  });
  $('reference-match').addEventListener('click', () => { const reference = find(chosen()); if (reference) run(() => match(reference.id)); });
  bridge.references('list').then(take, () => {});

  return {
    paint, get list() { return list; },
    // The picture to compare with: { name, image }, or nothing when that is the picture before its color.
    get shown() { const reference = find(chosen()); return reference && { name: reference.name, image: imageOf(reference.id).ready ? images.get(reference.id).image : undefined }; },
    nameOf: (id) => find(id)?.name,
    // The colors of a reference as red, green and blue from 0 to 1.
    async pixels(id) {
      if (!find(id)) throw new Error('This reference picture is not there any more.');
      const image = await imageOf(id).loaded;
      const small = document.createElement('canvas').getContext('2d');
      Object.assign(small.canvas, { width: side, height: side });
      small.imageSmoothingQuality = 'high';
      small.drawImage(image, 0, 0, side, side);
      const { data } = small.getImageData(0, 0, side, side);
      return Float32Array.from({ length: side * side * 3 }, (_, index) => data[Math.floor(index / 3) * 4 + index % 3] / 255);
    }
  };
}
