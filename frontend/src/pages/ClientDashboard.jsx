import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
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

  useEffect(() => {
    let alive = true;
    async function fetchData() {
      try {
        setLoading(true);
        setErr("");
        const [clients, est, inv, ord] = await Promise.all([
          api.clients(),
          api.estimatesByClient(id),
          api.invoicesByClient(id),
          api.ordersByClient(id),
        ]);

        if (!alive) return;

        setClient(clients.find((cl) => String(cl.id) === String(id)) || null);
        setEstimates(est || []);
        setInvoices(inv || []);
        setOrders(ord || []);
        // Filtrar solo los Work Orders del cliente
        setWorkOrders((ord || []).filter(o => o.type === "Work Order"));
        // Filtrar solo los Pick Up del cliente
        setPickupOrders((ord || []).filter(o => o.type === "Pick Up"));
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

  const approvalRate = useMemo(() => {
  const totalEstimates = estimates.length;
  const totalWorkOrders = workOrders.length;
  return totalWorkOrders > 0 ? Math.round((totalEstimates / totalWorkOrders) * 100) : 0;
  }, [estimates]);

  // Mostrar todos los invoices en la tabla
  // Calcular A/R Outstanding solo con invoices enviados o pendientes
  // Mostrar invoices del cliente y calcular A/R Outstanding correctamente
  const invoicesClient = useMemo(
      () => invoices.filter(i => {
        if (i.clientId) return String(i.clientId) === String(id);
        return i.clientName && client && String(i.clientName) === String(client.name);
      }).map(i => ({
        ...i,
        total: i.total !== undefined ? i.total : (i.items ? i.items.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 0), 0) : 0)
      })),
      [invoices, client, id]
  );

  const arOutstanding = useMemo(
    () => invoicesClient.reduce((s, i) => {
      const status = (i.status || "").toLowerCase();
      return status === "sent" || status === "pending" ? s + (Number(i.total) || 0) : s;
    }, 0),
    [invoicesClient]
  );

  // ===== Revenue vs Paid (por mes) =====
  const revenueSeries = useMemo(() => {
    // Agrupamos por mes de la fecha de la factura (o createdAt)
    const map = new Map();
    const pickDate = (i) => parseDate(i?.date || i?.createdAt) || new Date();

    invoices.forEach((i) => {
      const d = pickDate(i);
      const key = monthKey(d);
      const prev = map.get(key) || { month: key, total: 0, paid: 0 };
      prev.total += Number(i.total) || 0;
      if ((i.status || "").toLowerCase() === "paid") prev.paid += Number(i.total) || 0;
      map.set(key, prev);
    });

    // Si no hay datos, devolvemos 6 meses “vacíos”
    if (map.size === 0) {
      const now = new Date();
      for (let k = 5; k >= 0; k--) {
        const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
        map.set(monthKey(d), { month: monthKey(d), total: 0, paid: 0 });
      }
    }

    return Array.from(map.values());
  }, [invoices]);

  // ===== AR Aging (buckets) =====
  const arBuckets = useMemo(() => {
    const now = new Date();
    const buckets = { lt30: 0, "30_60": 0, gt60: 0 };
    invoices.forEach((i) => {
      if ((i.status || "").toLowerCase() === "paid") return;
      const invDate = parseDate(i?.date || i?.createdAt);
      if (!invDate) {
        buckets.lt30 += Number(i.total) || 0;
        return;
      }
      const age = daysDiff(now, invDate);
      const val = Number(i.total) || 0;
      if (age <= 30) buckets.lt30 += val;
      else if (age <= 60) buckets["30_60"] += val;
      else buckets.gt60 += val;
    });
    return [
      { bucket: "<30", amount: buckets.lt30 },
      { bucket: "30–60", amount: buckets["30_60"] },
      { bucket: ">60", amount: buckets.gt60 },
    ];
  }, [invoices]);

  if (loading) return <div className="dp-card">Cargando datos…</div>;
  if (err) return <div className="dp-card" style={{ borderColor: "#fecaca", background: "#fff1f2" }}>Error: {err}</div>;
  if (!client) return <div className="dp-card">Cliente no encontrado</div>;

  const capUsedPercent = Math.min(
    100,
    Math.round((openOrders.length / Math.max(1, openOrders.length + workOrders.length)) * 100)
  );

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

          <Card title="Load" subtitle="Orders vs Work Orders">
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
          <Card title="Estimates" subtitle="All estimates for this client">
            <table className="dp-table">
              <thead>
                <tr><th>Number</th><th>Status</th><th>Total</th></tr>
              </thead>
              <tbody>
                {estimates.map((e) => (
                  <tr key={e.id}>
                    <td>{e.number}</td>
                    <td><Badge>{e.status}</Badge></td>
                    <td>{usd(e.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card title="Invoices" subtitle="All invoices for this client">
            <table className="dp-table">
              <thead>
                <tr><th>Number</th><th>Status</th><th>Total</th></tr>
              </thead>
              <tbody>
                {invoicesClient.map((i) => (
                  <tr key={i.id}>
                    <td>{i.number}</td>
                    <td><Badge>{i.status}</Badge></td>
                    <td>{usd(i.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>

        <div className="dp-grid dp-grid--2">
          <Card title="Work Orders" subtitle="Production">
            <table className="dp-table">
              <thead>
                <tr><th>Number</th><th>Status</th></tr>
              </thead>
              <tbody>
                {workOrders.filter(w => {
                  if (w.clientId) return String(w.clientId) === String(id);
                  return w.clientName && client && String(w.clientName) === String(client.name);
                }).map((w) => (
                  <tr key={w.id}>
                    <td>{w.number}</td>
                    <td><Badge>{w.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card title="Pickup Orders" subtitle="Logistics">
            <table className="dp-table">
              <thead>
                <tr><th>Number</th><th>Status</th></tr>
              </thead>
              <tbody>
                {pickupOrders.map((p) => (
                  <tr key={p.id}>
                    <td>{p.number}</td>
                    <td><Badge>{p.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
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
    </div>
  );
}
