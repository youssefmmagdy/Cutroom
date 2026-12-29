// The animated emoji of Google ("Noto Animated Emoji", CC BY 4.0). Only their names are in the app; each picture is loaded when it is wanted.
import { emojiList } from './emoji-list.js';

export const emojiCredit = 'Animated emoji by Google (Noto Animated Emoji), CC BY 4.0: https://googlefonts.github.io/noto-emoji-animation';
export const skinTones = Object.freeze({ '': ['Yellow', '#ffcc22'], '1f3fb': ['Light', '#fadcbc'], '1f3fc': ['Medium light', '#e0bb95'], '1f3fd': ['Medium', '#bf8f68'], '1f3fe': ['Medium dark', '#9b643d'], '1f3ff': ['Dark', '#594539'] });
const mixed = (code) => (code.match(/1f3f[b-f]/g) ?? []).map((tone) => skinTones[tone][0].toLowerCase()).join(' and ');

// What the Windows font draws for a code.
export const emojiText = (code) => String.fromCodePoint(...code.split('-').map((part) => parseInt(part, 16)));
export const withTone = (code, tone) => { const [first, ...rest] = code.split('-'); return tone ? [first, tone, ...rest.filter((part) => part !== 'fe0f')].join('-') : code; };

export const emojiGroups = Object.entries(emojiList).map(([name, list]) => ({ name, items: list.split('|').map((line) => {
  const [code, called, ...more] = line.replace(';', '').split(',');
  const tones = mixed(code);
  return { code, name: called[0].toUpperCase() + called.slice(1) + (tones && `, ${tones}`), words: [called, ...more, tones].join(' ').toLowerCase(), tones: line.endsWith(';') };
}) }));

// Every code that exists, with its name. The main process loads nothing else.
export const animatedEmoji = new Map(emojiGroups.flatMap(({ items }) => items.flatMap(({ code, name, tones }) =>
  [[code, name], ...tones ? Object.keys(skinTones).filter(Boolean).map((tone) => [withTone(code, tone), `${name}, ${skinTones[tone][0].toLowerCase()}`]) : []])));
