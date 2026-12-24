// Lets the helper programs of Claude and Codex reach this window, over a pipe that only this Windows account can use.
const net = require('node:net');

function createLink({ name, call, changed }) {
  let server;
  let problem = null;
  const clients = new Map();

  function accept(socket) {
    let pending = '';
    socket.setEncoding('utf8');
    socket.on('error', () => {});
    socket.on('close', () => { if (clients.delete(socket)) changed(); });
    socket.on('data', async (data) => {
      const lines = (pending + data).split('\n');
      pending = lines.pop();
      if (pending.length > 32_000_000) { socket.destroy(); return; }
      for (const line of lines) {
        let message;
        try { message = JSON.parse(line); } catch { socket.destroy(); return; }
        if (typeof message?.hello === 'string') { clients.set(socket, message.hello.slice(0, 60)); changed(); continue; }
        const { id, tool, args } = message ?? {};
        Promise.resolve().then(() => call(tool, args ?? {})).then((result) => ({ id, result }), (error) => ({ id, error: error.message || 'Something went wrong in Cutroom.' }))
          .then((answer) => { if (!socket.destroyed) socket.write(`${JSON.stringify(answer)}\n`); });
      }
    });
  }

  async function start() {
    if (server) return;
    const next = net.createServer(accept);
    server = next;
    await new Promise((resolve) => {
      next.once('error', (error) => {
        problem = error.code === 'EADDRINUSE' ? 'Another Cutroom window is already linked. Close it to use this one.' : 'Other apps cannot reach this window. Restart Cutroom.';
        if (server === next) server = undefined;
        resolve();
      });
      next.listen(name, () => { problem = null; resolve(); });
    });
    changed();
  }

  function stop() {
    problem = null;
    server?.close();
    server = undefined;
    for (const socket of clients.keys()) socket.destroy();
    clients.clear();
    changed();
  }

  return { start, stop, status: () => ({ on: Boolean(server), problem, clients: [...new Set(clients.values())] }) };
}

module.exports = { createLink };
