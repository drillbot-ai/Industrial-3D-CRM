// backend/src/routes/orders.js
import { Router } from "express";
import path from "path";
import puppeteer from "puppeteer";
import { readJson, writeJson, nextId } from "../util/db.js";
import { generateNextNumber } from "../util/numbering.js";
import { fontAssets, resolveFonts, resolveColorVars } from "../util/typography.js";
import { formatDateOut } from "../util/dateFormat.js";

/**
 * Orders Router
 * Mantiene el CRUD existente + añade endpoints para HTML/PDF
 * basados en el estimate vinculado.
 *
 * HTML/PDF:
 *   - GET /api/orders/:id/work/html
 *   - GET /api/orders/:id/work/pdf
 *   - GET /api/orders/:id/pickup/html
 *   - GET /api/orders/:id/pickup/pdf
 *
 * CRUD existente:
 *   - GET /api/orders/
 *   - POST /api/orders/
 *   - PUT /api/orders/:id
 *   - DELETE /api/orders/:id
 */
export default function ordersRouter(app) {
  // === Paths base (respetando tu firma actual) ===
  const DATA = app.get("DATA_DIR");
  const FILE = path.join(DATA, "orders.json");
  const ESTIMATES_FILE = path.join(DATA, "estimates.json");
  const SETTINGS_FILE  = path.join(DATA, "settings.json");
  const CLIENTS_FILE   = path.join(DATA, "clients.json");

  const r = Router();

  // =========================
  // CRUD (SIN CAMBIOS DE LÓGICA)
  // =========================
  r.get("/", async (_req, res) => res.json(await readJson(FILE, [])));

  r.post("/", async (req, res) => {
    const list = await readJson(FILE, []);
    const now = new Date();
  // load settings for numbering
  let settings = {};
  try { settings = await readJson(SETTINGS_FILE, {}); } catch {}
  const cfgWO = settings?.numbering?.workOrders || { prefix:'WO', year:true, pad:3, startAt:1 };
  const cfgPU = settings?.numbering?.pickups    || { prefix:'PU', year:true, pad:3, startAt:1 };
  // priority: si no se manda, asigna siguiente disponible al final
  const maxPriority = list.reduce((m,o)=> Math.max(m, Number(o.priority)||0), 0);
  let order = { id: nextId(list), priority: (req.body.priority ?? (maxPriority + 1)), ...req.body };

    // Work Order: número, fechas
    if (order.type === "Work Order") {
      order.number = generateNextNumber(list, cfgWO, it => it.type === 'Work Order');
  // Start date: today (date-only). Due date: 4 weeks ahead (requested change from 8 weeks to 4).
  order.startDate = now.toISOString().slice(0,10);
  order.dueDate = new Date(now.getTime() + 4 * 7 * 24 * 60 * 60 * 1000).toISOString().slice(0,10);
  order.date = now.toISOString().slice(0,10);
    }

    // Pick Up: número, solo startDate
  if (order.type === "Pick Up") {
      order.number = generateNextNumber(list, cfgPU, it => it.type === 'Pick Up');
  order.startDate = now.toISOString().slice(0,10);
      order.dueDate = undefined;
      order.date = now.toISOString().slice(0,10);
    }

  // attach optional metadata
  order.sidemark = req.body.sidemark || order.sidemark || "";
  order.po = req.body.po || order.po || "";
  order.createdBy = req.body.createdBy || order.createdBy || "";

  // === Per-item Work Order logic ===
  // If creating a Work Order tied to a specific estimate item, enforce uniqueness (except closed orders)
  if (order.type === 'Work Order' && req.body.estimateId && (req.body.itemIndex || req.body.itemIndex === 0)) {
    const itemIndex = Number(req.body.itemIndex);
    if (Number.isNaN(itemIndex) || itemIndex < 0) {
      return res.status(400).json({ error: 'Invalid itemIndex' });
    }
    try {
      const estimates = await readJson(ESTIMATES_FILE, []);
      const est = estimates.find(e => String(e.id) === String(req.body.estimateId));
      if (!est) return res.status(400).json({ error: 'Estimate not found for itemIndex' });
      const items = Array.isArray(est.items) ? est.items : [];
      if (!items[itemIndex]) return res.status(400).json({ error: 'Item not found at itemIndex' });
      // Prevent another active (not Closed) work order for same estimate & itemIndex
      const dup = list.find(o => o.type === 'Work Order' && String(o.estimateId) === String(req.body.estimateId) && Number(o.itemIndex) === itemIndex && String(o.status).toLowerCase() !== 'closed');
      if (dup) return res.status(400).json({ error: 'A Work Order already exists for that item (close it first).' });
      order.itemIndex = itemIndex;
      // Snapshot the single item at creation so later estimate edits don't affect historical work order
      const snap = { ...items[itemIndex] };
      // Ensure an id on snapshot for downstream UI (if missing)
      if (!snap.id) snap.id = `estitem-${itemIndex}`;
      order.items = [ snap ];
    } catch (e) {
      return res.status(500).json({ error: 'Failed loading estimate items', detail: e.message });
    }
  }

  // Auto-inherit or generate sidemark
  if ((!order.sidemark || !String(order.sidemark).trim()) && order.estimateId) {
    try {
      const estimates = await readJson(ESTIMATES_FILE, []);
      const est = estimates.find(e => String(e.id) === String(order.estimateId));
      if (est && est.sidemark) order.sidemark = est.sidemark;
      else if (est && est.number && !order.sidemark) order.sidemark = est.number;
    } catch {}
  }
  if (!order.sidemark || !String(order.sidemark).trim()) {
    order.sidemark = order.number || `ORDER-${order.id}`;
  }
  list.push(order);
    await writeJson(FILE, list);
    res.json(order);
  });

  r.put("/:id", async (req, res) => {
    const id = Number(req.params.id);
    const list = await readJson(FILE, []);
    const i = list.findIndex(x => x.id === id);
    if (i === -1) return res.status(404).end();
  const patch = { ...req.body };
  // Prevent changing itemIndex after creation to avoid cross-link confusion
  if (list[i].type === 'Work Order' && typeof list[i].itemIndex === 'number') {
    delete patch.itemIndex;
  }
  ["sidemark","po","createdBy"].forEach(k=> { if(patch[k]===undefined) delete patch[k]; });
  list[i] = { ...list[i], ...patch, id };
    await writeJson(FILE, list);
    res.json(list[i]);
  });

  r.delete("/:id", async (req, res) => {
    const id = Number(req.params.id);
    const list = await readJson(FILE, []);
    await writeJson(FILE, list.filter(x => x.id !== id));
    res.json({ ok: true });
  });

  // =========================
  // Helpers para HTML/PDF
  // =========================
  async function loadSettings() {
    return await readJson(SETTINGS_FILE, {});
  }
  async function loadEstimateById(estimateId) {
    const list = await readJson(ESTIMATES_FILE, []);
    return list.find(e => String(e.id) === String(estimateId)) || null;
  }
  async function loadClient(clientId) {
    try {
      const clients = await readJson(CLIENTS_FILE, []);
      return clients.find(c => String(c.id) === String(clientId)) || {};
    } catch {
      return {};
    }
  }
  function cssBase() {
    return `
    :root {
      --ink: #1a1a1a;
      --muted: #6b7280;
      --light-muted: #9ca3af;
      --line: #e5e7eb;
      --light-line: #f3f4f6;
      --brand: #1f2937;
      --accent: #3b82f6;
      --accent-light: #dbeafe;
      --success: #10b981;
      --warning: #f59e0b;
      --surface: #ffffff;
      --surface-alt: #f9fafb;
    }
    
    * { 
      box-sizing: border-box; 
    }
    
    body {
      margin: 0;
      color: var(--ink);
      background: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.5;
    }
    
    .wrap {
      width: 900px;
      margin: 24px auto;
      padding: 0;
      background: var(--surface);
      border-radius: 12px;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
      overflow: hidden;
    }
    
    header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 24px;
      padding: 32px 32px 24px 32px;
      background: linear-gradient(135deg, var(--surface) 0%, var(--surface-alt) 100%);
      border-bottom: 2px solid var(--accent);
      position: relative;
    }
    
    header::after {
      content: '';
      position: absolute;
      bottom: 0;
      left: 0;
      width: 100%;
      height: 1px;
      background: linear-gradient(90deg, var(--accent), transparent);
    }
    
    .brand {
      flex: 1;
      min-width: 280px;
    }
    
    .company-name {
      font-size: 2.5rem;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: var(--brand);
      margin: 8px 0 0 0;
      line-height: 1.1;
    }
    
    .meta {
      text-align: right;
      min-width: 240px;
    }
    
    .doc-title {
      font-size: 2rem;
      font-weight: 700;
      color: var(--accent);
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    
    .doc-number {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin: 8px 0;
    }
    
    .doc-date {
      color: var(--muted);
      font-size: 14px;
      font-weight: 500;
    }
    
    h3 {
      margin: 0 0 12px 0;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--brand);
      border-bottom: 2px solid var(--accent-light);
      padding-bottom: 6px;
    }
    
    .content {
      padding: 24px 32px 32px 32px;
    }
    
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-bottom: 32px;
    }
    
    .card {
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 20px;
      background: var(--surface);
      box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
      transition: box-shadow 0.2s;
    }
    
    .card:hover {
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    }
    
    .billto, .company {
      font-size: 14px;
      line-height: 1.6;
      color: var(--ink);
    }
    
    .billto strong, .company strong {
      color: var(--brand);
      font-weight: 600;
    }
    
    table.items {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
      background: var(--surface);
    }
    
    table.items th {
      background: var(--brand);
      color: white;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      padding: 16px 12px;
      text-align: left;
      border: none;
    }
    
    table.items th:first-child {
      border-top-left-radius: 8px;
    }
    
    table.items th:last-child {
      border-top-right-radius: 8px;
    }
    
    table.items td {
      padding: 16px 12px;
      vertical-align: top;
      font-size: 14px;
      border-bottom: 1px solid var(--light-line);
      background: var(--surface);
    }
    
    table.items tr:nth-child(even) td {
      background: var(--surface-alt);
    }
    
    table.items tr:last-child td {
      border-bottom: none;
    }
    
    table.items tr:last-child td:first-child {
      border-bottom-left-radius: 8px;
    }
    
    table.items tr:last-child td:last-child {
      border-bottom-right-radius: 8px;
    }
    
    .thumb {
      width: 120px;
      height: 120px;
      object-fit: contain;
      border-radius: 8px;
      border: 2px solid var(--light-line);
      background: var(--surface);
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    }
    
    .specs {
      color: var(--muted);
      font-size: 12px;
      margin-top: 6px;
      line-height: 1.4;
      white-space: pre-wrap;
      background: var(--surface-alt);
      padding: 8px;
      border-radius: 4px;
      border-left: 3px solid var(--accent-light);
    }
    
    .notes {
      font-size: 13px;
      margin-top: 8px;
      white-space: pre-wrap;
      color: var(--ink);
      background: #fef3c7;
      padding: 8px;
      border-radius: 4px;
      border-left: 3px solid var(--warning);
    }
    
    .right {
      text-align: right;
      font-weight: 500;
    }
    
    .center {
      text-align: center;
      font-weight: 500;
    }
    
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 6px 12px;
      border-radius: 6px;
      background: var(--accent);
      color: white;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.025em;
    }
    
    .status-badge {
      background: var(--success);
      color: white;
      font-size: 11px;
      padding: 4px 8px;
      border-radius: 12px;
      text-transform: uppercase;
      font-weight: 600;
      letter-spacing: 0.05em;
    }
    
    .notes-section {
      margin-top: 32px;
      padding: 24px;
      background: var(--surface-alt);
      border-radius: 8px;
      border-left: 4px solid var(--accent);
    }
    
    .notes-section h3 {
      color: var(--brand);
      margin-bottom: 16px;
      border-bottom: none;
      padding-bottom: 0;
    }
    
    .notes-content {
      color: var(--ink);
      line-height: 1.6;
    }
    
    footer {
      margin-top: 32px;
      padding: 20px 24px;
      font-size: 12px;
      color: var(--muted);
      background: var(--surface-alt);
      border-top: 1px solid var(--line);
      border-radius: 0 0 8px 8px;
      text-align: center;
      line-height: 1.5;
    }
    
    .footer-terms {
      font-style: italic;
      margin-top: 8px;
      color: var(--light-muted);
    }
    
    .kv {
      display: grid;
      grid-template-columns: 140px 1fr;
      gap: 8px;
      margin-top: 8px;
    }
    
    .kv .k {
      color: var(--muted);
      font-size: 12px;
      font-weight: 500;
    }
    
    .kv .v {
      font-size: 14px;
      font-weight: 500;
      color: var(--ink);
    }
    
    .signs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 32px;
    }
    
    .sign {
      border-top: 2px solid var(--line);
      padding-top: 16px;
      font-size: 12px;
      color: var(--muted);
      text-align: center;
    }
    
    .sign strong {
      color: var(--brand);
      font-weight: 600;
    }
    
    @media print {
      body { background: white; }
      .wrap { box-shadow: none; margin: 0; width: 100%; }
      header { background: white; }
    }
    `;
  }

  // Enhanced CSS for modern professional design (Variant 2)
  function cssBaseVar2() {
    return cssBase(); // Use existing design as Variant 2
  }

  // Classic serif design with green accents (Variant 3)
  function cssBaseVar3() {
    return `
    :root {
      --ink: #1f2937;
      --muted: #9ca3af;
      --line: #d1d5db;
      --brand: #111827;
      --accent: #059669;
      --accent-light: #ecfdf5;
      --warning: #d97706;
      --success: #10b981;
      --surface: #ffffff;
      --surface-alt: #f9fafb;
    }
    
    * { 
      box-sizing: border-box; 
    }
    
    body {
      margin: 0;
      color: var(--ink);
      background: white;
      font-family: Georgia, "Times New Roman", serif;
      line-height: 1.6;
    }
    
    .wrap {
      max-width: 800px;
      margin: 0 auto;
      padding: 40px;
      background: var(--surface);
    }
    
    header {
      border-bottom: 3px solid var(--brand);
      padding-bottom: 30px;
      margin-bottom: 40px;
    }
    
    .doc-title {
      font-size: 3rem;
      font-weight: 300;
      color: var(--accent);
      margin: 0;
      letter-spacing: 2px;
    }
    
    @media print {
      body { background: white; }
      .wrap { padding: 20px; }
    }
    `;
  }
  
  function companyBlock(s) {
    const companyLine = s.company || s.legalName || s.name || "";
    const addressLine = [s.addressLine1, s.addressLine2].filter(Boolean).join(", ");
    const cityStateZip = [s.city, s.state, s.zip].filter(Boolean).join(", ");
    return `
      <div class="company">
        <div style="font-size:1.2em;font-weight:700;">${companyLine}</div>
        ${addressLine ? `<div>${addressLine}</div>` : ""}
        ${cityStateZip ? `<div>${cityStateZip}</div>` : ""}
        ${s.phone ? `<div>${s.phone}</div>` : ""}
        ${s.email ? `<div>${s.email}</div>` : ""}
        ${s.website ? `<div>${s.website}</div>` : ""}
      </div>
    `;
  }
  function imgCell(url) {
    if (!url) {
      return `<div class="thumb" style="display:flex;align-items:center;justify-content:center;color:#999;background:#fafafa">No image</div>`;
    }
    const src = (url.startsWith("http") || url.startsWith("data:"))
      ? url
      : `http://localhost:4000/${url.replace(/^\/+/, "")}`;
    return `<img class="thumb" src="${src}" alt="">`;
  }
  function specLines(sp) {
    if (!sp) return "";
    const dims = sp.dimensions || {};
    const arr = [];
  if (sp.material) arr.push(`Material: ${sp.material}`); // solo material directo aquí
  // Finish + sockets + voltage + wattage ahora formarán parte de oraciones dinámicas fuera de esta lista
    const dimsLine = [dims.w, dims.h, dims.d].some(Boolean)
      ? `Dimensions: ${dims.w || "-"} W × ${dims.h || "-"} H × ${dims.d || "-"} D ${dims.unit || ""}` : "";
    if (dimsLine) arr.push(dimsLine);
    return arr.join("<br>");
  }

  // Frases dinámicas similares a estimates (unificando sockets+voltage+wattage, finish, overall height)
  function dynamicFixtureLines(it){
    const sp = it.specsSnapshot || {};
    const catRaw = (sp.categoria || sp.category || it.category || '').toLowerCase();
    const category = catRaw;
    const ulYes = (sp.ulListed || it.ulListed || '').toString().toUpperCase()==='YES';
    const lines = [];
    const isLampshade = /lampshade|lamp\s*shade/.test(category);
    const add = (cond, text)=>{ if(cond && text) lines.push(text.replace(/,+$/,'') + ','); };

    add(it.type==='fabrication' || category==='fabrication' || sp.fabrication==='yes', 'Labor and Material to fabricate');
    if(!isLampshade){
      if(ulYes){
        add(true,'Labor and materials to wire for U/L label test and list');
        add(true,'Retrofit as needed to comply with U/L specification');
      } else if(sp.rewireAmerican==='yes' || /sconce|chandelier|pendant|flush|lantern|table|floor/.test(category)){
        add(true,'Labor and materials to rewire for American standard');
      }
    }
    // sockets + voltage + wattage
    (function(){
      const socketCode = (sp.socket || '').trim();
      const socketsQty = Number(sp.sockets || sp.qtySockets || 0);
      if(!socketCode || !socketsQty) return;
      const socketNameMap = { E12:'Candelabra', E26:'Edison' };
      const name = socketNameMap[socketCode.toUpperCase()] || socketCode.toUpperCase();
      let phrase = `With ${socketsQty} ${socketCode.toUpperCase()} ${name} sockets`;
      if(sp.voltage){
        let v = String(sp.voltage).trim();
        if(/^[0-9]+$/.test(v)) v = v + 'V';
        phrase += `, ${v}`;
      }
      if(sp.wattage){
        let w = String(sp.wattage).trim();
        if(/^[0-9]+$/.test(w)) w = w + ' watts each';
        phrase += `, ${w}`;
      }
      add(true, phrase);
    })();

    add(sp.retrofitMounting==='yes' || (!isLampshade && /sconce|chandelier|pendant|flush|lantern/.test(category)), 'Retrofit as needed for mounting');

    if(/table\s*lamp/.test(category) || /floor\s*lamp/.test(category)){
      add(sp.switchDistance, `With switch on cord ${sp.switchDistance} off the base`);
      add(sp.adjustableCenterRod==='yes', 'With adjustable center rod');
      add(sp.cordType, `Use ${sp.cordType} cord`);
      add(sp.keepOverallHeight==='yes', 'Keep overall height');
    }

    if(/chandelier|pendant|lantern|flush/.test(category)){
      add(sp.chainLength, `Provide ${sp.chainLength} ${(sp.chainType||'standard rectangular')} chain`);
      if(sp.canopyAction && sp.canopyStyle){
        if(sp.canopyAction==='provide') add(true, `Provide a ${sp.canopyStyle} canopy`);
        if(sp.canopyAction==='replace') add(true, `Replace canopy with a ${sp.canopyStyle} canopy`);
      }
      add(sp.keepOverallHeight==='yes', 'Keep overall height');
    }

    if(sp.candleSleeveMaterial){
      let sleeve = `Provide candle sleeve in ${sp.candleSleeveMaterial}`;
      if(sp.candleSleeveHeight) sleeve += `, ${sp.candleSleeveHeight}\" height`;
      add(true, sleeve.replace(/, $/,''));
    }

    if(sp.finishCode){
      add(sp.finishWithLacquer==='yes', `Finish #${sp.finishCode} with lacquer`);
      add(sp.finishNoLacquer==='yes', `Finish #${sp.finishCode} no lacquer`);
    }
    if(sp.finish && !sp.finishCode){
      const lacquerPart = sp.finishNoLacquer==='yes' ? ', no lacquer' : (sp.finishWithLacquer==='yes' ? ', with lacquer' : '');
      add(true, `With finish ${sp.finish}${lacquerPart}`);
    }
    add(sp.matchColorBody==='yes', 'Match color with body');

    const dims = sp.dimensions || {};
    if(dims.h){
      let unit = dims.unit || '"';
      let val = dims.h + (unit.includes('\"') ? '' : unit) + (unit.includes('\"')? '' : '\"');
      add(true, `Overall height ${val}`);
    }

    const seen = new Set();
    const finalLines = [];
    for(const l of lines){
      const key = l.trim().toLowerCase();
      if(!seen.has(key)){ seen.add(key); finalLines.push(l); }
    }
    return finalLines.join('\n');
  }

  // =========================
  // Plantillas HTML
  // =========================
  async function workOrderHtml(order, estimate, settings) {
    const client = await loadClient(estimate.clientId);
    
    // Get the configured variant for work orders (default to 2)
    const configuredVariant = settings.templates?.workOrders?.variant || 2;
    
    // Choose CSS based on configured variant
    const cssToUse = configuredVariant === 3 ? cssBaseVar3() : cssBaseVar2();
    
    // Contact name resolution
    let contactName = estimate.contactName || "";
    if (!contactName && estimate.contactId) {
      try {
        const contacts = await readJson(path.join(DATA, "contacts.json"), []);
        const contact = contacts.find(c => String(c.id) === String(estimate.contactId));
        if (contact) contactName = contact.name || contact.fullName || "";
      } catch {}
    }
    const billToLines = [
      contactName,
      client.company || client.name || "",
      client.address || "",
      [client.city, client.state, client.zip].filter(Boolean).join(", "),
      client.phone || "",
      client.email || "",
      client.website || "",
    ].filter(l => l && String(l).trim());
    const billTo = billToLines.map((l,i)=> i===0 ? `<strong>${l}</strong>` : l).join('<br>');
    // Support per-item Work Orders: if order.itemIndex is defined and snapshot exists use that; else fall back to all estimate items
    let renderItems = (estimate.items || []);
    if (typeof order.itemIndex === 'number') {
      if (Array.isArray(order.items) && order.items.length === 1) {
        renderItems = order.items; // use stored snapshot if present
      } else if (estimate.items && estimate.items[order.itemIndex]) {
        renderItems = [ estimate.items[order.itemIndex] ];
      }
    }
    const itemsRows = renderItems.map(it => {
      const dyn = dynamicFixtureLines(it);
      return `
      <tr>
        <td style="width:130px">${imgCell(it.imageUrl)}</td>
        <td>
          <div><strong>${it.description || it.name || (it.type === "product" ? "Product" : "Custom item")}</strong></div>
          <div class="specs">${specLines(it.specsSnapshot || {})}</div>
          ${dyn ? `<div class=\"notes\" style=\"margin-top:6px;white-space:pre-line\">${dyn}</div>` : ''}
        </td>
        <td class="center" style="width:70px">${Number(it.qty || 0)}</td>
        <td style="width:250px">${it.notes ? `<div class="notes">${it.notes}</div>` : `<div style='min-height:24px'></div>`}</td>
      </tr>
    `; }).join("");
  const createdBy = order.createdBy || estimate.createdBy || "";

  const sloganHtml = settings.slogan ? `<div style='font-size:12px;color:#555;margin-top:4px;'>${settings.slogan}</div>` : '';
  // Revert: show Created by in header (removed from Company Info)
  const createdByHtml = createdBy ? `<div style='margin-top:6px;font-size:12px;'>Created by: <strong>${createdBy}</strong></div>` : '';
  function fontAssets(settings){
    const map = {'Cinzel':'Cinzel:wght@400;500;600;700;900','Merriweather':'Merriweather:wght@300;400;700','Playfair Display':'Playfair+Display:wght@400;500;600;700','Libre Baskerville':'Libre+Baskerville:wght@400;700','Cormorant Garamond':'Cormorant+Garamond:wght@400;500;600;700','Inter':'Inter:wght@300;400;500;600;700','Roboto':'Roboto:wght@300;400;500;700','Lato':'Lato:wght@300;400;700','Source Sans 3':'Source+Sans+3:wght@300;400;600;700','Montserrat':'Montserrat:wght@400;500;600;700','Poppins':'Poppins:wght@400;500;600;700','Raleway':'Raleway:wght@300;400;500;600;700','Nunito':'Nunito:wght@300;400;600;700','Open Sans':'Open+Sans:wght@300;400;600;700'};
    const raw=[settings.fontTitle,settings.fontSubtitle,settings.fontBody,settings.fontAccent].filter(Boolean);
    const names=[...new Set(raw.map(f=> (f||'').split(',')[0].replace(/"/g,'').trim()))];
    const fam=names.map(n=> map[n]).filter(Boolean);
    if(!fam.length) return '';
    return `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?${fam.map(f=> 'family='+f).join('&')}&display=swap" rel="stylesheet">`;
  }
  const titleFont = settings.fontTitle || 'Cinzel, serif';
  const bodyFont = settings.fontBody || 'Inter, system-ui, sans-serif';
  const subtitleFont = settings.fontSubtitle || titleFont;
  const accentFont = settings.fontAccent || titleFont;
  const colorVars = {
    backgroundColor: settings.backgroundColor || '#ffffff',
    surfaceColor: settings.surfaceColor || '#ffffff',
    textColor: settings.textColor || '#111',
    textMutedColor: settings.textMutedColor || '#6b7280',
    borderColor: settings.borderColor || '#e5e7eb',
    brandColor: settings.brandColor || '#111827',
    accentColor: settings.accentColor || settings.brandColor || '#c4a962'
  };
  
  return `
<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Work Order – ${order.number || order.id}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>${cssToUse}</style>
  ${fontAssets(settings)}
  <style>
    :root { 
      --ink:${colorVars.textColor}; 
      --muted:${colorVars.textMutedColor}; 
      --line:${colorVars.borderColor}; 
      --brand:${colorVars.brandColor}; 
      --accent:${colorVars.accentColor}; 
      --bg:${colorVars.backgroundColor}; 
      --surface:${colorVars.surfaceColor}; 
    }
    body{font-family:${bodyFont}; background:var(--bg); color:var(--ink);}
    .company-name,.doc-title,h3,table.items th{font-family:${titleFont}; color:var(--brand);}
    h3{font-family:${subtitleFont};}
    table.items th, table.items td {border-bottom:1px solid var(--line);} 
    .specs,.notes{font-family:${bodyFont}; color:var(--muted);} 
    .badge{font-family:${accentFont}; background:var(--accent); color:#fff;}
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        ${settings.logoUrl ? `<img src="${settings.logoUrl}" style="height:60px;object-fit:contain;margin-bottom:8px;" alt="Company Logo" />` : ""}
        <div class="company-name">${settings.company || settings.legalName || ""}</div>
        ${sloganHtml}
      </div>
      <div class="meta">
        <div class="doc-title">Work Order</div>
        ${order.number ? `<div class="doc-number">No. <span class="badge">${order.number}</span></div>` : ""}
        ${estimate.number ? `<div style="margin-top:4px;color:var(--muted);font-size:12px;">From Estimate <span class="badge" style="background:var(--light-muted);">${estimate.number}</span></div>` : ""}
        <div class="doc-date">Date: <strong>${formatDateOut(order.date, settings)}</strong></div>
        ${order.startDate ? `<div style="margin-top:4px;font-size:12px;color:var(--muted);">Start: <strong style="color:var(--brand);">${formatDateOut(order.startDate, settings)}</strong></div>` : ''}
        ${order.dueDate ? `<div style="margin-top:4px;font-size:12px;color:var(--muted);">Due: <strong style="color:var(--brand);">${formatDateOut(order.dueDate, settings)}</strong></div>` : ''}
        ${createdByHtml}
      </div>
    </header>

    <div class="content">
      <div class="grid">
        <div class="card">
          <h3>Bill To</h3>
          <div class="billto">${billTo}</div>
        </div>
        <div class="card">
          <h3>Company Info</h3>
          ${companyBlock(settings)}
        </div>
      </div>

      <table class="items">
        <thead>
          <tr>
            <th style="width:140px;">Photo</th>
            <th>Description & Specifications</th>
            <th class="center" style="width:80px;">Qty</th>
            <th style="width:200px;">Technician Notes</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>

      <div class="grid">
        <div class="card">
          <h3>Shop Notes</h3>
          <div class="notes-content">${(estimate.notes || "—").replace(/\n/g, "<br>")}</div>
        </div>
        <div class="card">
          <h3>Quality Control Instructions</h3>
          <div class="notes-content">Follow internal wiring standards, proper labeling, voltage checks and safety testing before release.</div>
        </div>
      </div>

      <div class="signs">
        <div>
          <div style="height:80px;border-bottom:2px solid var(--line);margin-bottom:12px;"></div>
          <div class="sign"><strong>Assigned Technician</strong><br><small>(Name & Signature)</small></div>
        </div>
        <div>
          <div style="height:80px;border-bottom:2px solid var(--line);margin-bottom:12px;"></div>
          <div class="sign"><strong>Final QC Approval</strong><br><small>(Name & Signature)</small></div>
        </div>
      </div>

      <footer>
        <div class="footer-terms">Generated from estimate data. Internal shop use only.</div>
        <div style="margin-top:12px;font-size:11px;">
          For questions about this work order, contact the production manager.
        </div>
      </footer>
    </div>
  </div>
</body>
</html>
    `;
  }

  async function pickupOrderHtml(order, estimate, settings) {
    const client = await loadClient(estimate.clientId);
    
    // Get the configured variant for work orders (default to 2)
    const configuredVariant = settings.templates?.workOrders?.variant || 2;
    
    // Choose CSS based on configured variant
    const cssToUse = configuredVariant === 3 ? cssBaseVar3() : cssBaseVar2();
    
    let contactName = estimate.contactName || "";
    if (!contactName && estimate.contactId) {
      try {
        const contacts = await readJson(path.join(DATA, "contacts.json"), []);
        const contact = contacts.find(c => String(c.id) === String(estimate.contactId));
        if (contact) contactName = contact.name || contact.fullName || "";
      } catch {}
    }
    const pickLines = [
      contactName,
      client.company || client.name || "",
      client.address || "",
      [client.city, client.state, client.zip].filter(Boolean).join(", "),
      client.phone || "",
      client.email || "",
      client.website || "",
    ].filter(l => l && String(l).trim());
    const pickFrom = pickLines.map((l,i)=> i===0 ? `<strong>${l}</strong>` : l).join('<br>');
    // Prefer the order's own items (which may contain pickup-specific subfields)
    let sourceItems = Array.isArray(order.items) && order.items.length ? order.items : (estimate.items || []);
    const itemsRows = sourceItems.map(it => {
      const p = it.pickup || {};
      const lines = [];
      const push = (label,val)=>{ if(val && String(val).trim()) lines.push(`<div><span style='color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.05em;'>${label}:</span> <span>${String(val).replace(/</g,'&lt;')}</span></div>`); };
      push('Ready', p.readyQty);
      push('Packaging', p.packaging);
      push('Location', p.location);
      push('Weight', p.weight);
      push('Condition', p.condition);
      push('Dimensions', p.dimensions);
      if(p.notes) lines.push(`<div style='margin-top:4px'><span style='color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.05em;'>Handling:</span><br><div class='notes' style='margin-top:2px'>${p.notes.replace(/\n/g,'<br>')}</div></div>`);
      return `
        <tr>
          <td style="width:130px">${imgCell(it.imageUrl)}</td>
          <td>
            <div><strong>${it.description || it.name || (it.type === 'product' ? 'Product' : 'Custom item')}</strong></div>
            ${lines.length? `<div style='margin-top:6px;display:grid;gap:2px'>${lines.join('')}</div>`:''}
          </td>
          <td class="center" style="width:60px">${Number(it.qty||0)||''}</td>
        </tr>`; }).join('\n');
  const createdBy = order.createdBy || estimate.createdBy || "";

  const sloganHtml = settings.slogan ? `<div style='font-size:12px;color:#555;margin-top:4px;'>${settings.slogan}</div>` : '';
  const createdByHtml = createdBy ? `<div style='margin-top:6px;font-size:12px;'>Created by: <strong>${createdBy}</strong></div>` : '';
  const { titleFont, bodyFont, subtitleFont, accentFont } = resolveFonts(settings);
  const colorVars2 = {
    backgroundColor: settings.backgroundColor || '#ffffff',
    surfaceColor: settings.surfaceColor || '#ffffff',
    textColor: settings.textColor || '#111',
    textMutedColor: settings.textMutedColor || '#6b7280',
    borderColor: settings.borderColor || '#e5e7eb',
    brandColor: settings.brandColor || '#111827',
    accentColor: settings.accentColor || settings.brandColor || '#c4a962'
  };
  return `
<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Pick Up Order – ${order.number || order.id}</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${cssToUse}</style>
${fontAssets(settings)}
<style>
  :root { --ink:${colorVars2.textColor}; --muted:${colorVars2.textMutedColor}; --line:${colorVars2.borderColor}; --brand:${colorVars2.brandColor}; --accent:${colorVars2.accentColor}; --bg:${colorVars2.backgroundColor}; --surface:${colorVars2.surfaceColor}; }
  body{font-family:${bodyFont}; background:var(--bg); color:var(--ink);}
  .company-name,.doc-title,h3,table.items th{font-family:${titleFont}; color:var(--brand);} 
  h3{font-family:${subtitleFont};}
  table.items th, table.items td {border-bottom:1px solid var(--line);} 
  .specs,.notes{font-family:${bodyFont}; color:var(--muted);} 
  .badge{font-family:${accentFont}; background:var(--accent); color:#fff;}
</style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand" style="flex:1;min-width:220px;">
        ${settings.logoUrl ? `<img src="${settings.logoUrl}" style="height:54px;object-fit:contain" />` : ""}
        <div class="company-name" style="margin-top:8px;">${settings.company || settings.legalName || ""}</div>
        ${sloganHtml}
      </div>
      <div class="meta" style="text-align:right;min-width:220px;">
  <div class="doc-title">Pick Up Order</div>
  ${order.number ? `<div style="margin-top:4px">No. <span class="badge">${order.number}</span></div>` : ""}
  ${estimate.number ? `<div class="muted" style="margin-top:2px">Estimate <span class="badge">${estimate.number}</span></div>` : ""}
  <div style="margin-top:6px">Date: <strong>${formatDateOut(order.date, settings)}</strong></div>
  ${createdByHtml}
      </div>
    </header>

    <div class="grid" style="margin-top:16px">
      <div class="card">
  <h3>Bill To</h3>
        <div class="billto">${pickFrom}</div>
      </div>
      <div class="card">
  <h3>Company Info</h3>
  ${companyBlock(settings)}
      </div>
    </div>

    <table class="items">
      <thead>
        <tr>
          <th>Photo</th>
          <th>Description / Logistics</th>
          <th class="center">Qty</th>
        </tr>
      </thead>
      <tbody>${itemsRows}</tbody>
    </table>

    <div class="grid" style="margin-top:16px">
      <div class="card">
        <h3>Pickup Notes</h3>
        <div class="notes">${(estimate.notes || "—").replace(/\n/g, "<br>")}</div>
      </div>
      <div class="card">
        <h3>Handling Instructions</h3>
        <div class="notes">Handle with care. Support printed parts to prevent warping and shield from direct UV exposure during transit.</div>
      </div>
    </div>

    <div class="signs">
      <div>
        <div style="height:60px"></div>
        <div class="sign">Picked Up By (Name & Signature)</div>
      </div>
      <div>
        <div style="height:60px"></div>
        <div class="sign">Released By (Name & Signature)</div>
      </div>
    </div>

    <footer>Generated from estimate data. For logistics coordination and pickup confirmation.</footer>
  </div>
</body>
</html>
    `;
  }

  // =========================
  // Endpoints HTML/PDF
  // =========================
  async function getOrder(req, res) {
    const id = Number(req.params.id);
    const list = await readJson(FILE, []);
    const order = list.find(o => o.id === id);
    if (!order) {
      res.status(404).send("Order not found");
      return null;
    }
    return order;
  }

  // WORK ORDER
  // Preview endpoints FIRST (static) to avoid :id capture
  r.get("/preview/work/html", async (req, res) => {
    const settings = await loadSettings();
    
    // Allow variant override via query parameter for preview
    const variant = Number(req.query.variant) || settings.templates?.workOrders?.variant || 2;
    const tempSettings = {
      ...settings,
      templates: {
        ...settings.templates,
        workOrders: { variant: variant }
      }
    };
    
    const est = {
      id: 'preview_est',
      number: 'EST-2025-000',
      date: new Date().toISOString().slice(0,10),
      clientId: '',
      clientName: 'Tech Manufacturing Group',
      contactName: 'Alex Rivera',
      leadTime: 'Production timeline: 10 business days after approval',
      notes: 'Task list for CAD refinement, high-resolution rendering, and SLA production runs.',
      items: [
        {
          id: 'i1',
          type: 'service',
          qty: 1,
          price: 0,
          description: 'Conceptual 3D Modeling Package',
          specsSnapshot: {
            serviceType: 'Design & Engineering',
            deliverables: 'Native CAD + STEP + STL + glTF'
          },
          notes: 'DFM review with client feedback incorporated.'
        },
        {
          id: 'i2',
          type: 'service',
          qty: 1,
          price: 0,
          description: 'Photorealistic Rendering Suite',
          specsSnapshot: {
            material: 'Digital Render',
            software: 'KeyShot + Blender'
          },
          notes: 'Final lighting pass required.'
        },
        {
          id: 'i3',
          type: 'service',
          qty: 2,
          price: 0,
          description: 'Functional Prototype – SLA Resin',
          specsSnapshot: {
            material: 'Grey Pro Resin',
            dimensions: { w: 8, h: 5, d: 4, unit: 'in' },
            layerHeight: '50 microns'
          },
          notes: 'Post-processing: wash, UV cure, and tolerance inspection.'
        }
      ]
    };
    const order = {
      id: 0,
      type: 'Work Order',
      number: 'WO-2025-000',
      estimateId: est.id,
      date: new Date().toISOString().slice(0,10),
      startDate: new Date().toISOString(),
      dueDate: new Date(Date.now()+30*24*60*60*1000).toISOString()
    };
    const html = await workOrderHtml(order, est, tempSettings);
    res.setHeader('Content-Type','text/html');
    res.send(html);
  });
  r.get("/preview/pickup/html", async (req, res) => {
    const settings = await loadSettings();
    const est = {
      id: 'preview_est',
      number: 'EST-2025-000',
      date: new Date().toISOString().slice(0,10),
      clientId: '',
      clientName: 'Tech Manufacturing Group',
      contactName: 'Alex Rivera',
      leadTime: 'Preferred pickup window: 9:00 – 11:00 a.m.',
      notes: 'Final SLA prototypes packaged with QA reports attached.',
      items: []
    };
    const order = {
      id: 0,
      type: 'Pick Up',
      number: 'PU-2025-000',
      estimateId: est.id,
      date: new Date().toISOString().slice(0,10),
      startDate: new Date().toISOString(),
      items: [
        {
          id: 'i1',
          description: 'Prototype Set A – Gear Housing',
          qty: 1,
          imageUrl: '',
          pickup: {
            readyQty: '1',
            packaging: 'Foam lined crate',
            location: 'Print Lab – Rack B1',
            weight: '18 lb',
            condition: 'QA Passed',
            dimensions: '16 x 12 x 10 in',
            notes: 'Includes inspection sheet and assembly guide.'
          }
        },
        {
          id: 'i2',
          description: 'Prototype Set B – Control Panel',
          qty: 2,
          imageUrl: '',
          pickup: {
            readyQty: '2',
            packaging: 'Anti-static totes',
            location: 'Finishing Room – Table 3',
            weight: '24 lb',
            condition: 'Fragile',
            dimensions: '14 x 9 x 6 in',
            notes: 'Keep upright, avoid direct sunlight.'
          }
        }
      ]
    };
    const html = await pickupOrderHtml(order, est, settings);
    res.setHeader('Content-Type','text/html');
    res.send(html);
  });

  // (Original dynamic routes follow)
  r.get("/:id/work/html", async (req, res) => {
    const order = await getOrder(req, res);
    if (!order) return;
    if (order.type !== "Work Order") return res.status(400).send("Invalid order type");
    const est = await loadEstimateById(order.estimateId);
    if (!est) return res.status(404).send("Estimate not found");
    const settings = await loadSettings();
    const html = await workOrderHtml(order, est, settings);
    res.setHeader("Content-Type", "text/html");
    res.send(html);
  });

  // Preview (work order) – static sample for Settings template preview
  r.get("/preview/work/html", async (req, res) => {
    const settings = await loadSettings();
    const est = {
      id: 'preview_est',
      number: 'EST-2025-000',
      date: new Date().toISOString().slice(0,10),
      clientId: '',
      clientName: 'Tech Manufacturing Group',
      contactName: 'Alex Rivera',
      notes: 'Workshop reference for modeling updates, rendering deliverables, and SLA print prep.',
      leadTime: 'Production timeline: 10 business days after approval',
      items: [
        {
          id: 'i1',
          type: 'service',
          qty: 1,
          price: 0,
          description: 'Conceptual 3D Modeling Package',
          imageUrl: '',
          specsSnapshot: {
            serviceType: 'Design & Engineering',
            deliverables: 'Native CAD + STEP + STL + glTF'
          },
          notes: 'DFM review scheduled with engineering team.'
        },
        {
          id: 'i2',
          type: 'service',
          qty: 1,
          price: 0,
          description: 'Photorealistic Rendering Suite',
          specsSnapshot: {
            material: 'Digital Render',
            software: 'KeyShot + Blender'
          },
          notes: 'Finalize camera angles for marketing.'
        },
        {
          id: 'i3',
          type: 'service',
          qty: 2,
          price: 0,
          description: 'Functional Prototype – SLA Resin',
          specsSnapshot: {
            material: 'Grey Pro Resin',
            dimensions: { w: 8, h: 5, d: 4, unit: 'in' },
            layerHeight: '50 microns'
          },
          notes: 'Post-processing per quality checklist.'
        }
      ]
    };
    const order = {
      id: 0,
      type: 'Work Order',
      number: 'WO-2025-000',
      estimateId: est.id,
      date: new Date().toISOString().slice(0,10),
      startDate: new Date().toISOString(),
      dueDate: new Date(Date.now() + 30*24*60*60*1000).toISOString()
    };
    const html = await workOrderHtml(order, est, settings);
    res.setHeader('Content-Type','text/html');
    res.send(html);
  });

  r.get("/:id/work/pdf", async (req, res) => {
    const order = await getOrder(req, res);
    if (!order) return;
    if (order.type !== "Work Order") return res.status(400).send("Invalid order type");
    const est = await loadEstimateById(order.estimateId);
    if (!est) return res.status(404).send("Estimate not found");
    const settings = await loadSettings();
    const html = await workOrderHtml(order, est, settings);
    const browser = await puppeteer.launch();
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1300, height: 1800, deviceScaleFactor: 2 });
      await page.setContent(html, { waitUntil: 'networkidle0' });
      await page.emulateMediaType('screen');
      try { await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve())); } catch {}
      try { await page.evaluate(async () => { const imgs=[...document.images]; await Promise.all(imgs.map(i=> i.complete && i.naturalWidth>0 ? Promise.resolve() : new Promise(r=>{i.addEventListener('load',r,{once:true}); i.addEventListener('error',r,{once:true});}))); }); } catch {}
      await page.addStyleTag({ content: 'body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }' });
      const pdfBuffer = await page.pdf({
        format:'A4',
        printBackground:true,
        margin:{ top:'18mm', right:'12mm', bottom:'18mm', left:'12mm' }
      });
      res.setHeader('Content-Type','application/pdf');
      res.send(pdfBuffer);
    } finally {
      await browser.close();
    }
  });

  // PICK UP ORDER
  r.get("/:id/pickup/html", async (req, res) => {
    const order = await getOrder(req, res);
    if (!order) return;
    if (order.type !== "Pick Up") return res.status(400).send("Invalid order type");
    const est = await loadEstimateById(order.estimateId);
    if (!est) return res.status(404).send("Estimate not found");
    const settings = await loadSettings();
    const html = await pickupOrderHtml(order, est, settings);
    res.setHeader("Content-Type", "text/html");
    res.send(html);
  });

  r.get("/:id/pickup/pdf", async (req, res) => {
    const order = await getOrder(req, res);
    if (!order) return;
    if (order.type !== "Pick Up") return res.status(400).send("Invalid order type");
    const est = await loadEstimateById(order.estimateId);
    if (!est) return res.status(404).send("Estimate not found");
    const settings = await loadSettings();
    const html = await pickupOrderHtml(order, est, settings);
    const browser = await puppeteer.launch();
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1300, height: 1800, deviceScaleFactor: 2 });
      await page.setContent(html, { waitUntil: 'networkidle0' });
      await page.emulateMediaType('screen');
      try { await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve())); } catch {}
      try { await page.evaluate(async () => { const imgs=[...document.images]; await Promise.all(imgs.map(i=> i.complete && i.naturalWidth>0 ? Promise.resolve() : new Promise(r=>{i.addEventListener('load',r,{once:true}); i.addEventListener('error',r,{once:true});}))); }); } catch {}
      await page.addStyleTag({ content: 'body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }' });
      const pdfBuffer = await page.pdf({
        format:'A4',
        printBackground:true,
        margin:{ top:'18mm', right:'12mm', bottom:'18mm', left:'12mm' }
      });
      res.setHeader('Content-Type','application/pdf');
      res.send(pdfBuffer);
    } finally {
      await browser.close();
    }
  });

  return r;
}
