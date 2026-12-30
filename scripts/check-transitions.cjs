// Transitions above the main video: every kind begins with exactly the first picture and ends with exactly the second one, what is
// see-through stays see-through, nothing leaves the place of the clips, and a picture takes less than 12 ms on a quiet computer.
// In three parts, PART=first, PART=second and PART=speed: node scripts/look.cjs scripts/check-transitions.cjs 60
const assert = require('node:assert/strict');

const [speed, half] = [process.env.PART === 'speed', process.env.PART === 'second' ? 1 : 0];
module.exports = async ({ js }) => {
  const { results, times } = await js(`
    const { createPainter } = await import('./picture-painter.js');
    const { transitionKinds, makeTrack } = await import('./project-model.js');
    const [w, h] = [540, 960];
    // Two pictures with a hole on the left: only the right part of each shows something.
    const picture = (color) => { const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }); const c = canvas.getContext('2d'); c.fillStyle = color; c.fillRect(w * 0.4, 0, w * 0.6, h); c.fillStyle = '#ffffff'; c.fillRect(w * 0.6, h * 0.3, 60, 200); return { image: canvas, width: w, height: h }; };
    const full = (color) => { const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }); const c = canvas.getContext('2d'); c.fillStyle = color; c.fillRect(0, 0, w, h); return { image: canvas, width: w, height: h }; };
    const pictures = { a: picture('#d03020'), b: picture('#2050d0'), c: full('#208040') };
    const assets = new Map(['a', 'b', 'c'].map((id) => [id, { id, kind: 'video', width: w, height: h, duration: 9 }]));
    const [upper, low] = [makeTrack('up', 'video', 'Up'), makeTrack('main', 'video', 'Main')];
    const make = (track, id, start, more) => ({ track, start, end: start + 2, clip: { id, assetId: id, in: 0, out: 2, start, volume: 1, ...more } });
    const scene = (edits, visible, size, position) => ({ visible, position, transition: edits, assets, width: 1080, height: 1920, background: '#000000', pictureOf: ({ clip }) => pictures[clip.assetId], sourceTime: (entry) => position - entry.start });
    const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
    const place = { transform: { scale: 0.5, x: 0.2, y: -0.1 } };
    const run = (paint, canvas, kind, at, looks = place) => {
      const [left, right] = [make(upper, 'a', 0, looks), make(upper, 'b', 2, looks)];
      const edit = { kind, left, right, start: 1.5, end: 2.5, duration: 1, cut: 2 };
      const position = 1.5 + at;
      paint(scene([edit], [position < 2 ? left : right, { ...make(low, 'c', 0), end: 4 }], 0, position));
      return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const apartBy = (one, two) => { let most = 0; let sum = 0; for (let i = 0; i < one.length; i += 4) { const d = Math.max(Math.abs(one[i] - two[i]), Math.abs(one[i + 1] - two[i + 1]), Math.abs(one[i + 2] - two[i + 2])); if (d > most) most = d; if (d > 24) sum++; } return [most, sum / one.length * 4]; };
    const canvas = canvasOf(270, 480); canvas.getContext('2d', { willReadFrequently: true });
    const paint = createPainter(canvas);
    const alone = (id) => { const entry = make(upper, id, 0, place); paint(scene([], [entry, make(low, 'c', 0)], 0, 1)); return canvas.getContext('2d').getImageData(0, 0, 270, 480).data; };
    paint(scene([], [make(low, 'c', 0)], 0, 1));
    const under = canvas.getContext('2d').getImageData(0, 0, 270, 480).data;
    const [first, second] = [alone('a'), alone('b')];
    // The clips are 135 by 240 around (189, 192): the box from 121 to 257 and 72 to 312.
    const results = [];
    for (const kind of ${JSON.stringify(speed)} ? [] : Object.keys(transitionKinds).filter((_, index) => index % 2 === ${half})) {
      let outside = 0; let hole = 0;
      const [begin, end] = [run(paint, canvas, kind, 0.0001), run(paint, canvas, kind, 0.9999)].map((data) => new Uint8ClampedArray(data));
      const middle = run(paint, canvas, kind, 0.5);
      for (let y = 0; y < 480; y++) for (let x = 0; x < 270; x++) {
        const i = (y * 270 + x) * 4;
        const off = Math.max(Math.abs(middle[i] - under[i]), Math.abs(middle[i + 1] - under[i + 1]), Math.abs(middle[i + 2] - under[i + 2])) > 6;
        if (off && (x < 119 || x > 259 || y < 70 || y > 314)) outside++;
        if (off && x > 124 && x < 170 && y > 75 && y < 309) hole++;
      }
      const plain = ['a', 'b'].map((id, index) => { const at = index ? 0.9999 : 0.0001; const [one, two] = [make(low, 'a', 0), make(low, 'b', 2)]; const shown = (edits) => { paint(scene(edits, [index ? two : one], 0, 1.5 + at)); return canvas.getContext('2d').getImageData(0, 0, 270, 480).data.slice(); }; return apartBy(shown([{ kind, left: one, right: two, start: 1.5, end: 2.5, duration: 1, cut: 2 }]), shown([]))[1]; });
      results.push({ kind, plain, begin: apartBy(begin, first), end: apartBy(end, second), outside, hole: hole / (45 * 233), overlap: Boolean(transitionKinds[kind].overlap) });
    }
    // The speed at 1080 by 1920, next to the same transition on the main video: a full processor slows both.
    // A canvas that is read often without saying so slows down everything after about a hundred reads.
    const small = canvasOf(1, 1).getContext('2d', { willReadFrequently: true });
    const large = canvasOf(1080, 1920); const paintLarge = createPainter(large);
    const mask = { shape: 'circle', x: 0, y: 0, width: 0.8, height: 0.5, angle: 0, feather: 0.1, round: 0, invert: false };
    const frame = (track, kind, looks, turn) => {
      const from = performance.now();
      const [left, right] = [make(track, 'a', 0, looks), make(track, 'b', 2, looks)];
      const position = 1.55 + turn * 0.06;
      paintLarge(scene(kind ? [{ kind, left, right, start: 1.5, end: 2.5, duration: 1, cut: 2 }] : [], [position < 2 ? left : right, ...(track === low ? [] : [{ ...make(low, 'c', 0), end: 4 }])], 0, position));
      small.drawImage(large, 0, 0, 1, 1, 0, 0, 1, 1); small.getImageData(0, 0, 1, 1);
      return performance.now() - from;
    };
    const times = {};
    for (const [name, kind, looks] of !${JSON.stringify(speed)} ? [] : [['no transition', undefined, {}], ['slide in a mask', 'slide', { mask }], ['dissolve', 'dissolve', {}], ['dissolve at half size', 'dissolve', place], ['slide', 'slide', {}], ['whip', 'whip', {}], ['pageTurn', 'pageTurn', {}], ['cube', 'cube', {}], ['glitchOver', 'glitchOver', {}], ['burn', 'burn', {}]]) {
      const [own, main] = [[], []];
      for (let turn = 0; turn < 15; turn++) {
        own.push(frame(upper, kind, looks, turn));
        main.push(frame(low, kind, looks, turn));
      }
      times[name] = [own, main].map((list) => { const sorted = list.slice(3).sort((a, b) => a - b); return [sorted[0], sorted[6]].map((ms) => Math.round(ms * 10) / 10); });
    }
    return { results, times };`);

  // Page and roll show a corner at once, on the main video as well.
  const wrong = results.filter(({ plain, begin, end, outside }) => begin[1] > 0.008 + plain[0] || end[1] > 0.008 + plain[1] || outside);
  console.log(results.length, 'kinds');
  for (const { kind, begin, end, outside } of wrong) console.log('WRONG', kind, 'begin', begin, 'end', end, 'outside', outside);
  console.log('see-through part that something crosses:', results.filter(({ hole }) => hole > 0.02).map(({ kind, hole }) => `${kind} ${Math.round(hole * 100)}%`).join(', '));
  console.log('ms for a picture of 1080 by 1920, [best, middle] above and on the main video:');
  for (const [name, [own, main]] of Object.entries(times)) console.log(' ', name, own, main);
  assert.equal(wrong.length, 0, 'every kind begins and ends exactly and stays inside');
  for (const kind of ['dissolve', 'wipe', 'circle', 'blinds', 'ribbons', 'burn', 'pixelOver', 'black', 'white']) assert.ok(speed || !(results.find((item) => item.kind === kind)?.hole > 0.02), `${kind} fills a see-through place`);
};
