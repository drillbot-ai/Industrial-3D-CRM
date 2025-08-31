import React, { useEffect, useState, useMemo } from "react";
import { api } from "../api";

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

  // Adapt to backend shape: backend returns { purchasesTotal, salesTotal, expensesTotal, netIncome, byMonth }
  const totals = useMemo(() => {
    if (!summary) return null;
    if (summary.totals) return summary.totals; // future-proof if backend changes later
    return {
      sales: summary.salesTotal || 0,
      purchases: summary.purchasesTotal || 0,
  expenses: (summary.expensesTotal ?? summary.purchasesTotal) || 0,
      net: summary.netIncome ?? ((summary.salesTotal || 0) - (summary.purchasesTotal || 0)),
    };
  }, [summary]);

  // Compute invoice total on the fly if not persisted
  function invoiceTotal(inv) {
    if (inv.total != null) return Number(inv.total) || 0;
    const items = Array.isArray(inv.items) ? inv.items : [];
    const subtotal = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
    const discount = inv.discount?.type === 'percent'
      ? subtotal * ((Number(inv.discount?.value) || 0) / 100)
      : Number(inv.discount?.value || 0);
    const shipping = Number(inv.shipping || 0);
    const base = Math.max(subtotal - discount + shipping, 0);
    const tax = inv.applyTaxes ? base * Number(inv.taxRate || 0) : 0;
    return base + tax;
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Accounting Summary</h2>
      {loading && <p>Loading...</p>}
      {error && <p style={{ color: "#b91c1c" }}>{error}</p>}
      {!loading && !error && !summary && <p>No data.</p>}
      {summary && totals && (
        <div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
            <div className="card" style={{ flex: "1 1 160px" }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Total Sales</div>
              <div style={{ fontSize: 24, fontWeight: 600 }}>${fmt(totals.sales)}</div>
            </div>
            <div className="card" style={{ flex: "1 1 160px" }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Total Purchases</div>
              <div style={{ fontSize: 24, fontWeight: 600 }}>${fmt(totals.purchases)}</div>
            </div>
            <div className="card" style={{ flex: "1 1 160px" }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Net Income</div>
              <div style={{ fontSize: 24, fontWeight: 600 }}>${fmt(totals.net ?? (totals.sales - totals.purchases))}</div>
            </div>
          </div>
          <h3>Monthly Breakdown</h3>
          <table className="table" style={{ width: "100%", maxWidth: 700 }}>
            <thead>
              <tr>
                <th>Month</th>
                <th style={{ textAlign: "right" }}>Sales</th>
                <th style={{ textAlign: "right" }}>Purchases</th>
                <th style={{ textAlign: "right" }}>Net</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(summary.byMonth || {}).map(([month, data]) => (
                <tr key={month}>
                  <td>{month}</td>
                  <td style={{ textAlign: "right" }}>${fmt(data.sales)}</td>
                  <td style={{ textAlign: "right" }}>${fmt(data.purchases)}</td>
                  <td style={{ textAlign: "right" }}>${fmt((data.sales || 0) - (data.purchases || 0))}</td>
                </tr>
              ))}
              {!Object.keys(summary.byMonth || {}).length && (
                <tr><td colSpan={4} style={{textAlign:'center',padding:12}}>No monthly data</td></tr>
              )}
            </tbody>
          </table>
          <h3 style={{ marginTop: 24 }}>Recent Invoices</h3>
          <table className="table" style={{ width: "100%" }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Date</th>
                <th>Client</th>
                <th style={{ textAlign: "right" }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {invoices.slice(-5).reverse().map((inv) => (
                <tr key={inv.id}>
                  <td>{inv.number || inv.id}</td>
                  <td>{inv.date}</td>
                  <td>{inv.clientName || inv.clientId || '—'}</td>
                  <td style={{ textAlign: "right" }}>${fmt(invoiceTotal(inv))}</td>
                </tr>
              ))}
              {!invoices.length && (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", padding: 12 }}>
                    No invoices
                  </td>
                </tr>
              )}
            </tbody>
          </table>
            <h3 style={{ marginTop: 24 }}>Recent Purchases</h3>
            <table className="table" style={{ width: "100%" }}>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Date</th>
                  <th>Component</th>
                  <th>Vendor</th>
                  <th style={{ textAlign: "right" }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {purchases.slice(-5).reverse().map((p) => (
                  <tr key={p.id}>
                    <td>{p.id}</td>
                    <td>{p.date?.slice(0, 10)}</td>
                    <td>{p.componentName || p.componentId || "—"}</td>
                    <td>{p.vendor || "—"}</td>
                    <td style={{ textAlign: "right" }}>${fmt(p.total)}</td>
                  </tr>
                ))}
                {!purchases.length && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: 12 }}>
                      No purchases
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
        </div>
      )}
    </div>
  );
}