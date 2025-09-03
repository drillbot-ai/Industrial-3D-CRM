// applyTheme.js - listens to settings:changed and applies theme tokens
function applyThemeFromSettings(s){
  if(!s) return;
  const r = document.documentElement;
  // Colors (base tokens)
  if(s.backgroundColor) r.style.setProperty('--color-bg', s.backgroundColor);
  if(s.surfaceColor) r.style.setProperty('--color-surface', s.surfaceColor);
  if(s.brandColor) r.style.setProperty('--color-brand', s.brandColor);
  if(s.accentColor) r.style.setProperty('--color-accent', s.accentColor);
  if(s.brandColor) r.style.setProperty('--sidebar-bg-start', s.brandColor);
  if(s.accentColor) r.style.setProperty('--sidebar-bg-end', s.accentColor);
  // Explicit sidebar overrides (if provided they win over gradient variables for background & text)
  if(s.sidebarBgColor) r.style.setProperty('--sidebar-bg-solid', s.sidebarBgColor);
  // Legacy alias so old CSS still reacts
  if(s.sidebarBgColor) r.style.setProperty('--sidebar-bg', s.sidebarBgColor); else if(s.brandColor) r.style.setProperty('--sidebar-bg', s.brandColor);
  if(s.sidebarTitleColor) r.style.setProperty('--sidebar-title', s.sidebarTitleColor);
  if(s.sidebarItemColor) r.style.setProperty('--sidebar-item', s.sidebarItemColor);
  if(s.sidebarItemColor) r.style.setProperty('--sidebar-text', s.sidebarItemColor);
  // Derive sidebar text color for contrast
  if(s.brandColor){
    function lumin(hex){
      const c = hex.replace('#','');
      if(c.length!==6) return 0;
      const rC=parseInt(c.slice(0,2),16)/255,gC=parseInt(c.slice(2,4),16)/255,bC=parseInt(c.slice(4,6),16)/255;
      const a=[rC,gC,bC].map(v=> v<=0.03928? v/12.92: Math.pow((v+0.055)/1.055,2.4));
      return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2];
    }
    const baseLum = lumin(s.brandColor);
    const txt = baseLum > 0.5 ? '#111111' : '#f5f5f5';
  // Only set derived values if user did not explicitly override
  if(!s.sidebarItemColor) r.style.setProperty('--sidebar-text', txt); else r.style.setProperty('--sidebar-text', s.sidebarItemColor);
  if(!s.sidebarTitleColor) r.style.setProperty('--sidebar-title', txt);
  // Alias legacy var
  const effectiveFg = (!s.sidebarItemColor ? txt : s.sidebarItemColor);
  r.style.setProperty('--sidebar-fg', effectiveFg);
  r.style.setProperty('--sidebar-text-muted', baseLum > 0.5 ? '#333' : '#e5e5e5');
  r.style.setProperty('--sidebar-hover', baseLum > 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.12)');
  }
  if(s.textColor) r.style.setProperty('--color-text', s.textColor);
  if(s.textMutedColor) r.style.setProperty('--color-text-muted', s.textMutedColor);
  if(s.borderColor) r.style.setProperty('--color-border', s.borderColor);
  // Mirror to semantic workspace variables (so CSS using --app-* stays in sync)
  const mirror = {
    '--app-bg':'--color-bg',
    '--app-surface':'--color-surface',
    '--app-card':'--color-surface',
    '--app-border':'--color-border',
    '--app-text':'--color-text',
    '--app-text-muted':'--color-text-muted'
  };
  Object.entries(mirror).forEach(([dest,src])=> {
    const val = r.style.getPropertyValue(src);
    if(val) r.style.setProperty(dest,val);
  });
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
    const darkVars = {
      '--color-bg':'#0f1216',
      '--color-surface':'#1a1f25',
      '--color-text':'#f5f5f5',
      '--color-text-muted':'#a1a1aa',
      '--color-border':'#2d3540'
    };
    Object.entries(darkVars).forEach(([k,v])=> r.style.setProperty(k,v));
    // propagate to semantic
    r.style.setProperty('--app-bg', darkVars['--color-bg']);
    r.style.setProperty('--app-surface', darkVars['--color-surface']);
    r.style.setProperty('--app-card', darkVars['--color-surface']);
    r.style.setProperty('--app-border', darkVars['--color-border']);
    r.style.setProperty('--app-text', darkVars['--color-text']);
    r.style.setProperty('--app-text-muted', darkVars['--color-text-muted']);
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
