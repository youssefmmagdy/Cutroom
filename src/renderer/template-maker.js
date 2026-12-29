// Builds the video templates of template-library.js. Such a template is a row of shots. A shot shows one picture that moves, several
// pictures in a layout over a soft copy of the first one, or a soft picture behind a text.
import { boxesOf, intoBox, layouts, putAbove } from './layouts.js';
import { addTrack, clipLength, mainTrackId, placePicture, presetCurve, roomFor, roundTime, sequence, speedCurves, transitionLimit, withClips } from './project-model.js';

const newId = () => globalThis.crypto.randomUUID();
const most = 60;
// How a picture moves during a shot: [zoom, right, down, degrees] at its start and at its end, as parts of the canvas. Each stays
// inside of the picture, so no edge comes into view.
const ways = Object.freeze({
  in: [[1], [1.14]], out: [[1.14], [1]], push: [[1], [1.3]], back: [[1.3], [1.04]],
  left: [[1.2, 0.085], [1.2, -0.085]], right: [[1.2, -0.085], [1.2, 0.085]], up: [[1.16, 0, 0.065], [1.16, 0, -0.065]], down: [[1.16, 0, -0.065], [1.16, 0, 0.065]],
  climb: [[1.24, 0.06, 0.08], [1.1, -0.02, -0.03]], turn: [[1.2, 0, 0, -2.4], [1.13, 0, 0, 1.2]], sway: [[1.22, 0.05, 0, 2], [1.22, -0.05, 0, -2]]
});

const useOf = ({ layout }) => layout ? layouts[Array.isArray(layout) ? layout[0] : layout].count : 1;
const fresh = (shot) => shot.again ? 0 : useOf(shot);
const usesOf = (shots) => shots.reduce((sum, shot) => sum + fresh(shot), 0);

// The opening, the middle as often as the media needs, and the ending.
function planOf({ start = [], loop, end = [], least = 0, whole }, count) {
  const middle = [];
  const rest = () => count - usesOf(start) - usesOf(end) - usesOf(middle);
  const full = () => usesOf([...start, ...middle, ...end]) >= most - 9;
  for (let turn = 0; !full(); turn++) {
    const done = rest() <= 0 && start.length + middle.length + end.length >= least;
    if (done && (!whole || turn % loop.length === 0)) break;
    middle.push(loop[turn % loop.length]);
  }
  return [...start, ...middle, ...end];
}

// The text templates that a template uses, for the drawings that have to be loaded first.
export const textsOf = ({ start = [], loop = [], end = [], open, close }) => [...new Set([open, close, ...[...start, ...loop, ...end].flatMap(({ say }) => say ?? []).map(({ use }) => use)].filter(Boolean))];

// The words of a template, moved up or down so that faces stay free, with its own texts and numbers.
function wordsFor({ use, lines, y, words, length, keep }, { textTemplates, text }, numbers, small, tall) {
  const filled = (value) => value.replaceAll('{n}', numbers.n).replaceAll('{left}', numbers.left);
  if (lines) {
    const parts = lines.map(([said, row, size, ...rest]) => {
      const written = filled(Array.isArray(said) ? said[(numbers.n - 1) % said.length] : said);
      // Short lines are larger in an upright picture, as they are read on a phone.
      const larger = tall ? Math.min(1.35, Math.max(1, 3100 / (written.length * size))) : 1;
      return { ...text(written, row, Math.round(size * (keep ? small : larger)), ...rest), ...(keep && { fill: true }) };
    });
    return { length: length ?? 3, parts };
  }
  const template = textTemplates[use];
  const heights = template.parts.filter(({ fill }) => !fill).map((part) => part.y ?? part.look.layout.y);
  const [high, low] = [Math.min(...heights), Math.max(...heights)];
  // Wide and square pictures have little room below a face: there the text gets smaller and stands at the bottom.
  const less = y === undefined || tall ? 1 : 0.68;
  const by = y === undefined ? 0 : tall ? Math.max(9 - high, Math.min(90 - low, y - (high + low) / 2)) : 90 - low;
  const row = (at) => low + (at - low) * less + by;
  const across = (at, alignment) => alignment === 5 ? 50 + (at - 50) * less : at;
  const own = [...(Array.isArray(words?.[0]) ? words[(numbers.n - 1) % words.length] : words ?? [])];
  const parts = template.parts.map((part) => {
    const said = part.text && own.length ? own.shift() : undefined;
    const next = { ...part, ...(said != null && { text: filled(said) }) };
    if (part.fill || y === undefined) return next;
    return part.y !== undefined ? { ...next, x: across(part.x, 5), y: row(part.y), scale: part.scale * less } : { ...next, look: { ...part.look, layout: { ...part.look.layout, x: across(part.look.layout.x, part.look.layout.alignment), y: row(part.look.layout.y), scale: part.look.layout.scale * less } } };
  });
  return { length: length ?? template.length, parts };
}

