// backend/src/routes/purchases.js
//
// Router for tracking purchases of components or supplies.  Each
// purchase record stores the component identifier (if any), a human
// readable name snapshot, quantity purchased, unit price, vendor and
// date.  This module exposes CRUD endpoints for managing the
// purchase history.

import { Router } from "express";
import path from "path";
import { readJson, writeJson, nextId } from "../util/db.js";

export default function purchasesRouter({ DATA_DIR }) {
  const router = Router();
  const FILE = path.join(DATA_DIR, "purchases.json");
  async function readList() {
    return (await readJson(FILE, [])) || [];
  }
  async function writeList(list) {
    await writeJson(FILE, list);
  }
  // GET / -> list all purchases
  router.get("/", async (_req, res) => {
    try {
      res.json(await readList());
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  // POST / -> create new purchase
  router.post("/", async (req, res) => {
    try {
      const payload = req.body || {};
      const list = await readList();
      const id = nextId(list);
      const purchase = {
        id,
  componentId: payload.componentId || null,
        componentName: payload.componentName || "",
        quantity: Number(payload.quantity) || 0,
        unitPrice: Number(payload.unitPrice) || 0,
        total: (Number(payload.quantity) || 0) * (Number(payload.unitPrice) || 0),
        vendor: payload.vendor || "",
        date: payload.date || new Date().toISOString(),
        notes: payload.notes || "",
  category: payload.category || "parts", // default category for tax grouping
        // New optional fields: uploaded invoice file path and external purchase link
        invoiceFile: payload.invoiceFile || "",
        purchaseLink: payload.purchaseLink || "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      list.push(purchase);
      await writeList(list);
      res.json(purchase);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  // PUT /:id -> update purchase
  router.put("/:id", async (req, res) => {
    try {
      const id = Number(req.params.id);
      const list = await readList();
      const idx = list.findIndex((x) => x.id === id);
      if (idx === -1) return res.status(404).json({ error: "Not found" });
      const p = req.body || {};
  const updated = {
        ...list[idx],
  ...p,
        id,
        total: (Number(p.quantity ?? list[idx].quantity) || 0) * (Number(p.unitPrice ?? list[idx].unitPrice) || 0),
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      await writeList(list);
      res.json(updated);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  // DELETE /:id -> remove purchase
  router.delete("/:id", async (req, res) => {
    try {
      const id = Number(req.params.id);
      const list = await readList();
      const next = list.filter((x) => x.id !== id);
      if (next.length === list.length) return res.status(404).json({ error: "Not found" });
      await writeList(next);
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  return router;
}