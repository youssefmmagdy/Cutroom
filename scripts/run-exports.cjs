// Runs exports inside Electron, where the drawing engine lives, without showing a window.
// Reads one job per line and answers each with a line.
// A mistake is told in words. Without this Electron opens an error window on the screen of the person at this computer.
process.on('uncaughtException', (error) => { console.error(error); process.exit(1); });
const { app, net, protocol } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { closePages, renderMovie, renderStill, serveRender } = require('../src/main/render.cjs');
const { drawPart } = require('../src/main/compounds.cjs');
const { drawPreview } = require('./draw-preview.cjs');

protocol.registerSchemesAsPrivileged([{ scheme: 'cutroom', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const pages = path.join(__dirname, '../src/renderer');
  protocol.handle('cutroom', (request) => {
    const { pathname } = new URL(request.url);
    return pathname.startsWith('/render/') ? serveRender(request) : net.fetch(pathToFileURL(path.join(pages, pathname)).href);
  });
  const { jobs, answers } = JSON.parse(process.env.CUTROOM_TEST);
  for (const { still, inside, preview, assets, ...job } of JSON.parse(fs.readFileSync(jobs, 'utf8'))) {
    const began = Date.now();
    const common = { assets: new Map(assets), advance() {} };
    // The inside of a compound clip chooses its own kind of file.
    if (inside) fs.copyFileSync(await drawPart({ ...common, name: 'Part', project: inside, fps: job.fps, folder: path.dirname(job.destination) }), job.destination);
    else if (preview) await drawPreview(job);
    else await (still ? renderStill : renderMovie)({ ...job, ...common });
    if (process.env.CUTROOM_TIMES) fs.appendFileSync(process.env.CUTROOM_TIMES, `${preview ? 'preview' : still ? 'still' : 'movie'} ${Date.now() - began}\n`);
  }
  await closePages();
  fs.writeFileSync(answers, 'done');
  app.exit(0);
}).catch((error) => { console.error(error); app.exit(1); });
