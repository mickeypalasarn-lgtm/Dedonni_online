const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PUB = path.join(__dirname, 'public');
const ROOT = fs.existsSync(PUB) ? PUB : __dirname;
const FILES = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/net.js': ['net.js', 'text/javascript'], '/studio-skin.js': ['studio-skin.js', 'text/javascript'], '/studio-skin.css': ['studio-skin.css', 'text/css'], '/games.js': ['games.js', 'text/javascript'], '/friends.js': ['friends.js', 'text/javascript'], '/home.js': ['home.js', 'text/javascript'], '/account.js': ['account.js', 'text/javascript'], '/social.js': ['social.js', 'text/javascript'], '/loading.js': ['loading.js', 'text/javascript'], '/thumb-disaster.jpg': ['thumb-disaster.jpg', 'image/jpeg'], '/thumb-sword.jpg': ['thumb-sword.jpg', 'image/jpeg'], '/thumb-none.jpg': ['thumb-none.jpg', 'image/jpeg'] };
const crypto = require('crypto');
const db = require('./db');
const games = {}, users = {};
const store = () => db.save('games', games);
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const inGame = id => [...wss.clients].filter(c => c.room === 'g:' + id);
const kick = id => inGame(id).forEach(c => c.close(4001));
const has = (u, h) => u.owner === h || (u.keys || []).includes(h);
const byKey = k => k ? Object.values(users).find(u => u.verified !== false && has(u, sha(k))) : null;
const scrypt = require('util').promisify(crypto.scrypt);
const nodemailer = require('nodemailer');
const gmailUser = String(process.env.GMAIL_USER || '').trim();
const gmailPass = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
const mailer = gmailUser && gmailPass ? nodemailer.createTransport({ service: 'gmail', auth: { user: gmailUser, pass: gmailPass } }) : null;
const codeSecret = (process.env.EMAIL_CODE_SECRET || '').length >= 32 ? process.env.EMAIL_CODE_SECRET : process.env.MAIL_SCRIPT_SECRET ? crypto.createHash('sha256').update('code:' + process.env.MAIL_SCRIPT_SECRET).digest('hex') : '';
// HTTPS relay (Google Apps Script). Works on hosts that block SMTP, such as Render free.
const relayUrl = String(process.env.MAIL_SCRIPT_URL || '').trim(), relaySecret = process.env.MAIL_SCRIPT_SECRET || '';
const mailReady = !!((relayUrl && relaySecret) || mailer);
async function deliver(msg) {
  if (!(relayUrl && relaySecret)) return mailer.sendMail({ from: { name: 'DEDONNI CO.', address: gmailUser }, ...msg });
  const r = await fetch(relayUrl, { method: 'POST', body: JSON.stringify({ secret: relaySecret, ...msg }), signal: AbortSignal.timeout(20000) });
  const t = await r.text();
  if (!r.ok || !t.includes('"ok":true')) throw Error('Mail relay failed: ' + r.status + ' ' + t.slice(0, 200));
}
const makeCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const codeDigest = (name, code) => crypto.createHmac('sha256', codeSecret).update(name.toLowerCase() + ':' + code).digest();
async function sendVerification(u, code) {
  if (!mailReady || codeSecret.length < 32) throw Error('Email is not configured. Set GMAIL_USER, GMAIL_APP_PASSWORD and EMAIL_CODE_SECRET.');
  await deliver({
    to: u.email,
    subject: 'Your Dedonni verification code',
    text: `Hello ${u.name},\n\nYour Dedonni verification code is ${code}. It expires in 10 minutes.\n\nIf you did not request this, you can ignore this email.\n\nDEDONNI CO. — Account Services`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#222"><h2>DEDONNI CO.</h2><h3>Your Dedonni code</h3><p>Hello ${String(u.name).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]))},</p><p>Your six-digit verification code is:</p><div style="font-size:32px;font-weight:bold;letter-spacing:8px;background:#f2f2f2;padding:18px;text-align:center;border-radius:8px">${code}</div><p>This code expires in 10 minutes.</p><p>If you did not request this, you can ignore this email.</p><hr><small>DEDONNI CO. · Account Services</small></div>`
  });
}

