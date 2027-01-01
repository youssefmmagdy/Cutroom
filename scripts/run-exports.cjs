// Runs exports inside Electron, where the drawing engine lives, without showing a window.
// Reads one job per line and answers each with a line.
// A mistake is told in words. Without this Electron opens an error window on the screen of the person at this computer.
process.on('uncaughtException', (error) => { console.error(error); process.exit(1); });
const { app, net, protocol } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { closePages, renderClear, renderMovie, renderStill, serveRender } = require('../src/main/render.cjs');
const { drawPart } = require('../src/main/compounds.cjs');
const { drawPreview } = require('./draw-preview.cjs');
const { drawMoving } = require('./draw-moving.cjs');

protocol.registerSchemesAsPrivileged([{ scheme: 'cutroom', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const pages = path.join(__dirname, '../src/renderer');
  protocol.handle('cutroom', (request) => {
    const { pathname } = new URL(request.url);
    // Fonts that a test calls loaded lie beside its jobs.
    if (pathname.startsWith('/font-files/')) { const file = path.join(path.dirname(JSON.parse(process.env.CUTROOM_TEST).jobs), pathname); return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response(null, { status: 404 }); }
    if (pathname.startsWith('/files/')) return net.fetch(pathToFileURL(decodeURIComponent(pathname.slice(7))).href);
    return pathname.startsWith('/render/') ? serveRender(request) : net.fetch(pathToFileURL(path.join(pages, pathname)).href);
  });
  const { jobs, answers } = JSON.parse(process.env.CUTROOM_TEST);
  for (const { still, inside, preview, times, clear, assets, ...job } of JSON.parse(fs.readFileSync(jobs, 'utf8'))) {
    const common = { assets: new Map(assets), advance() {} };
    // The inside of a compound clip chooses its own kind of file.
    if (inside) fs.copyFileSync(await drawPart({ ...common, name: 'Part', project: inside, fps: job.fps, size: job.size, folder: path.dirname(job.destination) }), job.destination);
    else if (times) await drawMoving({ ...job, assets, times });
    else if (clear) await renderClear({ ...job, ...common, part: clear });
    else if (preview) await drawPreview(job);
    else await (still ? renderStill : renderMovie)({ ...job, ...common });
  }
  await closePages();
  fs.writeFileSync(answers, 'done');
  app.exit(0);
}).catch((error) => { console.error(error); app.exit(1); });
