import React, { useEffect, useState } from "react";
import WorkOrdersGantt from "./WorkOrdersGantt";
import { api } from "../api";
import "./dashboard.css";

// Utility to format numbers with commas
function number(n) {
  return new Intl.NumberFormat().format(n || 0);
}

/**
 * Dashboard page
 *
 * Fetches aggregate metrics from the backend and displays counts,
 * financial totals, a list of recent tasks (Gantt) and other summaries.
 */
export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [settings, setSettings] = useState(null);
  useEffect(() => {
    let mounted = true;
    async function load() {
      setErr("");
      setLoading(true);
      try {
        const [dash, st] = await Promise.all([
          api.dashboard(),
          typeof api.getSettings === "function" ? api.getSettings() : Promise.resolve(null),
        ]);
        if (!mounted) return;
        setData(dash || null);
        setSettings(st || null);
      } catch (e) {
        if (!mounted) return;
        console.error("DASHBOARD LOAD ERROR:", e);
        setErr(e?.message || "Failed to load dashboard");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);
  if (loading) {
    return <div className="card">Loading…</div>;
  }
  if (err) {
    return <div className="card">Error: {err}</div>;
  }
  const counts = data?.counts || {};
  const totals = data?.totals || {};
  const openOrders = data?.openOrders || 0;
  const tasks = data?.tasks || [];
  const net = (totals.sales || 0) - (totals.purchases || 0);
  return (
    <div className="card" style={{ width: "100%", maxWidth: "100vw", overflowX: "hidden" }}>
      <div className="row between" style={{ alignItems: "baseline" }}>
        <h2 style={{ margin: 0 }}>
          {settings?.brand ? `${settings.brand} Dashboard` : "Dashboard"}
        </h2>
      </div>
      {/* Summary cards */}
      <div
        className="grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 12,
          marginTop: 12,
          width: "100%",
          maxWidth: "100vw",
          overflowX: "auto"
        }}
      >
        <StatCard title="Clients" value={number(counts.clients)} />
        <StatCard title="Estimates" value={number(counts.estimates)} />
        <StatCard title="Orders" value={number(counts.orders)} />
        <StatCard title="Invoices" value={number(counts.invoices)} />
        <StatCard title="Purchases" value={number(counts.purchases)} />
      </div>
      {/* Financial totals */}
      <div style={{ marginTop: 18, width: "100%", maxWidth: "100vw", overflowX: "auto" }}>
        <h3 style={{ margin: "8px 0" }}>Financial summary</h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 12,
            width: "100%",
            maxWidth: "100vw",
            overflowX: "auto"
          }}
        >
          <StatCard title="Total sales" value={`$${(totals.sales || 0).toFixed(2)}`} />
          <StatCard title="Total purchases" value={`$${(totals.purchases || 0).toFixed(2)}`} />
          <StatCard title="Net" value={`$${net.toFixed(2)}`} />
          <StatCard title="Open orders" value={number(openOrders)} />
        </div>
      </div>
      {/* Gantt Work Orders Timeline */}
      <div style={{ marginTop: 18, width: "100%", maxWidth: "100vw", overflowX: "auto" }}>
        <WorkOrdersGantt />
      </div>
    </div>
  );
}

function StatCard({ title, value }) {
  return (
    <div
      className="stat-card"
      style={{
        border: "1px solid #E5E7EB",
        borderRadius: 10,
        padding: 12,
        background: "#fff",
      }}
    >
      <div style={{ color: "#6B7280", fontSize: 12 }}>{title}</div>
      <div style={{ fontSize: 22, fontWeight: 600 }}>{value}</div>
    </div>
  );
}
