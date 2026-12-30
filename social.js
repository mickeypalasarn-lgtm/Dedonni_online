// Coins, weekly reward, online dots, friend menu, profile and chat.
(function () {
  const P = window.__ddPic, $ = s => document.querySelector(s);
  const el = (tag, parent, css, text) => { const e = document.createElement(tag); e.style.cssText = css || ''; if (text != null) e.textContent = text; parent.appendChild(e); return e; };
  const btn = (p, text, fn, css) => { const b = el('button', p, 'font:700 14px Arial;padding:10px 14px;border:2px solid #000;color:#000;background:#c0c0c0;' + (css || ''), text); b.onclick = e => { e.stopPropagation(); Promise.resolve(fn()).catch(x => alert(x.message)); }; return b; };
  const who = () => localStorage.getItem('dd_session') || '';
  async function api(op, more) {
    const r = await fetch('/api/users/social', { method: 'POST', headers: { 'x-key': localStorage.getItem('dd_user_key_' + who()) || '' }, body: JSON.stringify(Object.assign({ op }, more)) });
    const j = await r.json(); if (!r.ok) throw Error(j.error); return j;
  }
  el('style', document.head, '', '#nu .friends [data-id]{position:relative;cursor:pointer}#nu .friends .on::after{content:"";position:absolute;top:0;right:4%;margin-top:72%;width:20%;aspect-ratio:1;border-radius:50%;background:#0f0}@keyframes ddBob{50%{transform:translateY(-10px) rotate(2deg)}}');

  let state = null, later = false, drawn = '';
  const nick = () => { try { const a = JSON.parse(localStorage.getItem('dd_accounts'))[who()]; return a.nick || a.name; } catch (e) { return ''; } };
  async function poll() {
    const user = who();
    let s = null;
    if (user) s = await api('state', { nick: nick() }).catch(() => null);
    if (user === who()) { state = s; if (s) window.__bwAvatar.setBought(s.owned || []); draw(); }
  }
  function draw() {
    const hi = $('#nuHi'), main = hi && hi.parentNode;
    let box = $('#dcBox');
    if (!state || !main) { if (box) box.remove(); return; }
    main.querySelectorAll('.friends [data-id]').forEach(d => d.classList.toggle('on', state.online.includes(Number(d.dataset.id))));
    const sig = JSON.stringify([state.coins, state.ingots, state.canClaim, later]);
    if (box && main.contains(box) && sig === drawn) return;
    if (box) box.remove();
    drawn = sig;
    box = el('div', main, 'align-self:flex-end;margin-left:auto;width:max-content;max-width:100%;text-align:right'); box.id = 'dcBox'; main.prepend(box);
    const bar = el('div', box, 'display:inline-flex;gap:8px;background:#aaa;border:3px solid #000;padding:6px');
    el('b', bar, 'padding:8px', `🪙 ${state.coins} Dedocoins`);
    btn(bar, `🧱 ${state.ingots} Dedoingots ⇄`, async () => { if (confirm('Convert 100 Dedocoins into 1 Dedoingot?')) { await api('convert'); await poll(); } });
    if (!state.canClaim || later) return;
    const card = el('div', box, 'margin-top:8px;background:#848484;border:2px solid #000;padding:10px;text-align:center');
    el('b', card, 'display:block;margin-bottom:8px', 'Your weekly log in is here!');
    el('div', card, 'font:700 20px Arial;margin-bottom:8px', '🪙 10 Dedocoins');
    btn(card, 'Claim!', async () => { await api('claim'); await poll(); }, 'background:#5f0;margin-right:8px');
    btn(card, 'Claim later', () => { later = true; draw(); }, 'background:#f33');
  }

  let pop = null, panel = null, timer = 0;
  const closePop = () => { if (pop) pop.remove(); pop = null; };
  function menu(anchor, f) {
    closePop();
    const r = anchor.getBoundingClientRect();
    pop = el('div', document.body, `position:fixed;z-index:8000;left:${Math.max(8, Math.min(r.left, innerWidth - 300))}px;top:${Math.min(r.bottom, innerHeight - 110)}px;background:#fff;border:3px solid #000;padding:8px;color:#000`);
    el('b', pop, 'display:block;margin-bottom:8px;font:700 13px Arial', 'You are friends with them');
    const row = el('div', pop, 'display:flex;gap:6px');
    btn(row, 'Unfriend', () => unfriend(f), 'background:#f00');
    btn(row, 'Chat', () => chat(f));
    btn(row, '✕', closePop);
    btn(row, '⋮', () => profile(f), 'background:#fff');
  }
  async function unfriend(f) {
    if (!confirm('Unfriend ' + f.name + '?')) return;
    await window.__ddFriends.answer('remove', f.id); closePop(); close();
  }
  function close() {
    clearInterval(timer);
    const p = panel; panel = null; if (!p) return;
    p.side.style.transform = 'translateX(100%)'; setTimeout(() => p.back.remove(), 300);
  }
  function open() {
    closePop(); close();
    const back = el('div', document.body, 'position:fixed;inset:0;z-index:8500;background:#0006');
    const side = el('div', back, 'position:absolute;top:0;right:0;bottom:0;width:min(420px,100%);box-sizing:border-box;padding:12px;display:flex;flex-direction:column;gap:10px;background:linear-gradient(#fff,#bbb);border-left:3px solid #000;color:#000;font:14px Arial;transform:translateX(100%);transition:transform .3s');
    const head = el('div', side, 'display:flex;gap:10px;align-items:center');
    btn(head, '✕', close, 'background:#f00');
    side.getBoundingClientRect(); side.style.transform = 'none';
    panel = { back, side, head };
    return panel;
  }
  const picture = (p, f, size) => { const c = P.pic(p, size); c.style.flex = 'none'; P.circle(c, f.face, f.skin, f); return c; };
  async function profile(f) {
    const info = await api('profile', { id: f.id }), { side } = open();
    const c = picture(side, f, 180); c.style.alignSelf = 'center'; c.style.animation = 'ddBob 2s ease-in-out infinite';
    el('b', side, 'font-size:20px', info.nick || f.name);
    el('div', side, '', '@' + f.name);
    el('div', side, 'margin:12px 0', `Account info: ID ${f.id} · ${info.online ? '🟢 Online' : 'Offline'}`);
    btn(side, 'Chat with ' + f.name, () => chat(f));
    btn(side, 'Unfriend', () => unfriend(f));
  }
  function chat(f) {
    const p = open(), mine = P.me();
    picture(p.head, f, 40); el('b', p.head, '', f.name);
    const list = el('div', p.side, 'flex:1;overflow:auto');
    const row = el('div', p.side, 'display:flex;gap:6px');
    const input = el('input', row, 'flex:1;min-width:0;font-size:16px;padding:10px;border:2px solid #000'); input.placeholder = 'Type something...'; input.maxLength = 200;
    let last = '';
    const show = j => {
      const sig = JSON.stringify(j.messages); if (panel !== p || sig === last) return; last = sig;
      list.innerHTML = '';
      j.messages.forEach(m => {
        const me = m.from !== f.id, line = el('div', list, `display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-direction:${me ? 'row-reverse' : 'row'}`);
        picture(line, me ? mine : f, 32);
        el('div', line, `border:2px solid #000;padding:8px;max-width:70%;overflow-wrap:anywhere;background:${me ? '#ffa800' : '#fff'}`, m.text);
      });
      list.scrollTop = list.scrollHeight;
    };
    const load = () => api('chat', { id: f.id }).then(show).catch(() => {});
    const send = async () => { const text = input.value.trim(); if (!text) return; show(await api('send', { id: f.id, text })); input.value = ''; };
    btn(row, '➤', send);
    input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send().catch(x => alert(x.message)); };
    load(); timer = setInterval(load, 2500);
  }
  async function buy(item, pay) { const user = who(), s = await api('buy', { item, pay }); if (user !== who()) return; state = s; window.__bwAvatar.setBought(s.owned); draw(); }
  window.__ddSocial = { menu, buy };
  setInterval(draw, 700);
  setInterval(poll, 5000); poll();
})();
