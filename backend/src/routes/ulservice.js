// backend/src/routes/ulservice.js
import express from "express";
import path from "path";
import fs from "fs-extra";
import { generateNextNumber } from "../util/numbering.js";
import { formatDateOut } from "../util/dateFormat.js";
import { fontAssets, resolveFonts, resolveColorVars } from "../util/typography.js";

const router = express.Router();
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const UL_FILE = path.join(DATA_DIR, "ulservice.json");

// Helper load
async function loadAll(){
  return await fs.readJson(UL_FILE).catch(() => []);
}

// Get all UL Service items (items + visit markers)
router.get("/", async (_req, res) => {
  const items = await loadAll();
  res.json(items);
});

// Add new UL Service item (with numbering support)
router.post("/", async (req, res) => {
  try {
    const items = await loadAll();
    let settings = {};
    try { settings = await fs.readJson(path.join(DATA_DIR, 'settings.json')); } catch {}
    const cfg = settings?.numbering?.ul || { prefix:'UL', year:true, pad:3, startAt:1 };
    const now = new Date();
    // Allow client to explicitly pass a number (e.g., migrated record) – otherwise generate.
    let number = (req.body && req.body.number ? String(req.body.number).trim() : "");
    if(!number) number = generateNextNumber(items, cfg);
    const nextId = 7225 + items.length;
    const item = { id: nextId, type:'item', number, date: now.toISOString().slice(0,10), ...req.body, number };
    items.push(item);
    await fs.writeJson(UL_FILE, items, { spaces: 2 });
    res.json(item);
  } catch(e){
    res.status(500).json({ error: e.message });
  }
});

// Log a field visit marker
router.post("/visit", async (req, res) => {
  try {
    const items = await loadAll();
    const nextId = 7225 + items.length;
    const now = new Date();
    const visit = { id: nextId, type:'visit', date: now.toISOString().slice(0,10), note: (req.body && req.body.note)||"" };
    items.push(visit);
    await fs.writeJson(UL_FILE, items, { spaces: 2 });
    res.json(visit);
  } catch(e){
    res.status(500).json({ error: e.message });
  }
});

