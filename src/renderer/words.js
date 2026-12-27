// Words as people mean them: the same word in another spelling, and the ones that carry the meaning.

// Without marks, capital letters and the different ways to write the same Arabic letter.
export function plainWord(text) {
  return text.toLowerCase().normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/’/g, '\'').replace(/[^\p{L}\p{N}']+/gu, '');
}

// The words of a text, without the marks around them.
export function placesOf(text) {
  return [...text.matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
    const [before, after] = [/^[^\p{L}\p{N}]*/u.exec(word)[0].length, /[^\p{L}\p{N}]*$/u.exec(word)[0].length];
    return before < word.length ? [{ from: index + before, to: index + word.length - after }] : [];
  });
}
// The same words sharing the time from `start` to `end`, longer ones more of it.
export function shareTime(places, start, end) {
  const letters = places.reduce((sum, { from, to }) => sum + to - from + 1, 0);
  let at = start;
  return places.map((place) => {
    const next = at + (end - start) * (place.to - place.from + 1) / letters;
    const word = { ...place, start: Math.round(at * 1e6) / 1e6, end: Math.round(next * 1e6) / 1e6 };
    at = next;
    return word;
  });
}

// Arabic writes "and", "the" or "for" onto the word, and a plural is still the same word.
const prefix = /^(?:[وف]?(?:[بلك]?ال|لل|[بلك])|[وف])$/u;
const isWord = (word, key) => word === key || word === `${key}s` || key.length > 2 && word.endsWith(key) && prefix.test(word.slice(0, -key.length));

// A list as somebody typed it, with every word once.
export function cleanKeyWords(list) {
  if (!Array.isArray(list)) return [];
  const words = new Map();
  for (const word of list.flatMap((entry) => typeof entry === 'string' ? entry.split(/[\s,،;؛]+/u) : [])) {
    const plain = plainWord(word);
    if (plain && !words.has(plain)) words.set(plain, word.slice(0, 40));
  }
  return [...words.values()].slice(0, 60);
}

// Where the key words stand in a text.
export function keyRanges(text, keywords) {
  if (!keywords?.length) return [];
  const keys = keywords.map(plainWord);
  return [...text.matchAll(/\S+/g)].filter(([word]) => { const plain = plainWord(word); return plain && keys.some((key) => isWord(plain, key)); })
    .map((match) => ({ from: match.index, to: match.index + match[0].length }));
}

const small = new Set(`the a an and or but if so to of in on at by for with from as is are was were be been being am do does did done have has had having i you he she it we they me him her us them my your his its our their this that these
  those there here what which who whom when where why how not no yes just very really can could will would shall should may might must about into over under out up down off then than too also like get got go goes going went make makes made
  thing things way let lets because while after before again more most some any all each every other one two well okay ok now know think want say said see come came take took look need much many little lot bit kind even still
  i'm it's don't that's you're we're they're can't won't didn't doesn't isn't let's i've you've we've i'll you'll we'll there's what's wasn't aren't today really actually basically maybe
  der die das den dem des ein eine einen einem einer eines und oder aber wenn weil dass ob als wie zu im am in an auf mit von vom bei nach vor für über unter aus um durch gegen ohne bis ist sind war waren bin bist sein wird werden wurde
  hat haben habe hast hatte kann können muss müssen soll sollen will wollen darf mag ich du er sie es wir ihr mich mir dich dir uns euch ihm ihn ihnen mein dein unser euer kein keine nicht nur auch noch schon sehr mal so da hier dort
  dann denn doch ja nein was wer wo wann warum diese dieser dieses jetzt immer mehr viel viele alle alles man etwas nichts machen macht gemacht geht gehen gibt halt eben also ganz heute einfach
  في من على الى إلى عن مع هذا هذه ذلك تلك هو هي هم انا أنا انت أنت نحن احنا إحنا انتم هنا هناك ما لا لم لن ان أن إن كان كانت يكون قد كل بعض اي أي او أو ثم حتى اذا إذا لو بس يعني كده كدا دي ده دا دول اللي الي التي الذي الذين عشان علشان
  لان لأن لازم ممكن ايه إيه ازاي ليه فين امتى مين مش فيه فيها ليها ليه له لها لهم بتاع بتاعة عندي عندك عنده معايا معاك تاني كمان برضه برضو طب طيب خلاص بقى بقي يلا اه آه ايوه أيوه لكن ولكن بعد قبل زي جدا اوي قوي حاجة حاجات شوية النهاردة دلوقتي
  الناس واحد اول واحدة نفس غير عليه عليها عليك منه منها بيه بيها كنت كنا هيكون هنا`.split(/\s+/).map(plainWord));
const strong = new Set(`free never always best worst first last only secret mistake mistakes money love hate stop important biggest easy fast fastest cheap expensive new now danger dangerous perfect win lose failed success truth wrong
  kostenlos nie immer beste besten schlimmste erste letzte geheimnis geheim fehler geld liebe stopp wichtig wichtigste größte einfachste schnell günstig teuer neu gefährlich perfekt gewinnen verlieren wahrheit falsch
  مجاني مجانا ابدا دايما افضل احسن اسوا اهم سر اسرار غلط غلطة اخطاء فلوس حب وقف مهم اكبر سهل اسرع سريع رخيص غالي جديد خطر خطير نجاح فشل الحقيقة`.split(/\s+/).map(plainWord));

// The words of a text that deserve to stand out: numbers, strong words and names of the subject. At most about one for every two captions.
export function findKeyWords(texts, most = 12) {
  const seen = new Map();
  texts.forEach((text, place) => {
    const shouted = text === text.toUpperCase() && text !== text.toLowerCase();
    for (const [index, raw] of (text.match(/\S+/gu) ?? []).entries()) {
      const plain = plainWord(raw);
      const number = /\d/.test(raw);
      if (!plain || small.has(plain) || !number && [...plain].length < 4 && !strong.has(plain)) continue;
      const word = seen.get(plain) ?? { text: raw.replace(/^[^\p{L}\p{N}$€£]+|[^\p{L}\p{N}%$€£]+$/gu, ''), score: 0, count: 0, place };
      word.count++;
      word.score = Math.max(word.score, (number ? 4.5 : 0) + (strong.has(plain) ? 3 : 0) + (!shouted && /^\p{Lu}{2,}/u.test(raw) ? 2 : 0) + (index && /^\p{Lu}/u.test(raw) ? 0.7 : 0) + Math.min(1.2, [...plain].length / 9));
      seen.set(plain, word);
    }
  });
  // A word that comes back is what the video is about. One that is in every second line would light up all the time.
  return [...seen.values()].filter(({ count }) => count <= Math.max(3, texts.length / 3))
    .map((word) => ({ ...word, score: word.score + Math.min(1.5, (word.count - 1) * 0.5) })).filter(({ score }) => score >= 1.2)
    .sort((a, b) => b.score - a.score || a.place - b.place).slice(0, Math.max(1, Math.min(most, Math.ceil(texts.length / 2))))
    .sort((a, b) => a.place - b.place).map(({ text }) => text);
}
