// The small windowless program Claude or Codex starts. It passes their requests to the open Cutroom window.
const { app } = require('electron');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('./claude-protocol.cjs');
const { pipeName } = require('./claude-setup.cjs');

app.disableHardwareAcceleration();
app.setPath('userData', path.join(os.tmpdir(), 'cutroom-claude-helper'));

const closed = 'Cutroom is not open, or its connection to other apps is off. Ask the user to open Cutroom, then try again. If it is open, they can press "AI chat" at the top, then "Use the Claude app or Codex", and then Connect.';
let link;
let client = 'Claude';
let count = 0;
const waiting = new Map();

function connect() {
  link ??= new Promise((resolve) => {
    const socket = net.connect(pipeName());
    let pending = '';
    socket.setEncoding('utf8');
    socket.once('connect', () => { socket.write(`${JSON.stringify({ hello: client })}\n`); resolve(socket); });
    socket.on('data', (data) => {
      const lines = (pending + data).split('\n');
      pending = lines.pop();
      for (const line of lines) {
        const { id, result, error } = JSON.parse(line);
        waiting.get(id)?.(error ? { error } : { result });
        waiting.delete(id);
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => {
      link = undefined;
      for (const answer of waiting.values()) answer({ error: 'Cutroom was closed.' });
      waiting.clear();
      resolve(null);
    });
  });
  return link;
}

async function call(tool, args) {
  const socket = await connect();
  if (!socket) throw new Error(closed);
  const id = ++count;
  const answer = await new Promise((resolve) => { waiting.set(id, resolve); socket.write(`${JSON.stringify({ id, tool, args })}\n`); });
  if (answer.error) throw new Error(answer.error);
  return answer.result;
}

const receive = createServer({ call, version: app.getVersion(), send: (message) => fs.writeSync(1, `${JSON.stringify(message)}\n`),
  started(name) {
    client = name;
    // Keep trying quietly, so Cutroom can show that Claude is there even when it is opened later.
    connect();
    setInterval(connect, 5000);
  } });

// Electron on Windows does not deliver process.stdin events, so read the pipe directly.
const buffer = Buffer.alloc(65536);
let rest = Buffer.alloc(0);
(function read() {
  fs.read(0, buffer, 0, buffer.length, null, (error, size) => {
    if (error || !size) { app.exit(0); return; }
    rest = Buffer.concat([rest, buffer.subarray(0, size)]);
    for (let end; (end = rest.indexOf(10)) >= 0;) {
      const line = rest.subarray(0, end).toString('utf8').trim();
      rest = rest.subarray(end + 1);
      if (line) receive(line);
    }
    read();
  });
})();
