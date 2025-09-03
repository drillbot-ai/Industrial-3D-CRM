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
  const purchaseOrdersFile = path.join(DATA_DIR, "purchaseorders.json");
  async function readList(file, defVal = []) {
    return (await readJson(file, defVal)) || defVal;
  }
  router.get("/", async (_req, res) => {
    try {
      const [clients, contacts, estimates, orders, invoices, purchases, purchaseOrders] = await Promise.all([
        readList(clientsFile),
        readList(contactsFile),
        readList(estimatesFile),
        readList(ordersFile),
        readList(invoicesFile),
        readList(purchasesFile),
        readList(purchaseOrdersFile),
      ]);

      // ==== Helpers ====
      const parseDate = (d) => {
        if (!d) return null; const dt = new Date(d); return isNaN(dt) ? null : dt;
      };
      const monthKey = (dt) => dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0');
      const add = (map, k, v) => { map[k] = (map[k] || 0) + v; };

      function computeInvoiceTotal(inv) {
        // If already has numeric total keep it
        if (inv.total && !isNaN(inv.total)) return Number(inv.total);
        const items = inv.items || [];
        const line = items.reduce((s,it)=> s + (Number(it.qty)||0) * (Number(it.price)||0), 0);
        let subtotal = line;
        // discounts
        if (inv.discount && inv.discount.value) {
          if (inv.discount.type === 'percent') subtotal -= subtotal * (Number(inv.discount.value)||0)/100;
          else subtotal -= Number(inv.discount.value)||0;
        }
        if (subtotal < 0) subtotal = 0;
        // shipping
        subtotal += Number(inv.shipping)||0;
        // taxes
        if (inv.applyTaxes) {
          const rate = Number(inv.taxRate)||0; subtotal += subtotal * rate;
        }
        return subtotal;
      }

      // ==== Totals & Balances ====
      const totalSales = invoices.reduce((s, inv) => s + computeInvoiceTotal(inv), 0);
      const totalPurchases = purchases.reduce((s, p) => s + (Number(p.total) || 0), 0);
      const outstanding = invoices.reduce((s, inv) => {
        const tot = computeInvoiceTotal(inv);
        const paid = (inv.payments||[]).reduce((ps,p)=> ps + (Number(p.amount)||0), 0);
        return s + Math.max(0, tot - paid);
      }, 0);

      // ==== Monthly (last 6 months including current) ====
      const now = new Date();
      const months = [];
      for (let i=5;i>=0;i--) {
        const dt = new Date(now.getFullYear(), now.getMonth()-i, 1);
        months.push({ key: monthKey(dt), label: dt.toLocaleString('en',{month:'short'}) });
      }
      const revenueByMonth = {}; const purchasesByMonth = {};
      invoices.forEach(inv => { const dt = parseDate(inv.date); if(!dt) return; const k = monthKey(dt); add(revenueByMonth,k, computeInvoiceTotal(inv)); });
      purchases.forEach(p => { const dt = parseDate(p.date||p.createdAt); if(!dt) return; const k = monthKey(dt); add(purchasesByMonth,k, Number(p.total)||0); });
      const monthly = {
        revenue: months.map(m=> ({ label: m.label, value: +(revenueByMonth[m.key]||0).toFixed(2) })),
        purchases: months.map(m=> ({ label: m.label, value: +(purchasesByMonth[m.key]||0).toFixed(2) })),
      };

      // ==== Funnel ====
      const estimatesApproved = estimates.filter(e=> (e.status||'').toLowerCase()==='approved').length;
      const invoicesPaid = invoices.filter(inv => {
        const tot = computeInvoiceTotal(inv);
        const paid = (inv.payments||[]).reduce((s,p)=> s + (Number(p.amount)||0),0);
        return paid >= tot && tot>0;
      }).length;
      const funnel = {
        estimates: estimates.length,
        approved: estimatesApproved,
        orders: orders.length,
        invoices: invoices.length,
        paid: invoicesPaid,
      };

      // ==== Estimate Status Distribution ====
      const estimateStatus = estimates.reduce((acc,e)=> { const st = e.status||'Unknown'; acc[st]=(acc[st]||0)+1; return acc; }, {});

      // ==== Top Clients (by invoiced total) ====
      const clientTotals = {};
      invoices.forEach(inv => {
        const key = inv.clientName || (clients.find(c=> String(c.id)===String(inv.clientId))?.name) || 'Unknown';
        add(clientTotals, key, computeInvoiceTotal(inv));
      });
      const topClients = Object.entries(clientTotals).map(([name,total])=>({ name, total })).sort((a,b)=> b.total-a.total).slice(0,5);

      // ==== Top Items (by description across invoices) ====
      const itemTotals = {};
      invoices.forEach(inv => (inv.items||[]).forEach(it=> {
        const desc = it.description || 'Item';
        add(itemTotals, desc, (Number(it.qty)||0)*(Number(it.price)||0));
      }));
      const topItems = Object.entries(itemTotals).map(([description,total])=>({ description, total })).sort((a,b)=> b.total-a.total).slice(0,5);

      // ==== Orders Aging ====
      const openOrders = orders.filter(o => (o.status||'').toLowerCase() !== 'completed');
      const ordersAging = openOrders.map(o => {
        const start = parseDate(o.startDate || o.date) || new Date();
        const due = parseDate(o.dueDate) || new Date(start.getTime() + 30*86400000);
        const daysOpen = Math.floor((now.getTime() - start.getTime())/86400000);
        const overdue = due.getTime() < now.getTime();
        return {
          id: o.id,
          number: o.number,
            client: o.clientName || clients.find(c=> String(c.id)===String(o.clientId))?.name || '',
          daysOpen,
          dueDate: due.toISOString().slice(0,10),
          overdue,
        };
      }).sort((a,b)=> b.daysOpen - a.daysOpen).slice(0,20);

      // ==== Recent Activity (estimates, orders, invoices) ====
      function makeRecent(list, type, idField='id') {
        return list.map(r=> ({ type, id: r[idField], number: r.number, date: r.date || r.createdAt }));
      }
      const recent = [
        ...makeRecent(estimates,'estimate'),
        ...makeRecent(orders,'order'),
        ...makeRecent(invoices,'invoice'),
      ].filter(r=> r.date).sort((a,b)=> new Date(b.date)-new Date(a.date)).slice(0,25);

      // ==== Gantt Tasks (Work & Pickup Orders) ====
      const tasks = openOrders.map((o) => {
        const start = parseDate(o.startDate || o.createdAt || o.date) || new Date();
        const end = parseDate(o.dueDate) || new Date(start.getTime() + 6 * 7 * 24 * 60 * 60 * 1000); // default 6 weeks
        const est = estimates.find(e => String(e.id) === String(o.estimateId) || String(e.number) === String(o.estimateNumber));
        const client = est ? clients.find(c => String(c.id) === String(est.clientId)) : clients.find(c=> String(c.id)===String(o.clientId));
        return {
          id: o.id,
          number: o.number,
          estimate: est?.id || o.estimateId || o.estimateNumber || `Order ${o.id}`,
          estimateNumber: est?.number || o.estimateNumber || `Order ${o.id}`,
          client: client?.name || o.clientName || "",
          title: o.title || est?.title || `Order ${o.id}`,
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          status: o.status || "Pending",
          progress: o.progress ?? 0,
          link: est ? `/estimates/${est.id}` : "",
        };
      });

      res.json({
        counts: {
          clients: clients.length,
          contacts: contacts.length,
          estimates: estimates.length,
          orders: orders.length,
          invoices: invoices.length,
          purchases: purchases.length,
          purchaseOrders: purchaseOrders.length,
        },
        totals: { sales: totalSales, purchases: totalPurchases },
        balances: { outstanding },
        monthly,
        funnel,
        estimateStatus,
        topClients,
        topItems,
        ordersAging,
        recent,
        openOrders: openOrders.length,
        tasks,
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  return router;
}