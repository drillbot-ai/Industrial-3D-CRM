// backend/src/routes/components.js
import { Router } from "express";
import path from "path";
import { readJson, writeJson, nextId } from "../util/db.js";

/**
 * Router for components.  Accepts either an Express app (for backward
 * compatibility) or an object containing DATA_DIR.  When an app is
 * provided the DATA_DIR is read via app.get("DATA_DIR"); otherwise
 * the passed DATA_DIR property is used directly.
 */
export default function componentsRouter(arg) {
  const DATA = arg?.get ? arg.get("DATA_DIR") : arg.DATA_DIR;
  const FILE = path.join(DATA, "components.json");
  const r = Router();

  r.get("/", async (_req, res) => res.json(await readJson(FILE, [])));

  r.post("/", async (req, res) => {
    const list = await readJson(FILE, []);
    const id = nextId(list);
    const component = { id, ...req.body }; // name, type, cost, supplier, byFt, imageUrl, supplierUrl
    list.push(component);
    await writeJson(FILE, list);
    res.json(component);
  });

  r.put("/:id", async (req, res) => {
    const idParam = req.params.id;
    const list = await readJson(FILE, []);
    const i = list.findIndex(x => String(x.id) === String(idParam));
    if (i === -1) return res.status(404).json({ error: "Not found" });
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
