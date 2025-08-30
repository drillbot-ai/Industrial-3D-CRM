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

  r.post("/", async (req, res) => {
    const list = await readJson(FILE, []);
    const id = nextId(list);
    const product = { id, bom: [], specs: {}, ...req.body };
    list.push(product);
    await writeJson(FILE, list);
    res.json(product);
  });

  r.put("/:id", async (req, res) => {
  const id = req.params.id;
  const list = await readJson(FILE, []);
  const i = list.findIndex(x => x.id === id);
  if (i === -1) return res.status(404).end();
  list[i] = { ...list[i], ...req.body, id };
  await writeJson(FILE, list);
  res.json(list[i]);
  });

  r.delete("/:id", async (req, res) => {
  const id = req.params.id;
  const list = await readJson(FILE, []);
  await writeJson(FILE, list.filter(x => x.id !== id));
  res.json({ ok: true });
  });

  return r;
}
