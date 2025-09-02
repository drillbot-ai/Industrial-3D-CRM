// backend/src/routes/products.js
import { Router } from "express";
import path from "path";
import { readJson, writeJson, nextId } from "../util/db.js";

/**
 * Router for products.  Accepts either an Express app (for backward
 * compatibility) or an object containing DATA_DIR.  When an app is
 * provided the DATA_DIR is read via app.get("DATA_DIR"); otherwise
 * the passed DATA_DIR property is used directly.
 */
export default function productsRouter(arg) {
  const DATA = arg?.get ? arg.get("DATA_DIR") : arg.DATA_DIR;
  const FILE = path.join(DATA, "products.json");
  const r = Router();

  // Product shape:
  // { id, name, sku, price, imageUrl, specs: { shape, dims, voltage, wattage, sockets, bulbsIncluded, finish, weight }, bom: [{componentId, type, qtyPerFt}] }

  r.get("/", async (_req, res) => res.json(await readJson(FILE, [])));

  // Get single product by id
  r.get("/:id", async (req, res) => {
    const idParam = req.params.id;
    const list = await readJson(FILE, []);
    const found = list.find(p => String(p.id) === String(idParam));
    if (!found) return res.status(404).json({ error: "Not found" });
    res.json(found);
  });

  r.post("/", async (req, res) => {
    const list = await readJson(FILE, []);
    const id = nextId(list);
    const product = { id, bom: [], specs: {}, ...req.body };
    list.push(product);
    await writeJson(FILE, list);
    res.json(product);
  });

  r.put("/:id", async (req, res) => {
    const idParam = req.params.id;
    const list = await readJson(FILE, []);
    const i = list.findIndex(x => String(x.id) === String(idParam));
    if (i === -1) return res.status(404).json({ error: "Not found" });
    // Preserve original id type (number) instead of overwriting with string
    const currentId = list[i].id;
    list[i] = { ...list[i], ...req.body, id: currentId };
    await writeJson(FILE, list);
    res.json(list[i]);
  });

  r.delete("/:id", async (req, res) => {
    const idParam = req.params.id;
    const list = await readJson(FILE, []);
    const next = list.filter(x => String(x.id) !== String(idParam));
    if (next.length === list.length) return res.status(404).json({ error: "Not found" });
    await writeJson(FILE, next);
    res.json({ ok: true });
  });

  return r;
}
