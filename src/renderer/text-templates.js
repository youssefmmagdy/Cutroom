// More text templates. Every part is a normal text or a drawn shape, so each of them can be changed afterwards.
// Places are in percent of a wide picture. Sizes of letters and shapes are in hundredths of its height, for every style alike.
import { captionStyles } from './caption-styles.js';

const words = (align) => (text, x, y, size, look = {}, times = {}) => {
  const { width, angle, ...rest } = look;
  const style = look.style ?? 'plain';
  return { text, ...times, look: { style, animation: 'fade', exit: 'fade', ...rest, layout: { x: Math.round(x), y: Math.round(y), scale: Math.round(size / captionStyles[style].size), alignment: align, ...(angle && { angle }), ...(width && { width }) } } };
};
const [mid, left, right] = [5, 4, 6].map(words);
const shape = (kind, x, y, figure, look = {}, times = {}) => ({ ...mid('', x, y, 1, { animation: 'fade', ...look }, times), figure: { kind, ...figure }, look: { style: 'plain', animation: 'fade', exit: 'fade', ...look, layout: { x: Math.round(x), y: Math.round(y), scale: 100, alignment: 5 } } });
// A shape that has to fit the picture itself, whatever its form: `figure(wide, high)` gets its size in short sides.
const whole = (kind, x, y, figure, look, times) => { const part = shape(kind, x, y, {}, look, times); return { ...part, fill: true, figure: (wide, high) => ({ kind, ...figure(wide * 100, high * 100) }) }; };
const half = (x, fill, look) => whole('box', x, 50, (wide, high) => ({ wide: wide / 2 + 0.4, high: high + 2, fill, round: 0, draw: { in: 0, out: 0 } }), { ...look, opacity: 0.72 });
const plate = (x, y, wide, high, fill, look, times, more) => shape('box', x, y, { wide, high, fill, draw: { in: 0, out: 0 }, ...more }, look, times);
const rule = (x, y, long, line, times, more) => shape('line', x, y, { from: { x: -long / 2, y: 0 }, to: { x: long / 2, y: 0 }, line, width: 0.7, ...more }, { animation: 'none' }, times);
const disc = (x, y, size, fill, look, times, more) => shape('ellipse', x, y, { wide: size, high: size, fill, line: null, draw: { in: 0, out: 0 }, ...more }, look, times);
const at = (time, more) => ({ at: time, ...more });
const soft = { color: '#000000', distance: 0.04, angle: 90, softness: 0.4, strength: 0.6 };
const flat = { stroke: 0 };
const dark = { stroke: 0, color: '#17131f' };
const spaced = { stroke: 0, spacing: 0.25, shadow: soft };
const on = (kind, color, letters = '#17131f') => ({ stroke: 0, color: letters, bubble: { shape: kind, ...(color && { color }) } });

