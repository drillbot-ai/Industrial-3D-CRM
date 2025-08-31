// backend/src/routes/dashboard.js
//
// Endpoint to provide high‑level summaries for the dashboard.  It
// aggregates counts across various collections and provides a simple
// set of metrics for graphing and status displays.  The Gantt data
// represents open orders with start and due dates and is intended to
// feed into a front‑end chart component.

import { Router } from "express";
import path from "path";
import { readJson } from "../util/db.js";

export default function dashboardRouter({ DATA_DIR }) {
  const router = Router();
  const clientsFile = path.join(DATA_DIR, "clients.json");
  const contactsFile = path.join(DATA_DIR, "contacts.json");
  const estimatesFile = path.join(DATA_DIR, "estimates.json");
  const ordersFile = path.join(DATA_DIR, "orders.json");
  const invoicesFile = path.join(DATA_DIR, "invoices.json");
  const purchasesFile = path.join(DATA_DIR, "purchases.json");
  async function readList(file, defVal = []) {
    return (await readJson(file, defVal)) || defVal;
  }
  router.get("/", async (_req, res) => {
    try {
      const [clients, contacts, estimates, orders, invoices, purchases] = await Promise.all([
        readList(clientsFile),
        readList(contactsFile),
        readList(estimatesFile),
        readList(ordersFile),
        readList(invoicesFile),
        readList(purchasesFile),
      ]);

      // --- Helpers ---
      function parseDate(d) { return d ? new Date(d) : new Date(); }
      function ym(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; }
      function lastNMonths(n) {
        const arr = [];
        const now = new Date();
        for (let i = n-1; i >= 0; i--) {
          const dt = new Date(now.getFullYear(), now.getMonth()-i, 1);
            arr.push({ key: ym(dt), label: dt.toLocaleDateString(undefined,{ month:'short'}) });
        }
        return arr;
      }
      function invoiceTotals(inv){
        const items = Array.isArray(inv.items)?inv.items:[];
        const subtotal = items.reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.price)||0),0);
        const discount = inv.discount?.type === 'percent'
          ? subtotal * ((Number(inv.discount.value)||0)/100)
          : Number(inv.discount?.value||0);
        const shipping = Number(inv.shipping||0);
        const base = Math.max(subtotal - discount + shipping,0);
        const tax = inv.applyTaxes ? base * Number(inv.taxRate||0) : 0;
        const total = base + tax;
        return { subtotal, discount, shipping, tax, total };
      }

      // --- Basic counts / totals ---
      const openOrdersList = orders.filter(o => (o.status||'').toLowerCase() !== 'completed');
      const tasks = openOrdersList.map(o => {
        const start = parseDate(o.startDate || o.createdAt || o.date);
        const end = o.dueDate ? parseDate(o.dueDate) : new Date(start.getTime() + 42*24*60*60*1000); // 6 weeks default
        const est = estimates.find(e => String(e.id) === String(o.estimateId) || String(e.number) === String(o.estimateNumber));
        const client = est ? clients.find(c => String(c.id) === String(est.clientId)) : null;
        return {
          id: o.id,
          number: o.number,
          estimate: est?.id || o.estimateId || o.estimateNumber || `Order ${o.id}`,
          estimateNumber: est?.number || o.estimateNumber || `Order ${o.id}`,
          client: client?.name || o.clientName || '',
          title: o.title || est?.title || `Order ${o.id}`,
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          status: o.status || 'Pending',
          link: est ? `/estimates/${est.id}` : ''
        };
      });

      // --- Invoice financial aggregation ---
      let totalSales = 0; let paymentsTotal = 0;
      const perClient = new Map();
      const itemSales = new Map(); // key: description
      invoices.forEach(inv => {
        const t = invoiceTotals(inv);
        totalSales += t.total;
        const paid = Array.isArray(inv.payments) ? inv.payments.reduce((s,p)=> s + (Number(p.amount)||0),0) : 0;
        paymentsTotal += paid;
        const clientName = inv.clientName || 'Unassigned';
        perClient.set(clientName, (perClient.get(clientName)||0) + t.total);
        (Array.isArray(inv.items)?inv.items:[]).forEach(it => {
          const key = it.description || it.name || it.productId || 'Item';
          const val = (Number(it.qty)||0) * (Number(it.price)||0);
          itemSales.set(key, (itemSales.get(key)||0) + val);
        });
      });
      const outstanding = Math.max(totalSales - paymentsTotal, 0);
      const totalPurchases = purchases.reduce((s,p)=> s + (Number(p.total)||0), 0);

      // --- Monthly series (last 6 months) ---
      const months = lastNMonths(6);
      const monthlyIndex = Object.fromEntries(months.map(m => [m.key,{ estimates:0, invoices:0, revenue:0, purchases:0 }]));
      estimates.forEach(est => { const d = parseDate(est.date || est.createdAt); const k = ym(d); if(monthlyIndex[k]) monthlyIndex[k].estimates++; });
      invoices.forEach(inv => { const d = parseDate(inv.date || inv.createdAt); const k = ym(d); if(monthlyIndex[k]) { monthlyIndex[k].invoices++; monthlyIndex[k].revenue += invoiceTotals(inv).total; } });
      purchases.forEach(po => { const d = parseDate(po.date || po.createdAt); const k = ym(d); if(monthlyIndex[k]) monthlyIndex[k].purchases += Number(po.total)||0; });
      const monthly = {
        estimates: months.map(m => ({ label: m.label, value: monthlyIndex[m.key].estimates })),
        invoices: months.map(m => ({ label: m.label, value: monthlyIndex[m.key].invoices })),
        revenue: months.map(m => ({ label: m.label, value: Number(monthlyIndex[m.key].revenue.toFixed(2)) })),
        purchases: months.map(m => ({ label: m.label, value: Number(monthlyIndex[m.key].purchases.toFixed(2)) }))
      };

      // --- Funnel (simple counts) ---
      const funnel = {
        estimates: estimates.length,
        approved: estimates.filter(e => (e.status||'').toLowerCase()==='approved').length,
        orders: orders.length,
        invoices: invoices.length,
        paid: invoices.filter(inv => {
          const t = invoiceTotals(inv).total;
          const paid = (inv.payments||[]).reduce((s,p)=> s+(Number(p.amount)||0),0);
          return paid >= t && t>0;
        }).length
      };

      // --- Estimate status breakdown ---
      const estimateStatus = estimates.reduce((acc, e)=> { const k = (e.status||'Unknown'); acc[k] = (acc[k]||0)+1; return acc; }, {});

      // --- Orders aging ---
      const today = new Date();
      const ordersAging = openOrdersList.map(o => {
        const start = parseDate(o.startDate || o.date || o.createdAt);
        const due = parseDate(o.dueDate || new Date(start.getTime()+42*24*60*60*1000));
        const daysOpen = Math.floor((today.getTime() - start.getTime())/(24*60*60*1000));
        const overdue = today > due;
        return { id:o.id, number:o.number, client:o.clientName||'', daysOpen, dueDate: due.toISOString().slice(0,10), overdue };
      }).sort((a,b)=> b.daysOpen - a.daysOpen).slice(0,15);

      // --- Top clients & items ---
      const topClients = [...perClient.entries()].sort((a,b)=> b[1]-a[1]).slice(0,10).map(([name,total])=>({ name, total: Number(total.toFixed(2)) }));
      const topItems = [...itemSales.entries()].sort((a,b)=> b[1]-a[1]).slice(0,10).map(([description,total])=>({ description, total: Number(total.toFixed(2)) }));

      // --- Recent activity (synthetic: combine docs by date desc) ---
      function addRecent(list, type) {
        list.forEach(d => {
          const dateStr = d.updatedAt || d.date || d.createdAt || new Date().toISOString();
          recent.push({ type, id: d.id, number: d.number, date: dateStr });
        });
      }
      const recent = [];
      addRecent(estimates, 'estimate');
      addRecent(orders, 'order');
      addRecent(invoices, 'invoice');
      addRecent(purchases, 'purchase');
      recent.sort((a,b)=> (a.date<b.date?1:-1));
      const recentSlice = recent.slice(0,15);

      res.json({
        counts: {
          clients: clients.length,
          contacts: contacts.length,
          estimates: estimates.length,
          orders: orders.length,
          invoices: invoices.length,
          purchases: purchases.length,
        },
        totals: {
          sales: Number(totalSales.toFixed(2)),
          purchases: Number(totalPurchases.toFixed(2)),
        },
        balances: {
          invoicedTotal: Number(totalSales.toFixed(2)),
          paymentsTotal: Number(paymentsTotal.toFixed(2)),
          outstanding: Number(outstanding.toFixed(2))
        },
        monthly,
        funnel,
        estimateStatus,
        ordersAging,
        topClients,
        topItems,
        recent: recentSlice,
        openOrders: openOrdersList.length,
        tasks,
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  return router;
}