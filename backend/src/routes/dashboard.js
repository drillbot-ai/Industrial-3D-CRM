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
import { formatDateOut } from "../util/dateFormat.js";

export default function dashboardRouter({ DATA_DIR }) {
  const router = Router();
  const clientsFile = path.join(DATA_DIR, "clients.json");
  const contactsFile = path.join(DATA_DIR, "contacts.json");
  const estimatesFile = path.join(DATA_DIR, "estimates.json");
  const ordersFile = path.join(DATA_DIR, "orders.json");
  const invoicesFile = path.join(DATA_DIR, "invoices.json");
  const purchasesFile = path.join(DATA_DIR, "purchases.json");
  const purchaseOrdersFile = path.join(DATA_DIR, "purchaseorders.json");
  const settingsFile = path.join(DATA_DIR, "settings.json");
  async function readList(file, defVal = []) {
    return (await readJson(file, defVal)) || defVal;
  }
  router.get("/", async (_req, res) => {
    try {
  const [clients, contacts, estimates, ordersRaw, invoices, purchases, purchaseOrders, settings] = await Promise.all([
        readList(clientsFile),
        readList(contactsFile),
        readList(estimatesFile),
        readList(ordersFile),
        readList(invoicesFile),
        readList(purchasesFile),
        readList(purchaseOrdersFile),
        readJson(settingsFile, {}),
      ]);

  // Partition orders: exclude Pick Up (PU) orders from metrics per request
  const pickupOrders = ordersRaw.filter(o => (o.type||'').toLowerCase() === 'pick up');
  const workOrders = ordersRaw.filter(o => (o.type||'').toLowerCase() !== 'pick up');
  // Only status 'open' (case-insensitive) for timeline/gantt and aging
  const openWorkOrders = workOrders.filter(o => (o.status||'').toLowerCase() === 'open');

      // ==== Helpers ====
      const parseDate = (d) => {
        if (!d) return null; const dt = new Date(d); return isNaN(dt) ? null : dt;
      };
      const monthKey = (dt) => dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0');
      const add = (map, k, v) => { map[k] = (map[k] || 0) + v; };

      function computeInvoiceBreakdown(inv){
        const items = inv.items || [];
        const lineSubtotal = items.reduce((s,it)=> s + (Number(it.qty)||0) * (Number(it.price)||0), 0);
        // discount object { type:'percent'|'amount', value }
        let discountVal = 0;
        if(inv.discount && inv.discount.value){
          const dv = Number(inv.discount.value)||0;
            discountVal = inv.discount.type === 'percent' ? lineSubtotal * (dv/100) : dv;
        }
        if(discountVal < 0) discountVal = 0; // defensive
        const shippingVal = Number(inv.shipping)||0;
        const base = Math.max(lineSubtotal - discountVal + shippingVal, 0);
        const taxRate = (inv.applyTaxes ? Number(inv.taxRate)||0 : 0);
        const taxVal = base * taxRate;
        const total = base + taxVal;
        const paymentsList = Array.isArray(inv.payments)? inv.payments : [];
        const paymentsTotal = paymentsList.reduce((s,p)=> s + (Number(p.amount)||0), 0);
        const balance = Math.max(0, total - paymentsTotal);
        // Attempt to detect deposit (first payment tagged) – heuristic only
        let depositPayment = 0;
        if(paymentsList.length){
          const first = paymentsList[0];
          if(/deposit/i.test(first.note||'') || /deposit/i.test(first.method||'')) depositPayment = Number(first.amount)||0;
        }
        return { subtotal: lineSubtotal, discount: discountVal, shipping: shippingVal, tax: taxVal, total, payments: paymentsTotal, balance, depositPayment };
      }
      const computeInvoiceTotal = (inv)=> {
        // Use existing total if numeric, else recompute; still used by old metrics
        if (inv.total && !isNaN(inv.total)) return Number(inv.total);
        return computeInvoiceBreakdown(inv).total;
      };

      // ==== Totals & Balances ====
      const invoiceComponentsAgg = { subtotal:0, discount:0, shipping:0, tax:0, total:0, payments:0, balance:0, deposits:0 };
      invoices.forEach(inv => {
        const b = computeInvoiceBreakdown(inv);
        invoiceComponentsAgg.subtotal += b.subtotal;
        invoiceComponentsAgg.discount += b.discount;
        invoiceComponentsAgg.shipping += b.shipping;
        invoiceComponentsAgg.tax += b.tax;
        invoiceComponentsAgg.total += b.total;
        invoiceComponentsAgg.payments += b.payments;
        invoiceComponentsAgg.balance += b.balance;
        invoiceComponentsAgg.deposits += b.depositPayment;
      });
      const totalSales = invoiceComponentsAgg.total;
      const totalPurchases = purchases.reduce((s, p) => s + (Number(p.total) || 0), 0);
  const outstanding = invoiceComponentsAgg.balance;

      // ==== AR Aging Buckets (by invoice date vs today) ==== 
      const agingBuckets = { '0-30':{count:0,amount:0}, '31-60':{count:0,amount:0}, '61-90':{count:0,amount:0}, '90+':{count:0,amount:0} };
      invoices.forEach(inv => {
        const tot = computeInvoiceTotal(inv);
        const paid = (inv.payments||[]).reduce((ps,p)=> ps + (Number(p.amount)||0), 0);
        const dueAmt = Math.max(0, tot - paid);
        if(dueAmt<=0) return;
        const d = parseDate(inv.date) || new Date();
        const days = Math.floor((Date.now() - d.getTime())/86400000);
        let key = '0-30';
        if(days>90) key='90+'; else if(days>60) key='61-90'; else if(days>30) key='31-60';
        agingBuckets[key].count += 1; agingBuckets[key].amount += dueAmt;
      });

      // ==== Monthly (last 6 months including current) ====
      const now = new Date();
      const months = [];
      for (let i=5;i>=0;i--) {
        const dt = new Date(now.getFullYear(), now.getMonth()-i, 1);
        months.push({ key: monthKey(dt), label: dt.toLocaleString('en',{month:'short'}) });
      }
      const revenueByMonth = {}; const purchasesByMonth = {};
      invoices.forEach(inv => { const dt = parseDate(inv.date); if(!dt) return; const k = monthKey(dt); add(revenueByMonth,k, computeInvoiceTotal(inv)); });
      // Monthly components (optional future UI) – maintain parallel maps
      const monthComp = {}; // key -> { subtotal, discount, shipping, tax, total, payments, balance }
      invoices.forEach(inv => {
        const dt = parseDate(inv.date); if(!dt) return; const k = monthKey(dt);
        const b = computeInvoiceBreakdown(inv);
        if(!monthComp[k]) monthComp[k] = { subtotal:0, discount:0, shipping:0, tax:0, total:0, payments:0, balance:0 };
        Object.keys(monthComp[k]).forEach(key=> { monthComp[k][key] += b[key]; });
      });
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
        orders: workOrders.length, // exclude Pick Up
        invoices: invoices.length,
        paid: invoicesPaid,
      };

      // Conversion rates (safe divisions)
      const rates = {
        approvedRate: estimates.length ? +((estimatesApproved/estimates.length)*100).toFixed(1) : 0,
        orderRateFromApproved: estimatesApproved ? +((workOrders.length/estimatesApproved)*100).toFixed(1) : 0,
        paidRate: invoices.length ? +((invoicesPaid/invoices.length)*100).toFixed(1) : 0,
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
  const ordersAging = openWorkOrders.map(o => {
        const start = parseDate(o.startDate || o.date) || new Date();
        const due = parseDate(o.dueDate) || new Date(start.getTime() + 30*86400000);
        const daysOpen = Math.floor((now.getTime() - start.getTime())/86400000);
        const overdue = due.getTime() < now.getTime();
        return {
          id: o.id,
          number: o.number,
            client: o.clientName || clients.find(c=> String(c.id)===String(o.clientId))?.name || '',
          daysOpen,
          dueDate: formatDateOut(due.toISOString().slice(0,10), settings),
          overdue,
        };
      }).sort((a,b)=> b.daysOpen - a.daysOpen).slice(0,20);

      // ==== Recent Activity (estimates, work orders, invoices) ====
      function makeRecent(list, type, idField='id') {
        return list.map(r=> ({ type, id: r[idField], number: r.number, date: r.date || r.createdAt }));
      }
      const recent = [
        ...makeRecent(estimates,'estimate'),
        ...makeRecent(workOrders,'order'),
        ...makeRecent(invoices,'invoice'),
      ].filter(r=> r.date).sort((a,b)=> new Date(b.date)-new Date(a.date)).slice(0,25);

      // ==== Gantt Tasks (Work & Pickup Orders) ====
  const tasks = openWorkOrders.map((o) => {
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
          endDate: formatDateOut(end.toISOString().slice(0,10), settings),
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
          orders: workOrders.length, // exclude Pick Up
          pickups: pickupOrders.length,
          invoices: invoices.length,
          purchases: purchases.length,
          purchaseOrders: purchaseOrders.length,
        },
  totals: { sales: totalSales, purchases: totalPurchases, components: Object.fromEntries(Object.entries(invoiceComponentsAgg).map(([k,v])=> [k, +v.toFixed(2)])) },
        balances: { outstanding },
  monthly,
  monthlyComponents: months.map(m=> ({ label:m.label, ...(monthComp[m.key]? Object.fromEntries(Object.entries(monthComp[m.key]).map(([k,v])=> [k,+v.toFixed(2)])) : { subtotal:0, discount:0, shipping:0, tax:0, total:0, payments:0, balance:0 }) })),
        funnel,
        rates,
        estimateStatus,
        topClients,
        topItems,
        ordersAging,
        recent,
  openOrders: openWorkOrders.length, // legacy field (work orders only now)
  openWorkOrders: openWorkOrders.length,
  pickups: pickupOrders.length,
        arAging: {
          buckets: Object.fromEntries(Object.entries(agingBuckets).map(([k,v])=> [k,{ count:v.count, amount:+v.amount.toFixed(2) }]))
        },
        tasks,
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  return router;
}