const lastSeen = {}; // who is online, kept in memory only
const WEEK = 7 * 86400000, REWARD = 10, RATE = 100;
// Faces that cost money. Prices must match PAID_FACES in public/index.html.
const PAID = { dd_slant: { coins: 20 }, dd_nervous: { coins: 20 }, dd_mouthless: { coins: 70, ingots: 1 }, dd_chill: { coins: 10 }, dd_grumpy: { coins: 200, ingots: 3, limited: true } };
const wearable = (u, face) => Object.hasOwn(PAID, face) && !(u && (u.owned || []).includes(face)) ? 'default_smile' : face;
const fails = {}; // wrong password attempts per name, to slow down guessing
async function auth(b, key) {
  const name = String(b.name), pw = String(b.password), low = name.toLowerCase();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name) || /^guest/i.test(name)) return [400, 'That username cannot be used'];
  if (pw.length < 6 || pw.length > 100) return [400, 'Password must be 6 to 100 characters'];
  const f = fails[low];
  if (f && f.n >= 5 && Date.now() - f.at < 600000) return [429, 'Too many tries. Wait 10 minutes.'];
  const hashOf = async (p, salt) => (await scrypt(p, salt, 32)).toString('hex');
  const makePw = async p => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: await hashOf(p, salt) }; };
  let u = Object.values(users).find(x => x.name.toLowerCase() === low);
  if (b.mode === 'sign') {
    // Email is optional at registration. Players can add and verify a recovery email later in Account settings.
    if (u) return [409, 'That username is taken'];
    const pass = await makePw(pw);
    const id = Object.keys(users).length + 1;
    if (id > 5000) return [429, 'User limit reached'];
    u = users[id] = { id, name, email: '', verified: true, owner: sha(key), friends: [], incoming: [], face: 'default_smile', skin: 0xf5cd30, pw: pass };
    db.save('users', users);
    return [200, null, name];
  } else if (!u) {
    return [404, 'Wrong username or password'];
  } else if (u.verified === false) {
    return [403, 'Please verify your email before logging in'];
  } else if (!u.pw) {
    if (!has(u, sha(key))) return [403, 'Log in once on the browser where you made this account'];
    u.pw = await makePw(pw);
  } else {
    if (await hashOf(pw, u.pw.salt) !== u.pw.hash) {
      fails[low] = { n: f && Date.now() - f.at < 600000 ? f.n + 1 : 1, at: Date.now() };
      return [403, 'Wrong username or password'];
    }
    delete fails[low];
    if (b.newPassword !== undefined) {
      if (String(b.newPassword).length < 6) return [400, 'New password is too short'];
      u.pw = await makePw(String(b.newPassword));
      u.owner = sha(key); u.keys = []; // signs out other browsers
    } else if (!has(u, sha(key))) u.keys = (u.keys || []).concat(sha(key)).slice(-10);
  }
  db.save('users', users);
  return [200, null, u.name];
}
function userApi(req, res) {
  const url = new URL(req.url, 'http://x'), [, , , action, target] = url.pathname.split('/');
  const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const key = String(req.headers['x-key'] || ''), all = Object.values(users);
  const me = byKey(key);
  const card = u => ({ id: u.id, name: u.name, face: u.face, skin: u.skin, torso: u.torso, arms: u.arms, pv: u.pv });
  const save = () => db.save('users', users);
  if (req.method === 'GET' && action === 'pic') {
    const u = Object.hasOwn(users, target || '') ? users[target] : null;
    if (!u || !u.pic) return send(404, { error: 'No picture' });
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'max-age=31536000' });
    return res.end(Buffer.from(u.pic, 'base64'));
  }
  if (req.method === 'GET' && url.searchParams.has('needpw')) return send(200, { needPw: !!me && !me.pw });
  if (req.method === 'GET' && url.searchParams.has('name')) {
    const n = url.searchParams.get('name').toLowerCase();
    return send(200, { taken: all.some(u => u.name.toLowerCase() === n) });
  }
  if (req.method === 'GET') {
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase().replace(/^#/, '');
    return send(200, q ? all.filter(u => String(u.id) === q || u.name.toLowerCase().includes(q)).slice(0, 20).map(card) : []);
  }
  if (req.method !== 'POST' || key.length < 16) return send(403, { error: 'Log in first' });
  if (action === 'forgot' || action === 'reset') {
    let body = ''; req.on('data', c => { body += c; if (body.length > 1000) req.destroy(); });
    req.on('end', async () => {
      try {
        const b = JSON.parse(body), low = String(b.name || '').trim().toLowerCase();
        const u = all.find(x => x.name.toLowerCase() === low && x.email && x.verified !== false);
        if (action === 'forgot') {
          if (!mailReady || codeSecret.length < 32) return send(503, { error: 'Email sender is not configured on the server' });
          const now = Date.now();
          // same reply either way, so nobody can find out who has an email
          if (!u || now - (u.resetSentAt || 0) < 60000) return send(200, {});
          if (now - (u.resetDay || 0) > 86400000) { u.resetDay = now; u.resetCount = 0; }
          if (u.resetCount >= 5) return send(200, {});
          const code = makeCode();
          u.resetCount++; u.resetSentAt = now; u.resetExpires = now + 600000; u.resetAttempts = 0;
          u.resetHash = codeDigest('reset.' + u.name, code).toString('hex'); save();
          send(200, {});
          return void sendVerification(u, code).catch(e => console.error('Reset email failed:', e.message));
        }
        const pw = String(b.password || '');
        if (pw.length < 6 || pw.length > 100) return send(400, { error: 'Password must be 6 to 100 characters' });
        const bad = () => send(400, { error: 'Wrong or expired code' });
        if (!u || !u.resetHash || u.resetExpires < Date.now() || u.resetAttempts >= 5) return bad();
        u.resetAttempts++;
        if (!crypto.timingSafeEqual(codeDigest('reset.' + u.name, String(b.code)), Buffer.from(u.resetHash, 'hex'))) { save(); return bad(); }
        const salt = crypto.randomBytes(16).toString('hex');
        u.pw = { salt, hash: (await scrypt(pw, salt, 32)).toString('hex') };
        u.owner = sha(key); u.keys = []; // signs out other browsers
        delete u.resetHash; delete u.resetExpires; delete u.resetAttempts; delete fails[low];
        save(); send(200, { name: u.name });
      } catch (e) { send(400, { error: 'Bad request' }); }
    });
    return;
  }
  if (action === 'social') {
    if (!me || !me.pw) return send(403, { error: 'Log in with an account first' }); // guests get nothing
    let body = ''; req.on('data', c => { body += c; if (body.length > 2000) req.destroy(); });
    req.on('end', () => {
      try {
        const b = JSON.parse(body), now = Date.now();
        const isOn = id => now - (lastSeen[id] || 0) < 20000;
        lastSeen[me.id] = now;
        if (b.op === 'state') {
          if (typeof b.nick === 'string' && b.nick.slice(0, 30) !== me.nick) { me.nick = b.nick.slice(0, 30); save(); }
        } else if (b.op === 'claim') {
          if (now - (me.claimedAt || 0) >= WEEK) { me.coins = (me.coins || 0) + REWARD; me.claimedAt = now; save(); }
        } else if (b.op === 'buy') {
          const item = String(b.item), pay = b.pay === 'ingots' ? 'ingots' : 'coins';
          const price = Object.hasOwn(PAID, item) && PAID[item][pay];
          if (!price) return send(400, { error: 'That item cannot be bought that way' });
          if (!(me.owned || []).includes(item)) { // never charge twice
            if ((me[pay] || 0) < price) return send(400, { error: 'You need ' + price + (pay === 'coins' ? ' Dedocoins' : ' Dedoingots') });
            me[pay] -= price; me.owned = (me.owned || []).concat(item); save();
          }
        } else if (b.op === 'convert') {
          if ((me.coins || 0) < RATE) return send(400, { error: 'You need ' + RATE + ' Dedocoins' });
          me.coins -= RATE; me.ingots = (me.ingots || 0) + 1; save();
        } else {
          const o = me.friends.includes(Number(b.id)) && users[Number(b.id)];
          if (!o) return send(404, { error: 'You are not friends' });
          if (b.op === 'profile') return send(200, { nick: o.nick || '', online: isOn(o.id) });
          if (b.op === 'send') {
            const text = String(b.text || '').trim().slice(0, 200);
            if (!text || now - (me.lastDm || 0) < 700) return send(429, { error: 'Slow down' });
            me.lastDm = now;
            const add = (u, other) => { u.chats = u.chats || {}; u.chats[other] = (u.chats[other] || []).concat({ from: me.id, text }).slice(-50); };
            add(me, o.id); add(o, me.id); save();
          }
          return send(200, { messages: (me.chats || {})[o.id] || [] });
        }
        send(200, { id: me.id, coins: me.coins || 0, ingots: me.ingots || 0, owned: me.owned || [], canClaim: now - (me.claimedAt || 0) >= WEEK, online: me.friends.filter(isOn) });
      } catch (e) { send(400, { error: 'Bad request' }); }
    });
    return;
  }
  // Start changing the recovery email. The new address is not saved until its code is verified.
  if (action === 'email-start') {
    if (!me) return send(403, { error: 'Log in with your account before changing email' });
    let body = ''; req.on('data', c => { body += c; if (body.length > 2000) req.destroy(); });
    req.on('end', async () => {
      try {
        const b = JSON.parse(body), email = String(b.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return send(400, { error: 'Enter a valid email address' });
        if (!mailReady || codeSecret.length < 32) return send(503, { error: 'Email sender is not configured on the server' });
        if (Object.values(users).some(x => x.id !== me.id && x.email && x.email.toLowerCase() === email)) return send(409, { error: 'That email is already registered' });
        if (me.email && me.email.toLowerCase() === email && me.verified) return send(400, { error: 'That email is already verified on your account' });
        if (Date.now() - (me.emailVerifySentAt || 0) < 60000) return send(429, { error: 'Please wait 60 seconds before requesting another code' });
        const code = makeCode();
        me.pendingEmail = email;
        me.emailVerifyHash = codeDigest(me.name, code).toString('hex');
        me.emailVerifyExpires = Date.now() + 10 * 60 * 1000;
        me.emailVerifyAttempts = 0;
        me.emailVerifySentAt = Date.now();
        try {
          await sendVerification({ name: me.name, email }, code);
          save();
          return send(200, { sent: true, email });
        } catch (e) {
          delete me.pendingEmail; delete me.emailVerifyHash; delete me.emailVerifyExpires; delete me.emailVerifyAttempts; delete me.emailVerifySentAt;
          console.error('Email-change verification failed:', e.message);
          return send(503, { error: 'Gmail could not send the message. Check Render logs and Gmail credentials.' });
        }
      } catch (e) { return send(400, { error: 'Bad email request' }); }
    });
    return;
  }
  if (action === 'email-verify') {
    if (!me) return send(403, { error: 'Log in with your account before changing email' });
    let body = ''; req.on('data', c => { body += c; if (body.length > 1000) req.destroy(); });
    req.on('end', () => {
      try {
        const b = JSON.parse(body), code = String(b.code || '').trim();
        if (!me.pendingEmail || !me.emailVerifyHash) return send(404, { error: 'No pending email change. Request a new code.' });
        if (me.emailVerifyExpires < Date.now()) return send(410, { error: 'Code expired. Request a new code.' });
        if (me.emailVerifyAttempts >= 5) return send(429, { error: 'Too many incorrect codes. Request a new code.' });
        if (!/^\d{6}$/.test(code)) { me.emailVerifyAttempts++; save(); return send(400, { error: 'Enter the 6-digit code' }); }
        const actual = codeDigest(me.name, code), expected = Buffer.from(me.emailVerifyHash, 'hex');
        if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) { me.emailVerifyAttempts++; save(); return send(400, { error: 'Incorrect verification code' }); }
        me.email = me.pendingEmail; me.verified = true;
        delete me.pendingEmail; delete me.emailVerifyHash; delete me.emailVerifyExpires; delete me.emailVerifyAttempts; delete me.emailVerifySentAt;
        save(); return send(200, { verified: true, email: me.email });
      } catch (e) { return send(400, { error: 'Bad verification request' }); }
    });
    return;
  }
  if (action === 'verify') {
    let body = ''; req.on('data', c => { body += c; if (body.length > 1000) req.destroy(); });
    req.on('end', async () => {
      try {
        const b = JSON.parse(body), code = String(b.code || '').trim();
        const u = Object.values(users).find(x => x.verified === false && x.owner === sha(key));
        if (!u) return send(404, { error: 'No pending account found' });
        if (u.verifyExpires < Date.now()) return send(410, { error: 'Code expired. Request a new code.' });
        if (u.verifyAttempts >= 5) return send(429, { error: 'Too many incorrect codes. Request a new code.' });
        if (!/^\d{6}$/.test(code)) { u.verifyAttempts++; db.save('users', users); return send(400, { error: 'Enter the 6-digit code' }); }
        const actual = codeDigest(u.name, code), expected = Buffer.from(u.verifyHash, 'hex');
        if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) { u.verifyAttempts++; db.save('users', users); return send(400, { error: 'Incorrect verification code' }); }
        u.verified = true; delete u.verifyHash; delete u.verifyExpires; delete u.verifyAttempts; delete u.verifySentAt; db.save('users', users);
        return send(200, { name: u.name, verified: true });
      } catch (e) { return send(400, { error: 'Bad verification request' }); }
    });
    return;
  }
  if (action === 'resend') {
    let body = ''; req.on('data', c => { body += c; if (body.length > 1000) req.destroy(); });
    req.on('end', async () => {
      const u = Object.values(users).find(x => x.verified === false && x.owner === sha(key));
      if (!u) return send(404, { error: 'No pending account found' });
      if (Date.now() - (u.verifySentAt || 0) < 60000) return send(429, { error: 'Please wait 60 seconds before requesting another code' });
      const code = makeCode(); u.verifyHash = codeDigest(u.name, code).toString('hex'); u.verifyExpires = Date.now() + 10 * 60 * 1000; u.verifyAttempts = 0; u.verifySentAt = Date.now();
      try { await sendVerification(u, code); db.save('users', users); return send(200, { sent: true }); }
      catch (e) { console.error('Resend email failed:', e.message); return send(503, { error: 'Could not send email. Try again later.' }); }
    });
    return;
  }
  if (action === 'auth') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 1000) req.destroy(); });
    req.on('end', async () => {
      try { const [code, error, name, verifyRequired] = await auth(JSON.parse(body), key); send(code, { error, name, verifyRequired }); }
      catch (e) { send(400, { error: 'Bad request' }); }
    });
    return;
  }
  if (action === 'pic') {
    if (!me) return send(404, { error: 'User not found' });
    let body = '';
    req.on('data', c => { body += c; if (body.length > 40000) req.destroy(); });
    req.on('end', () => {
      const m = /^data:image\/jpeg;base64,(\/9j\/[A-Za-z0-9+\/]+={0,2})$/.exec(body);
      if (!m) return send(400, { error: 'Bad picture' });
      if (me.pic !== m[1]) { me.pic = m[1]; me.pv = sha(m[1]).slice(0, 8); save(); }
      send(200, {});
    });
    return;
  }
  if (action === 'me') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 1000) req.destroy(); });
    req.on('end', () => {
      try {
        const b = JSON.parse(body), name = String(b.name);
        if (!/^[A-Za-z0-9_]{3,16}$/.test(name) || /^guest/i.test(name)) return send(400, { error: 'That username cannot get an ID' });
        let u = byKey(key);
        const before = JSON.stringify(u);
        if (!u) {
          if (Object.values(users).some(x => x.name.toLowerCase() === name.toLowerCase())) return send(409, { error: 'That username is already used online. Sign up with another name.' });
          const id = Object.keys(users).length + 1;
          if (id > 5000) return send(429, { error: 'User limit reached' });
          u = users[id] = { id, name, owner: sha(key), friends: [], incoming: [] };
        }
        u.face = wearable(u, String(b.face).slice(0, 30)); u.skin = Number(b.skin) || 0xf5cd30; u.torso = Number(b.torso ?? 0x0d69ac) || 0; u.arms = Number(b.arms ?? u.skin) || 0;
        if (JSON.stringify(u) !== before) save(); // games check often, so only save real changes
        const pick = ids => ids.map(i => card(users[i]));
        send(200, { id: u.id, friends: pick(u.friends), incoming: pick(u.incoming), sent: Object.values(users).filter(x => x.incoming.includes(u.id)).map(x => x.id) });
      } catch (e) { send(400, { error: 'Bad request' }); }
    });
    return;
  }
  const o = Object.hasOwn(users, target || '') ? users[target] : null;
  if (!me || !o || o === me) return send(404, { error: 'User not found' });
  const drop = (list, id) => { const i = list.indexOf(id); if (i >= 0) list.splice(i, 1); return i >= 0; };
  const befriend = () => { drop(me.incoming, o.id); drop(o.incoming, me.id); me.friends.push(o.id); o.friends.push(me.id); };
  const friends = me.friends.includes(o.id);
  if (action === 'request' && !friends) { if (me.incoming.includes(o.id)) befriend(); else if (!o.incoming.includes(me.id) && o.incoming.length < 100) o.incoming.push(me.id); }
  else if (action === 'accept' && me.incoming.includes(o.id)) befriend();
  else if (action === 'deny') drop(me.incoming, o.id);
  else if (action === 'remove') { drop(me.friends, o.id); drop(o.friends, me.id); }
  save(); send(200, {});
}
function api(req, res) {
  const [, , , id, action] = req.url.split('?')[0].split('/');
  const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const key = req.headers['x-key'] || '', g = Object.hasOwn(games, id || '') ? games[id] : null;
  const user = byKey(String(req.headers['x-user'] || ''));
  const mine = x => x.owner === sha(key) || !!(user && x.uid === user.id);
  if (id && !g) return send(404, { error: 'Game not found' });
  if (req.method === 'GET') {
    if (g) return g.off ? send(403, { error: 'This server is shut down' }) : send(200, { data: g.data });
    let linked = false;
    if (user) Object.values(games).forEach(x => { if (!x.uid && x.owner === sha(key)) { x.uid = user.id; linked = true; } });
    if (linked) store();
    return send(200, Object.entries(games).map(([i, x]) => ({ id: i, name: x.name, author: x.author, face: x.face, skin: x.skin, uid: x.uid, img: x.img, pv: users[x.uid]?.pv, off: x.off, mine: mine(x), players: inGame(i).length })));
  }
  if (key.length < 16 || (g && !mine(g))) return send(403, { error: 'Only the owner can do that' });
  if (g && req.method === 'DELETE') { kick(id); delete games[id]; store(); return send(200, {}); }
  if (g && action === 'shutdown') { g.off = !g.off; if (g.off) kick(id); store(); return send(200, {}); }
  const chunks = []; let size = 0;
  req.on('data', c => { size += c.length; if (size > 2e6) return req.destroy(); chunks.push(c); });
  req.on('end', () => {
    try {
      const b = JSON.parse(Buffer.concat(chunks));
      if (g && action === 'thumb') {
        if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{1,90000}$/.test(b.img)) return send(400, { error: 'Picture is too big or not valid' });
        g.img = b.img; store(); return send(200, { id });
      }
      if (!Array.isArray(JSON.parse(b.data).items)) throw 0;
      if (g && req.method === 'PUT') { g.data = b.data; kick(id); store(); return send(200, { id }); }
      if (req.method !== 'POST' || id) return send(400, { error: 'Bad request' });
      if (Object.keys(games).length >= 200 || Object.values(games).filter(mine).length >= 10) return send(429, { error: 'Game limit reached' });
      const n = crypto.randomBytes(4).toString('hex');
      games[n] = { uid: user ? user.id : 0, owner: sha(key), name: String(b.name || 'Untitled').slice(0, 30), author: String(b.author || 'Guest').slice(0, 16), face: wearable(user, String(b.face).slice(0, 30)), skin: Number(b.skin) || 0xf5cd30, data: b.data };
      store(); send(200, { id: n });
    } catch (e) { send(400, { error: 'Could not save the game' }); }
  });
}
const server = http.createServer((req, res) => {
  if (/^\/api\/users(\/|\?|$)/.test(req.url)) return userApi(req, res);
  if (/^\/api\/games(\/|\?|$)/.test(req.url)) return api(req, res);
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
// load saved data first; stop if that fails, so new data never overwrites old
Promise.all([db.load('games', games), db.load('users', users)])
  .then(() => console.log(process.env.SUPABASE_URL && process.env.SUPABASE_KEY ? 'Accounts are saved in Supabase' : 'WARNING: Supabase is not set up, accounts are lost on redeploy'))
  .then(async () => { if (relayUrl && relaySecret) console.log('Email is sent through the HTTPS relay'); else if (!mailer) console.error('Gmail sender disabled: GMAIL_USER or GMAIL_APP_PASSWORD is missing'); else { try { await mailer.verify(); console.log('Gmail SMTP connection verified'); } catch (e) { console.error('Gmail SMTP connection failed:', e.message); } } })
  .then(() => server.listen(process.env.PORT || 3000, () => console.log('Dedonni server running')))
  .catch(e => { console.error(e.message); process.exit(1); });
