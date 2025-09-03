// applyTheme.js - listens to settings:changed and applies theme tokens
function applyThemeFromSettings(s){
  if(!s) return;
  const r = document.documentElement;
  // Colors
  if(s.backgroundColor) r.style.setProperty('--color-bg', s.backgroundColor);
  if(s.surfaceColor) r.style.setProperty('--color-surface', s.surfaceColor);
  if(s.brandColor) r.style.setProperty('--color-brand', s.brandColor);
  if(s.accentColor) r.style.setProperty('--color-accent', s.accentColor);
  if(s.textColor) r.style.setProperty('--color-text', s.textColor);
  if(s.textMutedColor) r.style.setProperty('--color-text-muted', s.textMutedColor);
  if(s.borderColor) r.style.setProperty('--color-border', s.borderColor);
  // Typography families
  if(s.fontBody || s.fontFamily) r.style.setProperty('--font-body', s.fontBody || s.fontFamily);
  if(s.fontTitle) r.style.setProperty('--font-title', s.fontTitle);
  if(s.fontSubtitle) r.style.setProperty('--font-subtitle', s.fontSubtitle);
  if(s.fontAccent) r.style.setProperty('--font-accent', s.fontAccent);
  // Typography sizes & weights
  ['title','subtitle','body','accent'].forEach(kind=> {
    if(s[`${kind}Size`]){
      const val = /px$/.test(s[`${kind}Size`])? s[`${kind}Size`]: s[`${kind}Size`] + 'px';
      r.style.setProperty(`--font-${kind}-size`, val);
    }
    if(s[`${kind}Weight`]) r.style.setProperty(`--font-${kind}-weight`, s[`${kind}Weight`]);
  });
  if(s.lineHeight) r.style.setProperty('--font-body-line', s.lineHeight);
  // Dark / Light
  if(s.darkMode){
    // Set explicit dark palette regardless of saved light colors
    const darkVars = {
      '--color-bg':'#0f1216',
      '--color-surface':'#1a1f25',
      '--color-text':'#f5f5f5',
      '--color-text-muted':'#a1a1aa',
      '--color-border':'#2d3540',
      '--white':'#1a1f25'
    };
    Object.entries(darkVars).forEach(([k,v])=> r.style.setProperty(k,v));
    r.setAttribute('data-theme','dark');
    if(document.body) document.body.setAttribute('data-theme','dark');
  } else {
    r.removeAttribute('data-theme');
    if(document.body) document.body.removeAttribute('data-theme');
  }
  // Force repaint for some browsers
  r.classList.add('theme-applied');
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
