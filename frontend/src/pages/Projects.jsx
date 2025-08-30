import React,{useEffect,useMemo,useState} from "react";
import { api } from "../api";
export default function Projects(){
  const [rows,setRows]=useState([]); const [q,setQ]=useState("");
  const [open,setOpen]=useState(false); const [saving,setSaving]=useState(false); const [edit,setEdit]=useState(null);
  const [form,setForm]=useState({name:"",clientName:"",status:"Active",notes:""});
  async function reload(){ setRows(await api.projects()); }
  useEffect(()=>{ reload().catch(console.error); },[]);
  const filtered=useMemo(()=>{ const s=q.toLowerCase(); if(!s) return rows;
    return rows.filter(r=>[r.name,r.clientName,r.status].some(x=>String(x||"").toLowerCase().includes(s))); },[rows,q]);
  function openNew(){ setEdit(null); setForm({name:"",clientName:"",status:"Active",notes:""}); setOpen(true); }
  function openEdit(r){ setEdit(r); setForm({...r}); setOpen(true); }
  const onChange=e=>setForm(s=>({...s,[e.target.name]:e.target.value}));
  async function onSave(){ try{ setSaving(true);
    if(edit?.id) await api.updProject(edit.id,form); else await api.addProject(form);
    await reload(); setOpen(false);
  }catch(e){ alert(e.message);}finally{ setSaving(false);} }
  return <div className="card"><div className="row">
    <h2 style={{flex:1,margin:0}}>Projects</h2><input className="input" placeholder="Search..." value={q} onChange={e=>setQ(e.target.value)} style={{maxWidth:260}}/><button className="btn primary" onClick={openNew}>Add</button></div>
    <div style={{marginTop:12}}><table className="table"><thead><tr><th>Name</th><th>Client</th><th>Status</th></tr></thead>
      <tbody>{filtered.map(r=>(<tr key={r.id} onClick={()=>openEdit(r)} style={{cursor:"pointer"}}><td>{r.name}</td><td>{r.clientName}</td><td>{r.status}</td></tr>))}
        {!filtered.length && <tr><td colSpan="3" style={{textAlign:"center",padding:20}}>No projects</td></tr>}</tbody></table></div>
    {open && <div className="modal-backdrop" onClick={()=>setOpen(false)}><div className="modal" onClick={e=>e.stopPropagation()}>
      <div className="modal-head"><strong>{edit?"Edit":"New"} project</strong><button className="btn" onClick={()=>setOpen(false)}>Close</button></div>
      <div className="modal-body"><div className="grid-2">
        <label><div>Name</div><input className="input" name="name" value={form.name} onChange={onChange}/></label>
        <label><div>Client</div><input className="input" name="clientName" value={form.clientName} onChange={onChange}/></label>
        <label style={{gridColumn:"1 / span 2"}}><div>Status</div><input className="input" name="status" value={form.status} onChange={onChange}/></label>
        <label style={{gridColumn:"1 / span 2"}}><div>Notes</div><input className="input" name="notes" value={form.notes} onChange={onChange}/></label>
      </div></div>
      <div className="modal-foot"><button className="btn" onClick={()=>setOpen(false)}>Cancel</button><button className="btn primary" disabled={saving} onClick={onSave}>{saving?"Saving...":"Save"}</button></div>
    </div></div>}
  </div>;
}
