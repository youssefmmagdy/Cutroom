// The same eight colors mark files, rows and markers.
export const markColors = Object.freeze({ red: '#e5675b', orange: '#eb9a4a', yellow: '#e6cf52', green: '#7fbf5f', teal: '#4fbcae', blue: '#5b9be6', purple: '#a183e8', pink: '#e27fb6' });
export const cleanMarkColor = (color) => Object.hasOwn(markColors, color ?? '') ? color : undefined;
export const colorName = (color) => color ? color[0].toUpperCase() + color.slice(1) : 'No color';
export const noteLimit = 500;
export const cleanNote = (note) => typeof note === 'string' ? note.replace(/\r/g, '').trim().slice(0, noteLimit) : '';
// What a marker can have beside its time and its name. A length makes it a stretch.
export function markMore({ color, note, length }) {
  const text = cleanNote(note);
  return { ...(cleanMarkColor(color) && { color }), ...(text && { note: text }), ...(Number.isFinite(length) && length >= 0.05 && length <= 1e6 && { length: Math.round(length * 1000) / 1000 }) };
}
