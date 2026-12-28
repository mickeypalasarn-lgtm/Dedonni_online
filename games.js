(function () {
  const $ = s => document.querySelector(s), A = () => window.__bwAvatar;
  const el = (tag, parent, css, text) => { const e = document.createElement(tag); e.style.cssText = css || ''; if (text) e.textContent = text; parent.appendChild(e); return e; };
  let key = localStorage.getItem('dd_owner_key');
  if (!key) { key = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('dd_owner_key', key); }
  const call = async (url, method, body) => {
    const r = await fetch('/api/games' + url, { method: method || 'GET', headers: { 'x-key': key }, body: body && JSON.stringify(body) });
    const j = await r.json(); if (!r.ok) throw Error(j.error); return j;
  };
  const me = () => ({ face: A().config().face, skin: A().config().head, author: localStorage.getItem('dd_session') || window.__guest() });

  // round profile picture: head colour + face
  function circle(c, face, skin) {
    const x = c.getContext('2d'); x.fillStyle = '#' + Number(skin).toString(16).padStart(6, '0'); x.fillRect(0, 0, 128, 128);
    const t = A().face(face); if (t && t.image) x.drawImage(t.image, 8, 8, 112, 112);
  }
  const pic = (parent, size) => { const c = el('canvas', parent, `width:${size}px;height:${size}px;border-radius:50%;border:2px solid #000;flex:none`); c.width = c.height = 128; return c; };
  window.__ddPic = { pic, circle, me };
  const bar = $('#acctBar'), wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;justify-content:center;margin-top:6px'; bar.before(wrap);
  const mine = pic(wrap, 56); let seen = '';
  const refresh = () => { const m = me(), s = m.face + m.skin; if (s !== seen) { seen = s; circle(mine, m.face, m.skin); } };
  refresh(); setInterval(refresh, 1000);

  const panel = el('div', document.body, 'display:none;position:fixed;inset:0;z-index:9000;background:#c6c6c6;color:#000;overflow:auto;padding:12px;font:14px Arial');
  const button = (parent, text, color, fn) => { const b = el('button', parent, `font:700 13px Arial;padding:8px 12px;margin:2px;border:2px solid #000;border-radius:6px;background:${color};color:#000`, text); b.onclick = () => Promise.resolve(fn()).catch(e => alert(e.message)); return b; };
  async function list(updating) {
    const games = await call('');
    panel.style.display = 'block'; panel.innerHTML = '';
    button(panel, 'Close', '#fff', () => { panel.style.display = 'none'; });
    el('h2', panel, '', updating ? 'Choose a game to update' : 'Online games');
    const shown = games.filter(g => !updating || g.mine);
    if (!shown.length) el('p', panel, '', 'No games yet. Open the Studio and tap Publish.');
    shown.forEach(g => {
      const row = el('div', panel, 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fff;border:2px solid #000;padding:8px;margin-bottom:8px');
      circle(pic(row, 44), g.face, g.skin);
      el('div', row, 'flex:1;min-width:120px', `${g.name} by ${g.author}. ${g.off ? 'Shut down' : g.players + ' playing'}`);
      if (updating) return button(row, 'Update', '#5f1', async () => { if (!confirm('Replace "' + g.name + '" with this project?')) return; await call('/' + g.id, 'PUT', { data: updating }); alert('Updated'); panel.style.display = 'none'; });
      if (!g.off) button(row, 'Play', '#6af', () => { if (g.mine || confirm('This game was made by another player and its scripts can access your saved data on this site. Play it only if you trust them.')) return play(g.id); });
      if (!g.mine) return;
      button(row, g.off ? 'Start server' : 'Shut down', '#fa0', async () => { await call('/' + g.id + '/shutdown', 'POST'); await list(); });
      button(row, 'Delete', '#f55', async () => { if (!confirm('Delete "' + g.name + '" for everyone?')) return; await call('/' + g.id, 'DELETE'); await list(); });
    });
  }

  async function play(id) {
    const { data } = await call('/' + id);
    panel.style.display = 'none'; window.__ddStudio.play(data);
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/?room=g:' + id);
    const leave = () => { ws.onclose = null; ws.close(); exit.remove(); window.__ddStudio.leave(); };
    const exit = button(document.body, 'Leave game', '#fff', leave); exit.style.cssText += ';position:fixed;top:8px;right:8px;z-index:9001';
    ws.onclose = e => { leave(); alert(e.code === 4001 ? 'The owner shut down, updated or deleted this game.' : 'Disconnected from the server.'); };
  }

  window.__ddPublish = async (data, out) => {
    try {
      if ((await call('')).some(g => g.mine) && confirm('Update a game you already published?\nCancel = publish as new')) return await list(data);
      const name = prompt('Game name'); if (!name) return;
      await call('', 'POST', Object.assign({ name, data }, me())); out('Published online: ' + name); await list();
    } catch (e) { alert('Publish failed: ' + e.message); }
  };
  window.__ddGames = { fetch: () => call(''), list, play: g => {
    if (g.mine || confirm('This game was made by another player and its scripts can access your saved data on this site. Play it only if you trust them.')) play(g.id).catch(e => alert(e.message));
  } };
})();
