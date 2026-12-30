// The window with everything about one file of the library: its marks, its facts and the places where it is used.
import { markColors, markFiles, foldersOf, sizeInWords, usesOf } from './media-library.js';

const $ = (id) => document.getElementById(id);
const make = (tag, text) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text });
const clock = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;
const channelNames = { 1: 'mono', 2: 'stereo', 6: '5.1' };

// Eight colors and none, as a row of buttons.
export function paintColors(row, chosen, choose) {
  row.replaceChildren(...[undefined, ...Object.keys(markColors)].map((color) => {
    const name = color ? color[0].toUpperCase() + color.slice(1) : 'No color';
    const button = Object.assign(make('button'), { type: 'button', className: 'mark-color', title: name });
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-pressed', String(chosen === color));
    if (color) button.style.setProperty('--mark', markColors[color]);
    button.addEventListener('click', () => { for (const other of row.children) other.setAttribute('aria-pressed', String(other === button)); choose(color); });
    return button;
  }));
}

export function createMediaDetails({ bridge, project, assets, change, jump, trimTime }) {
  const dialog = $('details-dialog');
  let open;
  const info = () => project().itemInfo?.[open] ?? {};
  const mark = (changes) => { if (change(markFiles(project(), [open], changes))) paintMarks(); };

  function paintMarks() {
    const { stars = 0, color, folder = '' } = info();
    $('details-stars').replaceChildren(...[1, 2, 3, 4, 5].map((count) => {
      const button = Object.assign(make('button', '★'), { type: 'button', className: count <= stars ? 'is-on' : '' });
      button.setAttribute('aria-label', `${count} ${count === 1 ? 'star' : 'stars'}`);
      button.setAttribute('aria-pressed', String(count === stars));
      button.addEventListener('click', () => mark({ stars: count === stars ? undefined : count }));
      return button;
    }));
    paintColors($('details-colors'), color, (next) => mark({ color: next }));
    $('details-folder').replaceChildren(new Option('No folder', ''), ...foldersOf(project()).map(({ id, name }) => new Option(name, id)));
    $('details-folder').value = folder;
    $('details-folder').disabled = !foldersOf(project()).length;
  }
  function paintFacts(more = {}) {
    const asset = assets().get(open);
    const { fps } = asset;
    const rate = fps && Number(fps.toFixed(2));
    const facts = [asset.kind !== 'image' && ['Length', clock(asset.duration)], asset.width && ['Picture', `${asset.width} × ${asset.height}${more.hdr ? ' · HDR' : ''}`],
      rate && ['Pictures a second', more.rates ? `${rate} on average, changes from ${more.rates[0]} to ${more.rates[1]}` : rate],
      (more.picture || more.sound) && ['Coding', [more.picture, more.sound].filter(Boolean).join(' and ')], asset.hasAudio && ['Sound', [more.channels && (channelNames[more.channels] ?? `${more.channels} channels`), asset.sampleRate && `${asset.sampleRate / 1000} kHz`].filter(Boolean).join(', ') || 'Yes'],
      more.size && ['On the disk', sizeInWords(more.size)], more.changed && ['Date', new Date(more.changed).toLocaleString()], more.folder && ['Place', more.folder]].filter(Boolean);
    $('details-facts').replaceChildren(...facts.flatMap(([name, value]) => [make('dt', name), make('dd', value)]));
  }
  function paintUses() {
    const uses = usesOf(project()).get(open) ?? [];
    $('details-used').textContent = uses.length ? `Used in ${uses.length} ${uses.length === 1 ? 'place' : 'places'}` : 'Not used on any timeline yet';
    $('details-uses').replaceChildren(...uses.slice(0, 200).map((use) => {
      const button = Object.assign(make('button', `${project().timelines ? `${use.name} · ` : ''}${trimTime(use.start)}${use.inside ? ` · inside “${use.inside}”` : ''}`), { type: 'button' });
      button.addEventListener('click', () => { dialog.close(); jump(use); });
      const row = make('li');
      row.append(button);
      return row;
    }));
  }
  function keepNote() { if (open && $('details-note').value.trim() !== (info().note ?? '')) mark({ note: $('details-note').value }); }
  $('details-note').addEventListener('change', keepNote);
  $('details-folder').addEventListener('change', ({ target }) => mark({ folder: target.value || undefined }));
  dialog.addEventListener('close', () => { keepNote(); open = undefined; });

  return function show(id) {
    const asset = assets().get(id);
    if (!asset) return;
    open = id;
    $('details-name').textContent = asset.name;
    $('details-note').value = info().note ?? '';
    paintMarks();
    paintFacts();
    paintUses();
    dialog.showModal();
    bridge.mediaDetails(id).then((more) => { if (open === id) paintFacts(more); }, () => {});
  };
}
