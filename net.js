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
  const vp = $('#stuVp'), box = 'position:absolute;z-index:100;display:none;';
  const top = el('div', vp, box + 'left:62px;top:6px;background:#000;padding:2px 6px;height:50px');
  const icon = (t, label) => { const e = el('button', top, 'width:46px;height:46px;margin:2px 4px;font-size:24px;background:#777;border:2px solid #ccc;padding:0', t); e.setAttribute('aria-label', label); return e; };
  const chatBtn = icon('💬', 'Chat'), voiceBtn = icon('🎤', 'Voice chat'), setBtn = icon('\u2699', 'Performance debug');
  const ui = el('div', vp, box + 'left:10px;top:64px;width:min(340px,70vw);font:13px Arial;color:#000');
  const wait = el('div', ui, 'color:#000;font-weight:700');
  const chat = el('div', ui, 'background:#909090;border:3px solid #000;padding:8px');
  const log = el('div', chat, 'height:130px;overflow-y:auto;margin-bottom:6px;word-break:break-word');
  const bar = el('div', chat, 'display:flex;border:3px solid #000');
  const input = el('input', bar, 'flex:1;min-width:0;font-size:16px;padding:6px;background:#c6c6c6;border:0'); input.maxLength = 120;
  const sendBtn = el('button', bar, 'width:44px;background:#fff;border:0;border-left:3px solid #000;font-size:20px', '\u27A4');
  const dbg = el('div', ui, 'display:none;background:rgba(0,0,0,.6);color:#fff;padding:4px 6px;margin-top:4px');
  const flip = e => { e.style.display = e.style.display === 'none' ? 'block' : 'none'; };
  chatBtn.onclick = () => flip(chat); setBtn.onclick = () => flip(dbg);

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
    if (!mic || !analyser) return 0;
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
    if (mic) mic.getTracks().forEach(t => t.stop()); mic = null; voiceBtn.style.background = '#777'; analyser = null;
  }
  voiceBtn.onclick = async () => {
    if (mic) return voiceOff();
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
    Object.keys(peers).forEach(drop); voiceOff();
  }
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
      if (m.t === 'chat') { line(m.name + ': ' + m.text); if (p.o) bubble(p.o, m.text); return; }
      if (!api.player()) return;
      if (m.t === 'parts') { if (!N.host && m.seed === N.round) api.setParts(m.list); return; }
      if (m.t === 'hit') return m.k ? window.__lbAdd('Kills', 1) : window.__ddHit(m.dmg, m.id);
      if (m.t === 'pos') { p.seen = Date.now(); p.stats = m.s; }
      if (m.t === 'look') p.name = String(m.name).slice(0, 16);
      if (m.t === 'look' && m.need) { if (m.to === id) lookText = ''; return; }
      if (m.t === 'pos' && !p.o && Date.now() - (p.asked || 0) > 2000) { p.asked = Date.now(); send({ t: 'look', need: true, to: m.id }); }
      if (m.t === 'look') {
        const isNew = !p.o;
        if (p.o) api.remove(p.o);
        p.o = api.make(m.look); api.attach(p.o, sprite(String(m.name).slice(0, 16), 'rgba(0,0,0,.55)', '#fff', 6.3));
        if (isNew) lookText = ''; // send my look back so a new player sees me
      } else if (p.o) { api.apply(p.o, m); showSpeaker(p, p.o, m.v); }
    };
    ws.onclose = () => { Object.keys(peers).forEach(drop); voiceOff(); line('Disconnected. Reconnecting…'); setTimeout(connect, 3000); };
    ws.onopen = () => { lookText = ''; line('Joined room ' + room); };
  }
  let ticking = false;
  function tick() {
    requestAnimationFrame(tick); frames++;
    const api = window.__ddNet, me = api.player(), now = Date.now();
    ui.style.display = top.style.display = me ? 'block' : 'none';
    mine = mine || {};
    const voice = talkState(); if (me) showSpeaker(mine, null, voice);
    if (!me || !document.getElementById('studio').classList.contains('gm')) { if (ws) leave(); return; }
    Object.keys(peers).forEach(pid => { if (peers[pid].seen && now - peers[pid].seen > 6000) drop(pid); }); // frozen or vanished players
    const t = now + offset, seed = Math.floor(t / 82000), e = (t % 82000) / 1000;
    let h = seed; for (const c of room) h = (h * 31 + c.charCodeAt(0)) % 100003;
    if (!api.round(KINDS[h % KINDS.length], e, seed) && e >= 5) wait.textContent = 'Next round in ' + Math.ceil(82 - e) + 's';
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
    window.__ddGame.start();
    if (ws) leave(); N.on = true; connect(); if (!ticking) { ticking = true; tick(); }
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
