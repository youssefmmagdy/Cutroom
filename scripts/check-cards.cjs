// The cards of the library in the hidden app: what they show, that they move only under the pointer, and how fast they are.
// node scripts/look.cjs scripts/check-cards.cjs [only=results|open|cost|scroll|playing] [types=effects,transitions] [part=0,1]
// Prints one line of JSON for each part. `cost` counts the milliseconds of every picture until the graphics chip is done with it.
const os = require('node:os');

const load = async (wait, time = 1000) => {
  const now = () => os.cpus().reduce((sum, { times }) => { const all = Object.values(times).reduce((a, b) => a + b); return [sum[0] + all - times.idle, sum[1] + all]; }, [0, 0]);
  const from = now(); await wait(time); const to = now();
  return Math.round((to[0] - from[0]) / (to[1] - from[1]) * 100);
};
const tools = `
  const panel = document.getElementById('library-panel');
  const frame = () => new Promise(requestAnimationFrame);
  const pause = (time) => new Promise((done) => setTimeout(done, time));
  const until = async (check, time = 15000) => { for (const end = performance.now() + time; performance.now() < end; await frame()) { const value = check(); if (value) return value; } throw new Error('This never came true: ' + check); };
  const cards = () => [...document.querySelectorAll('.look-card')].filter((card) => !card.hidden);
  const nameOf = (card) => card.querySelector('strong').textContent;
  const artOf = (card) => card.querySelector('.look-art');
  const inView = (card) => { const [a, b] = [card.getBoundingClientRect(), panel.getBoundingClientRect()]; return a.bottom > b.top && a.top < b.bottom; };
  const openTab = async (type) => { document.getElementById('library-media').click(); await frame(); document.getElementById('library-' + type).click(); };
  const drawn = () => { const seen = cards().filter(inView); return seen.length && seen.every((card) => artOf(card).width); };
  // Reading a canvas itself would take it away from the graphics chip, so a small one is read.
  const small = Object.assign(document.createElement('canvas'), { width: 32, height: 20 }).getContext('2d', { willReadFrequently: true });
  const read = (art) => { small.clearRect(0, 0, 32, 20); small.drawImage(art, 0, 0, 32, 20); return small.getImageData(0, 0, 32, 20).data; };
  const apart = (a, b) => { let sum = 0; for (let at = 0; at < a.length; at++) sum += Math.abs(a[at] - b[at]); return Math.round(sum / a.length * 1000) / 1000; };
`;

