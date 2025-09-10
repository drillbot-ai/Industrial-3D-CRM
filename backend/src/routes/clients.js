// backend/src/routes/clients.js
import { Router } from "express";
import express from "express";
import path from "path";
import { readJson, writeJson, nextId } from "../util/db.js";

/**
 * Estructura esperada de un cliente:
 * {
 *   id: number,
 *   name: string,
 *   company: string,
 *   email: string,
 *   phone: string,
 *   address: string,
 *   city: string,
 *   state: string,
 *   zip: string,
 *   website: string,
 *   resale: {
 *     taxExempt: boolean,
 *     certificateUrl: string  // ruta relativa tipo /uploads/xxxx.pdf
 *   },
 *   notes?: string,
 *   createdAt: string (YYYY-MM-DD),
 *   updatedAt: string (YYYY-MM-DD)
 * }
 */

export default function clientsRouter(app) {
  const router = Router();
  const DATA = app.DATA_DIR || app;
  const FILE = path.join(DATA, "clients.json");

  async function load() {
    return (await readJson(FILE, [])) || [];
  }
  async function save(rows) {
    await writeJson(FILE, rows);
  }

  router.get("/", async (_req, res) => {
    const rows = await load();
    res.json(rows);
  });

  router.post("/", async (req, res) => {
    const rows = await load();

    const now = new Date().toISOString().slice(0, 10);
    const body = req.body || {};
    const id = nextId(rows);

    const row = {
      id,
      name: body.name || "",
      company: body.company || "",
      email: body.email || "",
      phone: body.phone || "",
      address: body.address || "",
      city: body.city || "",
      state: body.state || "",
      zip: body.zip || "",
      website: body.website || "",
      resale: {
        taxExempt: !!body?.resale?.taxExempt,
        certificateUrl: body?.resale?.certificateUrl || "",
      },
      notes: body.notes || "",
      createdAt: now,
      updatedAt: now,
    };

    rows.push(row);
    await save(rows);
    res.json(row);
  });

  router.put("/:id", async (req, res) => {
  const rows = await load();
  const idParam = req.params.id;
  const idx = rows.findIndex((r) => String(r.id) === String(idParam));
  if (idx === -1) {
    if (process.env.DEBUG_CLIENTS) console.warn('[clients:update] not found id', idParam, 'rows ids=', rows.map(r=>r.id));
    return res.status(404).json({ error: "Client not found" });
  }

    const now = new Date().toISOString().slice(0, 10);
    const body = req.body || {};
    const prev = rows[idx];

    rows[idx] = {
      ...prev,
      name: body.name ?? prev.name,
      company: body.company ?? prev.company,
      email: body.email ?? prev.email,
      phone: body.phone ?? prev.phone,
      address: body.address ?? prev.address,
      city: body.city ?? prev.city,
      state: body.state ?? prev.state,
      zip: body.zip ?? prev.zip,
      website: body.website ?? prev.website,
      resale: {
        taxExempt: body?.resale?.taxExempt ?? prev?.resale?.taxExempt ?? false,
        certificateUrl:
          body?.resale?.certificateUrl ??
          prev?.resale?.certificateUrl ??
          "",
      },
      notes: body.notes ?? prev.notes ?? "",
      updatedAt: now,
    };

    await save(rows);
    res.json(rows[idx]);
  });

  router.delete("/:id", async (req, res) => {
    const rows = await load();
    const id = Number(req.params.id);
    const next = rows.filter((r) => r.id !== id);
    if (next.length === rows.length)
      return res.status(404).json({ error: "Client not found" });
    await save(next);
    res.json({ ok: true });
  });

  return router;
}
