// Fills the home screen with the face avatar, real friends and published games.
(function () {
  const el = (tag, parent, css, text) => { const e = document.createElement(tag); e.style.cssText = css || ''; if (text) e.textContent = text; parent.appendChild(e); return e; };
  const face = (circle, face_, skin, body) => { circle.innerHTML = ''; window.__ddPic.circle(window.__ddPic.pic(circle, 0), face_, skin, body); circle.firstChild.style.cssText = 'display:block;width:100%;height:100%;border-radius:50%'; };
  let friendsSeen = '', myLook = '';
  async function games(grid) {
    const list = await window.__ddGames.fetch().catch(() => []);
    list.filter(g => !g.off || g.mine).forEach(g => {
      const c = el('div', grid);
      const th = el('div', c, 'background:#c0c0c0;border:3px solid #000;aspect-ratio:3/2;display:flex;align-items:center;justify-content:center');
      face(el('div', th, 'width:40%;aspect-ratio:1'), g.face, g.skin, { id: g.uid, pv: g.pv });
      const r = el('div', c); r.className = 'bar';
      el('span', r, '', `${g.name} by ${g.author}`);
      const button = (text, color, fn) => { const b = el('button', r, 'font-weight:700;padding:8px 14px;border:3px solid #000;color:#000;background:' + color, text); b.onclick = fn; };
      if (!g.off) button('Play', '#66ff00', () => window.__ddGames.play(g));
      if (g.mine) button('Manage', '#ffa800', () => window.__ddGames.list());
    });
  }
  setInterval(() => {
    const hi = document.querySelector('#nuHi'); if (!hi) return;
    const main = hi.parentNode, row = main.querySelector('.friends'), grid = main.querySelector('.grid');
    if (!hi.dataset.dd) {
      hi.dataset.dd = 1; friendsSeen = '';
      myLook = '';
      const more = hi.nextElementSibling.querySelector('button');
      more.textContent = 'Find friends'; more.onclick = () => window.__ddFriends.open();
      el('div', main).id = 'ddAsks'; main.insertBefore(main.lastChild, row);
      games(grid);
    }
    const look = JSON.stringify(window.__bwAvatar.config());
    if (look !== myLook) { myLook = look; const m = window.__ddPic.me(); face(hi.querySelector('.circ'), m.face, m.skin, m); }
    const s = window.__ddFriends.state(), friends = s ? s.friends : [], asks = s ? s.incoming : [], now = JSON.stringify([friends, asks, s && s.id]);
    if (now === friendsSeen) return;
    friendsSeen = now;
    hi.nextElementSibling.querySelector('span').textContent = `Friends (${friends.length})` + (s ? `. Your ID: ${s.id}` : '');
    row.innerHTML = '';
    // pending friend requests stay here until they are accepted or denied
    const box = main.querySelector('#ddAsks'); box.innerHTML = '';
    if (asks.length) el('b', box, 'display:block', `Friend requests (${asks.length})`);
    asks.forEach(u => {
      const r = el('div', box, 'display:flex;gap:8px;align-items:center;background:#6c6c6c;border:3px solid #000;padding:6px;margin:6px 0');
      face(el('div', r, 'width:48px;height:48px;flex:none'), u.face, u.skin, u);
      el('span', r, 'flex:1;min-width:0;overflow-wrap:anywhere;font-weight:700', u.name);
      [['Accept', 'accept', '#66ff00'], ['Deny', 'deny', '#ff5555']].forEach(([label, action, color]) => {
        const b = el('button', r, 'font-weight:700;padding:8px 12px;border:3px solid #000;color:#000;background:' + color, label);
        b.onclick = () => { b.disabled = true; window.__ddFriends.answer(action, u.id).catch(e => { b.disabled = false; alert(e.message); }); };
      });
    });
    friends.slice(0, 5).forEach(f => { const d = el('div', row); const c = el('div', d); c.className = 'circ'; face(c, f.face, f.skin, f); el('small', d, '', f.name); d.dataset.id = f.id; d.onclick = () => window.__ddSocial.menu(d, f); });
  }, 500);
})();
