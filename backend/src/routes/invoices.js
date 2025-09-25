// backend/src/routes/invoices.js
import { Router } from "express";
import path from "path";
import puppeteer from "puppeteer";
import { readJson, writeJson, nextId } from "../util/db.js";
import { generateNextNumber } from "../util/numbering.js";
import { fontAssets, resolveFonts, resolveColorVars } from "../util/typography.js";
import { formatDateOut } from "../util/dateFormat.js";

/**
 * Invoices Router
 * - CRUD + numeración INV-YYYY-###
 * - items[] propios del invoice (snapshot editable)
 * - payments[]: {date, amount, method, note}
 * - status: Draft|Sent|Partial|Paid|Overdue|Void
 * - HTML/PDF (usa invoice.items || estimate.items)
 */
export default function invoicesRouter(app) {
  const DATA = app.get("DATA_DIR");
  const FILE = path.join(DATA, "invoices.json");
  const ESTIMATES_FILE = path.join(DATA, "estimates.json");
  const SETTINGS_FILE  = path.join(DATA, "settings.json");
  const CLIENTS_FILE   = path.join(DATA, "clients.json");

  const r = Router();

  // ===== CRUD =====
  r.get("/", async (_req, res) => res.json(await readJson(FILE, [])));

  r.post("/", async (req, res) => {
    const list = await readJson(FILE, []);
    const now = new Date();

    // numeración automática si viene "(auto)" o vacío
    let { number } = req.body || {};
    if (!number || number === "(auto)") {
      const settings = await loadSettings();
      const cfg = settings?.numbering?.invoices || { prefix:'INV', year:true, pad:3, startAt:1 };
      number = generateNextNumber(list, cfg);
    }

    // Preparar items: si payload trae items no vacíos usar esos.
    // Si payload trae items vacíos y hay estimateId, clonar los del estimate.
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    let items = rawItems;
    if (!rawItems.length && req.body.estimateId) {
      const ests = await readJson(ESTIMATES_FILE, []);
      const est = ests.find(e => String(e.id) === String(req.body.estimateId));
      if (est?.items?.length) {
        items = est.items.map(it => JSON.parse(JSON.stringify(it)));
      }
    }

    // Evitar que el spread de req.body sobreescriba items clonados si venían vacíos
    const { items: _ignoreItems, ...rest } = req.body || {};

    const inv = {
      id: nextId(list),
      date: now.toISOString().slice(0,10),
      status: req.body.status || "Draft",
      payments: Array.isArray(rest.payments) ? rest.payments : [],
      ...rest,
      items,
      number,
  sidemark: req.body.sidemark || "",
  po: req.body.po || "",
  createdBy: req.body.createdBy || "",
    };

    // Auto sidemark inheritance/generation
    if ((!inv.sidemark || !String(inv.sidemark).trim()) && inv.estimateId) {
      try {
        const ests = await readJson(ESTIMATES_FILE, []);
        const est = ests.find(e => String(e.id) === String(inv.estimateId));
        if (est && est.sidemark) inv.sidemark = est.sidemark;
        else if (est && est.number && !inv.sidemark) inv.sidemark = est.number;
      } catch {}
    }
    if (!inv.sidemark || !String(inv.sidemark).trim()) {
      inv.sidemark = inv.number || `INV-${inv.id}`;
    }

    list.push(inv);
    await writeJson(FILE, list);
    res.json(inv);
  });

  r.put("/:id", async (req, res) => {
    const id = Number(req.params.id);
    const list = await readJson(FILE, []);
    const i = list.findIndex(x => x.id === id);
    if (i === -1) return res.status(404).end();
    // permitir actualizar items y payments
  const patch = { ...req.body };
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

  // ===== Helpers =====
  async function loadSettings() {
    return await readJson(SETTINGS_FILE, {});
  }
  async function loadEstimate(estimateId) {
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

  function totalsFromBase({ items, discount, shipping, applyTaxes, taxRate }) {
    const subtotal = (items || []).reduce(
      (s, it) => s + (Number(it.qty)||0) * (Number(it.price)||0),
      0
    );
    const disc = discount?.type === "percent"
      ? subtotal * ((Number(discount?.value)||0)/100)
      : Number(discount?.value||0);
    const ship = Number(shipping||0);
    const base = Math.max(subtotal - disc + ship, 0);
    const tax = applyTaxes ? base * Number(taxRate || 0) : 0;
    const total = base + tax;
    return { subtotal, discount:disc, shipping:ship, tax, total };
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
    
    .summary {
      width: 480px;
      margin-left: auto;
      margin-top: 32px;
      border: 1px solid var(--line);
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    }
    
    .summary table {
      width: 100%;
      border-collapse: collapse;
      background: var(--surface);
    }
    
    .summary td {
      padding: 12px 16px;
      border-bottom: 1px solid var(--light-line);
      font-size: 14px;
    }
    
    .summary tr:last-child td {
      border-bottom: none;
    }
    
    .summary .total td, .summary .total-row td {
      font-weight: 700;
      font-size: 16px;
      background: linear-gradient(135deg, var(--accent-light) 0%, #e0f2fe 100%);
      color: var(--brand);
    }
    
    .summary .paid td {
      color: var(--success);
      font-weight: 600;
    }
    
    .summary .balance td {
      font-weight: 700;
      color: var(--brand);
      font-size: 15px;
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
      display: block;
    }
    
    .company-section {
      text-align: center;
      margin-bottom: 30px;
    }
    
    .company-name {
      font-size: 2.8rem;
      font-weight: 400;
      letter-spacing: 0.5px;
      color: var(--brand);
      margin: 0 0 8px 0;
      text-transform: uppercase;
    }
    
    .document-info {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-top: 1px solid var(--line);
      padding-top: 20px;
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

  function specLines(sp) {
    if (!sp) return "";
    const dims = sp.dimensions || {};
    const arr = [];
    if (sp.material) arr.push(`Material: ${sp.material}`);
    // Finish + sockets + voltage + wattage ahora se construyen como frases dinámicas
    const dimsLine = [dims.w, dims.h, dims.d].some(Boolean)
      ? `Dimensions: ${dims.w || "-"} W × ${dims.h || "-"} H × ${dims.d || "-"} D ${dims.unit || ""}` : "";
    if (dimsLine) arr.push(dimsLine);
    return arr.join("<br>");
  }
  function dynamicFixtureLines(it){
    const sp = it.specsSnapshot || {};
    const catRaw = (sp.categoria || sp.category || it.category || '').toLowerCase();
    const category = catRaw;
    const ulYes = (sp.ulListed || it.ulListed || '').toString().toUpperCase()==='YES';
    const lines = [];
    const isLampshade = /lampshade|lamp\s*shade/.test(category);
    const add = (c,t)=>{ if(c && t) lines.push(t.replace(/,+$/,'') + ','); };
    add(it.type==='fabrication' || category==='fabrication' || sp.fabrication==='yes', 'Labor and Material to fabricate');
    if(!isLampshade){
      if(ulYes){ add(true,'Labor and materials to wire for U/L label test and list'); add(true,'Retrofit as needed to comply with U/L specification'); }
      else if(sp.rewireAmerican==='yes' || /sconce|chandelier|pendant|flush|lantern|table|floor/.test(category)){ add(true,'Labor and materials to rewire for American standard'); }
    }
    (function(){
      const socketCode = (sp.socket || '').trim();
      const socketsQty = Number(sp.sockets || sp.qtySockets || 0);
      if(!socketCode || !socketsQty) return;
      const socketNameMap = { E12:'Candelabra', E26:'Edison' };
      const name = socketNameMap[socketCode.toUpperCase()] || socketCode.toUpperCase();
      let phrase = `With ${socketsQty} ${socketCode.toUpperCase()} ${name} sockets`;
      if(sp.voltage){ let v = String(sp.voltage).trim(); if(/^[0-9]+$/.test(v)) v+='V'; phrase += `, ${v}`; }
      if(sp.wattage){ let w = String(sp.wattage).trim(); if(/^[0-9]+$/.test(w)) w+=' watts each'; phrase += `, ${w}`; }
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
    const finalLines=[]; for(const l of lines){ const k=l.trim().toLowerCase(); if(!seen.has(k)){seen.add(k); finalLines.push(l);} }
    return finalLines.join('\n');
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

  // ===== HTML =====
  async function invoiceHtml(inv, est, settings) {
    const items = (inv.items && inv.items.length ? inv.items : (est?.items || [])) || [];
    const client = est ? await loadClient(est.clientId) : await loadClient(inv.clientId);
    
    // Get the configured variant for invoices (default to 2)
    const configuredVariant = settings.templates?.invoices?.variant || 2;
    
    // Choose CSS based on configured variant
    const cssToUse = configuredVariant === 3 ? cssBaseVar3() : cssBaseVar2();
    
    // Resolve contact name from estimate if present, otherwise from invoice
    let contactName = est?.contactName || inv.contactName || "";
    if (!contactName && (est?.contactId || inv.contactId)) {
      try {
        const contacts = await readJson(path.join(DATA, "contacts.json"), []);
        const contact = contacts.find(c => String(c.id) === String(est?.contactId || inv.contactId));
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
      inv.sidemark ? `Sidemark: ${inv.sidemark}` : "",
      inv.po ? `PO: ${inv.po}` : "",
    ].filter(l => l && String(l).trim().length > 0);
    const billTo = billToLines.map((l,i)=> i===0 ? `<strong>${l}</strong>` : l).join('<br>');

    // Load UL service list to resolve UL numbers for listed items
    let ulList = [];
    try { ulList = await readJson(path.join(DATA, 'ulservice.json'), []); } catch {}
    const ulMap = new Map();
    ulList.filter(u=>u && u.type!== 'visit').forEach(u=>{ if(u.ulItemId) ulMap.set(String(u.ulItemId), u); });

  const rows = items.map(it => {
      const dyn = dynamicFixtureLines(it);
      const sp = it.specsSnapshot || {};
      const ulYes = (sp.ulListed || it.ulListed || '').toString().toUpperCase()==='YES';
      let ulLine = '';
      if(ulYes){
        // Prefer explicit link via ulItemId stored on item referencing UL Service list
        const linked = it.ulItemId ? ulMap.get(String(it.ulItemId)) : ulMap.get(String(it.id));
        // Fallback: number in snapshot (if captured at creation) or description pattern
        let ulNum = linked?.number || linked?.ulNumber || linked?.id || sp.ulNumber || '';
        if(!ulNum && linked && linked.name){
          const m = /#?(\d{3,})/.exec(linked.name);
          if(m) ulNum = m[1];
        }
        ulLine = `<div class=\"specs\" style=\"margin-top:4px;color:#111;\"><strong>UL Listed${ulNum?` – #${ulNum}`:''}</strong></div>`;
      }
      const specsHtml = specLines(sp);
      return `
      <tr>
        <td style=\"width:130px\">${imgCell(it.imageUrl)}</td>
        <td>
          <div><strong>${it.description || it.name || (it.type === "product" ? "Product" : "Custom item")}</strong></div>
          ${specsHtml ? `<div class=\"specs\">${specsHtml}</div>` : ''}
          ${ulLine}
          ${dyn ? `<div class=\"notes\" style=\"margin-top:6px;white-space:pre-line\">${dyn}</div>` : ''}
          ${it.notes ? `<div class=\"notes\"><span class=\"label\">Notes</span><br>${it.notes}</div>` : ""}
        </td>
        <td class=\"center\" style=\"width:80px\">${Number(it.qty || 0)}</td>
        <td class=\"right\"  style=\"width:120px\">$${Number(it.price||0).toFixed(2)}</td>
        <td class=\"right\"  style=\"width:120px\">$${((Number(it.qty)||0)*(Number(it.price)||0)).toFixed(2)}</td>
      </tr>
    `; }).join("");

    // totals: PRIORIDAD a flags del invoice; fallback a estimate si faltan
    const effDiscount = (inv.discount !== undefined ? inv.discount : (est?.discount || 0));
    const effShipping = (inv.shipping !== undefined ? inv.shipping : (est?.shipping || 0));
    const effApplyTaxes = (inv.applyTaxes !== undefined ? inv.applyTaxes : (est?.applyTaxes || false));
    const effTaxRate = (inv.taxRate !== undefined ? inv.taxRate : (est?.taxRate || 0));
    const t = totalsFromBase({
      items,
      discount: effDiscount,
      shipping: effShipping,
      applyTaxes: !!effApplyTaxes,
      taxRate: Number(effTaxRate || 0),
    });

    const payments = Array.isArray(inv.payments) ? inv.payments : [];
    const paymentsTotal = payments.reduce((s,p)=> s + (Number(p.amount)||0), 0);
    const balanceDue = Math.max((t.total - paymentsTotal), 0);

    const paymentsRows = payments.length
      ? payments.map(p => `
        <tr>
          <td>${formatDateOut(p.date, settings)}</td>
          <td>${p.method || "—"}</td>
          <td>${p.note || "—"}</td>
          <td class="right">$${Number(p.amount||0).toFixed(2)}</td>
        </tr>`).join("")
      : `<tr><td colspan="4" class="muted">No payments recorded</td></tr>`;

    const sloganHtml = settings.slogan ? `<div style="font-size:13px;color:var(--muted);margin-top:4px;font-style:italic;">${settings.slogan}</div>` : '';
    const { titleFont, bodyFont, subtitleFont, accentFont } = resolveFonts(settings);
    const createdByHtml = inv.createdBy ? `<div style='margin-top:8px;font-size:12px;color:var(--muted);'>Created by: <strong style="color:var(--brand);">${inv.createdBy}</strong></div>` : '';
    const statusHtml = inv.status ? `<div style="margin-top:8px;"><span class="status-badge">${inv.status}</span></div>` : '';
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
  <title>Invoice – ${inv.number || inv.id}</title>
  <meta name="viewport" content="width=device-width,initial-scale=1" />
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
    body{font-family:${bodyFont};background:var(--bg);color:var(--ink);} 
    .company-name,.doc-title,h3,table.items th{font-family:${titleFont};color:var(--brand);} 
    h3{font-family:${subtitleFont};} 
    table.items th,table.items td{border-bottom:1px solid var(--line);} 
    .specs,.notes{font-family:${bodyFont};color:var(--muted);} 
    .badge{font-family:${accentFont};background:var(--accent);color:#fff;} 
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        ${settings.logoUrl ? `<img src="${settings.logoUrl}" style="height:60px;object-fit:contain;margin-bottom:8px;" alt="Company Logo" />` : ''}
        <div class="company-name">${settings.company || settings.legalName || ''}</div>
        ${sloganHtml}
      </div>
      <div class="meta">
        <div class="doc-title">Invoice</div>
        ${inv.number ? `<div class="doc-number">No. <span class="badge">${inv.number}</span></div>`:''}
        ${est?.number ? `<div style="margin-top:4px;color:var(--muted);font-size:12px;">From Estimate <span class="badge" style="background:var(--light-muted);">${est.number}</span></div>`:''}
        <div class="doc-date">Date: <strong>${formatDateOut(inv.date, settings)}</strong></div>
        ${statusHtml}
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
          <div class="company">
            <div style="font-size:1.2em;font-weight:700;color:var(--brand);margin-bottom:8px;">${settings.company || settings.legalName || ''}</div>
            ${[settings.addressLine1, settings.addressLine2].filter(Boolean).join(', ') ? `<div>${[settings.addressLine1, settings.addressLine2].filter(Boolean).join(', ')}</div>`:''}
            ${[settings.city, settings.state, settings.zip].filter(Boolean).join(', ') ? `<div>${[settings.city, settings.state, settings.zip].filter(Boolean).join(', ')}</div>`:''}
            ${settings.phone?`<div>${settings.phone}</div>`:''}
            ${settings.email?`<div>${settings.email}</div>`:''}
            ${settings.website?`<div>${settings.website}</div>`:''}
          </div>
        </div>
      </div>

      <table class="items">
        <thead>
          <tr>
            <th style="width:140px;">Photo</th>
            <th>Description & Specifications</th>
            <th class="center" style="width:80px;">Qty</th>
            <th class="right" style="width:120px;">Unit Price</th>
            <th class="right" style="width:120px;">Subtotal</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div class="summary">
        <table>
          <tbody>
            <tr><td>Subtotal</td><td class="right">$${t.subtotal.toFixed(2)}</td></tr>
            ${t.discount>0?`<tr><td>Discount</td><td class="right" style="color:var(--success);">- $${t.discount.toFixed(2)}</td></tr>`:''}
            ${t.shipping>0?`<tr><td>Shipping & Handling</td><td class="right">$${t.shipping.toFixed(2)}</td></tr>`:''}
            ${effApplyTaxes && t.tax>0?`<tr><td>Tax (${((est?.taxRate||effTaxRate||0)*100).toFixed(2)}%)</td><td class="right">$${t.tax.toFixed(2)}</td></tr>`:''}
            <tr class="total">
              <td style="font-size:18px;">Invoice Total</td>
              <td class="right" style="font-size:18px;">$${t.total.toFixed(2)}</td>
            </tr>
            ${paymentsTotal>0?`<tr class="paid"><td>Payments Received</td><td class="right">$${paymentsTotal.toFixed(2)}</td></tr>`:''}
            <tr class="balance">
              <td style="font-size:16px;">Balance Due</td>
              <td class="right" style="font-size:16px;">${balanceDue > 0 ? `$${balanceDue.toFixed(2)}` : '<span style="color:var(--success);">PAID</span>'}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="grid" style="margin-top:32px;">
        <div class="card">
          <h3>Payment History</h3>
          <table style="width:100%;border-collapse:collapse;margin-top:8px;">
            <thead>
              <tr>
                <th style="text-align:left;border-bottom:1px solid var(--line);padding:8px 4px;font-size:11px;color:var(--muted);">Date</th>
                <th style="text-align:left;border-bottom:1px solid var(--line);padding:8px 4px;font-size:11px;color:var(--muted);">Method</th>
                <th style="text-align:left;border-bottom:1px solid var(--line);padding:8px 4px;font-size:11px;color:var(--muted);">Description</th>
                <th style="text-align:right;border-bottom:1px solid var(--line);padding:8px 4px;font-size:11px;color:var(--muted);">Amount</th>
              </tr>
            </thead>
            <tbody>${paymentsRows}</tbody>
          </table>
        </div>
        <div class="card">
          <h3>Terms & Notes</h3>
          <div class="notes-content">${(est?.terms || settings.invoiceTerms || 'Payment due upon receipt. Thank you for your business.').replace(/\n/g,'<br>')}</div>
        </div>
      </div>

      <footer>
        <div class="footer-terms">Please include the invoice number on your payment. If paying by wire, confirm the account details with our office.</div>
        <div style="margin-top:12px;font-size:11px;">
          Thank you for your business! Questions about this invoice? Contact us at ${settings.phone || settings.email || 'your convenience'}.
        </div>
      </footer>
    </div>
  </div>
</body>
</html>`;
  }

  // ===== Endpoints HTML/PDF =====
  // Preview HTML (static sample) for Settings templates UI – placed BEFORE :id routes to avoid clash
  r.get("/preview/html", async (req, res) => {
    const settings = await loadSettings();
    
    // Allow variant override via query parameter for preview
    const variant = Number(req.query.variant) || settings.templates?.invoices?.variant || 2;
    const tempSettings = {
      ...settings,
      templates: {
        ...settings.templates,
        invoices: { variant: variant }
      }
    };
    
    const est = {
      id: 'preview_est',
      number: 'EST-2025-000',
      date: new Date().toISOString().slice(0,10),
      clientId: '',
      clientName: 'Tech Manufacturing Group',
      contactName: 'Alex Rivera',
      applyTaxes: true,
      taxRate: settings.taxRateNYC || 0.08875,
      discount: { type: 'percent', value: 5 },
      shipping: 85,
      deposit: { type: 'percent', value: 40 },
      leadTime: 'Production timeline: 10 business days after approval',
      notes: 'Derived from 3D design & prototype estimate preview.',
      terms: 'Payment due upon receipt. Files are released after balance confirmation.',
      items: [
        {
          id: 'i1',
          type: 'service',
          qty: 1,
          price: 1850,
          description: 'Conceptual 3D Modeling Package',
          imageUrl: '',
          specsSnapshot: {
            serviceType: 'Design & Engineering',
            deliverables: 'Native CAD + STEP + STL + glTF'
          }
        },
        {
          id: 'i2',
          type: 'service',
          qty: 1,
          price: 720,
          description: 'Photorealistic Rendering Suite (6 visuals)',
          specsSnapshot: {
            material: 'Digital Render',
            software: 'KeyShot + Blender'
          }
        },
        {
          id: 'i3',
          type: 'service',
          qty: 2,
          price: 285,
          description: 'Functional Prototype – SLA Resin',
          specsSnapshot: {
            material: 'Grey Pro Resin',
            dimensions: { w: 8, h: 5, d: 4, unit: 'in' },
            layerHeight: '50 microns'
          }
        }
      ]
    };
    const inv = {
      id: 0,
      number: 'INV-2025-000',
      estimateId: est.id,
      date: new Date().toISOString().slice(0,10),
      status: 'Draft',
      items: est.items.map(it=> ({...it})),
      payments: [ { date: new Date().toISOString().slice(0,10), amount: 1336.11, method: 'ACH Transfer', note: '40% project deposit' } ]
    };
    const html = await invoiceHtml(inv, est, tempSettings);
    res.setHeader('Content-Type','text/html');
    res.send(html);
  });
  async function getInvoice(req, res) {
    const id = Number(req.params.id);
    const list = await readJson(FILE, []);
    const inv = list.find(o => o.id === id);
    if (!inv) { res.status(404).send("Invoice not found"); return null; }
    return inv;
  }

  r.get("/:id/html", async (req, res) => {
    const inv = await getInvoice(req, res); if (!inv) return;
    const est = inv.estimateId ? await loadEstimate(inv.estimateId) : null;
    const settings = await loadSettings();
    const html = await invoiceHtml(inv, est, settings);
    res.setHeader("Content-Type", "text/html");
    res.send(html);
  });


  r.get("/:id/pdf", async (req, res) => {
    const inv = await getInvoice(req, res); if (!inv) return;
    const est = inv.estimateId ? await loadEstimate(inv.estimateId) : null;
    const settings = await loadSettings();
    const html = await invoiceHtml(inv, est, settings);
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
        format: 'A4',
        printBackground: true,
        margin: { top: '18mm', right: '12mm', bottom: '18mm', left: '12mm' }
      });
      res.setHeader('Content-Type','application/pdf');
      res.send(pdfBuffer);
    } finally {
      await browser.close();
    }
  });

  return r;
}
