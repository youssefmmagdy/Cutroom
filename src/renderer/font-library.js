// Fonts from Google Fonts that can be loaded when they are wanted. The list says where each file is and how to check it. A drawing of
// its name shows what a font looks like before it is on this computer.
import { fontList } from './font-list.js';

export const onlineFonts = new Map(Object.entries(fontList).flatMap(([group, fonts]) => fonts.map(([name, arabic, files, box, drawn]) => [name, {
  name, group, arabic: Boolean(arabic), box, drawn, license: files[0][0].startsWith('apache') ? 'Apache 2.0' : 'OFL 1.1',
  files: files.map(([place, weight, size, sha256]) => ({ place, weight, size, sha256, file: `${sha256.slice(0, 24)}.ttf` })),
  size: files.reduce((sum, [, , size]) => sum + size, 0)
}])));
export const fontGroups = Object.keys(fontList);

// Every font of the list that a project asks for, wherever it stands: texts, captions, bubbles, compound clips.
export function fontsIn(value, found = new Set()) {
  if (!value || typeof value !== 'object') return found;
  for (const [key, inside] of Object.entries(value)) {
    if (key === 'font' && onlineFonts.has(inside)) found.add(inside);
    else if (inside && typeof inside === 'object') fontsIn(inside, found);
  }
  return found;
}

// Gives the page the files of a font. False when they are not on this computer.
export async function loadFaces(name) {
  const faces = onlineFonts.get(name).files.map(({ file, weight }) => new FontFace(name, `url("cutroom://editor/font-files/${file}")`, { weight }));
  try { await Promise.all(faces.map((face) => face.load())); } catch { return false; }
  for (const face of faces) document.fonts.add(face);
  return true;
}

export const inKilobytes = (bytes) => bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;
