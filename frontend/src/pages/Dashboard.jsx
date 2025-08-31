import React, { useEffect, useState } from "react";
import WorkOrdersGantt from "./WorkOrdersGantt";
import { api } from "../api";
import SimpleChart from "../components/SimpleChart";
import "./dashboard.css";

// Utility to format numbers with commas
function number(n) { return new Intl.NumberFormat().format(n || 0); }

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [settings, setSettings] = useState(null);
  useEffect(() => {
    let mounted = true;
    (async () => {
      setErr(""); setLoading(true);
      try {
        const [dash, st] = await Promise.all([api.dashboard(), api.getSettings?.()]);
        if(!mounted) return; setData(dash); setSettings(st);
      } catch(e){ if(!mounted) return; setErr(e.message||'Load failed'); }
      finally { if(mounted) setLoading(false); }
    })();
    return ()=> { mounted=false; };
  }, []);
  if (loading) return <div className="card">Loading…</div>;
  if (err) return <div className="card">Error: {err}</div>;
  const counts = data?.counts || {}; const totals = data?.totals || {}; const balances = data?.balances || {};
  const net = (totals.sales||0) - (totals.purchases||0);
  const monthly = data?.monthly || {}; const funnel = data?.funnel || {}; const estimateStatus = data?.estimateStatus || {};
  const topClients = data?.topClients || []; const topItems = data?.topItems || [];
  const ordersAging = data?.ordersAging || []; const recent = data?.recent || [];
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
      <section className="card" style={{display:'flex',flexDirection:'column',gap:12}}>
        <div className="row between" style={{ alignItems:'baseline' }}>
          <h2 style={{margin:0}}>Dashboard</h2>
          <div style={{fontSize:12,color:'#6B7280'}}>Updated {new Date().toLocaleTimeString()}</div>
        </div>
        <div style={{display:'grid',gap:12,gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))'}}>
          <StatCard title="Clients" value={number(counts.clients)} />
          <StatCard title="Estimates" value={number(counts.estimates)} />
          <StatCard title="Orders" value={number(counts.orders)} />
          <StatCard title="Invoices" value={number(counts.invoices)} />
          <StatCard title="Purchases" value={number(counts.purchases)} />
          <StatCard title="Outstanding" value={`$${(balances.outstanding||0).toFixed(2)}`} />
          <StatCard title="Net" value={`$${net.toFixed(2)}`} />
        </div>
      </section>

      <section style={{display:'grid', gap:16, gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)', alignItems:'stretch'}}>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Revenue (6 mo)</Header>
          <SimpleChart data={monthly.revenue||[]} height={160} type='line' />
        </div>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Purchases (6 mo)</Header>
          <SimpleChart data={monthly.purchases||[]} height={160} type='bar' />
        </div>
      </section>

      <section style={{display:'grid', gap:16, gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))'}}>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Funnel</Header>
          <Funnel data={funnel} />
        </div>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Estimate Status</Header>
          <StatusList data={estimateStatus} />
        </div>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Top Clients</Header>
          <MiniList rows={topClients} getLabel={r=>r.name} getValue={r=> `$${r.total.toFixed(0)}`} />
        </div>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Top Items</Header>
          <MiniList rows={topItems} getLabel={r=>r.description} getValue={r=> `$${r.total.toFixed(0)}`} />
        </div>
      </section>

      <section style={{display:'grid', gap:16, gridTemplateColumns:'2fr 1fr'}}>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Open Orders Aging</Header>
          <div style={{maxHeight:220, overflowY:'auto'}}>
            <table className="table" style={{fontSize:12}}>
              <thead><tr><th>#</th><th>Client</th><th>Days</th><th>Due</th></tr></thead>
              <tbody>
                {ordersAging.length? ordersAging.map(o => (
                  <tr key={o.id} style={o.overdue?{background:'#FEF2F2'}:null}>
                    <td>{o.number}</td>
                    <td>{o.client}</td>
                    <td>{o.daysOpen}</td>
                    <td style={{color:o.overdue?'#DC2626':undefined}}>{o.dueDate}</td>
                  </tr>
                )): <tr><td colSpan={4} style={{color:'#6B7280'}}>No open orders</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Recent Activity</Header>
          <div style={{maxHeight:220, overflowY:'auto'}}>
            <ul style={{listStyle:'none',margin:0,padding:0,fontSize:12,display:'flex',flexDirection:'column',gap:4}}>
              {recent.map((r,i)=> <li key={i} style={{display:'flex',justifyContent:'space-between',gap:8}}>
                <span style={{textTransform:'capitalize'}}>{r.type}</span>
                <span style={{flex:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{r.number||r.id}</span>
                <time style={{color:'#6B7280'}}>{(r.date||'').slice(0,10)}</time>
              </li>)}
              {!recent.length && <li style={{color:'#6B7280'}}>No activity</li>}
            </ul>
          </div>
        </div>
      </section>

      <section className="card" style={{display:'flex',flexDirection:'column',gap:12}}>
        <Header small>Work Orders Timeline</Header>
        {/* Pasamos tasks convirtiendo fechas string -> Date para el Gantt */}
        <WorkOrdersGantt tasks={(data?.tasks||[]).map(t=>({
          ...t,
          startDate: t.startDate ? new Date(t.startDate) : new Date(),
          endDate: t.endDate ? new Date(t.endDate) : new Date(Date.now()+7*86400000),
        }))} />
      </section>
    </div>
  );
}

function StatCard({ title, value }) { return (
  <div className="stat-card" style={{border:'1px solid #E5E7EB',borderRadius:10,padding:12,background:'#fff',display:'flex',flexDirection:'column',gap:4}}>
    <div style={{fontSize:11,textTransform:'uppercase',letterSpacing:'.05em',color:'#6B7280'}}>{title}</div>
    <div style={{fontSize:22,fontWeight:600}}>{value}</div>
  </div>
); }

function Header({ children, small }) { return <h3 style={{margin:0,fontSize: small?14:18, letterSpacing:'.04em', textTransform:'uppercase', color:'#111827'}}>{children}</h3>; }

function Funnel({ data }) {
  const steps = [
    { key:'estimates', label:'Estimates' },
    { key:'approved', label:'Approved' },
    { key:'orders', label:'Orders' },
    { key:'invoices', label:'Invoices' },
    { key:'paid', label:'Paid' },
  ];
  const max = Math.max(...steps.map(s=> data[s.key]||0),1);
  return (
    <div style={{display:'flex',flexDirection:'column',gap:6}}>
      {steps.map(s=>{
        const v = data[s.key]||0; const pct = (v/max)*100;
        return <div key={s.key} style={{display:'flex',flexDirection:'column',gap:2}}>
          <div style={{display:'flex',justifyContent:'space-between',fontSize:11}}><span>{s.label}</span><span>{v}</span></div>
          <div style={{height:6, background:'#F3F4F6', borderRadius:4, overflow:'hidden'}}>
            <div style={{width:`${pct}%`, background:'#B2956D', height:'100%'}} />
          </div>
        </div>;
      })}
    </div>
  );
}

function StatusList({ data }) {
  const entries = Object.entries(data).sort((a,b)=> b[1]-a[1]);
  const total = entries.reduce((s,[,v])=> s+v,0)||1;
  return (
    <div style={{display:'flex',flexDirection:'column',gap:6}}>
      {entries.map(([k,v])=> {
        const pct = (v/total)*100;
        return <div key={k} style={{display:'flex',flexDirection:'column',gap:2}}>
          <div style={{display:'flex',justifyContent:'space-between',fontSize:11}}><span>{k}</span><span>{v}</span></div>
          <div style={{height:6, background:'#F3F4F6', borderRadius:4, overflow:'hidden'}}>
            <div style={{width:`${pct}%`, background:'#374151', height:'100%'}} />
          </div>
        </div>;
      })}
      {!entries.length && <div style={{fontSize:12,color:'#6B7280'}}>No data</div>}
    </div>
  );
}

function MiniList({ rows, getLabel, getValue }) {
  if(!rows.length) return <div style={{fontSize:12,color:'#6B7280'}}>No data</div>;
  return (
    <ul style={{listStyle:'none',margin:0,padding:0,display:'flex',flexDirection:'column',gap:4,fontSize:12}}>
      {rows.map((r,i)=> <li key={i} style={{display:'flex',justifyContent:'space-between',gap:8}}>
        <span style={{flex:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{getLabel(r)}</span>
        <span style={{color:'#111827',fontWeight:500}}>{getValue(r)}</span>
      </li>)}
    </ul>
  );
}
