// backend/src/routes/invoices.js
import { Router } from "express";
import path from "path";
import puppeteer from "puppeteer";
import { readJson, writeJson, nextId } from "../util/db.js";
import { generateNextNumber } from "../util/numbering.js";
import { fontAssets, resolveFonts, resolveColorVars } from "../util/typography.js";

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
      :root { --ink:#111; --muted:#6b7280; --line:#e5e7eb; --brand:#111827; --accent:#c4a962; }
      *{ box-sizing:border-box }
      body{ margin:0; font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial; color:var(--ink); background:#fff; }
      .wrap{ width:900px; margin:24px auto; padding:24px; }
      header{ display:flex; align-items:flex-start; justify-content:space-between; gap:16px; border-bottom:2px solid var(--line); padding-bottom:16px; }
      .company-name{ font-size:2.2rem; font-weight:900; letter-spacing:1px; font-family:'Cinzel',serif; }
      .doc-title{ font-size:1.5rem; font-weight:700; font-family:'Cinzel',serif; }
      .muted{ color:var(--muted) }
      .grid{ display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-top:16px; }
      .card{ border:1px solid var(--line); border-radius:12px; padding:14px; background:#fff; }
      h3{ margin:0 0 8px 0; font-size:14px; letter-spacing:.06em; text-transform:uppercase; color:var(--brand); font-family:'Cinzel',serif; }
      table.items{ width:100%; border-collapse:collapse; margin-top:18px; }
      table.items th, table.items td{ border-bottom:1px solid var(--line); padding:10px 8px; vertical-align:top; font-size:14px; }
      table.items th{ text-align:left; letter-spacing:.06em; text-transform:uppercase; color:var(--brand); font-weight:600; font-family:'Cinzel',serif; }
      .right{ text-align:right } .center{ text-align:center }
  .thumb{ width:120px; height:120px; object-fit:contain; border-radius:8px; border:1px solid var(--line); background:#fff; }
      .specs{ color:var(--muted); font-size:12px; margin-top:4px; line-height:1.3; white-space:pre-wrap }
      .notes{ font-size:13px; margin-top:6px; white-space:pre-wrap }
      .summary{ width:420px; margin-left:auto; margin-top:16px; border:1px solid var(--line); border-radius:12px; }
      .summary table{ width:100%; border-collapse:collapse }
      .summary td{ padding:10px 12px; border-bottom:1px solid var(--line); font-size:14px; }
      .summary .total td{ font-weight:700; background:#fafafa; }
      .badge{ display:inline-block; padding:3px 10px; border-radius:999px; background:#f3f4f6; color:#111; font-size:12px; }
      footer{ margin-top:22px; font-size:12px; color:var(--muted); border-top:1px solid var(--line); padding-top:16px; }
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
    const items = (inv.items && inv.items.length ? inv.items : est.items) || []; // <— prioridad a invoice.items
    const client = await loadClient(est.clientId);
    // Resolve contact name from estimate if present
    let contactName = est.contactName || "";
    if (!contactName && est.contactId) {
      try {
        const contacts = await readJson(path.join(DATA, "contacts.json"), []);
        const contact = contacts.find(c => String(c.id) === String(est.contactId));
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

    const rows = items.map(it => {
      const dyn = dynamicFixtureLines(it);
      return `
      <tr>
        <td style=\"width:130px\">${imgCell(it.imageUrl)}</td>
        <td>
          <div><strong>${it.description || it.name || (it.type === "product" ? "Product" : "Custom item")}</strong></div>
          <div class=\"specs\">${specLines(it.specsSnapshot || {})}</div>
          ${dyn ? `<div class=\"notes\" style=\"margin-top:6px;white-space:pre-line\">${dyn}</div>` : ''}
          ${it.notes ? `<div class=\"notes\"><span class=\"label\">Notes</span><br>${it.notes}</div>` : ""}
        </td>
        <td class=\"center\" style=\"width:80px\">${Number(it.qty || 0)}</td>
        <td class=\"right\"  style=\"width:120px\">$${Number(it.price||0).toFixed(2)}</td>
        <td class=\"right\"  style=\"width:120px\">$${((Number(it.qty)||0)*(Number(it.price)||0)).toFixed(2)}</td>
      </tr>
    `; }).join("");

    // totals: PRIORIDAD a flags del invoice; fallback a estimate si faltan
    const effDiscount = (inv.discount !== undefined ? inv.discount : est.discount);
    const effShipping = (inv.shipping !== undefined ? inv.shipping : est.shipping);
    const effApplyTaxes = (inv.applyTaxes !== undefined ? inv.applyTaxes : est.applyTaxes);
    const effTaxRate = (inv.taxRate !== undefined ? inv.taxRate : est.taxRate);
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
          <td>${(p.date||"").slice(0,10)}</td>
          <td>${p.method || "—"}</td>
          <td>${p.note || "—"}</td>
          <td class="right">$${Number(p.amount||0).toFixed(2)}</td>
        </tr>`).join("")
      : `<tr><td colspan="4" class="muted">No payments recorded</td></tr>`;

  const sloganHtml = settings.slogan ? `<div style=\"font-size:12px;color:${settings.textMutedColor || '#555'};margin-top:4px;\">${settings.slogan}</div>` : "";
  function fontAssets(settings){
    const map = {'Cinzel':'Cinzel:wght@400;500;600;700;900','Merriweather':'Merriweather:wght@300;400;700','Playfair Display':'Playfair+Display:wght@400;500;600;700','Libre Baskerville':'Libre+Baskerville:wght@400;700','Cormorant Garamond':'Cormorant+Garamond:wght@400;500;600;700','Inter':'Inter:wght@300;400;500;600;700','Roboto':'Roboto:wght@300;400;500;700','Lato':'Lato:wght@300;400;700','Source Sans 3':'Source+Sans+3:wght@300;400;600;700','Montserrat':'Montserrat:wght@400;500;600;700','Poppins':'Poppins:wght@400;500;600;700','Raleway':'Raleway:wght@300;400;500;600;700','Nunito':'Nunito:wght@300;400;600;700','Open Sans':'Open+Sans:wght@300;400;600;700'};
    const raw=[settings.fontTitle,settings.fontSubtitle,settings.fontBody,settings.fontAccent].filter(Boolean);
    const names=[...new Set(raw.map(f=> (f||'').split(',')[0].replace(/"/g,'').trim()))];
    const fam=names.map(n=> map[n]).filter(Boolean);
    if(!fam.length) return '';
    return `<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\"><link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin><link href=\"https://fonts.googleapis.com/css2?${fam.map(f=> 'family='+f).join('&')}&display=swap\" rel=\"stylesheet\">`;
  }
  const titleFont = settings.fontTitle || 'Cinzel, serif';
  const bodyFont = settings.fontBody || 'Inter, system-ui, sans-serif';
  const subtitleFont = settings.fontSubtitle || titleFont;
  const accentFont = settings.fontAccent || titleFont;
  // Revert: show Created by in header
  const createdByHtml = inv.createdBy ? `<div style='margin-top:6px;font-size:12px;'>Created by: <strong>${inv.createdBy}</strong></div>` : '';
  const colorVars = { backgroundColor: settings.backgroundColor || '#ffffff', surfaceColor: settings.surfaceColor || '#ffffff', textColor: settings.textColor || '#111', textMutedColor: settings.textMutedColor || '#6b7280', borderColor: settings.borderColor || '#e5e7eb', brandColor: settings.brandColor || '#111827', accentColor: settings.accentColor || settings.brandColor || '#c4a962' };
  return `
<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Invoice – ${inv.number || inv.id}</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${cssBase()}</style>
${fontAssets(settings)}
<style>
  :root { --ink:${colorVars.textColor}; --muted:${colorVars.textMutedColor}; --line:${colorVars.borderColor}; --brand:${colorVars.brandColor}; --accent:${colorVars.accentColor}; --bg:${colorVars.backgroundColor}; --surface:${colorVars.surfaceColor}; }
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
        <div class="doc-title">Invoice</div>
        ${inv.number ? `<div style="margin-top:4px">No. <span class="badge">${inv.number}</span></div>` : ""}
        ${est.number ? `<div class="muted" style="margin-top:2px">Estimate <span class="badge">${est.number}</span></div>` : ""}
        <div style="margin-top:6px">Date: <strong>${(inv.date || "").slice(0,10)}</strong></div>
        <div style="margin-top:6px">Status: <strong>${inv.status || "Draft"}</strong></div>
      </div>
    </header>

    <div class="grid" style="margin-top:16px">
      <div class="card">
  <h3>Bill To</h3>
        <div class="billto">${billTo}</div>
      </div>
      <div class="card">
        <h3>Company Info</h3>
        <div class="company">
          ${(settings.company?.name || settings.company || settings.legalName || "") ? `<div><strong>${settings.company?.name || settings.company || settings.legalName || ""}</strong></div>` : ""}
          ${settings.slogan ? `<div style='font-size:12px;color:#555;margin-top:2px;'>${settings.slogan}</div>` : ''}
          ${settings.company?.address ? `<div>${settings.company.address}</div>` : (settings.addressLine1 ? `<div>${settings.addressLine1}</div>` : "")}
          ${settings.company?.city || settings.company?.state || settings.company?.zip ? `<div>${[settings.company?.city || settings.city, settings.company?.state || settings.state, settings.company?.zip || settings.zip].filter(Boolean).join(', ')}</div>` : (([settings.city, settings.state, settings.zip].filter(Boolean).length)? `<div>${[settings.city, settings.state, settings.zip].filter(Boolean).join(', ')}</div>` : "")}
          ${(settings.company?.phone || settings.phone) ? `<div>${settings.company?.phone || settings.phone}</div>` : ""}
          ${(settings.email) ? `<div>${settings.email}</div>` : ''}
          ${(settings.website) ? `<div>${settings.website}</div>` : ''}
        </div>
      </div>
    </div>

    <table class="items">
      <thead>
        <tr>
          <th>Photo</th>
          <th>Description</th>
          <th class="center">Qty</th>
          <th class="right">Unit Price</th>
          <th class="right">Subtotal</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>

    <div class="summary">
      <table>
        <tbody>
          <tr><td>Subtotal</td><td class="right">$${t.subtotal.toFixed(2)}</td></tr>
          ${t.discount > 0 ? `<tr><td>Discount</td><td class="right">- $${t.discount.toFixed(2)}</td></tr>` : ''}
          ${t.shipping > 0 ? `<tr><td>Shipping</td><td class="right">$${t.shipping.toFixed(2)}</td></tr>` : ''}
          ${effApplyTaxes && t.tax > 0 ? `<tr><td>Tax</td><td class="right">$${t.tax.toFixed(2)}</td></tr>` : ''}
          <tr class="total"><td>Total</td><td class="right">$${t.total.toFixed(2)}</td></tr>
          ${paymentsTotal>0 ? `<tr><td>Payments received</td><td class="right">- $${paymentsTotal.toFixed(2)}</td></tr>`: ''}
          <tr class="total"><td><strong>Balance due</strong></td><td class="right"><strong>$${balanceDue.toFixed(2)}</strong></td></tr>
        </tbody>
      </table>
    </div>

    <div class="grid" style="margin-top:16px">
      <div class="card">
        <h3>Payments</h3>
        <table style="width:100%; border-collapse:collapse;">
          <thead>
            <tr>
              <th style="text-align:left; border-bottom:1px solid var(--line); padding:6px 4px;">Date</th>
              <th style="text-align:left; border-bottom:1px solid var(--line); padding:6px 4px;">Method</th>
              <th style="text-align:left; border-bottom:1px solid var(--line); padding:6px 4px;">Description</th>
              <th style="text-align:right; border-bottom:1px solid var(--line); padding:6px 4px;">Amount</th>
            </tr>
          </thead>
          <tbody>${paymentsRows}</tbody>
        </table>
      </div>
      <div class="card">
        <h3>Terms & Notes</h3>
        <div class="notes">${(est.terms || settings.invoiceTerms || "Payment due upon receipt. Thank you for your business.").replace(/\n/g,"<br>")}</div>
      </div>
    </div>

    <footer>Please include the invoice number on your payment. If paying by wire, confirm the account details with our office.</footer>
  </div>
</body>
</html>
    `;
  }

  // ===== Endpoints HTML/PDF =====
  // Preview HTML (static sample) for Settings templates UI – placed BEFORE :id routes to avoid clash
  r.get("/preview/html", async (req, res) => {
    const settings = await loadSettings();
    const est = {
      id: 'preview_est',
      number: 'EST-2025-000',
      date: new Date().toISOString().slice(0,10),
      clientId: '',
      clientName: 'Sample Client LLC',
      contactName: 'Jane Client',
      applyTaxes: true,
      taxRate: settings.taxRateNYC || 0.08875,
      discount: { type: 'percent', value: 5 },
      shipping: 95,
      deposit: { type: 'percent', value: 30 },
      leadTime: '6-8 weeks',
      notes: 'Derived from estimate preview.',
      terms: 'Sample invoice terms.',
      items: [
        { id:'i1', type:'product', qty:1, price:1250, description:'Chandelier – 6 Light', imageUrl:'', specsSnapshot:{ material:'Brass', finish:'Polished', voltage:'120V', wattage:'6x40W', dimensions:{ w:32, h:24, d:32, unit:'in'} } },
        { id:'i2', type:'product', qty:3, price:180, description:'Wall Sconce', specsSnapshot:{ material:'Steel', finish:'Matte Black', voltage:'120V', wattage:'60W'} }
      ]
    };
    const inv = {
      id: 0,
      number: 'INV-2025-000',
      estimateId: est.id,
      date: new Date().toISOString().slice(0,10),
      status: 'Draft',
      items: est.items.map(it=> ({...it})),
      payments: [ { date: new Date().toISOString().slice(0,10), amount: 500, method: 'Wire', note: 'Deposit' } ]
    };
    const html = await invoiceHtml(inv, est, settings);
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
    const est = await loadEstimate(inv.estimateId); if (!est) return res.status(404).send("Estimate not found");
    const settings = await loadSettings();
    const html = await invoiceHtml(inv, est, settings);
    res.setHeader("Content-Type", "text/html");
    res.send(html);
  });


  r.get("/:id/pdf", async (req, res) => {
    const inv = await getInvoice(req, res); if (!inv) return;
    const est = await loadEstimate(inv.estimateId); if (!est) return res.status(404).send("Estimate not found");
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
