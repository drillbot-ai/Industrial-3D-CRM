import React, { useEffect, useMemo, useState } from "react";
import { formatDate } from '../util/formatDate';
import { api } from "../api";
import {
  ResponsiveContainer,
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell,
  CartesianGrid
} from 'recharts';

/**
 * Accounting page
 *
 * Displays aggregate financial metrics computed on the backend as well
 * as raw lists of purchases and invoices.  The monthly breakdown
 * provided by the `/api/accounting` endpoint is rendered in a simple
 * table for clarity.  Totals are formatted with two decimal places.
 */
export default function Accounting() {
  const [summary, setSummary] = useState(null);
  const [purchases, setPurchases] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [year, setYear] = useState('');

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        setLoading(true);
        const [acct, purch, inv] = await Promise.all([
          api.accounting(),
          api.purchases(),
          api.invoices(),
        ]);
        if (!mounted) return;
        setSummary(acct || null);
        setPurchases(purch || []);
        setInvoices(inv || []);
        // Default year = latest year present in byMonth keys or current year
        const months = Object.keys((acct||{}).byMonth||{});
        if (months.length) {
          const latest = months.sort().slice(-1)[0];
          const ly = latest.split('-')[0];
          setYear(ly);
        } else {
          setYear(String(new Date().getFullYear()));
        }
      } catch (e) {
        if (!mounted) return;
        setError(e?.message || "Error loading accounting data");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const fmt = (n) => {
    const x = Number(n || 0);
    return x.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Derived metrics & data transformations
  const yearMonths = useMemo(()=>{
    if(!summary?.byMonth) return [];
    return Object.entries(summary.byMonth)
      .filter(([k])=> !year || k.startsWith(year+"-"))
      .sort(([a],[b])=> a.localeCompare(b));
  }, [summary, year]);

  const monthlyData = useMemo(()=> yearMonths.map(([month, v])=>({
    month: month.slice(5), // MM
    label: month,
    sales: +(v.sales||0).toFixed(2),
    purchases: +(v.purchases||0).toFixed(2),
    net: +((v.sales||0)-(v.purchases||0)).toFixed(2)
  })), [yearMonths]);

  const cumulativeData = useMemo(()=>{
    let running = 0;
    return monthlyData.map(d=>{ running += d.net; return { ...d, cumulative: +running.toFixed(2)}; });
  }, [monthlyData]);

  // Accounts Receivable: invoices total - payments
  const invoicesInYear = useMemo(()=> invoices.filter(inv=> !year || String(inv.date).startsWith(year)), [invoices, year]);

  const computeInvoiceAmount = (inv) => {
    const items = inv.items || [];
    const subtotal = items.reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.price)||0), 0);
    const discount = inv.discount ? (inv.discount.type === 'percent' ? subtotal * ((Number(inv.discount.value)||0)/100) : Number(inv.discount.value)||0) : 0;
    const shipping = Number(inv.shipping)||0;
    const base = Math.max(subtotal - discount + shipping,0);
    const tax = inv.applyTaxes ? base * (Number(inv.taxRate)||0) : 0;
    return base + tax;
  };
  const arMetrics = useMemo(()=> {
    let total=0, paid=0, outstanding=0;
    const perInvoice = invoicesInYear.map(inv=>{
      const raw = Number(inv.total)||0;
      const t = raw>0 ? raw : computeInvoiceAmount(inv);
      const p = (inv.payments||[]).reduce((s,x)=> s + (Number(x.amount)||0), 0);
      total += t; paid += p; outstanding += Math.max(t-p,0);
      return { id: inv.id, number: inv.number||inv.id, total:t, paid:p, outstanding:Math.max(t-p,0), date:inv.date, client:inv.clientName||inv.clientId };
    });
    const avg = perInvoice.length ? total/perInvoice.length : 0;
    // Top client by revenue
    const revenueByClient = {};
    perInvoice.forEach(i=> { revenueByClient[i.client] = (revenueByClient[i.client]||0)+ i.total; });
    const topClient = Object.entries(revenueByClient).sort((a,b)=> b[1]-a[1])[0] || null;
    return { total, paid, outstanding, avgInvoice: avg, count: perInvoice.length, topClient, perInvoice, revenueByClient };
  }, [invoicesInYear]);

  const revenuePieData = useMemo(()=> {
    const entries = Object.entries(arMetrics.revenueByClient||{}).sort((a,b)=> b[1]-a[1]);
    const top5 = entries.slice(0,5);
    const others = entries.slice(5).reduce((s, [,v])=> s+v, 0);
    const data = top5.map(([name,val])=> ({ name: name || '—', value: +val.toFixed(2) }));
    if (others>0) data.push({ name: 'Others', value: +others.toFixed(2) });
    return data;
  }, [arMetrics]);

  const yearsAvailable = useMemo(()=> {
    if(!summary?.byMonth) return [];
    const set = new Set(Object.keys(summary.byMonth).map(k=>k.slice(0,4)));
    return Array.from(set).sort();
  }, [summary]);

  const COLORS = ['#2563eb','#16a34a','#f59e0b','#dc2626','#7c3aed','#0891b2','#db2777'];

  function kfmt(n){
    const x = Number(n||0);
    if (Math.abs(x) >= 1000000) return (x/1000000).toFixed(1)+'M';
    if (Math.abs(x) >= 1000) return (x/1000).toFixed(1)+'K';
    return x.toFixed(0);
  }

  // Sales YTD: prefer monthlyData aggregate; if zero but invoices exist, fallback to invoice totals
  const salesYTD = useMemo(()=> {
    const sum = monthlyData.reduce((s,d)=>s+d.sales,0);
    if (sum > 0) return sum;
    return invoicesInYear.reduce((s,inv)=> s + ((Number(inv.total)||0) || computeInvoiceAmount(inv)), 0);
  }, [monthlyData, invoicesInYear]);

  // Tax metrics (frontend computation for display)
  const taxMetrics = useMemo(()=> {
    let taxable=0, taxCollected=0, nonTaxable=0, discounts=0, shipping=0;
    invoicesInYear.forEach(inv => {
      const items = inv.items || [];
      const subtotal = items.reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.price)||0), 0);
      const discount = inv.discount ? (inv.discount.type==='percent' ? subtotal * ((Number(inv.discount.value)||0)/100) : Number(inv.discount.value)||0) : 0;
      const ship = Number(inv.shipping)||0;
      const base = Math.max(subtotal - discount + ship, 0);
      const tax = inv.applyTaxes ? base * (Number(inv.taxRate)||0) : 0;
      const total = base + tax;
      if (inv.applyTaxes) { taxable += base; taxCollected += tax; } else { nonTaxable += total; }
      discounts += discount; shipping += ship;
    });
    return { taxable, taxCollected, nonTaxable, discounts, shipping };
  }, [invoicesInYear]);

  // Purchases by category (for selected year)
  const purchasesInYear = useMemo(()=> purchases.filter(p=> !year || String(p.date||'').startsWith(year)), [purchases, year]);
  const purchaseCategorySummary = useMemo(()=> {
    const agg = {};
    purchasesInYear.forEach(p=>{
      const cat = (p.category||'other').toLowerCase();
      agg[cat] = (agg[cat]||0) + (Number(p.total)||0);
    });
    const order = ['parts','services','tools','equipment','shipping','taxes','other'];
    const rows = [];
    order.forEach(c=> { if(agg[c]) rows.push({ category:c, total: agg[c] }); });
    Object.keys(agg).sort().forEach(c=> { if(!order.includes(c)) rows.push({ category:c, total: agg[c] }); });
    const total = rows.reduce((s,r)=> s + r.total, 0);
    return { rows, total };
  }, [purchasesInYear]);

  async function exportTaxCsv(){
    try {
      const base = import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api';
      const url = `${base}/accounting/tax-export?year=${encodeURIComponent(year)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `tax-report-${year}.csv`;
      document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 100);
    } catch(e){
      alert(e.message);
    }
  }

  return (
    <div className="page" style={{display:'flex',flexDirection:'column',gap:20}}>
      <div className="row between" style={{alignItems:'center'}}>
        <h2 style={{margin:0}}>Accounting</h2>
        <div className="row" style={{gap:8}}>
          {yearsAvailable.length>0 && (
            <select className="input" value={year} onChange={e=>setYear(e.target.value)} style={{minWidth:120}}>
              {yearsAvailable.map(y=> <option key={y} value={y}>{y}</option>)}
            </select>
          )}
        </div>
      </div>
      {loading && <div className="card">Loading…</div>}
      {error && <div className="card" style={{color:'#b91c1c'}}>{error}</div>}
      {summary && !loading && (
        <>
          {/* KPI CARDS */}
          <div style={{display:'grid',gap:16,gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))'}}>
            <div className="card" style={{padding:'12px 14px'}}>
              <div style={{fontSize:12,color:'#6b7280'}}>Sales YTD</div>
              <div style={{fontSize:26,fontWeight:600}}>${fmt(salesYTD)}</div>
            </div>
            <div className="card" style={{padding:'12px 14px'}}>
              <div style={{fontSize:12,color:'#6b7280'}}>Purchases YTD</div>
              <div style={{fontSize:26,fontWeight:600}}>${fmt(monthlyData.reduce((s,d)=>s+d.purchases,0))}</div>
            </div>
            <div className="card" style={{padding:'12px 14px'}}>
              <div style={{fontSize:12,color:'#6b7280'}}>Net Income YTD</div>
              <div style={{fontSize:26,fontWeight:600}}>${fmt(monthlyData.reduce((s,d)=>s+d.net,0))}</div>
            </div>
            <div className="card" style={{padding:'12px 14px'}}>
              <div style={{fontSize:12,color:'#6b7280'}}>AR Outstanding</div>
              <div style={{fontSize:26,fontWeight:600}}>${fmt(arMetrics.outstanding)}</div>
            </div>
            <div className="card" style={{padding:'12px 14px'}}>
              <div style={{fontSize:12,color:'#6b7280'}}>Avg Invoice</div>
              <div style={{fontSize:26,fontWeight:600}}>${fmt(arMetrics.avgInvoice)}</div>
            </div>
            <div className="card" style={{padding:'12px 14px'}}>
              <div style={{fontSize:12,color:'#6b7280'}}>Paid %</div>
              <div style={{fontSize:26,fontWeight:600}}>{(arMetrics.total? ( (arMetrics.paid/arMetrics.total)*100).toFixed(1):0)}%</div>
            </div>
            {arMetrics.topClient && (
              <div className="card" style={{padding:'12px 14px'}}>
                <div style={{fontSize:12,color:'#6b7280'}}>Top Client</div>
                <div style={{fontSize:15,fontWeight:600}}>{arMetrics.topClient[0]||'—'}</div>
                <div style={{fontSize:12,color:'#6b7280'}}>${fmt(arMetrics.topClient[1])}</div>
              </div>
            )}
            <div className="card" style={{padding:'12px 14px'}}>
              <div style={{fontSize:12,color:'#6b7280'}}>Taxable Sales</div>
              <div style={{fontSize:20,fontWeight:600}}>${fmt(taxMetrics.taxable)}</div>
              <div style={{fontSize:11,color:'#6b7280'}}>Tax Collected: ${fmt(taxMetrics.taxCollected)}</div>
            </div>
          </div>

          {/* TAX REPORT CARD */}
          <div className="card" style={{padding:16}}>
            <div className="row between" style={{marginBottom:12, flexWrap:'wrap', gap:8}}>
              <div style={{display:'flex',flexDirection:'column'}}>
                <strong>Tax Report ({year})</strong>
                <div style={{fontSize:12,color:'#6b7280'}}>Summary of taxable vs non-taxable sales</div>
              </div>
              <div className="row" style={{gap:8}}>
                <button className="btn" onClick={exportTaxCsv}>Export CSV</button>
              </div>
            </div>
            <div style={{display:'flex',flexWrap:'wrap',gap:24}}>
              <div style={{minWidth:160}}>
                <div style={{fontSize:12,color:'#6b7280'}}>Taxable Sales</div>
                <div style={{fontWeight:600}}>${fmt(taxMetrics.taxable)}</div>
              </div>
              <div style={{minWidth:160}}>
                <div style={{fontSize:12,color:'#6b7280'}}>Non‑Taxable Sales</div>
                <div style={{fontWeight:600}}>${fmt(taxMetrics.nonTaxable)}</div>
              </div>
              <div style={{minWidth:160}}>
                <div style={{fontSize:12,color:'#6b7280'}}>Tax Collected</div>
                <div style={{fontWeight:600}}>${fmt(taxMetrics.taxCollected)}</div>
              </div>
              <div style={{minWidth:160}}>
                <div style={{fontSize:12,color:'#6b7280'}}>Discounts</div>
                <div style={{fontWeight:600}}>${fmt(taxMetrics.discounts)}</div>
              </div>
              <div style={{minWidth:160}}>
                <div style={{fontSize:12,color:'#6b7280'}}>Shipping</div>
                <div style={{fontWeight:600}}>${fmt(taxMetrics.shipping)}</div>
              </div>
            </div>
            {purchaseCategorySummary.rows.length > 0 && (
              <div style={{marginTop:20}}>
                <div style={{fontWeight:600, marginBottom:6}}>Purchases by Category</div>
                <div style={{display:'flex', flexWrap:'wrap', gap:24}}>
                  {purchaseCategorySummary.rows.map(r=> (
                    <div key={r.category} style={{minWidth:140}}>
                      <div style={{fontSize:12,color:'#6b7280', textTransform:'capitalize'}}>{r.category}</div>
                      <div style={{fontWeight:600}}>${fmt(r.total)}</div>
                    </div>
                  ))}
                  <div style={{minWidth:140}}>
                    <div style={{fontSize:12,color:'#6b7280'}}>Purchases Total</div>
                    <div style={{fontWeight:600}}>${fmt(purchaseCategorySummary.total)}</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* CHARTS ROW 1 */}
          <div style={{display:'grid',gap:16,gridTemplateColumns:'repeat(auto-fit,minmax(380px,1fr))'}}>
            <div className="card" style={{padding:16,display:'flex',flexDirection:'column'}}>
              <div style={{fontWeight:600,marginBottom:8}}>Sales vs Purchases</div>
              <div style={{flex:1,minHeight:260}}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" />
                    <YAxis tickFormatter={kfmt} />
                    <Tooltip formatter={(v)=>'$'+fmt(v)} labelFormatter={(l)=>`${year}-${l}`} />
                    <Legend />
                    <Bar dataKey="sales" name="Sales" fill="#2563eb" radius={[4,4,0,0]} />
                    <Bar dataKey="purchases" name="Purchases" fill="#f59e0b" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card" style={{padding:16,display:'flex',flexDirection:'column'}}>
              <div style={{fontWeight:600,marginBottom:8}}>Cumulative Net</div>
              <div style={{flex:1,minHeight:260}}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={cumulativeData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" />
                    <YAxis tickFormatter={kfmt} />
                    <Tooltip formatter={(v)=>'$'+fmt(v)} labelFormatter={(l)=>`${year}-${l}`} />
                    <Line type="monotone" dataKey="cumulative" stroke="#16a34a" strokeWidth={2} dot={{r:3}} />
                    <Line type="monotone" dataKey="net" stroke="#dc2626" strokeWidth={1} dot={false} name="Net (monthly)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card" style={{padding:16,display:'flex',flexDirection:'column'}}>
              <div style={{fontWeight:600,marginBottom:8}}>Revenue by Client</div>
              <div style={{flex:1,minHeight:260}}>
                {revenuePieData.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip formatter={(v)=>'$'+fmt(v)} />
                      <Legend />
                      <Pie data={revenuePieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} paddingAngle={2}>
                        {revenuePieData.map((e,i)=>(<Cell key={e.name} fill={COLORS[i % COLORS.length]} />))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                ) : <div style={{color:'#6b7280'}}>No data</div>}
              </div>
            </div>
          </div>

          {/* TABLES */}
          <div style={{display:'grid',gap:16,gridTemplateColumns:'repeat(auto-fit,minmax(420px,1fr))'}}>
            <div className="card" style={{padding:16}}>
              <div className="row between" style={{marginBottom:8}}>
                <h3 style={{margin:0,fontSize:16}}>Recent Invoices</h3>
                <div style={{fontSize:12,color:'#6b7280'}}>Last 7</div>
              </div>
              <table className="table" style={{margin:0}}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Date</th>
                    <th>Client</th>
                    <th style={{textAlign:'right'}}>Paid</th>
                    <th style={{textAlign:'right'}}>Outst.</th>
                  </tr>
                </thead>
                <tbody>
                  {arMetrics.perInvoice.slice(-7).reverse().map(inv => (
                    <tr key={inv.id}>
                      <td>{inv.number}</td>
                      <td>{inv.date}</td>
                      <td>{inv.client}</td>
                      <td style={{textAlign:'right'}}>${fmt(inv.paid)}</td>
                      <td style={{textAlign:'right',color:inv.outstanding? '#dc2626':'#16a34a'}}>${fmt(inv.outstanding)}</td>
                    </tr>
                  ))}
                  {!arMetrics.perInvoice.length && <tr><td colSpan={5} style={{textAlign:'center',padding:12}}>No invoices</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="card" style={{padding:16}}>
              <div className="row between" style={{marginBottom:8}}>
                <h3 style={{margin:0,fontSize:16}}>Recent Purchases</h3>
                <div style={{fontSize:12,color:'#6b7280'}}>Last 7</div>
              </div>
              <table className="table" style={{margin:0}}>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Date</th>
                    <th>Vendor</th>
                    <th style={{textAlign:'right'}}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.slice(-7).reverse().map(p=> (
                    <tr key={p.id}>
                      <td>{p.id}</td>
                      <td>{formatDate(p.date)}</td>
                      <td>{p.vendor||'—'}</td>
                      <td style={{textAlign:'right'}}>${fmt(p.total)}</td>
                    </tr>
                  ))}
                  {!purchases.length && <tr><td colSpan={4} style={{textAlign:'center',padding:12}}>No purchases</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}