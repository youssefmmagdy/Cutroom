// Shows pictures the way the preview does, on a page nobody sees, at several moments one after another. A test compares them with an export.
const { BrowserWindow } = require('electron');
const fs = require('node:fs');
const { drawnTransitions, evaluate } = require('../src/renderer/project-model.js');

async function drawMoving({ tracks, canvas, assets, times, walk, transitions = [], destination }) {
  const { width, height } = canvas;
  const page = new BrowserWindow({ show: false, width: 400, height: 300, webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  try {
    await page.loadURL('cutroom://editor/text-page.html');
    page.webContents.debugger.attach('1.3');
    await page.webContents.debugger.sendCommand('Page.enable');
    await page.webContents.debugger.sendCommand('Page.setBypassCSP', { enabled: true });
    await page.loadURL('cutroom://editor/text-page.html');
    const { entries } = evaluate({ tracks, captions: [], width, height });
    const list = assets.map(([id, { kind, width, height, duration, moving, transparent, file }]) => [id, { id, name: id, kind, width, height, duration, moving, transparent, preview: `cutroom://editor/files/${encodeURIComponent(file)}` }]);
    const seen = await page.webContents.executeJavaScript(`(async () => {
      const { createPicturePreview } = await import('./picture-preview.js');
      const canvas = document.createElement('canvas');
      const issues = [];
      const preview = createPicturePreview(canvas, document.createElement('div'), async () => {}, (issue) => { if (issue) issues.push(issue); });
      preview.setTimeline(${JSON.stringify(entries)}, new Map(${JSON.stringify(list)}), ${width}, ${height}, 1000, ${JSON.stringify(drawnTransitions({ tracks, transitions }, new Map(assets)))});
      const pictures = [];
      const waits = [];
      for (const time of ${JSON.stringify(times)}) {
        const begin = performance.now();
        preview.update(time, false);
        // Still pictures load on their own. Until all are there the preview draws nothing, and the canvas is see-through.
        const empty = () => !canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3];
        for (let turn = 0; turn < 400 && (turn < 2 || preview.waiting || empty()); turn++) await new Promise((done) => setTimeout(done, 5));
        waits.push(performance.now() - begin);
        pictures.push(Array.from(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data));
      }
      // Goes through a whole file, forwards and backwards, and notes the most it holds.
      let walked;
      if (${JSON.stringify(walk ?? null)}) {
        const { openMoving } = await import('./moving-pictures.js');
        const file = await openMoving(new Uint8Array(await (await fetch(new Map(${JSON.stringify(list)}).get(${JSON.stringify(walk ?? '')}).preview)).arrayBuffer()));
        const total = file.ends.length;
        walked = { pictures: total, most: 0 };
        for (const [way, order] of [['forwards', [...Array(total).keys()]], ['backwards', [...Array(20).keys()].map((index) => total - 1 - index)]]) {
          const begin = performance.now();
          for (const index of order) { await file.load(index); file.now(index); walked.most = Math.max(walked.most, file.held); }
          walked[way] = Math.round((performance.now() - begin) / order.length);
        }
        file.close();
      }
      return { walked, pictures, waits, issues, width: canvas.width, height: canvas.height };
    })()`);
    fs.writeFileSync(destination, JSON.stringify(seen));
  } finally { page.destroy(); }
}
module.exports = { drawMoving };
