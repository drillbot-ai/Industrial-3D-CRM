// Global lightweight image hover preview
(function(){
  let previewEl=null; let hideT=null;
  function ensure(){ if(!previewEl){ previewEl=document.createElement('div'); previewEl.className='img-fly-preview'; previewEl.style.display='none'; document.body.appendChild(previewEl);} return previewEl; }
  function show(img, ev){ const el=ensure(); clearTimeout(hideT); el.innerHTML=''; const big=document.createElement('img'); big.src=img.dataset.full||img.src; el.appendChild(big); el.style.display='flex'; position(ev); }
  function position(ev){ const el=previewEl; if(!el||el.style.display==='none') return; const pad=16; const vw=window.innerWidth; const vh=window.innerHeight; const rect={ w: el.offsetWidth, h: el.offsetHeight}; let x=ev.clientX+20; let y=ev.clientY+20; if(x+rect.w+pad>vw) x=ev.clientX-rect.w-20; if(y+rect.h+pad>vh) y=vh-rect.h-pad; if(y<pad) y=pad; el.style.left=x+'px'; el.style.top=y+'px'; }
  function hideSoon(){ clearTimeout(hideT); hideT=setTimeout(()=>{ if(previewEl) previewEl.style.display='none'; },40); }
  document.addEventListener('mouseover', e=>{ const img=e.target.closest('img.thumb, .thumb img'); if(img){ show(img, e); }});
  document.addEventListener('mousemove', e=>{ const img=e.target.closest('img.thumb, .thumb img'); if(img){ position(e); } else hideSoon(); });
  document.addEventListener('scroll', hideSoon, true);
  window.addEventListener('blur', hideSoon);
})();
