(function () {
  const others = {};
  let ws = null, timer = null;
  const msg = t => { document.querySelector('#gdMsg').textContent = t; };
  function remove(id) { const o = others[id]; if (o) { o.parent && o.parent.remove(o); delete others[id]; } }
  function connect(room) {
    if (ws) { ws.onclose = null; ws.close(); clearInterval(timer); Object.keys(others).forEach(remove); }
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/?room=' + encodeURIComponent(room));
    ws.onmessage = e => {
      const m = JSON.parse(e.data), api = window.__ddNet;
      if (m.gone || !api.player()) return remove(m.id);
      let o = others[m.id];
      if (!o || o.parent !== api.scene()) { remove(m.id); o = others[m.id] = api.make(m); }
      o.position.set(m.x, m.y, m.z); o.rotation.y = m.r;
    };
    ws.onclose = () => { msg('Disconnected from server.'); Object.keys(others).forEach(remove); };
    timer = setInterval(() => {
      const p = window.__ddNet.player();
      if (!p) return Object.keys(others).forEach(remove);
      if (ws.readyState !== 1) return;
      const s = window.__ddNet.look();
      ws.send(JSON.stringify({ x: p.pos.x, y: p.pos.y, z: p.pos.z, r: p.g.rotation.y, skin: s.skin, shirt: s.shirt, pants: s.pants, arms: s.arms }));
    }, 66);
  }
  document.querySelector('#gdMulti').onclick = () => {
    const room = (prompt('Room code (friends type the same one):', 'lobby') || '').trim().toLowerCase();
    if (!room) return;
    connect(room);
    window.__ddGame.start();
  };

  // Backup and restore of this browser's saves
  const panel = document.querySelector('#gdPanel');
  const button = (text, fn) => { const b = document.createElement('button'); b.className = 'gdBtn'; b.textContent = text; b.onclick = fn; panel.appendChild(b); };
  button('Download backup', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({}, localStorage))], { type: 'application/json' }));
    a.download = 'dedonni-backup.json'; a.click();
  });
  button('Restore backup', () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json';
    i.onchange = async () => {
      try {
        const data = JSON.parse(await i.files[0].text());
        Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v));
        location.reload();
      } catch (e) { msg('That backup file could not be read.'); }
    };
    i.click();
  });
})();
