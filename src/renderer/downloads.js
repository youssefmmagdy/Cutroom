// The window with the big parts of Cutroom that are downloaded only when a person wants them.
const $ = (id) => document.getElementById(id);

export function createDownloads({ bridge, message, flash, confirm }) {
  const dialog = $('downloads-dialog');
  const list = $('downloads-list');
  const note = $('downloads-note');
  let wanted;
  let fraction = 0;
  let more = false;

  function button(label, kind, work) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = `button ${kind}`;
    element.textContent = label;
    element.addEventListener('click', async () => {
      element.disabled = true;
      try { await work(); } catch (error) { say(message(error), true); }
      await refresh();
    });
    return element;
  }
  function say(text, error = false) {
    note.textContent = text;
    note.classList.toggle('error', error);
  }
  async function get({ id, name }) {
    fraction = 0;
    say('');
    const work = bridge.extras('get', id);
    await refresh();
    if (await work) { say(`${name}: ready.`); flash(`${name}: ready to use.`); }
    else say('Stopped. Continue any time, and it goes on where it stopped.');
  }
  async function remove({ id, name, size }) {
    if (!await confirm(`Remove “${name}”?`, `This frees ${size}. You can download it again later.`)) return;
    await bridge.extras('remove', id);
    say(`${name}: removed.`);
  }

  async function refresh() {
    const packs = await bridge.extras('list');
    const working = packs.some(({ busy }) => busy);
    const rows = packs.map((pack) => {
      const row = document.createElement('li');
      row.dataset.pack = pack.id;
      row.classList.toggle('wanted', Boolean(wanted?.includes(pack.id)) && !pack.ready);
      const text = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = pack.name;
      const detail = document.createElement('span');
      detail.textContent = `${pack.detail} ${pack.size}.`;
      text.append(name, detail);
      row.append(text);
      if (pack.busy) {
        const bar = document.createElement('progress');
        bar.max = 1;
        bar.value = fraction;
        bar.setAttribute('aria-label', `Downloading ${pack.name}`);
        text.append(bar);
        row.append(button('Stop', 'secondary', () => bridge.extras('stop')));
      } else if (pack.ready) {
        const ready = document.createElement('em');
        ready.textContent = 'Ready';
        row.append(ready);
        if (pack.own) row.append(button('Remove', 'secondary', () => remove(pack)));
      } else {
        const start = button(pack.started ? 'Continue' : 'Download', 'primary', () => get(pack));
        start.disabled = working;
        start.setAttribute('aria-label', `${start.textContent} ${pack.name}`);
        row.append(start);
      }
      return row;
    });
    // The translator has many languages. Only those somebody uses or asked for, and the first one, have a place of their own.
    const others = rows.filter((_, index) => { const { id, group, ready, busy, started } = packs[index]; return group && packs.find((pack) => pack.group === group).id !== id && !ready && !busy && !started && !wanted?.includes(id); });
    const fold = document.createElement('details');
    fold.className = 'downloads-more';
    fold.open = more;
    fold.addEventListener('toggle', () => { more = fold.open; });
    const title = document.createElement('summary');
    title.textContent = `More languages for the offline translator (${others.length})`;
    const inside = document.createElement('ul');
    inside.append(...others);
    fold.append(title, inside);
    const place = document.createElement('li');
    place.append(fold);
    list.replaceChildren(...rows.filter((row) => !others.includes(row)), ...(others.length ? [place] : []));
  }

  bridge.onExtras('progress', (news) => {
    fraction = news.fraction;
    const bar = list.querySelector(`[data-pack="${news.id}"] progress`);
    if (bar) bar.value = fraction;
  });
  const open = async (ids, why = '') => {
    wanted = ids;
    say(why);
    await refresh();
    if (!dialog.open && !document.querySelector('dialog[open]')) dialog.showModal();
  };
  // A tool was asked for that needs a part which is not here yet.
  bridge.onExtras('needed', ({ ids, why }) => { open(ids, why).catch(() => {}); });
  return { open };
}
