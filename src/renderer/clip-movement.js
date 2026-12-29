// More ways for a clip to come in, to leave and to keep moving. project-model.js takes the lists into those of preset-library.js and
// asks the functions here where the clip is. What bends or cuts the picture has a `look`, which clip-looks.js draws.
const { abs, cos, exp, floor, max, min, PI, sin } = Math;
const ease = (value) => { const at = max(0, min(1, value)); return at * at * (3 - 2 * at); };
const part = (at, from, to) => ease((at - from) / (to - from));

// id: [name, group, detail]. The same list serves both ends of a clip: leaving is the same movement backward.
export const moreMotions = {
  elastic: ['Elastic', 'Bouncy', 'Springs past its size and back'],
  jelly: ['Jelly', 'Bouncy', 'Wobbles wide and tall'],
  stamp: ['Stamp', 'Bouncy', 'Falls onto the picture with a hit'],
  slam: ['Slam down', 'Bouncy', 'Drops fast and is squashed'],
  hops: ['Hop in', 'Bouncy', 'Three hops from the side'],
  twoSteps: ['Two steps', 'Bouncy', 'Half size first, then all of it'],
  threeSnaps: ['Three snaps', 'Bouncy', 'Three hard zooms to its place'],
  spiral: ['Spiral', 'Moving', 'Circles in to its place'],
  tumble: ['Tumble', 'Moving', 'Falls in, turning over'],
  leaf: ['Falling leaf', 'Moving', 'Sinks from side to side'],
  balloon: ['Balloon', 'Moving', 'Rises slowly, swaying'],
  thrown: ['Thrown in', 'Moving', 'From the corner, like a photo'],
  peek: ['Peek', 'Moving', 'Looks in from the edge first'],
  coinSpin: ['Coin spin', 'Moving', 'Turns around itself three times'],
  fromLine: ['From a line', 'Moving', 'A thin line that opens'],
  whipIn: ['Whip', 'Moving', 'Rushes in from the side, blurred'],
  rushIn: ['Rush in', 'Moving', 'A blurred zoom that stops hard'],
  spinBlur: ['Spin zoom', 'Moving', 'Turning and blurred'],
  standUp: ['Stand up', 'In space', 'Lies flat and gets up'],
  doorSwing: ['Door', 'In space', 'Swings open on its left side'],
  cubeIn: ['Cube', 'In space', 'The next side of a cube'],
  unfold: ['Unfold', 'In space', 'Opens like a folded letter'],
  pageIn: ['Page', 'In space', 'Laid down like a page'],
  unroll: ['Unroll', 'In space', 'Rolls out like a poster'],
  farAway: ['From far away', 'In space', 'Turns while it flies closer'],
  hanging: ['Hanging sign', 'In space', 'Swings from its top edge'],
  circleOpen: ['Circle', 'Openings', 'A circle opens'],
  starOpen: ['Star', 'Openings', 'A star opens'],
  heartOpen: ['Heart', 'Openings', 'A heart opens'],
  middleOpen: ['Curtain', 'Openings', 'Opens from the middle'],
  softEdge: ['Soft wipe', 'Openings', 'A soft edge passes over'],
  slantEdge: ['Slanted wipe', 'Openings', 'A slanted edge passes over'],
  clockOpen: ['Clock', 'Openings', 'Once around'],
  waveFill: ['Fill up', 'Openings', 'Rises like water'],
  zigzagEdge: ['Zigzag', 'Openings', 'A jagged edge passes over'],
  brushIn: ['Brush', 'Openings', 'Painted in strokes'],
  splashIn: ['Paint splash', 'Openings', 'Drops grow together'],
  pinwheelIn: ['Pinwheel', 'Openings', 'Curved arms grow'],
  blindsIn: ['Blinds', 'Pieces', 'Strips open together'],
  stripesIn: ['Stripes', 'Pieces', 'Slanted stripes grow'],
  slicesIn: ['Slices', 'Pieces', 'Strips slide in from both sides'],
  columnsIn: ['Columns', 'Pieces', 'Columns slide up and down'],
  tilesIn: ['Tiles', 'Pieces', 'Tile after tile pops up'],
  checkerIn: ['Checkerboard', 'Pieces', 'First every second square'],
  honeycombIn: ['Honeycomb', 'Pieces', 'Hexagons from the middle'],
  dotsIn: ['Dots', 'Pieces', 'Growing dots, as in print'],
  puzzleIn: ['Puzzle', 'Pieces', 'Piece by piece'],
  glassIn: ['Crystal', 'Pieces', 'Broken glass comes together'],
  sand: ['Sand', 'Pieces', 'Blown together from grains'],
  swirlIn: ['Swirl', 'Liquid', 'Unwinds into the picture'],
  waveIn: ['Wave', 'Liquid', 'Waves that calm down'],
  dropIn: ['Water drop', 'Liquid', 'A ring runs outward'],
  meltIn: ['Melt', 'Liquid', 'Runs like wax'],
  smearIn: ['Smear', 'Liquid', 'Dragged out from its edge'],
  bottleIn: ['Out of a bottle', 'Liquid', 'Squeezes out of a narrow neck'],
  smokeIn: ['Smoke', 'Liquid', 'Steps out of white smoke'],
  inkIn: ['Ink', 'Liquid', 'Blue ink spreads first'],
  bubblesIn: ['Bubbles', 'Liquid', 'Soap bubbles bring it'],
  flashOn: ['Flash', 'Light', 'White, then the picture'],
  sparksIn: ['Glitter', 'Light', 'Gold sparks along the edge'],
  neonIn: ['Neon line', 'Light', 'A glowing line draws it'],
  scanIn: ['Scanner', 'Light', 'A bright line scans it'],
  burnIn: ['Burning paper', 'Light', 'A glowing edge eats its way'],
  dreamIn: ['Overexposed', 'Light', 'Far too bright, then clear'],
  pixelsIn: ['Pixels', 'Glitch', 'Large squares become fine'],
  glitchIn: ['Glitch', 'Glitch', 'Torn lines find their place'],
  colorsMeet: ['Colors meet', 'Glitch', 'Red, green and blue come together'],
  noiseIn: ['TV noise', 'Glitch', 'Appears out of snow'],
  hologramIn: ['Hologram', 'Glitch', 'Blue lines first'],
  screenOn: ['Screen on', 'Glitch', 'An old TV lights up'],
  runningPixels: ['Falling pixels', 'Glitch', 'Bright pixels run down']
};
export const motionGroups = { fade: 'Moving', grow: 'Moving', shrink: 'Moving', pop: 'Bouncy', left: 'Moving', right: 'Moving', up: 'Moving', down: 'Moving', spin: 'Moving', zoom: 'Moving', blur: 'Moving',
  bounce: 'Bouncy', drop: 'Bouncy', swing: 'Bouncy', flipX: 'Moving', flipY: 'Moving', stretch: 'Moving', roll: 'Moving', rise: 'Moving', flicker: 'Light',
  ...Object.fromEntries(Object.entries(moreMotions).map(([id, [, group]]) => [id, group])) };

