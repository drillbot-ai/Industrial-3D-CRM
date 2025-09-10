import React, { useEffect, useMemo, useState } from "react";
import { formatDate } from '../util/formatDate';
import { useParams, useNavigate } from "react-router-dom";
import "../dashboardpro.css";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  RadialBarChart,
  RadialBar,
} from "recharts";

// ---- API (ajusta a tu cliente real) ----
import api from "../api"; // Debe exponer: clients(), estimatesByClient(id), invoicesByClient(id), ordersByClient(id), workOrdersByClient(id), pickupOrdersByClient(id)

// ---- Primitivos visuales (mismos del Dashboard Pro) ----
const Card = ({ title, subtitle, action, children, className = "" }) => (
  <section className={`dp-card ${className}`}>
    <header className="dp-card__head">
      <div>
        {title && <h3 className="dp-card__title">{title}</h3>}
        {subtitle && <p className="dp-card__subtitle">{subtitle}</p>}
      </div>
      {action && <div className="dp-card__action">{action}</div>}
    </header>
    <div>{children}</div>
  </section>
);

const Stat = ({ label, value, delta, hint }) => (
  <div className="dp-stat">
    <div>
      <p className="dp-text-muted">{label}</p>
      <p className="dp-stat__value">{value}</p>
      {hint && <p className="dp-text-hint">{hint}</p>}
    </div>
    {typeof delta === "number" && (
      <span className={`dp-badge ${delta >= 0 ? "dp-badge--up" : "dp-badge--down"}`}>
        {delta >= 0 ? "+" : ""}
        {delta}%
      </span>
    )}
  </div>
);

const Badge = ({ children }) => <span className="dp-chip">{children}</span>;
const usd = (n) =>
  n ? n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }) : "$0";

// ---- Helpers ----
const parseDate = (d) => (d ? new Date(d) : null);
const monthKey = (date) =>
  date ? date.toLocaleDateString("en-US", { month: "short" }) : "—";
const daysDiff = (from, to) => Math.floor((from - to) / (1000 * 60 * 60 * 24));

