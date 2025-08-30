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
      const totalSales = invoices.reduce((s, inv) => s + (Number(inv.total) || 0), 0);
      const totalPurchases = purchases.reduce((s, p) => s + (Number(p.total) || 0), 0);
      const openOrders = orders.filter((o) => !o.status || o.status !== "Completed");
      // Prepare Gantt tasks from orders, including estimate number, client, status, and link
      const tasks = openOrders.map((o) => {
        const start = new Date(o.startDate || o.createdAt || o.date || Date.now());
        const end = o.dueDate ? new Date(o.dueDate) : new Date(start.getTime() + 6 * 7 * 24 * 60 * 60 * 1000); // default 6 weeks
        // Find estimate and client info
        const est = estimates.find(e => String(e.id) === String(o.estimateId) || String(e.number) === String(o.estimateNumber));
        const client = est ? clients.find(c => String(c.id) === String(est.clientId)) : null;
        return {
          id: o.id,
          number: o.number, // <-- número real de la orden (WO- o PU-)
          estimate: est?.id || o.estimateId || o.estimateNumber || `Order ${o.id}`,
          estimateNumber: est?.number || o.estimateNumber || `Order ${o.id}`,
          client: client?.name || o.clientName || "",
          title: o.title || est?.title || `Order ${o.id}`,
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          status: o.status || "Pending",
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
        },
        totals: {
          sales: totalSales,
          purchases: totalPurchases,
        },
        openOrders: openOrders.length,
        tasks,
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  return router;
}