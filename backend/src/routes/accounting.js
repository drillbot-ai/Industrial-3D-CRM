// backend/src/routes/accounting.js
//
// Provides aggregated financial metrics for the CRM.  It uses the
// purchases and invoices collections to compute totals per month and
// overall totals.  Currently expenses are derived solely from
// purchases.  Additional expense streams could be added in the future.

import { Router } from "express";
import path from "path";
import { readJson } from "../util/db.js";

export default function accountingRouter({ DATA_DIR }) {
  const router = Router();
  const purchasesFile = path.join(DATA_DIR, "purchases.json");
  const invoicesFile = path.join(DATA_DIR, "invoices.json");
  async function getPurchases() {
    return (await readJson(purchasesFile, [])) || [];
  }
  async function getInvoices() {
    return (await readJson(invoicesFile, [])) || [];
  }
  function monthKey(dateStr) {
    const d = new Date(dateStr);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }
  router.get("/", async (_req, res) => {
    try {
      const purchases = await getPurchases();
      const invoices = await getInvoices();
      function invoiceBreakdown(inv){
        try {
          const items = inv.items || [];
          const subtotal = items.reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.price)||0), 0);
          let discount = 0;
          if (inv.discount) {
            const dt = inv.discount.type; const dv = Number(inv.discount.value)||0;
            discount = dt === 'percent' ? subtotal * (dv/100) : dv;
          }
          const shipping = Number(inv.shipping)||0;
          const base = Math.max(subtotal - discount + shipping, 0);
          const tax = inv.applyTaxes ? base * (Number(inv.taxRate)||0) : 0;
          const total = base + tax;
          const paymentsList = Array.isArray(inv.payments)? inv.payments : [];
          const payments = paymentsList.reduce((s,p)=> s + (Number(p.amount)||0), 0);
          const balance = Math.max(0, total - payments);
          let depositPayment = 0;
          if(paymentsList.length){
            const first = paymentsList[0];
            if(/deposit/i.test(first.note||'') || /deposit/i.test(first.method||'')) depositPayment = Number(first.amount)||0;
          }
          return { subtotal, discount, shipping, tax, total, payments, balance, depositPayment };
        } catch { return { subtotal:0, discount:0, shipping:0, tax:0, total: Number(inv.total)||0, payments:0, balance: Number(inv.total)||0, depositPayment:0 }; }
      }
      const invoiceAmount = (inv)=> {
        const amt = Number(inv.total);
        if(!isNaN(amt) && amt>0) return amt;
        return invoiceBreakdown(inv).total;
      };
      // Compute totals
      const purchasesTotal = purchases.reduce((s, p) => s + (Number(p.total) || 0), 0);
      const componentsAgg = { subtotal:0, discount:0, shipping:0, tax:0, total:0, payments:0, balance:0, deposits:0 };
      invoices.forEach(inv => {
        const b = invoiceBreakdown(inv);
        componentsAgg.subtotal += b.subtotal;
        componentsAgg.discount += b.discount;
        componentsAgg.shipping += b.shipping;
        componentsAgg.tax += b.tax;
        componentsAgg.total += b.total;
        componentsAgg.payments += b.payments;
        componentsAgg.balance += b.balance;
        componentsAgg.deposits += b.depositPayment;
      });
      const salesTotal = componentsAgg.total;
      const expensesTotal = purchasesTotal; // currently purchases constitute expenses
      const netIncome = salesTotal - expensesTotal;
      // AR aging & DSO metrics
      const agingBuckets = { '0-30':{count:0,amount:0}, '31-60':{count:0,amount:0}, '61-90':{count:0,amount:0}, '90+':{count:0,amount:0} };
      let dsoAccum = 0, dsoCount = 0; // average days to fully pay
      invoices.forEach(inv => {
        const total = invoiceAmount(inv);
        const payments = Array.isArray(inv.payments)? inv.payments.slice().sort((a,b)=> new Date(a.date)-new Date(b.date)) : [];
        const paidSum = payments.reduce((s,p)=> s + (Number(p.amount)||0),0);
        // Aging for outstanding
        const outstanding = Math.max(0, total - paidSum);
        if(outstanding>0){
          const d = new Date(inv.date);
          const days = Math.floor((Date.now() - d.getTime())/86400000);
            let key='0-30';
            if(days>90) key='90+'; else if(days>60) key='61-90'; else if(days>30) key='31-60';
            agingBuckets[key].count += 1; agingBuckets[key].amount += outstanding;
        }
        // DSO (only for fully paid invoices)
        if(outstanding===0 && total>0 && payments.length){
          const invoiceDate = new Date(inv.date);
          const finalPayDate = new Date(payments[payments.length-1].date);
          const days = Math.max(0, Math.floor((finalPayDate - invoiceDate)/86400000));
          dsoAccum += days; dsoCount += 1;
        }
      });
  const dso = dsoCount ? +(dsoAccum/dsoCount).toFixed(1) : 0;
  const arOutstanding = componentsAgg.balance;
      // Monthly breakdown
      const byMonth = {};
      for (const p of purchases) {
        const key = monthKey(p.date);
        if (!byMonth[key]) byMonth[key] = { purchases: 0, sales: 0, expenses: 0 };
        byMonth[key].purchases += Number(p.total) || 0;
        byMonth[key].expenses += Number(p.total) || 0;
      }
      const byMonthComponents = {}; // key -> breakdown sums
      for (const inv of invoices) {
        const key = monthKey(inv.date);
        if (!byMonth[key]) byMonth[key] = { purchases: 0, sales: 0, expenses: 0 };
        const b = invoiceBreakdown(inv);
        const amt = Number(inv.total);
        const saleVal = (isNaN(amt) || amt === 0 ? b.total : amt);
        byMonth[key].sales += saleVal;
        if(!byMonthComponents[key]) byMonthComponents[key] = { subtotal:0, discount:0, shipping:0, tax:0, total:0, payments:0, balance:0 };
        Object.keys(byMonthComponents[key]).forEach(k=> { byMonthComponents[key][k] += b[k]; });
      }
  // Top vendors (by purchase total)
  const vendorTotals = {};
  purchases.forEach(p=> { const v = p.vendor || 'Unknown'; vendorTotals[v] = (vendorTotals[v]||0) + (Number(p.total)||0); });
  const topVendors = Object.entries(vendorTotals).map(([vendor,total])=> ({ vendor, total })).sort((a,b)=> b.total-a.total).slice(0,5);
  res.json({ purchasesTotal, salesTotal, expensesTotal, netIncome, byMonth, components: Object.fromEntries(Object.entries(componentsAgg).map(([k,v])=> [k,+v.toFixed(2)])), byMonthComponents, arOutstanding, arAging:{ buckets:Object.fromEntries(Object.entries(agingBuckets).map(([k,v])=> [k,{count:v.count, amount:+v.amount.toFixed(2)}])) }, dso, topVendors });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  
  // Export tax report (CSV)
  router.get('/tax-export', async (req, res) => {
    try {
      const year = req.query.year;
      const [invoices, purchases] = await Promise.all([getInvoices(), getPurchases()]);
      function invoiceAmount(inv){
        try {
          const items = inv.items || [];
          const subtotal = items.reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.price)||0), 0);
          let discount = 0;
          if (inv.discount) {
            const dt = inv.discount.type; const dv = Number(inv.discount.value)||0;
            discount = dt === 'percent' ? subtotal * (dv/100) : dv;
          }
          const shipping = Number(inv.shipping)||0;
          const base = Math.max(subtotal - discount + shipping, 0);
          const tax = inv.applyTaxes ? base * (Number(inv.taxRate)||0) : 0;
          return { total: base + tax, subtotal, discount, shipping, tax, taxableBase: inv.applyTaxes ? base : 0 };
        } catch { return { total: Number(inv.total)||0, subtotal:0, discount:0, shipping:0, tax:0, taxableBase:0 }; }
      }
      const invRows = [];
      for (const inv of invoices) {
        if (year && !String(inv.date||'').startsWith(year)) continue;
        const calc = invoiceAmount(inv);
        invRows.push({
          number: inv.number || inv.id,
          date: inv.date || '',
          client: inv.clientName || inv.clientId || '',
          taxable_base: calc.taxableBase.toFixed(2),
          tax_collected: calc.tax.toFixed(2),
          tax_rate: (inv.applyTaxes ? (Number(inv.taxRate)||0) : 0).toFixed(5),
          discount: calc.discount.toFixed(2),
          shipping: calc.shipping.toFixed(2),
          total: calc.total.toFixed(2),
          apply_taxes: inv.applyTaxes ? 'YES':'NO'
        });
      }
      // Purchases section (year filter)
      const purchRows = [];
      for (const p of purchases) {
        if (year && !String(p.date||'').startsWith(year)) continue;
        purchRows.push({
          id: p.id,
            date: p.date || '',
            vendor: p.vendor || '',
            category: p.category || '',
            component: p.componentName || p.componentId || '',
            quantity: (Number(p.quantity)||0).toString(),
            unit_price: (Number(p.unitPrice)||0).toFixed(4),
            total: (Number(p.total)||0).toFixed(2),
            notes: p.notes || '',
            purchase_link: p.purchaseLink || '',
            invoice_file: p.invoiceFile || ''
        });
      }
      function esc(v){ if(v==null) return ''; const s=String(v); return /[",\n]/.test(s)? '"'+s.replace(/"/g,'""')+'"': s; }
      let csv = '# Invoices\n';
      csv += 'invoice_number,date,client,taxable_base,tax_collected,tax_rate,discount,shipping,total,apply_taxes\n';
      csv += invRows.map(r => [r.number,r.date,r.client,r.taxable_base,r.tax_collected,r.tax_rate,r.discount,r.shipping,r.total,r.apply_taxes].map(esc).join(',')).join('\n');
      csv += '\n\n# Purchases\n';
      csv += 'id,date,vendor,category,component,quantity,unit_price,total,notes,purchase_link,invoice_file\n';
      csv += purchRows.map(r => [r.id,r.date,r.vendor,r.category,r.component,r.quantity,r.unit_price,r.total,r.notes,r.purchase_link,r.invoice_file].map(esc).join(',')).join('\n');
      res.setHeader('Content-Type','text/csv');
      res.setHeader('Content-Disposition',`attachment; filename="tax-report${year?'-'+year:''}.csv"`);
      res.send(csv);
    } catch(e){
      res.status(500).json({ error: e.message });
    }
  });
  return router;
}