export default function ClientDashboard() {
  const { id } = useParams();

  const [client, setClient] = useState(null);
  const [orders, setOrders] = useState([]);
  const [estimates, setEstimates] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [workOrders, setWorkOrders] = useState([]);
  const [pickupOrders, setPickupOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [viewAllType, setViewAllType] = useState(null); // 'estimates' | 'invoices' | 'workorders' | 'pickups'
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewType, setPreviewType] = useState(""); // Estimate | Invoice | Work Order | Pick Up
  const [previewRecord, setPreviewRecord] = useState(null); // objeto original
  const [previewLoading, setPreviewLoading] = useState(false);
  const navigate = useNavigate();

  async function openHtml(type, rec) {
    try {
      setPreviewLoading(true);
      setPreviewHtml("");
      setPreviewTitle(`${type} ${rec.number || rec.id}`);
      setPreviewType(type);
      setPreviewRecord(rec);
      let url = null;
      const base = import.meta.env?.VITE_API_BASE || "http://localhost:4000/api";
      if (type === 'Estimate') url = `${base}/estimates/${rec.id}/html`;
      else if (type === 'Invoice') url = `${base}/invoices/${rec.id}/html`;
      else if (type === 'Work Order') url = `${base}/orders/${rec.id}/work/html`;
      else if (type === 'Pick Up') url = `${base}/orders/${rec.id}/pickup/html`;
      if (!url) return;
      const res = await fetch(url);
      const html = await res.text();
      setPreviewHtml(html);
    } catch (e) {
      setPreviewHtml(`<div style='padding:16px;color:#b91c1c;font-family:monospace'>Failed to load: ${e.message}</div>`);
    } finally {
      setPreviewLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;
    async function fetchData() {
      try {
        setLoading(true);
        setErr("");
        const [clients, est, inv, ord] = await Promise.all([
          api.clients(),
          api.estimatesByClient?.(id) ?? api.estimatesByClient(id),
          api.invoicesByClient?.(id) ?? api.invoicesByClient(id),
          api.ordersByClient?.(id) ?? api.ordersByClient(id),
        ]);

        if (!alive) return;

        const clientObj = clients.find((cl) => String(cl.id) === String(id)) || null;
        setClient(clientObj);
        if(!clientObj){
          setEstimates([]); setInvoices([]); setOrders([]); setWorkOrders([]); setPickupOrders([]); return;
        }

        // Helper de coincidencia robusta (por id o por nombre si falta id)
        const matchesClient = (r)=> {
          if(!r) return false;
            if(r.clientId!=null) return String(r.clientId)===String(id);
            if(r.client?.id!=null) return String(r.client.id)===String(id);
            const targetName = (clientObj.name||'').toLowerCase();
            const cand = [r.clientName, r.client?.name, r.customerName, r.client];
            return cand.filter(Boolean).some(n=> String(n).toLowerCase()===targetName);
        };

        // Asegurar que sólo se consideren registros del cliente incluso si la API devolviera más.
        const estClient = (est||[]).filter(matchesClient);
        const invClient = (inv||[]).filter(matchesClient);
        const ordClient = (ord||[]).filter(matchesClient);

        // Enriquecer estimates (totales) sólo para el cliente
        const enrichedEst = estClient.map(e => {
          const items = Array.isArray(e.items) ? e.items : [];
          const subtotal = items.reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.price)||0),0);
          const discountVal = e.discount?.type === 'percent'
            ? subtotal * ((Number(e.discount?.value)||0)/100)
            : Number(e.discount?.value||0);
          const shipping = Number(e.shipping||0);
          const base = Math.max(subtotal - discountVal + shipping, 0);
          const taxRate = Number(e.taxRate||0);
          const tax = e.applyTaxes ? base * taxRate : 0;
          const total = base + tax;
          return { ...e, subtotal, discountVal, shipping, tax, total };
        });

        setEstimates(enrichedEst);
        setInvoices(invClient);
        setOrders(ordClient);
        setWorkOrders(ordClient.filter(o => o.type === "Work Order"));
        setPickupOrders(ordClient.filter(o => o.type === "Pick Up"));
      } catch (e) {
        setErr(e?.message || String(e));
      } finally {
        setLoading(false);
      }
    }
    fetchData();
    return () => {
      alive = false;
    };
  }, [id]);

  // ===== KPIs (solo del cliente) =====
  // Open Orders: solo los Work Orders no completados
  // Open Orders: solo los Work Orders del cliente con status 'Open'
  const openOrders = useMemo(
    () => workOrders.filter((wo) => {
      const status = (wo.status || "").toLowerCase();
      if (wo.clientId) return status === "open" && String(wo.clientId) === String(id);
      // fallback: try matching by name, but ensure both are strings
      return status === "open" && wo.clientName && client && String(wo.clientName) === String(client.name);
    }),
    [workOrders, client, id]
  );

  // Contar como "sent" los enviados, aprobados o rechazados (cualquiera fue enviado en algún momento)
  const estimatesSent = useMemo(
    () => estimates.filter((e) => {
      const st = (e.status || "").toLowerCase();
      return st === "sent" || st === "approved" || st === "rejected";
    }),
    [estimates]
  );

  // Approval Rate = Work Orders / Estimates Sent (incluye sent, approved, rejected)
  const approvalRate = useMemo(() => {
    const sent = estimatesSent.length;
    const wos = workOrders.length;
    if (!sent) return 0;
    return Math.round((wos / sent) * 100);
  }, [estimatesSent, workOrders]);

  // Mostrar todos los invoices en la tabla
  // Calcular A/R Outstanding solo con invoices enviados o pendientes
  // Mostrar invoices del cliente y calcular A/R Outstanding correctamente
  const invoicesClient = useMemo(() => {
    return invoices
      .filter(i => {
        if (i.clientId) return String(i.clientId) === String(id);
        return i.clientName && client && String(i.clientName) === String(client.name);
      })
      .map(i => {
        const items = Array.isArray(i.items) ? i.items : [];
        const subtotal = items.reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.price)||0), 0);
        const discountVal = i.discount?.type === 'percent'
          ? subtotal * ((Number(i.discount?.value)||0)/100)
          : Number(i.discount?.value||0);
        const shipping = Number(i.shipping||0);
        const base = Math.max(subtotal - discountVal + shipping, 0);
        const taxRate = Number(i.taxRate || 0);
        const tax = i.applyTaxes ? base * taxRate : 0;
        const total = base + tax;
        const payments = Array.isArray(i.payments) ? i.payments : [];
        const paymentsTotal = payments.reduce((s,p)=> s + (Number(p.amount)||0),0);
        const balance = Math.max(total - paymentsTotal, 0);
        return { ...i, subtotal, discountVal, shipping, tax, total, paymentsTotal, balance };
      });
  }, [invoices, client, id]);

  const arOutstanding = useMemo(() =>
    invoicesClient.reduce((s,i)=> {
      const st = (i.status||'').toLowerCase();
      // considerar sent, partial, overdue (y cualquier no paid con balance > 0)
      if (['paid','void','cancelled','canceled','draft'].includes(st)) return s;
      return s + (i.balance || 0);
    }, 0)
  ,[invoicesClient]);

  // ===== Revenue vs Paid (por mes) =====
  const revenueSeries = useMemo(() => {
    const map = new Map();
    const pickDate = (i) => parseDate(i?.date || i?.createdAt) || new Date();
    invoicesClient.forEach(inv => {
      const d = pickDate(inv);
      const key = monthKey(d);
      const prev = map.get(key) || { month: key, total: 0, paid: 0 };
      prev.total += Number(inv.total)||0; // facturado
      // pagos reales recibidos (cash in) = paymentsTotal
      prev.paid += Number(inv.paymentsTotal)||0;
      map.set(key, prev);
    });
    if (map.size === 0) {
      const now = new Date();
      for (let k=5;k>=0;k--) {
        const d = new Date(now.getFullYear(), now.getMonth()-k, 1);
        map.set(monthKey(d), { month: monthKey(d), total: 0, paid: 0 });
      }
    }
    return Array.from(map.values());
  }, [invoicesClient]);

  // ===== AR Aging (buckets) =====
  const arBuckets = useMemo(() => {
    const now = new Date();
    const buckets = { lt30: 0, "30_60": 0, gt60: 0 };
    invoicesClient.forEach(inv => {
      const st = (inv.status||'').toLowerCase();
      if (["paid", "void", "cancelled", "canceled", "draft"].includes(st)) return;
      const balance = Number(inv.balance)||0;
      if (balance <= 0) return;
      const invDate = parseDate(inv.dueDate || inv.date || inv.createdAt) || now;
      const age = daysDiff(now, invDate);
      if (age <= 30) buckets.lt30 += balance; else if (age <= 60) buckets['30_60'] += balance; else buckets.gt60 += balance;
    });
    return [
      { bucket: '<30', amount: buckets.lt30 },
      { bucket: '30–60', amount: buckets['30_60'] },
      { bucket: '>60', amount: buckets.gt60 },
    ];
  }, [invoicesClient]);

  if (loading) return <div className="dp-card">Cargando datos…</div>;
  if (err) return <div className="dp-card" style={{ borderColor: "#fecaca", background: "#fff1f2" }}>Error: {err}</div>;
  if (!client) return <div className="dp-card">Cliente no encontrado</div>;

  // Usar el mismo porcentaje que Approval Rate para la gráfica radial
  const capUsedPercent = approvalRate;

  return (
    <div className="dp-wrap">
      {/* Top bar */}
      <div className="dp-topbar">
        <div className="dp-topbar__inner">
          <div>
            <h1 className="dp-h1">{client.name}</h1>
            <p className="dp-text-muted">
              {client.email || "—"} {client.phone ? ` · ${client.phone}` : ""}
            </p>
          </div>
          <div className="dp-topbar__actions">
            <input type="search" className="dp-input dp-input--search" placeholder="Search in client…" />
            <button className="dp-btn">Export</button>
          </div>
        </div>
      </div>

      <main className="dp-main">
        {/* KPIs */}
        <div className="dp-grid dp-grid--4">
          <Card><Stat label="Open Orders" value={String(openOrders.length)} hint="active jobs" /></Card>
          <Card><Stat label="Estimates Sent" value={String(estimatesSent.length)} hint="lifetime" /></Card>
          <Card><Stat label="Approval Rate" value={`${approvalRate}%`} hint="of sent estimates" /></Card>
          <Card><Stat label="A/R Outstanding" value={usd(arOutstanding)} hint="aging buckets" /></Card>
        </div>

        {/* Charts */}
        <div className="dp-grid dp-grid--3">
          <Card title="Revenue vs Paid" subtitle="By month">
            <div className="dp-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueSeries}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="total" name="Total" fill="#60A5FA" />
                  <Bar dataKey="paid" name="Paid" fill="#34D399" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="A/R Aging" subtitle="Outstanding by bucket">
            <div className="dp-chart dp-chart--center">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={arBuckets}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="bucket" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="amount" name="Amount" fill="#F59E0B" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Conversion" subtitle="Sent Estimates → Work Orders">
            <div className="dp-chart dp-chart--center">
              <ResponsiveContainer width="100%" height="100%">
                <RadialBarChart
                  innerRadius="60%"
                  outerRadius="100%"
                  data={[{ name: "Used", value: capUsedPercent }]}
                  startAngle={90}
                  endAngle={-270}
                >
                  <RadialBar minAngle={15} clockWise dataKey="value" fill="#0EA5E9" />
                  <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" className="dp-radial-text">
                    {capUsedPercent}%
                  </text>
                </RadialBarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Listas / tablas */}
        <div className="dp-grid dp-grid--2">
          <Card
            title="Estimates"
            subtitle="All estimates for this client"
            action={<button className="dp-btn dp-btn--sm" onClick={()=>setViewAllType('estimates')}>View all</button>}
          >
            <div style={{maxHeight:220, overflowY:'auto'}}>
              <table className="dp-table">
                <thead>
                  <tr><th style={{width:56}}>Img</th><th>Number</th><th>Date</th><th>Status</th><th>Total</th><th style={{width:110}}>Actions</th></tr>
                </thead>
                <tbody>
                  {estimates.map((e) => {
                    const img = e.items?.[0]?.imageUrl;
                    return (
                      <tr key={e.id}>
                        <td>{img ? <img className="thumb" src={(img.startsWith('http')?img:`${(import.meta.env?.VITE_API_BASE||'http://localhost:4000/api')}${img.startsWith('/')?img:`/${img}`}`)} alt="" style={{width:40,height:40,objectFit:'cover',borderRadius:6}}/> : <div style={{width:40,height:40,background:'#f3f4f6',borderRadius:6,fontSize:10,display:'flex',alignItems:'center',justifyContent:'center'}}>No</div>}</td>
                        <td>{e.number}</td>
                        <td>{formatDate(e.date)}</td>
                        <td><Badge>{e.status}</Badge></td>
                        <td>{usd(e.total)}</td>
                        <td style={{display:'flex',gap:4,flexWrap:'wrap'}}>
                          <button className="dp-iconbtn" title="View" onClick={()=>openHtml('Estimate', e)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                          </button>
                          <button className="dp-iconbtn ghost" title="Edit" onClick={()=>navigate(`/estimates?openEstimate=${e.id}`)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card
            title="Invoices"
            subtitle="All invoices for this client"
            action={<button className="dp-btn dp-btn--sm" onClick={()=>setViewAllType('invoices')}>View all</button>}
          >
            <div style={{maxHeight:220, overflowY:'auto'}}>
              <table className="dp-table">
                <thead>
                  <tr><th style={{width:56}}>Img</th><th>Number</th><th>Date</th><th>Status</th><th>Total</th><th style={{width:110}}>Actions</th></tr>
                </thead>
                <tbody>
                  {invoicesClient.map((i) => {
                    const img = i.items?.[0]?.imageUrl || i.firstItemImage;
                    return (
                      <tr key={i.id}>
                        <td>{img ? <img className="thumb" src={(img.startsWith('http')?img:`${(import.meta.env?.VITE_API_BASE||'http://localhost:4000/api')}${img.startsWith('/')?img:`/${img}`}`)} alt="" style={{width:40,height:40,objectFit:'cover',borderRadius:6}}/> : <div style={{width:40,height:40,background:'#f3f4f6',borderRadius:6,fontSize:10,display:'flex',alignItems:'center',justifyContent:'center'}}>No</div>}</td>
                        <td>{i.number}</td>
                        <td>{formatDate(i.date)}</td>
                        <td><Badge>{i.status}</Badge></td>
                        <td>{usd(i.total)}</td>
                        <td style={{display:'flex',gap:4,flexWrap:'wrap'}}>
                          <button className="dp-iconbtn" title="View" onClick={()=>openHtml('Invoice', i)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                          </button>
                          <button className="dp-iconbtn ghost" title="Edit" onClick={()=>navigate(`/invoices?openInvoice=${i.id}`)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="dp-grid dp-grid--2">
          <Card
            title="Work Orders"
            subtitle="Production"
            action={<button className="dp-btn dp-btn--sm" onClick={()=>setViewAllType('workorders')}>View all</button>}
          >
            <div style={{maxHeight:200, overflowY:'auto'}}>
              <table className="dp-table">
                <thead>
                  <tr><th style={{width:56}}>Img</th><th>Number</th><th>Date</th><th>Status</th><th style={{width:110}}>Actions</th></tr>
                </thead>
                <tbody>
                  {workOrders.filter(w => {
                    if (w.clientId) return String(w.clientId) === String(id);
                    return w.clientName && client && String(w.clientName) === String(client.name);
                  }).map((w) => {
                    const img = w.items?.[0]?.imageUrl;
                    return (
                      <tr key={w.id}>
                        <td>{img ? <img className="thumb" src={(img.startsWith('http')?img:`${(import.meta.env?.VITE_API_BASE||'http://localhost:4000/api')}${img.startsWith('/')?img:`/${img}`}`)} alt="" style={{width:40,height:40,objectFit:'cover',borderRadius:6}}/> : <div style={{width:40,height:40,background:'#f3f4f6',borderRadius:6,fontSize:10,display:'flex',alignItems:'center',justifyContent:'center'}}>No</div>}</td>
                        <td>{w.number}</td>
                        <td>{formatDate(w.date)}</td>
                        <td><Badge>{w.status}</Badge></td>
                        <td style={{display:'flex',gap:4,flexWrap:'wrap'}}>
                          <button className="dp-iconbtn" title="View" onClick={()=>openHtml('Work Order', w)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                          </button>
                          <button className="dp-iconbtn ghost" title="Edit" onClick={()=>navigate(`/orders`)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card
            title="Pickup Orders"
            subtitle="Logistics"
            action={<button className="dp-btn dp-btn--sm" onClick={()=>setViewAllType('pickups')}>View all</button>}
          >
            <div style={{maxHeight:200, overflowY:'auto'}}>
              <table className="dp-table">
                <thead>
                  <tr><th style={{width:56}}>Img</th><th>Number</th><th>Date</th><th>Status</th><th style={{width:110}}>Actions</th></tr>
                </thead>
                <tbody>
                  {pickupOrders.map((p) => {
                    const img = p.items?.[0]?.imageUrl;
                    return (
                      <tr key={p.id}>
                        <td>{img ? <img className="thumb" src={(img.startsWith('http')?img:`${(import.meta.env?.VITE_API_BASE||'http://localhost:4000/api')}${img.startsWith('/')?img:`/${img}`}`)} alt="" style={{width:40,height:40,objectFit:'cover',borderRadius:6}}/> : <div style={{width:40,height:40,background:'#f3f4f6',borderRadius:6,fontSize:10,display:'flex',alignItems:'center',justifyContent:'center'}}>No</div>}</td>
                        <td>{p.number}</td>
                        <td>{formatDate(p.date)}</td>
                        <td><Badge>{p.status}</Badge></td>
                        <td style={{display:'flex',gap:4,flexWrap:'wrap'}}>
                          <button className="dp-iconbtn" title="View" onClick={()=>openHtml('Pick Up', p)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                          </button>
                          <button className="dp-iconbtn ghost" title="Edit" onClick={()=>navigate(`/orders`)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="dp-grid dp-grid--1">
          <Card title="Open Orders" subtitle="Only non-completed">
            <table className="dp-table">
              <thead>
                <tr><th>Number</th><th>Status</th></tr>
              </thead>
              <tbody>
                {openOrders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.number}</td>
                    <td><Badge>{o.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>

      </main>
      {viewAllType && (
        <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000}} onClick={()=>setViewAllType(null)}>
          <div style={{background:'#fff', borderRadius:12, padding:24, width:'min(1000px,90vw)', maxHeight:'80vh', overflow:'auto'}} onClick={(e)=>e.stopPropagation()}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
              <h2 style={{margin:0, fontSize:20}}>
                {viewAllType === 'estimates' && 'All Estimates'}
                {viewAllType === 'invoices' && 'All Invoices'}
                {viewAllType === 'workorders' && 'All Work Orders'}
                {viewAllType === 'pickups' && 'All Pickup Orders'}
              </h2>
              <button className="dp-btn" onClick={()=>setViewAllType(null)}>Close</button>
            </div>
            <table className="dp-table">
              <thead>
                {viewAllType === 'estimates' && <tr><th>Number</th><th>Status</th><th>Total</th></tr>}
                {viewAllType === 'invoices' && <tr><th>Number</th><th>Status</th><th>Total</th><th>Paid</th><th>Balance</th></tr>}
                {viewAllType === 'workorders' && <tr><th>Number</th><th>Status</th><th>Type</th></tr>}
                {viewAllType === 'pickups' && <tr><th>Number</th><th>Status</th></tr>}
              </thead>
              <tbody>
                {viewAllType === 'estimates' && estimates.map(e => (
                  <tr key={e.id}><td>{e.number}</td><td><Badge>{e.status}</Badge></td><td>{usd(e.total)}</td></tr>
                ))}
                {viewAllType === 'invoices' && invoicesClient.map(i => (
                  <tr key={i.id}><td>{i.number}</td><td><Badge>{i.status}</Badge></td><td>{usd(i.total)}</td><td>{usd(i.paymentsTotal||0)}</td><td>{usd(i.balance||0)}</td></tr>
                ))}
                {viewAllType === 'workorders' && workOrders.map(w => (
                  <tr key={w.id}><td>{w.number}</td><td><Badge>{w.status}</Badge></td><td>{w.type}</td></tr>
                ))}
                {viewAllType === 'pickups' && pickupOrders.map(p => (
                  <tr key={p.id}><td>{p.number}</td><td><Badge>{p.status}</Badge></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      { (previewLoading || previewHtml) && (
        <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1100}} onClick={()=>{setPreviewHtml("");setPreviewLoading(false);}}>
          <div style={{background:'#fff', width:'min(1000px,92vw)', maxHeight:'85vh', overflow:'auto', borderRadius:14,boxShadow:'0 8px 30px -4px rgba(0,0,0,.15)', display:'flex', flexDirection:'column'}} onClick={e=>e.stopPropagation()}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center', padding:'12px 20px', borderBottom:'1px solid #e5e7eb'}}>
              <h3 style={{margin:0,fontSize:18,display:'flex',alignItems:'center',gap:12}}>{previewTitle || 'Preview'}</h3>
              <div style={{display:'flex',alignItems:'center',gap:6}}>
                {/* Toolbar icons */}
                <button disabled={previewLoading} className="dp-iconbtn ghost" title="Print" onClick={()=>{
                  if (!previewHtml) return; const w = window.open('', '_blank'); if (w){ w.document.write(previewHtml); w.document.close(); w.focus(); setTimeout(()=>{ try { w.print(); } catch{} }, 300);} }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/></svg>
                </button>
                <button disabled={previewLoading || !previewHtml} className="dp-iconbtn ghost" title="Download PDF" onClick={async()=>{
                  try { if(!previewHtml) return; const base = import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api';
                    const attempt = async (simpleFlag)=>{
                      const res = await fetch(`${base}/render/pdf`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ html: previewHtml, title: previewTitle, simple: simpleFlag })});
                      if(!res.ok) throw new Error('Render failed'); return res.blob();
                    };
                    let blob;
                    try { blob = await attempt(false); } catch { blob = await attempt(true); }
                    const url = URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=`${(previewTitle||'document').replace(/\s+/g,'_')}.pdf`; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(url); a.remove();},100); } catch(e){ alert(e.message);} }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="14" height="14" rx="2"/><path d="M17 7h4v13a1 1 0 0 1-1 1H7v-4"/><path d="M12 11v6"/><path d="M9 14h6"/></svg>
                </button>
                <button disabled={previewLoading} className="dp-iconbtn ghost" title="Export Word" onClick={async()=>{
                  if(!previewHtml) return; try { const blob= await api.renderWord(previewHtml, previewTitle||'document'); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=(previewTitle||'document').replace(/\s+/g,'_')+'.doc'; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(url); a.remove();},200); } catch(e){ alert(e.message);} }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v16H4z"/><path d="M8 8l2 8 2-5 2 5 2-8"/></svg>
                </button>
                <button disabled={previewLoading} className="dp-iconbtn ghost" title="Send" onClick={()=>{
                  const base = import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api'; if(!previewRecord) return; let link=''; const id=previewRecord.id; if (previewType==='Estimate') link=`${base}/estimates/${id}/html`; else if (previewType==='Invoice') link=`${base}/invoices/${id}/html`; else if (previewType==='Work Order') link=`${base}/orders/${id}/work/html`; else if (previewType==='Pick Up') link=`${base}/orders/${id}/pickup/html`; const subj=encodeURIComponent(`${previewType} ${previewRecord.number||id}`); const body=encodeURIComponent(`Please review: ${link}`); window.location.href=`mailto:?subject=${subj}&body=${body}`; }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22 11 13 2 9Z"/></svg>
                </button>
                <button className="dp-btn" onClick={()=>{setPreviewHtml("");setPreviewLoading(false);}}>Close</button>
              </div>
            </div>
            <div style={{flex:1, overflow:'auto'}}>
              {previewLoading && <div style={{padding:24}}>Loading…</div>}
              {!previewLoading && previewHtml && <iframe title="preview" style={{border:0,width:'100%',height:'80vh'}} srcDoc={previewHtml} />}
            </div>
          </div>
        </div>
      ) }
    </div>
  );
}
