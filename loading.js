// Loading screen: black first, then text and spinning D, X after 10 seconds, fades when ready.
(function () {
  let pending = 0, box = null;
  const M = window.THREE && THREE.DefaultLoadingManager;
  if (M) { // count textures and models that are still loading
    const start = M.itemStart, end = M.itemEnd;
    M.itemStart = u => { pending++; start(u); };
    M.itemEnd = u => { pending--; end(u); };
  }
  const css = document.createElement('style');
  css.textContent = '#ddLoad{position:fixed;inset:0;z-index:200000;background:#000;color:#fff;font:700 16px Arial;transition:opacity .6s;touch-action:none}#ddLoad>div{opacity:0;transition:opacity .5s}#ddLoad.show>div{opacity:1}#ddSpin{position:absolute;right:7%;bottom:13%;width:72px;height:72px;box-sizing:border-box;border:3px solid #ffa800;color:#ffbb00;font:900 48px/66px "Arial Black",Arial;text-align:center;animation:ddSpin 1.4s infinite}@keyframes ddSpin{0%{transform:rotate(0);animation-timing-function:ease-in-out}43%,100%{transform:rotate(360deg)}}';
  document.head.appendChild(css);
  const stop = () => {
    const b = box; box = null; if (!b) return;
    b.style.opacity = 0; b.style.pointerEvents = 'none'; setTimeout(() => b.remove(), 700);
  };
  window.__ddLoad = function (name, author, start, connected) {
    if (box) return;
    const b = box = document.createElement('div'); b.id = 'ddLoad';
    b.innerHTML = '<div><button hidden style="position:absolute;top:4%;left:4%;background:none;border:0;color:#fff;font-size:56px">✕</button><div style="position:absolute;left:3%;right:3%;bottom:24%"><div id="ddName" style="font-size:clamp(34px,7vw,80px)"></div><div id="ddBy" style="margin-top:16px"></div></div><div id="ddSpin">D</div><div style="position:absolute;left:1%;bottom:8%">Connecting to server...</div><div style="position:absolute;left:0;right:0;bottom:6%;height:5px;background:#fff"></div></div>';
    b.querySelector('#ddName').textContent = name;
    b.querySelector('#ddBy').textContent = 'By : ' + author;
    const x = b.querySelector('button'); x.onclick = () => location.reload();
    document.body.appendChild(b);
    setTimeout(() => b.classList.add('show'), 500);
    setTimeout(() => { x.hidden = false; }, 10000);
    // start loading only after the black screen and text are on screen
    setTimeout(async () => {
      try { await start(); } catch (e) { stop(); return alert(e.message); }
      const began = Date.now(); let calm = 0;
      const check = () => {
        if (box !== b) return;
        const ready = pending <= 0 && (!connected || connected()) && [...document.images].every(i => i.complete);
        calm = ready ? calm + 1 : 0;
        if (calm >= 5 && Date.now() - began > 1800) return stop();
        setTimeout(check, 200);
      };
      requestAnimationFrame(() => requestAnimationFrame(check));
    }, 1100);
  };
  window.__ddLoad.stop = stop;
})();
