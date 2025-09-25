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
import purchaseOrdersRouter from "./routes/purchaseorders.js";
import vendorsRouter from "./routes/vendors.js";
import externalQuotesRouter from "./routes/externalquotes.js";
import receivedPickupRouter from "./routes/receivedpickup.js";
import ulserviceRouter from "./routes/ulservice.js";
import accountingRouter from "./routes/accounting.js";
import dashboardRouter from "./routes/dashboard.js";
import settingsRouter from "./routes/settings.js";
import adminRouter from "./routes/admin.js";
import samplesRouter from "./routes/samples.js";
import companyRouter from "../routes/company.js";
// Nota: import dinámico de puppeteer más abajo (después de configurar cache dir) para evitar descargas en ruta protegida.

// ===== Configuration (server | client mode) =====
// Reads ./config.json if present. Allows packaging a single executable that can act as server or client.
// Server mode: launches full backend + serves frontend.
// Client mode: opens the configured serverUrl in the default browser and exits (no local data writes to avoid conflicts).
let __APP_CONFIG = {};
try {
  const cfgPath = path.resolve(process.cwd(), 'config.json');
  if (fs.existsSync(cfgPath)) {
    __APP_CONFIG = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) || {};
  }
} catch (e) {
  console.error('Failed to read config.json:', e.message);
}
const MODE = (process.env.MODE || __APP_CONFIG.mode || 'server').toLowerCase();
console.log('[init] MODE =', MODE);
if (!['server','client'].includes(MODE)) {
  console.warn('Unknown MODE in config.json, defaulting to server');
}
if (MODE === 'client') {
  const serverUrl = __APP_CONFIG.serverUrl || process.env.SERVER_URL;
  if (!serverUrl) {
    console.error('Client mode requires serverUrl in config.json');
  } else {
    try {
      // Open default browser depending on platform
      const { exec } = await import('child_process');
      const url = serverUrl.replace(/\/$/, '');
      const cmd = process.platform === 'win32'
        ? `start "" "${url}"`
        : process.platform === 'darwin'
          ? `open "${url}"`
          : `xdg-open "${url}"`;
      exec(cmd, (err)=>{ if(err) console.error('Failed to open browser:', err.message); });
      console.log('Client mode: opening', url, 'and exiting.');
    } catch (e) {
      console.error('Failed launching browser in client mode:', e.message);
    }
  }
  // Exit early: do not start Express / write any data.
  // (If offline client behavior is later required, adapt here.)
  // Using setTimeout to allow async exec spawn before exit when packaged.
  setTimeout(()=> process.exit(0), 300);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure Puppeteer cache dir is writable when installed under Program Files (Windows)
try {
  if (process.platform === 'win32') {
    const cwd = process.cwd();
    if (/Program Files/i.test(cwd)) {
      const local = process.env.LOCALAPPDATA || process.env.TEMP || './';
      const cacheDir = path.join(local, 'CRMApp', 'chromium-cache');
      fs.mkdirSync(cacheDir, { recursive: true });
      if (!process.env.PUPPETEER_CACHE_DIR) process.env.PUPPETEER_CACHE_DIR = cacheDir;
      if (!process.env.PUPPETEER_CONFIG) {
        // Newer Puppeteer uses JSON config; setting env is enough for download path.
      }
      console.log('[init] Puppeteer cache directory:', process.env.PUPPETEER_CACHE_DIR);
    }
  }
} catch(e) { console.warn('[init] Failed to setup Puppeteer cache dir:', e.message); }

const app = express();

const PORT = process.env.PORT || __APP_CONFIG.port || 4000;
const DATA_DIR = process.env.DATA_DIR || __APP_CONFIG.dataDir || path.join(__dirname, "../data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const PUBLIC_DIR = path.join(__dirname, 'public');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
// PUBLIC_DIR is optional – created during release build when frontend is bundled
if(!fs.existsSync(PUBLIC_DIR)){
  try { fs.mkdirSync(PUBLIC_DIR, { recursive: true }); } catch {}
}

app.set("DATA_DIR", DATA_DIR);

app.use(cors());
// Global minimal request logger (diagnóstico 404)
app.use((req,res,next)=>{ console.log('[req]', req.method, req.url); next(); });
app.use(express.json({ limit: "10mb" }));
app.use("/uploads", express.static(UPLOADS_DIR));
app.use("/api/uploads", express.static(UPLOADS_DIR));
if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR));
}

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
app.use("/api/vendors",    vendorsRouter({ DATA_DIR }));
// Purchase Orders (external) main API + convenience alias without /api for tools that omit prefix
app.use("/api/purchaseorders", purchaseOrdersRouter({ DATA_DIR }));
app.use("/purchaseorders", purchaseOrdersRouter({ DATA_DIR }));
app.use("/api/externalquotes", externalQuotesRouter(app));
app.use("/api/receivedpickup", receivedPickupRouter({ DATA_DIR }));
app.use("/api/accounting", accountingRouter({ DATA_DIR }));
app.use("/api/dashboard",  dashboardRouter({ DATA_DIR }));
app.use("/api/samples",    samplesRouter({ DATA_DIR }));
app.use("/api/company",    companyRouter(app));
// Attach settings router but intercept PUT to trigger backup reconfigure
app.use("/api/settings", (req,res,next)=> settingsRouter(app)(req,res,next));
app.use("/api/admin",      adminRouter(app));
app.use("/api/ulservice", ulserviceRouter);
// Numbering preview endpoint (centralizado) – devuelve el próximo número sin crear registro
import { generateNextNumber } from "./util/numbering.js";
app.get('/api/numbering/next', async (req,res)=> {
  try {
    const type = String(req.query.type||'').toLowerCase();
    if(!type) return res.status(400).json({ error:'Missing type param' });
    const DATA_DIR = app.get('DATA_DIR');
    const map = {
      estimate: { file: 'estimates.json', key:'estimates' },
      estimates:{ file: 'estimates.json', key:'estimates' },
      invoice:  { file: 'invoices.json', key:'invoices' },
      invoices: { file: 'invoices.json', key:'invoices' },
      workorder:{ file: 'orders.json', key:'workOrders', filter: it=> it.type==='Work Order' },
      workorders:{ file: 'orders.json', key:'workOrders', filter: it=> it.type==='Work Order' },
      pickup:   { file: 'orders.json', key:'pickups', filter: it=> it.type==='Pick Up' },
      pickups:  { file: 'orders.json', key:'pickups', filter: it=> it.type==='Pick Up' },
      order:    { file: 'orders.json', key:'workOrders', filter: it=> it.type==='Work Order' },
      ul:       { file: 'ulservice.json', key:'ul' },
      purchaseorder: { file: 'purchaseorders.json', key:'purchaseOrders' },
      purchaseorders:{ file: 'purchaseorders.json', key:'purchaseOrders' }
    };
    const cfg = map[type];
    if(!cfg) return res.status(400).json({ error:'Unsupported type' });
    const list = await readJson(path.join(DATA_DIR, cfg.file), []);
    const settings = await readJson(path.join(DATA_DIR,'settings.json'), {});
    const numCfg = settings?.numbering?.[cfg.key];
    if(!numCfg || typeof numCfg!=='object') {
      return res.json({ next: null, configured:false });
    }
    const next = generateNextNumber(list, numCfg, cfg.filter);
    res.json({ next, configured:true });
  } catch(e){
    res.status(500).json({ error: e.message });
  }
});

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

