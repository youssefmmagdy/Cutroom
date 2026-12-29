// Draws the texts and shapes of a project the way the preview does, on a page nobody sees, so a test can compare them with an export.
const { BrowserWindow } = require('electron');
const fs = require('node:fs');
const { evaluate } = require('../src/renderer/project-model.js');

let page;
async function drawPreview({ tracks, captions = [], captionShow, canvas, time, back = '#3c78a0', hits, destination }) {
  const { width, height } = canvas;
  if (!page) {
    page = new BrowserWindow({ show: false, width: 800, height: 600, frame: false, webPreferences: { offscreen: { deviceScaleFactor: 1 }, sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    await page.loadURL('cutroom://editor/text-page.html');
    page.webContents.debugger.attach('1.3');
  }
  const { titles } = evaluate({ tracks, captions, width, height });
  const tools = page.webContents.debugger;
  await tools.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const seen = await page.webContents.executeJavaScript(`(async () => {
    const { createTextBlock, reachFont } = await import('./text-layer.js');
    const { normalizeCaptionAppearance } = await import('./caption-styles.js');
    const { drawnCaption } = await import('./caption-second.js');
    const stage = document.getElementById('stage');
    Object.assign(stage.style, { width: '${width}px', height: '${height}px', willChange: 'transform' });
    document.body.style.background = '${back}';
    stage.replaceChildren();
    for (const item of ${JSON.stringify([...titles, ...captions.map((cue) => ({ ...cue, layer: 999 }))])}) {
      if (${time} < item.start || ${time} >= item.end) continue;
      const appearance = normalizeCaptionAppearance(item.appearance);
      await reachFont(appearance.font);
      if (appearance.second?.font) await reachFont(appearance.second.font);
      await Promise.all([appearance.font, 'Noto Sans Arabic'].map((font) => document.fonts.load('700 20px "' + font + '"', item.text || 'a').catch(() => {})));
      const block = createTextBlock();
      block.element.style.zIndex = item.layer;
      stage.append(block.element);
      block.paint(drawnCaption(item, appearance, ${JSON.stringify(captionShow)}), appearance, ${time} - item.start);
    }
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    // With hits, a step in pixels: the box around each text, and which text the mouse finds at every step.
    if (!${hits ?? 0}) return;
    const blocks = [...stage.children];
    const boxOf = (block) => { const { left, top, right, bottom } = (block.querySelector('.caption-bounds') ?? block.querySelector('.caption-text') ?? block).getBoundingClientRect(); return [left, top, right, bottom]; };
    const found = [];
    for (let y = 0; y < ${height}; y += ${hits ?? 1}) found.push(Array.from({ length: Math.ceil(${width} / ${hits ?? 1}) }, (_, x) => blocks.indexOf(document.elementFromPoint(x * ${hits ?? 1}, y)?.closest('#stage > *'))));
    return { boxes: blocks.map(boxOf), found };
  })()`);
  if (seen) fs.writeFileSync(`${destination}.json`, JSON.stringify(seen));
  const { data } = await tools.sendCommand('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
  fs.writeFileSync(destination, Buffer.from(data, 'base64'));
}
module.exports = { drawPreview };
