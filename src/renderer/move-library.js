// More moves for `moves.js`, made with the tools it hands over. Like the ones there they are ordinary items and never cut a clip:
// what looks like a second picture is a copy that lies above the main video.
import { newMask, picturePlaces } from './project-model.js';

const big = { style: 'classic', bold: true };

export function moreMoves({ camera, story, talk, ending, effect, filter, zoom, sound, words, silence, hold, joined, copy, still, nearestCut, text, drawing, fail }) {
  // Something on a cut: the picture of it, and a sound that starts a little before.
  const cut = (name, detail, kind, duration, heard, early = 0, more = {}) => camera(name, `${detail}. Goes on the nearest cut`, duration, (work) => {
    joined(work, kind, duration);
    sound(work, heard, early);
  }, { sounds: [heard], best: 0, card: { at: 2 }, group: 'Transitions', ...more });
  const card = (at, more) => ({ card: { at, ...more } });

  return {
    photoPan: camera('Pan across picture', 'A calm left-to-right camera move across a still image', 3.2, (work) => {
      copy(work, 0, 3.2, (transform) => ({ transform: { ...transform, x: transform.x - 0.18, scale: transform.scale * 1.12 } }));
    }, { best: 1.6, group: 'Images', card: { at: 0.4 } }),
    photoRise: camera('Picture rises', 'The image rises into frame like a printed photograph', 2.4, (work) => {
      copy(work, 0, 2.4, (transform) => ({ transform: { ...transform, y: transform.y + 0.12 }, motionIn: { kind: 'up', duration: 0.8 }, motionLoop: { kind: 'float', duration: 2.4 } }));
      sound(work, 'whoosh', 0);
    }, { sounds: ['whoosh'], best: 1.2, group: 'Images', card: { at: 0.4 } }),
    pictureFrames: camera('Picture frames', 'One image appears in four softly moving frames', 3, (work) => {
      for (let index = 0; index < 4; index++) {
        copy(work, index * 0.12, 3 - index * 0.12, (transform, asset) => ({
          transform: { ...transform, x: (index % 2 ? 0.24 : -0.24), y: (index < 2 ? -0.24 : 0.24), scale: transform.scale * 0.44 },
          mask: { ...newMask('box', asset), width: 1, height: 1, round: 0.08 },
          motionIn: { kind: index % 2 ? 'right' : 'left', duration: 0.4 }
        }));
      }
    }, { best: 1.8, group: 'Images', card: { at: 0.6 } }),
    instantZoom: camera('Instant zoom', 'Jumps closer in a single frame, with a short hard hit', 1.2, (work) => {
      zoom(work, 0, 1.2, { from: 1.6, to: 1.6, ramp: 0 });
      effect(work, 'flash', 0, 0.12);
      sound(work, 'thud', 0);
    }, { sounds: ['thud'], best: 0.3, group: 'Video', card: { at: 0.2 } }),
    rewindBounce: camera('Rewind bounce', 'An overlapping echo swings the shot backwards and then forward', 1.8, (work) => {
      for (const [index, late] of [0.12, 0.24, 0.36].entries()) copy(work, 0.1, 1.4, (transform) => ({
        transform: { ...transform, opacity: 0.3 - index * 0.06, scale: transform.scale * (1.04 + index * 0.04), x: transform.x - (index + 1) * 0.08 }
      }), -late);
      effect(work, 'flash', 0.1, 0.18);
      sound(work, 'whoosh-down', 0);
    }, { sounds: ['whoosh-down'], best: 0.7, group: 'Video', card: { at: 0.3 } }),
    mirrorMove: camera('Mirror move', 'The shot doubles in a moving split mirror', 2.2, (work) => {
      copy(work, 0, 2.2, (transform, asset) => ({ transform: { ...transform, flipX: true, x: transform.x - 0.38, scale: transform.scale * 0.9 },
        mask: { ...newMask('half', asset), width: 1, height: 1, feather: 0.02 } }));
      effect(work, 'edgeBlur', 0, 2.2);
      sound(work, 'swipe', 0);
    }, { sounds: ['swipe'], best: 1.1, group: 'Video', card: { at: 0.4 } }),
    softFadeCut: cut('Soft fade cut', 'The two shots melt gently from one to the next', 'dissolve', 0.8, 'whoosh-long'),
    pushCut: cut('Push cut', 'The next shot pushes the one before it aside', 'slideOver', 0.6, 'swipe-soft'),
    whipBackCut: cut('Whip back cut', 'A sharp returning whip crosses the cut', 'whip', 0.4, 'whoosh-fast'),
    beatDrop: talk('Beat drop', 'A clean sound break and a hard title hit on the beat', 1.4, (work) => {
      silence(work, -0.35, 0.35);
      effect(work, 'shake', 0.15, 0.25);
      words(work, 0.15, 1.25, [text(work.texts[0], 48, 260, { ...big, color: '#ffd83d', animation: 'zoom', exit: 'fade' })]);
      sound(work, 'boom', 0.15);
    }, { sounds: ['boom'], texts: ['DROP'], best: 0.5, group: 'Audio', card: { at: 0.4 } }),
    threeSteps: camera('Three steps closer', 'Three hard steps toward the face, each with a hit', 1.8, (work) => {
      for (const [index, scale] of [1.18, 1.45, 1.85].entries()) {
        zoom(work, index * 0.45, index === 2 ? 0.9 : 0.45, { from: scale, to: scale });
        sound(work, index === 2 ? 'punch' : 'thud', index * 0.45);
      }
    }, { sounds: ['thud', 'punch'], best: 1.1 }),
    focusPull: camera('Focus pull', 'Out of focus, then the camera finds the picture with a beep', 1.6, (work) => {
      effect(work, 'blurIn', 0, 1);
      zoom(work, 0, 1.6, { from: 1.14, to: 1, ramp: 0.9 });
      words(work, 0.15, 1.35, [drawing('focus-white', 50, 45, 0.5)]);
      sound(work, 'focus-beep', 0.75);
    }, { sounds: ['focus-beep'], shapes: ['focus-white'], best: 0.62 }),
    snapshot: camera('Snapshot', 'The picture freezes as a printed photo, with flash and shutter', 1.6, (work) => {
      hold(work, 1.6);
      effect(work, 'polaroid', 0, 1.6);
      effect(work, 'flash', 0, 0.35);
      sound(work, 'shutter', 0);
    }, { sounds: ['shutter'], best: 1, group: 'Images', ...card(0.8) }),
    photoBurst: camera('Photo burst', 'Four quick shots while the video goes on, each held for a moment', 1.4, (work) => {
      for (let index = 0; index < 4; index++) {
        const by = index * 0.35;
        still(work, by, 0.24, (transform) => ({ transform: { ...transform, scale: transform.scale * (1.12 + index * 0.1), angle: [-5, 5, -4, 6][index] } }));
        effect(work, 'flash', by, 0.14);
        sound(work, 'shutter', by);
      }
    }, { sounds: ['shutter'], best: 0.86, group: 'Images' }),
    stuckRecord: camera('Stuck', 'The same split second four times, like a broken disc', 0.8, (work) => {
      for (let index = 0; index < 4; index++) copy(work, index * 0.16, 0.16, (transform) => ({ transform: { ...transform, scale: transform.scale * (1 + index * 0.07) } }), -index * 0.16);
      effect(work, 'colorSplit', 0, 0.64);
      sound(work, 'glitch', 0);
    }, { sounds: ['glitch'], best: 0.55 }),
    ghosts: camera('Ghost trail', 'Everything that moves pulls a see-through trail of itself', 1.6, (work) => {
      for (const [index, late] of [0.12, 0.24].entries()) copy(work, 0, 1.6, (transform) => ({ transform: { ...transform, opacity: 0.38 - index * 0.1, scale: transform.scale * (1.05 + index * 0.06) } }), -late);
      sound(work, 'whoosh-long', 0);
    }, { sounds: ['whoosh-long'], best: 0.8 }),
    onStage: camera('Picture on a stage', 'The clip becomes a floating card in front of its own blur', 3, (work) => {
      const row = copy(work, 0, 3, (transform, asset) => ({ transform: { ...transform, scale: transform.scale * 0.74 }, mask: { ...newMask('box', asset), width: 1, height: 1, round: 0.2 },
        motionIn: { kind: 'pop', duration: 0.4 }, motionLoop: { kind: 'float', duration: 3 } }));
      effect(work, 'blur', 0, 3, {}, row);
      zoom(work, 0, 3, { from: 1.25, to: 1.25 }, row);
      sound(work, 'whoosh', 0);
    }, { sounds: ['whoosh'], best: 1.2, group: 'Images' }),
    threeWindows: camera('Three windows', 'Three strips with three moments of the clip slide in one after another', 2.2, (work) => {
      for (let index = 0; index < 3; index++) {
        copy(work, index * 0.25, 2.2 - index * 0.25, (transform, asset, tall) => ({ transform: { ...transform, y: transform.y + (index - 1) * tall / 3, scale: transform.scale * 1.02 }, mask: { ...newMask('strip', asset), width: 1, height: 0.31 },
          motionIn: { kind: index % 2 ? 'right' : 'left', duration: 0.35 }, motionOut: { kind: 'fade', duration: 0.2 } }), -index * 0.4);
        sound(work, 'swipe', index * 0.25);
      }
    }, { sounds: ['swipe'], best: 1.2, group: 'Images' }),
    flashCut: camera('Flash cut', 'A camera flash hides the cut. Goes on the nearest cut', 0.4, (work) => {
      nearestCut(work);
      effect(work, 'flash', 0, 0.4);
      zoom(work, 0, 0.45, { from: 1.12, to: 1, ramp: 0.4 });
      sound(work, 'shutter', -0.05);
    }, { sounds: ['shutter'], best: 0.1, ...card(2) }),
    glitchCut: cut('Glitch cut', 'The signal breaks and the next clip is there', 'tornLines', 0.5, 'glitch', -0.25),
    spinCut: cut('Spin cut', 'The camera turns once around itself', 'spinZoom', 0.6, 'spin', -0.45),
    warpCut: cut('Warp cut', 'Off at the speed of light into the next clip', 'warpSpeed', 0.6, 'whoosh-deep', -0.45),
    pageCut: cut('Turn the page', 'The clip is a page that is turned over', 'pageTurn', 0.8, 'swipe', -0.15),
    blinkCut: cut('Blink of an eye', 'The eye closes and opens on the next clip', 'eye', 0.5, 'whoosh-down', -0.3),
    softSwipeCut: cut('Soft swipe', 'One quiet, soft swipe uncovers the next clip', 'slideOver', 0.5, 'swipe-soft', -0.35),
    sharpWhipCut: cut('Sharp whip', 'A thin, fast whip snaps across the cut', 'whip', 0.35, 'whoosh-sharp', -0.25),
    risingWhipCut: cut('Rising whip', 'The next clip sweeps up with a rising whoosh', 'whipUp', 0.55, 'whoosh-rise', -0.4),
    airCut: cut('Air cut', 'A calm shot changes in a soft breath of air', 'dolly', 0.7, 'whoosh-air', -0.5),
    tunnelCut: cut('Tunnel cut', 'The camera falls through a tunnel into the next shot', 'tunnel', 0.8, 'whoosh-tunnel', -0.55),
    bubbleCut: cut('Bubble cut', 'Soft bubbles bring in the next clip', 'bubbles', 0.6, 'bubble-one', -0.35),
    crystalCut: cut('Crystal cut', 'The shot breaks through glass and changes', 'prism', 0.6, 'glass-clink', -0.35),
    inkCut: cut('Ink cut', 'Blue ink spreads across the cut', 'ink', 0.8, 'suck-in', -0.45),
    lightLeakCut: cut('Light leak cut', 'Warm film light burns over the cut', 'lightLeak', 0.8, 'whoosh-rumble', -0.55),
    thunderCut: cut('Thunder cut', 'A flash hides the cut, then thunder rolls', 'lightning', 0.7, 'thunder', -0.15),

    whereWhen: story('Where and when', 'Place and time are typed in the corner, as in a spy film', 3.2, (work) => {
      filter(work, 'cinema', 0, 3.2, { intensity: 0.6 });
      zoom(work, 0, 3.2, { from: 1.12, to: 1 });
      words(work, 0.2, 3, [text(work.texts[0], 78, 135, { style: 'plain', bold: true, font: 'Consolas', x: 7, align: 4, animation: 'type', exit: 'fade' }), text(work.texts[1], 87, 100, { style: 'plain', font: 'Consolas', x: 7, align: 4, animation: 'type', exit: 'fade' }, { at: 0.9 })]);
      sound(work, 'typing', 0.2);
    }, { sounds: ['typing'], texts: ['NAME OF THE PLACE', 'Monday, 06:30'], best: 2.4, ...card(0.3) }),
    bigFilm: story('Film moment', 'Black bars, film colors and a deep hit. For the shot that matters', 3, (work) => {
      effect(work, 'bars', 0, 3);
      filter(work, 'teal', 0, 3);
      zoom(work, 0, 3, { to: 1.14 });
      sound(work, 'boom', 0);
    }, { sounds: ['boom'], best: 1.4, ...card(0.4) }),
    longAgo: story('Long, long ago', 'An old film with crackle and a year', 3.2, (work) => {
      filter(work, 'sepia', 0, 3.2);
      effect(work, 'projector', 0, 3.2);
      words(work, 0.3, 2.9, [text(work.texts[0], 50, 260, { style: 'plain', font: 'Georgia', spacing: 0.15, animation: 'fade', exit: 'fade' })]);
      sound(work, 'vinyl', 0);
    }, { sounds: ['vinyl'], texts: ['1974'], best: 1.6, ...card(0.3) }),
    daydream: story('Daydream', 'Soft, bright and far away, for a wish or a thought', 2.6, (work) => {
      filter(work, 'glow', 0, 2.6);
      effect(work, 'glowing', 0, 2.6);
      effect(work, 'edgeBlur', 0, 2.6);
      effect(work, 'sparkles', 0, 2.6);
      effect(work, 'blurIn', 0, 0.8);
      sound(work, 'whoosh-long', 0);
    }, { sounds: ['whoosh-long'], best: 1.5, ...card(0.3) }),
    nerves: story('Nerves', 'A heartbeat, a dark edge, and the picture beats along', 3.4, (work) => {
      filter(work, 'faded', 0, 3.4);
      effect(work, 'vignette', 0, 3.4);
      effect(work, 'beat', 0, 3.4);
      zoom(work, 0, 3.4, { to: 1.25 });
      sound(work, 'heartbeat', 0);
    }, { sounds: ['heartbeat'], best: 2, ...card(0.2) }),
    awkward: story('Awkward silence', 'The picture stands still and only the crickets are heard', 2.8, (work) => {
      hold(work, 2.8);
      silence(work, 0, 2.8);
      zoom(work, 0.4, 2.4, { to: 1.35 });
      sound(work, 'crickets', 0);
    }, { sounds: ['crickets'], best: 2.4, group: 'Audio', ...card(0.8, { note: '🦗 Only crickets', from: 0, to: 2.8 }) }),
    colorReturns: story('Color comes back', 'Black and white first, then the color sweeps across', 2.4, (work) => {
      const row = copy(work, 0.7, 1.7, () => ({ motionIn: { kind: 'softEdge', duration: 1.3 } }));
      filter(work, 'mono', 0, 2.4, {}, row);
      sound(work, 'whoosh-long', 0.6);
    }, { sounds: ['whoosh-long'], best: 1.4, ...card(0.2) }),
    lightningStrike: story('Lightning', 'The day turns to night, two flashes, then the thunder', 2.6, (work) => {
      filter(work, 'night', 0, 2.6);
      effect(work, 'flash', 0.35, 0.18);
      effect(work, 'flash', 0.6, 0.5);
      effect(work, 'shake', 0.75, 0.9, { intensity: 0.6 });
      sound(work, 'thunder', 0.5);
    }, { sounds: ['thunder'], best: 0.68, ...card(0.3) }),
    caught: story('Caught on camera', 'A grey security camera, a jump closer, and a red ring', 3, (work) => {
      effect(work, 'security', 0, 3);
      zoom(work, 1, 2, { from: 1.5, to: 1.5 });
      words(work, 1.3, 1.7, [drawing('ring-red', 50, 45, 0.42)]);
      sound(work, 'click', 1);
      sound(work, 'radar', 1.2);
    }, { sounds: ['click', 'radar'], shapes: ['ring-red'], best: 2.2, ...card(0.2) }),
    homeVideo: story('Home video', 'REC, scan lines and a free hand, like a tape from the attic', 3, (work) => {
      filter(work, 'eighties', 0, 3);
      effect(work, 'camcorder', 0, 3);
      effect(work, 'handheld', 0, 3);
      sound(work, 'static', 0, { loud: 0.6 });
    }, { sounds: ['static'], best: 1.4, ...card(0.3) }),
    lostSignal: story('Lost signal', 'The picture breaks off, no signal for a moment, then it is back', 1.2, (work) => {
      silence(work, 0, 0.9);
      effect(work, 'glitch', 0, 0.3);
      effect(work, 'noSignal', 0.3, 0.6);
      effect(work, 'blocks', 0.9, 0.3);
      sound(work, 'static', 0);
    }, { sounds: ['static'], best: 0.6 }),

    bigWord: talk('One big word', 'The most important word fills the picture and hits', 1.4, (work) => {
      filter(work, 'mono', 0, 1.4);
      zoom(work, 0, 1.4, { from: 1.3, to: 1.2 });
      words(work, 0, 1.4, [text(work.texts[0], 50, 420, { ...big, color: '#ffd83d', animation: 'zoom', exit: 'fade' })]);
      sound(work, 'slam', 0.08);
    }, { sounds: ['slam'], texts: ['NEVER'], best: 0.8, ...card(0.4) }),
    onBlack: talk('Words on black', 'Three words on a black picture, one after another', 2.1, (work) => {
      effect(work, 'blackout', 0, 2.1);
      for (const [index, word] of work.texts.entries()) {
        words(work, index * 0.7, 0.7, [text(word, 50, 300, { ...big, animation: 'none', exit: 'none' })]);
        sound(work, 'thud', index * 0.7);
      }
    }, { sounds: ['thud'], texts: ['ONE', 'MORE', 'TIME'], best: 0.4, ...card(0.4) }),
    threeTwoOne: talk('3, 2, 1', 'Counts down with ticks, and goes with a flash', 3.6, (work) => {
      for (let index = 0; index < 3; index++) words(work, index, 0.95, [text(String(3 - index), 48, 480, { ...big, animation: 'zoom', exit: 'fade' })]);
      effect(work, 'vignette', 0, 3);
      effect(work, 'flash', 3, 0.45);
      sound(work, 'countdown', 0);
    }, { sounds: ['countdown'], best: 0.55, ...card(0.2) }),
    wrongAnswer: talk('Wrong!', 'A red cross, a buzzer and a shake', 1.2, (work) => {
      words(work, 0, 1.2, [drawing('cross-red', 50, 46, 0.5)]);
      effect(work, 'shake', 0, 0.35, { intensity: 0.7 });
      filter(work, 'mono', 0, 1.2, { intensity: 0.7 });
      sound(work, 'wrong', 0);
    }, { sounds: ['wrong'], shapes: ['cross-red'], best: 0.6, ...card(0.4) }),
    rightAnswer: talk('Right!', 'A green tick with a happy blip and a jump', 1.2, (work) => {
      words(work, 0, 1.2, [drawing('tick-green', 50, 46, 0.5)]);
      effect(work, 'hop', 0, 0.8);
      effect(work, 'sparkles', 0, 1.2);
      sound(work, 'correct', 0);
    }, { sounds: ['correct'], shapes: ['tick-green'], best: 0.6, ...card(0.4) }),
    bleep: talk('Bleep a word', 'A beep over one word and a bar in front of the mouth. Drag both to the right place', 0.6, (work) => {
      silence(work, 0, 0.5, 0.02);
      words(work, 0, 0.5, [drawing('bar-black', 50, 52, 0.4)]);
      sound(work, 'censor', 0);
      const beep = work.next.tracks.flatMap(({ clips }) => clips).find(({ id }) => id === work.added.at(-1));
      if (beep && beep.out - beep.in > 0.5) work.change(beep.id, (clip) => ({ ...clip, out: clip.in + 0.5 }));
    }, { sounds: ['censor'], shapes: ['bar-black'], best: 0.25, ...card(0.4) }),
    versus: talk('This or that', 'Two words fly in from both sides and meet', 2.6, (work) => {
      effect(work, 'edgeBlur', 0, 2.6);
      words(work, 0, 2.6, [text('VS', 50, 150, { style: 'breaking', animation: 'zoom', exit: 'pop' }, { at: 0.35 }), text(work.texts[0], 34, 240, { ...big, color: '#ffd83d', animation: 'left', exit: 'left' }), text(work.texts[1], 66, 240, { ...big, color: '#7fd0ff', animation: 'right', exit: 'right' })]);
      sound(work, 'whoosh-double', 0);
      sound(work, 'slam', 0.4);
    }, { sounds: ['whoosh-double', 'slam'], texts: ['THIS', 'THAT'], best: 1.3, ...card(0.3) }),
    message: talk('A message arrives', 'A chat bubble with its sound, and your answer below it', 3.4, (work) => {
      effect(work, 'edgeBlur', 0, 3.4, { intensity: 0.7 });
      words(work, 0, 3.4, [text(work.texts[0], 34, 150, { style: 'bubble', x: 8, align: 4, animation: 'pop', exit: 'fade' }), text(work.texts[1], 54, 150, { style: 'bubble', x: 92, align: 6, box: '#2f8cff', color: '#ffffff', animation: 'pop', exit: 'fade' }, { at: 1.4 })]);
      sound(work, 'message', 0);
      sound(work, 'send', 1.4);
    }, { sounds: ['message', 'send'], texts: ['Where are you?', 'Almost there!'], best: 2.2, ...card(0.2) }),
    asksViewer: talk('Ask the viewer', 'A question with two answers to choose from in the comments', 3.6, (work) => {
      words(work, 0, 3.6, [text(work.texts[0], 26, 170, { style: 'sticker', animation: 'pop', exit: 'pop' }), text(work.texts[1], 47, 145, { style: 'card', animation: 'left', exit: 'fade' }, { at: 0.4 }), text(work.texts[2], 68, 145, { style: 'card', animation: 'right', exit: 'fade' }, { at: 0.65 })]);
      for (const at of [0, 0.4, 0.65]) sound(work, 'pop', at);
    }, { sounds: ['pop'], texts: ['What would you do?', 'A  Stay', 'B  Go'], best: 1.8, ...card(0.2) }),
    priceDrop: talk('Price drop', 'The old price is crossed out and the new one lands with the till', 2.6, (work) => {
      words(work, 0, 2.6, [drawing('cross-red', 50, 32, 0.3, { at: 0.6 }), text(work.texts[0], 32, 200, { style: 'classic', animation: 'fade', exit: 'fade' }), text(work.texts[1], 62, 340, { style: 'comic', angle: -6, animation: 'zoom', exit: 'pop' }, { at: 0.95 })]);
      effect(work, 'shake', 0.95, 0.35, { intensity: 0.6 });
      sound(work, 'cash', 0.95);
    }, { sounds: ['cash'], shapes: ['cross-red'], texts: ['99', '49'], best: 1.7, ...card(0.2) }),
    celebrate: talk('Celebrate', 'Confetti, a jump and claps, for good news', 2.4, (work) => {
      effect(work, 'confetti', 0, 2.4);
      effect(work, 'hop', 0, 0.9);
      words(work, 0, 2.2, [text(work.texts[0], 26, 260, { style: 'sticker', angle: -5, animation: 'bounce', exit: 'pop' })]);
      for (const at of [0, 0.3, 0.6]) sound(work, 'clap', at);
    }, { sounds: ['clap'], texts: ['YES!'], best: 1.2, ...card(0.2) }),
    searching: talk('Searching', 'Boxes scan the picture with a radar. For “what is this?”', 2.4, (work) => {
      effect(work, 'tracking', 0, 2.4);
      filter(work, 'green', 0, 2.4);
      words(work, 0, 2.4, [text(work.texts[0], 86, 110, { style: 'plain', font: 'Consolas', animation: 'type', exit: 'fade' })]);
      sound(work, 'radar', 0);
    }, { sounds: ['radar'], texts: ['SEARCHING…'], best: 1.4, ...card(0.3) }),

    toBeContinued: ending('To be continued', 'The picture freezes in old colors and an arrow points on', 2.8, (work) => {
      hold(work, 2.8);
      silence(work, 0, 2.8);
      filter(work, 'sepia', 0, 2.8);
      zoom(work, 0, 2.8, { to: 1.12 });
      words(work, 0.3, 2.5, [text(work.texts[0], 82, 130, { style: 'card', x: 8, align: 4, animation: 'left', exit: 'none' }), drawing('arrow-yellow', 82, 78, 0.18, { at: 0.3 })]);
      sound(work, 'sub-drop', 0);
    }, { sounds: ['sub-drop'], shapes: ['arrow-yellow'], texts: ['To be continued'], best: 1.8, ...card(0.8) }),
    theEnd: ending('The end', 'A circle closes on the last picture, then two words on black', 3, (work) => {
      work.at = work.end;
      hold(work, 3);
      effect(work, 'irisOut', 0, 1);
      effect(work, 'blackout', 1, 2);
      words(work, 1.1, 1.9, [text(work.texts[0], 50, 260, { style: 'plain', font: 'Georgia', spacing: 0.1, animation: 'fade', exit: 'fade' })]);
      sound(work, 'whoosh-down', 0.3);
    }, { sounds: ['whoosh-down'], texts: ['The End'], best: 0.55, ...card(2) }),
    switchOff: ending('Switched off', 'The video goes out like an old screen: a line, a dot, dark', 0.8, (work) => {
      const last = work.main().at(-1);
      const length = Math.min(0.7, (last.end - last.start) / 2);
      work.at = work.end - length;
      if (last.track.locked) fail('Unlock the main video first.');
      work.change(last.clip.id, (clip) => ({ ...clip, motionOut: { kind: 'screenOn', duration: Math.max(0.1, Number(length.toFixed(3))) } }));
      sound(work, 'power-down', 0);
    }, { sounds: ['power-down'], best: 0.4, ...card(2) }),
    followEnd: ending('Follow for more', 'The last seconds go soft and ask for a follow', 3, (work) => {
      const length = Math.min(3, work.end * 0.6);
      work.at = work.end - length;
      effect(work, 'blur', 0, length);
      filter(work, 'faded', 0, length, { intensity: 0.5 });
      words(work, 0, length, [text(work.texts[0], 40, 200, { style: 'sticker', animation: 'pop', exit: 'none' }), text(work.texts[1], 60, 130, { style: 'boxed', animation: 'slide', exit: 'none' }, { at: 0.3 })]);
      sound(work, 'pop', 0);
      sound(work, 'click', 0.9);
    }, { sounds: ['pop', 'click'], texts: ['Follow for more', '@yourname'], best: 1.6, ...card(1) }),
    nextTime: ending('Next time', 'The last seconds become a small window beside your words', 3, (work) => {
      const length = Math.min(3, work.end * 0.6);
      work.at = work.end - length;
      const [x, y, w, h] = picturePlaces.top;
      const row = copy(work, 0, length, (transform, asset) => ({ transform: { ...transform, x: x + w / 2 - 0.5, y: y + h / 2 - 0.46, scale: transform.scale * 0.46 }, mask: { ...newMask('box', asset), width: 1, height: 1, round: 0.12 }, motionIn: { kind: 'shrink', duration: 0.5 } }));
      effect(work, 'blackout', 0, length, {}, row);
      words(work, 0.3, length - 0.3, [text(work.texts[0], 68, 130, { style: 'plain', animation: 'fade', exit: 'none' }), text(work.texts[1], 82, 190, { ...big, color: '#ffd83d', animation: 'slide', exit: 'none' }, { at: 0.25 })]);
      sound(work, 'whoosh', 0);
    }, { sounds: ['whoosh'], texts: ['Next time', 'The new video'], best: 1.8, ...card(1) })
  };
}
