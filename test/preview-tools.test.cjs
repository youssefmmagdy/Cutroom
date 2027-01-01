const assert = require('node:assert/strict');
const { test } = require('node:test');
const { decode, parse, srt } = require('../src/main/subtitles.cjs');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { captionAnimations, captionExits, captionLoops, isSticker } = require('../src/renderer/caption-styles.js');
const { guideLines, safeArea, snapBox, turned } = require('../src/renderer/guides.js');
const { clipPose, stillTime, titlePose } = require('../src/renderer/motion-cards.js');
const { clipLoops, clipMotions } = require('../src/renderer/preset-library.js');
const { pictureToGrab, spotInPicture } = require('../src/renderer/picture-preview.js');
const { previewWheel } = require('../src/renderer/preview-zoom.js');
const { cleanSizes } = require('../src/renderer/panel-sizes.js');
const { colorPlace, colorScope, lightScope, rgbScope } = require('../src/renderer/scopes.js');
const { chooseKey, cleanChoices, commands, keyName } = require('../src/renderer/shortcuts.js');
const { snapToNearest, timeFrom, touchesEdge } = require('../src/renderer/timeline.js');

test('SRT and VTT files are read as they come', () => {
  const cues = [{ id: 'a', start: 1, end: 2.5, text: 'أهلا\nبيكم' }, { id: 'b', start: 3.25, end: 4, text: 'two' }];
  assert.deepEqual(parse(srt(cues, 10)), cues.map(({ id, ...cue }) => cue));
  const vtt = 'WEBVTT - title\nKind: captions\n\nSTYLE\n::cue { color: red }\n\nNOTE 00:01 a remark\n\nintro\n00:01.000 --> 00:02.500 align:start position:10%\n<v Ann><b>Hi</b> &amp; <00:00:01.500><c>welcome</c>\n\n01:00:03.000 --> 01:00:04.000\nlate &lt;3 &#1575;\n';
  assert.deepEqual(parse(vtt), [{ start: 1, end: 2.5, text: 'Hi & welcome' }, { start: 3603, end: 3604, text: 'late <3 ا' }]);
  // Out of order, without empty lines between, with old Mac line ends, damaged and empty cues.
  const messy = '2\r00:00:05,5 --> 00:00:06,000\r{\\an8}later\r1\r0:0:1,000 --> 0:0:2,000\rfirst\r\r3\r00:00:09,000 --> 00:00:08,000\rbackwards\r\r4\r00:00:10,000 --> 00:00:11,000\r\r';
  assert.deepEqual(parse(messy), [{ start: 1, end: 2, text: 'first' }, { start: 5.5, end: 6, text: 'later' }]);
  assert.deepEqual(parse('no captions here'), []);
  // The ways files are saved.
  assert.equal(decode(Buffer.from('مرحبا')), 'مرحبا');
  assert.equal(decode(Buffer.from([0xe3, 0xd1, 0xcd, 0xc8, 0xc7])), 'مرحبا');
  assert.equal(decode(Buffer.from([0x63, 0x61, 0x66, 0xe9])), 'café');
  assert.equal(decode(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('مرحبا', 'utf16le')])), 'مرحبا');
});

test('every command has its own key, and a key moves to the command that gets it', () => {
  const keys = Object.values(commands).flatMap((command) => command.slice(2));
  assert.equal(new Set(keys).size, keys.length);
  const press = (key, more) => keyName({ key, ...more });
  assert.deepEqual([press('s'), press('S', { shiftKey: true }), press('z', { ctrlKey: true, shiftKey: true }), press('?', { shiftKey: true }), press(' '), press('ArrowLeft', { altKey: true }), press('Delete', { shiftKey: true }), press('Control', { ctrlKey: true }), press('F5')],
    ['S', 'Shift+S', 'Ctrl+Shift+Z', '?', 'Space', 'Alt+Left', 'Shift+Delete', '', 'F5']);
  // An Arabic keyboard types ش on the key of A and ج on the key of [.
  assert.deepEqual([press('ش', { code: 'KeyA', ctrlKey: true }), press('ج', { code: 'BracketLeft' }), press('١', { code: 'Digit1' })], ['Ctrl+A', '[', '1']);
  const { choices, lost } = chooseKey({}, 'freeze', 'S');
  assert.deepEqual([choices, lost], [{ freeze: ['S'], split: ['Ctrl+B'] }, ['split']]);
  assert.deepEqual(cleanChoices({ freeze: ['S'], nothing: ['A'], split: 'S', cut: [1], copy: [] }), { freeze: ['S'], copy: [] });
  assert.deepEqual(cleanChoices([1]), {});
});