const ways = {
  elastic(rest, at) { rest.scale *= max(0, 1 - 2 ** (-9 * at) * cos(at * 19)); },
  jelly(rest, at) { const shake = exp(-4.5 * at) * cos(at * 17); rest.wide *= 1 + 0.5 * shake; rest.tall *= 1 - 0.45 * shake; rest.opacity *= min(1, at * 7); },
  stamp(rest, at) {
    const hit = 0.35;
    rest.scale *= at < hit ? 3.2 - 2.2 * (at / hit) ** 2 : 1 - 0.09 * exp(-(at - hit) * 14) * cos((at - hit) * 40);
    if (at >= hit) rest.y += 0.02 * exp(-(at - hit) * 12) * sin((at - hit) * 70) * (1 - at);
    rest.opacity *= min(1, at / 0.18);
  },
  slam(rest, at) {
    const hit = 0.38;
    if (at < hit) rest.y -= 1.1 * (1 - (at / hit) ** 2);
    const squash = at < hit ? -0.4 * at : exp(-(at - hit) * 9) * cos((at - hit) * 24);
    rest.tall *= 1 - 0.32 * squash;
    rest.wide *= 1 + 0.22 * squash;
    if (at >= hit) rest.y += 0.1 * squash * (1 - at);
  },
  hops(rest, at) { rest.x -= 1.05 * (1 - at); const up = abs(sin(at * 3 * PI)); rest.y -= 0.24 * up * (1 - 0.6 * at); rest.tall *= 1 + (0.2 * up - 0.1) * (1 - at); rest.angle += 0.14 * sin(at * 6 * PI) * (1 - at); },
  twoSteps(rest, at) { rest.scale *= max(0, 0.58 * part(at, 0, 0.24) + 0.1 * sin(part(at, 0.1, 0.36) * PI) + 0.42 * part(at, 0.56, 0.86) + 0.08 * sin(part(at, 0.7, 1) * PI)); },
  threeSnaps(rest, at) { rest.scale *= 2.9 - 0.7 * part(at, 0, 0.1) - 0.6 * part(at, 0.3, 0.42) - 0.6 * part(at, 0.62, 0.74); rest.opacity *= min(1, at * 14); },
  spiral(rest, at) { const away = (1 - at) ** 2; const turn = away * 2.5 * PI; rest.x += 0.62 * away * cos(turn); rest.y += 0.62 * away * sin(turn); rest.angle += turn; rest.scale *= 1 - 0.9 * away; },
  tumble(rest, at) { const away = (1 - at) ** 2; rest.y -= 1.15 * away; rest.x += 0.25 * away; rest.angle += 7 * away; },
  leaf(rest, at) { const away = (1 - at) ** 1.6; rest.y -= 1.1 * away; rest.x += 0.24 * sin(at * 3 * PI) * away; rest.angle += 0.5 * cos(at * 3 * PI) * away; },
  balloon(rest, at) { const away = (1 - at) ** 2; rest.y += 1.05 * away; rest.x += 0.08 * sin(at * 3.5 * PI) * (1 - at); rest.angle += 0.17 * sin(at * 3.5 * PI + 1) * (1 - at); rest.scale *= 1 - 0.35 * away; },
  thrown(rest, at) { const away = (1 - at) ** 3; rest.x += 0.95 * away; rest.y += 0.8 * away; rest.angle += 1.5 * away; rest.scale *= 1 + 1.3 * away; },
  peek(rest, at) { rest.x -= 1.05 - 0.3 * part(at, 0, 0.22) - 0.75 * part(at, 0.52, 1); rest.angle += 0.12 * (part(at, 0.05, 0.3) - part(at, 0.5, 0.85)); },
  coinSpin(rest, at) { const away = (1 - at) ** 2; rest.wide *= cos(away * 6 * PI); rest.scale *= 1 - 0.75 * away; },
  fromLine(rest, at) { rest.wide *= max(0.001, part(at, 0, 0.45)); rest.tall *= 0.012 + 0.988 * part(at, 0.45, 1); }
};

