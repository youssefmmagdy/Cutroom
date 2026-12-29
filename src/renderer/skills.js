// Ready requests for the AI. Each one asks for a finished piece of work in the way that good editors do it.
// They fill the message box in Cutroom, and the Claude app offers the same list. Only those under "Cuts" ask for cuts.
export const skillGroups = { whole: 'The whole video', words: 'Words', cuts: 'Cuts', style: 'In the style of', polish: 'Sound and color', publish: 'Publish' };

export const skills = [
  { id: 'finish', group: 'whole', name: 'Finish my video', detail: 'Captions, a first line, zooms, sounds and one color look',
    text: 'Look at my whole video and finish it: captions from what is said, a strong first line, zooms on the important words, a few sound effects where something happens, and one color look for all shots. Do not cut anything. Tell me your plan in a few lines first.' },
  { id: 'first-seconds', group: 'whole', name: 'Stronger first 3 seconds', detail: 'Shows at once what the video promises',
    text: 'Make the first three seconds stronger. Find out what this video promises and show it at once: a short first line as text, movement in the picture and one sound that fits. Do not cut the footage. Give me three ideas for the line and put the best one in.' },
  { id: 'keep-watching', group: 'whole', name: 'Keep people watching', detail: 'Finds dull stretches and gives them a small change',
    text: 'Go through the video and find every stretch of more than five seconds in which nothing changes. Give each one a small change that fits what is said: a zoom, a text, a sticker or a sound. Leave calm moments calm, and tell me which ones you left and why.' },
  { id: 'check', group: 'whole', name: 'Check everything', detail: 'Repairs what is broken and lists the rest',
    text: 'Check the whole video and repair what you can: black pictures, jumps in loudness, text that is too fast, too small or covered by the buttons of the apps, sample words that were left in, and spelling. Then tell me in a short list what is left for me.' },

  { id: 'word-captions', group: 'words', name: 'Word by word captions', detail: 'Two or three big words, the spoken one in yellow',
    text: 'Write captions from what is said, in the ready look "punch": two or three words at a time, with the spoken word in yellow. Show me the words that you are not sure about.' },
  { id: 'key-words', group: 'words', name: 'Color the key words', detail: 'One word or number that matters in each sentence',
    text: 'Mark the word or number that matters most in each sentence of my captions with a color: one at most in each caption, and none where it does not help.' },
  { id: 'second-language', group: 'words', name: 'Second language', detail: 'A smaller translation below the captions',
    text: 'Give my captions a second language: put the translation into each caption, so that it stands smaller below the first line. Translate the meaning and not each word. Ask me first which language I want.' },
  { id: 'big-title', group: 'words', name: 'Big title behind me', detail: 'Large letters between the person and the background',
    text: 'Put a big title behind the person at the moment where it has the most effect. Suggest three short titles first, and make sure that it can still be read.' },

  { id: 'tighten', group: 'cuts', name: 'Tighten the talk', detail: 'Long pauses, filler words and earlier tries go',
    text: 'Make my talk tighter: cut long pauses, filler words and earlier tries of a sentence, and nothing else. Pauses that have a meaning stay. Show me the list with times first, and cut after my yes.' },
  { id: 'shorts', group: 'cuts', name: 'Shorts from this video', detail: 'The best parts as upright videos of their own',
    text: 'Find the three best parts of this video for shorts of 20 to 60 seconds. Each one has to make sense alone, start with a strong sentence and end on a point. Tell me their times, their first words and why you chose them. After my yes, make them, each with a short first line as text.' },
  { id: 'on-the-beat', group: 'cuts', name: 'Cuts on the beat', detail: 'Moves my cuts onto the music',
    text: 'Move my cuts onto the beat of the music and put a small zoom on the strongest beats. Keep my clips in their order and the video as long as it is. Let a beat pass now and then, so it does not look mechanical.' },

  { id: 'fast-and-big', group: 'style', name: 'Fast and big, like MrBeast', detail: 'What is at stake first, big numbers, no dull second',
    text: 'Edit this in the fast style of big YouTube channels such as MrBeast: say in the first seconds what is at stake, show numbers as large texts that count, change something every two or three seconds, add a whoosh or a hit where it fits, and keep something to wait for until the end. Do not cut my footage and do not invent claims.' },
  { id: 'talking-head', group: 'style', name: 'Talking head, like Alex Hormozi', detail: 'Capital captions, two framings, almost no effects',
    text: 'Edit this in the style that Alex Hormozi made known: captions of two or three words in capital letters with the spoken word in yellow, two framings that take turns at every new thought (100% and about 118%), the main numbers large on the screen, and almost no other effects. Do not cut my footage.' },
  { id: 'on-the-music', group: 'style', name: 'Music first, like Baby Driver', detail: 'Zooms, texts and hits sit on the beat',
    text: 'Let the music lead, as in the film Baby Driver: find the beats, then put zooms, texts and hits on them, the large ones on the strongest beats, and leave some beats empty. Do not move my cuts unless I say so.' },
  { id: 'documentary', group: 'style', name: 'Calm documentary', detail: 'Slow zooms, names and places, room to breathe',
    text: 'Edit this like a calm documentary: slow zooms from 100 to about 106%, names, places and dates as small texts, the sound of the next picture a moment before the picture, a soft transition only where time passes, natural colors, and no shaking or flashes.' },
  { id: 'trailer', group: 'style', name: 'Film trailer', detail: 'Bars, few words, a build-up and silence',
    text: 'Make this feel like a film trailer: cinema bars, one calm color look, short black pictures between the parts, few words in large letters, a sound that builds up to the strongest picture, and a moment of silence before it.' },
  { id: 'tutorial', group: 'style', name: 'Clear tutorial', detail: 'Numbered steps, arrows, close-ups, chapters',
    text: 'Make this a clear tutorial: number the steps on the screen, zoom to the place where something is shown, use an arrow or a circle where people could miss it, and set a named marker at every step so that I get chapters.' },

  { id: 'good-sound', group: 'polish', name: 'Good sound', detail: 'A clear voice, music below it, a few effects',
    text: 'Make the sound good: a clear and even voice, the music lower while somebody speaks, soft starts and ends, and a few effects where something happens on the screen. Tell me what you measured.' },
  { id: 'one-look', group: 'polish', name: 'One color look', detail: 'All shots match, bright and natural',
    text: 'Give all shots one bright, rich and natural look: match the shots to the best one first, then put one filter over everything. Check the skin, and show me a frame before and after.' },

  { id: 'cover', group: 'publish', name: 'Cover image', detail: 'A clear face and a title of up to five words',
    text: 'Make a cover for this video: a frame with a clear face and a title of up to five words that makes people curious without a false promise. Show me three ideas, and save the one that I choose.' },
  { id: 'post-text', group: 'publish', name: 'Title, text and chapters', detail: 'All words for posting it',
    text: 'Write what I need for posting this video, in its own language: five titles of up to 60 letters, a description with chapters, and ten hashtags. Set the chapters as named markers too. Use only what is really in the video.' }
];

const ownKey = 'own-skills';
const mostOwn = 40;
const longest = 4000;

// The requests that somebody saved. They are named by their first words.
export function ownSkills(storage) {
  try {
    const list = JSON.parse(storage.getItem(ownKey));
    return Array.isArray(list) ? list.filter((text) => typeof text === 'string' && text.trim() && text.length <= longest).slice(0, mostOwn) : [];
  } catch { return []; }
}
export function keepSkill(storage, text) {
  const wanted = text.trim().slice(0, longest);
  const list = [wanted, ...ownSkills(storage).filter((other) => other !== wanted)].slice(0, mostOwn);
  storage.setItem(ownKey, JSON.stringify(list));
  return list;
}
export function dropSkill(storage, text) {
  const list = ownSkills(storage).filter((other) => other !== text);
  storage.setItem(ownKey, JSON.stringify(list));
  return list;
}
