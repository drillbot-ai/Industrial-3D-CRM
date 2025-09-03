// frontend/src/pages/Orders.jsx
import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, toFileUrl, uploadFile } from '../api';
import './estimates.css';

// Helpers
const money = (n)=> `$${Number(n||0).toFixed(2)}`;
const uid = ()=> crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function ItemImage({ value, onChange }) {
  const inputRef = useRef(null);
  function pick(file){ if(!file) return; uploadFile(file).then(res=> onChange(res.url||res.path)).catch(e=>alert(e.message)); }
  return <div className="imgbox" style={{width:110,height:110}}>
    {value? <img src={toFileUrl(value)} alt="" style={{maxWidth:'100%',maxHeight:'100%',objectFit:'contain'}}/> : <div className="ph">Image</div>}
    <div className="imgactions">
      <button className="btn small" onClick={()=>inputRef.current?.click()}>Pick</button>
      {value && <button className="btn small danger" onClick={()=>onChange('')}>X</button>}
    </div>
    <input ref={inputRef} type="file" accept="image/*" style={{display:'none'}} onChange={e=> pick(e.target.files?.[0]) } />
  </div>;
}

function ItemRow({ it, products, onUpdate, onRemove }) {
  const set=(k,v)=> onUpdate({...it,[k]:v});
  const isProduct = it.type==='product';
  const [showSpecs,setShowSpecs]=useState(true);
  function pickProduct(e){
    const p = products.find(x=> String(x.id)===String(e.target.value));
    if(!p){ set('productId',''); return; }
    const specs=p.specs||{}; const dims=specs.dimensions||specs.dims||{};
    onUpdate({
      ...it,
      type:'product',
      productId:p.id,
      description:p.name||p.title||p.description||'',
      price:Number(p.price||0),
      imageUrl:p.imageUrl||p.image||it.imageUrl||'',
      specsSnapshot:{
        ...(it.specsSnapshot||{}),
        material:specs.material||'', finish:specs.finish||'', voltage:specs.voltage||'', wattage:specs.wattage||'', socket:specs.socket||specs.sockets?.type||'', sockets:specs.sockets?.qty||'',
        categoria: specs.categoria || specs.category || '', rated: specs.rated || '', ulListed: specs.ulListed || specs.ul || '',
        dimensions:{ w:dims.w||'', h:dims.h||'', d:dims.d||'', unit:dims.unit||dims.u||'in' }
      }
    });
  }
  return <div className="item-block">
    <div className="item-head">
      <ItemImage value={it.imageUrl} onChange={v=>set('imageUrl', v)} />
      <div style={{flex:1}}>
        <div className="row">
          <select className="input" value={it.type} onChange={e=>{
            const val = e.target.value;
            if (val === 'lampshade' && !it.specsSnapshot?.lsShape) {
              onUpdate({ ...it, type: val, specsSnapshot: { ...(it.specsSnapshot||{}), lsShape: 'drum' } });
            } else {
              set('type', val);
            }
          }} style={{width:110}}>
            <option value="product">product</option>
            <option value="custom">custom</option>
            <option value="lampshade">lampshade</option>
          </select>
          {isProduct? (
            <select className="input" style={{flex:1}} value={it.productId||''} onChange={pickProduct}>
              <option value="">— product —</option>
              {products.map(p=> <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          ) : (
            <input className="input" style={{flex:1}} placeholder="Description" value={it.description||''} onChange={e=>set('description', e.target.value)} />
          )}
          <input className="input" style={{width:70}} placeholder="Qty" value={it.qty} onChange={e=>set('qty', e.target.value)} />
          <input className="input" style={{width:100}} placeholder="Price" value={it.price} onChange={e=>set('price', e.target.value)} />
          <div style={{minWidth:80,textAlign:'right'}}>{money((Number(it.qty)||0)*(Number(it.price)||0))}</div>
          <button className="btn small danger" onClick={onRemove}>Del</button>
        </div>
        <div className="row" style={{marginTop:4,gap:6,alignItems:'flex-start'}}>
          <button className="btn small ghost" onClick={()=>setShowSpecs(s=>!s)}>{showSpecs?'Hide':'Show'} specs</button>
          <input className="input" placeholder="Notes" value={it.notes||''} onChange={e=>set('notes', e.target.value)} />
        </div>
  {showSpecs && it.type !== 'lampshade' && (
          <div className="estimates-modal specsgrid" style={{marginTop:6}}>
            <label><span>Material</span>
              <input className="input" value={it.specsSnapshot?.material||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,material:e.target.value}})} />
            </label>
            <label><span>Finish</span>
              <input className="input" value={it.specsSnapshot?.finish||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finish:e.target.value}})} />
            </label>
            <label><span>Voltage</span>
              <input className="input" value={it.specsSnapshot?.voltage||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,voltage:e.target.value}})} />
            </label>
            <label><span>Wattage</span>
              <input className="input" value={it.specsSnapshot?.wattage||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,wattage:e.target.value}})} />
            </label>
            <label><span>Socket type</span>
              <input className="input" value={it.specsSnapshot?.socket||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,socket:e.target.value}})} />
            </label>
            <label><span>Sockets qty</span>
              <input className="input" value={it.specsSnapshot?.sockets||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,sockets:e.target.value}})} />
            </label>
            <label><span>Width</span>
              <input className="input" value={it.specsSnapshot?.dimensions?.w||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,w:e.target.value}}})} />
            </label>
            <label><span>Height</span>
              <input className="input" value={it.specsSnapshot?.dimensions?.h||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,h:e.target.value}}})} />
            </label>
            <label><span>Depth</span>
              <input className="input" value={it.specsSnapshot?.dimensions?.d||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,d:e.target.value}}})} />
            </label>
            <label><span>Unit</span>
              <input className="input" value={it.specsSnapshot?.dimensions?.unit||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,unit:e.target.value}}})} />
            </label>
            <label><span>Category</span>
              <select className="input" value={it.specsSnapshot?.categoria||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,categoria:e.target.value}})}>
                <option value="">—</option>
                <option value="Wall sconce">Wall sconce</option>
                <option value="Pendant">Pendant</option>
                <option value="Flush Mount">Flush Mount</option>
                <option value="Chandelier">Chandelier</option>
                <option value="Table Lamp">Table Lamp</option>
                <option value="Floor Lamp">Floor Lamp</option>
              </select>
            </label>
            <label><span>Rated</span>
              <select className="input" value={it.specsSnapshot?.rated||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,rated:e.target.value}})}>
                <option value="">—</option>
                <option value="Dry">Dry</option>
                <option value="Damp">Damp</option>
                <option value="Wet">Wet</option>
              </select>
            </label>
            <label><span>UL Listed</span>
              <select className="input" value={it.specsSnapshot?.ulListed||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,ulListed:e.target.value}})}>
                <option value="">—</option>
                <option value="YES">YES</option>
                <option value="NO">NO</option>
              </select>
            </label>
          </div>
        )}
        {showSpecs && it.type === 'lampshade' && (
          <div className="estimates-modal specsgrid" style={{marginTop:6}}>
            <label><span>Shape</span>
              <select className="input" value={it.specsSnapshot?.lsShape||'drum'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsShape:e.target.value}})}>
                <option value="drum">Drum</option>
                <option value="taper">Taper</option>
                <option value="oval">Oval</option>
                <option value="square">Square</option>
                <option value="rectangular">Rectangular</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            {(() => {
              const sp = it.specsSnapshot||{}; const sh = sp.lsShape||'drum';
              if (sh === 'drum') return (
                <>
                  <label><span>Diameter</span><input className="input" value={sp.lsDimDiameter||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimDiameter:e.target.value}})} /></label>
                  <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                </>
              );
              if (sh === 'taper') return (
                <>
                  <label><span>Top</span><input className="input" value={sp.lsDimTop||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimTop:e.target.value}})} /></label>
                  <label><span>Bottom</span><input className="input" value={sp.lsDimBottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimBottom:e.target.value}})} /></label>
                  <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                </>
              );
              if (sh === 'oval') return (
                <>
                  <label><span>Side 1 Top</span><input className="input" value={sp.lsDimSide1Top||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide1Top:e.target.value}})} /></label>
                  <label><span>Side 2 Top</span><input className="input" value={sp.lsDimSide2Top||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide2Top:e.target.value}})} /></label>
                  <label><span>Side 1 Bottom</span><input className="input" value={sp.lsDimSide1Bottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide1Bottom:e.target.value}})} /></label>
                  <label><span>Side 2 Bottom</span><input className="input" value={sp.lsDimSide2Bottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide2Bottom:e.target.value}})} /></label>
                  <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                </>
              );
              if (sh === 'square' || sh === 'rectangular') return (
                <>
                  <label><span>Side A</span><input className="input" value={sp.lsDimSideA||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSideA:e.target.value}})} /></label>
                  <label><span>Side B</span><input className="input" value={sp.lsDimSideB||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSideB:e.target.value}})} /></label>
                  <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                </>
              );
              if (sh === 'custom') return (
                <label style={{gridColumn:'span 3'}}><span>Custom Dimensions</span><input className="input" value={sp.lsDimCustom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimCustom:e.target.value}})} /></label>
              );
              return null;
            })()}
            <label><span>Sink</span><input className="input" value={(it.specsSnapshot||{}).lsSink||''} onChange={e=>onUpdate({...it, specsSnapshot:{...(it.specsSnapshot||{}), lsSink:e.target.value}})} /></label>
            <label><span>Material</span>
              <select className="input" value={it.specsSnapshot?.lsMaterial||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsMaterial:e.target.value}})}>
                <option value="">—</option>
                <option value="Paper">Paper</option>
                <option value="Linen">Linen</option>
                <option value="Silk">Silk</option>
                <option value="Parchment">Parchment</option>
                <option value="Custom">Custom</option>
              </select>
            </label>
            <label><span>Trim</span><input className="input" value={it.specsSnapshot?.lsTrim||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsTrim:e.target.value}})} /></label>
            <label><span>Shade Mechanism</span>
              <select className="input" value={it.specsSnapshot?.lsMechanism||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsMechanism:e.target.value}})}>
                <option value="">—</option>
                <option value="Harp">Harp</option>
                <option value="Small Euro Fitter">Small Euro Fitter</option>
                <option value="Medium Euro Fitter">Medium Euro Fitter</option>
                <option value="Large Euro Fitter">Large Euro Fitter</option>
              </select>
            </label>
            <label><span>Spider Finish</span><input className="input" value={it.specsSnapshot?.lsSpiderFinish||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsSpiderFinish:e.target.value}})} /></label>
            <label><span>Diffuser</span><input className="input" value={it.specsSnapshot?.lsDiffuser||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsDiffuser:e.target.value}})} /></label>
          </div>
        )}
      </div>
    </div>
  </div>;
}

