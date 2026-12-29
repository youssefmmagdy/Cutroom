// A stand-in for the internet on this computer, for the tests. `answers` holds what it says to each address.
const http = require('node:http');

async function standIn(t) {
  const answers = new Map();
  const asked = [];
  const server = http.createServer((request, response) => {
    asked.push({ url: request.url, headers: request.headers });
    const answer = answers.get(request.url);
    if (!answer) { response.writeHead(404); response.end(); return; }
    if (answer.cut) { response.writeHead(200, { 'content-length': answer.data.length }); response.write(answer.data.subarray(0, answer.cut)); setTimeout(() => response.destroy(), 30); return; }
    response.writeHead(200, { 'content-length': answer.data.length });
    response.end(answer.data);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const stop = () => new Promise((done) => { server.closeAllConnections(); server.close(done); });
  t.after(stop);
  return { answers, asked, stop, url: `http://127.0.0.1:${server.address().port}/` };
}
module.exports = { standIn };
