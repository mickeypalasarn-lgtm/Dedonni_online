(function () {
  const $ = s => document.querySelector(s), KINDS = ['Flood', 'Earthquake', 'Volcano', 'Acid Rain', 'Tornado'];
  const N = window.__net = { on: false, round: null };
  let ws, id, offset = 0, ping = 0, name = 'Player', room = '', mic = null, frames = 0, fps = 0, lastPos = 0, lastParts = 0, lastLook = 0, lookText = '';
  const peers = {}, rtc = {};
  const send = m => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
  const el = (tag, parent, css, text) => { const e = document.createElement(tag); e.style.cssText = css || ''; if (text) e.textContent = text; parent.appendChild(e); return e; };
  const btnCss = 'font:700 13px Arial;padding:7px 10px;margin:2px;border:2px solid #000;border-radius:6px;background:#fff;color:#000';

  function sprite(text, bg, fg, y) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 80;
    const x = c.getContext('2d'); x.font = 'bold 34px Arial';
    const w = Math.min(500, x.measureText(text).width + 30);
    x.fillStyle = bg; x.fillRect(256 - w / 2, 10, w, 60);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 40, w - 16);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    s.scale.set(8, 1.25, 1); s.position.y = y; return s;
  }
  function bubble(o, text) {
    const s = sprite(text, '#fff', '#000', 7.6), host = o ? o.g : window.__ddNet.player().g;
    window.__ddNet.attach(o, s); setTimeout(() => host.remove(s), 5000);
  }
  function drop(pid) { const p = peers[pid]; if (p && p.o) window.__ddNet.remove(p.o); delete peers[pid]; hang(pid); }

  // ---------- UI ----------
  const vp = $('#stuVp');
  const MIC = '<svg viewBox="0 0 60 54" width="100%" height="100%" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><rect x="23" y="7" width="14" height="28" rx="7" fill="#000"/><path d="M15 34q15 14 30 0M28 47h4"/></svg>', MIC_OFF = '<svg viewBox="0 0 60 54" width="100%" height="100%" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><rect x="23" y="7" width="14" height="28" rx="7" fill="#000"/><path d="M15 34q15 14 30 0M28 47h4"/><path d="M12 8l36 38"/></svg>';
  const top = el('div', vp); top.id = 'netTop';
  const icon = (svg, label) => { const e = el('button', top); e.innerHTML = svg; e.setAttribute('aria-label', label); return e; };
  const menuBtn = icon('<svg viewBox="0 0 60 54" width="100%" height="100%" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 14h34M13 29h34M14 42h32" stroke-width="6"/></svg>', 'Menu'), chatBtn = icon('<svg viewBox="0 0 60 54" width="100%" height="100%" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M40 40C34 44 9 43 9 26C9 15 19 9 30 9S51 16 51 27C51 33 47 36 43 38L48 46Z"/></svg>', 'Chat'), voiceBtn = icon(MIC, 'Microphone on or off');
  const ui = el('div', vp); ui.id = 'netUi';
  const chat = el('div', ui); chat.id = 'netChat';
  const log = el('div', chat); log.id = 'netLog';
  const bar = el('div', chat); bar.id = 'netBar';
  const input = el('input', bar); input.maxLength = 120;
  const sendBtn = el('button', bar); sendBtn.innerHTML = '<svg viewBox="0 0 30 30" width="100%" height="100%" fill="none" stroke="#000" stroke-width="2.5" stroke-linejoin="round"><path d="M4 5l23 10L4 25l5-10Z"/></svg>'; sendBtn.setAttribute('aria-label', 'Send');
  const wait = el('div', ui, 'color:#000;font-weight:700');
  const dbg = el('div', ui, 'display:none;background:rgba(0,0,0,.6);color:#fff;padding:4px 6px;margin-top:4px');
  const flip = e => { e.style.display = e.style.display === 'none' ? 'block' : 'none'; };
  let deaf = false, soundBtn = null;
  const flipDbg = () => flip(dbg);
  function menuExtras() { // voice sound and performance info live in the game menu
    const main = $('#gmSet'); if (!main || soundBtn) return;
    soundBtn = el('button', main, '', 'Voice sound: ' + (deaf ? 'Off' : 'On')); soundBtn.className = 'gmB';
    soundBtn.onclick = () => {
      deaf = !deaf; Object.values(rtc).forEach(r => { r.audio.muted = deaf || muted.has(r.id); });
      soundBtn.textContent = 'Voice sound: ' + (deaf ? 'Off' : 'On');
    };
    const b = el('button', main, '', 'Performance info'); b.className = 'gmB'; b.onclick = flipDbg;
  }
  menuBtn.onclick = () => { const m = $('#gmMenuBtn'); if (m) { menuExtras(); m.click(); } };
  chatBtn.onclick = () => flip(chat);

  // ---------- people list in the menu ----------
  const muted = new Set(), asked = new Set();
  let drawn = '';
  async function addFriend(name) {
    const who = localStorage.getItem('dd_session'), key = localStorage.getItem('dd_user_key_' + who) || '';
    const found = await (await fetch('/api/users?q=' + encodeURIComponent(name))).json();
    const u = found.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!u) throw Error('That player has no account yet.');
    const r = await fetch('/api/users/request/' + u.id, { method: 'POST', headers: { 'x-key': key } });
    if (!r.ok) throw Error((await r.json()).error);
    asked.add(name.toLowerCase());
  }
  N.people = box => {
    const list = Object.entries(peers).filter(([, p]) => p.name);
    const st = window.__ddFriends && window.__ddFriends.state();
    const sig = JSON.stringify([list.map(([i, p]) => [i, p.name, p.look, muted.has(+i), asked.has(p.name.toLowerCase())]), st && st.friends.length]);
    if (box.childElementCount && sig === drawn) return;
    drawn = sig; box.innerHTML = '';
    if (!list.length) return el('div', box, 'color:#fff;font-weight:700;text-align:center', 'No other players here yet.');
    list.forEach(([i, p]) => {
      const pid = +i, row = el('div', box); row.className = 'gmRow';
      const c = el('canvas', row); c.width = c.height = 256;
      window.__ddPic.circle(c, null, null, { look: p.look });
      el('span', row, '', p.name);
      const m = el('button', row, '', muted.has(pid) ? 'Unmute' : 'Mute');
      m.onclick = () => { muted.has(pid) ? muted.delete(pid) : muted.add(pid); if (rtc[pid]) rtc[pid].audio.muted = deaf || muted.has(pid); N.people(box); };
      const low = p.name.toLowerCase(), friend = st && st.friends.some(f => f.name.toLowerCase() === low);
      const add = el('button', row, '', friend ? 'Friends' : asked.has(low) ? 'Sent' : 'Add friends');
      add.disabled = !!friend || asked.has(low);
      add.onclick = async () => {
        if (!localStorage.getItem('dd_session')) return alert('Log in to add friends.');
        try { await addFriend(p.name); N.people(box); } catch (e) { alert(e.message); }
      };
    });
  };

  // speaker icon: 1 = mic on and quiet (black), 2 = talking (flashes green)
  function speaker(body, waves) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = body; x.beginPath();
    [[4, 22], [18, 22], [36, 6], [36, 58], [18, 42], [4, 42]].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.fill();
    x.strokeStyle = waves; x.lineWidth = 5; x.lineCap = 'round';
    [11, 20].forEach(r => { x.beginPath(); x.arc(38, 32, r, -0.8, 0.8); x.stroke(); });
    return new THREE.CanvasTexture(c);
  }
  let tex = null, mine = null, analyser = null, audioCtx = null, talkUntil = 0;
  function talkState() {
    if (!mic || !analyser || !mic.getAudioTracks()[0].enabled) return 0;
    const d = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(d);
    if (d.some(v => Math.abs(v - 128) > 10)) talkUntil = Date.now() + 400;
    return Date.now() < talkUntil ? 2 : 1;
  }
  function showSpeaker(holder, o, v) {
    tex = tex || [speaker('#111', '#111'), speaker('#7f0', '#7f0'), speaker('#7f0', '#111')];
    let s = holder.spk;
    if (!s) { s = holder.spk = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false })); s.scale.set(1.4, 1.4, 1); s.position.y = 8.9; }
    if (!v) { if (s.parent) s.parent.remove(s); return; }
    const host = o ? o.g : window.__ddNet.player().g;
    if (s.parent !== host) window.__ddNet.attach(o, s);
    s.material.map = tex[v === 2 ? 1 + Math.floor(Date.now() / 250) % 2 : 0];
  }
  const line = t => { el('div', log, '', t); while (log.children.length > 30) log.firstChild.remove(); log.scrollTop = 1e6; };
  function say() {
    const text = input.value.trim(); if (!text || !window.__ddNet.player()) return;
    send({ t: 'chat', text, name }); line(name + ' : ' + text); bubble(null, text); input.value = ''; input.blur();
  }
  sendBtn.onclick = say;
  input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') say(); });

  // ---------- voice ----------
  function hang(pid) { const r = rtc[pid]; if (r) { r.pc.close(); r.audio.remove(); delete rtc[pid]; } }
  function peer(pid) {
    hang(pid);
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    const audio = el('audio', document.body); audio.autoplay = true; audio.muted = deaf || muted.has(pid); audio.setAttribute('playsinline', '');
    mic.getTracks().forEach(t => pc.addTrack(t, mic));
    pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); };
    pc.onicecandidate = e => e.candidate && send({ t: 'rtc', to: pid, ice: e.candidate });
    return (rtc[pid] = { id: pid, pc, audio, wait: [] });
  }
  async function signal(m) {
    if (!mic) return;
    if (m.t === 'voice') {
      if (!m.on) return hang(m.id);
      const r = peer(m.id); await r.pc.setLocalDescription(await r.pc.createOffer());
      return send({ t: 'rtc', to: m.id, sdp: r.pc.localDescription });
    }
    let r = rtc[m.id];
    if (m.sdp && m.sdp.type === 'offer') r = peer(m.id);
    if (!r) return;
    if (m.sdp) {
      await r.pc.setRemoteDescription(m.sdp);
      for (const c of r.wait.splice(0)) await r.pc.addIceCandidate(c);
      if (m.sdp.type === 'offer') { await r.pc.setLocalDescription(await r.pc.createAnswer()); send({ t: 'rtc', to: m.id, sdp: r.pc.localDescription }); }
    } else if (m.ice) { if (r.pc.remoteDescription) await r.pc.addIceCandidate(m.ice); else r.wait.push(m.ice); }
  }
  function voiceOff() {
    send({ t: 'voice', on: false }); Object.keys(rtc).forEach(hang);
    if (mic) mic.getTracks().forEach(t => t.stop()); mic = null; voiceBtn.style.background = ''; voiceBtn.innerHTML = MIC; analyser = null;
  }
  voiceBtn.onclick = async () => {
    if (mic) { // already connected: just switch the mic off or on
      const t = mic.getAudioTracks()[0]; t.enabled = !t.enabled; talkUntil = 0;
      voiceBtn.style.background = t.enabled ? '#7f0' : '#e33'; voiceBtn.innerHTML = t.enabled ? MIC : MIC_OFF;
      return line(t.enabled ? 'Mic on.' : 'Mic off. You can still hear others.');
    }
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return line('Microphone was not allowed.'); }
    voiceBtn.style.background = '#7f0';
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume();
    analyser = audioCtx.createAnalyser(); analyser.fftSize = 512; audioCtx.createMediaStreamSource(mic).connect(analyser);
    send({ t: 'voice', on: true });
  };

  // ---------- network ----------
  function leave() {
    const old = ws; ws = null; N.on = false; N.round = null; lookText = '';
    if (old) { old.onclose = old.onmessage = old.onopen = null; old.close(); }
    Object.keys(peers).forEach(drop); voiceOff(); log.innerHTML = ''; wait.textContent = '';
  }
  N.stop = () => { N.kicked = null; leave(); };
  addEventListener('pagehide', leave);
  function connect() {
    if (!N.on || (ws && ws.readyState < 2)) return;
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/?room=' + encodeURIComponent(room));
    ws.onmessage = e => {
      const m = JSON.parse(e.data), api = window.__ddNet;
      if (m.t === 'hi') { id = m.id; offset = m.now - Date.now(); return; }
      if (m.t === 'pong') { ping = Date.now() - m.at; offset = m.now + ping / 2 - Date.now(); return; }
      if (m.t === 'gone') return drop(m.id);
      if (m.t === 'voice' || m.t === 'rtc') return signal(m).catch(() => hang(m.id));
      const p = peers[m.id] || (peers[m.id] = {});
      if (m.t === 'chat') { line(m.name + ' : ' + m.text); if (p.o) bubble(p.o, m.text); return; }
      if (!api.player()) return;
      if (m.t === 'parts') { if (!N.host && m.seed === N.round) api.setParts(m.list); return; }
      if (m.t === 'hit') return m.k ? window.__lbAdd('Kills', 1) : window.__ddHit(m.dmg, m.id);
      if (m.t === 'pos') { p.seen = Date.now(); p.stats = m.s; }
      if (m.t === 'look') { p.name = String(m.name).slice(0, 16); if (m.look) p.look = m.look; }
      if (m.t === 'look' && m.need) { if (m.to === id) lookText = ''; return; }
      if (m.t === 'pos' && !p.o && Date.now() - (p.asked || 0) > 2000) { p.asked = Date.now(); send({ t: 'look', need: true, to: m.id }); }
      if (m.t === 'look') {
        const isNew = !p.o;
        if (p.o) api.remove(p.o);
        p.o = api.make(m.look); api.attach(p.o, sprite(String(m.name).slice(0, 16), 'rgba(0,0,0,.55)', '#fff', 6.3));
        if (isNew) lookText = ''; // send my look back so a new player sees me
      } else if (p.o) { api.apply(p.o, m); showSpeaker(p, p.o, m.v); }
    };
    ws.onclose = ev => { Object.keys(peers).forEach(drop); voiceOff(); if (ev.code === 4001 && N.kicked) return N.kicked(); line('Disconnected. Reconnecting…'); setTimeout(connect, 3000); };
    ws.onopen = () => { lookText = ''; line('Joined room ' + room); };
  }
  let ticking = true;
  requestAnimationFrame(tick); // the menu button is needed in solo games too
  // published games: join the same room system as the built-in games
  N.ready = () => !!ws && ws.readyState === 1;
  N.join = (r, kicked) => {
    let user = '';
    try { user = JSON.parse(localStorage.getItem('dd_accounts'))[localStorage.getItem('dd_session')].name; } catch (e) {}
    if (ws) leave();
    name = user || window.__guest(); room = r; N.on = true; N.kicked = kicked;
    N.peers = peers; N.name = name; N.kill = to => send({ t: 'hit', to, k: 1 }); N.hit = (to, dmg) => send({ t: 'hit', to, dmg });
    connect(); if (!ticking) { ticking = true; tick(); }
  };
  function tick() {
    requestAnimationFrame(tick); frames++;
    const api = window.__ddNet, me = api && api.player(), now = Date.now();
    ui.style.display = me && N.on ? 'block' : 'none'; top.style.display = me ? 'flex' : 'none';
    $('#studio').classList.toggle('net', !!me && !!ws);
    mine = mine || {};
    const voice = talkState(); if (me) showSpeaker(mine, null, voice);
    if (!me || !document.getElementById('studio').classList.contains('gm')) { if (ws) leave(); ui.style.display = top.style.display = 'none'; $('#studio').classList.remove('net'); return; }
    [...top.children].slice(1).forEach(b => { b.style.display = N.on ? '' : 'none'; });
    if (!N.on) return;
    Object.keys(peers).forEach(pid => { if (peers[pid].seen && now - peers[pid].seen > 6000) drop(pid); }); // frozen or vanished players
    const t = now + offset, seed = Math.floor(t / 82000), e = (t % 82000) / 1000;
    let h = seed; for (const c of room) h = (h * 31 + c.charCodeAt(0)) % 100003;
    if (!room.startsWith('g:') && !api.round(KINDS[h % KINDS.length], e, seed) && e >= 5) wait.textContent = 'Next round in ' + Math.ceil(82 - e) + 's';
    else wait.textContent = '';
    N.host = !Object.entries(peers).some(([pid, p]) => +pid < id && now - p.seen < 2000);
    if (N.host && now - lastParts > 150) { lastParts = now; const list = api.parts(); if (list) send({ t: 'parts', seed: N.round, list }); }
    if (now - lastPos > 66) { lastPos = now; send(Object.assign({ t: 'pos', v: voice, s: window.__lbStats() }, api.pose())); }
    if (now - lastLook > 1000) {
      lastLook = now;
      const look = api.look(), s = JSON.stringify(look);
      if (s !== lookText && s.length < 250000) { lookText = s; send({ t: 'look', look, name }); }
    }
  }
  setInterval(() => {
    send({ t: 'ping', at: Date.now() });
    fps = frames; frames = 0;
    dbg.textContent = 'FPS ' + fps + ' · ping ' + ping + ' ms · players ' + (Object.keys(peers).length + 1);
  }, 1000);

  $('#gdMulti').onclick = () => {
    let user = '';
    try { user = JSON.parse(localStorage.getItem('dd_accounts'))[localStorage.getItem('dd_session')].name; } catch (e) {}
    const r = prompt('Room code (friends type the same one):', 'lobby'); if (r === null) return;
    name = user || window.__guest(); room = r.trim().toLowerCase().slice(0, 20) || 'lobby';
    N.on = true;
    if (window.__mode === 'sword') room = ('s:' + room).slice(0, 20);
    N.peers = peers; N.name = name; N.kill = to => send({ t: 'hit', to, k: 1 }); N.hit = (to, dmg) => send({ t: 'hit', to, dmg });
    window.__ddLoad(window.__mode === 'sword' ? 'Sword Fight' : 'Disaster Survival', 'DEDONNI CO.', () => {
      window.__ddGame.start();
      if (ws) leave(); N.on = true; connect(); if (!ticking) { ticking = true; tick(); }
    }, () => ws && ws.readyState === 1);
  };
  $('#gdSolo').addEventListener('click', () => { if (N.on) location.reload(); });

  // ---------- backup ----------
  const panel = $('#gdPanel');
  const button = (text, fn) => { const b = el('button', panel, '', text); b.className = 'gdBtn'; b.onclick = fn; };
  button('Download backup', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({}, localStorage))], { type: 'application/json' }));
    a.download = 'dedonni-backup.json'; a.click();
  });
  button('Restore backup', () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json';
    i.onchange = async () => {
      try { Object.entries(JSON.parse(await i.files[0].text())).forEach(([k, v]) => localStorage.setItem(k, v)); location.reload(); }
      catch (e) { document.querySelector('#gdMsg').textContent = 'That backup file could not be read.'; }
    };
    i.click();
  });
})();
