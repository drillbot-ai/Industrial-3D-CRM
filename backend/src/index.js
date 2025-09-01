// backend/src/index.js
import { initAutoBackup, reconfigureAutoBackup } from "./backup.js";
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
import externalQuotesRouter from "./routes/externalquotes.js";
import receivedPickupRouter from "./routes/receivedpickup.js";
import ulserviceRouter from "./routes/ulservice.js";
import accountingRouter from "./routes/accounting.js";
import dashboardRouter from "./routes/dashboard.js";
import settingsRouter from "./routes/settings.js";
import adminRouter from "./routes/admin.js";
import samplesRouter from "./routes/samples.js";
import puppeteer from "puppeteer";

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
app.use("/api/externalquotes", externalQuotesRouter(app));
app.use("/api/receivedpickup", receivedPickupRouter({ DATA_DIR }));
app.use("/api/accounting", accountingRouter({ DATA_DIR }));
app.use("/api/dashboard",  dashboardRouter({ DATA_DIR }));
app.use("/api/samples",    samplesRouter({ DATA_DIR }));
// Attach settings router but intercept PUT to trigger backup reconfigure
app.use("/api/settings", (req,res,next)=> settingsRouter(app)(req,res,next));
app.use("/api/admin",      adminRouter(app));
app.use("/api/ulservice", ulserviceRouter);

/** ===== Generic HTML -> (HTML/PDF) render ===== */
app.post('/api/render/html', async (req, res) => {
  try {
    const { html, title = 'Document' } = req.body || {};
    if (!html) return res.status(400).json({ error: 'Missing html' });
    res.setHeader('Content-Type','text/html');
    // Wrap to ensure full HTML doc & preserve provided markup untouched inside body
    res.send(`<!doctype html><html><head><meta charset='utf-8'><title>${title}</title></head><body>${html}</body></html>`);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/render/pdf', async (req, res) => {
  try {
  const { html, title = 'Document', emulate = 'screen', format = 'A4', fullBleed = false, simple = false } = req.body || {};
    if (!html) return res.status(400).json({ error: 'Missing html' });
    const browser = await puppeteer.launch();
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1300, height: 1800, deviceScaleFactor: 2 });
      const full = /<html[\s>]/i.test(html)
        ? html
        : `<!doctype html><html><head><meta charset='utf-8'><title>${title}</title></head><body>${html}</body></html>`;
      // Modo simple: más rápido (solo espera networkidle0)
      if (simple) {
        await page.setContent(full, { waitUntil:'domcontentloaded' });
      } else {
        await page.setContent(full, { waitUntil:'networkidle0' });
        if (emulate) await page.emulateMediaType(emulate);
        try { await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve())); } catch {}
        try { await page.evaluate(async () => { const imgs=[...document.images]; await Promise.all(imgs.map(i=> i.complete && i.naturalWidth>0 ? Promise.resolve() : new Promise(r=>{i.addEventListener('load',r,{once:true}); i.addEventListener('error',r,{once:true});}))); }); } catch {}
      }
      if (fullBleed) await page.addStyleTag({ content: '@page { margin:0; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }' });
      else await page.addStyleTag({ content: 'body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }' });
      const pdf = await page.pdf({
        format,
        printBackground:true,
        margin: fullBleed ? { top:'0', right:'0', bottom:'0', left:'0' } : { top:'18mm', right:'12mm', bottom:'18mm', left:'12mm' }
      });
      res.status(200)
        .set({
          'Content-Type':'application/pdf',
          'Content-Disposition':`inline; filename="${title.replace(/[^a-z0-9._-]+/gi,'_')}.pdf"`,
          'Cache-Control':'no-store'
        })
        .end(pdf);
    } finally {
      await browser.close();
    }
  } catch (e) {
    console.error('PDF render error', e);
    res.status(500).json({ error: e.message });
  }
});

/** ===== Utilidades ===== */
app.post("/api/admin/reset", async (_req, res) => {
  const files = [
    "clients.json","contacts.json","components.json","products.json",
    "estimates.json","orders.json","invoices.json","projects.json","purchases.json",
  "receivedpickup.json",
  ];
  for (const f of files) await writeJson(path.join(DATA_DIR, f), []);
  await writeJson(path.join(DATA_DIR, "settings.json"), {
    company: { name:"", legalName:"", email:"", phone:"", website:"", address:"", city:"", state:"", zip:"", logoUrl:"", notes:"" },
    terms: { estimate:"", invoice:"", order:"" },
    tax: { defaultRate: 0.08875 },
  banking: { accountName:"", accountNumber:"", routingNumber:"", swift:"", iban:"" },
  modules: { externalquotes: true },
  });
  res.json({ ok: true });
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Provide settings access function for backup module
const settingsFilePath = path.join(DATA_DIR, 'settings.json');
async function loadSettingsFile(){
  try { const raw = await readJson(settingsFilePath, {}); return raw; } catch { return {}; }
}
initAutoBackup(loadSettingsFile);

// Monkey-patch response for settings PUT to trigger reconfigure (simple approach)
const originalSettingsRouter = settingsRouter(app);
app._router.stack = app._router.stack.filter(l=> !(l?.route?.path === '/' && l?.name?.includes('settings')));
app.use('/api/settings', (req,res,next)=> originalSettingsRouter(req,res, async (err)=> {
  if (!err && req.method === 'PUT') {
    setTimeout(()=> reconfigureAutoBackup().catch(console.error), 50);
  }
  next(err);
}));

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