// `help` holds what templates.js shares: put, text, addTextTemplate and textTemplates.
export function makeVideo(project, template, { media, assets, shapeAsset, beat, canvas, before, help }) {
  const [width, height] = canvas;
  const known = new Map([...assets, ...media.map((asset) => [asset.id, asset])]);
  const plan = planOf(template, media.length);
  const tall = height > width * 1.1;
  const uses = new Map();
  let taken = 0;
  const shots = plan.map((shot) => {
    const layout = Array.isArray(shot.layout) ? shot.layout[tall ? 1 : 0] : shot.layout;
    const count = useOf(shot);
    const first = shot.again ? Math.max(0, taken - shot.again) : taken;
    if (!shot.again) taken += count;
    const pictures = Array.from({ length: count }, (_, index) => {
      const asset = media[(first + (shot.again ? index % shot.again : index)) % media.length];
      const turn = uses.get(asset) ?? 0;
      uses.set(asset, turn + 1);
      return { asset, turn };
    });
    const say = Array.isArray(shot.say) ? shot.say[tall ? 1 : 0] : shot.say;
    return { ...shot, say, layout, pictures, length: shot.beats * beat };
  });

  // A part of the media that has not been shown yet, as long as `length` seconds on the timeline.
  function piece({ asset, turn }, length, curve) {
    const base = { id: newId(), assetId: asset.id, ...(asset.moving && { moving: {} }), volume: 1, muted: Boolean(asset.hasAudio) };
    if (asset.kind === 'image') return { ...base, in: 0, out: roundTime(length) };
    const points = curve && speedCurves[curve].points;
    if (points) {
      const ramped = (from, span) => { const clip = { ...base, in: roundTime(from), out: roundTime(from + span) }; return { ...clip, curve: presetCurve(clip, points) }; };
      const span = length / clipLength(ramped(0, 1));
      if (span <= asset.duration) return ramped((asset.duration - span) * (turn + 0.5) / uses.get(asset), span);
    }
    const speed = asset.duration < length ? Math.max(0.5, Math.floor(asset.duration / length * 1000) / 1000) : 1;
    const span = Math.min(length * speed, asset.duration);
    const from = roundTime((asset.duration - span) * (turn + 0.5) / uses.get(asset));
    return { ...base, in: from, out: roundTime(from + span), ...(speed !== 1 && { speed }) };
  }

  function moving(clip, asset, move) {
    const transform = placePicture('full', asset, width, height);
    if (['left', 'right', 'top', 'bottom'].some((edge) => transform[edge])) transform.scale = roundTime(transform.scale * 1.006);
    if (!ways[move]) return { ...clip, transform };
    const [from, to] = ways[move].map(([zoom, x = 0, y = 0, angle = 0]) => ({ scale: roundTime(transform.scale * zoom), x: roundTime(transform.x + x), y: roundTime(transform.y + y), angle }));
    const keys = Object.fromEntries(Object.keys(from).filter((name) => from[name] !== to[name]).map((name) => [name, [{ time: clip.in, value: from[name] }, { time: clip.out, value: to[name] }]]));
    return { ...clip, transform: { ...transform, ...from }, keys };
  }

  const soft = ({ layout, soft }) => Boolean(layout || soft);
  const main = project.tracks.find(({ id }) => id === mainTrackId);
  const clips = shots.map((shot) => {
    const [first] = shot.pictures;
    const clip = moving(piece(first, shot.length, shot.curve), first.asset, soft(shot) ? 'in' : shot.move ?? 'in');
    // Behind other pictures or a text it is darker.
    return soft(shot) ? { ...clip, color: { brightness: shot.layout ? 0.85 : 0.68 } } : clip;
  });
  let next = withClips(project, mainTrackId, [...main.clips, ...clips]);
  next = { ...next, items: [...new Set([...project.items, ...media.map(({ id }) => id)])] };
  const entries = sequence([...main.clips, ...clips]).slice(main.clips.length);
  const cuts = entries.slice(1).flatMap((right, index) => {
    const kind = shots[index + 1].cut ?? (template.cuts.length ? template.cuts[index % template.cuts.length] : undefined);
    if (!kind) return [];
    const duration = Math.min(shots[index + 1].cutLength ?? template.cut ?? 0.4, transitionLimit(entries[index], right, kind, known));
    return duration >= 0.08 ? [{ from: entries[index].clip.id, to: right.clip.id, kind, duration, sound: true }] : [];
  });
  if (cuts.length) next.transitions = [...(project.transitions ?? []), ...cuts];
  const room = (index) => (cuts.find(({ to }) => to === entries[index]?.clip.id)?.duration ?? 0) / 2;

  const end = entries.at(-1).end;
  const layer = (kind, [preset, intensity], from, until) => { ({ next } = help.put(next, kind, { id: newId(), start: roundTime(from), in: 0, out: roundTime(until - from), preset, intensity })); };

  // The soft copy lies on the main row, and the row directly above it blurs it. Pictures of a layout lie over both.
  function blurred(from, until, strength) {
    const clip = { id: newId(), start: roundTime(from), in: 0, out: roundTime(until - from), preset: 'blur', intensity: strength };
    const at = next.tracks.findIndex(({ id }) => id === mainTrackId);
    let track = next.tracks[at - 1];
    if (track?.kind !== 'effect' || track.locked || track.hidden || !roomFor(track.clips, clip)) ({ next, track } = addTrack(next, 'effect', at));
    next = withClips(next, track.id, [...track.clips, clip]);
    return track.id;
  }

  const numbered = shots.filter(({ say }) => say?.counts).length;
  let number = 0;
  shots.forEach((shot, index) => {
    const { start, end: until } = entries[index];
    const [lead, tail] = [room(index), room(index + 1)];
    if (soft(shot)) {
      let below = blurred(start, until, shot.layout ? 1 : 0.7);
      if (shot.layout) boxesOf(shot.layout, width, height, { gap: shot.gap ?? 0.25, round: shot.round ?? 0 }).forEach((box, place) => {
        // Each picture stays for at least half of the shot, however many there are.
        const step = Math.min(shot.step ?? 0.12, (until - start) / 2 / shot.pictures.length);
        const from = start + lead * 0.6 + place * step;
        const picture = shot.pictures[place];
        const clip = { ...piece(picture, until - tail * 0.6 - from), start: roundTime(from), motionIn: { kind: [shot.enter ?? 'pop'].flat()[place % [shot.enter ?? 'pop'].flat().length], duration: 0.4 }, motionOut: { kind: shot.leave ?? 'fade', duration: 0.2 } };
        ({ next, track: below } = putAbove(next, below, intoBox(clip, picture.asset, box, width, height)));
      });
    }
    if (shot.effect) layer('effect', shot.effect, start, until);
    if (shot.say) {
      if (shot.say.counts) number++;
      const words = wordsFor(shot.say, help, { n: Math.max(1, number), left: numbered - number + 1 }, Math.min(1, Math.max(0.6, width / height / 1.6)), tall);
      const from = start + (shot.say.at ?? lead * 0.5);
      const length = Math.max(0.5, Math.min(shot.say.stay ? words.length : Infinity, until - tail * 0.5 - from));
      ({ project: next } = help.addTextTemplate(next, words, from, shapeAsset, known, length));
    }
  });
  if (template.filter) layer('filter', template.filter, before, end);
  if (template.effect) layer('effect', template.effect, before, end);
  return { project: next, start: before, end, ids: clips.map(({ id }) => id), length: clipLength(clips[0]) };
}
