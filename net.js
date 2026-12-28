(function () {
  const $ = s => document.querySelector(s), KINDS = ['Flood', 'Earthquake', 'Volcano', 'Acid Rain', 'Tornado'];
  const N = window.__net = { on: false, round: null };
  let ws, id, offset = 0, ping = 0, name = 'Player', room = '', mic = null, frames = 0, fps = 0, lastPos = 0, lastLook = 0, lookText = '';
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
  const ui = el('div', $('#stuVp'), 'position:absolute;left:8px;top:64px;z-index:20;display:none;max-width:280px;color:#fff;font:13px Arial');
  const bar = el('div', ui);
  const chatBtn = el('button', bar, btnCss, 'Chat'), setBtn = el('button', bar, btnCss, 'Settings');
  const chat = el('div', ui, 'background:rgba(0,0,0,.6);border-radius:6px;padding:6px');
  const log = el('div', chat, 'max-height:120px;overflow-y:auto;margin-bottom:4px;word-break:break-word');
  const input = el('input', chat, 'width:170px;font-size:16px;padding:5px'); input.maxLength = 120; input.placeholder = 'Say something';
  const sendBtn = el('button', chat, btnCss, 'Send');
  const sett = el('div', ui, 'display:none;background:rgba(0,0,0,.75);border-radius:6px;padding:8px');
  const dbg = el('div', ui, 'display:none;background:rgba(0,0,0,.6);padding:4px 6px;margin-top:4px');
  const dbgBtn = el('button', sett, btnCss, 'Performance debug'), voiceBtn = el('button', sett, btnCss, 'Voice: connect');
  const flip = e => { e.style.display = e.style.display === 'none' ? 'block' : 'none'; };
  chatBtn.onclick = () => flip(chat); setBtn.onclick = () => flip(sett); dbgBtn.onclick = () => flip(dbg);
  const line = t => { el('div', log, '', t); while (log.children.length > 30) log.firstChild.remove(); log.scrollTop = 1e6; };
  function say() {
    const text = input.value.trim(); if (!text || !window.__ddNet.player()) return;
    send({ t: 'chat', text, name }); line(name + ': ' + text); bubble(null, text); input.value = ''; input.blur();
  }
  sendBtn.onclick = say;
  input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') say(); });

  // ---------- voice ----------
  function hang(pid) { const r = rtc[pid]; if (r) { r.pc.close(); r.audio.remove(); delete rtc[pid]; } }
  function peer(pid) {
    hang(pid);
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    const audio = el('audio', document.body); audio.autoplay = true; audio.setAttribute('playsinline', '');
    mic.getTracks().forEach(t => pc.addTrack(t, mic));
    pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); };
    pc.onicecandidate = e => e.candidate && send({ t: 'rtc', to: pid, ice: e.candidate });
    return (rtc[pid] = { pc, audio, wait: [] });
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
    if (mic) mic.getTracks().forEach(t => t.stop()); mic = null; voiceBtn.textContent = 'Voice: connect';
  }
  voiceBtn.onclick = async () => {
    if (mic) return voiceOff();
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return line('Microphone was not allowed.'); }
    voiceBtn.textContent = 'Voice: disconnect'; send({ t: 'voice', on: true });
  };

  // ---------- network ----------
  function connect() {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/?room=' + encodeURIComponent(room));
    ws.onmessage = e => {
      const m = JSON.parse(e.data), api = window.__ddNet;
      if (m.t === 'hi') { id = m.id; offset = m.now - Date.now(); return; }
      if (m.t === 'pong') { ping = Date.now() - m.at; offset = m.now + ping / 2 - Date.now(); return; }
      if (m.t === 'gone') return drop(m.id);
      if (m.t === 'voice' || m.t === 'rtc') return signal(m).catch(() => hang(m.id));
      const p = peers[m.id] || (peers[m.id] = {});
      if (m.t === 'chat') { line(m.name + ': ' + m.text); if (p.o) bubble(p.o, m.text); return; }
      if (!api.player()) return;
      if (m.t === 'look') {
        const isNew = !p.o;
        if (p.o) api.remove(p.o);
        p.o = api.make(m.look); api.attach(p.o, sprite(String(m.name).slice(0, 16), 'rgba(0,0,0,.55)', '#fff', 6.3));
        if (isNew) lookText = ''; // send my look back so a new player sees me
      } else if (p.o) api.apply(p.o, m);
    };
    ws.onclose = () => { Object.keys(peers).forEach(drop); voiceOff(); line('Disconnected. Reconnecting…'); setTimeout(connect, 3000); };
    ws.onopen = () => { lookText = ''; line('Joined room ' + room); };
  }
  function tick() {
    requestAnimationFrame(tick); frames++;
    const api = window.__ddNet, me = api.player(), now = Date.now();
    ui.style.display = me ? 'block' : 'none';
    if (!me) { Object.values(peers).forEach(p => { if (p.o) api.remove(p.o); p.o = null; }); lookText = ''; return; }
    const t = now + offset, seed = Math.floor(t / 82000), e = (t % 82000) / 1000;
    let h = seed; for (const c of room) h = (h * 31 + c.charCodeAt(0)) % 100003;
    if (!api.round(KINDS[h % KINDS.length], e, seed) && e >= 5) dbg.dataset.wait = 'Next round in ' + Math.ceil(82 - e) + 's';
    else dbg.dataset.wait = '';
    chatBtn.textContent = dbg.dataset.wait ? 'Chat · ' + dbg.dataset.wait : 'Chat';
    if (now - lastPos > 66) { lastPos = now; send(Object.assign({ t: 'pos' }, api.pose())); }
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
    name = user || 'Guest' + Math.floor(1000 + Math.random() * 9000); room = r.trim().toLowerCase().slice(0, 20) || 'lobby';
    N.on = true;
    window.__ddGame.start();
    if (!ws) { connect(); tick(); }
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
