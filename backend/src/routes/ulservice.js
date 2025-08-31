// backend/src/routes/ulservice.js
import express from "express";
import path from "path";
import fs from "fs-extra";

const router = express.Router();
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const UL_FILE = path.join(DATA_DIR, "ulservice.json");

// Get all UL Service items
router.get("/", async (_req, res) => {
  const items = await fs.readJson(UL_FILE).catch(() => []);
  res.json(items);
});

// Add new UL Service item (with numbering support)
router.post("/", async (req, res) => {
  const items = await fs.readJson(UL_FILE).catch(() => []);
  // Load settings for numbering if exists
  let settings = {};
  try { settings = await fs.readJson(path.join(DATA_DIR, 'settings.json')); } catch {}
  const cfg = settings?.numbering?.ul || { prefix:'UL', year:true, pad:3, startAt:1 };
  const now = new Date();
  const y = now.getFullYear();
  const basePref = cfg.year ? `${cfg.prefix}-${y}-` : `${cfg.prefix}-`;
  const seqs = items
    .filter(it => String(it.number||"").startsWith(basePref))
    .map(it => Number(String(it.number).split('-').pop()))
    .filter(n => Number.isFinite(n));
  let nextSeq = (seqs.length ? Math.max(...seqs)+1 : Number(cfg.startAt||1));
  if (nextSeq < Number(cfg.startAt||1)) nextSeq = Number(cfg.startAt||1);
  const padded = String(nextSeq).padStart(Number(cfg.pad||3), '0');
  let number;
  if (!cfg.prefix && !cfg.year) number = padded; else if (!cfg.prefix && cfg.year) number = `${y}-${padded}`; else if (cfg.prefix && !cfg.year) number = `${cfg.prefix}-${padded}`; else number = `${cfg.prefix}-${y}-${padded}`;
  const nextId = 7225 + items.length;
  const item = { id: nextId, number, date: now.toISOString().slice(0,10), ...req.body };
  items.push(item);
  await fs.writeJson(UL_FILE, items, { spaces: 2 });
  res.json(item);
});

// Update UL Service item
router.put("/:id", async (req, res) => {
  const items = await fs.readJson(UL_FILE).catch(() => []);
  const idx = items.findIndex(i => i.id == req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Not found" });
  items[idx] = { ...items[idx], ...req.body };
  await fs.writeJson(UL_FILE, items, { spaces: 2 });
  res.json(items[idx]);
});

// Delete UL Service item
router.delete("/:id", async (req, res) => {
  let items = await fs.readJson(UL_FILE).catch(() => []);
  items = items.filter(i => i.id != req.params.id);
  await fs.writeJson(UL_FILE, items, { spaces: 2 });
  res.json({ ok: true });
});

export default router;
