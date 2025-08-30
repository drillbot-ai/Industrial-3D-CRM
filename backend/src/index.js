// backend/src/index.js
import { startAutoBackup } from "./backup.js";
import express from "express";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

import { readJson, writeJson } from "./util/db.js";

import clientsRouter from "./routes/clients.js";
import contactsRouter from "./routes/contacts.js";
import componentsRouter from "./routes/components.js";
import productsRouter from "./routes/products.js";
import estimatesRouter from "./routes/estimates.js";
import ordersRouter from "./routes/orders.js";
import invoicesRouter from "./routes/invoices.js";
import projectsRouter from "./routes/projects.js";
import purchasesRouter from "./routes/purchases.js";
import ulserviceRouter from "./routes/ulservice.js";
import accountingRouter from "./routes/accounting.js";
import dashboardRouter from "./routes/dashboard.js";
import settingsRouter from "./routes/settings.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const PORT = process.env.PORT || 4000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "../data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.set("DATA_DIR", DATA_DIR);

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use("/uploads", express.static(UPLOADS_DIR));
app.use("/api/uploads", express.static(UPLOADS_DIR));

/** ===== Subida de archivos ===== */
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ts = Date.now();
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${ts}-${safe}`);
  },
});
const upload = multer({ storage });

// Ruta nueva/canónica
app.post("/api/files", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Missing file" });
  const url = `/uploads/${req.file.filename}`;
  res.json({ url, path: url, filename: req.file.filename });
});

// Alias legacy para compatibilidad con front antiguos (tu caso actual)
app.post("/api/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Missing file" });
  const url = `/uploads/${req.file.filename}`;
  res.json({ url, path: url, filename: req.file.filename });
});

/** ===== Routers ===== */
app.use("/api/clients",    clientsRouter({ DATA_DIR }));
app.use("/api/contacts",   contactsRouter({ DATA_DIR }));
app.use("/api/components", componentsRouter({ DATA_DIR }));
app.use("/api/products",   productsRouter({ DATA_DIR }));
app.use("/api/estimates",  estimatesRouter({ DATA_DIR }));
app.use("/api/orders",     ordersRouter(app));
app.use("/api/invoices",   invoicesRouter(app));
app.use("/api/projects",   projectsRouter(app));
app.use("/api/purchases",  purchasesRouter({ DATA_DIR }));
app.use("/api/accounting", accountingRouter({ DATA_DIR }));
app.use("/api/dashboard",  dashboardRouter({ DATA_DIR }));
app.use("/api/settings",   settingsRouter(app));
app.use("/api/ulservice", ulserviceRouter);

/** ===== Utilidades ===== */
app.post("/api/admin/reset", async (_req, res) => {
  const files = [
    "clients.json","contacts.json","components.json","products.json",
    "estimates.json","orders.json","invoices.json","projects.json","purchases.json",
  ];
  for (const f of files) await writeJson(path.join(DATA_DIR, f), []);
  await writeJson(path.join(DATA_DIR, "settings.json"), {
    company: { name:"", legalName:"", email:"", phone:"", website:"", address:"", city:"", state:"", zip:"", logoUrl:"", notes:"" },
    terms: { estimate:"", invoice:"", order:"" },
    tax: { defaultRate: 0.08875 },
    banking: { accountName:"", accountNumber:"", routingNumber:"", swift:"", iban:"" },
  });
  res.json({ ok: true });
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
  startAutoBackup();
});
