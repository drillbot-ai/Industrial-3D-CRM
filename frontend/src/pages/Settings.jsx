import React, { useEffect, useState } from "react";
import { api } from "../api";
import "./settings.css";

export default function Settings(){
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [active, setActive] = useState('company');
  const [backups, setBackups] = useState([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [s, setS] = useState({
    company: "LUNVYR",
    brandColor: "#111827",
    accentColor: '#e8d9b8',
    taxRateNYC: 0.08875,
    email:"", phone:"", website:"",
    addressLine1:"", addressLine2:"", city:"", state:"", zip:"", country:"",
    logoUrl:"",
    fontFamily: 'system-ui, sans-serif'
  });
  const on = (k,v)=> setS(x=> ({...x, [k]: v}));

  useEffect(()=>{ api.getSettings().then(r=> r && setS(x=> ({...x, ...r}))).finally(()=> setLoading(false)); },[]);

  function sectionButton(id,label){
    return <button key={id} className={"btn settings-tab" + (active===id?" active":"")} onClick={()=> { setActive(id); if(id==='backup') loadBackups(); }}>{label}</button>;
  }

  async function save(){
    setSaving(true);
    try { await api.saveSettings(s); window.dispatchEvent(new CustomEvent('settings:changed')); }
    catch(e){ alert('Error: '+e.message); }
    finally { setSaving(false); }
  }

  async function loadBackups(){
    setLoadingBackups(true);
    try { const r = await api.adminBackups(); setBackups(r.backups||[]); }
    catch(e){ console.warn(e); }
    finally { setLoadingBackups(false); }
  }
  async function backupNow(){ if(!confirm('Create backup now?')) return; await api.adminBackupNow(); await loadBackups(); }
  async function restore(folder){ if(!confirm('Restore backup '+folder+' ? This will overwrite current data.')) return; await api.adminRestore(folder); alert('Restored. Reloading…'); location.reload(); }
  async function hardReset(){ if(!confirm('FULL RESET? You will lose ALL data. Continue?')) return; await api.adminReset(); alert('Reset complete. Reloading…'); location.reload(); }

  if(loading) return <div className="card">Loading…</div>;

  /* ----- Section bodies ----- */
  const secCompany = (
    <div className="grid-2">
      <label><div>Company</div><input className="input" value={s.company} onChange={e=> on('company', e.target.value)} /></label>
      <label><div>Logo URL</div><input className="input" placeholder="/files/logo.png" value={s.logoUrl} onChange={e=> on('logoUrl', e.target.value)} /></label>
      <label><div>Email</div><input className="input" value={s.email} onChange={e=> on('email', e.target.value)} /></label>
      <label><div>Phone</div><input className="input" value={s.phone} onChange={e=> on('phone', e.target.value)} /></label>
      <label><div>Website</div><input className="input" value={s.website} onChange={e=> on('website', e.target.value)} /></label>
      <div />
  <label><div>Tax Rate (NYC)</div><input className="input" value={s.taxRateNYC} onChange={e=> on('taxRateNYC', e.target.value)} /></label>
  <div />
      <label><div>Address 1</div><input className="input" value={s.addressLine1} onChange={e=> on('addressLine1', e.target.value)} /></label>
      <label><div>Address 2</div><input className="input" value={s.addressLine2} onChange={e=> on('addressLine2', e.target.value)} /></label>
      <label><div>City</div><input className="input" value={s.city} onChange={e=> on('city', e.target.value)} /></label>
      <label><div>State</div><input className="input" value={s.state} onChange={e=> on('state', e.target.value)} /></label>
      <label><div>ZIP</div><input className="input" value={s.zip} onChange={e=> on('zip', e.target.value)} /></label>
      <label><div>Country</div><input className="input" value={s.country} onChange={e=> on('country', e.target.value)} /></label>
    </div>
  );

  const secBrand = (
    <div className="grid-2">
      <label><div>Brand Color</div><input className="input" value={s.brandColor} onChange={e=> on('brandColor', e.target.value)} /></label>
      <label><div>Accent Color</div><input className="input" value={s.accentColor} onChange={e=> on('accentColor', e.target.value)} /></label>
      <label style={{gridColumn:'1 / span 2'}}><div>Font Family</div><input className="input" value={s.fontFamily} onChange={e=> on('fontFamily', e.target.value)} /></label>
  <div style={{gridColumn:'1 / span 2'}}><small>Future: palettes, dark/light modes, typography scale.</small></div>
    </div>
  );

  const secBackup = (
    <div>
      <div className="row" style={{gap:8, marginBottom:12}}>
        <button className="btn" onClick={backupNow}>Backup Now</button>
        <button className="btn" onClick={loadBackups}>Refresh</button>
        <button className="btn danger" onClick={hardReset}>Hard Reset</button>
      </div>
      {loadingBackups ? <div>Loading backups…</div> : (
        <table style={{width:'100%', borderCollapse:'collapse'}}>
          <thead><tr><th align="left">Folder</th><th>Files</th><th></th></tr></thead>
          <tbody>
            {backups.map(b=> (
              <tr key={b.name}>
                <td>{b.name}</td>
                <td style={{textAlign:'center'}}>{b.fileCount}</td>
                <td><button className="btn" onClick={()=> restore(b.name)}>Restore</button></td>
              </tr>
            ))}
            {!backups.length && <tr><td colSpan={3}><i>No backups yet</i></td></tr>}
          </tbody>
        </table>
      )}
    </div>
  );

  const secModules = (
    <div>
  <p>Enable / disable modules (placeholder, not persisted yet).</p>
      <div className="grid-2" style={{maxWidth:520}}>
        {['clients','contacts','components','products','estimates','orders','invoices','projects','purchases','ulservice','accounting','dashboard'].map(m=> (
          <label key={m} style={{display:'flex', gap:6, alignItems:'center'}}><input type="checkbox" defaultChecked /> {m}</label>
        ))}
      </div>
  <small>Will be saved in settings.json in a future version.</small>
    </div>
  );

  const sampleThumb = n => <img className="thumb" src={`https://placehold.co/240x340?text=HTML+${n}`} style={{width:120, border:'1px solid #ddd', borderRadius:8}} alt={`Template ${n}`} />;
  const secTemplates = (
    <div>
      <p>HTML template variants (preview + click to enlarge). Placeholder.</p>
      <div style={{display:'flex', gap:16, flexWrap:'wrap'}}>
        {[1,2,3].map(n=> <div key={n} style={{textAlign:'center'}}><div style={{fontSize:12, marginBottom:4}}>Var {n}</div>{sampleThumb(n)}</div>)}
      </div>
      <small>Later: persist chosen variant per type (Estimate, Invoice, Order).</small>
    </div>
  );

  const secDataRender = (
    <div>
  <p>Control which fields are included in generated HTML/PDF (e.g. hide phone, show item images, notes).</p>
  <p><i>Pending implementation.</i></p>
    </div>
  );

  const secAdvanced = (
    <div>
  <p>Advanced: performance flags, future integrations, external APIs.</p>
    </div>
  );

  const secNotifications = (
    <div>
  <p>Notifications / Emails (placeholder).</p>
  <small>Future: configure email templates, automatic reminders.</small>
    </div>
  );

  const secSecurity = (
    <div>
  <p>Security & Access (placeholder). Multi-user / role management planned.</p>
    </div>
  );

  const secNumbering = (
    <div>
  <p>Document numbering (placeholder).</p>
  <small>Configure prefixes / sequences: EST-2025-001, INV-2025-001...</small>
    </div>
  );

  const secLocalization = (
    <div>
  <p>Localization (placeholder).</p>
  <small>Select UI language, date format, currency.</small>
    </div>
  );

  const sections = [
    ['company','Company', secCompany],
    ['branding','Styles', secBrand],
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
    <div style={{display:'flex', gap:16, alignItems:'flex-start'}}>
      <div className="card settings-sidebar">
        <h3 style={{marginTop:0}}>Settings</h3>
        <div className="settings-nav">
          {sections.map(([id,label])=> (
            <button key={id} className={"nav-item" + (active===id?" on":"")} onClick={()=> { setActive(id); if(id==='backup') loadBackups(); }}>{label}</button>
          ))}
        </div>
        <div style={{marginTop:12}}>
          <button className="btn primary" onClick={save} disabled={saving} style={{width:'100%'}}>{saving? 'Saving…':'Save'}</button>
        </div>
      </div>
      <div className="card" style={{flex:1, minHeight:420}}>
        {body}
      </div>
    </div>
  );
}

