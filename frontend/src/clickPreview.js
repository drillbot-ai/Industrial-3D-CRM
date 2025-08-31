// Global click-to-enlarge for any img.thumb
(function(){
  let modal=null; let imgEl=null;
  function ensure(){ if(!modal){ modal=document.createElement('div'); modal.className='img-click-modal'; Object.assign(modal.style,{position:'fixed',inset:0,background:'rgba(0,0,0,0.82)',display:'none',alignItems:'center',justifyContent:'center',zIndex:9999,padding:'2rem',cursor:'zoom-out'}); imgEl=document.createElement('img'); Object.assign(imgEl.style,{maxWidth:'90%;max-height:90%;object-fit:contain;box-shadow:0 0 20px rgba(0,0,0,0.6);border-radius:10px;background:#111;'}); modal.appendChild(imgEl); modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true'); modal.addEventListener('click', hide); document.addEventListener('keydown', e=>{ if(e.key==='Escape') hide();}); document.body.appendChild(modal);} }
  function show(src, alt){ ensure(); imgEl.src=src; imgEl.alt=alt||''; modal.style.display='flex'; modal.tabIndex = -1; modal.focus({preventScroll:true}); }
  function hide(){ if(modal) modal.style.display='none'; imgEl.src=''; }
  document.addEventListener('click', e=>{ const t=e.target; if(t && t.tagName==='IMG' && t.classList.contains('thumb')){ e.stopPropagation(); const src= t.dataset.full|| t.src; show(src, t.alt); }});
  // Keyboard activation when images are focused (Enter / Space)
  document.addEventListener('keydown', e=>{
    if((e.key==='Enter' || e.key===' ') && document.activeElement && document.activeElement.tagName==='IMG' && document.activeElement.classList.contains('thumb')){
      e.preventDefault();
      const t = document.activeElement;
      show(t.currentSrc || t.src, t.alt);
    }
  });
  // Make existing .thumb images focusable (only once at init)
  function markFocusable(){
    document.querySelectorAll('img.thumb').forEach(img=>{ if(!img.hasAttribute('tabindex')) img.tabIndex=0; img.style.cursor='zoom-in'; });
  }
  markFocusable();
  // Observe DOM mutations to add tabindex to future images
  const obs = new MutationObserver(()=> markFocusable());
  obs.observe(document.documentElement,{childList:true, subtree:true});
})();