// Render Word (.doc) – máximo parecido al HTML original (sin conversión a DOCX)
app.post('/api/render/word', async (req, res) => {
  try {
    const { html, title = 'Document' } = req.body || {};
    if (!html) return res.status(400).json({ error: 'Missing html' });
    const safe = title.replace(/[^a-z0-9._-]+/gi,'_') || 'document';
    const docHtml = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${title}</title><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]--><style>body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;} table{border-collapse:collapse;} td,th{border:1px solid #444;padding:4px;} img{max-width:100%;}</style></head><body>${html}</body></html>`;
    res.status(200)
      .set({
        'Content-Type':'application/msword; charset=utf-8',
        'Content-Disposition':`attachment; filename="${safe}.doc"`,
        'Cache-Control':'no-store'
      })
      .send(docHtml);
  } catch(e){
    console.error('WORD render error', e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/render/pdf', async (req, res) => {
  try {
  const { html, title = 'Document', emulate = 'screen', format = 'A4', fullBleed = false, simple = false } = req.body || {};
    if (!html) return res.status(400).json({ error: 'Missing html' });
    // Importar puppeteer aquí para asegurar que variables de entorno de cache ya están establecidas
    const puppeteer = (await import('puppeteer')).default;
    console.log('[pdf] cacheDir=', process.env.PUPPETEER_CACHE_DIR || 'default', 'cwd=', process.cwd());
    let browser;
    const launchOpts = { headless: true };
    // Fallback: si no existe el Chromium descargado intentar Edge o Chrome del sistema
    if (process.platform === 'win32') {
      const cand = [];
      const pf = process.env['PROGRAMFILES'] || 'C\\\\Program Files';
      const pfx = process.env['PROGRAMFILES(X86)'] || 'C\\\\Program Files (x86)';
      cand.push(path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      cand.push(path.join(pfx, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      cand.push(path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      cand.push(path.join(pfx, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      const found = cand.find(p => { try { return fs.existsSync(p); } catch { return false; } });
      if (found) {
        launchOpts.executablePath = found;
        console.log('[pdf] Using system browser executable:', found);
      } else {
        console.log('[pdf] No system Edge/Chrome found, relying on bundled Chromium (if present)');
      }
    }
    try {
      browser = await puppeteer.launch(launchOpts);
    } catch(launchErr){
      console.error('[pdf] launch error', launchErr);
      return res.status(500).json({ error: 'Launch failed: ' + launchErr.message });
    }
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
      try { await browser?.close(); } catch {}
    }
  } catch (e) {
    console.error('PDF render error', e.stack || e);
    res.status(500).json({ error: 'PDF error: ' + e.message });
  }
});

/** ===== Utilidades ===== */
app.post("/api/admin/reset", async (_req, res) => {
  const files = [
    "clients.json","contacts.json","components.json","products.json",
    "estimates.json","orders.json","invoices.json","projects.json","purchases.json","purchaseorders.json",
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

// Debug route map (no sensible data) – list registered HTTP methods & paths
app.get('/api/__routes', (_req,res)=> {
  const out = [];
  function collect(stack, prefix='') {
    stack.forEach(l => {
      if (l.route && l.route.path) {
        const methods = Object.keys(l.route.methods).filter(m=> l.route.methods[m]).join(',').toUpperCase();
        out.push({ method: methods, path: prefix + l.route.path });
      } else if (l.name === 'router' && l.handle?.stack) {
        const base = l.regexp && l.regexp.source !== '^\\/?$' ? (l.regexp.source
          .replace('^\\','')
          .replace('(?=\\/|$)','')
          .replace('\\/?','')
          .replace('\\/','/')) : '';
        collect(l.handle.stack, base.startsWith('/')? base: ('/' + base));
      }
    });
  }
  collect(app._router.stack);
  res.json(out.sort((a,b)=> a.path.localeCompare(b.path) || a.method.localeCompare(b.method)));
});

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

// Global error handling for debugging
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err);
  console.error('Stack:', err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('UNHANDLED REJECTION at:', promise, 'reason:', reason);
});

// Express error handler middleware
app.use((err, req, res, next) => {
  console.error('EXPRESS ERROR:', err);
  console.error('Stack:', err.stack);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
  if (fs.existsSync(PUBLIC_DIR)) {
    console.log(`Serving frontend from ${PUBLIC_DIR}`);
  } else {
    console.log('No built frontend found (public/ empty). Run build_release script to bundle frontend.');
  }
});

// SPA fallback – serve index.html for non-API GET requests (after server start so routes take precedence)
app.use((req,res,next)=>{
  if(req.method==='GET' && !req.path.startsWith('/api/') && !req.path.startsWith('/uploads/') && fs.existsSync(path.join(PUBLIC_DIR,'index.html'))){
    return res.sendFile(path.join(PUBLIC_DIR,'index.html'));
  }
  next();
});

// Final 404 (diagnóstico)
app.use((req,res)=> {
  console.log('[404]', req.method, req.url);
  res.status(404).json({ error: 'Not found', path: req.url });
});
