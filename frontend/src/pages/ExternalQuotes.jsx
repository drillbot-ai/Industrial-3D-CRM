import React,{useEffect,useMemo,useState} from 'react';
import { formatDate } from '../util/formatDate';
import { api, uploadFile, toFileUrl } from '../api';

// Simple HTTP helpers (since api.js doesn't know this new endpoint yet)
async function http(method,path,body){
  const base = import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api';
  const res = await fetch(base+path,{method,headers:{'Content-Type':'application/json'},body: body?JSON.stringify(body):undefined});
  if(!res.ok) throw new Error(await res.text()||res.statusText); return res.json();
}
const fetchAll = ()=> http('GET','/externalquotes');
const createOne = (data)=> http('POST','/externalquotes',data);
const updateOne = (id,data)=> http('PUT',`/externalquotes/${id}`,data);
const deleteOne = (id)=> http('DELETE',`/externalquotes/${id}`);

const EMPTY = { partName:'', partCode:'', supplier:'', supplierContact:'', status:'Requested', requestedAt:'', receivedAt:'', currency:'USD', unitPrice:'', moldCost:'', minimumQty:'', leadTimeWeeks:'', material:'', color:'', finish:'', dimensions:{length:'',width:'',height:'',diameter:'',thickness:''}, drawingFile:'', notes:'', tags:'' };

