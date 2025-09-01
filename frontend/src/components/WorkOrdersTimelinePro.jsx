import React from 'react';
import { api } from '../api';
import ProGantt from './ProGantt';

/* WorkOrdersTimelinePro.jsx
 * Timeline "pro" de Work Orders con:
 *  - Barras coloreadas (hash por número)
 *  - Resize de inicio/fin (arrastrar extremos)
 *  - Reordenar prioridades (drag & drop vertical)
 *  - Click en label abre modal HTML (work / pickup)
 */

export default function WorkOrdersTimelinePro({ tasks = [] }) {
  const [st, setSt] = React.useState({
    rows: [],
    search: '',
    client: 'All',
    statuses: [], // se llenará dinámicamente
    colorMode: 'status',
    zoom: 1,
    modal: { open:false, loading:false, html:'', title:'' }
  });
  const wrapRef = React.useRef(null);

  React.useEffect(()=> {
    const norm = (tasks||[]).map(t=> ({
      ...t,
      startDate: new Date(t.startDate),
      endDate: new Date(t.endDate),
      progress: Number(t.progress||0)
    }));
    setSt(s=> ({ ...s, rows: norm }));
  }, [tasks]);

  const clients = React.useMemo(()=> ['All', ...Array.from(new Set(st.rows.map(r=> r.client).filter(Boolean)))], [st.rows]);
  const allStatuses = React.useMemo(()=> Array.from(new Set(st.rows.map(r=> r.status).filter(Boolean))), [st.rows]);

  // Asegura que cualquier status nuevo se agregue al filtro activo si estaba vacío inicialmente
  React.useEffect(()=> {
    setSt(s=> {
      const baseline = ['Pending','In Progress','On Hold','Blocked','Done'];
      const universe = Array.from(new Set([...baseline, ...allStatuses]));
      if(!s.statuses.length) return { ...s, statuses: universe };
      const missing = universe.filter(u=> !s.statuses.includes(u));
      return missing.length ? { ...s, statuses: [...s.statuses, ...missing] } : s;
    });
  }, [allStatuses]);

  const filtered = React.useMemo(()=> {
    const q = st.search.trim().toLowerCase();
    return st.rows.filter(r=> {
      if(st.client !== 'All' && r.client !== st.client) return false;
      // si no hay statuses seleccionados, no filtra por status
      if(st.statuses.length && !st.statuses.includes(r.status||'')) return false;
      if(!q) return true;
      return (`${r.number} ${r.title} ${r.client}`.toLowerCase().includes(q));
    });
  }, [st.rows, st.search, st.client, st.statuses]);

  // Auto-fit helper: calcula zoom para que span (días) quepa en el ancho disponible
  const fitZoom = React.useCallback(()=> {
    if(!wrapRef.current || filtered.length===0) return;
    const daysMs = 86400000;
    const min = Math.min(...filtered.map(t=> +t.startDate));
    const max = Math.max(...filtered.map(t=> +t.endDate));
    const totalDays = Math.max(1, Math.ceil((max - min)/daysMs) + 18); // margen
    // Fórmula de ProGantt: width ≈ days * (20*zoom) + leftCol(280) + 40
    const containerW = wrapRef.current.clientWidth - 8; // pequeño padding
    const pxBasePerDay = 20;
    const leftCol = 280 + 40; // parte fija
    const usable = Math.max(200, containerW - leftCol);
    const z = Math.min(2.5, Math.max(0.4, usable / (pxBasePerDay * totalDays)));
    setSt(s=> ({...s, zoom: Number(z.toFixed(2)) }));
  }, [filtered]);

  // Ajuste inicial al montar / cuando cambian tasks filtradas significativamente
  React.useEffect(()=> { fitZoom(); }, [fitZoom]);

  if(!st.rows.length) return <div style={{fontSize:12,color:'#6b7280'}}>No orders</div>;
  return (
    <div ref={wrapRef} className="wo-gantt-wrap" style={{display:'flex',flexDirection:'column',gap:8}}>
      <div className="wo-gantt-toolbar" style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}>
        <input className="dp-input" placeholder="Search…" value={st.search} onChange={e=> setSt(s=> ({...s, search:e.target.value}))} />
        <select className="dp-input" value={st.client} onChange={e=> setSt(s=> ({...s, client: e.target.value}))}>
          {clients.map(c=> <option key={c}>{c}</option>)}
        </select>
        <div className="segmented" style={{display:'flex',gap:4}}>
          {['status','client'].map(m=> <button key={m} className={m===st.colorMode ? 'on':''} onClick={()=> setSt(s=> ({...s, colorMode:m}))}>Color: {m}</button>)}
        </div>
        <div className="segmented" style={{display:'flex',gap:4,flexWrap:'wrap'}}>
          <button
            className={st.statuses.length === allStatuses.length ? 'on':''}
            onClick={()=> setSt(s=> ({...s, statuses: allStatuses}))}
          >All</button>
          {allStatuses.map(sname=> <button key={sname} className={st.statuses.includes(sname)?'on':''} onClick={()=> setSt(s=> ({...s, statuses: s.statuses.includes(sname)? s.statuses.filter(x=>x!==sname): [...s.statuses, sname]}))}>{sname}</button>)}
        </div>
        <div style={{marginLeft:'auto',display:'flex',alignItems:'center',gap:6}}>
          <label style={{fontSize:11,color:'#6b7280'}}>Zoom</label>
          <input type="range" min={0.7} max={2.5} step={0.1} value={st.zoom} onChange={e=> setSt(s=> ({...s, zoom: Number(e.target.value)}))} />
          <button className="dp-btn dp-btn--sm" onClick={fitZoom}>Fit</button>
        </div>
      </div>

      {filtered.length === 0 && (
        <div style={{fontSize:12,color:'#6b7280'}}>No tasks con filtros actuales.</div>
      )}
      <ProGantt
        tasks={filtered}
        colorMode={st.colorMode}
        zoom={st.zoom}
        onClickTask={(t)=> openModal(t)}
        onChangeTask={async (t)=> {
          try { await api.updOrder(t.id, { startDate: t.startDate, dueDate: t.endDate, progress: t.progress }); } catch{}
        }}
      />
  {/* hint removed per request */}

      {st.modal.open && (
        <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,.55)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1100}} onClick={()=> setSt(s=> ({...s, modal:{ open:false, loading:false, html:'', title:'' }}))}>
          <div style={{background:'#fff', width:'min(1100px,95vw)', maxHeight:'90vh', overflow:'auto', borderRadius:14, display:'flex', flexDirection:'column'}} onClick={e=>e.stopPropagation()}>
            <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', padding:'12px 18px', borderBottom:'1px solid #e5e7eb'}}>
              <h3 style={{margin:0, fontSize:18}}>{st.modal.title}</h3>
              <div style={{display:'flex', gap:6}}>
                <button className="dp-btn dp-btn--sm" disabled={st.modal.loading} onClick={()=>{
                  if(!st.modal.html) return; const w=window.open('', '_blank'); if(w){ w.document.write(st.modal.html); w.document.close(); w.focus(); setTimeout(()=>{ try{w.print();}catch{} },300); }
                }}>Print</button>
                <button className="dp-btn dp-btn--sm" disabled={st.modal.loading} onClick={()=>{
                  if(!st.modal.html) return; const blob=new Blob([st.modal.html],{type:'text/html'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=(st.modal.title||'workorder')+'.html'; a.click(); setTimeout(()=>{URL.revokeObjectURL(url);},200);
                }}>Download</button>
                <button className="dp-btn dp-btn--sm" onClick={()=> setSt(s=> ({...s, modal:{ open:false, loading:false, html:'', title:'' }}))}>Close</button>
              </div>
            </div>
            <div style={{flex:1}}>
              {st.modal.loading && <div style={{padding:24}}>Loading…</div>}
              {!st.modal.loading && st.modal.html && <iframe title="wo-html" style={{border:0,width:'100%',height:'80vh'}} srcDoc={st.modal.html} />}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  function openModal(row){
    setSt(s=> ({...s, modal:{ open:true, loading:true, html:'', title: row.number || row.id }}));
    const base = (import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api');
    const path = row.type === 'Pick Up' ? `/orders/${row.id}/pickup/html` : `/orders/${row.id}/work/html`;
    fetch(base + path).then(r=> r.text()).then(html=> {
      setSt(s=> ({...s, modal:{ ...s.modal, loading:false, html }}));
    }).catch(e=> {
      setSt(s=> ({...s, modal:{ ...s.modal, loading:false, html:`<div style='padding:16px;color:#b91c1c'>Error: ${e.message}</div>` }}));
    });
  }
}