module.exports = async ({ app, js, mouse, open, options, wait, window }) => {
  const run = (code) => js(`${tools} ${code}`);
  const wants = (name) => !options.only || options.only.split(',').includes(name);
  const say = (name, value) => console.log(`CARDS ${name} ${JSON.stringify(value)}`);
  const memory = () => Math.round(app.getAppMetrics().filter(({ type }) => type === 'GPU' || type === 'Tab').reduce((sum, { memory: { privateBytes, workingSetSize } }) => sum + (privateBytes ?? workingSetSize), 0) / 1024);
  // A real pointer over the card with this number among those in view. Off the cards without one.
  const point = async (index) => {
    const spot = index === undefined ? { x: 700, y: 300 } : await run(`const box = artOf(cards().filter((card) => { const [a, b] = [card.getBoundingClientRect(), panel.getBoundingClientRect()]; return a.top >= b.top + 80 && a.bottom <= b.bottom; })[${index}]).getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 };`);
    mouse('mouseMove', spot.x, spot.y);
  };
  await open();
  // The hidden window never has the focus of Windows. The page is told that it has, so that the keyboard can be tried.
  window.webContents.debugger.attach();
  await window.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });

  if (wants('results')) {
    const result = {};
    for (const type of ['filters', 'effects', 'transitions']) {
      await run(`await openTab('${type}'); await until(drawn); await pause(600);`);
      // The second card of the row: the first filter is the one without any change.
      const card = `cards().filter((card) => { const [a, b] = [card.getBoundingClientRect(), panel.getBoundingClientRect()]; return a.top >= b.top + 80 && a.bottom <= b.bottom; })[1]`;
      const looks = result[type] = JSON.parse(await run(`const all = cards(); const far = all.at(-1); window.cardRest = read(artOf(${card}));
        return JSON.stringify({ name: nameOf(${card}), cards: all.length, drawn: all.filter((one) => artOf(one).width).length, far: artOf(far).width, ${type === 'filters' ? 'plain: apart(read(artOf(all[0])), window.cardRest)' : ''} });`));
      await point(1);
      looks.moves = JSON.parse(await run(`const art = artOf(${card}); const steps = []; let last = window.cardRest; for (let step = 0; step < 6; step++) { await pause(130); const now = read(art); steps.push(apart(now, last)); last = now; } return JSON.stringify(steps);`));
      if (type === 'filters') { await wait(500); looks.over = await run(`const art = artOf(${card}); const now = read(art); await pause(200); return apart(read(art), now);`); }
      await point();
      Object.assign(looks, JSON.parse(await run(`await pause(150); const art = artOf(${card}); const now = read(art); await pause(250); return JSON.stringify({ back: apart(now, window.cardRest), still: apart(read(art), now) });`)));
      // The same with the keyboard.
      looks.keyboard = await run(`const button = ${card}.querySelector('.library-card'); button.focus({ focusVisible: true }); await pause(300); const now = read(artOf(${card})); button.blur(); return apart(now, window.cardRest);`);
      Object.assign(looks, JSON.parse(await run(`const far = cards().at(-1); const first = artOf(cards()[0]); far.scrollIntoView(); await until(() => artOf(far).width); await until(() => !first.width); panel.scrollTop = 0; await until(() => first.width); return JSON.stringify({ comesAndGoes: true });`)));
    }
    result.choice = JSON.parse(await run(`await openTab('effects'); await until(drawn); const art = artOf(cards()[0]); const sea = read(art); const button = (name) => document.querySelector('[data-under=' + name + ']');
      button('mine').click(); await pause(500); const mine = read(art); await openTab('filters'); await until(drawn); const kept = [button('mine').getAttribute('aria-pressed'), button('sea').getAttribute('aria-pressed'), localStorage.getItem('card-pictures')];
      button('sea').click(); await pause(300); return JSON.stringify({ changes: apart(sea, mine), kept });`));
    say('results', result);
  }

  if (wants('open')) {
    const result = { load: await load(wait), first: {}, moves: {} };
    for (const type of ['effects', 'filters', 'transitions', 'effects']) {
      await run(`document.getElementById('library-media').click(); await pause(300);`);
      const times = JSON.parse(await run(`const from = performance.now(); document.getElementById('library-${type}').click(); await until(() => cards().some((card) => artOf(card).width)); const first = performance.now() - from; await until(drawn); read(artOf(cards()[0])); return JSON.stringify([first, performance.now() - from].map(Math.round));`));
      (result.first[type] ??= []).push(times);
      if (type === 'filters') continue;
      await wait(1500);
      for (const index of [0, 1]) {
        await run(`window.cardMoves = undefined; const card = cards().filter((one) => { const [a, b] = [one.getBoundingClientRect(), panel.getBoundingClientRect()]; return a.top >= b.top + 80 && a.bottom <= b.bottom; })[${index}];
          const rest = read(artOf(card)); card.firstElementChild.addEventListener('pointerenter', async () => { const from = performance.now(); await until(() => apart(read(artOf(card)), rest) > 0.05); window.cardMoves = performance.now() - from; }, { once: true });`);
        await point(index);
        (result.moves[type] ??= []).push(Math.round(await run(`return until(() => window.cardMoves)`)));
        await point();
        await wait(200);
      }
    }
    say('open', result);
  }

  // The page's own drawing with a clock that jumps from picture to picture, so that the screen does not hold it up.
  if (wants('cost')) for (const type of (options.types ?? 'effects,transitions').split(',')) {
    const [part, parts] = (options.part ?? '0,1').split(',').map(Number);
    const before = await load(wait);
    const costs = JSON.parse(await run(`await openTab('${type}'); await until(drawn); await pause(1200);
      const costs = {}; const real = window.requestAnimationFrame; const each = 40;
      for (const [index, card] of cards().entries()) {
        if (index % ${parts} !== ${part}) continue;
        const art = artOf(card); if (!art.width || !inView(card)) { card.scrollIntoView({ block: 'nearest' }); await until(() => art.width); }
        let steps = []; window.requestAnimationFrame = (step) => { steps.push(step); return 0; };
        const button = card.firstElementChild; const times = [];
        try {
          button.dispatchEvent(new PointerEvent('pointerenter')); const from = performance.now();
          for (let turn = 0; turn < 9; turn++) { const start = performance.now(); const now = steps; steps = []; for (const step of now) step(from + turn * 1000 / 6); small.drawImage(art, 0, 0, 1, 1, 0, 0, 1, 1); small.getImageData(0, 0, 1, 1); times.push(performance.now() - start); }
        } finally { window.requestAnimationFrame = real; button.dispatchEvent(new PointerEvent('pointerleave')); }
        times.shift(); times.sort((a, b) => a - b); costs[nameOf(card)] = [times[times.length >> 1], times.at(-1)].map((time) => Math.round(time * 10) / 10);
      }
      return JSON.stringify(costs);`));
    const list = Object.entries(costs).sort((a, b) => b[1][0] - a[1][0]);
    say('cost', { type, load: before, cards: list.length, fast: Math.round(list.filter(([, [time]]) => time <= 33).length / list.length * 1000) / 10, middle: list[list.length >> 1][1][0], slowest: Object.fromEntries(list.slice(0, 12)) });
  }

  if (wants('scroll')) {
    const result = { load: await load(wait), memoryBefore: memory() };
    Object.assign(result, JSON.parse(await run(`await openTab('effects'); await until(drawn); await pause(1500); const gaps = []; let most = 0; let last = performance.now(); let empty = 0; let frames = 0;
      const points = () => [...document.querySelectorAll('.look-art')].reduce((sum, { width, height }) => sum + width * height, 0);
      for (let turn = 0; panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2; turn++) { panel.scrollTop += 60; await frame(); const now = performance.now(); gaps.push(now - last); last = now; frames++; if (turn % 10 === 0) { most = Math.max(most, points()); if (!drawn()) empty++; last = performance.now(); } }
      gaps.sort((a, b) => a - b); const at = (part) => Math.round(gaps[Math.floor((gaps.length - 1) * part)]);
      return JSON.stringify({ steps: frames, gaps: { middle: at(0.5), most95: at(0.95), longest: at(1) }, looksNotReady: empty + ' of ' + Math.ceil(frames / 10), cardsMB: Math.round(most * 4 / 1e5) / 10, loopsMB: Math.round(2 * 8 * 336 * 6 * 210 * 4 / 1e5) / 10 });`)));
    result.memoryAfter = memory();
    say('scroll', result);
  }

  if (wants('playing')) {
    const result = { load: await load(wait) };
    await run(`await openTab('effects'); await until(drawn); await pause(1500);`);
    for (const [name, index] of [['alone', undefined], ['with a playing card', 1], ['alone again', undefined], ['with a playing card again', 1]]) {
      await point();
      await js(`document.getElementById('play').click()`);
      await wait(700);
      await point(index);
      result[name] = JSON.parse(await run(`const video = [...document.querySelectorAll('video')].find((one) => !one.paused); const from = video?.getVideoPlaybackQuality(); const gaps = []; let last = performance.now();
        for (const end = last + 2000; last < end;) { await frame(); const now = performance.now(); gaps.push(now - last); last = now; } const to = video?.getVideoPlaybackQuality();
        return JSON.stringify({ pictures: Math.round(gaps.length / 2), longest: Math.round(Math.max(...gaps)), dropped: to ? to.droppedVideoFrames - from.droppedVideoFrames : null });`));
      await js(`document.getElementById('play').click()`);
      await wait(400);
    }
    await point();
    say('playing', result);
  }
};
