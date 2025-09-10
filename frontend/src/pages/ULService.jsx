// frontend/src/pages/ULService.jsx
import React, { useEffect, useState, useRef } from "react";
import { formatDate } from '../util/formatDate';
import { toFileUrl } from "../api";
import { api } from "../api";

// Added Client column after Image
const COLUMNS = [
  { key: "number", label: "UL #" },
  { key: "date", label: "Date" },
  { key: "imageUrl", label: "Image" },
  { key: "client", label: "Client" },
  { key: "sidemark", label: "Sidemark" },
  { key: "name", label: "Name" },
  { key: "categoria", label: "Category" },
  { key: "socket", label: "Socket base" },
  { key: "qty", label: "Qty" },
  { key: "wattage", label: "Wattage each" },
  { key: "rated", label: "Dry/Damp/Wet" },
];

function ULServiceTable({ items, estimates, clients, onEdit, onDelete, onVisitEdit }) {
  // Restricted sortable columns per global pattern
  const SORTABLE = ['number','client','date'];
  const [sort, setSort] = React.useState({ key: 'number', dir: 'desc' }); // default number desc
  const getClientName = (item) => {
    const est = estimates.find(e=>String(e.id)===String(item.estimateId));
    if (!est) return '';
    return est.clientName || clients.find(c=>String(c.id)===String(est.clientId))?.name || '';
  };
  const sorted = React.useMemo(()=>{
    const arr = [...items];
    const { key, dir } = sort;
    const mul = dir==='asc'?1:-1;
    arr.sort((a,b)=>{
      let va, vb;
      if(key==='client'){ va=getClientName(a); vb=getClientName(b); }
      else { va=a[key]; vb=b[key]; }
      if(va==null) va=''; if(vb==null) vb='';
      // numeric if both numbers
      const na=Number(va), nb=Number(vb);
      if(!isNaN(na) && !isNaN(nb) && va!=='' && vb!=='') return (na-nb)*mul;
      return String(va).localeCompare(String(vb))*mul;
    });
    return arr;
  },[items, sort, clients, estimates]);
  function toggle(col){
    if(!SORTABLE.includes(col)) return;
    setSort(s=> s.key===col ? { key: col, dir: s.dir==='asc'?'desc':'asc'} : { key: col, dir: 'asc'});
  }
  const indicator = (col)=> sort.key===col? (sort.dir==='asc'?'▲':'▼') : (SORTABLE.includes(col)?'↕':'');
  return (
    <table className="table">
      <thead>
        <tr>
          {COLUMNS.map(col => (
            <th key={col.key} onClick={()=> toggle(col.key)} style={{cursor: SORTABLE.includes(col.key)?'pointer':'default', userSelect:'none'}}>
              {col.label} <span style={{fontSize:10,opacity:0.7}}>{indicator(col.key)}</span>
            </th>
          ))}
          <th></th>
        </tr>
      </thead>
      <tbody>
        {sorted.map(item => {
          if(item.type==='visit'){
            return <tr key={item.id}>
              <td colSpan={COLUMNS.length+1} style={{position:'relative',background:'#f6f8fa',border:'1px solid #e3e8ee',borderRadius:6,padding:'10px 72px 10px 12px'}}>
                <div style={{textAlign:'center',fontWeight:600,letterSpacing:.4}}>
                  Field Visit – {formatDate(item.date)} {item.note? <span style={{fontWeight:400,opacity:.75,fontStyle:'italic'}}>({item.note})</span>:null}
                </div>
                <div style={{position:'absolute',top:6,right:8,display:'flex',gap:6}}>
                  <button className="btn small" onClick={()=>onVisitEdit(item)} title="Edit visit" style={{minWidth:48}}>Edit</button>
                  <button className="btn small danger" onClick={()=>onDelete(item.id)} title="Delete visit" style={{minWidth:56}}>Delete</button>
                </div>
              </td>
            </tr>;
          }
          const est = estimates.find(e=>String(e.id)===String(item.estimateId));
          const clientName = est?.clientName || clients.find(c=>String(c.id)===String(est?.clientId))?.name || '—';
          const sidemark = est?.sidemark || '—';
          return (
            <tr key={item.id}>
              <td>{item.number || '—'}</td>
              <td>{formatDate(item.date) || '—'}</td>
              <td>{item.imageUrl ? <img className="thumb" src={toFileUrl(item.imageUrl)} alt="" style={{width:48, height:48, objectFit:"contain", borderRadius:6, border:'1px solid #eee', background:'#fafafa'}} /> : "—"}</td>
              <td>{clientName}</td>
              <td>{sidemark}</td>
              <td>{item.name}</td>
              <td>{item.categoria}</td>
              <td>{item.socket}</td>
              <td>{item.qty}</td>
              <td>{item.wattage}</td>
              <td>{item.rated}</td>
              <td style={{display:'flex',gap:4}}>
                <button className="btn small" title="Edit" onClick={()=>onEdit(item)} disabled={item.type==='visit'}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
                </button>
                <button className="btn small danger" title="Delete" onClick={()=>onDelete(item.id)}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/></svg>
                </button>
              </td>
            </tr>
          );
        })}
        {!items.length && <tr><td colSpan={COLUMNS.length+1} style={{textAlign:"center",padding:20}}>No UL items</td></tr>}
      </tbody>
    </table>
  );
}

