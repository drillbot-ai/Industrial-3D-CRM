// applyTheme.js - listens to settings:changed and applies theme tokens
function applyThemeFromSettings(s){
  if(!s) return;
  const r = document.documentElement;
  if(s.brandColor) r.style.setProperty('--color-accent', s.brandColor);
  if(s.accentColor) r.style.setProperty('--color-accent', s.accentColor);
  if(s.fontFamily) r.style.setProperty('--font-body', s.fontFamily);
  if(s.fontTitle) r.style.setProperty('--font-title', s.fontTitle);
  if(s.fontSubtitle) r.style.setProperty('--font-subtitle', s.fontSubtitle);
  if(s.fontAccent) r.style.setProperty('--font-accent', s.fontAccent);
  ['title','subtitle','body','accent'].forEach(kind=> {
    if(s[`${kind}Size`]) r.style.setProperty(`--${kind}-size`, s[`${kind}Size`]);
    if(s[`${kind}Weight`]) r.style.setProperty(`--${kind}-weight`, s[`${kind}Weight`]);
  });
  if(s.backgroundColor) r.style.setProperty('--color-bg', s.backgroundColor);
  if(s.surfaceColor) r.style.setProperty('--color-surface', s.surfaceColor);
  if(s.textColor) r.style.setProperty('--color-text', s.textColor);
  if(s.textMutedColor) r.style.setProperty('--color-text-muted', s.textMutedColor);
  if(s.borderColor) r.style.setProperty('--color-border', s.borderColor);
}

// initial fetch
fetch((import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api') + '/settings')
  .then(r=> r.json()).then(applyThemeFromSettings).catch(()=>{});

window.addEventListener('settings:changed', (ev)=>{
  // If payload provided, use it; else fallback to fetch
  const fromEvent = ev?.detail?.settings;
  if (fromEvent) {
    applyThemeFromSettings(fromEvent);
  } else {
    fetch((import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api') + '/settings')
      .then(r=> r.json()).then(applyThemeFromSettings).catch(()=>{});
  }
});