test('dragged items hold on to the lines of the guides', () => {
  const area = safeArea('shorts', 9 / 16);
  assert.deepEqual([(area.right - area.left) * 1080, (area.bottom - area.top) * 1920].map(Math.round), [840, 960]);
  assert.equal(safeArea('shorts', 16 / 9), undefined);
  const room = { x: 0.02, y: 0.02 };
  const box = (x, y, wide = 0.3, high = 0.1) => ({ left: x - wide / 2, right: x + wide / 2, top: y - high / 2, bottom: y + high / 2 });
  const middle = snapBox(box(0.49, 0.7), guideLines({}, 9 / 16), room);
  assert.ok(Math.abs(middle.x - 0.01) < 1e-9 && middle.y === 0);
  assert.deepEqual(middle.lines, { x: 0.5, y: undefined });
  const safe = snapBox(box(0.5, area.bottom - 0.06), guideLines({ area: 'shorts' }, 9 / 16), room);
  assert.ok(Math.abs(safe.y - 0.01) < 1e-9);
  assert.equal(snapBox(box(0.5, 1 / 3 + 0.005), guideLines({ thirds: true }, 1), room).lines.y, 1 / 3);
});

test('a press on the preview takes the picture that is seen there', () => {
  const main = { id: 'main', area: 100, solid: true };
  const card = { id: 'card', area: 100, solid: true };
  const logo = { id: 'logo', area: 5, solid: true };
  const empty = (item) => ({ ...item, solid: false });
  assert.equal(pictureToGrab([], 'main'), undefined);
  assert.equal(pictureToGrab([logo, main], null), 'logo');
  assert.equal(pictureToGrab([logo, main], 'main'), 'main');
  assert.equal(pictureToGrab([empty(card), logo, main], 'card'), 'card');
  assert.equal(pictureToGrab([empty(card), main], 'main'), 'main');
  assert.equal(pictureToGrab([empty(card), main], 'card'), 'card');
  assert.equal(pictureToGrab([card, main], 'main'), 'main');
  // The selected one stays in hand under something bigger, even where it is transparent.
  assert.equal(pictureToGrab([card, logo, main], 'logo'), 'logo');
  assert.equal(pictureToGrab([empty(logo), main], 'logo'), 'logo');
  const g = { x: 50, y: 50, w: 40, h: 10, angle: Math.PI / 2 };
  assert.ok(spotInPicture(g, 50, 65));
  assert.equal(spotInPicture(g, 65, 50), undefined);
});

test('the preview zooms on Ctrl-wheel or pinch and pans on plain or Alt-wheel', () => {
  assert.deepEqual(previewWheel({ deltaY: 100 }, 500), { panX: 0, panY: 100 }, 'plain scrolling pans vertically');
  assert.deepEqual(previewWheel({ deltaX: 20 }, 500), { panX: 20, panY: 0 }, 'horizontal scrolling pans sideways');
  assert.ok(previewWheel({ deltaY: 100, ctrlKey: true }, 500).factor < 1, 'Ctrl-wheel down zooms out');
  assert.ok(previewWheel({ deltaY: -100, ctrlKey: true }, 500).factor > 1, 'Ctrl-wheel up or a pinch zooms in');
  assert.deepEqual(previewWheel({ deltaY: 60, altKey: true }, 500), { panX: 60, panY: 0 });
  assert.deepEqual(previewWheel({ deltaX: 20, deltaY: 60, altKey: true }, 500), { panX: 20, panY: 0 });
  assert.deepEqual(previewWheel({ deltaY: 2, deltaMode: 1, altKey: true }, 500), { panX: 32, panY: 0 });
});

