import React, { useEffect, useState, useCallback } from 'react';
import { api, uploadFile, toFileUrl } from '../api';

/* Lightweight board style page for visual catalog of samples.
   Columns = categories. Cards = items (image + title + optional code).
*/

export default function Samples(){
  const [cats,setCats] = useState([]);
  const [items,setItems] = useState([]);
  const [loading,setLoading] = useState(true);
  const [creatingCat,setCreatingCat] = useState(false);
  const [showItemModal,setShowItemModal] = useState(false);
  const [modalCat,setModalCat] = useState(null);
  const [editingItem,setEditingItem] = useState(null); // item object when editing
  const blankItem = { title:'', code:'', notes:'', imageUrl:'', attrs:{ material:'', finish:'', color:'', size:'', ref:'' } };
  const [form,setForm] = useState(blankItem);
  const [saving,setSaving] = useState(false);
  const [filter,setFilter] = useState('');
  const base = (import.meta?.env?.VITE_API_BASE)||'http://localhost:4000/api';

  const load = useCallback(async()=>{
    setLoading(true);
    try {
      const [c,i] = await Promise.all([
        fetch(base+'/samples/categories').then(r=> r.json()),
        fetch(base+'/samples/items').then(r=> r.json())
      ]);
      c.sort((a,b)=> (a.sort??0)-(b.sort??0));
      i.sort((a,b)=> (a.sort??0)-(b.sort??0));
      setCats(c); setItems(i);
    } finally { setLoading(false); }
  },[base]);
  useEffect(()=> { load(); },[load]);

  async function addCategory(name){
    if(!name) return;
    await fetch(base+'/samples/categories',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name })});
    await load();
  }
  async function deleteCategory(id){
    if(!confirm('Delete category and all its items?')) return;
    await fetch(base+'/samples/categories/'+id,{method:'DELETE'});
    await load();
  }
  function openAddItem(cat){ setModalCat(cat); setEditingItem(null); setForm({...blankItem}); setShowItemModal(true); }
  function openEditItem(cat, it){ setModalCat(cat); setEditingItem(it); setForm({ title:it.title||'', code:it.code||'', notes:it.notes||'', imageUrl:it.imageUrl||'', attrs:{ material: it.attrs?.material||'', finish: it.attrs?.finish||'', color: it.attrs?.color||'', size: it.attrs?.size||'', ref: it.attrs?.ref||'' } }); setShowItemModal(true); }
  async function saveItem(){
    if(!modalCat) return;
    setSaving(true);
    try {
      const payload = { categoryId: modalCat.id, title: form.title||'Sample', code: form.code||'', notes: form.notes||'', imageUrl: form.imageUrl||'', attrs: { ...form.attrs } };
      if(editingItem){
        await fetch(base+'/samples/items/'+editingItem.id,{method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
      } else {
        await fetch(base+'/samples/items',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
      }
      await load();
      setShowItemModal(false); setEditingItem(null); setForm(blankItem);
    } catch(e){ alert('Save failed: '+e.message); }
    finally { setSaving(false); }
  }
  function itemsFor(catId){ return items.filter(it=> String(it.categoryId) === String(catId) && (!filter || it.title.toLowerCase().includes(filter.toLowerCase()))); }

  // Image changes now only via Edit modal; clicking card thumbnail only enlarges (handled globally by clickPreview.js)

  function editItemInline(cat,it){ openEditItem(cat,it); }
  async function deleteItem(it){ if(!confirm('Delete sample '+it.title+'?')) return; await fetch(base+'/samples/items/'+it.id,{method:'DELETE'}); await load(); }

  if(loading) return <div className="card">Loading samples…</div>;

  return (
    <div style={{display:'flex', flexDirection:'column', gap:12}}>
      <div style={{display:'flex', gap:8, alignItems:'center', flexWrap:'wrap'}}>
        <h2 style={{margin:'4px 0'}}>Samples Catalog</h2>
        <input className="input" placeholder="Filter samples…" value={filter} onChange={e=> setFilter(e.target.value)} style={{maxWidth:200}} />
        <button className="btn" onClick={()=> setCreatingCat(true)}>Add Category</button>
        {creatingCat && (
          <div style={{display:'flex', gap:4}}>
            <input className="input" autoFocus placeholder="Category name" onKeyDown={e=> { if(e.key==='Enter'){ addCategory(e.currentTarget.value); setCreatingCat(false);} if(e.key==='Escape'){ setCreatingCat(false);} }} />
            <button className="btn" onClick={()=> setCreatingCat(false)}>Cancel</button>
          </div>
        )}
      </div>
      <div style={{display:'flex', gap:16, alignItems:'flex-start', overflowX:'auto', paddingBottom:8}}>
        {cats.map(cat=> (
          <div key={cat.id} style={{minWidth:260, background:'#f9fafb', border:'1px solid #e5e7eb', borderRadius:12, padding:10, display:'flex', flexDirection:'column', gap:8}}>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
              <strong>{cat.name}</strong>
              <div style={{display:'flex', gap:4}}>
                <button className="btn" style={{padding:'2px 6px', fontSize:11}} onClick={()=> openAddItem(cat)}>+ Item</button>
                <button className="btn danger" style={{padding:'2px 6px', fontSize:11}} onClick={()=> deleteCategory(cat.id)}>×</button>
              </div>
            </div>
            <div style={{display:'flex', flexDirection:'column', gap:8}}>
              {itemsFor(cat.id).map(it=> (
                <div key={it.id} style={{background:'#fff', border:'1px solid #e5e7eb', borderRadius:10, padding:6, display:'flex', gap:8, alignItems:'center', position:'relative'}}>
                  <div style={{width:54, height:54, borderRadius:8, overflow:'hidden', background:'#f3f4f6', display:'flex', alignItems:'center', justifyContent:'center'}}>
                    {it.imageUrl ? <img className="thumb" src={toFileUrl(it.imageUrl)} alt={it.title} style={{width:'100%', height:'100%', objectFit:'cover'}} /> : <span style={{fontSize:11, opacity:.6}}>image</span>}
                  </div>
                  <div style={{flex:1, minWidth:0}}>
                    <div style={{fontSize:13, fontWeight:600, whiteSpace:'nowrap', textOverflow:'ellipsis', overflow:'hidden'}}>{it.title}</div>
                    {it.code && <div style={{fontSize:11, opacity:.7}}>{it.code}</div>}
                    {it.notes && <div style={{fontSize:11, opacity:.7, maxHeight:34, overflow:'hidden'}}>{it.notes}</div>}
                  </div>
                  <div style={{display:'flex', flexDirection:'column', gap:2}}>
                    <button className="btn" style={{padding:'2px 6px', fontSize:11}} onClick={()=> editItemInline(cat,it)}>Edit</button>
                    <button className="btn danger" style={{padding:'2px 6px', fontSize:11}} onClick={()=> deleteItem(it)}>Del</button>
                  </div>
                </div>
              ))}
              {!itemsFor(cat.id).length && <div style={{fontSize:12, opacity:.6}}>No samples</div>}
            </div>
          </div>
        ))}
        {!cats.length && <div style={{opacity:.7}}>No categories yet. Create one.</div>}
      </div>
      {showItemModal && (
        <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:2000, padding:20}} onClick={()=> !saving && setShowItemModal(false)}>
          <div className="card" style={{width:'100%', maxWidth:520, maxHeight:'90vh', overflow:'auto', position:'relative'}} onClick={e=> e.stopPropagation()}>
            <h3 style={{marginTop:0}}>{editingItem? 'Edit Sample':'Add Sample'} {modalCat? '· '+modalCat.name:''}</h3>
            <div style={{display:'grid', gridTemplateColumns:'120px 1fr', gap:16}}>
              <div style={{display:'flex', flexDirection:'column', gap:8}}>
                <div style={{width:110, height:110, border:'1px solid #e5e7eb', borderRadius:10, overflow:'hidden', background:'#f3f4f6', display:'flex', alignItems:'center', justifyContent:'center', position:'relative'}}>
                  {form.imageUrl ? <img className="thumb" src={toFileUrl(form.imageUrl)} alt={form.title} style={{width:'100%', height:'100%', objectFit:'cover'}} /> : <span style={{fontSize:12, opacity:.6}}>No image</span>}
                </div>
                <div style={{display:'flex', gap:6, flexWrap:'wrap'}}>
                  <button className="btn" style={{padding:'4px 8px', fontSize:11}} onClick={()=> {
                    const input = document.createElement('input'); input.type='file'; input.accept='image/*'; input.onchange = async ()=> { const f=input.files?.[0]; if(!f) return; try { const up = await api.uploadFile(f); setForm(v=> ({...v, imageUrl: up.url })); } catch(e){ alert('Upload failed: '+e.message);} }; input.click();
                  }}>Change Image</button>
                  {form.imageUrl && <button className="btn danger" style={{padding:'4px 8px', fontSize:11}} onClick={()=> setForm(v=> ({...v, imageUrl:''}))}>Remove</button>}
                </div>
              </div>
              <div style={{display:'flex', flexDirection:'column', gap:10}}>
                <label style={{display:'flex', flexDirection:'column', gap:4}}>
                  <span style={{fontSize:12, fontWeight:600}}>Title</span>
                  <input className="input" value={form.title} onChange={e=> setForm(v=> ({...v, title:e.target.value}))} />
                </label>
                <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))', gap:8}}>
                  <label style={{display:'flex', flexDirection:'column', gap:4}}>
                    <span style={{fontSize:11, fontWeight:600}}>Code</span>
                    <input className="input" value={form.code} onChange={e=> setForm(v=> ({...v, code:e.target.value}))} />
                  </label>
                  <label style={{display:'flex', flexDirection:'column', gap:4}}>
                    <span style={{fontSize:11, fontWeight:600}}>Material</span>
                    <input className="input" value={form.attrs.material} onChange={e=> setForm(v=> ({...v, attrs:{...v.attrs, material:e.target.value}}))} />
                  </label>
                  <label style={{display:'flex', flexDirection:'column', gap:4}}>
                    <span style={{fontSize:11, fontWeight:600}}>Finish</span>
                    <input className="input" value={form.attrs.finish} onChange={e=> setForm(v=> ({...v, attrs:{...v.attrs, finish:e.target.value}}))} />
                  </label>
                  <label style={{display:'flex', flexDirection:'column', gap:4}}>
                    <span style={{fontSize:11, fontWeight:600}}>Color</span>
                    <input className="input" value={form.attrs.color} onChange={e=> setForm(v=> ({...v, attrs:{...v.attrs, color:e.target.value}}))} />
                  </label>
                  <label style={{display:'flex', flexDirection:'column', gap:4}}>
                    <span style={{fontSize:11, fontWeight:600}}>Size</span>
                    <input className="input" value={form.attrs.size} onChange={e=> setForm(v=> ({...v, attrs:{...v.attrs, size:e.target.value}}))} />
                  </label>
                  <label style={{display:'flex', flexDirection:'column', gap:4}}>
                    <span style={{fontSize:11, fontWeight:600}}>Ref</span>
                    <input className="input" value={form.attrs.ref} onChange={e=> setForm(v=> ({...v, attrs:{...v.attrs, ref:e.target.value}}))} />
                  </label>
                </div>
                <label style={{display:'flex', flexDirection:'column', gap:4}}>
                  <span style={{fontSize:12, fontWeight:600}}>Notes</span>
                  <textarea className="input" rows={3} value={form.notes} onChange={e=> setForm(v=> ({...v, notes:e.target.value}))} />
                </label>
              </div>
            </div>
            <div style={{display:'flex', justifyContent:'flex-end', gap:8, marginTop:16}}>
              <button className="btn" disabled={saving} onClick={()=> setShowItemModal(false)}>Cancel</button>
              <button className="btn primary" disabled={saving || !form.title.trim()} onClick={saveItem}>{saving? 'Saving…':'Save'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
