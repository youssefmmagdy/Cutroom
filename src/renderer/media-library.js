// What a project knows about its files besides their clips: folders, stars, colors and notes, and the search through them.
// Everything here takes a project and gives a new one or an answer. Nothing touches the window.
import { carried, compoundOf, filesOf } from './compounds.js';
import { evaluate } from './project-model.js';
import { withItemInfo } from './source-edits.js';
import { everyTimeline } from './timelines.js';

// The same eight colors mark files, rows and markers.
export const markColors = Object.freeze({ red: '#e5675b', orange: '#eb9a4a', yellow: '#e6cf52', green: '#7fbf5f', teal: '#4fbcae', blue: '#5b9be6', purple: '#a183e8', pink: '#e27fb6' });
export const cleanMarkColor = (color) => Object.hasOwn(markColors, color ?? '') ? color : undefined;
export const noteLimit = 500;
export const cleanNote = (note) => typeof note === 'string' ? note.replace(/\r/g, '').trim().slice(0, noteLimit) : '';
export const folderLimit = 200;
export const mediaViews = Object.freeze({ all: 'All files', video: 'Videos', image: 'Pictures', audio: 'Sounds', unused: 'Not used yet', starred: 'With a star', missing: 'Missing' });
export const mediaSorts = Object.freeze({ added: 'As added', name: 'Name', date: 'Date', length: 'Length', size: 'Size' });

const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);

// Folders are one inside another at most.
export function cleanFolders(folders, known = (id) => typeof id === 'string' && /^[a-f0-9-]{1,48}$/.test(id)) {
  if (!Array.isArray(folders)) return [];
  const all = [];
  for (const { id, name, parent } of folders.slice(0, folderLimit).filter(Boolean)) if (known(id) && cleanName(name) && !all.some((one) => one.id === id)) all.push({ id, name: cleanName(name), parent });
  const top = new Set(all.filter(({ parent }) => !all.some(({ id }) => id === parent)).map(({ id }) => id));
  return all.map(({ id, name, parent }) => ({ id, name, ...(!top.has(id) && top.has(parent) && { parent }) }));
}

// The marks of a file that belong to `itemInfo`, beside its good part.
export function cleanMarks({ folder, stars, color, note }, folders = []) {
  const text = cleanNote(note);
  return { ...(folders.some(({ id }) => id === folder) && { folder }), ...(Number.isInteger(stars) && stars >= 1 && stars <= 5 && { stars }), ...(cleanMarkColor(color) && { color }), ...(text && { note: text }) };
}

