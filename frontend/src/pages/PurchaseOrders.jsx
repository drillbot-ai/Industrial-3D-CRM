// frontend/src/pages/PurchaseOrders.jsx
import React, { useEffect, useState, useMemo } from 'react';
import { formatDate } from '../util/formatDate';
import api from '../api';
import './estimates.css';
import ItemImageAdvanced from '../components/ItemImageAdvanced.jsx';

export default function PurchaseOrdersPage(){
  const [rows,setRows] = useState([]);
  const [search,setSearch] = useState('');
  const [loading,setLoading] = useState(false);
  const [showModal,setShowModal] = useState(false);
  const [edit,setEdit] = useState(null);
  const [form,setForm] = useState(blank());
  const [receiveTarget,setReceiveTarget] = useState(null);
  const [receiveItems,setReceiveItems] = useState([]);
  const [saving,setSaving] = useState(false);
  const [vendors,setVendors] = useState([]);
  const [imagePreview,setImagePreview] = useState(null); // url
  const [vendorFilter,setVendorFilter] = useState('');
  const [showVendorModal,setShowVendorModal] = useState(false);
  const [vendorForm,setVendorForm] = useState(blankVendor());
  const [products,setProducts] = useState([]);
  const [ulService,setUlService] = useState([]);
  const [nextNumber,setNextNumber] = useState('');
  // Selected item index for advanced image paste & highlight
  const [selectedItem,setSelectedItem] = useState(null);

  function blank(){
  return { date: new Date().toISOString().slice(0,10), vendor:'', vendorId:'', vendorRef:'', status:'Draft', expectedDate:'', notes:'', items:[], shipping:0, discount:0, taxRate: (window.__APP_SETTINGS?.taxRateNYC ?? 0.08875), payments: [] };
  }
  function blankVendor(){ return { name:'', contact:'', email:'', phone:'', address:'', city:'', state:'', zip:'', website:'', notes:'' }; }
  async function load(){
    setLoading(true);
    try { setRows(await api.purchaseOrders()||[]); }
    finally { setLoading(false); }
  }
  useEffect(()=>{ load(); api.vendors().then(setVendors).catch(()=>{}); api.products?.().then(setProducts).catch(()=>{}); api.ulservice?.().then(setUlService).catch(()=>{}); },[]);

  const filtered = useMemo(()=> {
    let list = rows.slice();
    if(vendorFilter) list = list.filter(r=> String(r.vendorId||'') === String(vendorFilter));
    const q = search.trim().toLowerCase();
    if(q) list = list.filter(r=> [r.number,r.vendor,r.vendorRef,r.status].some(f=> String(f||'').toLowerCase().includes(q)));
    return list; // sorting applied later via sort state
  },[rows,search,vendorFilter]);

  // Restrict sorting to number, vendor, date. Default number desc.
  const [sort,setSort] = useState({ key:'number', dir:'desc'});
  const sorted = useMemo(()=> {
    const arr=[...filtered]; const { key, dir } = sort; const mul = dir==='asc'?1:-1;
    arr.sort((a,b)=> {
      let av, bv;
      if(key==='number'){ av=a.number; bv=b.number; }
      else if(key==='vendor'){ av=a.vendor||''; bv=b.vendor||''; }
      else if(key==='date'){ av=a.date||a.createdAt||''; bv=b.date||b.createdAt||''; }
      else return 0;
      if(av==null) av=''; if(bv==null) bv='';
      const an=Number(av); const bn=Number(bv);
      if(!isNaN(an)&&!isNaN(bn) && av!=='' && bv!=='') return (an-bn)*mul;
      return String(av).localeCompare(String(bv))*mul;
    });
    return arr;
  },[filtered, sort]);
  function toggleSort(k){ if(!['number','vendor','date'].includes(k)) return; setSort(s=> s.key===k? { key:k, dir:s.dir==='asc'?'desc':'asc'} : { key:k, dir:'asc'}); }
  const ind = k => ['number','vendor','date'].includes(k)? (sort.key===k? (sort.dir==='asc'?'▲':'▼') : '↕') : '';

  function totalsFromItems(items){
    items = items||[];
    const ordered = items.reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.unitCost)||0),0);
    const received = items.reduce((s,it)=> s + (Math.min(Number(it.qtyReceived)||0, Number(it.qty)||0))*(Number(it.unitCost)||0),0);
    const pct = ordered ? (received/ordered*100) : 0;
    return { ordered, received, pct };
  }
  function computeFinance(f){
    const subtotal = (f.items||[]).reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.unitCost)||0),0);
    const shipping = Number(f.shipping)||0;
    const discount = Math.abs(Number(f.discount)||0);
    const taxRate = Number(f.taxRate)||0;
    const taxableBase = Math.max(0, subtotal + shipping - discount);
    const tax = taxableBase * taxRate;
    const total = taxableBase + tax;
    const paymentsTotal = (f.payments||[]).reduce((s,p)=> s + (Number(p.amount)||0),0);
    const balance = total - paymentsTotal;
    return { subtotal, shipping, discount, taxRate, tax, total, paymentsTotal, balance };
  }

  function openNew(){ setEdit(null); setForm(blank()); setNextNumber(''); setShowModal(true); }
  function openEdit(r){ setEdit(r); setForm(JSON.parse(JSON.stringify(r))); setNextNumber(''); setShowModal(true); }

  // Fetch next number preview when opening creation modal
  useEffect(()=> {
    if(showModal && !edit){
      let cancelled = false;
      (async () => {
        try {
          const r = await api.nextNumber?.('purchaseorder');
          if(!cancelled && r && r.next){ setNextNumber(r.next); setForm(f=> f.number==='(auto)'||!f.number? { ...f, number:r.next }: f); }
        } catch(_){}
      })();
      return () => { cancelled = true; };
    }
  },[showModal,edit]);
  function addItem(){ setForm(f=> ({...f, items:[...(f.items||[]), { id: Math.random().toString(36).slice(2), type:'custom', productId:'', description:'Item', qty:1, qtyReceived:0, unitCost:0, imageUrl:'', notes:'', specsSnapshot:{ material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', dimensions:{ w:'',h:'',d:'',unit:'in' }, categoria:'', rated:'', ulListed:'', ulConsecutiveNumber:'' } }]})); }
  function pickProduct(itemId, productId){
    const p = products.find(pr=> String(pr.id)===String(productId));
    setForm(f=> ({...f, items: f.items.map(it=> it.id===itemId ? {
      ...it,
      productId,
      type: p? 'product':'custom',
      description: p? (p.name||it.description) : it.description,
      unitCost: p? (Number(p.price)||it.unitCost): it.unitCost,
      imageUrl: p?.image || it.imageUrl
    }: it)}));
  }
  function changeItemType(itemId, type){
    setForm(f=> ({...f, items: f.items.map(it=> it.id===itemId ? { ...it, type, productId: type==='custom'? '' : it.productId }: it)}));
  }
  function updateItem(id, patch){ setForm(f=> ({...f, items: f.items.map(it=> it.id===id? { ...it, ...patch }: it)})); }
  function ensureSpecs(it){ return it.specsSnapshot || { material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', dimensions:{ w:'',h:'',d:'',unit:'in' }, categoria:'', rated:'', ulListed:'', ulConsecutiveNumber:'' }; }
  function updSpecs(id, specPatch){
    setForm(f=> ({...f, items: f.items.map(it=> it.id===id? { ...it, specsSnapshot: { ...ensureSpecs(it), ...specPatch, dimensions: specPatch.dimensions? { ...(ensureSpecs(it).dimensions||{}), ...specPatch.dimensions }: (specPatch.dimensions===null? undefined : (ensureSpecs(it).dimensions||{})) } }: it)}));
  }
  function onUlListedChange(id, value){
    setForm(f=> ({...f, items: f.items.map(it=> {
      if(it.id!==id) return it;
      const specs = ensureSpecs(it);
      const next = { ...it, specsSnapshot:{ ...specs, ulListed:value } };
      if(value==='YES'){
        const match = ulService.find(u=> u.name === (next.description||'')) || ulService.find(u=> String(u.id)===String(specs.ulConsecutiveNumber));
        if(match){
          next.specsSnapshot = { ...next.specsSnapshot, ulConsecutiveNumber: match.id, categoria: match.categoria || next.specsSnapshot.categoria, socket: match.socket || next.specsSnapshot.socket, sockets: match.qty || next.specsSnapshot.sockets, wattage: match.wattage || next.specsSnapshot.wattage, rated: match.rated || next.specsSnapshot.rated };
        }
      } else {
        // Keep data but clear consecutive number
        next.specsSnapshot = { ...next.specsSnapshot, ulConsecutiveNumber:'' };
      }
      return next;
    })}));
  }
  function updItem(id, patch){ setForm(f=> ({...f, items: f.items.map(it=> it.id===id? {...it, ...patch}: it)})); }
  function delItem(id){ setForm(f=> ({...f, items: f.items.filter(it=> it.id!==id)})); }

  function addPayment(){
    setForm(f=> ({...f, payments:[...(f.payments||[]), { id: Math.random().toString(36).slice(2), date:new Date().toISOString().slice(0,10), type:'', description:'', amount:0 }]}));
  }
  function updPayment(id, patch){ setForm(f=> ({...f, payments: (f.payments||[]).map(p=> p.id===id? {...p, ...patch}: p)})); }
  function delPayment(id){ setForm(f=> ({...f, payments: (f.payments||[]).filter(p=> p.id!==id)})); }

  async function save(){
    setSaving(true);
    try {
      if(edit) await api.updPurchaseOrder(edit.id, form); else await api.addPurchaseOrder(form);
      await load();
      setShowModal(false);
    } catch(e){ alert(e.message); }
    finally { setSaving(false); }
  }

  function openReceive(po){
    setReceiveTarget(po);
    setReceiveItems(po.items.map(it=> ({ id: it.id, add:0, description: it.description, remaining: Math.max(0,(Number(it.qty)||0) - (Number(it.qtyReceived)||0)) })));
  }
  function changeReceive(id, val){ setReceiveItems(list=> list.map(it=> it.id===id? {...it, add: Number(val)||0 }: it)); }
  async function applyReceive(){
    try {
      const payload = receiveItems.filter(it=> it.add).map(it=> ({ id: it.id, add: it.add }));
      if(!payload.length){ setReceiveTarget(null); return; }
      await api.receivePurchaseOrder(receiveTarget.id, payload);
      await load();
      setReceiveTarget(null);
    } catch(e){ alert(e.message); }
  }
  async function del(id){ if(!window.confirm('Delete PO?')) return; await api.delPurchaseOrder(id); await load(); }

  function orderedTotal(po){ return `$${Number(po.totalOrdered||0).toFixed(2)}`; }
  function receivedPct(po){ if(!po.totalOrdered) return '0%'; const pct = (Number(po.totalReceived||0)/Number(po.totalOrdered))*100; return pct.toFixed(0)+'%'; }

  const STATUS_OPTIONS = ['Draft','Sent','Acknowledged','Partially Received','Received','Closed','Cancelled'];

  async function quickAddVendor(){
    const name = prompt('Vendor name'); if(!name) return;
    try { const v = await api.addVendor({ name }); setVendors(vs=> [...vs, v]); setForm(f=> ({...f, vendorId: v.id, vendor: v.name})); }
    catch(e){ alert(e.message); }
  }
  function openVendorModal(){ setVendorForm(blankVendor()); setShowVendorModal(true); }
  async function saveVendorFull(){
    if(!vendorForm.name.trim()) { alert('Name required'); return; }
    try {
      const v = await api.addVendor(vendorForm);
      setVendors(vs=> [...vs, v]);
      setForm(f=> ({...f, vendorId: v.id, vendor: v.name}));
      setShowVendorModal(false);
    } catch(e){ alert(e.message); }
  }
  function pickVendor(id){
    const v = vendors.find(v=> String(v.id)===String(id));
    if(!v){ setForm(f=> ({...f, vendorId:id, vendor:'' })); return; }
    setForm(f=> ({
      ...f,
      vendorId: id,
      vendor: v.name,
      vendorContact: f.vendorContact?.trim()? f.vendorContact : (v.contact||''),
      vendorPhone: f.vendorPhone?.trim()? f.vendorPhone : (v.phone||''),
      vendorEmail: f.vendorEmail?.trim()? f.vendorEmail : (v.email||''),
      vendorAddress: f.vendorAddress?.trim()? f.vendorAddress : (v.address||''),
      vendorCity: f.vendorCity?.trim()? f.vendorCity : (v.city||''),
      vendorState: f.vendorState?.trim()? f.vendorState : (v.state||''),
      vendorZip: f.vendorZip?.trim()? f.vendorZip : (v.zip||''),
      vendorWebsite: f.vendorWebsite?.trim()? f.vendorWebsite : (v.website||''),
    }));
  }
  function handleRowClick(r){ openEdit(r); }

  return (
    <div className="card">
      <div className="row" style={{alignItems:'center', gap:12}}>
        <h2 style={{flex:1, margin:0}}>Purchase Orders</h2>
        <input className="input" style={{maxWidth:220}} placeholder="Search…" value={search} onChange={e=> setSearch(e.target.value)} />
        <select className="input" style={{maxWidth:200}} value={vendorFilter} onChange={e=> setVendorFilter(e.target.value)}>
          <option value="">All Vendors</option>
          {vendors.map(v=> <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <button className="btn primary" onClick={openNew}>+ New PO</button>
      </div>
      <div style={{marginTop:12}}>
        {loading? <div>Loading…</div> : (
          <table className="table">
            <thead>
              <tr>
                <th style={{cursor:'pointer'}} onClick={()=>toggleSort('number')}>Number {ind('number')}</th>
                <th style={{cursor:'pointer'}} onClick={()=>toggleSort('date')}>Date {ind('date')}</th>
                <th style={{cursor:'pointer'}} onClick={()=>toggleSort('vendor')}>Vendor {ind('vendor')}</th>
                <th>Status</th>
                <th style={{textAlign:'right'}}>Items</th>
                <th style={{textAlign:'right'}}>Ordered</th>
                <th style={{textAlign:'right'}}>Recv%</th>
                <th style={{textAlign:'right'}}>Subtotal</th>
                <th style={{textAlign:'right'}}>Tax</th>
                <th style={{textAlign:'right'}}>Total</th>
                <th style={{textAlign:'right'}}>Balance</th>
                <th>Export</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map(r=> (
                <tr key={r.id} onClick={()=> handleRowClick(r)} style={{cursor:'pointer'}}>
                  <td>{r.number}</td>
                  <td>{formatDate(r.date)}</td>
                  <td>{r.vendor||'—'}</td>
                  <td>{r.status}</td>
                  <td style={{textAlign:'right'}}>{r.items?.length||0}</td>
                  <td style={{textAlign:'right'}}>{orderedTotal(r)}</td>
                  <td style={{textAlign:'right'}}>{receivedPct(r)}</td>
                  <td style={{textAlign:'right'}}>${Number(r.subtotal||0).toFixed(2)}</td>
                  <td style={{textAlign:'right'}}>${Number(r.tax||0).toFixed(2)}</td>
                  <td style={{textAlign:'right'}}>${Number(r.total||0).toFixed(2)}</td>
                  <td style={{textAlign:'right'}}>${Number(r.balance ?? ( (Number(r.total||0)) - (Number(r.paymentsTotal||0)) )).toFixed(2)}</td>
                  <td style={{textAlign:'center'}}>
                    <button className="btn small" title="HTML" onClick={e=> { e.stopPropagation(); window.open(api.purchaseOrderHtmlUrl(r.id),'_blank'); }}>H</button>
                    <button className="btn small" title="PDF" style={{marginLeft:4}} onClick={e=> { e.stopPropagation(); window.open(api.purchaseOrderPdfUrl(r.id),'_blank'); }}>PDF</button>
                  </td>
                  <td style={{display:'flex', gap:4}} onClick={e=> e.stopPropagation()}>
                    <button className="btn small" onClick={()=> openEdit(r)}>Edit</button>
                    <button className="btn small" onClick={()=> openReceive(r)} disabled={r.status==='Received' || !(r.items||[]).some(it=> (it.qty||0) > (it.qtyReceived||0))}>Receive</button>
                    <button className="btn small danger" onClick={()=> del(r.id)}>Del</button>
                  </td>
                </tr>
              ))}
              {!sorted.length && <tr><td colSpan={13} style={{textAlign:'center', padding:20, color:'#6b7280'}}>No purchase orders</td></tr>}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={()=> setShowModal(false)}>
          <div className="modal estimates-modal" onClick={e=> e.stopPropagation()} style={{maxWidth:1050}}>
            <div className="modal-head">
              <strong>{edit? 'Edit Purchase Order':'New Purchase Order'}</strong>
              <button className="btn" onClick={()=> setShowModal(false)}>Close</button>
            </div>
            <div className="modal-body" style={{display:'flex', flexDirection:'column', gap:20}}>
              <div className="po-header-grid" style={{display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(180px,1fr))', gap:12}}>
                <label className="po-field"><span className="mini-label">Date</span><input className="input" type="date" value={form.date||''} onChange={e=> setForm(f=> ({...f, date:e.target.value}))} /></label>
                <div className="po-field" style={{display:'flex', flexDirection:'column', gap:4}}>
                  <span className="mini-label">Vendor</span>
                  <div style={{display:'flex', gap:6}}>
                    <select className="input" style={{flex:1}} value={form.vendorId||''} onChange={e=> pickVendor(e.target.value)}>
                      <option value="">— Select vendor —</option>
                      {vendors.map(v=> <option key={v.id} value={v.id}>{v.name}</option>)}
                    </select>
                    <button type="button" className="btn small" title="Quick add vendor (name only)" onClick={quickAddVendor}>+</button>
                    <button type="button" className="btn small" title="New vendor (all fields)" onClick={openVendorModal}>New</button>
                  </div>
                </div>
                <label className="po-field"><span className="mini-label">Vendor Contact</span><input className="input" value={form.vendorContact||''} onChange={e=> setForm(f=> ({...f, vendorContact:e.target.value}))} /></label>
                <label className="po-field"><span className="mini-label">Vendor Phone</span><input className="input" value={form.vendorPhone||''} onChange={e=> setForm(f=> ({...f, vendorPhone:e.target.value}))} /></label>
                <label className="po-field"><span className="mini-label">Vendor Email</span><input className="input" value={form.vendorEmail||''} onChange={e=> setForm(f=> ({...f, vendorEmail:e.target.value}))} /></label>
                <label className="po-field"><span className="mini-label">Vendor Website</span><input className="input" value={form.vendorWebsite||''} onChange={e=> setForm(f=> ({...f, vendorWebsite:e.target.value}))} /></label>
                <label className="po-field" style={{gridColumn:'span 2'}}><span className="mini-label">Vendor Address</span><input className="input" value={form.vendorAddress||''} onChange={e=> setForm(f=> ({...f, vendorAddress:e.target.value}))} /></label>
                <label className="po-field"><span className="mini-label">Vendor City</span><input className="input" value={form.vendorCity||''} onChange={e=> setForm(f=> ({...f, vendorCity:e.target.value}))} /></label>
                <label className="po-field"><span className="mini-label">State</span><input className="input" value={form.vendorState||''} onChange={e=> setForm(f=> ({...f, vendorState:e.target.value}))} /></label>
                <label className="po-field"><span className="mini-label">Zip</span><input className="input" value={form.vendorZip||''} onChange={e=> setForm(f=> ({...f, vendorZip:e.target.value}))} /></label>
                <label className="po-field"><span className="mini-label">Vendor Ref</span><input className="input" value={form.vendorRef||''} onChange={e=> setForm(f=> ({...f, vendorRef:e.target.value}))} /></label>
                <label className="po-field"><span className="mini-label">Expected Date</span><input className="input" type="date" value={form.expectedDate||''} onChange={e=> setForm(f=> ({...f, expectedDate:e.target.value}))} /></label>
                {edit ? (
                  <div className="po-field"><span className="mini-label">Number</span><div style={{padding:'8px 10px', background:'#f3f4f6', border:'1px solid #e5e7eb', borderRadius:8, fontWeight:600}}>{edit.number}</div></div>
                ) : (
                  <div className="po-field"><span className="mini-label">Number</span><div style={{padding:'8px 10px', background:'#f3f4f6', border:'1px solid #e5e7eb', borderRadius:8, fontWeight:600}}>{edit? edit.number : (form.number || nextNumber || '(auto)')}</div></div>
                )}
                <label className="po-field"><span className="mini-label">Status</span>
                  <select className="input" value={form.status||'Draft'} onChange={e=> setForm(f=> ({...f, status:e.target.value}))}>
                    {STATUS_OPTIONS.map(s=> <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="po-field" style={{gridColumn:'1 / -1'}}><span className="mini-label">Notes</span><textarea className="input" rows={3} value={form.notes||''} onChange={e=> setForm(f=> ({...f, notes:e.target.value}))} /></label>
              </div>
              <div className="items-header" style={{marginTop:4}}>
                <strong>Items</strong>
                <div style={{display:'flex', gap:8}}>
                  <button className="btn small" onClick={addItem}>+ Item</button>
                </div>
              </div>
              <div className="items-list">
                {!(form.items||[]).length && <div style={{textAlign:'center',padding:12,color:'#6b7280',border:'1px dashed #d1d5db',borderRadius:12}}>No items</div>}
                {(form.items||[]).map((it,i)=> {
                  const subtotal = (Number(it.qty)||0)*(Number(it.unitCost)||0);
                  const active = selectedItem===i;
                  return (
                    <div key={it.id} className={"item-block" + (active? ' item-block-active':'')} onClick={()=> setSelectedItem(i)}>
                      <div className="item-head" style={{alignItems:'flex-start'}}>
                        <div className="img-col" style={{width:130}}>
                          <ItemImageAdvanced value={it.imageUrl} onChange={v=> updItem(it.id,{ imageUrl:v })} active={active} />
                        </div>
                        <div style={{flex:1, display:'flex', flexDirection:'column', gap:8}}>
                          <div className="row wrap" style={{alignItems:'flex-start', gap:8}}>
                            <select className="input" value={it.type||'custom'} onChange={e=> changeItemType(it.id, e.target.value)} style={{minWidth:110}}>
                              <option value="custom">custom</option>
                              <option value="product">product</option>
                            </select>
                            {it.type==='product' ? (
                              <select className="input" value={it.productId||''} onChange={e=> pickProduct(it.id, e.target.value)} style={{minWidth:160}}>
                                <option value="">— select —</option>
                                {products.map(p=> <option key={p.id} value={p.id}>{p.name}</option>)}
                              </select>
                            ) : (
                              <input className="input" placeholder="Description" value={it.description} onChange={e=> updItem(it.id,{ description:e.target.value })} style={{minWidth:220, flex:1}} />
                            )}
                            <input className="input" type="number" placeholder="Qty" value={it.qty} onChange={e=> updItem(it.id,{ qty:e.target.value })} style={{width:70}} />
                            <input className="input" type="number" placeholder="Recv" value={it.qtyReceived||0} onChange={e=> updItem(it.id,{ qtyReceived:e.target.value })} style={{width:70}} />
                            <input className="input" type="number" placeholder="Unit" value={it.unitCost} onChange={e=> updItem(it.id,{ unitCost:e.target.value })} style={{width:90}} />
                            <div style={{minWidth:90, textAlign:'right', fontWeight:600}}>${subtotal.toFixed(2)}</div>
                            <button className="btn small danger" onClick={(e)=> { e.stopPropagation(); delItem(it.id); }}>Remove</button>
                          </div>
                          <div className="row wrap" style={{gap:8}}>
                            <textarea className="input" placeholder="Notes" rows={2} style={{flex:'1 1 240px', resize:'vertical'}} value={it.notes||''} onChange={e=> updItem(it.id,{ notes:e.target.value })} />
                            <details style={{flex:'1 1 360px'}}>
                              <summary style={{cursor:'pointer',fontSize:12,fontWeight:600,letterSpacing:'.05em'}}>Specs</summary>
                              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(120px,1fr))',gap:8,marginTop:8}}>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Material</span><input className="input" value={it.specsSnapshot?.material||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, material:e.target.value } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Finish</span><input className="input" value={it.specsSnapshot?.finish||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, finish:e.target.value } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Voltage</span><input className="input" value={it.specsSnapshot?.voltage||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, voltage:e.target.value } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Wattage</span><input className="input" value={it.specsSnapshot?.wattage||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, wattage:e.target.value } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Socket</span><input className="input" value={it.specsSnapshot?.socket||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, socket:e.target.value } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Sockets</span><input className="input" value={it.specsSnapshot?.sockets||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, sockets:e.target.value } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Width</span><input className="input" value={it.specsSnapshot?.dimensions?.w||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, dimensions:{ ...(it.specsSnapshot?.dimensions||{}), w:e.target.value } } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Height</span><input className="input" value={it.specsSnapshot?.dimensions?.h||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, dimensions:{ ...(it.specsSnapshot?.dimensions||{}), h:e.target.value } } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Depth</span><input className="input" value={it.specsSnapshot?.dimensions?.d||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, dimensions:{ ...(it.specsSnapshot?.dimensions||{}), d:e.target.value } } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Unit</span><input className="input" value={it.specsSnapshot?.dimensions?.unit||'in'} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, dimensions:{ ...(it.specsSnapshot?.dimensions||{}), unit:e.target.value } } })} /></label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Category</span>
                                  <select className="input" value={it.specsSnapshot?.categoria||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, categoria:e.target.value } })}>
                                    <option value="">—</option>
                                    <option value="Wall sconce">Wall sconce</option>
                                    <option value="Pendant">Pendant</option>
                                    <option value="Flush Mount">Flush Mount</option>
                                    <option value="Chandelier">Chandelier</option>
                                    <option value="Table Lamp">Table Lamp</option>
                                    <option value="Floor Lamp">Floor Lamp</option>
                                  </select>
                                </label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">Rated</span>
                                  <select className="input" value={it.specsSnapshot?.rated||''} onChange={e=> updItem(it.id,{ specsSnapshot:{...it.specsSnapshot, rated:e.target.value } })}>
                                    <option value="">—</option>
                                    <option value="Dry">Dry</option>
                                    <option value="Damp">Damp</option>
                                    <option value="Wet">Wet</option>
                                  </select>
                                </label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">UL Listed</span>
                                  <select className="input" value={it.specsSnapshot?.ulListed||''} onChange={e=> onUlListedChange(it.id, e.target.value)}>
                                    <option value="">—</option>
                                    <option value="YES">YES</option>
                                    <option value="NO">NO</option>
                                  </select>
                                </label>
                                <label style={{display:'flex',flexDirection:'column',gap:2}}><span className="mini-label">UL Number</span><input className="input" value={it.specsSnapshot?.ulConsecutiveNumber||''} readOnly /></label>
                              </div>
                            </details>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {(() => { const t = totalsFromItems(form.items); return (
                <div style={{display:'flex', flexWrap:'wrap', gap:16, marginTop:8}}>
                  <div style={{flex:'1 1 160px', background:'#f9fafb', border:'1px solid #e5e7eb', borderRadius:10, padding:10}}>
                    <div style={{fontSize:12, textTransform:'uppercase', letterSpacing:'.06em', color:'#6b7280'}}>Total Ordered</div>
                    <div style={{fontSize:18, fontWeight:600}}>${t.ordered.toFixed(2)}</div>
                  </div>
                  <div style={{flex:'1 1 160px', background:'#f9fafb', border:'1px solid #e5e7eb', borderRadius:10, padding:10}}>
                    <div style={{fontSize:12, textTransform:'uppercase', letterSpacing:'.06em', color:'#6b7280'}}>Total Received</div>
                    <div style={{fontSize:18, fontWeight:600}}>${t.received.toFixed(2)}</div>
                  </div>
                  <div style={{flex:'1 1 140px', background:'#f9fafb', border:'1px solid #e5e7eb', borderRadius:10, padding:10}}>
                    <div style={{fontSize:12, textTransform:'uppercase', letterSpacing:'.06em', color:'#6b7280'}}>Received %</div>
                    <div style={{fontSize:18, fontWeight:600}}>{t.pct.toFixed(0)}%</div>
                  </div>
                </div>
              ); })()}
              {(() => { const fin = computeFinance(form); return (
                <div style={{display:'flex', flexWrap:'wrap', gap:16, marginTop:12}}>
                  <div style={{flex:'1 1 200px'}}>
                    <h4 style={{margin:'4px 0'}}>Charges</h4>
                    <div className="grid-2" style={{gap:8}}>
                      <label style={{display:'flex', flexDirection:'column', gap:4}}><span style={{fontSize:12,fontWeight:600}}>Shipping</span><input className="input" type="number" value={form.shipping||0} onChange={e=> setForm(f=> ({...f, shipping:e.target.value}))} /></label>
                      <label style={{display:'flex', flexDirection:'column', gap:4}}><span style={{fontSize:12,fontWeight:600}}>Discount</span><input className="input" type="number" value={form.discount||0} onChange={e=> setForm(f=> ({...f, discount:e.target.value}))} /></label>
                      <label style={{display:'flex', flexDirection:'column', gap:4}}><span style={{fontSize:12,fontWeight:600}}>Tax Rate</span><input className="input" type="number" step="0.0001" value={form.taxRate||0} onChange={e=> setForm(f=> ({...f, taxRate:e.target.value}))} /></label>
                      <div style={{fontSize:12, color:'#6b7280', alignSelf:'end'}}>Subtotal: ${fin.subtotal.toFixed(2)}</div>
                    </div>
                  </div>
                  <div style={{flex:'1 1 220px'}}>
                    <h4 style={{margin:'4px 0'}}>Summary</h4>
                    <table style={{width:'100%', fontSize:12}}>
                      <tbody>
                        <tr><td>Subtotal</td><td style={{textAlign:'right'}}>${fin.subtotal.toFixed(2)}</td></tr>
                        <tr><td>Shipping</td><td style={{textAlign:'right'}}>${fin.shipping.toFixed(2)}</td></tr>
                        <tr><td>Discount</td><td style={{textAlign:'right'}}>- ${fin.discount.toFixed(2)}</td></tr>
                        <tr><td>Tax ({(fin.taxRate*100).toFixed(2)}%)</td><td style={{textAlign:'right'}}>${fin.tax.toFixed(2)}</td></tr>
                        <tr><td style={{fontWeight:600}}>Total</td><td style={{textAlign:'right', fontWeight:600}}>${fin.total.toFixed(2)}</td></tr>
                        <tr><td>Payments</td><td style={{textAlign:'right'}}>${fin.paymentsTotal.toFixed(2)}</td></tr>
                        <tr><td style={{fontWeight:700}}>Balance</td><td style={{textAlign:'right', fontWeight:700}}>${fin.balance.toFixed(2)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div style={{flex:'1 1 320px'}}>
                    <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                      <h4 style={{margin:'4px 0'}}>Payments</h4>
                      <button className="btn small" onClick={addPayment}>+ Payment</button>
                    </div>
                    <table style={{width:'100%', borderCollapse:'collapse', fontSize:12}}>
                      <thead><tr style={{background:'#f3f4f6'}}><th>ID</th><th>Date</th><th>Type</th><th style={{width:70}}>Amount</th><th></th></tr></thead>
                      <tbody>
                        {(form.payments||[]).map(p=> (
                          <tr key={p.id} style={{borderTop:'1px solid #e5e7eb'}}>
                            <td style={{padding:'4px 4px'}}>{p.id.slice(0,6)}</td>
                            <td style={{padding:'4px 4px'}}><input type="date" className="input" style={{padding:'2px 4px'}} value={p.date||''} onChange={e=> updPayment(p.id,{ date:e.target.value })} /></td>
                            <td style={{padding:'4px 4px'}}><input className="input" style={{padding:'2px 4px'}} value={p.type||''} onChange={e=> updPayment(p.id,{ type:e.target.value })} /></td>
                            <td style={{padding:'4px 4px'}}><input type="number" className="input" style={{padding:'2px 4px', width:70}} value={p.amount} onChange={e=> updPayment(p.id,{ amount:e.target.value })} /></td>
                            <td style={{padding:'4px 4px'}}><button className="btn small danger" onClick={()=> delPayment(p.id)}>x</button></td>
                          </tr>
                        ))}
                        {!(form.payments||[]).length && <tr><td colSpan={5} style={{padding:6, textAlign:'center', color:'#6b7280'}}>No payments</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              ); })()}
              <div style={{display:'flex', justifyContent:'space-between', gap:12, flexWrap:'wrap'}}>
                {edit && (
                  <div style={{display:'flex', gap:8}}>
                    <button className="btn" onClick={()=> window.open(api.purchaseOrderHtmlUrl(edit.id),'_blank')}>View HTML</button>
                    <button className="btn" onClick={()=> window.open(api.purchaseOrderPdfUrl(edit.id),'_blank')}>PDF</button>
                  </div>
                )}
                <div className="row" style={{justifyContent:'flex-end', gap:8}}>
                  <button className="btn" onClick={()=> setShowModal(false)}>Cancel</button>
                  <button className="btn primary" disabled={saving} onClick={save}>{saving? 'Saving…':'Save'}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {receiveTarget && (
        <div className="modal-backdrop" onClick={()=> setReceiveTarget(null)}>
          <div className="modal" onClick={e=> e.stopPropagation()} style={{maxWidth:640}}>
            <div className="modal-head"><strong>Receive Items – {receiveTarget.number}</strong><button className="btn" onClick={()=> setReceiveTarget(null)}>Close</button></div>
            <div className="modal-body" style={{display:'flex', flexDirection:'column', gap:12}}>
              <table className="table" style={{margin:0}}>
                <thead><tr><th>Item</th><th style={{width:80}}>Remain</th><th style={{width:100}}>Add</th></tr></thead>
                <tbody>
                  {receiveItems.map(it=> (
                    <tr key={it.id}>
                      <td>{it.description}</td>
                      <td style={{textAlign:'right'}}>{it.remaining}</td>
                      <td><input className="input" type="number" value={it.add} min={0} max={it.remaining} onChange={e=> changeReceive(it.id, e.target.value)} /></td>
                    </tr>
                  ))}
                  {!receiveItems.length && <tr><td colSpan={3}>No items</td></tr>}
                </tbody>
              </table>
              <div className="row" style={{justifyContent:'flex-end', gap:8}}>
                <button className="btn" onClick={()=> setReceiveTarget(null)}>Cancel</button>
                <button className="btn primary" onClick={applyReceive}>Apply</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {imagePreview && (
        <div className="modal-backdrop" onClick={()=> setImagePreview(null)}>
          <div className="modal" style={{maxWidth:'90vw', background:'transparent', boxShadow:'none'}} onClick={e=> e.stopPropagation()}>
            <img src={imagePreview} alt="preview" style={{maxWidth:'80vw', maxHeight:'80vh', objectFit:'contain', borderRadius:12, boxShadow:'0 10px 40px rgba(0,0,0,.4)', background:'#fff'}} />
            <div style={{textAlign:'center', marginTop:8}}><button className="btn" onClick={()=> setImagePreview(null)}>Close</button></div>
          </div>
        </div>
      )}

      {showVendorModal && (
        <div className="modal-backdrop" onClick={()=> setShowVendorModal(false)}>
          <div className="modal" style={{maxWidth:640}} onClick={e=> e.stopPropagation()}>
            <div className="modal-head"><strong>New Vendor</strong><button className="btn" onClick={()=> setShowVendorModal(false)}>Close</button></div>
            <div className="modal-body" style={{display:'grid', gap:12}}>
              <div style={{display:'flex', flexWrap:'wrap', gap:12}}>
                <label style={{flex:'1 1 220px'}}><div>Name</div><input className="input" value={vendorForm.name} onChange={e=> setVendorForm(f=> ({...f, name:e.target.value}))} /></label>
                <label style={{flex:'1 1 200px'}}><div>Contact</div><input className="input" value={vendorForm.contact||''} onChange={e=> setVendorForm(f=> ({...f, contact:e.target.value}))} /></label>
                <label style={{flex:'1 1 220px'}}><div>Email</div><input className="input" value={vendorForm.email||''} onChange={e=> setVendorForm(f=> ({...f, email:e.target.value}))} /></label>
                <label style={{flex:'1 1 160px'}}><div>Phone</div><input className="input" value={vendorForm.phone||''} onChange={e=> setVendorForm(f=> ({...f, phone:e.target.value}))} /></label>
                <label style={{flex:'1 1 100%'}}><div>Address</div><input className="input" value={vendorForm.address||''} onChange={e=> setVendorForm(f=> ({...f, address:e.target.value}))} /></label>
                <label style={{flex:'1 1 140px'}}><div>City</div><input className="input" value={vendorForm.city||''} onChange={e=> setVendorForm(f=> ({...f, city:e.target.value}))} /></label>
                <label style={{flex:'1 1 80px'}}><div>State</div><input className="input" value={vendorForm.state||''} onChange={e=> setVendorForm(f=> ({...f, state:e.target.value}))} /></label>
                <label style={{flex:'1 1 100px'}}><div>Zip</div><input className="input" value={vendorForm.zip||''} onChange={e=> setVendorForm(f=> ({...f, zip:e.target.value}))} /></label>
                <label style={{flex:'1 1 240px'}}><div>Website</div><input className="input" value={vendorForm.website||''} onChange={e=> setVendorForm(f=> ({...f, website:e.target.value}))} /></label>
                <label style={{flex:'1 1 100%'}}><div>Notes</div><textarea className="input" rows={3} value={vendorForm.notes||''} onChange={e=> setVendorForm(f=> ({...f, notes:e.target.value}))} /> </label>
              </div>
              <div className="row" style={{justifyContent:'flex-end', gap:8}}>
                <button className="btn" onClick={()=> setShowVendorModal(false)}>Cancel</button>
                <button className="btn primary" onClick={saveVendorFull}>Save Vendor</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