export default function ExternalQuotes(){
  const [rows,setRows]=useState([]);
  const [q,setQ]=useState('');
  const [open,setOpen]=useState(false);
  const [saving,setSaving]=useState(false);
  const [edit,setEdit]=useState(null);
  const [form,setForm]=useState(EMPTY);
  const [view,setView]=useState('table');

  async function reload(){ setRows(await fetchAll()); }
  useEffect(()=>{ reload().catch(console.error); },[]);

  const filtered = useMemo(()=>{
    const s=q.toLowerCase(); if(!s) return rows;
    return rows.filter(r=> [r.partName,r.partCode,r.supplier,r.material,r.color,r.finish].some(v=> String(v||'').toLowerCase().includes(s)) );
  },[rows,q]);

  function openNew(){ setEdit(null); setForm({...EMPTY, requestedAt:new Date().toISOString().slice(0,10)}); setOpen(true); }
  function openEdit(r){
    const weeks = r.leadTimeDays ? (r.leadTimeDays/7) : '';
    const leadTimeWeeks = weeks!=='' ? (Math.round(weeks*100)/100).toString() : '';
    setEdit(r);
    setForm({
      ...r,
      leadTimeWeeks,
      drawingFile: r.drawingFile||r.drawingUrl||'',
      unitPrice: r.unitPrice||'',
      moldCost:r.moldCost||'',
      minimumQty:r.minimumQty||'',
      tags: (r.tags||[]).join(', ')
    });
    setOpen(true);
  }

  const onChange = e => { const {name,value}= e.target; if(name.startsWith('dim.')){ const k=name.split('.')[1]; setForm(f=>({...f, dimensions:{...f.dimensions,[k]:value}})); } else setForm(f=>({...f,[name]:value})); };

  async function onSave(){ try { setSaving(true);
    const payload = {
      ...form,
      unitPrice: form.unitPrice? Number(form.unitPrice):0,
      moldCost: form.moldCost? Number(form.moldCost):0,
      minimumQty: form.minimumQty? Number(form.minimumQty):0,
  leadTimeDays: form.leadTimeWeeks? Math.round(parseFloat(form.leadTimeWeeks)*7) : 0,
  dimensions:{ length:Number(form.dimensions.length)||0,width:Number(form.dimensions.width)||0,height:Number(form.dimensions.height)||0,diameter:Number(form.dimensions.diameter)||0,thickness:Number(form.dimensions.thickness)||0 },
  drawingFile: form.drawingFile,
      tags: form.tags? form.tags.split(',').map(t=>t.trim()).filter(Boolean):[]
    };
    if(edit) await updateOne(edit.id,payload); else await createOne(payload);
    await reload(); setOpen(false);
  }catch(e){ alert(e.message);} finally{ setSaving(false);} }

  async function onDelete(r){ if(!window.confirm('Delete quote?')) return; try{ await deleteOne(r.id); await reload(); }catch(e){ alert(e.message);} }

  return <div className="card">
    <div className="row" style={{gap:8,flexWrap:'wrap'}}>
      <h2 style={{flex:1,margin:0}}>External Quotes</h2>
      <input className="input" placeholder="Search..." value={q} onChange={e=>setQ(e.target.value)} style={{maxWidth:220}}/>
      <button className="btn" onClick={openNew}>Add</button>
    </div>
    <div style={{marginTop:12}}>
      <table className="table">
        <thead>
          <tr>
            <th>Part</th>
            <th>Supplier</th>
            <th>Material</th>
            <th>Color</th>
            <th>Finish</th>
            <th>Dims</th>
            <th>Unit Price</th>
            <th>Mold</th>
            <th>Lead (w)</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {filtered.map(r=> <tr key={r.id} style={{cursor:'pointer'}} onClick={()=>openEdit(r)}>
            <td>{r.partName}</td>
            <td>{r.supplier}</td>
            <td>{r.material}</td>
            <td>{r.color}</td>
            <td>{r.finish}</td>
            <td style={{fontSize:11,color:'#555'}}>{[r.dimensions.length&&`L:${r.dimensions.length}`, r.dimensions.width&&`W:${r.dimensions.width}`, r.dimensions.height&&`H:${r.dimensions.height}`, r.dimensions.diameter&&`Ø:${r.dimensions.diameter}`, r.dimensions.thickness&&`T:${r.dimensions.thickness}`].filter(Boolean).join(' ')}</td>
            <td>{r.unitPrice? `$${r.unitPrice}`:''}</td>
            <td>{r.moldCost? `$${r.moldCost}`:''}</td>
            <td>{r.leadTimeDays? (Math.round((r.leadTimeDays/7)*100)/100)+'w':''}</td>
            <td>{r.status}</td>
            <td onClick={e=>e.stopPropagation()}><button className="btn small" onClick={()=>onDelete(r)}>Del</button></td>
          </tr>)}
          {!filtered.length && <tr><td colSpan={11} style={{textAlign:'center',padding:20}}>No quotes</td></tr>}
        </tbody>
      </table>
    </div>

    {open && <div className="modal-backdrop" onClick={()=>setOpen(false)}>
      <div className="modal" style={{width:'min(1000px,95vw)'}} onClick={e=>e.stopPropagation()}>
        <div className="modal-head">
          <strong style={{flex:1}}>{edit?'Edit':'New'} External Quote</strong>
          <button className="btn" onClick={()=>setOpen(false)}>Close</button>
        </div>
        <div className="modal-body" style={{maxHeight:'70vh',overflow:'auto'}}>
          <div className="grid-3" style={{gap:12}}>
            <label><div>Part Name</div><input name="partName" value={form.partName} onChange={onChange} className="input"/></label>
            <label><div>Part Code</div><input name="partCode" value={form.partCode} onChange={onChange} className="input"/></label>
            <label><div>Status</div><select name="status" value={form.status} onChange={onChange} className="input"><option>Requested</option><option>Received</option><option>Ordered</option><option>Inactive</option></select></label>
            <label><div>Supplier</div><input name="supplier" value={form.supplier} onChange={onChange} className="input"/></label>
            <label><div>Supplier Contact</div><input name="supplierContact" value={form.supplierContact} onChange={onChange} className="input"/></label>
            <label><div>Requested At</div><input type="date" name="requestedAt" value={form.requestedAt} onChange={onChange} className="input"/></label>
            <label><div>Received At</div><input type="date" name="receivedAt" value={form.receivedAt} onChange={onChange} className="input"/></label>
            <label><div>Currency</div><input name="currency" value={form.currency} onChange={onChange} className="input"/></label>
            <label><div>Unit Price</div><input name="unitPrice" value={form.unitPrice} onChange={onChange} className="input"/></label>
            <label><div>Mold Cost</div><input name="moldCost" value={form.moldCost} onChange={onChange} className="input"/></label>
            <label><div>Minimum Qty</div><input name="minimumQty" value={form.minimumQty} onChange={onChange} className="input"/></label>
            <label><div>Lead Time (weeks)</div><input name="leadTimeWeeks" value={form.leadTimeWeeks} onChange={onChange} className="input" placeholder="e.g. 3 or 3.5"/></label>
            <label><div>Material</div><input name="material" value={form.material} onChange={onChange} className="input"/></label>
            <label><div>Color</div><input name="color" value={form.color} onChange={onChange} className="input"/></label>
            <label><div>Finish</div><input name="finish" value={form.finish} onChange={onChange} className="input"/></label>
            <label style={{gridColumn:'1 / span 3'}}>
              <div>Drawing / File</div>
              <div style={{display:'flex',gap:16,alignItems:'center',flexWrap:'wrap'}}>
                {form.drawingFile ? (
                  /\.pdf$/i.test(form.drawingFile) ? <a href={toFileUrl(form.drawingFile)} target="_blank" rel="noreferrer" style={{fontSize:13}}>Open PDF</a> : <img src={toFileUrl(form.drawingFile)} alt="drawing" style={{width:120,height:120,objectFit:'contain',border:'1px solid #ddd',borderRadius:8,background:'#fff'}} />
                ) : <div style={{width:120,height:120,display:'flex',alignItems:'center',justifyContent:'center',border:'1px solid #e5e7eb',borderRadius:8,fontSize:12,color:'#999',background:'#f8f9fa'}}>No file</div>}
                <div>
                  <input type="file" accept="image/*,.pdf" onChange={async e=>{ const f=e.target.files?.[0]; if(!f) return; try { const up= await uploadFile(f); setForm(s=>({...s,drawingFile: up.path||up.url||''})); } catch(err){ alert('Upload failed'); } }} />
                  {form.drawingFile && <button type="button" className="btn small" style={{marginTop:4}} onClick={()=> setForm(s=>({...s,drawingFile:''}))}>Remove</button>}
                </div>
              </div>
            </label>
            <div style={{gridColumn:'1 / span 3'}}>
              <div><strong>Dimensions</strong></div>
              <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:4}}>
                {['length','width','height','diameter','thickness'].map(dim=> <label key={dim} style={{display:'flex',flexDirection:'column',fontSize:12}}>{dim}<input name={'dim.'+dim} value={form.dimensions[dim]} onChange={onChange} className="input" style={{width:90}}/></label>)}
              </div>
            </div>
            <label style={{gridColumn:'1 / span 3'}}><div>Tags (comma)</div><input name="tags" value={form.tags} onChange={onChange} className="input" placeholder="mold, injection"/></label>
            <label style={{gridColumn:'1 / span 3'}}><div>Notes</div><textarea name="notes" value={form.notes} onChange={onChange} className="input" rows={3} style={{resize:'vertical'}}/></label>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={()=>setOpen(false)}>Cancel</button>
          <button className="btn primary" disabled={saving} onClick={onSave}>{saving?'Saving...':'Save'}</button>
        </div>
      </div>
    </div>}
  </div>
}