test('kept section sizes are read safely', () => {
  assert.deepEqual(cleanSizes({ left: 300.4, right: '250', chat: -5, bottom: 400, other: 9 }), { left: 300, bottom: 400 });
  assert.deepEqual([cleanSizes(null), cleanSizes('x')], [{}, {}]);
});

test('the scopes show what is in the picture', () => {
  const [w, h] = [32, 8];
  const make = (color) => { const data = new Uint8ClampedArray(w * h * 4); for (let index = 0; index < w * h; index++) data.set([...color(index % w), 255], index * 4); return data; };
  const total = (counts) => counts.reduce((sum, value) => sum + value, 0);
  // Black on the left and white on the right.
  const light = lightScope(make((x) => x < 16 ? [0, 0, 0] : [255, 255, 255]), w, h, 32, 64);
  assert.deepEqual([light[63 * 32 + 3], light[63 * 32 + 20], light[20], light[3], total(light)], [8, 0, 8, 0, w * h]);
  const [red, green] = rgbScope(make(() => [255, 0, 0]), w, h, 96, 64);
  assert.ok(total(red.subarray(0, 32)) === w * h && total(green.subarray(63 * 96 + 32, 63 * 96 + 64)) === w * h);
  const grey = colorScope(make(() => [128, 128, 128]), w, h, 65);
  assert.equal(grey[32 * 65 + 32], w * h);
  assert.ok(Math.abs(colorPlace(255, 0, 0).y - 0.5) < 0.001 && Math.abs(colorPlace(0, 0, 255).x - 0.5) < 0.001);
  // Light and dark skin point the same way.
  const angle = (...rgb) => { const { x, y } = colorPlace(...rgb); return Math.atan2(y, x) * 180 / Math.PI; };
  for (const skin of [[241, 194, 167], [198, 134, 104], [92, 58, 42]]) assert.ok(Math.abs(angle(...skin) - 123) < 9, `${angle(...skin)}`);
});

test('Claude can group items and set the frame rate', () => {
  const [v] = ['a'.repeat(32)];
  const assets = new Map([[v, { id: v, name: 'v.mp4', kind: 'video', duration: 10, fps: 30, width: 1920, height: 1080, hasAudio: true }]]);
  const sound = (id, more) => ({ id, assetId: v, in: 0, out: 8, volume: 1, muted: false, ...more });
  const project = { name: 'P', canvas: { mode: 'source' }, items: [v], captions: [], transitions: [], tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [sound('p', { group: 'aa' })] }, { id: 'b1', kind: 'audio', name: 'Audio 1', clips: [sound('s', { start: 0, group: 'aa' })] }, { id: 'c1', kind: 'title', name: 'Titles', clips: [{ id: 't', start: 1, in: 0, out: 2, text: 'x', preset: 'hook' }] }] };
  const cut = applyEdits(project, assets, [{ do: 'split', id: 'p', at: 3.011 }]).project;
  assert.deepEqual(cut.tracks.map(({ clips }) => clips.map(({ out }) => out)), [[3, 8], [3, 8], [2]]);
  const { project: next } = applyEdits(project, assets, [{ do: 'ungroup', ids: ['s'] }, { do: 'group', ids: ['s', 't'] }, { do: 'set_canvas', fps: 60 }]);
  const seen = describeProject(next, assets);
  assert.equal(seen.canvas.fps, 60);
  assert.deepEqual(seen.tracks.map(({ items }) => Boolean(items[0].group)), [false, true, true]);
  assert.equal(seen.tracks[1].items[0].group, seen.tracks[2].items[0].group);
  assert.throws(() => applyEdits(project, assets, [{ do: 'set_canvas', fps: 29 }]), /24, 25, 30, 50, 60/);
  assert.throws(() => applyEdits(project, assets, [{ do: 'group', ids: ['s'] }]), /two or more/);
});