export function moveIn(rest, kind, at) {
  if (ways[kind]) ways[kind](rest, at);
  else if (Object.hasOwn(moreMotions, kind)) (rest.looks ??= []).push({ kind, at });
}

// id: [name, seconds of one round, group, detail, true for what only a picture can do]. The slow camera goes once over the whole clip,
// and farther the shorter its time is.
export const moreLoops = {
  bigShake: ['Hard shake', 0.6, 'Shaking', 'Hits in every direction'],
  handShake: ['Handheld', 4, 'Shaking', 'As if held in the hand'],
  knock: ['Knock knock', 1.4, 'Shaking', 'Two short knocks, then a rest'],
  shiver: ['Shiver', 1.6, 'Shaking', 'Trembles and calms down again'],
  beatZoom: ['Beat zoom', 0.5, 'Swinging', 'Jumps closer on every beat'],
  boat: ['Boat', 3.2, 'Swinging', 'Rocks on slow waves'],
  eight: ['Figure eight', 3, 'Swinging', 'Floats along an eight'],
  around: ['Small circle', 2.4, 'Swinging', 'Moves in a circle'],
  sideways: ['Side to side', 1.8, 'Swinging', 'Glides left and right'],
  jellyLoop: ['Jelly', 0.9, 'Swinging', 'Wide and tall in turn'],
  tick: ['Tick tock', 1, 'Swinging', 'Snaps from side to side'],
  quarters: ['Quarter turns', 4, 'Turning', 'A quarter turn, a rest, and on'],
  dance: ['Dance', 1.2, 'Swinging', 'Sways, bends and hops'],
  jumpSpin: ['Jump and spin', 2, 'Turning', 'Jumps up and turns around'],
  fadeLoop: ['Come and go', 2.5, 'Light', 'Fades out and in'],
  push: ['Slow push in', 5, 'Slow camera', 'Closer over the whole clip', true],
  pull: ['Slow pull out', 5, 'Slow camera', 'Farther over the whole clip', true],
  drift: ['Slow pan', 5, 'Slow camera', 'Along the picture over the whole clip', true],
  climb: ['Slow tilt', 5, 'Slow camera', 'Up the picture over the whole clip', true],
  lean: ['Slow roll', 5, 'Slow camera', 'Leans over during the whole clip', true],
  orbit: ['Slow orbit', 5, 'Slow camera', 'Around the picture over the whole clip', true],
  swaySpace: ['Sway in space', 3, 'In space', 'Turns left and right in depth', true],
  nod: ['Nod', 2.4, 'In space', 'Tips forward and back in depth', true],
  wobbleSpace: ['Floating card', 4, 'In space', 'Tips in every direction in turn', true],
  spinSpace: ['Turning card', 4, 'In space', 'All the way around in depth', true],
  cloth: ['Flag', 1.6, 'Liquid', 'Waves in the wind', true],
  underWater: ['Under water', 3, 'Liquid', 'Soft waves all over', true],
  rubber: ['Rubber', 1.4, 'Liquid', 'The middle swells and shrinks', true],
  shine: ['Shine', 2.4, 'Light', 'A band of light passes over', true],
  glowPulse: ['Glow', 1.6, 'Light', 'Bright parts glow and fade', true],
  glitchLoop: ['Glitch', 1.6, 'Glitch', 'Breaks for a moment, again and again', true],
  colorBeat: ['Color split', 1, 'Glitch', 'Red and blue jump apart', true],
  scanLoop: ['Scan lines', 2, 'Glitch', 'Dark lines and a passing bar', true],
  echo: ['Echo', 2, 'Glitch', 'Pale copies circle around it', true]
};
export const loopGroups = { pulse: 'Swinging', heartbeat: 'Swinging', sway: 'Swinging', pendulum: 'Swinging', hop: 'Swinging', float: 'Swinging', tremble: 'Shaking', turn: 'Turning', turnBack: 'Turning', coin: 'Turning',
  breathe: 'Swinging', blink: 'Light', ...Object.fromEntries(Object.entries(moreLoops).map(([id, [, , group]]) => [id, group])) };