export default function Orders(){
  const [searchParams] = useSearchParams();
  const [orders,setOrders]=useState([]);
  const [estimates,setEstimates]=useState([]);
  const [clients,setClients]=useState([]);
  const [products,setProducts]=useState([]);
  const [settings,setSettings]=useState(null);
  const [query,setQuery]=useState('');
  const [open,setOpen]=useState(false);
  const [edit,setEdit]=useState(null);
  const [saving,setSaving]=useState(false);
  const [previewHtml,setPreviewHtml]=useState('');
  const [previewLoading,setPreviewLoading]=useState(false);
  const [previewTitle,setPreviewTitle]=useState('');

  function makeForm(data={}){
    const today=new Date();
    const start=today.toISOString().slice(0,10);
    const due=new Date(today.getTime()+4*7*24*60*60*1000).toISOString().slice(0,10);
    return {
      number:'(auto)', type:'Work Order', estimateId:'', clientId:'', clientName:'', startDate:start, dueDate:due, status:'Open',
      applyTaxes:false, taxRate:0.08875, discount:{type:'amount',value:0}, shipping:0, deposit:{type:'percent',value:0}, validityWeeks:0,
      leadTime:'6–8 weeks', sidemark:'', po:'', createdBy:'', terms:'', notes:'',
  items:[{id:uid(), type:'custom', description:'', qty:1, price:0, productId:null, imageUrl:'', notes:'', specsSnapshot:{ dimensions:{w:'',h:'',d:'',unit:'in'}, material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', categoria:'', rated:'', ulListed:'' }}],
      ...data
    };
  }
  const [form,setForm]=useState(makeForm());
  const [nextNumber,setNextNumber]=useState(''); // internal only
  useEffect(()=>{
    if(!open) return;
    if(form.number!== '(auto)') { setNextNumber(''); return; }
    let cancelled=false;
    const kind = form.type==='Pick Up'? 'pickup':'workorder';
    (async ()=>{ try { const r= await api.nextNumber(kind); if(!cancelled){ const nxt=r?.next||''; setNextNumber(nxt); if(nxt) setForm(f=> f.number==='(auto)'? {...f, number:nxt}: f); } } catch{} })();
    return ()=>{ cancelled=true; };
  },[open, form.number, form.type]);

  async function reload(){
    const [o,e,s,c,p]=await Promise.all([api.orders(),api.estimates(),api.getSettings?.()||api.settings(),api.clients?.()||[],api.products?.()||[]]);
    setOrders(o||[]); setEstimates(e||[]); setSettings(s||null); setClients(c||[]); setProducts(p||[]);
  }
  useEffect(()=>{ reload().catch(console.error); },[]);

  useEffect(()=>{ const id=searchParams.get('openOrder'); if(id&&orders.length){ const row=orders.find(r=>String(r.id)===String(id)); if(row) openEdit(row);} },[searchParams,orders]);

  const approvedEstimates=useMemo(()=> estimates.filter(es=> es.status==='Approved' || String(es.id)===String(form.estimateId)),[estimates,form.estimateId]);
  const clientsWithApproved=useMemo(()=>{ const ids=new Set(approvedEstimates.map(e=>String(e.clientId))); return clients.filter(c=> ids.has(String(c.id)) || String(c.id)===String(form.clientId));},[approvedEstimates,clients,form.clientId]);
  const estimatesForClient=useMemo(()=>{ if(!form.clientId) return approvedEstimates; return approvedEstimates.filter(es=> String(es.clientId)===String(form.clientId)); },[form.clientId,approvedEstimates]);

  const filtered=useMemo(()=>{ const s=query.trim().toLowerCase(); if(!s) return orders; return orders.filter(r=> [r.number,r.clientName,r.type,r.status].some(x=> String(x||'').toLowerCase().includes(s))); },[orders,query]);

  function openNew(){ setEdit(null); setForm(makeForm()); setOpen(true);} 
  function openEdit(row){ setEdit(row); setForm(makeForm({...row, startDate:row.startDate?.slice(0,10)||makeForm().startDate, dueDate:row.dueDate?.slice(0,10)||makeForm().dueDate, clientId:row.clientId||'', items:Array.isArray(row.items)&&row.items.length?row.items:makeForm().items })); setOpen(true);} 

  function onClientChange(e){ const id=e.target.value; setForm(f=>{ const keep=f.estimateId && estimates.find(es=> String(es.id)===String(f.estimateId) && String(es.clientId)===String(id)); return {...f, clientId:id, clientName:clients.find(c=>String(c.id)===String(id))?.name||'', estimateId:keep?f.estimateId:''};}); }
  function onEstimateChange(e){ const id=e.target.value; const est=estimates.find(es=>String(es.id)===String(id)); const items=(est?.items||[]).map(it=>({...it,id:it.id||uid()})); setForm(f=>({...f, estimateId:id, clientId:est?.clientId||f.clientId, clientName: est?.clientName || clients.find(c=>String(c.id)===String(est?.clientId))?.name || '', applyTaxes:!!est?.applyTaxes, taxRate: est?.taxRate ?? f.taxRate, discount: est?.discount||f.discount, shipping: est?.shipping||f.shipping, deposit: est?.deposit||f.deposit, leadTime: est?.leadTime||f.leadTime, validityWeeks: est?.validityWeeks||f.validityWeeks, sidemark: est?.sidemark||f.sidemark, po: est?.po||f.po, createdBy: est?.createdBy||f.createdBy, terms: est?.terms||f.terms, notes: est?.notes||f.notes, items: items.length?items:f.items })); }
  const onChange=e=> setForm(f=>({...f,[e.target.name]:e.target.value}));

  const totals=useMemo(()=>{ const subtotal=(form.items||[]).reduce((s,it)=> s+(Number(it.qty)||0)*(Number(it.price)||0),0); const discountVal=form.discount.type==='percent'? subtotal*((Number(form.discount.value)||0)/100): Number(form.discount.value||0); const shipping=Number(form.shipping||0); const base=Math.max(subtotal-discountVal+shipping,0); const tax=form.applyTaxes? base*Number(form.taxRate||0):0; const total=base+tax; const depositVal=form.deposit.type==='percent'? total*((Number(form.deposit.value)||0)/100): Number(form.deposit.value||0); const balance=Math.max(total-depositVal,0); return {subtotal,discount:discountVal,shipping,tax,total,deposit:depositVal,balance}; },[form.items,form.discount,form.shipping,form.applyTaxes,form.taxRate,form.deposit]);

  async function onSave(){ try{ setSaving(true); const payload={ number:form.number, type:form.type, estimateId:form.estimateId||null, clientId:form.clientId||null, clientName:form.clientName, startDate:form.startDate||null, dueDate: form.type==='Work Order'? (form.dueDate||null): null, status:form.status, applyTaxes:!!form.applyTaxes, taxRate:Number(form.taxRate||0), discount:form.discount, shipping:Number(form.shipping||0), deposit:form.deposit, validityWeeks:form.validityWeeks, leadTime:form.leadTime, sidemark:form.sidemark||'', po:form.po||'', createdBy:form.createdBy||'', terms:form.terms||'', notes:form.notes||'', items:form.items }; if(edit?.id) await api.updOrder(edit.id,payload); else await api.addOrder(payload); await reload(); setOpen(false);} catch(e){ alert(e.message);} finally{ setSaving(false);} }
  async function onDelete(id){ if(!window.confirm('Delete this order?')) return; await api.delOrder(id); await reload(); }

  function buildHtmlUrl(row){ if(!row?.id) return '#'; const base= import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api'; const kind=row.type==='Work Order'?'work':'pickup'; return `${base}/orders/${row.id}/${kind}/html`; }
  async function openPreview(row){ if(!row?.id) return; setPreviewLoading(true); setPreviewHtml(''); setPreviewTitle(`${row.type||'Order'} ${row.number||row.id}`); try { const res=await fetch(buildHtmlUrl(row)); setPreviewHtml(await res.text()); } catch(e){ setPreviewHtml(`<div style='padding:16px;color:#b91c1c'>${e.message}</div>`);} finally { setPreviewLoading(false);} }

  return <div className="card">
    <div className="row">
      <h2 style={{flex:1,margin:0}}>Orders</h2>
      <input className="input" placeholder="Search…" value={query} onChange={e=>setQuery(e.target.value)} style={{maxWidth:260}} />
      <button className="btn primary" onClick={openNew}>+ New order</button>
    </div>
    <div style={{marginTop:12}}>
      <table className="table">
        <thead><tr><th>Photo</th><th>#</th><th>Date</th><th>Client</th><th>Type</th><th>Status</th><th>Sidemark</th><th>PO</th><th>Created By</th><th></th></tr></thead>
        <tbody>
          {filtered.map(r=>{ const items=Array.isArray(r.items)?r.items:[]; const img=items.find(i=>i.imageUrl)?.imageUrl||items[0]?.imageUrl||''; return <tr key={r.id} style={{cursor:'pointer'}} onClick={()=>openEdit(r)}>
            <td>{img? <img className="thumb" src={img.startsWith('http')?img:toFileUrl(img)} alt=""/>:'—'}</td>
            <td>{r.number}</td><td>{String(r.date||'').slice(0,10)}</td><td>{r.clientName||'—'}</td><td>{r.type}</td><td>{r.status}</td><td>{r.sidemark||'—'}</td><td>{r.po||'—'}</td><td>{r.createdBy||'—'}</td>
            <td className="nowrap" onClick={e=>e.stopPropagation()} style={{display:'flex',gap:4}}>
              <button className="btn small" onClick={()=>openPreview(r)}>View</button>
              <button className="btn small" onClick={()=>openEdit(r)}>Edit</button>
              <button className="btn small danger" onClick={()=>onDelete(r.id)}>Del</button>
            </td>
          </tr>; })}
          {!filtered.length && <tr><td colSpan={10} style={{textAlign:'center',padding:20}}>No orders</td></tr>}
        </tbody>
      </table>
    </div>
    {open && <div className="modal-backdrop" onClick={()=>setOpen(false)}>
      <div className="modal modal-wide estimates-modal" onClick={e=>e.stopPropagation()}>
        <div className="modal-head">
          <div className="row mid"><h3 style={{margin:0}}>{edit?`Edit order ${form.number}`:'New order'}</h3></div>
          <div className="row">{edit?.id && <button className="btn small" onClick={()=>openPreview(edit)}>Preview</button>}<button className="btn" onClick={()=>setOpen(false)}>Close</button></div>
        </div>
        <div className="modal-body">
          <div className="grid-2">
            <div style={{display:'flex',flexDirection:'column'}}>
              <div className="input" readOnly>{form.number}</div>
              {/* Preview removed; number replaces (auto) directly */}
            </div>
            <select className="input" name="type" value={form.type} onChange={onChange}><option value="Work Order">Work Order</option><option value="Pick Up">Pick Up</option></select>
            <select className="input" name="status" value={form.status} onChange={onChange}><option value="Open">Open</option><option value="Closed">Closed</option></select>
            <select className="input" name="clientId" value={form.clientId} onChange={onClientChange}><option value="">— any client —</option>{clientsWithApproved.map(c=> <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select className="input" name="estimateId" value={form.estimateId} onChange={onEstimateChange}><option value="">— {form.clientId? 'select':'all approved'} —</option>{estimatesForClient.map(es=> <option key={es.id} value={es.id}>{es.number||es.id}</option>)}</select>
            <input className="input" type="date" name="startDate" value={form.startDate} readOnly />
            <input className="input" type="date" name="dueDate" value={form.dueDate} disabled={form.type!=='Work Order'} onChange={onChange} />
          </div>
          <div className="items-header"><h4 style={{margin:'8px 0'}}>Items</h4><div className="row"><button className="btn primary" onClick={()=>setForm(f=>({...f, items:[...f.items,{id:uid(),type:'product',description:'',qty:1,price:0,productId:null,imageUrl:'',notes:'', specsSnapshot:{ dimensions:{w:'',h:'',d:'',unit:'in'}, material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', categoria:'', rated:'', ulListed:'' }}]}))}>+ Add product</button><button className="btn" onClick={()=>setForm(f=>({...f, items:[...f.items,{id:uid(),type:'custom',description:'',qty:1,price:0,productId:null,imageUrl:'',notes:'', specsSnapshot:{ dimensions:{w:'',h:'',d:'',unit:'in'}, material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', categoria:'', rated:'', ulListed:'' }}]}))}>+ Add custom</button></div></div>
          <div className="items-list">{form.items.map((it,i)=> <ItemRow key={it.id||i} it={it} products={products} onUpdate={val=> setForm(f=>({...f, items:f.items.map((x,idx)=> idx===i? val:x)}))} onRemove={()=> setForm(f=>({...f, items:f.items.filter((_,idx)=> idx!==i)}))} />)}</div>
          <div className="meta-row" style={{marginTop:12}}>
            <div className="card" style={{flex:1}}>
              <div className="row">
                <div style={{width:140}}><div style={{fontSize:12,color:'#6b7280'}}>Discount</div><div className="row"><select className="input" value={form.discount.type} onChange={e=>setForm(f=>({...f, discount:{...f.discount,type:e.target.value}}))}><option value="amount">$ amount</option><option value="percent">% percent</option></select><input className="input" value={form.discount.value} onChange={e=>setForm(f=>({...f, discount:{...f.discount,value:e.target.value}}))} /></div></div>
                <div style={{width:120}}><div style={{fontSize:12,color:'#6b7280'}}>Shipping</div><input className="input" value={form.shipping} onChange={e=>setForm(f=>({...f, shipping:e.target.value}))} /></div>
                <div style={{width:220}}><div className="row mid"><label style={{fontSize:12,color:'#6b7280'}}><input type="checkbox" checked={!!form.applyTaxes} onChange={e=>setForm(f=>({...f, applyTaxes:e.target.checked}))}/> Apply taxes</label><input className="input" value={form.taxRate} onChange={e=>setForm(f=>({...f, taxRate:e.target.value}))} /></div></div>
                <div style={{width:220}}><div style={{fontSize:12,color:'#6b7280'}}>Deposit</div><div className="row"><select className="input" value={form.deposit.type} onChange={e=>setForm(f=>({...f, deposit:{...f.deposit,type:e.target.value}}))}><option value="amount">$ amount</option><option value="percent">% percent</option></select><input className="input" value={form.deposit.value} onChange={e=>setForm(f=>({...f, deposit:{...f.deposit,value:e.target.value}}))} /></div></div>
                <div style={{width:160}}><div style={{fontSize:12,color:'#6b7280'}}>Validity (weeks)</div><input className="input" value={form.validityWeeks} onChange={e=>setForm(f=>({...f, validityWeeks:e.target.value}))} /></div>
              </div>
              <div className="row" style={{marginTop:8,gap:8}}>
                <input className="input" placeholder="Sidemark" value={form.sidemark} onChange={e=>setForm(f=>({...f,sidemark:e.target.value}))} />
                <input className="input" placeholder="PO" value={form.po} onChange={e=>setForm(f=>({...f,po:e.target.value}))} />
                <select className="input" value={form.createdBy||''} onChange={e=>setForm(f=>({...f,createdBy:e.target.value}))}><option value="">— created by —</option>{Array.isArray(settings?.security?.users)&&settings.security.users.map(u=> <option key={u.id} value={u.name}>{u.name}</option>)}{form.createdBy && !(settings?.security?.users||[]).some(u=>u.name===form.createdBy) && <option value={form.createdBy}>{form.createdBy}</option>}</select>
              </div>
              <div className="row" style={{marginTop:8,gap:8}}>
                <input className="input" value={form.leadTime} onChange={e=>setForm(f=>({...f,leadTime:e.target.value}))} />
                <input className="input" placeholder="Notes (internal)" value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))} />
              </div>
            </div>
            <div className="summarynumbers-wrap">
              <div className="summarynumbers">
                <div className="row between"><span>Subtotal</span><b>{money(totals.subtotal)}</b></div>
                <div className="row between"><span>Discount</span><b>-{money(totals.discount)}</b></div>
                <div className="row between"><span>Shipping</span><b>{money(totals.shipping)}</b></div>
                <div className="row between"><span>Tax</span><b>{money(totals.tax)}</b></div>
                <div className="row between total"><span>Total</span><b>{money(totals.total)}</b></div>
                <div className="row between"><span>Deposit</span><b>-{money(totals.deposit)}</b></div>
                <div className="row between"><span>Balance</span><b>{money(totals.balance)}</b></div>
              </div>
            </div>
          </div>
          <div className="card" style={{marginTop:12}}>
            <div style={{fontSize:12,color:'#6b7280'}}>Terms & conditions</div>
            <textarea className="input" rows={2} value={form.terms} onChange={e=>setForm(f=>({...f,terms:e.target.value}))} />
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={()=>setOpen(false)}>Cancel</button>
          <button className="btn primary" disabled={saving} onClick={onSave}>{saving?'Saving…':'Save'}</button>
        </div>
      </div>
    </div>}
    {(previewLoading||previewHtml) && <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.55)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1100}} onClick={()=>{setPreviewHtml('');setPreviewLoading(false);}}>
      <div style={{background:'#fff',width:'min(1000px,92vw)',maxHeight:'85vh',overflow:'hidden',borderRadius:14,boxShadow:'0 8px 30px -4px rgba(0,0,0,.15)',display:'flex',flexDirection:'column'}} onClick={e=>e.stopPropagation()}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 20px',borderBottom:'1px solid #e5e7eb'}}>
          <h3 style={{margin:0,fontSize:18}}>{previewTitle}</h3>
          <div style={{display:'flex',gap:6}}>
            <button className="btn small" disabled={previewLoading||!previewHtml} onClick={()=>{ if(!previewHtml) return; const w=window.open('','_blank'); if(w){ w.document.write(previewHtml); w.document.close(); w.focus(); setTimeout(()=>{try{w.print();}catch{}},250);} }}>Print</button>
            <button className="btn small" onClick={()=>{setPreviewHtml('');setPreviewLoading(false);}}>Close</button>
          </div>
        </div>
        <div style={{flex:1,overflow:'auto',padding:20}}>
          {previewLoading? <div>Loading…</div>: <div dangerouslySetInnerHTML={{__html:previewHtml}} />}
        </div>
      </div>
    </div>}
  </div>;
}

