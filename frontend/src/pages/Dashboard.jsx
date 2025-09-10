import React, { useEffect, useState } from "react";
import { formatDate } from '../util/formatDate';
import { useLocation } from 'react-router-dom';
import WorkOrdersTimelinePro from "../components/WorkOrdersTimelinePro";
import { api } from "../api";
import SimpleChart from "../components/SimpleChart"; // se mantiene para Revenue line
import { FunnelChart, EstimateStatusChart, PurchasesBarMini, RevenueBarMini } from "../components/FunnelStatusCharts";
import "./dashboard.css";

// Utility to format numbers with commas
function number(n) { return new Intl.NumberFormat().format(n || 0); }

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [settings, setSettings] = useState(null);
  const location = useLocation();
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
  }, [location.key]);
  if (loading) return <div className="card">Loading…</div>;
  if (err) return <div className="card">Error: {err}</div>;
  const counts = data?.counts || {}; const totals = data?.totals || {}; const balances = data?.balances || {};
  const net = (totals.sales||0) - (totals.purchases||0);
  const monthly = data?.monthly || {}; const funnel = data?.funnel || {}; const estimateStatus = data?.estimateStatus || {};
  const topClients = data?.topClients || []; const topItems = data?.topItems || [];
  const ordersAging = data?.ordersAging || []; const recent = data?.recent || [];
  // Keys para forzar re-mount tras navegación y asegurar pintura de barras
  const funnelKey = Object.values(funnel).join('-');
  const statusKey = Object.entries(estimateStatus).map(([k,v])=>k+':'+v).join('|');
  return (
  <div className="dashboard-page" style={{ display:'flex', flexDirection:'column', gap:16 }}>
  <section className="card" style={{display:'flex',flexDirection:'column',gap:12}}>
        <div className="row between" style={{ alignItems:'baseline' }}>
          <h2 style={{margin:0, color:'var(--app-text)'}}>Dashboard</h2>
          <div style={{fontSize:12,color:'var(--app-text-muted)'}}>Updated {new Date().toLocaleTimeString()}</div>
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
          <RevenueBarMini data={monthly.revenue||[]} />
        </div>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Purchases (6 mo)</Header>
          <PurchasesBarMini data={monthly.purchases||[]} />
        </div>
      </section>

      <section style={{display:'grid', gap:16, gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))'}}>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Funnel</Header>
          <FunnelChart key={funnelKey} data={funnel} />
        </div>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Estimate Status</Header>
          <EstimateStatusChart key={statusKey} data={estimateStatus} />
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
                  <tr key={o.id} style={o.overdue?{background:'#FEF2F2'}:undefined}>
                    <td>{o.number}</td>
                    <td>{o.client}</td>
                    <td>{o.daysOpen}</td>
                    <td style={{color:o.overdue?'#DC2626':undefined}}>{o.dueDate}</td>
                  </tr>
                )): <tr><td colSpan={4} style={{color:'var(--app-text-muted)'}}>No open orders</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card" style={{display:'flex',flexDirection:'column',gap:8}}>
          <Header small>Recent Activity</Header>
          <div style={{maxHeight:220, overflowY:'auto'}}>
            <ul style={{listStyle:'none',margin:0,padding:0,fontSize:12,display:'flex',flexDirection:'column',gap:4}}>
              {recent.map((r,i)=> <li key={i} style={{display:'flex',justifyContent:'space-between',gap:8}}>
                <span style={{textTransform:'capitalize', color:'var(--app-text)'}}>{r.type}</span>
                <span style={{flex:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap', color:'var(--app-text)'}}>{r.number||r.id}</span>
                <time style={{color:'var(--app-text-muted)'}}>{formatDate(r.date)}</time>
              </li>)}
              {!recent.length && <li style={{color:'var(--app-text-muted)'}}>No activity</li>}
            </ul>
          </div>
        </div>
      </section>

      <section className="card" style={{display:'flex',flexDirection:'column',gap:12}}>
        <Header small>Work Orders Timeline (Pro)</Header>
        <WorkOrdersTimelinePro
          key={(data?.tasks||[]).map(t=>t.id).join('-')}
          tasks={(data?.tasks||[]).map(t=> ({
            ...t,
            startDate: t.startDate ? new Date(t.startDate) : new Date(),
            endDate: t.endDate ? new Date(t.endDate) : new Date(Date.now()+7*86400000),
          }))}
        />
      </section>
    </div>
  );
}

function StatCard({ title, value }) { return (
  <div className="stat-card">
    <div className="stat-title">{title}</div>
    <div className="stat-value">{value}</div>
  </div>
); }

function Header({ children, small }) { return <h3 className={"section-title" + (small?" small":"")} style={{margin:0}}>{children}</h3>; }


function MiniList({ rows, getLabel, getValue }) {
  if(!rows.length) return <div style={{fontSize:12,color:'var(--app-text-muted)'}}>No data</div>;
  return (
    <ul style={{listStyle:'none',margin:0,padding:0,display:'flex',flexDirection:'column',gap:4,fontSize:12}}>
      {rows.map((r,i)=> <li key={i} style={{display:'flex',justifyContent:'space-between',gap:8,color:'var(--app-text)'}}>
        <span style={{flex:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{getLabel(r)}</span>
        <span style={{color:'var(--app-text)',fontWeight:500}}>{getValue(r)}</span>
      </li>)}
    </ul>
  );
}

