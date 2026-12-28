// What a talk can do without: pauses, filler words and earlier tries of a sentence. Each comes as a piece of time that can be cut
// without touching the words beside it. The AI reads this list, the Speech tab shows people the same finds.
const { joined, pausesIn } = require('../renderer/cuts.js');
const { evaluate } = require('../renderer/project-model.js');
const { speechOnTimeline } = require('../renderer/sound-mix.js');
const { fillersIn, loudnessOf, pieceAround, repeatsIn, talkers, textOf } = require('../renderer/transcript.js');

const round = (value) => Number(value.toFixed(2));
// A longer silence is often a scene, and not a pause.
const longestPause = 4;

function spareTime(project, assets, words, { runs, peaksOf, least = 0.7, keep = 0.35 }) {
  const { entries, duration } = evaluate(project);
  const talking = talkers(entries, assets);
  const regions = joined(talking, 0.05);
  const loud = loudnessOf(talking, peaksOf);
  const piece = ({ start, end }) => [round(start), round(end)];
  const said = ({ first, last }) => ({ text: textOf(words, first, last), piece: piece(pieceAround(words, first, last, { loud, regions, duration, keep })) });
  const pauses = pausesIn(joined(speechOnTimeline(talking, runs), 0.001), regions, { least, keep });
  const fillers = fillersIn(words);
  const lists = { pauses: pauses.filter(({ quiet }) => quiet <= longestPause).map(piece), long_silences: pauses.filter(({ quiet }) => quiet > longestPause).map(piece),
    filler_words: fillers.filter(({ sure }) => sure).map(said), maybe_empty_words: fillers.filter(({ sure }) => !sure).map(said), earlier_tries: repeatsIn(words).map(said) };
  return Object.fromEntries(Object.entries(lists).filter(([, list]) => list.length));
}

module.exports = { spareTime };
