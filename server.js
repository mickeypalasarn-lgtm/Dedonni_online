const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PUB = path.join(__dirname, 'public');
const ROOT = fs.existsSync(PUB) ? PUB : __dirname;
const FILES = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/net.js': ['net.js', 'text/javascript'] };
const server = http.createServer((req, res) => {
  const f = FILES[req.url.split('?')[0]];
  if (!f) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': f[1] + '; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(path.join(ROOT, f[0])).pipe(res);
});
const wss = new WebSocketServer({ server, maxPayload: 300000 });
let nextId = 1;
const out = (c, m) => c.readyState === 1 && c.send(JSON.stringify(m));
const others = ws => [...wss.clients].filter(c => c !== ws && c.room === ws.room);
wss.on('connection', (ws, req) => {
  ws.id = nextId++;
  ws.room = (new URL(req.url, 'http://x').searchParams.get('room') || 'lobby').slice(0, 20);
  ws.lastChat = 0;
  out(ws, { t: 'hi', id: ws.id, now: Date.now() });
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || !['pos', 'parts', 'look', 'chat', 'voice', 'rtc', 'hit', 'ping'].includes(m.t)) return;
    m.id = ws.id;
    if (m.t === 'ping') return out(ws, { t: 'pong', at: m.at, now: Date.now() });
    if (m.t === 'chat') {
      if (Date.now() - ws.lastChat < 700) return;
      ws.lastChat = Date.now();
      m.text = String(m.text || '').slice(0, 120);
      m.name = String(m.name || 'Player').slice(0, 16);
    }
    others(ws).forEach(c => { if ((m.t !== 'rtc' && m.t !== 'hit') || c.id === m.to) out(c, m); });
  });
  ws.on('close', () => others(ws).forEach(c => out(c, { t: 'gone', id: ws.id })));
});
// remove players whose connection silently died
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 10000);
server.listen(process.env.PORT || 3000, () => console.log('Dedonni server running'));
