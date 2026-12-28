// Fills the home screen with the face avatar, real friends and published games.
(function () {
  const el = (tag, parent, css, text) => { const e = document.createElement(tag); e.style.cssText = css || ''; if (text) e.textContent = text; parent.appendChild(e); return e; };
  const face = (circle, face_, skin) => { circle.innerHTML = ''; window.__ddPic.circle(window.__ddPic.pic(circle, 0), face_, skin); circle.firstChild.style.cssText = 'display:block;width:100%;height:100%;border-radius:50%'; };
  let friendsSeen = '';
  async function games(grid) {
    const list = await window.__ddGames.fetch().catch(() => []);
    list.filter(g => !g.off || g.mine).forEach(g => {
      const c = el('div', grid);
      const th = el('div', c, 'background:#c0c0c0;border:3px solid #000;aspect-ratio:3/2;display:flex;align-items:center;justify-content:center');
      face(el('div', th, 'width:40%;aspect-ratio:1'), g.face, g.skin);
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
      const m = window.__ddPic.me(); face(hi.querySelector('.circ'), m.face, m.skin);
      const more = hi.nextElementSibling.querySelector('button');
      more.textContent = 'Find friends'; more.onclick = () => window.__ddFriends.open();
      games(grid);
    }
    const s = window.__ddFriends.state(), friends = s ? s.friends : [], now = JSON.stringify([friends, s && s.id]);
    if (now === friendsSeen) return;
    friendsSeen = now;
    hi.nextElementSibling.querySelector('span').textContent = `Friends (${friends.length})` + (s ? `. Your ID: ${s.id}` : '');
    row.innerHTML = '';
    friends.slice(0, 5).forEach(f => { const d = el('div', row); const c = el('div', d); c.className = 'circ'; face(c, f.face, f.skin); el('small', d, '', f.name); });
  }, 500);
})();