export const moreTemplates = {
  // Titles
  goldTitle: { name: 'Golden title', group: 'Titles', length: 5, detail: 'Gold letters between two lines', parts: [
    mid('THE AWARDS', 50, 47, 18, { style: 'gold', animation: 'lightPass', exit: 'blur' }, at(0.3)), mid('best of the year', 50, 66, 6, spaced, at(1)), rule(50, 32, 90, '#ffd36b'), rule(50, 74, 90, '#ffd36b')] },
  cover: { name: 'Magazine cover', group: 'Titles', length: 5, detail: 'A huge name on top and small lines, like a magazine', parts: [
    mid('STYLE', 50, 22, 32, { style: 'serif', animation: 'slotUp' }), left('ISSUE 12', 7, 44, 5, spaced, at(0.5)), left('The new look\nof the summer', 7, 78, 8, { style: 'elegant', align: 'left', animation: 'slotLines' }, at(0.8)), right('10 ideas\nfor this week', 93, 80, 5, { ...flat, align: 'right', shadow: soft }, at(1.2))] },
  statement: { name: 'Statement', group: 'Titles', length: 4.5, detail: 'Three lines that rise beside a colored bar', parts: [
    left('We build\nthings that\nlast', 16, 50, 17, { ...flat, shadow: soft, align: 'left', line: 1.1, animation: 'slotLines', exit: 'slotLines' }, at(0.2)), plate(11, 50, 2.4, 58, '#ff3b5c', { animation: 'unroll', exit: 'unroll' })] },
  broken: { name: 'Broken signal', group: 'Titles', length: 4, detail: 'A title out of a broken screen', parts: [
    mid('SIGNAL LOST', 50, 46, 17.5, { style: 'glitch', animation: 'glitchIn', exit: 'glitchIn', loop: { kind: 'glitchLoop', duration: 2 } }), mid('connecting again ...', 50, 66, 6, { style: 'terminal', animation: 'typeBlock' }, at(0.5))] },
  framed: { name: 'Framed title', group: 'Titles', length: 4.5, detail: 'A frame draws itself around the words', parts: [
    mid('MY STORY', 50, 51, 18, { ...flat, spacing: 0.08, shadow: soft, animation: 'focusLetters' }, at(0.4)), mid('since 2020', 50, 73, 6, on('square', '#ffd84d'), at(0.9)), shape('frame', 50, 50, { wide: 112, high: 46, round: 0, line: '#ffffff', width: 1, draw: { in: 0.9, out: 0.4 } }, { animation: 'none', exit: undefined })] },
  paperCut: { name: 'Paper pieces', group: 'Titles', length: 4, detail: 'Words on torn paper and tape', parts: [
    mid('made by hand', 57, 60, 9, { ...on('tape', '#ffd84d'), angle: 3, animation: 'stamp' }, at(0.4)), mid('cut & paste', 47, 40, 15, { ...on('tornPaper'), angle: -4, animation: 'stamp' })] },
  toys: { name: 'Toy letters', group: 'Titles', length: 4, detail: 'Thick letters that pop up and dance', parts: [
    mid('PLAY TIME', 50, 46, 22, { style: 'toy', animation: 'popcorn', exit: 'popcorn', loop: { kind: 'dance', duration: 1 } }), mid('fun for everybody', 50, 67, 8, { style: 'sweet', animation: 'springWords' }, at(0.7))] },
  roundTitle: { name: 'Round badge', group: 'Titles', length: 4.5, detail: 'A round sign with words along its edge', parts: [
    mid('FRESH', 50, 51, 17, { ...flat, color: '#ffffff', animation: 'frontLetters' }, at(0.35)), mid('made with love every day', 50, 24, 5.5, { ...flat, curve: 62, spacing: 0.08, animation: 'fade' }, at(0.7)), shape('ellipse', 50, 50, { wide: 68, high: 68, fill: null, line: '#ffffff', width: 0.7 }, { animation: 'none' }, at(0.1)), disc(50, 50, 74, '#e0213a', { animation: 'grow', exit: 'grow' })] },
  // Openings
  vlog: { name: 'Vlog', group: 'Openings', length: 4, detail: 'Hollow letters with handwriting over them', parts: [
    mid('my day', 54, 54, 19, { style: 'script', color: '#ffd84d', animation: 'uncoverLetters' }, at(0.5)), mid('VLOG', 50, 44, 38, { style: 'hollow', animation: 'slotLetters', exit: 'slotLetters' }), mid('Monday', 50, 74, 6, on('pill', '#ffffff'), at(1))] },
  episode: { name: 'Episode', group: 'Openings', length: 4.5, detail: 'The number of the episode counts up', parts: [
    mid('EPISODE', 50, 25, 7, { ...spaced, spacing: 0.5, animation: 'closing' }), mid('24', 50, 48, 34, { style: 'twoTone', animation: 'pop' }, at(0.2, { count: true })), mid('How it all began', 50, 74, 9, { style: 'floating', animation: 'slotWords' }, at(0.9))] },
  storyTime: { name: 'Story time', group: 'Openings', length: 5, detail: 'Typed letter by letter, with a cursor', parts: [
    mid('Let me tell you a story ...', 50, 54, 7.5, { style: 'typed', animation: 'typeCursor' }, at(0.4)), mid('📖', 50, 33, 18, { animation: 'unroll' })] },
  waitForIt: { name: 'Wait for it', group: 'Openings', length: 3, detail: 'Keeps people until the end', parts: [
    mid('WAIT', 50, 40, 30, { style: 'hardShadow', animation: 'stamp', exit: 'pop', loop: { kind: 'tremble', duration: 0.6 } }), mid('for the end', 50, 69, 11, { ...on('slant', '#ffe14d'), animation: 'wipeRight' }, at(0.5))] },
  secret: { name: 'Nobody tells you', group: 'Openings', length: 3.5, detail: 'A first sentence that makes people curious', parts: [
    mid('NOBODY', 50, 36, 23, { style: 'classic', animation: 'heavyWords' }), mid('tells you this', 50, 58, 14, { style: 'highlighter', animation: 'wipeRight' }, at(0.6)), mid('🤫', 50, 80, 14, { animation: 'pop' }, at(1.1))] },
  welcome: { name: 'Welcome', group: 'Openings', length: 4, detail: 'Hello, in letters that wave', parts: [
    mid('Hello!', 50, 42, 30, { style: 'gradientSticker', animation: 'wave', exit: 'wave', loop: { kind: 'waveLetters', duration: 1.4 } }), mid('and welcome to my channel', 50, 66, 8, { style: 'floating', animation: 'slotUp' }, at(0.7))] },
  oneMinute: { name: 'In one minute', group: 'Openings', length: 3.5, detail: 'What people learn, and how quickly', parts: [
    mid('Learn this', 50, 33, 14, { style: 'floating', animation: 'slotUp' }), mid('in 60 seconds', 50, 55, 14.5, { ...on('speedLines', '#ff3b5c', '#ffffff'), animation: 'skid' }, at(0.4)), mid('⏱️', 50, 80, 13, { animation: 'spin', loop: { kind: 'tremble', duration: 0.8 } }, at(0.8))] },
  // Chapters
  chapterLine: { name: 'Chapter with a line', group: 'Chapters', length: 4, detail: 'Quiet letters above and below a line', parts: [
    mid('CHAPTER TWO', 50, 37, 6.5, { ...spaced, spacing: 0.45, animation: 'closing' }), rule(50, 47, 70, '#ffffff', at(0.3), { draw: { in: 0.7, out: 0.4 } }), mid('The long way home', 50, 60, 14, { style: 'elegant', animation: 'slotUp' }, at(0.7))] },
  chapterBlock: { name: 'Chapter on a block', group: 'Chapters', length: 4, detail: 'The number on a colored block, the name beside it', parts: [
    mid('3', 21, 50, 26, { ...dark, animation: 'slotUp' }, at(0.25)), left('What nobody saw', 34, 50, 10.5, { ...flat, animation: 'wipeRight' }, at(0.45)), plate(21, 50, 36, 36, '#ffd84d', { animation: 'unroll', exit: 'unroll' }, {}, { round: 0 }), plate(60, 50, 122, 24, '#17131f', { animation: 'wipeRight', exit: 'wipeLeft', opacity: 0.85 }, at(0.2), { round: 0 })] },
  partOf: { name: 'Part 2 of 5', group: 'Chapters', length: 3.5, detail: 'Dots show how far the video is', parts: [
    mid('PART 2', 50, 44, 17, { ...flat, shadow: soft, animation: 'slotUp' }), ...[0, 1, 2, 3, 4].map((dot) => disc(38 + dot * 6, 62, dot === 1 ? 5.5 : 3.6, dot === 1 ? '#58e07b' : '#ffffff', { animation: 'pop', opacity: dot > 1 ? 0.55 : 1 }, at(0.3 + dot * 0.1)))] },
  sideTab: { name: 'Side tab', group: 'Chapters', length: 4, detail: 'A small tab at the top left', parts: [
    left('PART 3', 4, 12, 6.5, { ...on('priceTag', '#ff7a45', '#ffffff'), animation: 'slotRight', exit: 'slotRight' }), left('The surprise', 4, 25, 9, { ...flat, shadow: soft, animation: 'slotUp' }, at(0.35))] },
  meanwhile: { name: 'Meanwhile', group: 'Chapters', length: 3, detail: 'A box from a comic book', parts: [
    left('Meanwhile, at home ...', 6, 15, 9, { style: 'comicBox', animation: 'openFlat' }), right('nobody knew!', 94, 86, 7, { style: 'comicBox', animation: 'openFlat' }, at(1))] },
  hoursLater: { name: 'Hours later', group: 'Chapters', length: 3.5, detail: 'Time goes by, in funny letters', parts: [
    mid('2 hours later ...', 50, 58, 17, { style: 'jelly', angle: -4, animation: 'swayWords' }), mid('🕑', 50, 30, 20, { animation: 'spin', loop: { kind: 'tremble', duration: 0.8 } }, at(0.4))] },
  // Names
  nameGlass: { name: 'Name on glass', group: 'Names', length: 4, detail: 'Name and job on a plate of glass', parts: [
    left('Your Name\nwhat you do', 7, 81, 8.5, { ...on('glass', '#ffffff', '#ffffff'), align: 'left', accentScale: 65, animation: 'slotUp', exit: 'slotUp' })] },
  nameUnder: { name: 'Name with a line', group: 'Names', length: 4.5, detail: 'The line draws itself between name and job', parts: [
    left('Your Name', 7, 75, 11, { ...flat, shadow: soft, animation: 'slotUp', exit: 'slotUp' }, at(0.3)), rule(22, 83.5, 54, '#ffd84d', {}, { draw: { in: 0.5, out: 0.4 }, width: 0.9 }), left('what you do', 7, 90, 6.5, { ...flat, shadow: soft, animation: 'slotDown', exit: 'slotDown' }, at(0.45))] },
  nameBars: { name: 'Name on two bars', group: 'Names', length: 4, detail: 'Two bars that slide out of the edge', parts: [
    left('Your Name', 6, 75, 10, { ...on('square', '#ffd84d'), animation: 'wipeRight', exit: 'wipeRight' }), left('what you do', 6, 87.5, 6.5, { ...on('square', '#17131f', '#ffffff'), animation: 'wipeRight', exit: 'wipeRight' }, at(0.25))] },
  hello: { name: 'Hello, my name is', group: 'Names', length: 4, detail: 'The sticker people wear at a meeting', parts: [
    mid('HELLO', 25, 62, 9, { ...flat, animation: 'none' }), mid('my name is', 25, 69, 4.5, { ...flat, animation: 'none' }), mid('Your Name', 25, 82, 9, { style: 'hand', ...dark, shadow: undefined, animation: 'uncoverLetters' }, at(0.5)), plate(25, 82, 62, 16, '#ffffff', { animation: 'none' }, {}, { round: 0 }), plate(25, 75, 66, 38, '#e0213a', { animation: 'none' }, {}, { round: 22 })] },
  nameRight: { name: 'Name on the right', group: 'Names', length: 4, detail: 'For somebody who sits on the left', parts: [
    right('Your Name', 93, 76, 11, { style: 'elegant', animation: 'slotLeft', exit: 'slotLeft' }), right('WHAT YOU DO', 93, 87, 5, { ...spaced, animation: 'wipeLeft' }, at(0.35))] },
  initials: { name: 'Name with initials', group: 'Names', length: 4, detail: 'A round sign with two letters, then the name', parts: [
    mid('YN', 12, 80, 8, { ...flat, animation: 'pop' }, at(0.15)), left('Your Name', 20, 77, 8.5, { ...flat, shadow: soft, animation: 'slotRight', exit: 'slotRight' }, at(0.35)), left('@yourname', 20, 85.5, 5.5, { ...flat, color: '#d6dcff', shadow: soft, animation: 'slotRight', exit: 'slotRight' }, at(0.5)), disc(12, 80, 20, '#6a5cff', { animation: 'popcorn', exit: 'grow' })] },
  twoNames: { name: 'Two people', group: 'Names', length: 4, detail: 'A name on each side, for a talk', parts: [
    left('First Name', 6, 84, 8, { ...on('slant', '#00c2ff'), animation: 'left', exit: 'left' }), right('Second Name', 94, 84, 8, { ...on('slant', '#ff7a45'), animation: 'right', exit: 'right' }, at(0.25))] },
  // Places and dates
  cityDate: { name: 'City and date', group: 'Places', length: 4.5, detail: 'Tall letters with the date below', parts: [
    mid('CAIRO', 50, 44, 30, { style: 'tall', spacing: 0.12, animation: 'slotLetters', exit: 'slotLetters' }), rule(50, 62, 46, '#ffffff', at(0.5)), mid('12 MAY 2026', 50, 70, 6, spaced, at(0.8))] },
  pin: { name: 'Pin on the map', group: 'Places', length: 4, detail: 'A pin drops and sends out rings', parts: [
    mid('📍', 50, 38, 22, { animation: 'drop' }), mid('Name of the place', 50, 66, 9, { ...on('round', '#ffffff'), animation: 'grow' }, at(0.45)), shape('click', 50, 48, { wide: 34, line: '#ff3b5c', width: 1, pace: 1.4 }, {}, at(0.4))] },
  report: { name: 'Time and place', group: 'Places', length: 5, detail: 'Typed at the bottom, as in an agent film', parts: [
    left('08:45', 6, 74, 11, { style: 'arcade', color: '#7dff9b', animation: 'splitFlap' }), left('Somewhere in the city', 6, 87, 6.5, { style: 'typed', animation: 'typeBlock' }, at(0.7))] },
  weather: { name: 'Weather', group: 'Places', length: 4, detail: 'The sun, the degrees and the place', parts: [
    mid('☀️', 38, 42, 26, { animation: 'spin', loop: { kind: 'breathe', duration: 2 } }), mid('31°', 60, 43, 25, { ...flat, shadow: soft, animation: 'slotUp' }, at(0.2, { count: true })), mid('Alexandria', 50, 67, 8, { ...on('pill', '#ffd84d'), animation: 'pop' }, at(0.6))] },
  calendar: { name: 'Calendar', group: 'Places', length: 4, detail: 'A sheet of a calendar with the day', parts: [
    mid('MAY', 50, 32, 8, { ...flat, animation: 'none' }), mid('12', 50, 56, 27, { ...dark, animation: 'slotDown' }, at(0.3)), plate(50, 32, 46, 14, '#e0213a', { animation: 'none' }, {}, { round: 20 }), plate(50, 51, 46, 52, '#ffffff', { animation: 'none', shadow: soft }, {}, { round: 8 })] },
  // Quotes
  bigQuote: { name: 'Big quote marks', group: 'Quotes', length: 5.5, detail: 'Large marks in color and the words below', parts: [
    mid('“', 50, 33, 48, { style: 'serif', color: '#ffd84d', animation: 'stamp' }), mid('Every day is a new page.', 50, 56, 12, { style: 'elegant', animation: 'focusLetters', inParts: { by: 'word', time: 1.4, overlap: 0.5 } }, at(0.4)), mid('SOMEBODY WISE', 50, 74, 5, spaced, at(1.6))] },
  quoteCard: { name: 'Quote on a card', group: 'Quotes', length: 5, detail: 'Dark letters on a white card', parts: [
    mid('It always seems impossible\nuntil it is done.', 50, 45, 8.4, { style: 'serif', ...dark, shadow: undefined, animation: 'uncoverLetters', inParts: { by: 'line', time: 1.4, overlap: 0.2 } }, at(0.4)), mid('— a leader', 50, 66, 6, { ...flat, color: '#e0213a' }, at(1.7)), plate(50, 50, 130, 50, '#ffffff', { animation: 'unroll', exit: 'openFlat', shadow: soft }, {}, { round: 10 })] },
  quoteSide: { name: 'Quote with a bar', group: 'Quotes', length: 5, detail: 'A colored bar beside the words', parts: [
    left('Small steps\nare steps too.', 13, 48, 14, { ...flat, shadow: soft, align: 'left', animation: 'slotLines', exit: 'slotLines' }, at(0.25)), left('from my notebook', 13, 72, 6, { style: 'script', color: '#ffd84d' }, at(1.1)), plate(9, 53, 1.6, 52, '#00d1b2', { animation: 'wipeDown', exit: 'wipeUp' })] },
  thoughtOf: { name: 'Thought', group: 'Quotes', length: 4, detail: 'What somebody thinks, in a cloud', parts: [
    mid('What if it works?', 50, 32, 11, { ...on('cloud', '#ffffff'), animation: 'bubbles', inParts: { by: 'all', time: 0.8 }, loop: { kind: 'float', duration: 3 } }, at(0.5)), mid('🤔', 32, 70, 24, { animation: 'rise' })] },
  // Lists and steps
  steps: { name: 'Three steps', group: 'Lists', length: 6, detail: 'Numbered steps, one after another', parts: ['Open the app', 'Choose a file', 'Press export'].map((line, index) => ({ ...shape('step', 50, 26 + index * 24, { number: index + 1, fill: ['#ff3b5c', '#ff9f43', '#12b76a'][index] }, { color: '#17131f', animation: 'slide' }, at(index * 1.1)), text: line, look: { style: 'plain', color: '#17131f', animation: 'slotRight', exit: 'fade', layout: { x: 50, y: 26 + index * 24, scale: 130, alignment: 5 } } })) },
  mistakes: { name: 'Three mistakes', group: 'Lists', length: 6, detail: 'Lines that get a red cross', parts: [mid('Do not do this', 50, 16, 10, { ...on('square', '#e0213a', '#ffffff'), animation: 'stamp' }), ...['Too much text', 'Dark pictures', 'No plan'].flatMap((line, index) => [
    left(line, 32, 38 + index * 19, 10, { ...flat, shadow: soft, animation: 'slotUp' }, at(0.7 + index)), mid('❌', 25, 38 + index * 19, 9, { animation: 'stamp' }, at(1.05 + index))])] },
  plan: { name: 'Plan of the day', group: 'Lists', length: 6, detail: 'Times on the left, what happens on the right', parts: [mid('TODAY', 50, 17, 11, { ...flat, spacing: 0.3, shadow: soft, animation: 'closing' }), rule(50, 26, 110, '#ffffff', at(0.3)), ...[['09:00', 'Breakfast'], ['12:30', 'Filming'], ['18:00', 'Editing']].flatMap(([time, line], index) => [
    left(time, 20, 40 + index * 18, 9, { ...flat, color: '#ffd84d', shadow: soft, animation: 'splitFlap' }, at(0.6 + index * 0.6)), left(line, 44, 40 + index * 18, 9, { ...flat, shadow: soft, animation: 'slotUp' }, at(0.8 + index * 0.6))])] },
  doDont: { name: 'Do and do not', group: 'Lists', length: 5, detail: 'Two cards, green and red', parts: [
    mid('DO', 27, 31, 10, { ...flat, animation: 'none' }), mid('Plan first\nKeep it short', 27, 57, 7, { ...dark, line: 1.6, animation: 'slotLines' }, at(0.5)), mid('DO NOT', 73, 31, 10, { ...flat, animation: 'none' }, at(0.3)), mid('Rush it\nTalk too fast', 73, 57, 7, { ...dark, line: 1.6, animation: 'slotLines' }, at(0.8)),
    ...[[27, '#12b76a', 0], [73, '#e0213a', 0.3]].flatMap(([x, color, time]) => [plate(x, 31, 68, 17, color, { animation: 'none' }, at(time), { round: 18 }), plate(x, 50, 68, 56, '#ffffff', { animation: 'none', shadow: soft }, at(time), { round: 6 })])] },
  wordByWord: { name: 'Four words', group: 'Lists', length: 4.5, detail: 'Four short words, each in its own box', parts: ['Plan', 'Film', 'Cut', 'Share'].map((word, index) => mid(word, 17 + index * 22, 50, 9, { ...on('stacked', ['#ffd84d', '#ff8fab', '#7dd3fc', '#8ff0a4'][index]), animation: 'stamp', angle: index % 2 ? 3 : -3 }, at(index * 0.45))) },
  // Numbers and charts
  barChart: { name: 'Bar chart', group: 'Numbers', length: 5, detail: 'Four bars that grow, with their labels', parts: [mid('Views per month', 50, 14, 8.5, { ...flat, shadow: soft, animation: 'slotUp' }), ...[['Jan', 16, '#7dd3fc'], ['Feb', 26, '#38bdf8'], ['Mar', 38, '#0ea5e9'], ['Apr', 54, '#ffd84d']].flatMap(([label, high, color], index) => [
    mid(label, 26 + index * 16, 87, 5.5, { ...flat, shadow: soft }, at(0.2 + index * 0.2)), plate(26 + index * 16, 80 - high / 2, 18, high, color, { animation: 'slotUp', exit: 'slotUp' }, at(0.3 + index * 0.25), { round: 8 })]), rule(50, 80.5, 122, '#ffffff', {}, { width: 0.5 })] },
  progress: { name: 'Progress bar', group: 'Numbers', length: 4.5, detail: 'A bar that fills up, and the percent', parts: [
    mid('75%', 50, 36, 24, { ...flat, shadow: soft, animation: 'fade' }, at(0, { count: true })), plate(39, 58, 81, 7, '#58e07b', { animation: 'wipeRight', inParts: { time: 1.8 } }, at(0.2), { round: 100 }), plate(50, 58, 120, 10, '#17131f', { animation: 'fade', opacity: 0.8 }, {}, { round: 100 }), mid('of the way is done', 50, 71, 6.5, { ...flat, shadow: soft }, at(0.6))] },
  goal: { name: 'Goal reached', group: 'Numbers', length: 4.5, detail: 'A ring that closes around the number', parts: [
    mid('100%', 50, 47, 16, { ...flat, animation: 'fade' }, at(0, { count: true })), shape('ellipse', 50, 47, { wide: 56, high: 56, fill: null, line: '#58e07b', width: 4.5, draw: { in: 1.8, out: 0.4 } }, { animation: 'none' }, at(0.1)), disc(50, 47, 60, '#17131f', { animation: 'grow', opacity: 0.75 }), mid('Goal reached', 50, 87, 9, { ...on('pill', '#58e07b'), animation: 'pop' }, at(1.7))] },
  growth: { name: 'Growth', group: 'Numbers', length: 4, detail: 'An arrow that climbs, and how much', parts: [
    mid('+120%', 36, 33, 21, { style: 'floating', color: '#7dff9b', animation: 'slotUp' }, at(0.3, { count: true })), shape('arrow', 55, 58, { from: { x: -55, y: 18 }, to: { x: 45, y: -30 }, bend: -28, line: '#7dff9b', width: 3, draw: { in: 1.4, out: 0.3 } }, { animation: 'none', shadow: soft }), mid('since last year', 36, 49, 6.5, { ...flat, shadow: soft }, at(0.9))] },
  threeNumbers: { name: 'Three numbers', group: 'Numbers', length: 5, detail: 'What you reached, side by side', parts: [['120', 'videos'], ['45', 'countries'], ['9', 'awards']].flatMap(([number, label], index) => [
    mid(number, 20 + index * 30, 45, 20, { ...flat, color: ['#ffd84d', '#7dd3fc', '#ff8fab'][index], shadow: soft, animation: 'slotUp' }, at(index * 0.35, { count: true })), mid(label, 20 + index * 30, 62, 7, { ...flat, shadow: soft }, at(0.3 + index * 0.35))]) },
  winners: { name: 'Winners', group: 'Numbers', length: 5.5, detail: 'Third, second and first place', parts: [['🥇', 50, 46, '#ffd84d', 1.8, '1'], ['🥈', 29, 32, '#cfd8e3', 1, '2'], ['🥉', 71, 22, '#e8a262', 0.3, '3']].flatMap(([medal, x, high, color, time, number]) => [
    mid(medal, x, 76 - high, 17, { animation: 'drop' }, at(time + 0.4)), mid(number, x, 86 - high / 2, 12, { ...dark, animation: 'fade' }, at(time + 0.2)), plate(x, 86 - high / 2, 36, high, color, { animation: 'slotUp', exit: 'slotUp' }, at(time), { round: 6 })]) },
  daysLeft: { name: 'Days to go', group: 'Numbers', length: 4, detail: 'Numbers that turn like on an old board', parts: [
    ...['1', '2'].map((digit, index) => mid(digit, 34 + index * 32, 41, 28, { ...on('halves', '#2a2e3a', '#ffffff'), animation: 'splitFlap' }, at(index * 0.2))), mid('days to go', 50, 82, 9, { ...flat, shadow: soft, animation: 'slotUp' }, at(0.6))] },
  startsSoon: { name: 'Starting soon', group: 'Numbers', length: 20, detail: 'Twenty seconds until it begins', parts: [
    mid('Starting soon', 50, 20, 12, { style: 'warmGlow', animation: 'neonOn' }), mid('0:20', 50, 56, 25, { ...on('glowBox', '#ff5ca8', '#ffffff'), animation: 'fade' }, at(0, { count: true })), mid('● ● ●', 50, 90, 5, { ...flat, animation: 'fade', loop: { kind: 'jumpOne', duration: 1.4 } }, at(0.4))] },
  readySet: { name: 'Three, two, one', group: 'Numbers', length: 3, detail: 'Three seconds in a ring that sends out waves', parts: [
    mid('0', 50, 50, 34, { ...flat, animation: 'pop' }, { count: true }), shape('ellipse', 50, 50, { wide: 58, high: 58, fill: null, line: '#ffffff', width: 2, draw: { in: 1, out: 0 } }, { animation: 'none' }), shape('click', 50, 50, { wide: 90, line: '#ff3b5c', width: 1.6, pace: 1 })] },
  // Selling
  flashSale: { name: 'Flash sale', group: 'Selling', length: 3.5, detail: 'A burst with the discount', parts: [
    mid('FLASH SALE', 50, 84, 10, { ...on('speedLines', '#e0213a', '#ffffff'), animation: 'skid' }, at(0.6)), mid('-30%', 50, 42, 20, { ...on('burst', '#ffe14d', '#e0213a'), animation: 'stamp', loop: { kind: 'heartbeat', duration: 1.2 } }, at(0.3))] },
  hangingPrice: { name: 'Hanging price', group: 'Selling', length: 4, detail: 'A price tag that swings', parts: [
    mid('$19', 50, 42, 20, { ...on('priceTag', '#ffd84d'), animation: 'hangingSign', loop: { kind: 'signSwing', duration: 2 } }), mid('Name of the product', 50, 70, 8.5, { style: 'floating', animation: 'slotUp' }, at(0.5))] },
  threeForTwo: { name: 'Three for two', group: 'Selling', length: 4, detail: 'Two plus one for free', parts: [
    mid('2', 25, 44, 32, { style: 'deep', animation: 'heavyWords' }), mid('+', 41, 45, 20, { ...flat, shadow: soft, animation: 'spin' }, at(0.35)), mid('1', 54, 44, 32, { style: 'deep', color: '#7dff9b', animation: 'heavyWords' }, at(0.55)), mid('FREE', 78, 45, 11, { ...on('sealed', '#12b76a', '#ffffff'), angle: 10, animation: 'stamp' }, at(1)), mid('only this weekend', 50, 73, 7.5, { ...flat, shadow: soft }, at(1.3))] },
  coupon: { name: 'Coupon', group: 'Selling', length: 5, detail: 'A code that people can use', parts: [
    mid('Use this code', 50, 26, 8, { ...flat, shadow: soft, animation: 'slotUp' }), mid('SAVE20', 50, 52, 18, { ...on('ticket', '#ff9f43'), animation: 'openMiddle' }, at(0.3)), mid('20% off everything', 50, 78, 7, { ...flat, shadow: soft }, at(0.9))] },
  lastChance: { name: 'Last chance', group: 'Selling', length: 3.5, detail: 'A road sign that nobody drives past', parts: [
    mid('LAST CHANCE', 50, 43, 16, { ...on('roadSign', '#ffc400'), animation: 'hinge', exit: 'hinge' }), mid('ends tonight', 50, 74, 9, { ...on('square', '#17131f', '#ffffff'), animation: 'unroll' }, at(0.7))] },
  delivery: { name: 'Free delivery', group: 'Selling', length: 4, detail: 'A van drives in with the good news', parts: [
    mid('🚚', 50, 36, 28, { animation: 'right', loop: { kind: 'tremble', duration: 0.6 } }), mid('Free delivery', 50, 65, 13, { ...on('round', '#12b76a', '#ffffff'), animation: 'slotRight' }, at(0.5))] },
  orderNow: { name: 'Order now', group: 'Selling', length: 4, detail: 'A button that is pressed', parts: [
    mid('👆', 69, 70, 15, { animation: 'slide', loop: { kind: 'hop', duration: 0.9 } }, at(0.6)), shape('click', 69, 59, { wide: 24, line: '#ffffff', pace: 0.9 }, {}, at(0.9)), mid('Order now', 50, 50, 13, { ...on('button', '#ff7a45', '#ffffff'), animation: 'rubber', inParts: { by: 'all', time: 0.8 }, loop: { kind: 'jellyLoop', duration: 1.2 } })] },
  // Reviews
  fiveStars: { name: 'Five stars', group: 'Reviews', length: 4.5, detail: 'Stars that pop in, and kind words', parts: [
    mid('★★★★★', 50, 34, 18, { ...flat, color: '#ffc400', shadow: soft, animation: 'popcorn', inParts: { by: 'letter', time: 1, overlap: 0.4 } }), mid('“The best I ever had”', 50, 56, 10, { style: 'elegant', animation: 'slotUp' }, at(0.9)), mid('Mona, Cairo', 50, 71, 6, { ...flat, shadow: soft }, at(1.4))] },
  reviewCard: { name: 'Review card', group: 'Reviews', length: 5, detail: 'Stars, a sentence and a name on a card', parts: [
    mid('★★★★★', 50, 34, 9, { ...flat, color: '#ffb400', animation: 'uncoverLetters' }, at(0.4)), mid('Arrived quickly and\nlooks great.', 50, 52, 8.5, { ...dark, animation: 'slotLines' }, at(0.7)), mid('Omar, last week', 50, 70, 5.5, { ...flat, color: '#6b7280' }, at(1.2)), plate(50, 50, 108, 56, '#ffffff', { animation: 'slide', exit: 'slide', shadow: soft }, {}, { round: 14 })] },
  rating: { name: 'Rating', group: 'Reviews', length: 4, detail: 'The number, the stars and how many people', parts: [
    mid('4.9', 34, 46, 32, { ...flat, shadow: soft, animation: 'slotUp' }, at(0, { count: true })), mid('★★★★★', 65, 41, 9.5, { ...flat, color: '#ffc400', shadow: soft, animation: 'uncoverLetters' }, at(0.5)), mid('2,000 reviews', 65, 53, 6.5, { ...flat, shadow: soft }, at(0.9))] },
  numberOne: { name: 'Number one', group: 'Reviews', length: 4, detail: 'A seal, as on a good product', parts: [
    mid('No. 1', 50, 43, 18, { ...on('sealed', '#d4a017', '#ffffff'), angle: -6, animation: 'stamp' }), mid('chosen by our customers', 50, 80, 8, { style: 'floating', animation: 'slotUp' }, at(0.6))] },
  happy: { name: 'Happy customer', group: 'Reviews', length: 4, detail: 'Kind words in a speech bubble', parts: [
    mid('I love it!', 50, 38, 15, { ...on('comicSpeech', '#ffffff'), animation: 'springWords', inParts: { by: 'all', time: 0.9 } }), mid('😍', 30, 68, 24, { animation: 'bounce' }, at(0.5))] },
  // Questions
  poll: { name: 'Poll', group: 'Questions', length: 5, detail: 'A question with two answers', parts: [
    mid('Would you try it?', 50, 32, 12, { style: 'floating', animation: 'slotWords' }), mid('YES', 35, 58, 13, { ...on('pill', '#12b76a', '#ffffff'), animation: 'popcorn', inParts: { by: 'all', time: 0.4 } }, at(0.6)), mid('NO', 65, 58, 13, { ...on('pill', '#e0213a', '#ffffff'), animation: 'popcorn', inParts: { by: 'all', time: 0.4 } }, at(0.85))] },
  pollResult: { name: 'Result of a poll', group: 'Questions', length: 5, detail: 'Two bars that show who won', parts: [['Yes', '72%', 72, '#12b76a', 40], ['No', '28%', 28, '#ff7a45', 62]].flatMap(([answer, share, part, color, y], index) => [
    left(answer, 18, y, 8.5, { ...flat, animation: 'fade' }, at(0.2 + index * 0.3)), right(share, 82, y, 8.5, { ...flat, animation: 'fade' }, at(0.3 + index * 0.3, { count: true })), plate(16 + part * 0.34, y, part * 1.21, 15, color, { animation: 'wipeRight', inParts: { time: 1.4 } }, at(0.3 + index * 0.3), { round: 25 }), plate(50, y, 121, 15, '#17131f', { opacity: 0.8 }, at(index * 0.3), { round: 25 })]).concat(mid('You have decided', 50, 21, 9, { ...flat, shadow: soft, animation: 'slotUp' })) },
  quiz: { name: 'Quiz', group: 'Questions', length: 6, detail: 'Three answers, and the right one gets a tick', parts: [mid('How many colors?', 50, 18, 11, { style: 'floating', animation: 'slotWords' }), mid('✅', 74, 58, 12, { animation: 'stamp' }, at(3.6)), ...['A   Three', 'B   Seven', 'C   Twelve'].map((answer, index) => mid(answer, 50, 38 + index * 20, 9, { ...on('stacked', ['#7dd3fc', '#ffd84d', '#ff8fab'][index]), animation: 'left' }, at(0.7 + index * 0.4)))] },
  thisOrThat: { name: 'This or that', group: 'Questions', length: 4.5, detail: 'The picture in two colors, a choice on each side', parts: [
    mid('OR', 50, 50, 9, { ...dark, animation: 'pop' }, at(0.6)), mid('TEA', 25, 50, 20, { style: 'classic', animation: 'left' }, at(0.3)), mid('COFFEE', 75, 50, 17, { style: 'classic', animation: 'right' }, at(0.3)), disc(50, 50, 22, '#ffffff', { animation: 'popcorn' }, at(0.5)), half(25, '#12b76a', { animation: 'left', exit: 'left' }), half(75, '#8b5cf6', { animation: 'right', exit: 'right' })] },
  askMe: { name: 'Ask me', group: 'Questions', length: 4.5, detail: 'A box where people would write', parts: [
    mid('Ask me a question', 50, 37, 8, { ...flat, animation: 'none' }), mid('Type something ...', 50, 57, 6.5, { ...flat, color: '#8a8f98', animation: 'typeCursor' }, at(0.5)), plate(50, 57, 84, 17, '#ffffff', { animation: 'none' }, {}, { round: 25 }), plate(50, 49, 98, 46, '#d946ef', { animation: 'none', gradient: { colors: ['#8b5cf6', '#ec4899'], angle: 120 }, shadow: soft }, {}, { round: 14 })] },
  trueFalse: { name: 'True or false', group: 'Questions', length: 4, detail: 'A sentence that people have to judge', parts: [
    mid('Cats can swim', 50, 32, 13, { style: 'floating', animation: 'slotWords' }), mid('True', 33, 60, 11, { ...on('hexagon', '#12b76a', '#ffffff'), animation: 'left' }, at(0.7)), mid('False', 67, 60, 11, { ...on('hexagon', '#e0213a', '#ffffff'), animation: 'right' }, at(0.7))] },
  // Chat and notifications
  notification: { name: 'Notification', group: 'Chat', length: 4.5, detail: 'A message comes down from the top', parts: [
    left('Messages', 28, 11.5, 5, { ...flat, color: '#4b5563', animation: 'down', exit: 'slide' }), left('You have a new follower', 28, 19, 6.2, { ...dark, animation: 'down', exit: 'slide' }), mid('💬', 22, 15.5, 10, { animation: 'down', exit: 'slide' }), plate(50, 15.5, 118, 21, '#ffffff', { animation: 'down', exit: 'slide', opacity: 0.93, shadow: soft }, {}, { round: 45 })] },
  messages: { name: 'Three messages', group: 'Chat', length: 6, detail: 'A talk between two people', parts: [
    left('Are you home?', 10, 30, 8.5, { ...on('messageIn', '#e9e9eb'), animation: 'popcorn', inParts: { by: 'all', time: 0.35 } }), right('Almost there!', 90, 49, 8.5, { ...on('messageOut', '#0a84ff', '#ffffff'), animation: 'popcorn', inParts: { by: 'all', time: 0.35 } }, at(1.4)), left('Bring bread please 🙏', 10, 68, 8.5, { ...on('messageIn', '#e9e9eb'), animation: 'popcorn', inParts: { by: 'all', time: 0.35 } }, at(2.8))] },
  writing: { name: 'Somebody is writing', group: 'Chat', length: 5, detail: 'Three dots, and then the answer', parts: [
    left('● ● ●', 12, 50, 7, { ...on('messageIn', '#e9e9eb', '#8a8f98'), exit: undefined, loop: { kind: 'jumpOne', duration: 1.1 } }, { until: 2.8 }), left('I have to tell you something', 12, 50, 8.5, { ...on('messageIn', '#e9e9eb'), animation: 'grow' }, at(2.2))] },
  comment: { name: 'Comment', group: 'Chat', length: 5, detail: 'A comment from below your video', parts: [
    left('@somebody', 28, 41, 5.5, { ...flat, color: '#6b7280', animation: 'none' }), left('How did you do that?', 28, 51, 8, { ...dark, animation: 'uncoverLetters', inParts: { by: 'word', time: 0.8, overlap: 0.4 } }, at(0.4)), left('❤️ 2,431', 28, 61, 5.5, { ...flat, color: '#6b7280', animation: 'fade' }, at(0.9, { count: true })), mid('🙂', 21, 45, 11, { animation: 'none' }), plate(50, 51, 122, 36, '#ffffff', { animation: 'none', shadow: soft }, {}, { round: 18 })] },
  search: { name: 'Search', group: 'Chat', length: 4.5, detail: 'Somebody types what they look for', parts: [
    left('how to edit a video', 24, 50, 8.5, { ...dark, animation: 'typeCursor' }, at(0.4)), mid('🔍', 18.5, 50, 9, { animation: 'none' }), plate(50, 50, 130, 20, '#ffffff', { animation: 'openMiddle', exit: 'openMiddle', shadow: soft }, {}, { round: 100 })] },
  call: { name: 'Phone call', group: 'Chat', length: 5, detail: 'Somebody calls, with two buttons', parts: [
    mid('Mum', 50, 33, 13, { ...flat, animation: 'none' }), mid('is calling ...', 50, 46, 6, { ...flat, animation: 'none', loop: { kind: 'lightLetters', duration: 1.6 } }), mid('📞', 60, 67, 9, { animation: 'none', loop: { kind: 'tremble', duration: 0.5 } }), mid('✖', 40, 67, 9, { ...flat, animation: 'none' }), disc(60, 67, 18, '#12b76a', { animation: 'none' }), disc(40, 67, 18, '#e0213a', { animation: 'none' }), plate(50, 50, 84, 66, '#1f2430', { animation: 'none', opacity: 0.92, shadow: soft }, {}, { round: 18 })] },
  // Follow and share
  subscribe: { name: 'Subscribe button', group: 'Social', length: 4, detail: 'A red button, a click and a bell', parts: [
    shape('click', 60, 85, { wide: 24, line: '#ffffff', pace: 1 }, {}, at(0.7)), mid('SUBSCRIBE', 46, 80, 9.5, { ...on('round', '#e0213a', '#ffffff'), animation: 'slide', exit: 'slide' }), mid('🔔', 72, 80, 12, { animation: 'pop', loop: { kind: 'pendulum', duration: 0.8 } }, at(1))] },
  followCard: { name: 'Follow card', group: 'Social', length: 4.5, detail: 'Your picture, your name and a button', parts: [
    mid('😎', 50, 31, 15, { animation: 'none' }), mid('Your Name', 50, 51, 8.5, { ...dark, animation: 'none' }), mid('Follow', 50, 69, 7, { ...on('pill', '#0a84ff', '#ffffff'), animation: 'none', loop: { kind: 'heartbeat', duration: 1.3 } }), disc(50, 31, 24, '#ffd84d', { animation: 'none' }), plate(50, 49, 66, 68, '#ffffff', { animation: 'none', shadow: soft }, {}, { round: 14 })] },
  linkBelow: { name: 'Link below', group: 'Social', length: 3.5, detail: 'Shows where the link is', parts: [
    mid('The link is below', 50, 62, 12, { ...on('round', '#6a5cff', '#ffffff'), animation: 'rise' }), mid('⬇', 50, 83, 14, { ...flat, shadow: soft, animation: 'down', loop: { kind: 'ball', duration: 0.9 } }, at(0.4))] },
  saveIt: { name: 'Save this video', group: 'Social', length: 3.5, detail: 'A note that asks people to keep it', parts: [
    mid('📌', 50, 21, 13, { animation: 'drop' }, at(0.35)), mid('Save this\nfor later', 50, 50, 15, { ...on('stickyNote', '#fff27a'), font: captionStyles.hand.font, angle: -4, animation: 'unroll' })] },
  sendIt: { name: 'Send it to a friend', group: 'Social', length: 3.5, detail: 'A question with a paper plane', parts: [
    mid('Who needs to see this?', 50, 40, 9.5, { ...on('speechMiddle', '#ffffff'), animation: 'grow' }), mid('Send it now', 50, 66, 9, { style: 'floating', animation: 'slotUp' }, at(0.6)), shape('arrow', 75, 70, { from: { x: -14, y: 10 }, to: { x: 16, y: -12 }, bend: 40, line: '#ffd84d', width: 2 }, { animation: 'none', shadow: soft }, at(1))] },
  liveNow: { name: 'I am live', group: 'Social', length: 4, detail: 'Tells people that you are live now', parts: [
    mid('LIVE', 50, 38, 17, { style: 'onAir', animation: 'stamp', loop: { kind: 'pulse', duration: 1.2 } }), mid('Come and say hello', 50, 69, 9, { style: 'floating', animation: 'slotWords' }, at(0.5))] },
  // Products
  pointer: { name: 'Feature with a line', group: 'Product', length: 4.5, detail: 'A dot, a line and what it is', parts: [
    left('Soft fabric', 62, 27, 9, { ...flat, shadow: soft, animation: 'slotUp' }, at(0.8)), left('stays warm all day', 62, 36, 5.5, { ...flat, shadow: soft }, at(1.1)), shape('line', 49, 45, { from: { x: -20, y: 14 }, to: { x: 20, y: -14 }, line: '#ffffff', width: 0.7, draw: { in: 0.5, out: 0.3 } }, { animation: 'none' }, at(0.35)), disc(37.7, 59, 4.5, '#ffffff', { animation: 'pop' }), shape('click', 37.7, 59, { wide: 16, line: '#ffffff', width: 0.7, pace: 1.3 })] },
  fourFeatures: { name: 'Four features', group: 'Product', length: 5.5, detail: 'Four reasons, each with a small picture', parts: [['⚡', 'Fast', 27, 32], ['🔋', 'All day', 73, 32], ['💧', 'Waterproof', 27, 70], ['🎁', 'Free gift', 73, 70]].flatMap(([sign, line, x, y], index) => [
    mid(sign, x, y - 5, 15, { animation: 'drop' }, at(index * 0.5)), mid(line, x, y + 11, 8, { ...flat, shadow: soft, animation: 'slotUp' }, at(0.25 + index * 0.5))]) },
  brandNew: { name: 'New product', group: 'Product', length: 4, detail: 'A seal, the name and one line', parts: [
    mid('NEW', 21, 23, 11, { ...on('sealed', '#ff3b5c', '#ffffff'), angle: -12, animation: 'stamp' }, at(0.6)), mid('The Bottle', 50, 49, 22, { style: 'elegant', animation: 'slotLetters' }), mid('keeps cold for 24 hours', 50, 69, 7, { ...flat, shadow: soft }, at(0.8))] },
  lookHere: { name: 'Look here', group: 'Product', length: 4, detail: 'Everything but one place gets darker', parts: [
    mid('Look at this', 50, 84, 10, { ...on('pill', '#ffd84d'), animation: 'rise' }, at(0.5)), shape('spotlight', 50, 44, { wide: 54, high: 54, dim: 72 }, { animation: 'fade' })] },
  shortcut: { name: 'Keys', group: 'Product', length: 3.5, detail: 'Two keys to press together', parts: [
    mid('Ctrl', 34, 48, 14, { ...on('button', '#f3f4f6'), animation: 'slotDown' }), mid('+', 52, 48, 13, { ...flat, shadow: soft }, at(0.3)), mid('S', 66, 48, 14, { ...on('button', '#f3f4f6'), animation: 'slotDown' }, at(0.4)), mid('saves your work', 50, 71, 7.5, { ...flat, shadow: soft, animation: 'slotUp' }, at(0.8))] },
  whatsNew: { name: 'What is new', group: 'Product', length: 5.5, detail: 'A window with the new things of an app', parts: [
    mid('Version 2.0', 50, 24, 9, { ...on('twoColors', '#ff4d8d', '#ffffff'), animation: 'grow' }), mid('Dark colors\nFaster export\nNew sounds', 50, 58, 9.5, { ...on('windowBox', '#ffffff'), line: 1.5, animation: 'slotUp' }, at(0.5))] },
  dividedLook: { name: 'Before and after, divided', group: 'Product', length: 4.5, detail: 'A line in the middle and a word on each side', parts: [
    mid('Before', 25, 86, 9, { ...on('pill', '#17131f', '#ffffff'), animation: 'left' }, at(0.4)), mid('After', 75, 86, 9, { ...on('pill', '#58e07b'), animation: 'right' }, at(0.6)), mid('◀ ▶', 50, 50, 6, { ...dark, animation: 'pop' }, at(0.5)), disc(50, 50, 17, '#ffffff', { animation: 'pop' }, at(0.4)), whole('line', 50, 50, (wide, high) => ({ from: { x: 0, y: -high / 2 - 2 }, to: { x: 0, y: high / 2 + 2 }, line: '#ffffff', width: 1.2, draw: { in: 0.6, out: 0.3 } }), { animation: 'none' })] },
  // News
  liveReport: { name: 'Live report', group: 'News', length: 5, detail: 'The sign, the place and the time', parts: [
    left('LIVE', 5, 11, 6.5, { style: 'onAir', animation: 'fade', loop: { kind: 'blink', duration: 1.6 } }), right('20:15', 95, 11, 7, { ...on('square', '#17131f', '#ffffff'), animation: 'slotDown' }, at(0.3)), left('Report from the harbor', 5, 87, 8.5, { style: 'newsStrip', animation: 'wipeRight', exit: 'wipeRight' }, at(0.4))] },
  newspaper: { name: 'Newspaper', group: 'News', length: 5, detail: 'The first page of a paper', parts: [
    mid('The Daily News', 50, 26, 12, { style: 'serif', ...dark, shadow: undefined, animation: 'none' }), rule(50, 35, 118, '#17131f', {}, { width: 0.4, draw: { in: 0, out: 0 } }), mid('EVERYBODY IS TALKING\nABOUT THIS', 50, 55, 8.6, { style: 'serif', ...dark, shadow: undefined, animation: 'slotLines' }, at(0.5)), mid('Monday, 12 May 2026', 50, 77, 5, { style: 'serif', ...dark, shadow: undefined }, at(1)), plate(50, 51, 132, 70, '#f6f1e4', { animation: 'frontLetters', inParts: { time: 0.6 }, shadow: soft }, {}, { round: 0 })] },
  redAlert: { name: 'Alert', group: 'News', length: 4, detail: 'Red light and a warning', parts: [
    mid('⚠️', 50, 25, 20, { animation: 'stamp', loop: { kind: 'heartbeat', duration: 1 } }), mid('IMPORTANT', 50, 52, 18, { style: 'breaking', animation: 'openMiddle' }, at(0.3)), mid('please read this first', 50, 76, 7.5, { ...flat, shadow: soft }, at(0.7))] },
  factCheck: { name: 'Fact check', group: 'News', length: 4.5, detail: 'A sentence and a stamp over it', parts: [
    mid('FALSE', 58, 57, 22, { style: 'stamp', color: '#ff2d3f', angle: -14, animation: 'stamp' }, at(1.6)), mid('“You only use 10%\nof your brain”', 50, 46, 11, { ...on('round', '#ffffff'), animation: 'rise' })] },
  // Food
  recipe: { name: 'Recipe', group: 'Food', length: 4.5, detail: 'The dish, how long it takes and for how many', parts: [
    mid('Lentil soup', 50, 40, 19, { style: 'script', animation: 'uncoverLetters' }), mid('⏱️ 30 min', 34, 67, 7.5, { ...on('pill', '#ffffff'), animation: 'pop' }, at(0.9)), mid('🍽️ 4 people', 66, 67, 7.5, { ...on('pill', '#ffffff'), animation: 'pop' }, at(1.1))] },
  ingredients: { name: 'Ingredients', group: 'Food', length: 6, detail: 'A sheet of a notebook with what you need', parts: [
    mid('You need', 50, 19, 10, { style: 'hand', color: '#ffd84d', animation: 'wave' }), mid('2 cups of rice\n1 onion\n3 tomatoes\na little salt', 50, 57, 9.5, { ...on('notebook', '#ffffff'), font: captionStyles.hand.font, align: 'left', line: 1.4, animation: 'wipeDown', inParts: { time: 2 } }, at(0.4))] },
  cookingStep: { name: 'Cooking step', group: 'Food', length: 5, detail: 'The number, what to do and for how long', parts: [
    left('Fry until golden', 24, 82, 9.5, { ...flat, animation: 'slotUp' }, at(0.3)), right('5 min', 93, 82, 8, { ...flat, color: '#ffd84d', animation: 'fade' }, at(0.6)), mid('2', 13.5, 82, 13, { ...flat, animation: 'pop' }, at(0.15)), disc(13.5, 82, 21, '#ff7a45', { animation: 'pop' }), plate(52, 82, 156, 17, '#17131f', { animation: 'wipeRight', exit: 'wipeRight', opacity: 0.85 }, {}, { round: 100 })] },
  yummy: { name: 'Delicious', group: 'Food', length: 3.5, detail: 'For the first bite', parts: [
    mid('Yummy!', 50, 44, 26, { style: 'plasticine', animation: 'rubber', loop: { kind: 'jellyLoop', duration: 0.9 } }), mid('😋', 76, 26, 20, { animation: 'bounce' }, at(0.5)), mid('100% homemade', 50, 70, 7.5, { ...on('foldedRibbon', '#12b76a', '#ffffff'), animation: 'openMiddle' }, at(0.8))] },
  // Travel
  nextStop: { name: 'Next stop', group: 'Travel', length: 4.5, detail: 'The board of an airport turns to a new city', parts: [
    mid('NEXT STOP', 50, 28, 7, { ...spaced, spacing: 0.4 }), mid('ISTANBUL', 50, 53, 16, { ...on('halves', '#1f2430', '#ffd84d'), spacing: 0.12, animation: 'splitFlap' }, at(0.3)), mid('Gate 12   10:45', 50, 78, 6.5, { ...flat, shadow: soft, animation: 'splitFlap' }, at(0.9))] },
  route: { name: 'Route', group: 'Travel', length: 5, detail: 'A dashed line from one city to another', parts: [
    mid('Cairo', 21, 65, 9, { ...flat, shadow: soft, animation: 'slotUp' }), mid('Rome', 79, 65, 9, { ...flat, shadow: soft, animation: 'slotUp' }, at(1.6)), mid('✈️', 50, 33, 16, { animation: 'left', loop: { kind: 'float', duration: 2.4 } }, at(0.7)), shape('line', 50, 52, { from: { x: -47, y: 0 }, to: { x: 47, y: 0 }, bend: 34, dash: 2, line: '#ffffff', width: 1, draw: { in: 1.6, out: 0.3 } }, { animation: 'none', shadow: soft }, at(0.2)), disc(23, 52, 5, '#ffd84d', { animation: 'pop' }), disc(77, 52, 5, '#ff3b5c', { animation: 'pop' }, at(1.5))] },
  postcard: { name: 'Postcard', group: 'Travel', length: 4.5, detail: 'Greetings, with a white edge around the picture', parts: [
    mid('Greetings from', 50, 34, 14, { style: 'script', animation: 'uncoverLetters' }), mid('THE BEACH', 50, 56, 24, { style: 'sunStripes', animation: 'slotLetters' }, at(0.6)), whole('frame', 50, 50, (wide, high) => ({ wide: wide - 8, high: high - 8, round: 0, line: '#ffffff', width: 4, draw: { in: 0, out: 0 } }))] },
  dayThree: { name: 'Day three', group: 'Travel', length: 4, detail: 'The day and where you are', parts: [
    left('DAY', 8, 66, 7, { ...spaced, spacing: 0.5, animation: 'slotUp' }), left('3', 8, 82, 26, { style: 'twoTone', animation: 'slotUp' }, at(0.15)), left('Up to the\nmountains', 24, 81, 9, { ...flat, align: 'left', shadow: soft, animation: 'slotLines' }, at(0.45))] },
  streetName: { name: 'Street sign', group: 'Travel', length: 4, detail: 'The name of a street on its sign', parts: [
    mid('Market Street', 50, 28, 11, { style: 'streetSign', animation: 'hangingSign', loop: { kind: 'signSwing', duration: 2.6 } }), mid('the best food in town', 50, 54, 7, { style: 'floating', animation: 'slotWords' }, at(0.8))] },
  // Sport
  score: { name: 'Score', group: 'Sport', length: 5, detail: 'Two teams and how it stands', parts: [
    mid('2 : 1', 50, 16, 11, { ...flat, animation: 'splitFlap' }, at(0.3)), mid('LIONS', 28, 16, 8, { ...flat, animation: 'slotLeft' }, at(0.2)), mid('EAGLES', 72, 16, 8, { ...flat, animation: 'slotRight' }, at(0.2)), plate(50, 16, 32, 18, '#17131f', { animation: 'openMiddle' }, {}, { round: 0 }), plate(28, 16, 48, 14, '#e0213a', { animation: 'slotLeft', exit: 'slotLeft' }, at(0.1), { round: 0 }), plate(72, 16, 48, 14, '#0a6cff', { animation: 'slotRight', exit: 'slotRight' }, at(0.1), { round: 0 })] },
  goalShot: { name: 'Goal', group: 'Sport', length: 3.5, detail: 'A loud word, a ball and who did it', parts: [
    mid('⚽', 82, 24, 18, { animation: 'roll', loop: { kind: 'turn', duration: 1.6 } }, at(0.3)), mid('GOAL!', 50, 45, 36, { style: 'sport', animation: 'skid', exit: 'skid', loop: { kind: 'tremble', duration: 0.5 } }), mid("Number 10, minute 88", 50, 73, 8, { ...on('speedLines', '#ffd84d'), animation: 'slotRight' }, at(0.6))] },
  player: { name: 'Player', group: 'Sport', length: 4, detail: 'A huge number with the name over it', parts: [
    mid('PLAYER NAME', 50, 59, 14, { style: 'speed', animation: 'skid' }, at(0.35)), mid('10', 50, 46, 58, { style: 'hollow', animation: 'slotUp', exit: 'slotUp' })] },
  exercise: { name: 'Exercise', group: 'Sport', length: 6, detail: 'What to do, how often, and a bar that runs', parts: [
    left('Squats', 8, 66, 14, { style: 'sport', animation: 'skid' }), left('3 × 12', 8, 85, 8.5, { ...on('slant', '#b6ff3b'), animation: 'wipeRight' }, at(0.3)), plate(50, 97, 178, 3, '#b6ff3b', { animation: 'wipeRight', inParts: { time: 5 }, exit: undefined }, {}, { round: 0 })] },
  // Family
  wedding: { name: 'Wedding', group: 'Family', length: 5.5, detail: 'Two names, a thin line and the date', parts: [
    mid('Sara & Adam', 50, 42, 23, { style: 'invitation', animation: 'uncoverLetters', inParts: { by: 'letter', time: 1.6, overlap: 0.3 } }), rule(50, 58, 60, '#ffe7b0', at(1), { width: 0.4 }), mid('14 . 06 . 2026', 50, 67, 6.5, { style: 'serif', spacing: 0.2, animation: 'fade' }, at(1.5))] },
  birthday: { name: 'Birthday', group: 'Family', length: 5, detail: 'A cake and colored letters', parts: [
    mid('Happy Birthday', 50, 27, 16, { style: 'confetti', animation: 'cascade', loop: { kind: 'waveLetters', duration: 1.6 } }), mid('🎂', 50, 56, 23, { animation: 'bounce' }, at(0.8)), mid('Leila is 7 today', 50, 87, 8, { ...on('foldedRibbon', '#ff5a8a', '#ffffff'), animation: 'openMiddle' }, at(1.2))] },
  baby: { name: 'Baby', group: 'Family', length: 4.5, detail: 'Soft letters for somebody very small', parts: [
    mid('Hello world', 50, 42, 20, { style: 'cloud', animation: 'bubbles', loop: { kind: 'drift', duration: 3 } }), mid('👶', 50, 20, 16, { animation: 'rise' }, at(0.5)), mid('born on 3 March', 50, 65, 7.5, { ...on('cloud', '#ffd6e7'), animation: 'grow' }, at(0.9))] },
  love: { name: 'Love', group: 'Family', length: 4, detail: 'A beating heart and a few words', parts: [
    mid('❤️', 50, 34, 28, { animation: 'grow', loop: { kind: 'heartbeat', duration: 1.1 } }), mid('You and me', 50, 65, 18, { style: 'love', animation: 'slotLetters' }, at(0.4))] },
  graduation: { name: 'Graduation', group: 'Family', length: 4.5, detail: 'For somebody who made it', parts: [
    mid('🎓', 50, 27, 22, { animation: 'drop' }), mid('We did it!', 50, 53, 22, { style: 'gold', animation: 'popcorn' }, at(0.4)), mid('Class of 2026', 50, 75, 8, { ...on('foldedRibbon', '#0a4fa3', '#ffffff'), animation: 'openMiddle' }, at(1))] },
  // Ramadan and Eid
  ramadan: { name: 'Ramadan Kareem', group: 'Ramadan and Eid', length: 5, detail: 'Gold Arabic letters with a moon', parts: [
    mid('رمضان كريم', 50, 49, 24, { style: 'goldLine', animation: 'lightPass' }, at(0.3)), mid('🌙', 50, 21, 18, { animation: 'rise', loop: { kind: 'float', duration: 3 } }), mid('RAMADAN KAREEM', 50, 72, 6, { ...spaced, spacing: 0.4, color: '#ffe7b0', animation: 'closing' }, at(1))] },
  eidMubarak: { name: 'Eid Mubarak', group: 'Ramadan and Eid', length: 5, detail: 'Good wishes for the feast, with lights', parts: [
    mid('عيد مبارك', 50, 46, 28, { style: 'eid', animation: 'cascade' }), mid('كل عام وأنتم بخير', 50, 71, 9, { style: 'naskh', animation: 'slotWords' }, at(0.8)), mid('✨', 20, 30, 15, { animation: 'grow', loop: { kind: 'blink', duration: 1.8 } }, at(0.5)), mid('✨', 80, 30, 15, { animation: 'grow', loop: { kind: 'blink', duration: 1.4 } }, at(0.7))] },
  iftar: { name: 'Time of iftar', group: 'Ramadan and Eid', length: 4.5, detail: 'The hour when the fast ends', parts: [
    mid('موعد الإفطار', 50, 19, 13, { style: 'kufi', animation: 'slotUp' }), mid('6:12', 50, 53, 21, { ...on('glowBox', '#ffd36b', '#ffffff'), animation: 'splitFlap' }, at(0.5)), mid('بتوقيت القاهرة', 50, 86, 6.5, { ...flat, color: '#ffe7b0', shadow: soft }, at(1))] },
  ramadanDay: { name: 'Day of Ramadan', group: 'Ramadan and Eid', length: 4, detail: 'The number of the day in Arabic', parts: [
    mid('اليوم', 50, 11, 9, { ...flat, shadow: soft, animation: 'slotUp' }), mid('١٢', 50, 47, 19, { ...on('sealed', '#0f7a4f', '#ffe7b0'), animation: 'stamp' }, at(0.25)), mid('من رمضان', 50, 85, 11, { style: 'kufi', animation: 'slotUp' }, at(0.6))] },
  friday: { name: 'Blessed Friday', group: 'Ramadan and Eid', length: 4.5, detail: 'Friday wishes on old paper', parts: [
    mid('جمعة مباركة', 50, 46, 19, { style: 'manuscript', animation: 'openMiddle' }), mid('لا تنسونا من صالح دعائكم', 50, 72, 7.5, { style: 'naskh', animation: 'slotWords' }, at(0.8))] },
  reminder: { name: 'Reminder in Arabic', group: 'Ramadan and Eid', length: 5.5, detail: 'A heading and room for your own words', parts: [
    mid('تذكير', 50, 27, 11, { ...on('ribbon', '#0f7a4f', '#ffffff'), animation: 'openMiddle' }), mid('اكتب هنا الكلمات\nالتي تريد أن يقرأها الناس', 50, 55, 11.5, { style: 'naskh', line: 1.6, animation: 'slotLines' }, at(0.5)), rule(50, 77, 44, '#ffd36b', at(1.2), { width: 0.5 })] },
  // Endings
  watchNext: { name: 'Two videos to watch', group: 'Endings', length: 8, detail: 'Room for two videos and a round picture', parts: [
    mid('Watch next', 50, 14, 11, { style: 'floating', animation: 'slotWords' }), ...[27, 73].map((x, index) => shape('frame', x, 49, { wide: 70, high: 40, round: 8, line: '#ffffff', width: 1.1, draw: { in: 0.8, out: 0.3 } }, { animation: 'none' }, at(0.3 + index * 0.25))), shape('ellipse', 50, 85, { wide: 22, high: 22, fill: null, line: '#ff3b5c', width: 1.4, draw: { in: 0.7, out: 0.3 } }, { animation: 'none' }, at(0.8))] },
  credits: { name: 'Credits', group: 'Endings', length: 6, detail: 'Who did what, as at the end of a film', parts: [['Written by', 'First Name'], ['Camera', 'Second Name'], ['Music', 'Third Name']].flatMap(([job, name], index) => [
    right(job, 48, 30 + index * 20, 6.5, { ...flat, color: '#d1d5db', shadow: soft, animation: 'fade' }, at(index * 0.7)), left(name, 52, 30 + index * 20, 8, { ...flat, shadow: soft, animation: 'slotUp' }, at(0.15 + index * 0.7))]) },
  theEnd: { name: 'The end', group: 'Endings', length: 5, detail: 'As in a film from long ago', parts: [
    mid('The End', 50, 48, 28, { style: 'script', animation: 'uncoverLetters', inParts: { by: 'letter', time: 1.4, overlap: 0.3 }, exit: 'iris' }), rule(50, 68, 50, '#ffffff', at(1.2), { width: 0.5 })] },
  partTwo: { name: 'Part two tomorrow', group: 'Endings', length: 4, detail: 'Makes people come back', parts: [
    mid('TOMORROW', 50, 68, 10, { ...on('square', '#ffe14d'), spacing: 0.15, animation: 'barRight' }, at(0.6)), mid('Part 2', 50, 40, 26, { style: 'longShadow', animation: 'slotLetters' })] },
  website: { name: 'Name and website', group: 'Endings', length: 5, detail: 'Your name, a line and where to find you', parts: [
    mid('YOUR NAME', 50, 41, 18, { ...flat, spacing: 0.1, shadow: soft, animation: 'closing' }), rule(50, 54, 80, '#ffd84d', at(0.4), { draw: { in: 0.6, out: 0.3 } }), mid('www.yourname.com', 50, 66, 8, { ...on('cutCorners', '#ffd84d'), animation: 'slotDown' }, at(0.8))] }
};
