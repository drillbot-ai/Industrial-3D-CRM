import React, { useEffect, useMemo, useState } from 'react';
import { formatDate } from '../util/formatDate';
import { api, toFileUrl } from '../api';
import './estimates.css';

function Thumb({ src, size=50 }) {
  if(!src) return <div style={{width:size, height:size, background:'#f3f4f6', border:'1px solid #e5e7eb', borderRadius:8}}/>;
  // Add className thumb to integrate with global hoverPreview & clickPreview scripts.
  return <img className="thumb" src={toFileUrl(src)} alt="" style={{width:size, height:size, objectFit:'cover', borderRadius:8, border:'1px solid #e5e7eb'}} />;
}

export default function ReceivedPickup(){
  const [records, setRecords] = useState([]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(baseForm());
  const [sort,setSort] = useState({ key:'date', dir:'desc'});

  function baseForm(){
    return {
      type:'received',
      date: new Date().toISOString().slice(0,10),
      reference:'', fromTo:'', contact:'', location:'',
      items:[], photos:[], notes:'', internalNotes:''
    };
  }

  async function reload(){
    const list = await api.receivedPickup();
    setRecords(list||[]);
  }
  useEffect(()=> { reload().catch(console.error); }, []);

  const filtered = useMemo(()=> {
    const q=query.trim().toLowerCase(); if(!q) return records;
    return records.filter(r=> [r.reference, r.fromTo, r.contact, r.location].some(v=> String(v||'').toLowerCase().includes(q)));
  }, [records, query]);
  const sorted = useMemo(()=> {
    const arr=[...filtered]; const { key, dir } = sort; const mul= dir==='asc'?1:-1;
    arr.sort((a,b)=> String(a[key]||'').localeCompare(String(b[key]||''))*mul);
    return arr;
  },[filtered, sort]);
  function toggleSort(k){ setSort(s=> s.key===k ? { key:k, dir:s.dir==='asc'?'desc':'asc'} : { key:k, dir:'asc'}); }
  const ind = k=> sort.key===k ? (sort.dir==='asc'?'▲':'▼') : '';

  function openNew(){ setEdit(null); setForm(baseForm()); setOpen(true); }
  function openEdit(r){ setEdit(r); setForm(JSON.parse(JSON.stringify(r))); setOpen(true); }
  function onChange(e){ const {name,value} = e.target; setForm(f=> ({...f, [name]: value})); }

  function addItem(){ setForm(f=> ({...f, items:[...f.items, { id:Math.random().toString(36).slice(2,9), name:'', sku:'', qty:1, condition:'', notes:'', imageUrl:'' }]})); }
  function updItem(id, patch){ setForm(f=> ({...f, items: f.items.map(it=> it.id===id? {...it, ...patch}: it)})); }
  function delItem(id){ setForm(f=> ({...f, items: f.items.filter(it=> it.id!==id)})); }

  async function uploadForItem(id, file){
    // Immediate local preview
    try {
      const local = URL.createObjectURL(file);
      updItem(id, { imageUrl: local, __temp:true });
    } catch {}
    try {
      const up = await api.uploadFile(file); // { url, path }
      const finalUrl = up.url || up.path;
      updItem(id, { imageUrl: finalUrl, __temp:false });
    } catch(e){
      alert('Upload failed: '+ (e.message||e));
      updItem(id, { __temp:false });
    }
  }

  function addPhoto(){ setForm(f=> ({...f, photos:[...f.photos, { url:'', caption:'' }]})); }
  function updPhoto(i, patch){ setForm(f=> ({...f, photos: f.photos.map((p,idx)=> idx===i? {...p, ...patch}: p)})); }
  function delPhoto(i){ setForm(f=> ({...f, photos: f.photos.filter((_,idx)=> idx!==i)})); }
  async function uploadPhoto(i, file){
    try { const local = URL.createObjectURL(file); updPhoto(i,{ url: local, __temp:true }); } catch {}
    try {
      const up = await api.uploadFile(file);
      updPhoto(i,{ url: up.url || up.path, __temp:false });
    } catch(e){ alert('Upload failed: '+(e.message||e)); updPhoto(i,{ __temp:false }); }
  }

  async function onSave(){
    try {
      setSaving(true);
      const payload = { ...form, items: form.items.map(it=> ({...it, qty:Number(it.qty)||0})) };
      if(edit?.id) await api.updReceivedPickup(edit.id, payload);
      else await api.addReceivedPickup(payload);
      await reload(); setOpen(false);
    } catch(e){ alert(e.message||'Error saving record'); } finally { setSaving(false); }
  }
  async function onDelete(id){ if(!window.confirm('Delete this record?')) return; await api.delReceivedPickup(id); await reload(); }

  return (
    <div className="card">
      <div className="row">
        <h2 style={{margin:0, flex:1}}>Received / Pickup Log</h2>
        <input className="input" placeholder="Search..." style={{maxWidth:260}} value={query} onChange={e=> setQuery(e.target.value)} />
        <button className="btn primary" onClick={openNew}>+ New</button>
      </div>
      <div style={{marginTop:12}}>
        <table className="table">
          <thead>
            <tr>
              <th style={{width:70}}>Photo</th>
              <th style={{width:80}}>ID</th>
              <th style={{width:90}}>Type</th>
              <th style={{width:110,cursor:'pointer',userSelect:'none'}} onClick={()=>toggleSort('date')}>Date <span style={{fontSize:10,opacity:.7}}>{ind('date')}</span></th>
              <th>Reference</th>
              <th>From / To</th>
              <th>Contact</th>
              <th>Location</th>
              <th style={{width:70, textAlign:'right'}}>Items</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(r=> {
              const firstImg = r.items?.find(it=> it.imageUrl)?.imageUrl;
              return (
                <tr key={r.id} onClick={(e)=> { if(e.target && e.target.closest && e.target.closest('img.thumb')) return; openEdit(r); }} style={{cursor:'pointer'}}>
                  <td>{firstImg ? <Thumb src={firstImg} size={46} /> : <div style={{width:46,height:46,border:'1px solid #e5e7eb',borderRadius:6,background:'#f3f4f6'}}/>}</td>
                  <td>{r.id}</td>
                  <td>{r.type}</td>
                  <td>{formatDate(r.date)}</td>
                  <td>{r.reference||'—'}</td>
                  <td>{r.fromTo||'—'}</td>
                  <td>{r.contact||'—'}</td>
                  <td>{r.location||'—'}</td>
                  <td style={{textAlign:'right'}}>{r.items?.length||0}</td>
                  <td>
                    <button className="btn small danger" onClick={e=> { e.stopPropagation(); onDelete(r.id); }}>Del</button>
                  </td>
                </tr>
              );
            })}
            {!filtered.length && <tr><td colSpan={10} style={{textAlign:'center', padding:20}}>No records</td></tr>}
          </tbody>
        </table>
      </div>

      {open && <div className="modal-backdrop" onClick={()=> setOpen(false)}>
        <div className="modal" onClick={e=> e.stopPropagation()} style={{maxWidth:920}}>
          <div className="modal-head">
            <strong>{edit? 'Edit Record':'New Record'}</strong>
            <button className="btn" onClick={()=> setOpen(false)}>Close</button>
          </div>
          <div className="modal-body" style={{maxHeight:'70vh', overflow:'auto'}}>
            <div className="grid-2">
              <label><div>Type</div>
                <select name="type" className="input" value={form.type} onChange={onChange}>
                  <option value="received">Received</option>
                  <option value="pickup">Pickup</option>
                </select>
              </label>
              <label><div>Date</div><input name="date" type="date" className="input" value={form.date} onChange={onChange} /></label>
              <label><div>Reference (PO / WO / INV)</div><input name="reference" className="input" value={form.reference} onChange={onChange} /></label>
              <label><div>From / To</div><input name="fromTo" className="input" value={form.fromTo} onChange={onChange} /></label>
              <label><div>Contact</div><input name="contact" className="input" value={form.contact} onChange={onChange} /></label>
              <label><div>Location</div><input name="location" className="input" value={form.location} onChange={onChange} /></label>
              <label style={{gridColumn:'1/-1'}}><div>Public Notes</div><textarea name="notes" className="input" value={form.notes} onChange={onChange} rows={2} /></label>
              <label style={{gridColumn:'1/-1'}}><div>Internal Notes</div><textarea name="internalNotes" className="input" value={form.internalNotes} onChange={onChange} rows={2} /></label>
            </div>

            <h4 style={{margin:'16px 0 8px'}}>Items</h4>
            <table className="table" style={{fontSize:13}}>
              <thead><tr><th style={{width:60}}>Photo</th><th>Name</th><th style={{width:110}}>SKU</th><th style={{width:70}}>Qty</th><th style={{width:120}}>Condition</th><th>Notes</th><th style={{width:40}}></th></tr></thead>
              <tbody>
                {form.items.map(it=> (
                  <tr key={it.id}>
                    <td>
                      <Thumb src={it.imageUrl} size={46} />
                      <input type="file" accept="image/*" style={{display:'block', width:110}} onChange={e=> { const f=e.target.files?.[0]; if(f) uploadForItem(it.id,f); }} />
                    </td>
                    <td><input className="input" value={it.name} onChange={e=> updItem(it.id,{name:e.target.value})} placeholder="Name"/></td>
                    <td><input className="input" value={it.sku} onChange={e=> updItem(it.id,{sku:e.target.value})} placeholder="SKU"/></td>
                    <td><input type="number" className="input" value={it.qty} onChange={e=> updItem(it.id,{qty:e.target.value})} style={{width:70}}/></td>
                    <td><input className="input" value={it.condition||''} onChange={e=> updItem(it.id,{condition:e.target.value})} placeholder="OK/Damaged"/></td>
                    <td><input className="input" value={it.notes||''} onChange={e=> updItem(it.id,{notes:e.target.value})} placeholder="Notes"/></td>
                    <td><button className="btn small danger" onClick={()=> delItem(it.id)}>x</button></td>
                  </tr>
                ))}
                {!form.items.length && <tr><td colSpan={7} style={{textAlign:'center', padding:12}}>No items</td></tr>}
              </tbody>
            </table>
            <button className="btn" onClick={addItem}>+ Add item</button>

            <h4 style={{margin:'18px 0 8px'}}>Photos</h4>
            <div style={{display:'flex', flexWrap:'wrap', gap:12}}>
              {form.photos.map((p,i)=> (
                <div key={i} style={{width:140}}>
                  <div style={{position:'relative'}}>
                    <div style={{width:140, height:100, background:'#f5f5f5', border:'1px solid #ddd', borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', overflow:'hidden'}}>
                      {p.url? <img className="thumb" src={toFileUrl(p.url)} alt="" style={{maxWidth:'100%', maxHeight:'100%'}}/> : <span style={{fontSize:12, color:'#888'}}>No image</span>}
                    </div>
                    <input type="file" accept="image/*" style={{marginTop:4}} onChange={e=> { const f=e.target.files?.[0]; if(f) uploadPhoto(i,f); }} />
                  </div>
                  <input className="input" placeholder="Caption" value={p.caption} onChange={e=> updPhoto(i,{caption:e.target.value})} />
                  <button className="btn small danger" onClick={()=> delPhoto(i)} style={{marginTop:4}}>Remove</button>
                </div>
              ))}
              <button className="btn" onClick={addPhoto} style={{height:100, alignSelf:'center'}}>+ Photo</button>
            </div>
          </div>
          <div className="modal-foot">
            <button className="btn" onClick={()=> setOpen(false)}>Cancel</button>
            <button className="btn primary" disabled={saving} onClick={onSave}>{saving? 'Saving…':'Save'}</button>
          </div>
        </div>
      </div>}
    </div>
  );
}
