// backend/src/routes/settings.js
import { Router } from "express";
import path from "path";
import { readJson, writeJson } from "../util/db.js";

export default function settingsRouter(app) {
  const DATA = app.get("DATA_DIR");
  const FILE = path.join(DATA, "settings.json");

  const r = Router();

  r.get("/", async (_req, res) => {
    const def = { brand: "LUNVYR", brandColor: "#111827", taxRateNYC: 0.08875,
      backgroundColor:'#f8fafc', surfaceColor:'#ffffff', textColor:'#111111', textMutedColor:'#4b5563', borderColor:'#e5e7eb',
      fontTitle:'"Cinzel", serif', fontSubtitle:'"Cinzel", serif', fontBody:'system-ui, sans-serif', fontAccent:'"Cinzel", serif'
    };
    const data = await readJson(FILE, def);
    res.json(data);
  });

  r.put("/", async (req, res) => {
    const prev = await readJson(FILE, {});
    const next = { ...prev, ...req.body };
    await writeJson(FILE, next);
    res.json(next);
  });

  return r;
}
