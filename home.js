// Fills the home screen with the face avatar, real friends and published games.
(function () {
  const el = (tag, parent, css, text) => { const e = document.createElement(tag); e.style.cssText = css || ''; if (text) e.textContent = text; parent.appendChild(e); return e; };
  const face = (circle, face_, skin, body) => { circle.innerHTML = ''; window.__ddPic.circle(window.__ddPic.pic(circle, 0), face_, skin, body); circle.firstChild.style.cssText = 'display:block;width:100%;height:100%;border-radius:50%'; };
  let friendsSeen = '', myLook = '';
  function pickImage(g, img) {
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
    f.onchange = () => {
      const pic = new Image();
      pic.onload = async () => {
        const c = document.createElement('canvas'); c.width = 420; c.height = 280;
        const k = Math.max(420 / pic.width, 280 / pic.height), w = pic.width * k, h = pic.height * k;
        c.getContext('2d').drawImage(pic, (420 - w) / 2, (280 - h) / 2, w, h);
        const data = c.toDataURL('image/jpeg', 0.7);
        const uk = localStorage.getItem('dd_user_key_' + localStorage.getItem('dd_session')) || '';
        // games are owned by the browser that published them, or by the logged-in account
        const own = localStorage.getItem('dd_owner_key') || '';
        const r = await fetch('/api/games/' + g.id + '/thumb', { method: 'POST', headers: { 'x-key': own, 'x-user': uk }, body: JSON.stringify({ img: data }) });
        if (r.ok) img.src = data; else alert((await r.json()).error);
        URL.revokeObjectURL(pic.src);
      };
      pic.src = URL.createObjectURL(f.files[0]);
    };
    f.click();
  }
  window.__ddDetails = (title, author, src, actions) => {
    const back = el('div', document.body, 'position:fixed;inset:0;z-index:8000;background:#0008;display:flex;align-items:center;justify-content:center;padding:16px');
    const box = el('div', back, 'width:min(420px,100%);background:#848484;border:3px solid #000;padding:12px;color:#000;font:14px Arial;display:flex;flex-direction:column;gap:8px');
    el('img', box, 'width:100%;aspect-ratio:3/2;object-fit:cover').src = src;
    el('b', box, 'font-size:20px', title); el('div', box, '', 'By ' + author);
    actions.concat([['Close', () => {}]]).forEach(([t, fn]) => { el('button', box, 'font-weight:700;padding:10px;border:3px solid #000;color:#000;background:#c0c0c0', t).onclick = () => { back.remove(); fn(); }; });
  };
  async function games(grid) {
    const list = await window.__ddGames.fetch().catch(() => []);
    list.filter(g => !g.off || g.mine).forEach(g => {
      const c = el('div', grid);
      const th = el('div', c, 'background:#c0c0c0;border:3px solid #000;aspect-ratio:3/2;display:flex;align-items:center;justify-content:center');
      const img = el('img', th, 'width:100%;height:100%;object-fit:cover'); img.src = g.img || '/thumb-none.jpg';
      th.style.overflow = 'hidden';
      const r = el('div', c); r.className = 'bar';
      el('span', r, '', `${g.name} by ${g.author}`);
      const button = (text, color, fn) => { const b = el('button', r, 'font-weight:700;padding:8px 14px;border:3px solid #000;color:#000;background:' + color, text); b.onclick = fn; };
      if (!g.off) {
        button('Play solo', '#ffa800', () => window.__ddGames.play(g, true));
        button('▶', '#66ff00', () => window.__ddGames.play(g));
      }
      button('⋮', '#c0c0c0', () => window.__ddDetails(g.name, g.author, th.firstChild.src, [
        ...(g.off ? [] : [['Play solo', () => window.__ddGames.play(g, true)], ['Multiplayer', () => window.__ddGames.play(g)]]),
        ...(g.mine ? [['Set image', () => pickImage(g, th.firstChild)], ['Manage', () => window.__ddGames.list()]] : [])
      ]));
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
