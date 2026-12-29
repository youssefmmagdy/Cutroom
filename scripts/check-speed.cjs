// How smooth the app stays while a project grows: node scripts/look.cjs scripts/check-speed.cjs [sizes=3,100,160] [rest=1200] [turns=3]
// For each number of clips it prints the pictures a second while playing, and how long a split and a zoom step take until they are seen:
// the middle and the best of some turns. In the first seconds the app looks at all fonts of the computer; rest=10000 waits until that is over.
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const samples = [['basalt', 'Basalt coast.mp4', 16.8], ['surf', 'Atlantic surf.mp4', 9.6], ['headland', 'Golden headland.mp4', 11.5]];
const sources = samples.map(([sampleKey, name, duration]) => ({ id: `sample-${sampleKey}`, name, duration, kind: 'video', width: 1920, height: 1080, fps: 30, sampleRate: 48000, hasAudio: true, sample: true, missing: false, sampleKey }));
const row = (id, kind, name, clips) => ({ id, kind, name, locked: false, hidden: false, muted: false, clips });

// The format of the version that is looked at. A project of an older one would be saved as a new file.
const formatOf = (app = path.join(__dirname, '..')) => Number(/projectVersion = (\d+)/.exec(fs.readFileSync(path.join(app, 'src/main/index.cjs'), 'utf8'))[1]);

// A project of the bundled videos: two seconds for each clip, with captions, texts and sounds in proportion.
function bigProject({ clips = 160, captions = Math.min(100, Math.round(clips * 0.8)), titles = Math.round(clips / 6), sounds = Math.round(clips / 6), name = `Clips ${clips}`, version = formatOf() } = {}) {
  const seconds = clips * 2;
  const spread = (count, make) => Array.from({ length: count }, (_, index) => make(index, index * seconds / count, seconds / count));
  const from = (index) => (index % 6) + 0.2;
  return { version, position: seconds / 2, sources, project: { name, items: sources.map(({ id }) => id), tracks: [
    row(randomUUID(), 'title', 'Titles', spread(titles, (index, start, room) => ({ id: randomUUID(), start, in: 0, out: Math.min(3, room * 0.8), text: `Title ${index + 1}`, appearance: { style: 'classic', layout: { scale: 120, x: 50, y: 30, alignment: 5 } } }))),
    row('main', 'video', 'Main video', spread(clips, (index) => ({ id: randomUUID(), assetId: sources[index % 3].id, in: from(index), out: from(index) + 2, volume: 1, muted: false }))),
    row('a1', 'audio', 'Audio 1', spread(sounds, (index, start, room) => ({ id: randomUUID(), assetId: sources[index % 3].id, start, in: 0.2, out: 0.2 + Math.min(4, room * 0.8), volume: 0.5, muted: false })))
  ], canvas: { mode: 'source', width: 1920, height: 1080, background: '#000000' }, rippleOthers: false, transitions: [],
  captions: spread(captions, (index, start, room) => ({ id: randomUUID(), start, end: start + room * 0.9, text: `A caption with some words ${index + 1}` })),
  captionLanguage: 'auto', captionStyle: 'classic', captionLayout: { scale: 100, x: 50, y: 93, alignment: 2 } } };
}

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

module.exports = async ({ js, open, key, wait, data, options, root }) => {
  for (const clips of (options.sizes ?? '3,100,160').split(',').map(Number)) {
    const file = path.join(data, `clips-${clips}.cutroom`);
    fs.writeFileSync(file, JSON.stringify(bigProject({ clips, version: formatOf(root) })));
    await open(file);
    await wait(Number(options.rest ?? 1200));
    await js(`document.getElementById('play').click()`);
    await wait(500);
    const gaps = JSON.parse(await js(`const gaps = []; let last = performance.now(); for (const end = last + 2500; last < end;) { await new Promise(requestAnimationFrame); const now = performance.now(); gaps.push(now - last); last = now; } return JSON.stringify(gaps);`));
    await js(`document.getElementById('play').click(); document.activeElement?.blur()`);
    // The time from the start of an action until the picture after it is on screen.
    const seen = `await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));`;
    const times = { split: [], zoom: [] };
    for (let turn = 0; turn < Number(options.turns ?? 3); turn++) {
      await js(`window.lookTime = 0; document.addEventListener('keydown', async () => { const start = performance.now(); ${seen} window.lookTime = performance.now() - start; }, { capture: true, once: true })`);
      key('s');
      for (let i = 0; i < 40 && !times.split[turn]; i++) { await wait(50); times.split[turn] = await js('return window.lookTime'); }
      key('Right'); key('Right'); await wait(150);
      times.zoom.push(await js(`const start = performance.now(); document.getElementById('zoom-in').click(); ${seen} return performance.now() - start;`));
    }
    console.log(`${String(clips).padStart(4)} clips: ${(gaps.length / 2.5).toFixed(0).padStart(3)} pictures a second (longest wait ${Math.max(...gaps).toFixed(0)} ms), split ${middle(times.split).toFixed(0)} ms (best ${Math.min(...times.split).toFixed(0)}), zoom ${middle(times.zoom).toFixed(0)} ms (best ${Math.min(...times.zoom).toFixed(0)})`);
  }
};
module.exports.bigProject = bigProject;
