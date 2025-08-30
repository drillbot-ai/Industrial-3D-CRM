// backend/src/routes/contacts.js
import express from "express";
import fse from "fs-extra";
import path from "path";

export default function contactsRouter({ DATA_DIR }) {
  const router = express.Router();
  const FILE = path.join(DATA_DIR, "contacts.json");

  async function readAll() {
    const ok = await fse.pathExists(FILE);
    if (!ok) return [];
    return fse.readJSON(FILE);
  }
  async function writeAll(list) {
    await fse.writeJSON(FILE, list, { spaces: 2 });
  }
  function nextId(list) {
    return (list.reduce((m, x) => Math.max(m, x.id || 0), 0) || 0) + 1;
  }

  // GET /api/contacts
  router.get("/", async (_req, res) => {
    const list = await readAll();
    res.json(list);
  });

  // POST /api/contacts
  router.post("/", async (req, res) => {
    const { name, role, email, clientId } = req.body || {};
    if (!name) return res.status(400).json({ error: "name required" });
    if (!clientId) return res.status(400).json({ error: "clientId required" });

    const list = await readAll();
    const item = {
      id: nextId(list),
      name,
      role: role || "",
      email: email || "",
      clientId,
      createdAt: new Date().toISOString(),
    };
    list.push(item);
    await writeAll(list);
    res.status(201).json(item);
  });

  // PUT /api/contacts/:id
  router.put("/:id", async (req, res) => {
    const id = Number(req.params.id);
    const list = await readAll();
    const idx = list.findIndex(x => x.id === id);
    if (idx === -1) return res.status(404).json({ error: "not found" });

    const { name, role, email, clientId } = req.body || {};
    list[idx] = {
      ...list[idx],
      ...(name !== undefined ? { name } : {}),
      ...(role !== undefined ? { role } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(clientId !== undefined ? { clientId } : {}),
      updatedAt: new Date().toISOString(),
    };
    await writeAll(list);
    res.json(list[idx]);
  });

  // DELETE /api/contacts/:id
  router.delete("/:id", async (req, res) => {
    const id = Number(req.params.id);
    const list = await readAll();
    const next = list.filter(x => x.id !== id);
    if (next.length === list.length) return res.status(404).json({ error: "not found" });
    await writeAll(next);
    res.json({ ok: true });
  });

  return router;
}