// Update UL Service item
router.put("/:id", async (req, res) => {
  const items = await loadAll();
  const idx = items.findIndex(i => i.id == req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Not found" });
  items[idx] = { ...items[idx], ...req.body };
  await fs.writeJson(UL_FILE, items, { spaces: 2 });
  res.json(items[idx]);
});

// Delete UL Service item
router.delete("/:id", async (req, res) => {
  let items = await loadAll();
  items = items.filter(i => i.id != req.params.id);
  await fs.writeJson(UL_FILE, items, { spaces: 2 });
  res.json({ ok: true });
});

// Export HTML (all or since last visit)
router.get('/export/html', async (req,res)=>{
  try {
    const mode = req.query.mode === 'since-last-visit' ? 'since-last-visit' : 'all';
    const items = await loadAll();
    let estimates = []; try { estimates = await fs.readJson(path.join(DATA_DIR,'estimates.json')); } catch {}
    let clients = []; try { clients = await fs.readJson(path.join(DATA_DIR,'clients.json')); } catch {}
    let settings = {}; try { settings = await fs.readJson(path.join(DATA_DIR,'settings.json')); } catch {}

    // Filter block (since last visit)
    let filtered = items.slice();
    if(mode==='since-last-visit'){
      for(let i=items.length-1;i>=0;i--){ if(items[i].type==='visit'){ filtered = items.slice(i+1); break; } }
    }

    const { titleFont, bodyFont, subtitleFont, accentFont } = resolveFonts(settings);
    const colors = resolveColorVars(settings);
    // Counts strictly based on what will be rendered as item rows (exclude visit markers)
  // Treat every non-visit entry as an item row (since we render a row for anything not type==='visit')
    const totalVisits = filtered.reduce((n,it)=> n + ((it && String(it.type).toLowerCase()==='visit')?1:0), 0);
    // Count ONLY rows that will actually display a UL # in first column: non-visit + has number/ulNumber
    const totalItems = filtered.reduce((n,it)=>{
      if(!it) return n;
      const isVisit = String(it.type||'').toLowerCase()==='visit';
      if(isVisit) return n;
      const num = (it.number || it.ulNumber || '').toString().trim();
      return n + (num ? 1 : 0);
    }, 0);

    const rowsHtml = filtered.map(it=>{
      if(it.type==='visit'){
        return `<tr class="visit-row"><td colspan="11">Field Visit – ${formatDateOut(it.date, settings)}</td></tr>`;
      }
      const est = estimates.find(e=> String(e.id)===String(it.estimateId));
      const client = est?.clientName || (est?.clientId ? (clients.find(c=> String(c.id)===String(est.clientId))?.name||'') : '');
      const sidemark = est?.sidemark || '';
      return `<tr>
        <td>${it.number||''}</td>
        <td>${formatDateOut(it.date, settings)}</td>
        <td>${client||''}</td>
        <td>${sidemark||''}</td>
        <td>${it.name||''}</td>
        <td>${it.categoria||''}</td>
        <td>${it.socket||''}</td>
        <td class="right">${it.qty||''}</td>
        <td>${it.wattage||''}</td>
        <td>${it.rated||''}</td>
        <td>${it.note||''}</td>
      </tr>`;
    }).join('');

    function cssBase(){ return `:root{--ink:${colors.textColor};--muted:${colors.textMutedColor};--line:${colors.borderColor};--brand:${colors.brandColor};--accent:${colors.accentColor};--bg:${colors.backgroundColor};--surface:${colors.surfaceColor};}
*{box-sizing:border-box}body{margin:0;font-family:${bodyFont};background:var(--bg);color:var(--ink);} .wrap{width:900px;margin:24px auto;padding:24px;background:var(--surface);}header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;border-bottom:2px solid var(--line);padding-bottom:16px;} .company-name{font-size:2.2rem;font-weight:900;letter-spacing:1px;font-family:${titleFont};color:var(--brand);} .doc-title{font-size:1.5rem;font-weight:700;font-family:${titleFont};color:var(--brand);} h3{margin:0 0 8px 0;font-size:14px;letter-spacing:.06em;text-transform:uppercase;font-family:${subtitleFont};color:var(--brand);} .grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px;} .card{border:1px solid var(--line);border-radius:12px;padding:14px;background:var(--surface);} table.items{width:100%;border-collapse:collapse;margin-top:20px;} table.items th,table.items td{border-bottom:1px solid var(--line);padding:6px 6px;vertical-align:top;font-size:12px;} table.items th{text-align:left;letter-spacing:.05em;text-transform:uppercase;font-size:11px;font-weight:600;font-family:${titleFont};color:var(--brand);} .muted{color:var(--muted);font-size:12px;} .badge{display:inline-block;padding:3px 10px;border-radius:999px;background:var(--accent);color:#fff;font-size:12px;font-family:${accentFont};letter-spacing:.05em;} .right{text-align:right} .visit-row td{background:#f5f5f5;font-weight:600;font-family:${accentFont};} footer{margin-top:32px;font-size:12px;color:var(--muted);border-top:1px solid var(--line);padding-top:16px;} @media print{.wrap{margin:0;padding:16px;} .card{page-break-inside:avoid;} }`; }

    const companyInfo = [settings.company||settings.legalName||'', [settings.addressLine1, settings.addressLine2].filter(Boolean).join(', '), [settings.city, settings.state, settings.zip].filter(Boolean).join(', '), settings.phone, settings.email, settings.website].filter(Boolean).join('<br>');

    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>UL Service Export</title>${fontAssets(settings)}<style>${cssBase()}</style></head><body><div class="wrap">
      <header>
        <div style="flex:1;min-width:220px;">
          ${settings.logoUrl?`<img src="${settings.logoUrl}" style="height:54px;object-fit:contain" />`:''}
          <div class="company-name" style="margin-top:8px;">${settings.company || settings.legalName || ''}</div>
        </div>
        <div style="text-align:right;min-width:220px;">
          <div class="doc-title">UL Service Export</div>
          <div style="margin-top:6px">Generated: <strong>${formatDateOut(new Date().toISOString(), settings)}</strong></div>
        </div>
      </header>
      <div class="grid">
  <div class="card"><h3>Company Info</h3><div style="font-size:12px;line-height:1.4;">${(settings.company||settings.legalName)?`<div style='font-weight:700;font-size:13px;'>${settings.company||settings.legalName}</div>`:''}${[settings.addressLine1, settings.addressLine2].filter(Boolean).length?`<div>${[settings.addressLine1, settings.addressLine2].filter(Boolean).join(', ')}</div>`:''}${[settings.city, settings.state, settings.zip].filter(Boolean).length?`<div>${[settings.city, settings.state, settings.zip].filter(Boolean).join(', ')}</div>`:''}${settings.phone?`<div>${settings.phone}</div>`:''}${settings.email?`<div>${settings.email}</div>`:''}${settings.website?`<div>${settings.website}</div>`:''}</div></div>
        <div class="card"><h3>Export Info</h3>
          <div style="font-size:13px;">Mode: <strong>${mode==='all'?'All Items':'Since Last Visit'}</strong></div>
          <div style="font-size:13px;margin-top:4px;">Items (shown): <strong>${totalItems}</strong></div>
          <div style="font-size:13px;margin-top:4px;">Visit markers: <strong>${totalVisits}</strong></div>
        </div>
      </div>
      <table class="items"><thead><tr>
        <th>UL #</th><th>Date</th><th>Client</th><th>Sidemark</th><th>Name</th><th>Category</th><th>Socket</th><th>Qty</th><th>Wattage</th><th>Rated</th><th>Note</th>
      </tr></thead><tbody>${rowsHtml || '<tr><td colspan="11" style="text-align:center;padding:20px">No data</td></tr>'}</tbody></table>
      <footer>End of UL Service Export.</footer>
    </div></body></html>`;
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.send(html);
  } catch(e){
    res.status(500).send(`<pre>Error generating export: ${e.message}</pre>`);
  }
});

export default router;
