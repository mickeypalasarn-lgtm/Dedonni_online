(function () {
  const bar = document.querySelector('#acctBar'), P = window.__ddPic;
  const el = (tag, parent, css, text) => { const e = document.createElement(tag); e.style.cssText = css || ''; if (text) e.textContent = text; parent.appendChild(e); return e; };
  const session = () => localStorage.getItem('dd_session') || '';
  const userKey = () => {
    const k = 'dd_user_key_' + session(); let v = localStorage.getItem(k);
    if (!v) { v = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem(k, v); }
    return v;
  };
  const call = async (url, method, body) => {
    const r = await fetch('/api/users' + url, { method: method || 'GET', headers: session() ? { 'x-key': userKey() } : {}, body: body && JSON.stringify(body) });
    const j = await r.json(); if (!r.ok) throw Error(j.error); return j;
  };

  const box = document.createElement('div'); box.style.cssText = 'display:none;position:fixed;inset:0;z-index:9000;background:#c6c6c6;overflow:auto;padding:12px;font:13px Arial;color:#000'; document.body.appendChild(box);
  const idLine = el('div', box, 'text-align:center;font-weight:700;margin-bottom:4px');
  const row = el('div', box, 'display:flex;gap:4px');
  const input = el('input', row, 'flex:1;min-width:0;font-size:16px;padding:6px;border:2px solid #000'); input.placeholder = 'Search username or user ID';
  const button = (parent, text, color, fn) => { const b = el('button', parent, `font:700 13px Arial;padding:7px 10px;border:2px solid #000;border-radius:6px;background:${color};color:#000`, text); b.onclick = () => Promise.resolve(fn()).catch(e => { idLine.textContent = e.message; }); return b; };
  const out = () => results;
  let state = null, view = '';
  button(row, 'Search', '#6af', () => search());
  const fBtn = button(row, 'Friends', '#5f1', async () => { view = view === 'friends' ? '' : 'friends'; await refresh(); });
  const results = el('div', box, '');
  button(box, 'Close', '#fff', () => { box.style.display = 'none'; }).style.marginTop = '8px';
  window.__ddFriends = { open: () => { box.style.display = 'block'; view = 'friends'; refresh(); }, state: () => state, answer: (name, id) => act(name, id)() };
  input.onkeydown = e => { if (e.key === 'Enter') search().catch(x => { idLine.textContent = x.message; }); };

  function person(u) {
    const r = el('div', out(), 'display:flex;gap:6px;align-items:center;background:#fff;border:2px solid #000;padding:6px;margin-top:4px');
    P.circle(P.pic(r, 36), u.face, u.skin, u);
    el('div', r, 'flex:1;min-width:0', `${u.name} (ID ${u.id})`);
    return r;
  }
  const act = (name, id) => async () => { await call('/' + name + '/' + id, 'POST'); await refresh(); };
  let found = [];
  async function search() {
    found = await call('?q=' + encodeURIComponent(input.value)); view = 'search'; await refresh();
  }
  function draw() {
    results.innerHTML = '';
    if (view === 'search') {
      if (!found.length) el('div', results, 'padding:6px', 'No users found.');
      found.forEach(u => {
        const r = person(u);
        if (!state || u.id === state.id) return;
        if (state.friends.some(f => f.id === u.id)) el('span', r, '', 'Friends');
        else if (state.sent.includes(u.id)) el('span', r, '', 'Request sent');
        else button(r, 'Add friend', '#5f1', act('request', u.id));
      });
    } else if (view === 'friends') {
      if (!state) return el('div', results, 'padding:6px', 'Log in to add friends.');
      state.incoming.forEach(u => { const r = person(u); button(r, 'Accept', '#5f1', act('accept', u.id)); button(r, 'Deny', '#f55', act('deny', u.id)); });
      state.friends.forEach(u => button(person(u), 'Remove', '#ccc', () => confirm('Remove ' + u.name + '?') && act('remove', u.id)()));
      if (!state.incoming.length && !state.friends.length) el('div', results, 'padding:6px', 'No friends yet. Search for someone to add.');
    }
  }
  let asks = 0; // only the newest reply counts, so a slow old one cannot bring back an answered request
  async function refresh() {
    const who = session(), ask = ++asks;
    try {
      const s = who ? await call('/me', 'POST', Object.assign({ name: who }, P.me(), { name: who, mine: undefined })) : null;
      if (who !== session() || ask !== asks) return;
      state = s; notice(who); if (s) sendPic(who); idLine.textContent = s ? 'Your user ID: ' + s.id : '';
      fBtn.textContent = s && s.incoming.length ? `Friends (${s.incoming.length})` : 'Friends';
    } catch (e) { if (ask !== asks) return; state = null; idLine.textContent = e.message; }
    draw();
  }
  // ---------- picture of my real 3D avatar, so friends can recognize me ----------
  let sentPic = '';
  function sendPic(who) {
    const A = window.__bwAvatar; if (!A || !A.build || !window.THREE || !P.shot) return;
    const config = A.config(), sig = who + JSON.stringify(config);
    if (sig === sentPic) return;
    sentPic = sig;
    const failed = () => { sentPic = ''; }; // try again at the next check
    try {
      P.shot(config, async (image, last) => {
        if (!last) return; // wait until face and clothing images are in
        const small = document.createElement('canvas'); small.width = small.height = 192;
        small.getContext('2d').drawImage(image, 0, 0, 192, 192);
        const data = small.toDataURL('image/jpeg', 0.85);
        if (who !== session()) return failed();
        try {
          const r = await fetch('/api/users/pic', { method: 'POST', headers: { 'x-key': userKey() }, body: data });
          if (!r.ok) failed();
        } catch (e) { failed(); }
      });
    } catch (e) { failed(); }
  }

  // ---------- in-game pop-up for new friend requests ----------
  const SHOW_MS = 4000;
  const playing = () => { const s = document.querySelector('#studio'); return !!s && s.classList.contains('gm'); };
  const seen = new Set(), queue = [];
  let seenFor = null, popup = null;
  // remember which requests are already known; only ones that arrive during a game pop up
  function notice(who) {
    const list = state ? state.incoming : [];
    if (who !== seenFor) { seenFor = who; seen.clear(); queue.length = 0; list.forEach(u => seen.add(u.id)); return; }
    seen.forEach(id => { if (!list.some(u => u.id === id)) seen.delete(id); }); // answered: a new request from them pops up again
    list.forEach(u => { if (seen.has(u.id)) return; seen.add(u.id); if (playing()) queue.push(u); });
  }
  function close() {
    const p = popup; if (!p || p.closing) return;
    p.closing = true; clearTimeout(p.timer); p.box.style.transform = p.off;
    setTimeout(() => { p.box.remove(); if (popup === p) popup = null; next(); }, 300);
  }
  const waiting = id => !!state && state.incoming.some(u => u.id === id);
  function next() {
    if (popup || !playing()) return;
    let u; do { u = queue.shift(); } while (u && !waiting(u.id));
    if (!u) return;
    const off = 'translateX(calc(100% + 24px))';
    const b = el('div', document.body, `position:fixed;top:56px;right:8px;z-index:9500;display:flex;gap:10px;align-items:center;box-sizing:border-box;width:min(360px,calc(100vw - 16px));padding:8px;background:#6c6c6c;border:3px solid #000;color:#000;font:700 14px Arial;transform:${off};transition:transform .3s ease`);
    b.setAttribute('role', 'status');
    const pic = P.pic(b, 72); pic.style.borderRadius = '0'; pic.style.background = '#aaa'; P.circle(pic, u.face, u.skin, u);
    const right = el('div', b, 'flex:1;min-width:0');
    const text = el('div', right, 'overflow-wrap:anywhere;margin-bottom:8px', `${u.name} sent a friend request!`);
    const buttons = el('div', right, 'display:flex;gap:12px');
    const p = popup = { box: b, off, id: u.id, closing: false };
    const reply = (label, name) => {
      const btn = el('button', buttons, 'flex:1;font:700 14px Arial;padding:8px 4px;border:2px solid #000;background:transparent;color:#000;touch-action:manipulation', label);
      btn.onclick = async () => {
        clearTimeout(p.timer); buttons.querySelectorAll('button').forEach(x => { x.disabled = true; });
        try { await act(name, u.id)(); close(); }
        catch (e) { text.textContent = 'Could not send. Answer it on the home screen.'; p.timer = setTimeout(close, SHOW_MS); }
      };
    };
    reply('Accept', 'accept'); reply('Deny', 'deny');
    b.getBoundingClientRect(); // start off screen, then slide in
    b.style.transform = 'none';
    p.timer = setTimeout(close, SHOW_MS);
  }
  setInterval(() => {
    if (!playing()) { queue.length = 0; if (popup) close(); return; }
    if (popup && !waiting(popup.id)) close(); // answered somewhere else
    next();
  }, 250);

  let last = null;
  setInterval(() => { if (session() !== last) { last = session(); view = ''; refresh(); } }, 1000);
  let checked = Date.now(); // check more often during a game so the pop-up is not late
  setInterval(() => { if (session() && !document.hidden && Date.now() - checked >= (playing() ? 5000 : 15000)) { checked = Date.now(); refresh(); } }, 1000);
})();
