(()=>{
const s=document.getElementById('studio'),q=x=>s.querySelector(x);
const h=document.createElement('div');h.id='skHead';h.innerHTML='<i></i>Dedonni Studio';s.prepend(h);
q('#stuTop').insertBefore(q('#stuTools'),q('#sPub'));
const svg=d=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${d}</svg>`)}")`;
const P={undo:"<path d='M9 14 4 9l5-5M4 9h10a6 6 0 010 12h-2'/>",redo:"<path d='m15 14 5-5-5-5M20 9H10a6 6 0 000 12h2'/>",
save:"<path d='M5 3h11l5 5v13H3V3zM7 3v6h8M7 21v-7h10v7'/>",load:"<path d='M3 6h6l2 3h10v11H3z'/>",pub:"<path d='M12 16V4m-5 5 5-5 5 5M4 20h16'/>",
exit:"<path d='M10 3H4v18h6M16 8l4 4-4 4M9 12h11'/>",select:"<path d='M5 3l14 8-6 2-3 6z'/>",move:"<path d='M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3'/>",
rotate:"<path d='M20 12a8 8 0 11-3-6.2M20 3v5h-5'/>",scale:"<path d='M4 4h16v16H4zM9 15l6-6M10 9h5v5'/>",zi:"<path d='M12 5v14M5 12h14'/>",zo:"<path d='M5 12h14'/>",
list:"<path d='M4 6h16M4 12h16M4 18h16'/>",play:"<path d='M7 4l13 8-13 8z' fill='black'/>",stop:"<path d='M6 6h12v12H6z' fill='black'/>",user:"<circle cx='12' cy='8' r='4'/><path d='M4 21c1-9 15-9 16 0'/>"};
const icon=(el,n)=>el&&el.style.setProperty('--i',svg(P[n]));
Object.entries({'#sUndo':'undo','#sRedo':'redo','#sSave':'save','#sLoad':'load','#sPub':'pub','#sClose':'exit','#sZi':'zi','#sZo':'zo','#sExp':'list'}).forEach(([k,n])=>icon(q(k),n));
s.querySelectorAll('#stuTools [data-t]').forEach(b=>{icon(b,b.dataset.t);b.textContent=b.title});
q('#sClose').textContent='Exit';
[['#sTest','play'],['#sPlayer','user']].forEach(([k,n])=>{const b=q(k),up=()=>{const stop=/Stop/.test(b.textContent);b.classList.toggle('stop',stop);b.dataset.l=b.textContent.replace(/^[^A-Za-z]+/,'');icon(b,stop?'stop':n)};new MutationObserver(up).observe(b,{childList:true});up()});
const G={Part:'🧊',Sphere:'⚪',Model:'🧱',Folder:'📁',Script:'📜',LocalScript:'📘',ModuleScript:'📗',Sound:'🎵',SpawnLocation:'🎯',Tool:'🛠️',NPC:'🧍'};
const mb=q('#stuMb');new MutationObserver(()=>{const ins=q('#stuModal h3').textContent.startsWith('Add');mb.classList.toggle('ins',ins);if(ins)mb.querySelectorAll('button').forEach(b=>b.dataset.g=G[b.textContent]||'📦')}).observe(mb,{childList:true});
const mq=matchMedia('(min-width:1000px)'),pr=q('#stuProps'),out=q('#stuTabs [data-p=out]'),pt=q('#stuTabs [data-p=props]');
const fix=()=>{if(mq.matches&&pt.classList.contains('on')&&out.onclick)out.click()};
const lay=()=>{s.classList.toggle('wide',mq.matches);if(mq.matches)q('#stuMid').appendChild(pr);else{q('#stuBot').insertBefore(pr,q('#stuAnim'));if(out.classList.contains('on'))pt.click()}fix()};
mq.addEventListener('change',lay);lay();
new MutationObserver(fix).observe(pt,{attributes:true});
new MutationObserver(fix).observe(s,{attributes:true,attributeFilter:['style']});
})();
