import React,{useEffect,useMemo,useState} from "react";
import { api, toFileUrl } from "../api";

// Projects view now groups Estimates + related Work Orders + Invoices by Sidemark (or by explicit linkage)
export default function Projects(){
  const [estimates,setEstimates]=useState([]);
  const [orders,setOrders]=useState([]);
  const [invoices,setInvoices]=useState([]);
  const [q,setQ]=useState("");
  const [clientFilter,setClientFilter]=useState("ALL");
  const [loading,setLoading]=useState(false);
  // Preview modal state
  const [previewHtml,setPreviewHtml]=useState("");
  const [previewTitle,setPreviewTitle]=useState("");
  const [previewLoading,setPreviewLoading]=useState(false);
  const [previewOpen,setPreviewOpen]=useState(false);
  const [previewMeta,setPreviewMeta]=useState(null); // {type,id}

  async function reload(){
    try{ setLoading(true);
      const [es, os, ins] = await Promise.all([
        api.estimates(), api.orders(), api.invoices()
      ]);
      setEstimates(es||[]); setOrders(os||[]); setInvoices(ins||[]);
    }catch(e){ console.error(e); }
    finally{ setLoading(false); }
  }
  useEffect(()=>{ reload().catch(console.error); },[]);

  // Build groups keyed by client + sidemark (composite). Prevents different clients sharing same sidemark from merging.
  const groups = useMemo(()=>{
    const map = new Map();
    function norm(val){ return (val||'').trim(); }
    function buildKey(clientName, sidemarkRaw, fallback){
      const sm = norm(sidemarkRaw) || fallback; // ensure non-empty for uniqueness
      const cn = norm(clientName) || '__NOCLIENT__';
      return cn + '||' + sm; // composite key
    }
    // Estimates (primary anchors)
    estimates.forEach(est=>{
      const fallback = `EST-${est.id}`;
      const key = buildKey(est.clientName, est.sidemark, fallback);
      if(!map.has(key)) map.set(key,{ sidemark: est.sidemark || '', clientName: est.clientName || '', estimates:[], orders:[], invoices:[] });
      map.get(key).estimates.push(est);
    });
    // Orders (inherit estimate grouping if linked, otherwise own client+sidemark)
    orders.forEach(o=>{
      const est = o.estimateId ? estimates.find(e=> String(e.id) === String(o.estimateId)) : null;
      let key, clientNameForGroup, sidemarkForGroup;
      if(est){
        const fallback = `EST-${est.id}`;
        key = buildKey(est.clientName, est.sidemark, fallback);
        clientNameForGroup = est.clientName || '';
        sidemarkForGroup = est.sidemark || '';
      } else {
        const fallback = `ORDER-${o.id}`;
        key = buildKey(o.clientName, o.sidemark, fallback);
        clientNameForGroup = o.clientName || '';
        sidemarkForGroup = o.sidemark || '';
      }
      if(!map.has(key)) map.set(key,{ sidemark: sidemarkForGroup, clientName: clientNameForGroup, estimates:[], orders:[], invoices:[] });
      map.get(key).orders.push(o);
    });
    // Invoices
    invoices.forEach(inv=>{
      const est = inv.estimateId ? estimates.find(e=> String(e.id) === String(inv.estimateId)) : null;
      let key, clientNameForGroup, sidemarkForGroup;
      if(est){
        const fallback = `EST-${est.id}`;
        key = buildKey(est.clientName, est.sidemark, fallback);
        clientNameForGroup = est.clientName || '';
        sidemarkForGroup = est.sidemark || '';
      } else {
        const fallback = `INV-${inv.id}`;
        key = buildKey(inv.clientName, inv.sidemark, fallback);
        clientNameForGroup = inv.clientName || '';
        sidemarkForGroup = inv.sidemark || '';
      }
      if(!map.has(key)) map.set(key,{ sidemark: sidemarkForGroup, clientName: clientNameForGroup, estimates:[], orders:[], invoices:[] });
      map.get(key).invoices.push(inv);
    });
    return Array.from(map.values()).sort((a,b)=>{
      const c = (a.clientName||'').localeCompare(b.clientName||'');
      if(c!==0) return c;
      return (a.sidemark||'').localeCompare(b.sidemark||'');
    });
  },[estimates,orders,invoices]);

  const clientOptions = useMemo(()=>{
    const set = new Set();
    estimates.forEach(e=>{ if(e.clientName) set.add(e.clientName); });
    invoices.forEach(i=>{ if(i.clientName) set.add(i.clientName); });
    orders.forEach(o=>{ if(o.clientName) set.add(o.clientName); });
    return Array.from(set).sort();
  },[estimates,orders,invoices]);

  const filtered = useMemo(()=>{
    const s = q.trim().toLowerCase();
    return groups.filter(g=>{
      const clientName = g.clientName || g.estimates[0]?.clientName || g.invoices[0]?.clientName || g.orders[0]?.clientName || '';
      if(clientFilter !== 'ALL' && clientName !== clientFilter) return false;
      if(!s) return true;
      return g.sidemark.toLowerCase().includes(s) ||
        clientName.toLowerCase().includes(s) ||
        g.estimates.some(e=> String(e.number||'').toLowerCase().includes(s)) ||
        g.invoices.some(inv=> String(inv.number||'').toLowerCase().includes(s));
    });
  },[groups,q,clientFilter]);

  async function openHtml(docType, record){
    try {
      setPreviewLoading(true); setPreviewOpen(true); setPreviewHtml(""); setPreviewTitle(`${docType.toUpperCase()} ${record.number||record.id}`); setPreviewMeta({docType,id:record.id});
      const base= import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api';
      let url;
      if(docType==='estimate') url=`${base}/estimates/${record.id}/html`;
      else if(docType==='invoice') url=`${base}/invoices/${record.id}/html`;
      else if(docType==='order') url=`${base}/orders/${record.id}/${record.type==='Pick Up'?'pickup':'work'}/html`;
      else return;
      const res = await fetch(url); const html = await res.text(); setPreviewHtml(html);
    } catch(e){ setPreviewHtml(`<div style='padding:16px;color:#b91c1c'>Error: ${e.message}</div>`); }
    finally { setPreviewLoading(false); }
  }

  return (
    <div className="card" style={{display:'flex',flexDirection:'column'}}>
      <div className="row" style={{flexWrap:'wrap',gap:8}}>
        <h2 style={{flex:1,minWidth:200,margin:0}}>Projects (by Sidemark)</h2>
        <input className="input" placeholder="Search sidemark / number / client" value={q} onChange={e=>setQ(e.target.value)} style={{maxWidth:260}} />
        <select className="input" value={clientFilter} onChange={e=>setClientFilter(e.target.value)} style={{maxWidth:200}}>
          <option value="ALL">All clients</option>
          {clientOptions.map(c=> <option key={c} value={c}>{c}</option>)}
        </select>
        <button className="btn" onClick={()=>reload()}>Reload</button>
      </div>
      {loading && <div style={{padding:8,fontSize:12,color:'#666'}}>Loading…</div>}
      <div style={{marginTop:12, display:'flex', flexDirection:'column', gap:12}}>
        {filtered.map(g=>{
          const est = g.estimates[0]; // primary
          const img = est?.items?.[0]?.imageUrl || '';
          const clientName = g.clientName || est?.clientName || g.invoices[0]?.clientName || g.orders[0]?.clientName || '';
          return (
            <div key={g.sidemark || 'no-sidemark-'+(est?.id||Math.random())} className="card" style={{border:'1px solid #e5e7eb',padding:12, borderRadius:10}}>
              <div className="row" style={{alignItems:'center', gap:12}}>
                <div style={{width:72,height:72,border:'1px solid #ddd',borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center',overflow:'hidden',background:'#fafafa'}}>
                  {img ? <img alt="" src={toFileUrl(img)} style={{maxWidth:'100%',maxHeight:'100%',objectFit:'cover'}} /> : <span style={{fontSize:12,color:'#999'}}>No image</span>}
                </div>
                <div style={{flex:1,minWidth:200}}>
                  <div style={{fontWeight:600,fontSize:16}}>{g.sidemark || '(No sidemark)'} {clientName && <span style={{color:'#555',fontWeight:400}}>— {clientName}</span>}</div>
                  <div style={{fontSize:12,color:'#666',marginTop:2}}>
                    {g.estimates.length} estimate(s), {g.orders.length} order(s), {g.invoices.length} invoice(s)
                  </div>
                </div>
              </div>
              <div style={{marginTop:10, display:'grid', gap:12, gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))'}}>
                <div>
                  <div style={{fontSize:12, fontWeight:600, textTransform:'uppercase',marginBottom:4}}>Estimates</div>
                  {g.estimates.map(e=> <div key={e.id} style={{fontSize:13, padding:'4px 0', borderBottom:'1px solid #f0f0f0',display:'flex',justifyContent:'space-between',alignItems:'center',gap:6}}>
                    <div><strong>{e.number||e.id}</strong> <span style={{color:'#666'}}>{e.status||'Draft'}</span></div>
                    <div style={{display:'flex',gap:4}}>
                      <button className="btn small" title="View HTML" aria-label="View HTML" onClick={()=>openHtml('estimate',e)} style={{display:'flex',alignItems:'center',justifyContent:'center',width:30}}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/></svg>
                      </button>
                    </div>
                  </div>)}
                  {!g.estimates.length && <div style={{fontSize:12,color:'#999'}}>None</div>}
                </div>
                <div>
                  <div style={{fontSize:12, fontWeight:600, textTransform:'uppercase',marginBottom:4}}>Orders</div>
                  {g.orders.map(o=> <div key={o.id} style={{fontSize:13, padding:'4px 0', borderBottom:'1px solid #f0f0f0',display:'flex',justifyContent:'space-between',alignItems:'center',gap:6}}>
                    <div><strong>{o.number||o.id}</strong> <span style={{color:'#666'}}>{o.type}</span></div>
                    <div style={{display:'flex',gap:4}}>
                      <button className="btn small" title="View HTML" aria-label="View HTML" onClick={()=>openHtml('order',o)} style={{display:'flex',alignItems:'center',justifyContent:'center',width:30}}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/></svg>
                      </button>
                    </div>
                  </div>)}
                  {!g.orders.length && <div style={{fontSize:12,color:'#999'}}>None</div>}
                </div>
                <div>
                  <div style={{fontSize:12, fontWeight:600, textTransform:'uppercase',marginBottom:4}}>Invoices</div>
                  {g.invoices.map(inv=> <div key={inv.id} style={{fontSize:13, padding:'4px 0', borderBottom:'1px solid #f0f0f0',display:'flex',justifyContent:'space-between',alignItems:'center',gap:6}}>
                    <div><strong>{inv.number||inv.id}</strong> <span style={{color:'#666'}}>{inv.status||'Draft'}</span></div>
                    <div style={{display:'flex',gap:4}}>
                      <button className="btn small" title="View HTML" aria-label="View HTML" onClick={()=>openHtml('invoice',inv)} style={{display:'flex',alignItems:'center',justifyContent:'center',width:30}}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/></svg>
                      </button>
                    </div>
                  </div>)}
                  {!g.invoices.length && <div style={{fontSize:12,color:'#999'}}>None</div>}
                </div>
              </div>
            </div>
          );
        })}
        {!filtered.length && !loading && <div style={{textAlign:'center',padding:40,color:'#777'}}>No groups</div>}
      </div>
      {previewOpen && <div className="modal-backdrop" style={{padding:0}} onClick={()=>setPreviewOpen(false)}>
        <div className="modal" style={{width:'min(1200px,100vw)',height:'100vh',maxHeight:'100vh',borderRadius:0,display:'flex',flexDirection:'column'}} onClick={e=>e.stopPropagation()}>
          <div className="modal-head" style={{gap:8,flexWrap:'wrap',alignItems:'center'}}>
            <strong style={{flex:1}}>{previewTitle}</strong>
            <div style={{display:'flex',gap:6}}>
              <button className="btn small" style={{width:36,display:'flex',alignItems:'center',justifyContent:'center'}} title="Download HTML" aria-label="Download HTML" disabled={previewLoading || !previewHtml} onClick={()=>{ if(!previewHtml) return; const blob=new Blob([previewHtml],{type:'text/html'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=(previewTitle||'document').replace(/\s+/g,'_')+'.html'; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},200); }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              </button>
              <button className="btn small" style={{width:36,display:'flex',alignItems:'center',justifyContent:'center'}} title="Export Word" aria-label="Export Word" disabled={previewLoading || !previewHtml} onClick={async()=>{ if(!previewHtml)return; try { const blob= await api.renderWord(previewHtml, previewTitle||'document'); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=(previewTitle||'document').replace(/\s+/g,'_')+'.doc'; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},200); } catch(e){ alert(e.message); } }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h7l2 2h7v14H4z"/><path d="M14 12h-4"/><path d="M16 16H8"/><path d="M12 8H8"/></svg>
              </button>
              <button className="btn small" style={{width:36,display:'flex',alignItems:'center',justifyContent:'center'}} title="Close" aria-label="Close" onClick={()=>setPreviewOpen(false)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          </div>
          <div className="modal-body" style={{overflow:'auto',background:'#fafafa',flex:1}}>
            {previewLoading && <div style={{padding:20,fontSize:14}}>Loading HTML…</div>}
            {!previewLoading && <iframe title="preview" style={{width:'100%',height:'100%',border:0,background:'#fff'}} srcDoc={previewHtml}></iframe>}
          </div>
        </div>
      </div>}
    </div>
  );
}
