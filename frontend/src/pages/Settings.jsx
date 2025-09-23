import React, { useEffect, useState } from "react";
import { api } from "../api";
import "./settings.css";
import Toast from "../ui/Toast.jsx";

export default function Settings(){
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(0); // timestamp of last successful save
  const [showToast, setShowToast] = useState(false);
  const [active, setActive] = useState('company');
  const [backups, setBackups] = useState([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [numbering, setNumbering] = useState({ estimates:{}, invoices:{}, workOrders:{}, pickups:{}, ul:{} });
  const [backupConfig, setBackupConfig] = useState({ auto:false, intervalMinutes:60, retention:{ maxBackups:30, maxDays:90, maxTotalSizeMB:1024 } });
  const [s, setS] = useState({
  company: "",
    brandColor: "#111827",
    accentColor: '#e8d9b8',
  backgroundColor:'#f8f4ec',
  surfaceColor:'#ffffff',
  textColor:'#1c222b',
  textMutedColor:'#6b7280',
  borderColor:'#d4d4d8',
  sidebarBgColor:'#141922',
  sidebarTitleColor:'#ffffff',
  sidebarItemColor:'#e8e8e8',
  paletteId:'custom',
    taxRateNYC: 0.08875,
    email:"", phone:"", website:"",
    addressLine1:"", addressLine2:"", city:"", state:"", zip:"", country:"",
    logoUrl:"",
  fontFamily: 'system-ui, sans-serif',
  fontTitle: '"Cinzel", serif',
  fontSubtitle: '"Cinzel", serif',
  fontBody: 'system-ui, sans-serif',
  fontAccent: '"Cinzel", serif',
  pricingConfig: {
    '3D Modeling': {
      type: 'hourly',
      baseRate: 85, // $/hour
      complexityMultiplier: { simple: 1.0, medium: 1.3, complex: 1.8, extreme: 2.5 },
      minimumHours: 2,
      setupFee: 150
    },
    'Rendering': {
      type: 'per_image',
      baseRate: 120, // $ per image
      qualityMultiplier: { standard: 1.0, high: 1.5, ultra: 2.2 },
      animationRate: 85, // $ per second
      setupFee: 200
    },
    'Prototype (SLA)': {
      type: 'volume_time',
      materialCost: 0.15, // $/gram
      timeCost: 2.5, // $/hour machine time
      postProcessing: 25, // $ fixed
      complexityMultiplier: { simple: 1.0, medium: 1.2, complex: 1.6 },
      minimumCharge: 45
    },
    'Prototype (FDM)': {
      type: 'volume_time',
      materialCost: 0.08, // $/gram
      timeCost: 1.8, // $/hour machine time
      postProcessing: 15, // $ fixed
      complexityMultiplier: { simple: 1.0, medium: 1.15, complex: 1.4 },
      minimumCharge: 25
    },
    'Simulation Asset': {
      type: 'hourly',
      baseRate: 95, // $/hour
      complexityMultiplier: { simple: 1.0, medium: 1.4, complex: 2.0 },
      minimumHours: 3,
      licenseFee: 300
    },
    'VR/AR Module': {
      type: 'project',
      baseRate: 1500, // $ base project
      interactivityMultiplier: { basic: 1.0, advanced: 1.8, expert: 2.8 },
      platformFee: { mobile: 200, desktop: 150, web: 100 },
      developmentRate: 110 // $/hour for additional dev
    },
    'Consulting': {
      type: 'hourly',
      baseRate: 175, // $/hour
      expertiseMultiplier: { general: 1.0, specialist: 1.3, expert: 1.8 },
      minimumHours: 1,
      travelRate: 85 // $/hour travel time
    },
    'Training Materials': {
      type: 'content',
      baseRate: 85, // $/hour content creation
      formatMultiplier: { document: 1.0, video: 1.5, interactive: 2.2 },
      minimumHours: 4,
      revisionRate: 65 // $/hour for revisions
    }
  }
  });
  const [modules, setModules] = useState({});
  const [customPalettes, setCustomPalettes] = useState([]);
  const [templateVariant, setTemplateVariant] = useState(1);
  const [templateHtml, setTemplateHtml] = useState('');
  const [templateDocType, setTemplateDocType] = useState('estimate'); // 'estimate' | 'work' | 'invoice'
  // Sidebar collapse state MUST be declared before any early returns to keep hook order stable
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  useEffect(()=>{
    // Auto-collapse if horizontal overflow on first layout pass
    requestAnimationFrame(()=>{
      const container = document.querySelector('.settings-layout');
      if(container && container.scrollWidth - container.clientWidth > 40){
        setSidebarCollapsed(true);
      }
    });
  },[]);
  const on = (k,v)=> setS(x=> ({...x, [k]: v}));
  // Live theme broadcast for color/font changes (real-time preview without save)
  const live = (k,v)=> setS(x=> { 
    const next={...x,[k]:v};
    // Direct variable application for instant visual feedback (fallback if listener lags)
    const root = document.documentElement;
  if(k==='sidebarBgColor'){ root.style.setProperty('--sidebar-bg-solid', v||''); root.style.setProperty('--sidebar-bg', v||''); }
  if(k==='sidebarTitleColor'){ root.style.setProperty('--sidebar-title', v||''); }
  if(k==='sidebarItemColor') { root.style.setProperty('--sidebar-item', v||''); root.style.setProperty('--sidebar-text', v||''); root.style.setProperty('--sidebar-fg', v||''); }
    window.dispatchEvent(new CustomEvent('settings:changed',{detail:{settings:next,optimistic:true}})); 
    return next; 
  });
  const updateNested = (section, key, value) => {
    setS(prev => ({ ...prev, [section]: { ...(prev[section]||{}), [key]: value } }));
  };

  useEffect(()=>{
    api.getSettings()
      .then(r=> {
        if(r){
          setS(x=> {
            // Preserve default pricingConfig if not in backend settings
            const merged = {...x, ...r};
            if (!r.pricingConfig) {
              merged.pricingConfig = x.pricingConfig; // Keep the default values
            }
            return merged;
          });
          setModules(r.modules||{});
          if(r.backup) setBackupConfig(r.backup);
          if(r.numbering) setNumbering(r.numbering);
          if(Array.isArray(r.customPalettes)) setCustomPalettes(r.customPalettes);
        }
      })
      .finally(()=> setLoading(false));
  },[]);
  // Load template preview when variant changes or when templates tab active
  useEffect(()=>{
    if(active !== 'templates') return;
    let cancelled = false;
    setTemplateHtml('');
    let url = '';
  const base = (window?.API_BASE_OVERRIDE) || (import.meta?.env?.VITE_API_BASE) || 'http://localhost:4000/api';
  if (templateDocType === 'estimate') url = `${base}/estimates/preview/html?variant=${templateVariant}`;
  if (templateDocType === 'invoice') url = `${base}/invoices/preview/html?variant=${templateVariant}`;
  if (templateDocType === 'work') url = `${base}/orders/preview/work/html?variant=${templateVariant}`;
    fetch(url)
      .then(r=> r.text())
      .then(t=> { if(!cancelled) setTemplateHtml(t); })
      .catch(()=> { if(!cancelled) setTemplateHtml('<div style="padding:16px;color:#b91c1c">Error loading preview</div>'); });
    return ()=> { cancelled = true; };
  }, [templateVariant, templateDocType, active]);

  function normalizeSize(v, role){
    if(!v){ return role==='title'?28: role==='subtitle'?18:14; }
    const n = parseFloat(String(v).replace(/px/i,''));
    if(isNaN(n)) return v; return n + 'px';
  }
  function defaultWeight(role){ return role==='title'?600: role==='subtitle'?500: role==='accent'?600:400; }
  function normalizeLine(v){ if(!v) return 1.4; const n=parseFloat(v); return isNaN(n)?1.4:n; }

  function sectionButton(id,label){
    return <button key={id} className={"btn settings-tab" + (active===id?" active":"")} onClick={()=> { setActive(id); if(id==='backup') loadBackups(); }}>{label}</button>;
  }

  async function save(){
    setSaving(true);
    try {
      // Optimistic broadcast so UI (Sidebar) updates immediately
      const draft = { ...s, modules, backup: backupConfig, numbering, customPalettes };
      window.__APP_SETTINGS = draft;
      window.dispatchEvent(new CustomEvent('settings:changed', { detail: { settings: draft, optimistic:true }}));
      await api.saveSettings({ ...s, modules, backup: backupConfig, numbering, customPalettes });
      // Re-fetch fresh settings (in case backend normalizes) then broadcast with payload overriding optimistic one
      const fresh = await api.getSettings();
      setS(x=> ({...x, ...fresh}));
      setModules(fresh.modules||{});
      if(Array.isArray(fresh.customPalettes)) setCustomPalettes(fresh.customPalettes);
      window.__APP_SETTINGS = fresh;
      window.dispatchEvent(new CustomEvent('settings:changed', { detail: { settings: fresh }}));
      // Force microtask tick in case React batching delays listener UI update
      Promise.resolve().then(()=>{
        window.dispatchEvent(new Event('settings:changed:tick'));
      });
      // Direct DOM fallback to ensure sidebar text updates instantly even if listener fails
      try {
        const brandEl = document.querySelector('.sidebar .brand');
        if (brandEl) {
          brandEl.innerHTML = `${(fresh.company || '')} <span style="font-size:12px;opacity:.8">CRM</span>`;
        }
        if (typeof window.__forceSidebarBrand === 'function') {
          window.__forceSidebarBrand(fresh.company || '');
        }
      } catch {}
    }
    catch(e){ alert('Error: '+e.message); }
    finally {
      setSaving(false);
      setSavedAt(Date.now());
      setShowToast(true);
      // hide toast after 2.5s
      setTimeout(()=> setShowToast(false), 2500);
    }
  }

  const [backupRoot, setBackupRoot] = useState('');
  async function loadBackups(){
    setLoadingBackups(true);
    try { const r = await api.adminBackups(); setBackups(r.backups||[]); setBackupRoot(r.backupRoot||''); }
    catch(e){ console.warn(e); }
    finally { setLoadingBackups(false); }
  }
  function humanDate(name){
    // name pattern: backup-2025-08-30T20-55-39-634Z
    const iso = name.replace(/^backup-/, '').replace(/-/g, ':').replace(/T(.*)Z$/,'T$1Z').replace(/:(\d{3})Z$/,'.$1Z').replace(/:(\d{3}):/,'-$1:');
    // simpler: just extract date/time parts we already have
    const parts = name.replace(/^backup-/,'').split('T');
    if(parts.length===2){
      return parts[0]+' '+parts[1].replace(/-/g,':').replace(/Z$/,'');
    }
    return name;
  }
  async function backupNow(){ if(!confirm('Create backup now?')) return; await api.adminBackupNow(); await loadBackups(); }
  async function restore(folder){ if(!confirm('Restore backup '+folder+' ? This will overwrite current data.')) return; await api.adminRestore(folder); alert('Restored. Reloading…'); location.reload(); }
  async function deleteBackup(folder){ if(!confirm('Delete backup '+folder+' ?')) return; await api.adminDeleteBackup(folder); await loadBackups(); }
  async function exportBackup(folder){
    const base = (import.meta?.env?.VITE_API_BASE) || 'http://localhost:4000/api';
    const url = `${base}/admin/backups/${folder}/export`;
    window.open(url, '_blank');
  }
  async function openBackupRoot(){
    try {
      const base = (import.meta?.env?.VITE_API_BASE) || 'http://localhost:4000/api';
      const r = await fetch(base+'/admin/open-backup-root',{method:'POST'});
      if(!r.ok){ const j=await r.json().catch(()=>({})); throw new Error(j.error||'Open failed'); }
    } catch(e){ alert('Open folder failed: '+e.message); }
  }
  async function syncOffSite(){
    const target = prompt('Target directory for off-site sync (must exist or be creatable)?');
    if(!target) return;
    try {
      const res = await fetch(((import.meta?.env?.VITE_API_BASE)||'http://localhost:4000/api')+'/admin/backup-sync',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ targetDir: target })});
      const j = await res.json();
      if(!res.ok) throw new Error(j.error||'Sync failed');
      alert('Synced backup '+j.synced+' to '+j.destination);
    } catch(e){ alert('Sync error: '+e.message); }
  }
  async function hardReset(){ if(!confirm('FULL RESET? You will lose ALL data. Continue?')) return; await api.adminReset(); alert('Reset complete. Reloading…'); location.reload(); }

  if(loading) return <div className="card">Loading…</div>;

  /* ----- Section bodies ----- */
  const secCompany = (
    <div style={{display:'flex', flexDirection:'column', gap:28}}>
      <section>
        <h4 style={{margin:'0 0 10px 0'}}>Identity</h4>
        <div style={{display:'grid', gap:16, gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))'}}>
          <label><div>Company</div><input className="input" value={s.company} onChange={e=> on('company', e.target.value)} /></label>
          <label><div>Slogan</div><input className="input" placeholder="Quality Lighting Solutions" value={s.slogan||''} onChange={e=> on('slogan', e.target.value)} /></label>
          <label style={{gridColumn:'1 / -1'}}><div>Logo URL</div><input className="input" placeholder="/uploads/logo.png" value={s.logoUrl} onChange={e=> on('logoUrl', e.target.value)} /></label>
        </div>
      </section>
      <section>
        <h4 style={{margin:'0 0 10px 0'}}>Contact</h4>
        <div style={{display:'grid', gap:16, gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))'}}>
          <label><div>Email</div><input className="input" value={s.email} onChange={e=> on('email', e.target.value)} /></label>
          <label><div>Phone</div><input className="input" value={s.phone} onChange={e=> on('phone', e.target.value)} /></label>
          <label><div>Website</div><input className="input" value={s.website} onChange={e=> on('website', e.target.value)} /></label>
        </div>
      </section>
      <section>
        <h4 style={{margin:'0 0 10px 0'}}>Address</h4>
        <div style={{display:'grid', gap:16, gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))'}}>
          <label style={{gridColumn:'1 / -1'}}><div>Address Line 1</div><input className="input" value={s.addressLine1} onChange={e=> on('addressLine1', e.target.value)} /></label>
          <label style={{gridColumn:'1 / -1'}}><div>Address Line 2</div><input className="input" value={s.addressLine2} onChange={e=> on('addressLine2', e.target.value)} /></label>
          <label><div>City</div><input className="input" value={s.city} onChange={e=> on('city', e.target.value)} /></label>
          <label><div>State</div><input className="input" value={s.state} onChange={e=> on('state', e.target.value)} /></label>
          <label><div>ZIP</div><input className="input" value={s.zip} onChange={e=> on('zip', e.target.value)} /></label>
          <label><div>Country</div><input className="input" value={s.country} onChange={e=> on('country', e.target.value)} /></label>
        </div>
      </section>
      <section>
        <h4 style={{margin:'0 0 10px 0'}}>Tax</h4>
        <div style={{display:'grid', gap:16, gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))'}}>
          <label><div>Tax Rate (NYC)</div><input className="input" value={s.taxRateNYC} onChange={e=> on('taxRateNYC', e.target.value)} /></label>
        </div>
      </section>
    </div>
  );

  const secBrand = (
    <div style={{display:'flex', flexDirection:'column', gap:24}}>
      <section>
        <h4 style={{margin:'4px 0'}}>Colors</h4>
        {(() => {
          const palettes = [
            { id:'classic', name:'Classic', values:{ backgroundColor:'#ffffff', surfaceColor:'#ffffff', brandColor:'#B2956D', accentColor:'#8C774E', textColor:'#1C222B', textMutedColor:'#666666', borderColor:'#d4d4d8' }},
            { id:'slate', name:'Slate', values:{ backgroundColor:'#ffffff', surfaceColor:'#ffffff', brandColor:'#1e293b', accentColor:'#334155', textColor:'#0f172a', textMutedColor:'#64748b', borderColor:'#cbd5e1' }},
            { id:'emerald', name:'Emerald', values:{ backgroundColor:'#f0fdf4', surfaceColor:'#ffffff', brandColor:'#047857', accentColor:'#059669', textColor:'#064e3b', textMutedColor:'#378269', borderColor:'#a7f3d0' }},
            { id:'indigo', name:'Indigo', values:{ backgroundColor:'#eef2ff', surfaceColor:'#ffffff', brandColor:'#3730a3', accentColor:'#6366f1', textColor:'#1e1b4b', textMutedColor:'#6366f1', borderColor:'#c7d2fe' }},
            { id:'rose', name:'Rose', values:{ backgroundColor:'#fff1f2', surfaceColor:'#ffffff', brandColor:'#be123c', accentColor:'#e11d48', textColor:'#881337', textMutedColor:'#fb7185', borderColor:'#fecdd3' }},
            { id:'mono', name:'Mono', values:{ backgroundColor:'#ffffff', surfaceColor:'#ffffff', brandColor:'#111111', accentColor:'#444444', textColor:'#111111', textMutedColor:'#666666', borderColor:'#cccccc' }},
            { id:'darkgold', name:'Dark Gold', values:{ backgroundColor:'#0f1216', surfaceColor:'#1a1f25', brandColor:'#b39556', accentColor:'#d9b46a', textColor:'#f5f5f5', textMutedColor:'#a1a1aa', borderColor:'#2d3540' }},
          ];
            function applyPalette(id){
              if(id==='custom'){ on('paletteId','custom'); return; }
              const all = [...palettes, ...customPalettes.map(cp=> ({ id:cp.id, name:cp.name, values:cp.values }))];
              const p = all.find(p=> p.id===id); if(!p) return;
            on('paletteId', id);
            Object.entries(p.values).forEach(([k,v])=> on(k,v));
            // Optimistic dispatch so user sees change instantly
            const draft = { ...s, paletteId:id, ...p.values };
            window.dispatchEvent(new CustomEvent('settings:changed', { detail:{ settings:draft, optimistic:true }}));
          }
            function currentMatches(id){
              const all = [...palettes, ...customPalettes.map(cp=> ({ id:cp.id, name:cp.name, values:cp.values }))];
              const p = all.find(p=> p.id===id); if(!p) return false;
            return Object.entries(p.values).every(([k,v])=> (s[k]||'').toLowerCase() === v.toLowerCase());
          }
            const foundAuto = [...palettes, ...customPalettes.map(cp=> ({ id:cp.id, values:cp.values }))].find(p=> currentMatches(p.id));
            const effectivePalette = s.paletteId !== 'custom' && currentMatches(s.paletteId)? s.paletteId : (foundAuto?.id || 'custom');
          if(effectivePalette !== s.paletteId) on('paletteId', effectivePalette);
            function saveCurrentAsPalette(){
              const name = prompt('Nombre para la paleta?'); if(!name) return;
              const id = name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40) || Date.now().toString(36);
              const values = {
                backgroundColor:s.backgroundColor,
                surfaceColor:s.surfaceColor,
                brandColor:s.brandColor,
                accentColor:s.accentColor,
                textColor:s.textColor,
                textMutedColor:s.textMutedColor,
                borderColor:s.borderColor
              };
              const nextList = [...customPalettes.filter(p=> p.id!==id), { id, name, values }].slice(0,50);
              setCustomPalettes(nextList);
              const draft = { ...s, customPalettes: nextList };
              window.dispatchEvent(new CustomEvent('settings:changed',{detail:{settings:draft,optimistic:true}}));
            }
            function applyCustom(id){
              const p = customPalettes.find(p=> p.id===id); if(!p) return;
              Object.entries(p.values).forEach(([k,v])=> on(k,v));
              on('paletteId', id);
              const draft = { ...s, paletteId:id };
              window.dispatchEvent(new CustomEvent('settings:changed',{detail:{settings:draft,optimistic:true}}));
            }
            function deleteCustom(id){
              if(!confirm('Eliminar paleta?')) return;
              const nextList = customPalettes.filter(p=> p.id!==id);
              setCustomPalettes(nextList);
              const draft = { ...s, customPalettes: nextList, paletteId: s.paletteId===id ? 'custom' : s.paletteId };
              if(s.paletteId===id) on('paletteId','custom');
              window.dispatchEvent(new CustomEvent('settings:changed',{detail:{settings:draft,optimistic:true}}));
            }
          return (
            <div style={{display:'flex', flexDirection:'column', gap:12, marginBottom:12}}>
              <label style={{fontSize:12,fontWeight:600}}>Predefined Palette</label>
              <div style={{display:'flex', gap:10, flexWrap:'wrap'}}>
                <button type="button" onClick={()=> applyPalette('custom')} className={"palette-btn" + (s.paletteId==='custom'?" active":"")}>Custom</button>
                {palettes.map(p=> (
                  <button
                    type="button"
                    key={p.id}
                    onClick={()=> applyPalette(p.id)}
                    title={p.name}
                    className={"palette-btn" + (s.paletteId===p.id?" active":"")}
                  >
                    <span className="palette-swatch" style={{background:p.values.brandColor}}></span>
                    <span className="palette-swatch" style={{background:p.values.accentColor}}></span>
                    <span style={{fontSize:12}}>{p.name}</span>
                  </button>
                ))}
              </div>
                {!!customPalettes.length && <div style={{display:'flex', flexDirection:'column', gap:6}}>
                  <div style={{fontSize:11,fontWeight:600,opacity:.7}}>Mis Paletas</div>
                  <div style={{display:'flex', flexWrap:'wrap', gap:8}}>
                    {customPalettes.map(cp=> (
                      <div key={cp.id} className="palette-btn" style={{gap:8, padding:'4px 8px'}}>
                        <button
                          type="button"
                          onClick={()=> applyCustom(cp.id)}
                          style={{display:'flex', alignItems:'center', gap:6, cursor:'pointer', background:'transparent', border:0, color:'inherit', font:'inherit'}}
                          title={cp.name}
                        >
                          <span className="palette-swatch" style={{background:cp.values.brandColor}}></span>
                          <span className="palette-swatch" style={{background:cp.values.accentColor}}></span>
                          <span style={{fontSize:12}}>{cp.name}</span>
                        </button>
                        <button onClick={()=> deleteCustom(cp.id)} style={{background:'transparent', border:0, cursor:'pointer', color:'#b91c1c', fontSize:14,lineHeight:1}} title="Eliminar">×</button>
                      </div>
                    ))}
                  </div>
                </div>}
              <div style={{display:'flex', gap:8, flexWrap:'wrap', alignItems:'center'}}>
                <button
                  type="button"
                  className="btn"
                  style={{padding:'4px 10px', fontSize:12}}
                  onClick={saveCurrentAsPalette}
                  title="Save the current color selection as a reusable palette"
                >Save Current Palette</button>
                <button
                  type="button"
                  className="btn"
                  style={{padding:'4px 10px', fontSize:12}}
                  onClick={()=> {
                    const root = document.documentElement;
                    // remove explicit overrides so palette / brand derived takes over
                    ['--sidebar-bg-solid','--sidebar-bg','--sidebar-item','--sidebar-text','--sidebar-title','--sidebar-fg'].forEach(v=> root.style.removeProperty(v));
                    setS(x=> ({...x, sidebarBgColor:'', sidebarTitleColor:'', sidebarItemColor:''}));
                    const draft = { ...s, sidebarBgColor:'', sidebarTitleColor:'', sidebarItemColor:'' };
                    window.dispatchEvent(new CustomEvent('settings:changed',{detail:{settings:draft, optimistic:true}}));
                  }}
                >Reset Sidebar Colors</button>
                <button
                  type="button"
                  className="btn"
                  style={{padding:'4px 10px', fontSize:12}}
                  onClick={()=> {
                    // Classic palette defaults
                    const classic = { backgroundColor:'#ffffff', surfaceColor:'#ffffff', brandColor:'#B2956D', accentColor:'#8C774E', textColor:'#1C222B', textMutedColor:'#666666', borderColor:'#d4d4d8' };
                    const root = document.documentElement;
                    ['--sidebar-bg-solid','--sidebar-bg','--sidebar-item','--sidebar-text','--sidebar-title','--sidebar-fg'].forEach(v=> root.style.removeProperty(v));
                    const next = { ...s, ...classic, paletteId:'classic', sidebarBgColor:'', sidebarTitleColor:'', sidebarItemColor:'' };
                    setS(next);
                    window.dispatchEvent(new CustomEvent('settings:changed',{detail:{settings:next, optimistic:true}}));
                  }}
                >Reset All Theme Colors</button>
              </div>
            </div>
          );
        })()}
  <div className="grid-2" style={{alignItems:'stretch', display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))', gap:10}}>
          {[
            ['backgroundColor','Background','--color-bg'],
            ['surfaceColor','Surface','--color-surface'],
            ['brandColor','Primary / Brand','--color-accent'],
            ['accentColor','Accent (override)','--color-accent'],
            ['textColor','Text','--color-text'],
            ['textMutedColor','Text Muted','--color-text-muted'],
            ['borderColor','Border','--color-border'],
            ['sidebarBgColor','Sidebar BG','--sidebar-bg-solid'],
            ['sidebarTitleColor','Sidebar Title','--sidebar-title'],
            ['sidebarItemColor','Sidebar Items','--sidebar-item'],
          ].map(([key,label,varName])=> (
            <div key={key} style={{display:'flex', flexDirection:'row', gap:6, alignItems:'center', background:'var(--app-surface)', padding:'6px 8px', border:'1px solid var(--app-border)', borderRadius:10, color:'var(--app-text)'}}>
              <input type="color" value={s[key]||'#ffffff'} title={label} onChange={e=> live(key, e.target.value)} style={{width:34, height:30, padding:0, border:'1px solid #d1d5db', borderRadius:6, flexShrink:0}} />
              <div style={{display:'flex', flexDirection:'column', flex:1}}>
                <label style={{fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, color:'var(--app-text-muted)'}}>{label}</label>
                <input className="input" style={{padding:'4px 6px', fontSize:12, background:'var(--app-card)', color:'var(--app-text)'}} placeholder="#hex" value={s[key]||''} onChange={e=> live(key, e.target.value)} />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h4 style={{margin:'4px 0'}}>Theme Mode</h4>
        <label style={{display:'flex', gap:8, alignItems:'center'}}>
          <input type="checkbox" checked={!!s.darkMode} onChange={e=> on('darkMode', e.target.checked)} /> Dark mode
        </label>
  <small style={{opacity:.65}}>Enables a dark UI scheme. (Documents/PDFs currently use light backgrounds.)</small>
      </section>
      <section>
        <h4 style={{margin:'4px 0'}}>Typography</h4>
        {(() => {
          const fontOptions = [
            { label:'Cinzel (Elegant Serif)', value:'"Cinzel", serif', sample:'CINZEL Sample', google:'Cinzel:wght@400;500;600;700' },
            { label:'Merriweather (Serif)', value:'"Merriweather", serif', sample:'Merriweather Sample', google:'Merriweather:wght@300;400;700' },
            { label:'Playfair Display (Serif)', value:'"Playfair Display", serif', sample:'Playfair Display', google:'Playfair+Display:wght@400;500;600;700' },
            { label:'Libre Baskerville (Serif)', value:'"Libre Baskerville", serif', sample:'Libre Baskerville', google:'Libre+Baskerville:wght@400;700' },
            { label:'Cormorant Garamond (Serif)', value:'"Cormorant Garamond", serif', sample:'Cormorant Garamond', google:'Cormorant+Garamond:wght@400;500;600;700' },
            { label:'Inter (Modern Sans)', value:'Inter, system-ui, sans-serif', sample:'Inter Sample Text', google:'Inter:wght@300;400;500;600;700' },
            { label:'Roboto (Sans)', value:'Roboto, system-ui, sans-serif', sample:'Roboto Sample Text', google:'Roboto:wght@300;400;500;700' },
            { label:'Lato (Sans)', value:'Lato, system-ui, sans-serif', sample:'Lato Sample Text', google:'Lato:wght@300;400;700' },
            { label:'Source Sans 3', value:'"Source Sans 3", system-ui, sans-serif', sample:'Source Sans 3', google:'Source+Sans+3:wght@300;400;600;700' },
            { label:'Montserrat (Geometric)', value:'Montserrat, system-ui, sans-serif', sample:'Montserrat Sample', google:'Montserrat:wght@400;500;600;700' },
            { label:'Poppins (Rounded)', value:'Poppins, system-ui, sans-serif', sample:'Poppins Sample', google:'Poppins:wght@400;500;600;700' },
            { label:'Raleway (Light Sans)', value:'Raleway, system-ui, sans-serif', sample:'Raleway Sample', google:'Raleway:wght@300;400;500;600;700' },
            { label:'Nunito (Rounded)', value:'Nunito, system-ui, sans-serif', sample:'Nunito Sample', google:'Nunito:wght@300;400;600;700' },
            { label:'Open Sans', value:'"Open Sans", system-ui, sans-serif', sample:'Open Sans Sample', google:'Open+Sans:wght@300;400;600;700' },
            { label:'Georgia (Classic Serif)', value:'Georgia, serif', sample:'Georgia Sample', google:null },
            { label:'Times New Roman', value:'"Times New Roman", serif', sample:'Times Sample', google:null }
          ];
          // dynamic font loader
          const loadFonts = (vals) => {
            const need = fontOptions.filter(o=> o.google && vals.some(v=> v && v.includes(o.value.split(',')[0].replace(/"/g,''))));
            if(!need.length) return;
            const id = 'dynamic-fonts-link';
            let link = document.getElementById(id);
            const families = [...new Set(need.map(n=> n.google))];
            const href = 'https://fonts.googleapis.com/css2?' + families.map(f=> 'family='+f).join('&') + '&display=swap';
            if(link){ link.href = href; } else { link = document.createElement('link'); link.id=id; link.rel='stylesheet'; link.href=href; document.head.appendChild(link); }
          };
          loadFonts([s.fontTitle, s.fontSubtitle, s.fontBody, s.fontAccent].filter(Boolean));
          const fontSelect = (stateKey, label) => (
            <label key={stateKey} style={{display:'flex', flexDirection:'column', gap:4}}>
              <span style={{fontSize:12, fontWeight:600}}>{label}</span>
              <select className="input" value={s[stateKey]||''} onChange={e=> on(stateKey, e.target.value)}>
                <option value="">(default)</option>
                {fontOptions.map(o=> <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {(() => {
                let roleColor = s.textColor;
                if(stateKey==='fontTitle') roleColor = s.brandColor || s.textColor;
                else if(stateKey==='fontSubtitle') roleColor = s.accentColor || s.brandColor || s.textColor;
                else if(stateKey==='fontAccent') roleColor = s.accentColor || s.brandColor || s.textColor;
                const previewBg = s.darkMode? 'var(--app-surface)' : '#f3f4f6';
                return (
                  <div style={{fontFamily:s[stateKey]||'inherit', fontSize:14, padding:'4px 6px', background:previewBg, borderRadius:6, color: roleColor, display:'flex', alignItems:'center', gap:8, border:'1px solid var(--app-border)'}}>
                    <span style={{flex:1}}>{(fontOptions.find(o=> o.value === (s[stateKey]||'')) || fontOptions[0]).sample}</span>
                    <span style={{width:16,height:16,borderRadius:4,background:roleColor,border:'1px solid #0002'}}></span>
                  </div>
                );
              })()}
            </label>
          );
          return (
            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))', gap:16}}>
              {fontSelect('fontTitle','Title Font')}
              {fontSelect('fontSubtitle','Subtitle Font')}
              {fontSelect('fontBody','Body Font')}
              {fontSelect('fontAccent','Accent Font')}
            </div>
          );
        })()}
        <div style={{marginTop:12}}>
          <table style={{width:'100%', borderCollapse:'collapse', fontSize:12}}>
            <thead>
              <tr><th align="left">Role</th><th>Size (px)</th><th>Weight</th><th>Line Height</th><th>Preview</th></tr>
            </thead>
            <tbody>
              {[
                ['title','Title','titleSize','titleWeight','fontTitle','The Grand Title'],
                ['subtitle','Subtitle','subtitleSize','subtitleWeight','fontSubtitle','Subtitle Example Heading'],
                ['body','Body','bodySize','bodyWeight','fontBody','Body text preview. Adjust sizes, weights and fonts above.'],
                ['accent','Accent','accentSize','accentWeight','fontAccent','ACCENT PREVIEW TEXT']
              ].map(([id,label,sizeKey,weightKey,fontKey,preview])=> (
                <tr key={id}>
                  <td>{label}</td>
                  <td><input style={{width:70}} className="input" value={s[sizeKey]||''} onChange={e=> on(sizeKey, e.target.value)} placeholder="14px" /></td>
                  <td><input style={{width:70}} className="input" value={s[weightKey]||''} onChange={e=> on(weightKey, e.target.value)} placeholder="400" /></td>
                  <td>{id==='body'? <input style={{width:70}} className="input" value={s.lineHeight||''} onChange={e=> on('lineHeight', e.target.value)} placeholder="1.4" /> : '-'}</td>
                  {(() => {
                    let roleColor = s.textColor;
                    if(id==='title') roleColor = s.brandColor || s.textColor;
                    else if(id==='subtitle') roleColor = s.accentColor || s.brandColor || s.textColor;
                    else if(id==='accent') roleColor = s.accentColor || s.brandColor || s.textColor;
                    const rowBg = s.darkMode? 'var(--app-surface)' : 'transparent';
                    return (
                      <td style={{fontFamily:s[fontKey]||'inherit', fontSize: normalizeSize(s[sizeKey], id), fontWeight:s[weightKey]|| defaultWeight(id), lineHeight: id==='body' ? normalizeLine(s.lineHeight) : 1.2, color: roleColor, background: rowBg}}>
                        {preview}
                      </td>
                    );
                  })()}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <small style={{opacity:.7}}>Adjust values and click Save to apply globally. Theme variables update without reload.</small>
    </div>
  );

  const secBackup = (
    <div>
      <h4 style={{marginTop:0}}>Backup Configuration</h4>
      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))', gap:12, marginBottom:16}}>
        <label style={{display:'flex', gap:6, alignItems:'center'}}>
          <input type="checkbox" checked={backupConfig.auto} onChange={e=> setBackupConfig(c=> ({...c, auto:e.target.checked}))} /> Auto Backup
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Interval (minutes)</span>
          <input className="input" type="number" min={5} value={backupConfig.intervalMinutes} disabled={!backupConfig.auto} onChange={e=> setBackupConfig(c=> ({...c, intervalMinutes: e.target.value}))} />
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Max Backups</span>
          <input className="input" type="number" min={0} value={backupConfig.retention.maxBackups} onChange={e=> setBackupConfig(c=> ({...c, retention:{...c.retention, maxBackups: e.target.value}}))} />
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Max Days</span>
          <input className="input" type="number" min={0} value={backupConfig.retention.maxDays} onChange={e=> setBackupConfig(c=> ({...c, retention:{...c.retention, maxDays: e.target.value}}))} />
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Max Total Size (MB)</span>
          <input className="input" type="number" min={0} value={backupConfig.retention.maxTotalSizeMB} onChange={e=> setBackupConfig(c=> ({...c, retention:{...c.retention, maxTotalSizeMB: e.target.value}}))} />
        </label>
      </div>
      <div style={{fontSize:12, marginBottom:12, lineHeight:1.4}}>
        Retention removes oldest backups exceeding any limit. Set 0 to disable a specific limit (e.g. keep size unlimited but cap by count).
      </div>
      <div className="row" style={{gap:8, marginBottom:12, flexWrap:'wrap'}}>
        <button className="btn" onClick={backupNow}>Backup Now</button>
        <button className="btn" onClick={loadBackups}>Refresh</button>
        <button className="btn danger" onClick={hardReset}>Hard Reset</button>
        <button className="btn" onClick={syncOffSite}>Off-site Sync</button>
      </div>
  {backupRoot && <div style={{fontSize:12, marginBottom:12}}>Backup folder: <code>{backupRoot}</code> <button className="btn" style={{padding:'2px 8px', fontSize:12}} onClick={()=> navigator.clipboard.writeText(backupRoot)}>Copy</button> <button className="btn" style={{padding:'2px 8px', fontSize:12}} onClick={openBackupRoot}>Open Folder</button></div>}
      {loadingBackups ? <div>Loading backups…</div> : (
        <table style={{width:'100%', borderCollapse:'collapse', fontSize:13}}>
          <thead><tr style={{background:'#f3f4f6'}}><th align="left" style={{padding:'6px 8px'}}>Folder</th><th style={{padding:'6px 8px'}}>Files</th><th style={{padding:'6px 8px'}}>Created</th><th style={{padding:'6px 8px'}}>Actions</th></tr></thead>
          <tbody>
            {backups.map(b=> (
              <tr key={b.name} style={{borderTop:'1px solid #e5e7eb'}}>
                <td style={{padding:'6px 8px'}}>{b.name}</td>
                <td style={{padding:'6px 8px', textAlign:'center'}}>{b.fileCount}</td>
                <td style={{padding:'6px 8px'}}>{humanDate(b.name)}</td>
                <td style={{padding:'6px 8px', textAlign:'right', display:'flex', gap:6, justifyContent:'flex-end'}}>
                  <button className="btn" onClick={()=> exportBackup(b.name)}>Export</button>
                  <button className="btn" onClick={()=> restore(b.name)}>Restore</button>
                  <button className="btn danger" onClick={()=> deleteBackup(b.name)}>Delete</button>
                </td>
              </tr>
            ))}
            {!backups.length && <tr><td colSpan={4} style={{padding:'8px 8px'}}><i>No backups yet</i></td></tr>}
          </tbody>
        </table>
      )}
      <small style={{display:'block', marginTop:12, opacity:.75}}>Best practice: schedule daily or weekly backups, and keep a remote/off-site copy for disaster recovery.</small>
    </div>
  );

  const secModules = (
    <div>
  <p>Enable / disable modules. Sidebar and routes will hide after saving.</p>
      <div className="grid-2" style={{maxWidth:520}}>
  {['dashboard','clients','contacts','components','products','inventory','estimates','orders','invoices','projects','externalquotes','purchases','purchaseorders','vendors','ulservice','accounting','receivedpickup','samples','settings'].map(m=> (
          <label key={m} style={{display:'flex', gap:6, alignItems:'center'}}>
            <input type="checkbox" checked={!!modules[m]} onChange={()=> setModules(x=> ({...x, [m]: !x[m]}))} /> {m}
          </label>
        ))}
      </div>
    </div>
  );

  const sampleThumb = n => <img className="thumb" src={`https://placehold.co/240x340?text=HTML+${n}`} style={{width:120, border:'1px solid #ddd', borderRadius:8}} alt={`Template ${n}`} />;
  const secTemplates = (
    <div>
      <p>Preview document HTML (Estimate, Work Order, Invoice). Variants coming soon.</p>
      <div style={{display:'flex', gap:12, marginBottom:8, flexWrap:'wrap'}}>
        {[
          ['estimate','Estimate'],
          ['work','Work Order'],
          ['invoice','Invoice']
        ].map(([id,label])=> (
          <button key={id} className="btn" style={{background: templateDocType===id? '#1f2937':'#374151', color:'#fff'}} onClick={()=> setTemplateDocType(id)}>{label}</button>
        ))}
        <div style={{display:'flex', gap:8}}>
          {[1].map(v=> (
            <button key={v} className="btn" style={{background: templateVariant===v? '#6b7280':'#9ca3af', color:'#fff'}} onClick={()=> setTemplateVariant(v)}>Var {v}</button>
          ))}
        </div>
      </div>
      <div style={{border:'1px solid #ddd', borderRadius:12, overflow:'hidden', position:'relative'}}>
        {!templateHtml && <div style={{padding:24, textAlign:'center'}}>Loading preview…</div>}
        {templateHtml && (
          <iframe title="Template Preview" style={{width:'100%', height:520, border:0, background:'#fff'}} srcDoc={templateHtml} />
        )}
      </div>
      <small style={{display:'block', marginTop:8}}>
        Static sample data. Saving styles updates branding in generated PDFs. More variants & field visibility controls coming.
      </small>
    </div>
  );

  const secDataRender = (
    <div>
  <p>Control which fields are included in generated HTML/PDF (e.g. hide phone, show item images, notes).</p>
  {(() => {
    const dr = s.dataRendering || {};
    const toggle = k => updateNested('dataRendering', k, !dr[k]);
    return (
      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))', gap:8}}>
        {[
          ['showCompanyPhone','Company Phone'],
          ['showCompanyEmail','Company Email'],
          ['showItemImages','Item Images'],
          ['showItemSpecs','Item Specs'],
          ['showNotes','Notes Section'],
          ['showTerms','Terms & Conditions']
        ].map(([k,label])=> (
          <label key={k} style={{display:'flex', gap:6, alignItems:'center', background:'#f3f4f6', padding:'6px 10px', borderRadius:8}}>
            <input type="checkbox" checked={!!dr[k]} onChange={()=> toggle(k)} /> {label}
          </label>
        ))}
      </div>
    );
  })()}
  <small style={{display:'block', marginTop:8, opacity:.7}}>Affects new renders only. Existing documents are not overwritten automatically.</small>
    </div>
  );

  const secPricing = (
    <div>
      <p>Configure advanced pricing calculators for different service categories. Each service has specific parameters for accurate cost estimation.</p>
      
      <div style={{display:'flex', flexDirection:'column', gap:24}}>
        {Object.entries(s.pricingConfig || {}).map(([category, config]) => (
          <div key={category} style={{border:'1px solid var(--app-border)', borderRadius:12, padding:20, background:'var(--app-surface)'}}>
            <h4 style={{margin:'0 0 16px 0', color:'var(--app-text)', borderBottom:'1px solid var(--app-border)', paddingBottom:8}}>
              {category} - {config.type === 'hourly' ? 'Hourly Rate' : 
                          config.type === 'per_image' ? 'Per Image/Animation' :
                          config.type === 'volume_time' ? '3D Printing Calculator' :
                          config.type === 'project' ? 'Project-Based' : 'Content Creation'}
            </h4>
            
            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(200px, 1fr))', gap:16}}>
              {/* Base Rate */}
              <label style={{display:'flex', flexDirection:'column', gap:4}}>
                <span style={{fontSize:12, fontWeight:600}}>
                  {config.type === 'hourly' ? 'Base Rate ($/hour)' :
                   config.type === 'per_image' ? 'Base Rate ($/image)' :
                   config.type === 'volume_time' ? 'Material Cost ($/gram)' :
                   config.type === 'project' ? 'Base Project Rate ($)' :
                   'Content Rate ($/hour)'}
                </span>
                <input 
                  className="input" 
                  type="number" 
                  min="0" 
                  step="5" 
                  value={config.baseRate || 0} 
                  onChange={e=> on('pricingConfig', {
                    ...s.pricingConfig,
                    [category]: {...config, baseRate: Number(e.target.value)}
                  })} 
                />
              </label>

              {/* Secondary Rate (if applicable) */}
              {config.type === 'volume_time' && (
                <label style={{display:'flex', flexDirection:'column', gap:4}}>
                  <span style={{fontSize:12, fontWeight:600}}>Machine Time ($/hour)</span>
                  <input 
                    className="input" 
                    type="number" 
                    min="0" 
                    step="0.5" 
                    value={config.timeCost || 0} 
                    onChange={e=> on('pricingConfig', {
                      ...s.pricingConfig,
                      [category]: {...config, timeCost: Number(e.target.value)}
                    })} 
                  />
                </label>
              )}

              {config.type === 'per_image' && (
                <label style={{display:'flex', flexDirection:'column', gap:4}}>
                  <span style={{fontSize:12, fontWeight:600}}>Animation Rate ($/second)</span>
                  <input 
                    className="input" 
                    type="number" 
                    min="0" 
                    step="5" 
                    value={config.animationRate || 0} 
                    onChange={e=> on('pricingConfig', {
                      ...s.pricingConfig,
                      [category]: {...config, animationRate: Number(e.target.value)}
                    })} 
                  />
                </label>
              )}

              {config.type === 'project' && (
                <label style={{display:'flex', flexDirection:'column', gap:4}}>
                  <span style={{fontSize:12, fontWeight:600}}>Development Rate ($/hour)</span>
                  <input 
                    className="input" 
                    type="number" 
                    min="0" 
                    step="5" 
                    value={config.developmentRate || 0} 
                    onChange={e=> on('pricingConfig', {
                      ...s.pricingConfig,
                      [category]: {...config, developmentRate: Number(e.target.value)}
                    })} 
                  />
                </label>
              )}

              {/* Setup/Fixed Fees */}
              {(config.setupFee !== undefined || config.postProcessing !== undefined || config.licenseFee !== undefined) && (
                <label style={{display:'flex', flexDirection:'column', gap:4}}>
                  <span style={{fontSize:12, fontWeight:600}}>
                    {config.setupFee !== undefined ? 'Setup Fee ($)' :
                     config.postProcessing !== undefined ? 'Post-Processing ($)' :
                     'License Fee ($)'}
                  </span>
                  <input 
                    className="input" 
                    type="number" 
                    min="0" 
                    step="10" 
                    value={config.setupFee || config.postProcessing || config.licenseFee || 0} 
                    onChange={e=> {
                      const key = config.setupFee !== undefined ? 'setupFee' :
                                  config.postProcessing !== undefined ? 'postProcessing' :
                                  'licenseFee';
                      on('pricingConfig', {
                        ...s.pricingConfig,
                        [category]: {...config, [key]: Number(e.target.value)}
                      });
                    }} 
                  />
                </label>
              )}

              {/* Minimum Charges */}
              {(config.minimumHours !== undefined || config.minimumCharge !== undefined) && (
                <label style={{display:'flex', flexDirection:'column', gap:4}}>
                  <span style={{fontSize:12, fontWeight:600}}>
                    {config.minimumHours !== undefined ? 'Minimum Hours' : 'Minimum Charge ($)'}
                  </span>
                  <input 
                    className="input" 
                    type="number" 
                    min="0" 
                    step={config.minimumHours !== undefined ? "0.5" : "5"} 
                    value={config.minimumHours || config.minimumCharge || 0} 
                    onChange={e=> {
                      const key = config.minimumHours !== undefined ? 'minimumHours' : 'minimumCharge';
                      on('pricingConfig', {
                        ...s.pricingConfig,
                        [category]: {...config, [key]: Number(e.target.value)}
                      });
                    }} 
                  />
                </label>
              )}
            </div>

            {/* Multipliers Section */}
            <div style={{marginTop:16, padding:12, background:'var(--app-bg)', borderRadius:8}}>
              <h5 style={{margin:'0 0 12px 0', fontSize:13, fontWeight:600}}>
                {config.complexityMultiplier ? 'Complexity Multipliers' :
                 config.qualityMultiplier ? 'Quality Multipliers' :
                 config.interactivityMultiplier ? 'Interactivity Multipliers' :
                 config.expertiseMultiplier ? 'Expertise Multipliers' :
                 config.formatMultiplier ? 'Format Multipliers' : 'Multipliers'}
              </h5>
              <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:8}}>
                {Object.entries(
                  config.complexityMultiplier || config.qualityMultiplier || 
                  config.interactivityMultiplier || config.expertiseMultiplier || 
                  config.formatMultiplier || {}
                ).map(([level, multiplier]) => (
                  <label key={level} style={{display:'flex', alignItems:'center', gap:8}}>
                    <span style={{fontSize:12, minWidth:60, textTransform:'capitalize'}}>{level}:</span>
                    <input 
                      className="input" 
                      type="number" 
                      min="0.1" 
                      max="5" 
                      step="0.1" 
                      value={multiplier} 
                      style={{width:70, fontSize:12}} 
                      onChange={e=> {
                        const multiplierKey = Object.keys(config).find(k => k.includes('Multiplier'));
                        on('pricingConfig', {
                          ...s.pricingConfig,
                          [category]: {
                            ...config, 
                            [multiplierKey]: {
                              ...config[multiplierKey],
                              [level]: Number(e.target.value)
                            }
                          }
                        });
                      }} 
                    />
                    <span style={{fontSize:11, opacity:0.7}}>×</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Calculator Preview */}
            <div style={{marginTop:16, padding:12, background:'#f8f9fa', borderRadius:8, border:'1px dashed #ccc'}}>
              <div style={{fontSize:12, fontWeight:600, marginBottom:8}}>💡 Calculator Preview:</div>
              <div style={{fontSize:11, opacity:0.8, lineHeight:1.4}}>
                {category === 'Prototype (SLA)' || category === 'Prototype (FDM)' ? 
                  `Price = (Weight × $${config.materialCost || 0}/g) + (Print Time × $${config.timeCost || 0}/h) + $${config.postProcessing || 0} post-processing × complexity multiplier. Min: $${config.minimumCharge || 0}` :
                config.type === 'hourly' ?
                  `Price = (Hours × $${config.baseRate || 0}) × complexity multiplier + $${config.setupFee || 0} setup. Min: ${config.minimumHours || 0}h` :
                config.type === 'per_image' ?
                  `Price = (Images × $${config.baseRate || 0}) × quality multiplier + $${config.setupFee || 0} setup. Animation: $${config.animationRate || 0}/sec` :
                config.type === 'project' ?
                  `Price = $${config.baseRate || 0} base × interactivity multiplier + platform fees + (Dev Hours × $${config.developmentRate || 0})` :
                  `Price = (Hours × $${config.baseRate || 0}) × format multiplier. Min: ${config.minimumHours || 0}h`
                }
              </div>
            </div>
          </div>
        ))}
      </div>
      
      <small style={{display:'block', marginTop:20, opacity:.7, padding:12, background:'var(--app-surface)', borderRadius:8}}>
        <strong>How it works:</strong> When auto-pricing is enabled on items, the system will use these parameters along with item specifications 
        (weight, hours, complexity, etc.) to calculate accurate prices. Users can still override prices manually.
      </small>
      
      {/* Calculadora de demostración */}
      <div style={{marginTop:24, padding:20, background:'#f8f9fa', borderRadius:12, border:'2px dashed #6b7280'}}>
        <h4 style={{margin:'0 0 16px 0', color:'#374151'}}>🧮 Price Calculator Demo</h4>
        <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(250px, 1fr))', gap:16}}>
          {/* Demo para Prototype SLA */}
          <div style={{padding:16, background:'white', borderRadius:8, border:'1px solid #e5e7eb'}}>
            <h5 style={{margin:'0 0 12px 0', fontSize:14, fontWeight:600, color:'#1f2937'}}>Prototype (SLA) Example</h5>
            <div style={{fontSize:12, lineHeight:1.4, color:'#6b7280'}}>
              Weight: 75g × ${s.pricingConfig?.['Prototype (SLA)']?.materialCost || 0.15}/g = ${((75 * (s.pricingConfig?.['Prototype (SLA)']?.materialCost || 0.15))).toFixed(2)}<br/>
              Print Time: 4h × ${s.pricingConfig?.['Prototype (SLA)']?.timeCost || 2.5}/h = ${((4 * (s.pricingConfig?.['Prototype (SLA)']?.timeCost || 2.5))).toFixed(2)}<br/>
              Post-Processing: ${s.pricingConfig?.['Prototype (SLA)']?.postProcessing || 25}<br/>
              Complexity (Medium): ×{s.pricingConfig?.['Prototype (SLA)']?.complexityMultiplier?.medium || 1.2}<br/>
              <strong>Total: ${(((75 * (s.pricingConfig?.['Prototype (SLA)']?.materialCost || 0.15)) + (4 * (s.pricingConfig?.['Prototype (SLA)']?.timeCost || 2.5)) + (s.pricingConfig?.['Prototype (SLA)']?.postProcessing || 25)) * (s.pricingConfig?.['Prototype (SLA)']?.complexityMultiplier?.medium || 1.2)).toFixed(2)}</strong>
            </div>
          </div>

          {/* Demo para 3D Modeling */}
          <div style={{padding:16, background:'white', borderRadius:8, border:'1px solid #e5e7eb'}}>
            <h5 style={{margin:'0 0 12px 0', fontSize:14, fontWeight:600, color:'#1f2937'}}>3D Modeling Example</h5>
            <div style={{fontSize:12, lineHeight:1.4, color:'#6b7280'}}>
              Hours: 8h × ${s.pricingConfig?.['3D Modeling']?.baseRate || 85}/h = ${((8 * (s.pricingConfig?.['3D Modeling']?.baseRate || 85))).toFixed(2)}<br/>
              Complexity (Complex): ×{s.pricingConfig?.['3D Modeling']?.complexityMultiplier?.complex || 1.8}<br/>
              Setup Fee: ${s.pricingConfig?.['3D Modeling']?.setupFee || 150}<br/>
              <strong>Total: ${(((8 * (s.pricingConfig?.['3D Modeling']?.baseRate || 85)) * (s.pricingConfig?.['3D Modeling']?.complexityMultiplier?.complex || 1.8)) + (s.pricingConfig?.['3D Modeling']?.setupFee || 150)).toFixed(2)}</strong>
            </div>
          </div>

          {/* Demo para Rendering */}
          <div style={{padding:16, background:'white', borderRadius:8, border:'1px solid #e5e7eb'}}>
            <h5 style={{margin:'0 0 12px 0', fontSize:14, fontWeight:600, color:'#1f2937'}}>Rendering Example</h5>
            <div style={{fontSize:12, lineHeight:1.4, color:'#6b7280'}}>
              Images: 6 × ${s.pricingConfig?.['Rendering']?.baseRate || 120} = ${((6 * (s.pricingConfig?.['Rendering']?.baseRate || 120))).toFixed(2)}<br/>
              Quality (High): ×{s.pricingConfig?.['Rendering']?.qualityMultiplier?.high || 1.5}<br/>
              Animation: 10s × ${s.pricingConfig?.['Rendering']?.animationRate || 85}/s = ${((10 * (s.pricingConfig?.['Rendering']?.animationRate || 85))).toFixed(2)}<br/>
              Setup Fee: ${s.pricingConfig?.['Rendering']?.setupFee || 200}<br/>
              <strong>Total: ${(((6 * (s.pricingConfig?.['Rendering']?.baseRate || 120)) * (s.pricingConfig?.['Rendering']?.qualityMultiplier?.high || 1.5)) + (10 * (s.pricingConfig?.['Rendering']?.animationRate || 85)) + (s.pricingConfig?.['Rendering']?.setupFee || 200)).toFixed(2)}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const secAdvanced = (
    <div>
  <p>Advanced: performance flags and experiments.</p>
  {(() => {
    const adv = s.advanced || {};
    const toggle = k => updateNested('advanced', k, !adv[k]);
    return (
      <div style={{display:'flex', flexDirection:'column', gap:8, maxWidth:340}}>
        <label style={{display:'flex', gap:8, alignItems:'center'}}>
          <input type="checkbox" checked={!!adv.debug} onChange={()=> toggle('debug')} /> Debug Mode
        </label>
        <label style={{display:'flex', gap:8, alignItems:'center'}}>
          <input type="checkbox" checked={!!adv.cacheDocuments} onChange={()=> toggle('cacheDocuments')} /> Cache Documents (HTML/PDF)
        </label>
        <label style={{display:'flex', gap:8, alignItems:'center'}}>
          <input type="checkbox" checked={!!adv.experimentalPdf} onChange={()=> toggle('experimentalPdf')} /> Experimental PDF Engine
        </label>
  <small style={{opacity:.65}}>Changing these flags may require a reload. Experimental features may be unstable.</small>
      </div>
    );
  })()}
    </div>
  );

  const secNotifications = (
    <div>
  <p>Configure notifications and inventory alerts.</p>
  {(() => {
    const n = s.notifications || {};
    const setN = (k,v)=> updateNested('notifications', k, v);
    return (
      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))', gap:12}}>
        <label style={{display:'flex', gap:8, alignItems:'center'}}>
          <input type="checkbox" checked={!!n.emailEnabled} onChange={()=> setN('emailEnabled', !n.emailEnabled)} /> Email Enabled
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>From Address</span>
          <input className="input" placeholder="noreply@empresa.com" value={n.emailFrom||''} onChange={e=> setN('emailFrom', e.target.value)} />
        </label>
        <label style={{display:'flex', gap:8, alignItems:'center'}}>
          <input type="checkbox" checked={!!n.lowStockAlert} onChange={()=> setN('lowStockAlert', !n.lowStockAlert)} /> Low Stock Alerts
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Low Stock Threshold</span>
          <input className="input" type="number" min={0} value={n.lowStockThreshold ?? 5} onChange={e=> setN('lowStockThreshold', e.target.value)} />
        </label>
        <label style={{display:'flex', gap:8, alignItems:'center'}}>
          <input type="checkbox" checked={!!n.dailySummary} onChange={()=> setN('dailySummary', !n.dailySummary)} /> Daily Summary Email
        </label>
  <small style={{gridColumn:'1/-1', opacity:.65}}>Coming soon: email templates, automatic reminders.</small>
      </div>
    );
  })()}
    </div>
  );

  const secSecurity = (
    <div>
  <p>Security & Access. Simple user list (no auth yet). Use for Created By attribution.</p>
  {(() => {
    const users = (s.security && Array.isArray(s.security.users)) ? s.security.users : [];
    function addUser(){
      const name = prompt('User name?'); if(!name) return;
      const role = prompt('Role? (e.g. admin, sales, prod)') || '';
      const id = name.toLowerCase().replace(/[^a-z0-9]+/g,'_').slice(0,40) || Date.now().toString(36);
      on('security', { users: [...users, { id, name, role }] });
    }
    function editUser(u){
      const name = prompt('Name', u.name); if(!name) return;
      const role = prompt('Role', u.role||'') || '';
      on('security', { users: users.map(x=> x.id===u.id? { ...x, name, role }: x) });
    }
    function delUser(u){ if(!confirm('Delete user '+u.name+' ?')) return; on('security', { users: users.filter(x=> x.id!==u.id) }); }
    return (
      <div>
        <div className="row" style={{gap:8, flexWrap:'wrap'}}>
          <button className="btn" onClick={addUser}>+ Add User</button>
          <small style={{opacity:.7}}>Save settings to persist changes.</small>
        </div>
        <table style={{width:'100%', borderCollapse:'collapse', marginTop:12, fontSize:13}}>
          <thead>
            <tr style={{background:'#f3f4f6'}}>
              <th align="left" style={{padding:'6px 8px'}}>ID</th>
              <th align="left" style={{padding:'6px 8px'}}>Name</th>
              <th align="left" style={{padding:'6px 8px'}}>Role</th>
              <th style={{padding:'6px 8px'}}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u=> (
              <tr key={u.id} style={{borderTop:'1px solid #e5e7eb'}}>
                <td style={{padding:'6px 8px', fontFamily:'monospace'}}>{u.id}</td>
                <td style={{padding:'6px 8px'}}>{u.name}</td>
                <td style={{padding:'6px 8px'}}>{u.role||'—'}</td>
                <td style={{padding:'6px 8px', textAlign:'right', display:'flex', gap:6, justifyContent:'flex-end'}}>
                  <button className="btn" onClick={()=> editUser(u)}>Edit</button>
                  <button className="btn danger" onClick={()=> delUser(u)}>Delete</button>
                </td>
              </tr>
            ))}
            {!users.length && <tr><td colSpan={4} style={{padding:'8px 8px'}}><i>No users</i></td></tr>}
          </tbody>
        </table>
      </div>
    );
  })()}
    </div>
  );

  const secNumbering = (
    <div>
      <p>Configure automatic numbering. Applies only to new documents.</p>
      <table style={{width:'100%', borderCollapse:'collapse', fontSize:13, marginBottom:12}}>
        <thead>
          <tr style={{background:'#f3f4f6'}}>
            <th align="left" style={{padding:'6px 8px'}}>Type</th>
            <th style={{padding:'6px 8px'}}>Prefix</th>
            <th style={{padding:'6px 8px'}}>Year?</th>
            <th style={{padding:'6px 8px'}}>Pad</th>
            <th style={{padding:'6px 8px'}}>Start At</th>
            <th style={{padding:'6px 8px'}}>Example</th>
          </tr>
        </thead>
        <tbody>
          {[
            ['estimates','Estimates'],
            ['invoices','Invoices'],
            ['workOrders','Work Orders'],
            ['pickups','Pick Up Orders'],
            ['ul','UL Service'],
            ['purchaseOrders','Purchase Orders']
          ].map(([key,label])=> {
            const cfg = numbering[key] || {}; const y=new Date().getFullYear();
            const pad = Number(cfg.pad||3);
            const exampleSeq = String(1).padStart(pad,'0');
            let example;
            if(!(cfg.prefix||'').length && !cfg.year) example = exampleSeq;
            else if(!(cfg.prefix||'').length && cfg.year) example = `${y}-${exampleSeq}`;
            else if((cfg.prefix||'').length && !cfg.year) example = `${(cfg.prefix||'XX')}-${exampleSeq}`;
            else example = `${(cfg.prefix||'XX')}-${y}-${exampleSeq}`;
            return (
              <tr key={key} style={{borderTop:'1px solid #e5e7eb'}}>
                <td style={{padding:'6px 8px'}}>{label}</td>
                <td style={{padding:'6px 8px'}}><input className="input" style={{width:90}} value={cfg.prefix||''} onChange={e=> setNumbering(n=> ({...n, [key]:{...n[key], prefix:e.target.value}}))} placeholder="EST" /></td>
                <td style={{padding:'6px 8px', textAlign:'center'}}><input type="checkbox" checked={!!cfg.year} onChange={e=> setNumbering(n=> ({...n, [key]:{...n[key], year:e.target.checked}}))} /></td>
                <td style={{padding:'6px 8px'}}><input type="number" min={1} max={8} className="input" style={{width:70}} value={cfg.pad||3} onChange={e=> setNumbering(n=> ({...n, [key]:{...n[key], pad:e.target.value}}))} /></td>
                <td style={{padding:'6px 8px'}}><input type="number" min={1} className="input" style={{width:80}} value={cfg.startAt||1} onChange={e=> setNumbering(n=> ({...n, [key]:{...n[key], startAt:e.target.value}}))} /></td>
                <td style={{padding:'6px 8px', fontFamily:'monospace'}}>{example}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <small style={{opacity:.75}}>Prefixes sanitized to alphanumeric (max 10 chars). Year inserts current year. Pad = zero fill width (1–8). Existing docs unchanged.</small>
    </div>
  );

  const secLocalization = (
    <div>
  <p>Localization / Internationalization.</p>
  {(() => {
  const loc = s.localization || {};
  const setLoc = (k,v)=> updateNested('localization', k, v);
  const dateFormats = ['YYYY-MM-DD','DD/MM/YYYY','MM/DD/YYYY'];
    return (
      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))', gap:12}}>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Language</span>
          <select className="input" value={loc.language||'en'} onChange={e=> setLoc('language', e.target.value)}>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Date Format</span>
          <select className="input" value={loc.dateFormat||'YYYY-MM-DD'} onChange={e=> setLoc('dateFormat', e.target.value)}>
            {dateFormats.map(f=> <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Currency Code</span>
          <input className="input" value={loc.currency||'USD'} onChange={e=> setLoc('currency', e.target.value.toUpperCase())} />
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Currency Symbol</span>
          <input className="input" value={loc.currencySymbol||'$'} onChange={e=> setLoc('currencySymbol', e.target.value)} />
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Decimal Separator</span>
          <select className="input" value={loc.decimalSeparator||'.'} onChange={e=> setLoc('decimalSeparator', e.target.value)}>
            <option value=".">.</option>
            <option value=",">,</option>
          </select>
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Thousand Separator</span>
          <select className="input" value={loc.thousandSeparator||','} onChange={e=> setLoc('thousandSeparator', e.target.value)}>
            <option value=",">,</option>
            <option value=".">.</option>
          </select>
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:4}}>
          <span style={{fontSize:12,fontWeight:600}}>Timezone</span>
          <input className="input" placeholder="UTC" value={loc.timezone||'UTC'} onChange={e=> setLoc('timezone', e.target.value)} />
        </label>
  <small style={{gridColumn:'1/-1', opacity:.65}}>Formats will apply to future screens (invoices, PDFs). Some changes may require a reload.</small>
      </div>
    );
  })()}
    </div>
  );

  const sections = [
    ['company','Company', secCompany],
    ['branding','Styles', secBrand],
    ['pricing','Pricing', secPricing],
    ['modules','Modules', secModules],
    ['templates','Templates', secTemplates],
    ['backup','Backup / Reset', secBackup],
    ['data','Data Rendering', secDataRender],
    ['numbering','Numbering', secNumbering],
    ['notifications','Notifications', secNotifications],
    ['security','Security', secSecurity],
    ['localization','Localization', secLocalization],
    ['advanced','Advanced', secAdvanced],
  ];

  const body = (sections.find(sx=> sx[0]===active) || [])[2] || null;

  return (
    <div className="settings-layout" style={{display:'flex', gap:16, alignItems:'flex-start', width:'100%', overflowX:'hidden'}}>
      <div className={"card settings-sidebar" + (sidebarCollapsed?" collapsed":"")}> 
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
          <h3 style={{marginTop:0,flex:1,minWidth:0}}>Settings</h3>
          <button type="button" className="btn" style={{padding:'4px 8px'}} onClick={()=> setSidebarCollapsed(c=> !c)} title={sidebarCollapsed? 'Expand':'Collapse'}>
            {sidebarCollapsed? '▶' : '◀'}
          </button>
        </div>
        <div className="settings-nav" style={{maxHeight: sidebarCollapsed? 0 : 'unset', overflow:'hidden', transition:'max-height .25s'}}>
          {sections.map(([id,label])=> (
            <button key={id} className={"nav-item" + (active===id?" on":"")} onClick={()=> { setActive(id); if(id==='backup') loadBackups(); }}>{label}</button>
          ))}
        </div>
        <div style={{marginTop:12}}>
          <button
            className="btn primary"
            onClick={save}
            disabled={saving}
            style={{width:'100%',
              background: savedAt && !saving ? '#059669' : undefined,
              transition:'background .3s'
            }}
            title={savedAt? `Saved at ${new Date(savedAt).toLocaleTimeString()}`:''}
          >
            {saving? 'Saving…' : (savedAt && Date.now()-savedAt < 2000 ? 'Saved!' : 'Save')}
          </button>
        </div>
      </div>
  <div className="card settings-content" style={{flex:1, minHeight:420}}>
        {body}
      </div>
      {showToast && <Toast text="Settings saved & app refreshed" />}
    </div>
  );
}