const DEFAULT_ITEM = {
  imageUrl: "",
  name: "",
  categoria: "",
  socket: "",
  qty: 1,
  wattage: "",
  rated: "Dry",
  ulListed: "YES",
  estimateId: "",
  ulItemId: "",
  number: "",
  date: new Date().toISOString().slice(0,10)
};

export default function ULService() {
  const [items, setItems] = useState([]);
  const [q,setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(DEFAULT_ITEM);
  const [editId, setEditId] = useState(null);
  const [estimates, setEstimates] = useState([]);
  const [orders, setOrders] = useState([]);
  const [clients, setClients] = useState([]);
  const [selectedEstimate, setSelectedEstimate] = useState("");
  const [ulItems, setUlItems] = useState([]);
  const [selectedUlItem, setSelectedUlItem] = useState("");
  const [nextNumber,setNextNumber] = useState('');
  const [numberManual,setNumberManual] = useState('');
  const [dupWarning,setDupWarning] = useState('');
  const [exportOpen,setExportOpen] = useState(false);
  const exportRef = useRef(null);
  const [visitOpen,setVisitOpen] = useState(false);
  const [visitForm,setVisitForm] = useState({ id:null, date:'', note:'' });

  // Close export menu on outside click
  useEffect(()=>{
    function onDoc(e){
      if(!exportRef.current) return;
      if(!exportRef.current.contains(e.target)) setExportOpen(false);
    }
    if(exportOpen) document.addEventListener('mousedown', onDoc);
    return ()=> document.removeEventListener('mousedown', onDoc);
  },[exportOpen]);

  async function reload() { setItems(await api.ulservice()); }
  useEffect(()=>{ reload(); },[]);
  useEffect(()=>{ (async()=>{ const [e,o,c]=await Promise.all([api.estimates(),api.orders(),api.clients()]); setEstimates(e); setOrders(o); setClients(c); })(); },[]);
  useEffect(()=>{ if(open && !editId){ let cancelled=false; (async()=>{ try{ const r=await api.nextNumber?.('ul'); if(!cancelled && r && r.next) setNextNumber(r.next);}catch{}})(); return ()=>{cancelled=true}; } },[open,editId]);

  function openNew(){ setForm(DEFAULT_ITEM); setEditId(null); setSelectedEstimate(""); setUlItems([]); setSelectedUlItem(""); setNextNumber(''); setNumberManual(''); setDupWarning(''); setOpen(true); }
  function openEdit(item){
    const saved = items.find(i=>i.id===item.id);
    if(saved){
      setForm({ imageUrl:saved.imageUrl||"", name:saved.name||"", categoria:saved.categoria||"", socket:saved.socket||"", qty:saved.qty||1, wattage:saved.wattage||"", rated:saved.rated||"Dry", ulListed:saved.ulListed||"YES", estimateId:saved.estimateId||"", ulItemId:saved.ulItemId||"", date:saved.date||saved.createdAt?.slice(0,10)||new Date().toISOString().slice(0,10)});
      setSelectedEstimate(saved.estimateId||"");
      setSelectedUlItem(saved.ulItemId||"");
      const est = estimates.find(e=>String(e.id)===String(saved.estimateId));
      const usedIds=new Set(items.filter(x=>String(x.estimateId)===String(saved.estimateId)&&x.id!==item.id).map(x=>String(x.ulItemId)));
      const ulItemsList = est?.items?.filter(i=> i.specsSnapshot?.ulListed==="YES" && (!usedIds.has(String(i.id)) || String(i.id)===String(saved.ulItemId)))||[];
      setUlItems(ulItemsList);
    } else { setForm(item); setSelectedEstimate(""); setUlItems([]); setSelectedUlItem(""); }
    setEditId(item.id); setNextNumber(item.number||''); setNumberManual(item.number||''); setDupWarning(''); setOpen(true);
  }
  async function onSave(){
    try {
      const manual=numberManual.trim();
      if(manual){ const exists=items.some(it=> String(it.number).toLowerCase()===manual.toLowerCase() && it.id!==editId); if(exists){ setDupWarning('Number already exists. Choose a different one or leave blank for auto.'); return; } }
      const payload={ ...form, date: form.date||new Date().toISOString().slice(0,10), estimateId:selectedEstimate, ulItemId:selectedUlItem, id: editId || (items.length ? Math.max(...items.map(i=>i.id))+1 : 7225), ...(manual?{number:manual}:{}) };
      if(editId) await api.updULService(editId,payload); else await api.addULService(payload);
      setOpen(false); reload();
    } catch(e){ alert('Error saving UL item: '+(e.message||e)); }
  }
  async function onDelete(id){ if(!window.confirm('Delete this UL item?')) return; await api.delULService(id); reload(); }
  function openVisitEdit(v){ setVisitForm({ id:v.id, date:v.date||new Date().toISOString().slice(0,10), note:v.note||'' }); setVisitOpen(true); }
  async function saveVisit(){ try{ if(!visitForm.date){ alert('Date required'); return; } await api.updULService(visitForm.id,{ date:visitForm.date, note:visitForm.note, type:'visit' }); setVisitOpen(false); reload(); } catch(e){ alert('Error updating visit: '+(e.message||e)); } }

  return (
    <div className="card">
      <div className="row">
        <h2 style={{flex:1}}>UL Service</h2>
        <input className="input" style={{maxWidth:240}} placeholder="Search…" value={q} onChange={e=>setQ(e.target.value)} />
        <button className="btn" onClick={async()=>{ if(!window.confirm('Add field visit marker now?')) return; await api.addULVisit(); reload(); }}>+ Visit</button>
        <div ref={exportRef} style={{position:'relative'}}>
          <button className="btn" onClick={()=>setExportOpen(o=>!o)}>
            Export {exportOpen ? '▲' : '▼'}
          </button>
          {exportOpen && (
            <div style={{position:'absolute',top:'100%',right:0,background:'#fff',boxShadow:'0 4px 12px rgba(0,0,0,0.12)',border:'1px solid #ddd',borderRadius:8,padding:8,zIndex:20,minWidth:220,display:'flex',flexDirection:'column',gap:6}}>
              <div style={{fontSize:12,fontWeight:600,letterSpacing:.5,opacity:.7,padding:'2px 4px'}}>Export as HTML</div>
              <button className="btn small" style={{justifyContent:'flex-start'}} onClick={()=>{window.open(api.ulExportHtmlUrl('all'),'_blank'); setExportOpen(false);}}>Full list</button>
              <button className="btn small" style={{justifyContent:'flex-start'}} onClick={()=>{window.open(api.ulExportHtmlUrl('since-last-visit'),'_blank'); setExportOpen(false);}}>Since last visit</button>
              <div style={{fontSize:11,opacity:.6,padding:'2px 4px'}}>Tip: add a Visit marker before starting on-site work to segment future exports.</div>
            </div>
          )}
        </div>
        <button className="btn primary" onClick={openNew}>+ Add UL Item</button>
      </div>
      <ULServiceTable items={items.filter(it=>{ const s=q.trim().toLowerCase(); if(!s) return true; const est=estimates.find(e=>String(e.id)===String(it.estimateId)); const clientName=est?.clientName || clients.find(c=>String(c.id)===String(est?.clientId))?.name || ''; return [it.number,it.name,it.categoria,it.socket,clientName].some(v=> String(v||'').toLowerCase().includes(s)); })} estimates={estimates} clients={clients} onEdit={openEdit} onDelete={onDelete} onVisitEdit={openVisitEdit} />
      {open && (
        <div className="modal-backdrop" onClick={()=>setOpen(false)}>
          <div className="modal modal-wide" onClick={e=>e.stopPropagation()}>
            <div className="modal-head">
              <strong>{editId ? 'Edit UL Item' : 'New UL Item'}</strong>
              <button className="btn" onClick={()=>setOpen(false)}>Close</button>
            </div>
            <div className="modal-body">
              {/* UL Number & Date */}
              <div style={{display:'flex', gap:24, alignItems:'flex-end', flexWrap:'wrap'}}>
                <label style={{minWidth:180}}>
                  <div>UL Number (blank = auto)</div>
                  <input className="input" placeholder={nextNumber?`Will use ${nextNumber}`:'(auto)'} value={numberManual} onChange={e=>{setNumberManual(e.target.value); setDupWarning('');}} />
                </label>
                <label style={{minWidth:160}}>
                  <div>Date</div>
                  <input type="date" className="input" value={form.date||''} onChange={e=>setForm(f=>({...f,date:e.target.value}))} />
                </label>
                {nextNumber && !numberManual && (<div style={{fontSize:12,color:'#555'}}>Next: {nextNumber}</div>)}
                {dupWarning && <div style={{fontSize:12,color:'#b40000'}}>{dupWarning}</div>}
              </div>
              {/* Always show estimate and UL item selection in modal */}
              <>
                <label>
                  <div>Estimate with Work Order</div>
                  <select className="input" value={selectedEstimate} onChange={e=>{ const estId=e.target.value; setSelectedEstimate(estId); const est=estimates.find(e=>String(e.id)===estId); if(est){ const usedIds=new Set(items.filter(x=> String(x.estimateId)===estId).map(x=> String(x.ulItemId))); const ulItemsList=est.items?.filter(i=> i.specsSnapshot?.ulListed==="YES" && !usedIds.has(String(i.id)))||[]; setUlItems(ulItemsList);} else { setUlItems([]);} setSelectedUlItem(""); }}>
                    <option value="">Select…</option>
                    {orders.filter(o=>o.type==="Work Order").map(o=>{ const est=estimates.find(e=>String(e.id)===String(o.estimateId)); return est ? <option key={est.id} value={est.id}>{est.number} - {est.clientName}</option> : null; })}
                  </select>
                </label>
                {selectedEstimate && (
                  <label>
                    <div>UL Item</div>
                    <select className="input" value={selectedUlItem} onChange={e=>{ setSelectedUlItem(e.target.value); const item=ulItems.find(i=>i.id===e.target.value); if(item){ setForm(f=>({ ...f, imageUrl:item.imageUrl||"", name:item.description||"", categoria:item.specsSnapshot?.categoria||"", socket:item.specsSnapshot?.socket||"", qty:item.qty||1, wattage:item.specsSnapshot?.wattage||"", rated:item.specsSnapshot?.rated||"Dry", ulListed:item.specsSnapshot?.ulListed||"YES" })); } }}>
                      <option value="">Select…</option>
                      {ulItems.map(i=><option key={i.id} value={i.id}>{i.description}</option>)}
                    </select>
                  </label>
                )}
              </>
              {(selectedUlItem || editId) && (
                <div style={{display:'flex',gap:32}}>
                  <div style={{width:180,minWidth:180,display:'flex',alignItems:'center',justifyContent:'center'}}>
                    {form.imageUrl ? (
                      <img className="thumb" src={toFileUrl(form.imageUrl)} alt="" style={{width:160,height:160,objectFit:'contain',borderRadius:12,border:'1px solid #eee',background:'#fafafa'}} />
                    ) : (
                      <span style={{color:'#888'}}>No image</span>
                    )}
                  </div>
                  <div style={{flex:1}}>
                    <div className="grid-2">
                      <label>
                        <div>Name</div>
                        <input className="input" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} />
                      </label>
                      <label>
                        <div>Category</div>
                        <select className="input" value={form.categoria} onChange={e=>setForm(f=>({...f,categoria:e.target.value}))}>
                          <option value="">—</option>
                          <option value="Wall sconce">Wall sconce</option>
                          <option value="Pendant">Pendant</option>
                          <option value="Flush Mount">Flush Mount</option>
                          <option value="Chandelier">Chandelier</option>
                          <option value="Table Lamp">Table Lamp</option>
                          <option value="Floor Lamp">Floor Lamp</option>
                        </select>
                      </label>
                      <label>
                        <div>Socket base</div>
                        <input className="input" value={form.socket} onChange={e=>setForm(f=>({...f,socket:e.target.value}))} />
                      </label>
                      <label>
                        <div>Qty</div>
                        <input className="input" type="number" value={form.qty} onChange={e=>setForm(f=>({...f,qty:e.target.value}))} />
                      </label>
                      <label>
                        <div>Wattage each</div>
                        <input className="input" value={form.wattage} onChange={e=>setForm(f=>({...f,wattage:e.target.value}))} />
                      </label>
                      <label>
                        <div>Dry/Damp/Wet</div>
                        <select className="input" value={form.rated} onChange={e=>setForm(f=>({...f,rated:e.target.value}))}>
                          <option value="Dry">Dry</option>
                          <option value="Damp">Damp</option>
                          <option value="Wet">Wet</option>
                        </select>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={()=>setOpen(false)}>Cancel</button>
              <button className="btn primary" onClick={onSave} disabled={!(selectedEstimate&&selectedUlItem&&form.name&&form.imageUrl)}>Save</button>
            </div>
          </div>
        </div>
      )}
      {visitOpen && (
        <div className="modal-backdrop" onClick={()=>setVisitOpen(false)}>
          <div className="modal" style={{maxWidth:420}} onClick={e=>e.stopPropagation()}>
            <div className="modal-head">
              <strong>Edit Field Visit</strong>
              <button className="btn" onClick={()=>setVisitOpen(false)}>Close</button>
            </div>
            <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
              <label>
                <div>Date</div>
                <input type="date" className="input" value={visitForm.date} onChange={e=>setVisitForm(f=>({...f,date:e.target.value}))} />
              </label>
              <label>
                <div>Note (optional)</div>
                <textarea className="input" rows={3} value={visitForm.note} onChange={e=>setVisitForm(f=>({...f,note:e.target.value}))}></textarea>
              </label>
              <div style={{fontSize:12,opacity:.65}}>Deleting the visit removes the segmentation point. Use Delete in the list if needed.</div>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={()=>setVisitOpen(false)}>Cancel</button>
              <button className="btn primary" onClick={saveVisit}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
