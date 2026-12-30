// The window "Optional parts": the big parts of Cutroom that are downloaded only when a person wants them, and what is loaded one by one.
import { inKilobytes } from './font-library.js';
import { notices, onlineSources } from './online-sources.js';

const $ = (id) => document.getElementById(id);

// `open` gives texts with everything the window has open, `removed` is told what went.
export function createDownloads({ bridge, message, flash, confirm, open: opened, removed }) {
  const dialog = $('downloads-dialog');
  const list = $('downloads-list');
  const note = $('downloads-note');
  $('notices').querySelector('ul').replaceChildren(...notices.map(([name, license, page]) => {
    const line = document.createElement('li');
    line.textContent = `${name}: ${license}. ${page}`;
    return line;
  }));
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

  // What a part is for, and where it comes from.
  function words({ name, detail, source, license }, size) {
    const text = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = name;
    text.append(heading);
    for (const line of [`${detail} ${size}`, source && `From ${source}. ${license}.`]) {
      if (!line) continue;
      const element = document.createElement('span');
      element.textContent = line;
      text.append(element);
    }
    return text;
  }

  async function tidy({ id, name, one, more }) {
    if (!await confirm(`Remove unused ${more}?`, `This removes all ${more} that no project on this computer uses. You can load them again later.`)) return;
    say(`Looking through your projects…`);
    const gone = await bridge.onlineParts('clean', id, opened());
    removed(id, gone);
    say(gone.count ? `${name}: ${gone.count} ${gone.count === 1 ? one : more} removed, ${inKilobytes(gone.bytes)} free again.` : `${name}: nothing to remove. Your projects use all of them.`);
  }

  async function refreshSources() {
    const usage = await bridge.onlineParts('usage');
    $('sources-list').replaceChildren(...onlineSources.map((source) => {
      const { count, bytes } = usage[source.id] ?? { count: 0, bytes: 0 };
      const row = document.createElement('li');
      row.dataset.source = source.id;
      row.append(words(source, count ? `On this computer: ${count} ${count === 1 ? source.one : source.more}, ${inKilobytes(bytes)}.` : 'None on this computer yet.'));
      if (count) row.append(button('Remove unused', 'secondary', () => tidy(source)));
      return row;
    }));
  }

  async function refresh() {
    await Promise.all([refreshPacks(), refreshSources()]);
  }
  async function refreshPacks() {
    const packs = await bridge.extras('list');
    const working = packs.some(({ busy }) => busy);
    const rows = packs.map((pack) => {
      const row = document.createElement('li');
      row.dataset.pack = pack.id;
      row.classList.toggle('wanted', Boolean(wanted?.includes(pack.id)) && !pack.ready);
      const text = words(pack, `${pack.size}.`);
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
        ready.textContent = 'On this computer';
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