test('something that is turned follows the pointer and holds on to eighths of a turn', () => {
  const at = (degrees) => ({ x: 50 * Math.cos(degrees * Math.PI / 180), y: 50 * Math.sin(degrees * Math.PI / 180) });
  assert.equal(turned(0, at(90), at(120)), 30);
  assert.equal(turned(0, at(90), at(133)), 45);
  assert.equal(turned(0, at(90), at(133), { free: true }), 43);
  // Over the half turn, and the same with keyframes, where it goes on in the same direction.
  assert.equal(turned(170, at(0), at(30)), -160);
  assert.equal(turned(170, at(0), at(30), { animated: true }), 200);
  assert.equal(turned(0, at(170), at(-170)), 20);
});

test('one emoji or symbol is a sticker, words are not', () => {
  for (const text of ['🔥', '❤️', '👩‍💻', '🇪🇬', '1️⃣', '✔\ufe0e']) assert.ok(isSticker(text), text);
  for (const text of ['', 'A', '7', 'SALE', '🔥 hot', '🔥🔥']) assert.ok(!isSticker(text), text);
});

test('every animation card can be drawn at any moment and shows its movement at rest', () => {
  const lists = [[titlePose, { in: captionAnimations, out: captionExits, loop: captionLoops }], [clipPose, { in: clipMotions, out: clipMotions, loop: clipLoops }]];
  for (const [pose, parts] of lists) for (const [part, kinds] of Object.entries(parts)) for (const kind of Object.keys(kinds)) {
    if (kind === 'none') continue;
    const blinks = ['flicker', 'blink', 'brokenNeon', 'wordBlink', 'neonOn', 'accordion'].includes(kind);
    for (const time of [0, 0.1, 0.5, 1.1]) assert.ok(Object.values(pose(part, kind, time)).filter((value) => typeof value !== 'string' && !Array.isArray(value)).every(Number.isFinite), `${part} ${kind}`);
    const still = pose(part, kind, stillTime(pose, part, kind));
    assert.ok(still.opacity >= 0.4, `${part} ${kind}`);
    const plain = still.x === 0 && still.y === 0 && still.scale === 1 && still.wide === 1 && still.tall === 1 && still.angle === 0 && still.blur === 0 && still.opacity === 1 && !still.skew && !still.cut && (still.light ?? 1) === 1 && !still.fringe;
    assert.ok(!plain || blinks || still.looks || still.text !== undefined, `${part} ${kind} does not look still`);
  }
});

test('a typed time is read in seconds, minutes and frames, and counts on from the playhead', () => {
  const near = (text, wanted, now) => assert.ok(Math.abs(timeFrom(text, 30, now) - wanted) < 1e-9, text);
  near('12.5', 12.5); near('12,5', 12.5); near('1:30', 90); near('1:30.25', 90.25); near('00:07:15', 7.5); near('1:00:00:00', 3600);
  near('+5', 15, 10); near('-1:00', 0, 10); near(' - 2 ', 8, 10);
  for (const text of ['', 'abc', '1:2:3:4:5', '--3', '1:']) assert.equal(timeFrom(text), undefined, text);
});

test('timeline edges attract nearby trims and keep adjacent drops on their row', () => {
  assert.equal(snapToNearest(4.96, [3, 5, 8], 0.05), 5);
  assert.equal(snapToNearest(4.94, [3, 5, 8], 0.05), 4.94);
  assert.equal(touchesEdge(2, 4, 4.001, 6), true);
  assert.equal(touchesEdge(4, 6, 2, 4.001), true);
  assert.equal(touchesEdge(2, 3.997, 4, 6), false);
});

test('zoom has keys on every kind of keyboard, and no key does two things', () => {
  const owner = (event) => Object.keys(commands).filter((id) => commands[id].slice(2).includes(keyName(event)));
  assert.deepEqual(owner({ key: '+', ctrlKey: true, shiftKey: true, code: 'Equal' }), ['zoom-in']);
  assert.deepEqual(owner({ key: '=', ctrlKey: true, code: 'Equal' }), ['zoom-in']);
  assert.deepEqual(owner({ key: '-', ctrlKey: true, code: 'Minus' }), ['zoom-out']);
  assert.deepEqual(owner({ key: 'Z', shiftKey: true, code: 'KeyZ' }), ['zoom-fit']);
  const keys = Object.values(commands).flatMap((command) => command.slice(2));
  assert.equal(new Set(keys).size, keys.length);
});
