// Runs exports inside Electron, where the drawing engine lives, without showing a window.
// Reads one job per line and answers each with a line.
const { app, net, protocol } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { closePages, renderMovie, renderStill, serveRender } = require('../src/main/render.cjs');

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
  for (const { still, assets, ...job } of JSON.parse(fs.readFileSync(jobs, 'utf8'))) {
    await (still ? renderStill : renderMovie)({ ...job, assets: new Map(assets), advance() {} });
  }
  await closePages();
  fs.writeFileSync(answers, 'done');
  app.exit(0);
}).catch((error) => { console.error(error); app.exit(1); });