export const foldersOf = (project) => project.folders ?? [];
const withFolders = (project, list) => { const { folders, ...rest } = project; return list.length ? { ...rest, folders: list } : rest; };
export const subfolders = (project, id) => foldersOf(project).filter(({ parent }) => parent === id);
export const folderOf = (project, assetId) => { const id = project.itemInfo?.[assetId]?.folder; return foldersOf(project).some((one) => one.id === id) ? id : undefined; };
// How many files each folder holds, with those of the folders in it.
export function folderCounts(project) {
  const parents = new Map(foldersOf(project).map(({ id, parent }) => [id, parent]));
  const counts = new Map();
  for (const item of project.items) for (let id = project.itemInfo?.[item]?.folder; parents.has(id); id = parents.get(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}
export const filesIn = (project, id) => { const inside = new Set([id, ...subfolders(project, id).map((one) => one.id)]); return project.items.filter((item) => inside.has(folderOf(project, item))); };

export function addFolder(project, name, parent) {
  const list = foldersOf(project);
  if (list.length >= folderLimit) return { problem: `A project can have ${folderLimit} folders.` };
  const home = list.find((one) => one.id === parent);
  const [wanted, taken] = [cleanName(name) || 'Folder', new Set(list.map((one) => one.name))];
  let free = wanted;
  for (let number = 2; taken.has(free); number++) free = `${wanted} ${number}`;
  const made = { id: crypto.randomUUID(), name: free, ...(home && !home.parent && { parent: home.id }) };
  return { id: made.id, next: withFolders(project, [...list, made]) };
}
export const renameFolder = (project, id, name) => cleanName(name) ? withFolders(project, foldersOf(project).map((one) => one.id === id ? { ...one, name: cleanName(name) } : one)) : project;

// The files of a folder that goes, and the folders in it, move to where the folder was.
export function removeFolder(project, id) {
  const { parent } = foldersOf(project).find((one) => one.id === id) ?? {};
  let next = project;
  for (const item of project.items) if (project.itemInfo?.[item]?.folder === id) next = withItemInfo(next, item, { folder: parent });
  return withFolders(next, foldersOf(next).filter((one) => one.id !== id).map((one) => { if (one.parent !== id) return one; const { parent: old, ...rest } = one; return parent ? { ...rest, parent } : rest; }));
}
export function moveFolder(project, id, parent) {
  if (id === parent || parent && (subfolders(project, id).length || foldersOf(project).find((one) => one.id === parent)?.parent)) return project;
  return withFolders(project, foldersOf(project).map((one) => { if (one.id !== id) return one; const { parent: old, ...rest } = one; return parent ? { ...rest, parent } : rest; }));
}

// Changes the marks of several files at once: { folder, stars, color, note }. An empty value takes one away.
export function markFiles(project, ids, changes) {
  const clean = cleanMarks(changes, foldersOf(project));
  const wanted = Object.fromEntries(Object.keys(changes).filter((key) => ['folder', 'stars', 'color', 'note'].includes(key)).map((key) => [key, clean[key]]));
  return ids.reduce((next, id) => project.items.includes(id) ? withItemInfo(next, id, wanted) : next, project);
}

// Where each file is used: { timeline, name, clip, start, inside }. What lies inside a compound clip names that clip.
export function usesOf(project) {
  const uses = new Map();
  const note = (id, use) => { if (!uses.has(id)) uses.set(id, []); uses.get(id).push(use); };
  for (const one of everyTimeline(project)) for (const { clip, start } of evaluate(one.project).entries) if (clip.assetId) {
    const place = { timeline: one.id, name: one.name, clip: clip.id, start };
    for (const id of new Set(filesOf(clip))) note(id, place);
    const compound = compoundOf(project, clip.assetId);
    if (compound) for (const id of carried(project, compound.project.tracks).items) if (id !== clip.assetId) note(id, { ...place, inside: compound.name });
  }
  return uses;
}
export const unusedFiles = (project, shown) => { const { items } = carried(project); return shown.filter((id) => !items.has(id)); };

// Letters as a search compares them: without case, accents and the marks of Arabic.
export const plainText = (text) => String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '').replace(/[\u0622\u0623\u0625]/g, '\u0627').toLowerCase();
const names = new Map();
function plainName(name) {
  if (!names.has(name)) { if (names.size > 5000) names.clear(); names.set(name, plainText(name)); }
  return names.get(name);
}

// The files that the library shows, in order. `shown` are all that belong into it. A search and every view but "all" look through
// all folders; without them only the open folder is shown. `facts` knows [bytes, changed] of a file.
export function mediaList(project, assets, shown, { search = '', view = 'all', sort = 'added', folder, facts = {}, used } = {}) {
  const words = plainText(search).split(/\s+/).filter(Boolean);
  const inUse = view === 'unused' && (used ?? carried(project).items);
  const everywhere = words.length || view !== 'all';
  const has = (id) => {
    const asset = assets.get(id);
    if (!asset) return false;
    if (!everywhere && folderOf(project, id) !== folder) return false;
    const info = project.itemInfo?.[id];
    if (view === 'unused' ? inUse.has(id) : view === 'starred' ? !info?.stars : view === 'missing' ? !asset.missing : view !== 'all' && asset.kind !== view) return false;
    return !words.length || words.every((word) => plainName(asset.name).includes(word) || info?.note && plainName(info.note).includes(word));
  };
  const list = shown.filter(has);
  const value = { date: (id) => facts[id]?.[1] ?? 0, size: (id) => facts[id]?.[0] ?? 0, length: (id) => assets.get(id).kind === 'image' ? 0 : assets.get(id).duration }[sort];
  if (value) return list.sort((a, b) => value(b) - value(a));
  if (sort === 'name') { const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }); return list.sort((a, b) => compare(assets.get(a).name, assets.get(b).name)); }
  return list;
}

export const sizeInWords = (bytes) => !bytes ? '' : bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e6 ? `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
