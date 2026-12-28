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
  window.__ddFriends = { open: () => { box.style.display = 'block'; view = 'friends'; refresh(); }, state: () => state };
  input.onkeydown = e => { if (e.key === 'Enter') search().catch(x => { idLine.textContent = x.message; }); };

  function person(u) {
    const r = el('div', out(), 'display:flex;gap:6px;align-items:center;background:#fff;border:2px solid #000;padding:6px;margin-top:4px');
    P.circle(P.pic(r, 36), u.face, u.skin);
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
  async function refresh() {
    const who = session();
    try {
      const s = who ? await call('/me', 'POST', Object.assign({ name: who }, P.me(), { name: who })) : null;
      if (who !== session()) return;
      state = s; idLine.textContent = s ? 'Your user ID: ' + s.id : '';
      fBtn.textContent = s && s.incoming.length ? `Friends (${s.incoming.length})` : 'Friends';
    } catch (e) { state = null; idLine.textContent = e.message; }
    draw();
  }
  let last = null;
  setInterval(() => { if (session() !== last) { last = session(); view = ''; refresh(); } }, 1000);
  setInterval(() => { if (session() && !document.hidden) refresh(); }, 15000);
})();
