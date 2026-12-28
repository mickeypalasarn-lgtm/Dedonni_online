(function () {
  const $ = s => document.querySelector(s), A = () => window.__bwAvatar;
  const el = (tag, parent, css, text) => { const e = document.createElement(tag); e.style.cssText = css || ''; if (text) e.textContent = text; parent.appendChild(e); return e; };
  let key = localStorage.getItem('dd_owner_key');
  if (!key) { key = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('dd_owner_key', key); }
  const call = async (url, method, body) => {
    const r = await fetch('/api/games' + url, { method: method || 'GET', headers: { 'x-key': key, 'x-user': localStorage.getItem('dd_user_key_' + (localStorage.getItem('dd_session') || '')) || '' }, body: body && JSON.stringify(body) });
    const j = await r.json(); if (!r.ok) throw Error(j.error); return j;
  };
  const me = () => ({ face: A().config().face, skin: A().config().head, torso: A().config().torso, arms: A().config().arms, author: localStorage.getItem('dd_session') || window.__guest() });

  // ---------- 3D profile pictures ----------
  // One hidden renderer draws the real 3D avatar (head and shoulders) for every picture in the game.
  let shooter = null;
  const renders = new Map(); // look -> { image, ready, waiting }
  const color = (v, d) => v == null ? d : typeof v === 'string' ? parseInt(v.slice(1), 16) : Number(v);

  // Turns whatever we know about a player into an avatar config.
  function config(face, skin, body) {
    if (body && body.mine) return Object.assign({}, A().config());
    const look = body && body.look;
    if (look) { // a player in the same room sends their full outfit
      const col = look.col || {}, head = color(col.skin, 0xf5cd30);
      return { face: look.face, head, torso: color(col.shirt, 0x0d69ac), arms: color(col.arms, head), legs: color(col.pants, 0x2b2b2b), hat: 'none',
        headShape: look.shape, bodyType: look.body, shirtSrc: look.shirt, pantsSrc: look.pants, acc: look.acc };
    }
    const head = color(skin, 0xf5cd30);
    return { face: face || 'default_smile', head, torso: color(body && body.torso, 0x0d69ac), arms: color(body && body.arms, head), legs: 0x2b2b2b, hat: 'none' };
  }

  function build(cfg) {
    const model = A().build(cfg), headGroup = model.userData.headGroup;
    (cfg.acc || []).forEach(a => {
      if (a.body) return; // wings and backpacks are behind the body
      const o = A().acc(a.kind, a.color, cfg.headShape); A().fit(o, cfg.headShape, 0.5); headGroup.add(o);
    });
    if (model.userData.rainbowSkin) Object.values(model.userData.bodyMats).forEach((m, i) => m.color.setHSL(i * 0.15, 0.85, 0.55));
    return model;
  }

  // Renders a config. onImage runs several times because face and clothing images load late.
  function shot(cfg, onImage) {
    if (!shooter) { shooter = new THREE.WebGLRenderer({ antialias: true }); shooter.setSize(256, 256, false); }
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xbfe9ff);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 1.0));
    const sun = new THREE.DirectionalLight(0xffffff, 0.7); sun.position.set(3, 5, 4); scene.add(sun);
    const model = build(cfg); model.rotation.y = 0.35; scene.add(model);
    // head and shoulders, moving back far enough to fit tall hats
    const top = Math.max(3, new THREE.Box3().setFromObject(model).max.y + 0.15), bottom = 1.1;
    const mid = (top + bottom) / 2, cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    cam.position.set(0, mid + 0.25, (top - bottom) / 2 / Math.tan(Math.PI / 12) + 0.6); cam.lookAt(0, mid, 0);
    const draw = last => { shooter.render(scene, cam); onImage(shooter.domElement, last); };
    draw(false);
    setTimeout(() => draw(false), 150);
    setTimeout(() => draw(false), 600);
    setTimeout(() => {
      draw(true);
      model.traverse(n => { if (n.geometry) n.geometry.dispose(); [].concat(n.material || []).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); });
    }, 2000);
  }

  // Draws the 3D render into canvas c, reusing earlier renders of the same look.
  function render(c, key, cfg) {
    let r = renders.get(key);
    const put = () => { if (c.wanted === key) c.getContext('2d').drawImage(r.image, 0, 0, c.width, c.height); };
    if (r) { if (r.ready) put(); if (r.waiting) r.waiting.push(put); return; }
    r = { image: document.createElement('canvas'), ready: false, waiting: [put] };
    r.image.width = r.image.height = 256;
    renders.set(key, r);
    if (renders.size > 80) renders.delete(renders.keys().next().value);
    try {
      shot(cfg, (image, last) => {
        r.image.getContext('2d').drawImage(image, 0, 0); r.ready = true;
        r.waiting.forEach(f => f());
        if (last) r.waiting = null;
      });
    } catch (e) { renders.delete(key); console.warn('3D picture failed', e); }
  }

  const photos = {};
  // round profile picture of a player's 3D avatar
  function circle(c, face, skin, body) {
    // friends and requesters: the picture their own game uploaded (full outfit)
    const url = body && body.pv && !body.mine && !body.look ? '/api/users/pic/' + body.id + '?v=' + body.pv : '';
    const cfg = config(face, skin, body), key = JSON.stringify(cfg);
    const want = c.wanted = url || key;
    if (!url) return render(c, key, cfg);
    let img = photos[url];
    if (!img) { img = photos[url] = new Image(); img.src = url; }
    const put = () => { if (c.wanted === want) c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); };
    const fallback = () => { if (c.wanted === want) { c.wanted = key; render(c, key, cfg); } };
    if (img.complete) return img.naturalWidth ? put() : fallback();
    img.addEventListener('load', put); img.addEventListener('error', fallback);
  }
  const pic = (parent, size) => { const c = el('canvas', parent, `width:${size}px;height:${size}px;border-radius:50%;border:2px solid #000;flex:none;background:#bfe9ff`); c.width = c.height = 256; return c; };
  const mineData = () => Object.assign(me(), { mine: true });
  window.__ddPic = { pic, circle, me: mineData, shot };
  const bar = $('#acctBar'), wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;justify-content:center;margin-top:6px'; bar.before(wrap);
  const mine = pic(wrap, 56); let seen = '';
  const refresh = () => { const s = JSON.stringify(A().config()); if (s !== seen) { seen = s; const m = mineData(); circle(mine, m.face, m.skin, m); } };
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
      circle(pic(row, 44), g.face, g.skin, { id: g.uid, pv: g.pv });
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
