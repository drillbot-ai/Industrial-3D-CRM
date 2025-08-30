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
      // Compute totals
      const purchasesTotal = purchases.reduce((s, p) => s + (Number(p.total) || 0), 0);
      const salesTotal = invoices.reduce((s, inv) => s + (Number(inv.total) || 0), 0);
      const expensesTotal = purchasesTotal; // currently purchases constitute expenses
      const netIncome = salesTotal - expensesTotal;
      // Monthly breakdown
      const byMonth = {};
      for (const p of purchases) {
        const key = monthKey(p.date);
        if (!byMonth[key]) byMonth[key] = { purchases: 0, sales: 0, expenses: 0 };
        byMonth[key].purchases += Number(p.total) || 0;
        byMonth[key].expenses += Number(p.total) || 0;
      }
      for (const inv of invoices) {
        const key = monthKey(inv.date);
        if (!byMonth[key]) byMonth[key] = { purchases: 0, sales: 0, expenses: 0 };
        byMonth[key].sales += Number(inv.total) || 0;
      }
      res.json({ purchasesTotal, salesTotal, expensesTotal, netIncome, byMonth });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  return router;
}