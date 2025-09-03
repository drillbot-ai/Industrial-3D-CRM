import React, { useEffect, useState, useMemo } from 'react';
import api from '../api';
import './estimates.css';

export default function VendorsPage(){
  const [rows,setRows] = useState([]);
  const [loading,setLoading] = useState(false);
  const [search,setSearch] = useState('');
  const [showModal,setShowModal] = useState(false);
  const [edit,setEdit] = useState(null);
  const [form,setForm] = useState(blank());
  const [saving,setSaving] = useState(false);

  function blank(){ return { name:'', contact:'', email:'', phone:'', address:'', city:'', state:'', zip:'', website:'', notes:'' }; }

  async function load(){
    setLoading(true);
    try { setRows(await api.vendors()||[]); }
    finally { setLoading(false); }
  }
  useEffect(()=>{ load(); },[]);

  const filtered = useMemo(()=>{
    const q = search.trim().toLowerCase();
    if(!q) return [...rows].sort((a,b)=> (a.name||'').localeCompare(b.name||''));
  return rows.filter(r=> [r.name,r.contact,r.email,r.phone,r.website,r.city,r.state,r.zip].some(f=> String(f||'').toLowerCase().includes(q)));
  },[rows,search]);

  function openNew(){ setEdit(null); setForm(blank()); setShowModal(true); }
  function openEdit(r){ setEdit(r); setForm(JSON.parse(JSON.stringify(r))); setShowModal(true); }
  async function save(){
    setSaving(true);
    try {
      if(edit) await api.updVendor(edit.id, form); else await api.addVendor(form);
      await load(); setShowModal(false);
    } catch(e){ alert(e.message); }
    finally { setSaving(false); }
  }
  async function del(id){ if(!window.confirm('Delete vendor?')) return; await api.delVendor(id); await load(); }

  return (
    <div className="card">
      <div className="row" style={{alignItems:'center', gap:12}}>
        <h2 style={{flex:1, margin:0}}>Vendors</h2>
        <input className="input" style={{maxWidth:260}} placeholder="Search…" value={search} onChange={e=> setSearch(e.target.value)} />
        <button className="btn primary" onClick={openNew}>+ New Vendor</button>
      </div>
      <div style={{marginTop:12}}>
        {loading? <div>Loading…</div> : (
          <table className="table">
            <thead><tr><th>Name</th><th>Contact</th><th>Email</th><th>Phone</th><th>Address</th><th>Actions</th></tr></thead>
            <tbody>
              {filtered.map(r=> (
                <tr key={r.id} onDoubleClick={()=> openEdit(r)}>
                  <td>{r.name}</td>
                  <td>{r.contact||'—'}</td>
                  <td>{r.email||'—'}</td>
                  <td>{r.phone||'—'}</td>
                  <td>{r.address||'—'}</td>
                  <td style={{display:'flex', gap:4, flexWrap:'wrap'}}>
                    <button className="btn small" onClick={()=> openEdit(r)}>Edit</button>
                    <button className="btn small danger" onClick={()=> del(r.id)}>Del</button>
                  </td>
                </tr>
              ))}
              {!filtered.length && <tr><td colSpan={6} style={{textAlign:'center', padding:20}}>No vendors</td></tr>}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={()=> setShowModal(false)}>
          <div className="modal" onClick={e=> e.stopPropagation()} style={{maxWidth:640}}>
            <div className="modal-head"><strong>{edit? 'Edit Vendor':'New Vendor'}</strong><button className="btn" onClick={()=> setShowModal(false)}>Close</button></div>
            <div className="modal-body" style={{display:'grid', gap:12}}>
              <div style={{display:'flex', flexWrap:'wrap', gap:12}}>
                <label style={{flex:'1 1 200px'}}><div>Name</div><input className="input" value={form.name||''} onChange={e=> setForm(f=> ({...f, name:e.target.value}))} /></label>
                <label style={{flex:'1 1 160px'}}><div>Contact</div><input className="input" value={form.contact||''} onChange={e=> setForm(f=> ({...f, contact:e.target.value}))} /></label>
                <label style={{flex:'1 1 200px'}}><div>Email</div><input className="input" value={form.email||''} onChange={e=> setForm(f=> ({...f, email:e.target.value}))} /></label>
                <label style={{flex:'1 1 140px'}}><div>Phone</div><input className="input" value={form.phone||''} onChange={e=> setForm(f=> ({...f, phone:e.target.value}))} /></label>
                <label style={{flex:'1 1 180px'}}><div>Website</div><input className="input" value={form.website||''} onChange={e=> setForm(f=> ({...f, website:e.target.value}))} /></label>
                <label style={{flex:'1 1 160px'}}><div>City</div><input className="input" value={form.city||''} onChange={e=> setForm(f=> ({...f, city:e.target.value}))} /></label>
                <label style={{flex:'1 1 80px'}}><div>State</div><input className="input" value={form.state||''} onChange={e=> setForm(f=> ({...f, state:e.target.value}))} /></label>
                <label style={{flex:'1 1 100px'}}><div>Zip</div><input className="input" value={form.zip||''} onChange={e=> setForm(f=> ({...f, zip:e.target.value}))} /></label>
              </div>
              <label><div>Address</div><textarea className="input" rows={2} value={form.address||''} onChange={e=> setForm(f=> ({...f, address:e.target.value}))} /></label>
              <label><div>Notes</div><textarea className="input" rows={3} value={form.notes||''} onChange={e=> setForm(f=> ({...f, notes:e.target.value}))} /></label>
              <div className="row" style={{justifyContent:'flex-end', gap:8}}>
                <button className="btn" onClick={()=> setShowModal(false)}>Cancel</button>
                <button className="btn primary" disabled={saving} onClick={save}>{saving? 'Saving…':'Save'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
