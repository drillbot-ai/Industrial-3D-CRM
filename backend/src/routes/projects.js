// backend/src/routes/projects.js
import { Router } from "express";
import path from "path";
import { readJson, writeJson, nextId } from "../util/db.js";

export default function projectsRouter(app) {
  const DATA = app.get("DATA_DIR");
  const FILE = path.join(DATA, "projects.json");
  const r = Router();

  r.get("/", async (_req, res) => res.json(await readJson(FILE, [])));
  r.post("/", async (req, res) => {
    const list = await readJson(FILE, []);
    const proj = { id: nextId(list), ...req.body };
    list.push(proj);
    await writeJson(FILE, list);
    res.json(proj);
  });
  r.put("/:id", async (req, res) => {
    const id = Number(req.params.id);
    const list = await readJson(FILE, []);
    const i = list.findIndex(x => x.id === id);
    if (i === -1) return res.status(404).end();
    list[i] = { ...list[i], ...req.body, id };
    await writeJson(FILE, list);
    res.json(list[i]);
  });
  r.delete("/:id", async (req, res) => {
    const id = Number(req.params.id);
    const list = await readJson(FILE, []);
    await writeJson(FILE, list.filter(x => x.id !== id));
    res.json({ ok: true });
  });

  return r;
}
