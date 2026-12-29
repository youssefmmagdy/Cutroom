// Measures every effect, filter and background in the hidden app, all in one run, and prints the numbers as one line of JSON.
// node scripts/look.cjs scripts/check-looks.cjs [type=effects|filters|backgrounds] [ids=a,b] [part=0,2] [across=1]
// across=1 compares each item with all others instead of with its group.
// part=0,2 takes the first half of the groups, so that two runs can share the work.
module.exports = async ({ js, options: { type = 'effects', ids, part = '0,1', across = '' } }) => {
  const answer = await js(`
    const { createPainter } = await import('./picture-painter.js');
    const { effectPresets, filterPresets } = await import('./preset-library.js');
    const { backgrounds } = await import('./background-library.js');
    const { moreEffects } = await import('./effect-library.js'); const { moreFilters } = await import('./filter-library.js'); const { movingEffects } = await import('./effect-painters.js');
    const type = ${JSON.stringify(type)};
    const table = { effects: effectPresets, filters: filterPresets, backgrounds }[type];
    const wanted = ${JSON.stringify(ids?.split(',') ?? null)} ?? Object.keys(table).filter((id) => id !== 'adjust');
    const [part, parts] = [${part}]; const groups = [...new Set(wanted.map((id) => table[id].group))]; const mine = wanted.filter((id) => groups.indexOf(table[id].group) % parts === part);
    // A bright scene with sky, sun, hills, skin, a row of greys and fine lines.
    const [w, h] = [540, 960];
    const picture = new OffscreenCanvas(w, h);
    const c = picture.getContext('2d');
    const sky = c.createLinearGradient(0, 0, 0, 520); [[0, '#2f86e0'], [0.7, '#a8d8f5'], [1, '#ffe9c4']].forEach(([at, color]) => sky.addColorStop(at, color));
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    const round = (x, y, rx, ry, color) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
    round(420, 130, 46, 46, '#fff8dc'); round(90, 560, 260, 120, '#3f8f4f'); round(430, 580, 260, 130, '#74b23f'); c.fillStyle = '#2c6b3a'; c.fillRect(0, 580, w, 380);
    round(270, 470, 105, 135, '#4a2c1c'); round(270, 490, 84, 112, '#d9a17c'); round(238, 470, 10, 7, '#221510'); round(302, 470, 10, 7, '#221510'); round(270, 545, 28, 9, '#b3453f'); c.fillStyle = '#c8262e'; c.fillRect(130, 610, 280, 200);
    for (let step = 0; step < 9; step++) { c.fillStyle = 'rgb(' + [step, step, step].map((v) => v * 31.8) + ')'; c.fillRect(step * 60, 850, 60, 50); }
    c.fillStyle = '#fff'; for (let line = 0; line < 12; line++) c.fillRect(30, 640 + line * 14, 80, 5); round(470, 700, 40, 40, '#f5b301'); round(470, 790, 34, 34, '#7a3fd0');
    const stage = document.createElement('canvas'); const glass = document.createElement('canvas');
    const [solid, clear] = [createPainter(stage, { smoothing: 'medium' }), createPainter(glass, { smoothing: 'medium', clear: true })];
    const small = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); small.imageSmoothingQuality = 'high';
    const [sw, sh] = [54, 96]; const half = document.createElement('canvas'); const halves = half.getContext('2d');
    // The picture in few points. Halving first makes every point an average of what it stands for.
    const read = (canvas) => { let from = canvas; if (canvas.width > 4 * sw) { Object.assign(half, { width: 4 * sw, height: 4 * sh }); halves.imageSmoothingQuality = 'high'; halves.drawImage(canvas, 0, 0, 4 * sw, 4 * sh); from = half; }
      Object.assign(small.canvas, { width: sw, height: sh }); small.imageSmoothingQuality = 'high'; small.drawImage(from, 0, 0, sw, sh); return small.getImageData(0, 0, sw, sh).data; };
    const assets = new Map([['0', { id: '0', kind: 'image', width: w, height: h }]]);
    const place = (more) => ({ x: 0, y: 0, scale: 1, tall: 1, angle: 0, opacity: 1, fit: 'fill', left: 0, top: 0, right: 0, bottom: 0, ...more });
    function draw(paint, canvas, id, { time = 1.3, size = [270, 480], force = 1, transform } = {}) {
      if (canvas.width !== size[0]) Object.assign(canvas, { width: size[0], height: size[1] });
      const length = table[id]?.length ?? 4;
      const shown = type === 'backgrounds' ? place({ scale: 0.5 }) : place(transform);
      const visible = [{ track: { id: 'v', kind: 'video' }, clip: { id: '0', assetId: '0', in: 0, out: length, transform: shown }, start: 0, end: length }];
      if (id && type !== 'backgrounds') visible.unshift({ track: { id: 'l', kind: type === 'filters' ? 'filter' : 'effect' }, clip: { id: 'l', preset: id, intensity: force, in: 0, out: length }, start: 0, end: length });
      paint({ assets, width: 1080, height: 1920, position: Math.min(time, length * 0.999), visible, sourceTime: () => 0, background: type === 'backgrounds' && id ? id : '#000000', pictureOf: () => ({ image: picture, width: w, height: h }) });
    }
    const apart = (a, b, every = 4) => { let sum = 0; for (let at = 0; at < a.length; at++) if (at % 4 < 3) sum += Math.abs(a[at] - b[at]); return sum / (a.length * 0.75); };
    // The same for the points that differ most, three in a hundred, because snow or a small sign changes only a few.
    const clearly = (a, b) => { const most = []; for (let at = 0; at < a.length; at += 4) most.push(Math.max(Math.abs(a[at] - b[at]), Math.abs(a[at + 1] - b[at + 1]), Math.abs(a[at + 2] - b[at + 2]))); most.sort((one, other) => other - one); const count = Math.round(most.length * 0.03); return most.slice(0, count).reduce((sum, value) => sum + value, 0) / count; };
    draw(solid, stage, null); const plain = read(stage);
    // The looks from before this library was filled stay as they are, so only pairs with a newer one count.
    const isNew = (id) => type === 'backgrounds' ? id !== 'blur' : Object.hasOwn(type === 'filters' ? moreFilters : moreEffects, id);
    const results = {}; const shots = {}; const took = {}; let from = performance.now(); const passed = (name) => { took[name] = Math.round(performance.now() - from); from = performance.now(); };
    const moments = (id) => table[id].length ? [0.2, 0.45, 0.8].map((part) => part * table[id].length) : type === 'filters' ? [1] : [0.35, 1.3, 2.6];
    for (const id of mine) {
      const result = results[id] = { group: table[id].group, fresh: isNew(id), ...(movingEffects.has(id) && { moves: true }) };
      try {
        shots[id] = moments(id).map((time) => { draw(solid, stage, id, { time }); return read(stage); });
        result.changes = Math.max(...shots[id].map((shot) => clearly(shot, plain)));
        draw(solid, stage, id, { time: moments(id)[0] }); result.again = apart(read(stage), shots[id][0]);
        if (type !== 'backgrounds') {
          if (type === 'filters' || table[id].adjustable) { draw(solid, stage, id, { force: 0 }); result.off = apart(read(stage), plain); }
          // Around a small picture nothing may appear, unless the effect moves the picture there.
          draw(clear, glass, id, { transform: { scale: 0.4 }, time: moments(id).at(-1) * 0.5 });
          const seen = read(glass); let around = 0; for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (x < 12 || x > sw - 13 || y < 24 || y > sh - 25) around = Math.max(around, seen[(y * sw + x) * 4 + 3]);
          result.around = around;
        }
      } catch (error) { result.error = error.message.slice(0, 300); }
    }
    passed('looks');
    // The same moment in two sizes.
    const big = {};
    for (const size of [[1080, 1920], [2160, 3840]]) for (const id of mine) { draw(solid, stage, id, { size, time: moments(id)[1] ?? 1 }); const shot = read(stage); if (big[id]) results[id].sizes = apart(big[id], shot); else big[id] = shot; }
    passed('sizes');
    // How long one picture takes, the shortest of a few turns. Color grids and still backgrounds are worked out once and kept.
    // Asking the canvas itself for its points would make the browser draw it without the graphics chip from then on.
    const point = (canvas) => { small.drawImage(canvas, 0, 0, 1, 1, 0, 0, 1, 1); small.getImageData(0, 0, 1, 1); };
    for (let turn = 0; turn < 3; turn++) for (const id of mine) { if (type !== 'effects') { draw(solid, stage, id, { size: [1080, 1920] }); point(stage); } const start = performance.now(); draw(solid, stage, id, { size: [1080, 1920], time: 1 + turn * 0.033 }); point(stage); results[id].time = Math.min(results[id].time ?? 1e9, performance.now() - start); }
    passed('speed');
    // The two most alike of each group.
    const close = [];
    for (const [index, one] of mine.entries()) for (const other of mine.slice(index + 1)) if ((${JSON.stringify(across)} || results[one].group === results[other].group) && (isNew(one) || isNew(other)) && shots[one] && shots[other]) close.push([Math.max(...shots[one].map((shot, at) => clearly(shot, shots[other][at] ?? shots[other][0]))), one, other]);
    close.sort((a, b) => a[0] - b[0]);
    return JSON.stringify({ took, results, close: close.slice(0, 25) });`);
  console.log(`LOOKS ${answer}`);
};