const wave = (turn, more = 0) => sin(2 * PI * turn + more);
const strong = (duration) => max(0.3, min(3, 5 / duration));
const rounds = {
  bigShake(rest, turn) { const beat = floor(turn * 10); const hit = (seed) => ((sin(beat * 127.1 + seed * 311.7) * 43758.5453) % 1 + 1) % 1 - 0.5; const fade = 1 - (turn * 10 - beat) * 0.6; rest.x += 0.075 * hit(1) * fade; rest.y += 0.075 * hit(2) * fade; rest.angle += 0.09 * hit(3) * fade; },
  handShake(rest, turn) { rest.x += 0.011 * wave(turn) + 0.006 * wave(turn * 2.3, 1); rest.y += 0.012 * wave(turn * 1.3, 2) + 0.005 * wave(turn * 3.1); rest.angle += 0.012 * wave(turn * 0.7, 1) + 0.006 * wave(turn * 1.9); },
  knock(rest, turn) { const at = turn % 1; const hit = exp(-(((at - 0.1) / 0.045) ** 2)) + exp(-(((at - 0.3) / 0.045) ** 2)); rest.x += 0.045 * hit; rest.angle += 0.05 * hit; },
  shiver(rest, turn) { const force = max(0, sin(PI * (turn % 1))) ** 2; rest.x += 0.014 * force * wave(turn * 13); rest.angle += 0.03 * force * wave(turn * 11, 1); },
  beatZoom(rest, turn) { rest.scale *= 1 + 0.16 * exp(-(turn % 1) * 5); },
  boat(rest, turn) { rest.angle += 0.07 * wave(turn); rest.y += 0.022 * wave(turn, 1.4); rest.x += 0.012 * wave(turn, 0.4); },
  eight(rest, turn) { rest.x += 0.05 * wave(turn); rest.y += 0.025 * wave(turn * 2); },
  around(rest, turn) { rest.x += 0.035 * wave(turn); rest.y += 0.035 * wave(turn, PI / 2); },
  sideways(rest, turn) { rest.x += 0.075 * wave(turn); },
  jellyLoop(rest, turn) { rest.wide *= 1 + 0.09 * wave(turn); rest.tall *= 1 - 0.09 * wave(turn); },
  tick(rest, turn) { const at = turn % 1; const side = at < 0.5 ? 1 : -1; const since = at % 0.5 * 2; rest.angle += 0.13 * side * (1 - 2 * exp(-since * 9) * cos(since * 14)); },
  quarters(rest, turn) { rest.angle += PI / 2 * (floor(turn * 4 % 4) + part(turn * 4 % 1, 0.55, 1)); },
  dance(rest, turn) { rest.x += 0.03 * wave(turn); rest.angle += 0.1 * wave(turn); rest.y -= 0.035 * abs(wave(turn)); rest.tall *= 1 + 0.05 * abs(wave(turn)) - 0.03; },
  jumpSpin(rest, turn) { const at = min(1, turn % 1 / 0.6); rest.y -= 0.16 * sin(PI * at); rest.angle += 2 * PI * ease(at); rest.tall *= 1 - 0.1 * exp(-(((turn % 1 - 0.64) / 0.05) ** 2)); },
  fadeLoop(rest, turn) { rest.opacity *= 0.5 + 0.5 * cos(2 * PI * turn); },
  push(rest, turn, { over, duration }) { rest.scale *= 1 + 0.13 * strong(duration) * over; },
  pull(rest, turn, { over, duration }) { rest.scale *= 1 + 0.13 * strong(duration) * (1 - over); },
  drift(rest, turn, { over, duration }) { const reach = 0.045 * strong(duration); rest.scale *= 1 + 2 * reach; rest.x += reach * (1 - 2 * over); },
  climb(rest, turn, { over, duration }) { const reach = 0.045 * strong(duration); rest.scale *= 1 + 2 * reach; rest.y += reach * (2 * over - 1); },
  lean(rest, turn, { over, duration }) { const reach = 0.035 * strong(duration); rest.scale *= 1 + 3.2 * reach; rest.angle += reach * (2 * over - 1); }
};

export function moveRound(rest, kind, turn, duration, over) {
  if (rounds[kind]) rounds[kind](rest, turn, { over, duration });
  else if (Object.hasOwn(moreLoops, kind)) (rest.looks ??= []).push({ kind, at: kind === 'orbit' ? (2 * over - 1) * min(1.8, strong(duration)) : turn, round: true });
}
