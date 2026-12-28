const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PUB = path.join(__dirname, 'public');
const ROOT = fs.existsSync(PUB) ? PUB : __dirname; // also works if all files are uploaded without folders
const FILES = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/net.js': ['net.js', 'text/javascript'] };

const server = http.createServer((req, res) => {
  const f = FILES[req.url.split('?')[0]];
  if (!f) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': f[1] + '; charset=utf-8' });
  fs.createReadStream(path.join(ROOT, f[0])).pipe(res);
});

const wss = new WebSocketServer({ server, maxPayload: 2048 });
let nextId = 1;
const send = (room, from, msg) => {
  const data = JSON.stringify(msg);
  wss.clients.forEach(c => { if (c !== from && c.room === room && c.readyState === 1) c.send(data); });
};
wss.on('connection', (ws, req) => {
  ws.id = nextId++;
  ws.room = (new URL(req.url, 'http://x').searchParams.get('room') || 'lobby').slice(0, 20);
  ws.on('error', () => {});
  ws.on('message', raw => {
    try {
      const m = JSON.parse(raw);
      if (![m.x, m.y, m.z, m.r].every(Number.isFinite)) return;
      const col = v => /^#[0-9a-f]{6}$/i.test(v) ? v : '#f5cd30';
      send(ws.room, ws, { id: ws.id, x: m.x, y: m.y, z: m.z, r: m.r, skin: col(m.skin), shirt: col(m.shirt), pants: col(m.pants), arms: col(m.arms) });
    } catch (e) {}
  });
  ws.on('close', () => send(ws.room, ws, { id: ws.id, gone: true }));
});
server.listen(process.env.PORT || 3000, () => console.log('Dedonni server running'));
