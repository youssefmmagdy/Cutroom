// The settings of an export under a name: ready ones and own ones. Own ones and the settings used last stay on this computer.
import { exportKinds, flavorOf, kindOf } from './export-kinds.js';
import { cleanLimit } from './file-size.js';

const upright = { size: '1080', quality: 'high', format: 'mp4', loudness: true };
// What each place takes. The frame rate is always the one of the project.
export const readyPresets = Object.freeze({
  reels: { ...upright, name: 'Instagram Reels', upright: true }, tiktok: { ...upright, name: 'TikTok', upright: true }, shorts: { ...upright, name: 'YouTube Shorts', upright: true },
  youtube: { ...upright, name: 'YouTube' },
  send: { ...upright, name: 'Small to send, 25 MB', limit: 25 },
  edit: { ...upright, name: 'For further editing, ProRes', size: 'source', format: 'prores', flavor: 'hq' }
});

const [presetKey, lastKey, limitOfPresets] = ['export-presets', 'export-last', 40];
// Only known values, whatever is stored.
export function cleanSettings(value = {}) {
  const format = kindOf(value.format);
  const flavor = flavorOf(format, value.flavor);
  const limit = cleanLimit(value.limit);
  return { format, ...(flavor && { flavor }), size: ['source', '2160', '1080', '720'].includes(value.size) ? value.size : 'source', quality: ['high', 'standard', 'small'].includes(value.quality) ? value.quality : 'standard',
    ...([24, 25, 30, 50, 60].includes(value.fps) && { fps: value.fps }), ...(limit && format === 'mp4' && { limit }),
    captions: ['burn', 'track', 'files', 'none'].includes(value.captions) ? value.captions : 'burn', loudness: value.loudness !== false,
    ...(typeof value.review === 'string' && value.review.trim() && { review: value.review.trim().slice(0, 80) }) };
}
export const cleanPresetName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);

export function createPresetStore(storage) {
  const read = (key) => { try { return JSON.parse(storage.getItem(key)); } catch { return null; } };
  const write = (key, value) => { try { storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  const list = () => (Array.isArray(read(presetKey)) ? read(presetKey) : []).filter((one) => /^own-[a-z0-9]+$/.test(one?.id) && cleanPresetName(one.name)).slice(0, limitOfPresets)
    .map((one) => ({ id: one.id, name: cleanPresetName(one.name), ...cleanSettings(one) }));
  function named(name, but) {
    const clean = cleanPresetName(name);
    if (!clean) throw new Error('Type a name for the preset.');
    if ([...list().filter(({ id }) => id !== but), ...Object.values(readyPresets)].some((one) => one.name.toLowerCase() === clean.toLowerCase())) throw new Error(`There is a preset “${clean}” already. Choose another name.`);
    return clean;
  }
  const keep = (next) => { if (!write(presetKey, next)) throw new Error('The preset could not be saved.'); };
  return {
    list,
    find: (id) => Object.hasOwn(readyPresets, id) ? { id, ...readyPresets[id] } : list().find((one) => one.id === id),
    save(name, settings) {
      const all = list();
      if (all.length >= limitOfPresets) throw new Error('Remove a preset before you save another.');
      const id = `own-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
      keep([...all, { id, name: named(name), ...cleanSettings(settings) }]);
      return id;
    },
    change(id, settings) { keep(list().map((one) => one.id === id ? { id, name: one.name, ...cleanSettings(settings) } : one)); },
    rename(id, name) { const clean = named(name, id); keep(list().map((one) => one.id === id ? { ...one, name: clean } : one)); },
    remove(id) { keep(list().filter((one) => one.id !== id)); },
    get last() { const value = read(lastKey); return value && typeof value === 'object' ? { ...cleanSettings(value), preset: String(value.preset ?? '') } : undefined; },
    set last(value) { write(lastKey, value); }
  };
}

// Names for several files of one project, none twice.
export function fileNames(project, presets) {
  const used = new Set();
  return presets.map(({ name }) => {
    let next = `${project} - ${name}`;
    for (let turn = 2; used.has(next.toLowerCase()); turn++) next = `${project} - ${name} ${turn}`;
    used.add(next.toLowerCase());
    return next;
  });
}

// One line of words about a preset.
export function about({ format, flavor, size, limit, quality }) {
  const { flavors, sound, handover } = exportKinds[format];
  const picture = { source: 'canvas size', 2160: '4K', 1080: '1080p', 720: '720p' }[size];
  const kind = { mp4: 'MP4', hevc: 'HEVC', av1: 'AV1', review: 'review copy', gif: 'GIF', wav: 'WAV', mp3: 'MP3', parts: 'separate sounds', prores: 'ProRes', dnxhr: 'DNxHR', clear: 'see-through', fcpxml: 'FCPXML', xmeml: 'XML', edl: 'EDL' }[format];
  return [flavors ? `${kind} ${flavors[flavor].split(',')[0]}` : kind, ...(sound || handover || format === 'gif' || format === 'review' ? [] : [picture]), ...(limit ? [`up to ${limit} MB`] : ['mp4', 'hevc', 'av1'].includes(format) ? [{ high: 'high', standard: 'standard', small: 'small' }[quality]] : [])].join(', ');
}
