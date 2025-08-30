import { Router } from "express";
import fse from "fs-extra";
import path from "path";
import { nanoid } from "nanoid";

export default function makeCrudRouter(collection, { DATA_DIR }) {
  const router = Router();
  const file = path.join(DATA_DIR, `${collection}.json`);

  const load = async () =>
    (await fse.pathExists(file)) ? JSON.parse(await fse.readFile(file, "utf8")) : [];

  const save = (arr) => fse.outputFile(file, JSON.stringify(arr, null, 2));

  router.get("/", async (_req, res) => res.json(await load()));

  router.post("/", async (req, res) => {
    const arr = await load();
    const doc = { id: nanoid(10), createdAt: new Date().toISOString(), ...req.body };
    arr.push(doc);
    await save(arr);
    res.json(doc);
  });

  router.put("/:id", async (req, res) => {
    const arr = await load();
    const idx = arr.findIndex((x) => x.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "not found" });
    arr[idx] = { ...arr[idx], ...req.body, id: arr[idx].id };
    await save(arr);
    res.json(arr[idx]);
  });

  router.delete("/:id", async (req, res) => {
    const arr = await load();
    const idx = arr.findIndex((x) => x.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "not found" });
    const [removed] = arr.splice(idx, 1);
    await save(arr);
    res.json(removed);
  });

  return router;
}
