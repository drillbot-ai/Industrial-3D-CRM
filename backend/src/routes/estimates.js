// ...existing code...
// backend/src/routes/estimates.js
import { Router } from "express";
import path from "path";
import { readJson, writeJson, nextId } from "../util/db.js";
import { generateNextNumber } from "../util/numbering.js";
import puppeteer from "puppeteer";
import { fontAssets, resolveFonts, resolveColorVars } from "../util/typography.js";

/**
 * Acepta `app` (legacy) o { DATA_DIR } (flex).
 */
export default function estimatesRouter(arg) {
  const DATA = arg?.get ? arg.get("DATA_DIR") : arg.DATA_DIR;
  const FILE = path.join(DATA, "estimates.json");
  const SETTINGS_FILE = path.join(DATA, "settings.json");

  const r = Router();

  // Endpoint para borrar estimate
  r.delete('/:id', async (req, res) => {
    const list = await readJson(FILE, []);
    const idx = list.findIndex(e => String(e.id) === String(req.params.id));
    if (idx === -1) return res.status(404).send('Estimate not found');
    list.splice(idx, 1);
    await writeJson(FILE, list);
    res.json({ success: true });
  });

  // --------- Helpers ---------
  async function loadSettings() {
    // Lee settings.json tal cual, sin defaults ni mezcla
    return await readJson(SETTINGS_FILE, {});
  }

  function nextSeq(list) {
    const max = list.reduce((m, e) => Math.max(m, Number(e.seq || 0)), 0);
    return max + 1;
  }
  function formatNumber(list, settings){
    const cfg = settings?.numbering?.estimates || { prefix:'EST', year:true, pad:3, startAt:1 };
    return generateNextNumber(list, cfg);
  }

  function totalsOf(est) {
    const items = est.items || [];
    const subtotal = items.reduce(
      (s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0),
      0
    );
    const discount =
      est.discount?.type === "percent"
        ? subtotal * ((Number(est.discount?.value) || 0) / 100)
        : Number(est.discount?.value || 0);

    const shipping = Number(est.shipping || 0);
    const base = Math.max(subtotal - discount + shipping, 0);

    const applyTaxes = !!est.applyTaxes;
    const taxRate = Number(est.taxRate || 0);
    const tax = applyTaxes ? base * taxRate : 0;

    const total = base + tax;

    const deposit =
      est.deposit?.type === "percent"
        ? total * ((Number(est.deposit?.value) || 0) / 100)
        : Number(est.deposit?.value || 0);

    const balance = Math.max(total - deposit, 0);

    return { subtotal, discount, shipping, base, tax, total, deposit, balance };
  }

  function css() {
    return `
      :root {
        --ink: #111;
        --muted: #6b7280;
        --line: #e5e7eb;
        --brand: #111827;
        --accent: #c4a962;
      }
      * { box-sizing: border-box; }
      body { margin:0; font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, "Apple Color Emoji", "Segoe UI Emoji"; color: var(--ink); }
      .wrap { width: 900px; margin: 24px auto; padding: 24px; }
      header { display:flex; align-items:center; gap:16px; border-bottom: 2px solid var(--line); padding-bottom: 16px; }
      header .brand { flex:1; }
      header h1 { margin:0; font-size: 22px; letter-spacing: .08em; color: var(--brand); }
      header .meta { text-align:right; font-size:14px; }
      .muted { color: var(--muted); }
      .grid { display:grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top:16px; }
      .card { border:1px solid var(--line); border-radius: 12px; padding: 14px; }
      h3 { margin:0 0 8px 0; font-size: 14px; letter-spacing:.06em; text-transform: uppercase; color: var(--brand);}
      .billto { font-size:14px; line-height:1.4; }
      .company { font-size:14px; line-height:1.4; }
      table.items { width:100%; border-collapse:collapse; margin-top:18px; }
      table.items th, table.items td { border-bottom:1px solid var(--line); padding:10px 8px; vertical-align:top; font-size:14px; }
      table.items th { text-align:left; letter-spacing:.06em; text-transform: uppercase; color:var(--brand); font-weight:600; }
  .thumb { width: 140px; height: 140px; object-fit: contain; background:#fff; border-radius:8px; border:1px solid var(--line); }
      .specs { color:var(--muted); font-size:12px; margin-top:4px; line-height:1.3; white-space:pre-wrap }
      .notes { font-size:13px; margin-top:6px; white-space: pre-wrap; }
      .right { text-align:right; }
      .summary { width: 380px; margin-left: auto; margin-top: 16px; border:1px solid var(--line); border-radius:12px; }
      .summary table { width:100%; border-collapse:collapse; }
      .summary td { padding:10px 12px; border-bottom:1px solid var(--line); font-size:14px; }
      .summary .total td { font-weight:700; background:#fafafa; }
      footer { margin-top:22px; font-size:12px; color:var(--muted); border-top:1px solid var(--line); padding-top:16px; }
      .badge { display:inline-block; padding:2px 8px; border-radius:999px; background:#f3f4f6; color:#111; font-size:12px; }
      .accent { color: var(--accent); }
    `;
  }

  async function html(estimate, settings, { mode = "client", DATA } = {}) {
    const items = estimate.items || [];
    // Cargar info de cliente desde clients.json si existe
    let clientInfo = {};
    try {
      const clients = await readJson(path.join(DATA, "clients.json"), []);
      clientInfo = clients.find(c => String(c.id) === String(estimate.clientId)) || {};
    } catch (e) {
      clientInfo = {};
    }
    // Obtener contacto (contact name) si existe contactId o contactName en estimate
    let contactName = estimate.contactName || "";
    if (!contactName && estimate.contactId) {
      try {
        const contacts = await readJson(path.join(DATA, "contacts.json"), []);
        const contact = contacts.find(c => String(c.id) === String(estimate.contactId));
        if (contact) contactName = contact.name || contact.fullName || "";
      } catch {}
    }
    // Solo una declaración de 's'
    const s = settings; // settings es el objeto leído de settings.json

    // Bill To
    const billToLines = [
      contactName,
      clientInfo.company || clientInfo.name || "",
      clientInfo.address || "",
      [clientInfo.city, clientInfo.state, clientInfo.zip].filter(Boolean).join(", "),
      clientInfo.phone || "",
      clientInfo.email || "",
      clientInfo.website || "",
      estimate.sidemark ? `Sidemark: ${estimate.sidemark}` : "",
      estimate.po ? `PO: ${estimate.po}` : "",
    ].filter(l => l && String(l).trim().length > 0);
    const billTo = billToLines.map((l, i) => i === 0 ? `<strong>${l}</strong>` : l).join("<br>");

    function fontAssets(settings){
      const map = {
        'Cinzel':'Cinzel:wght@400;500;600;700;900', 'Merriweather':'Merriweather:wght@300;400;700',
        'Playfair Display':'Playfair+Display:wght@400;500;600;700', 'Libre Baskerville':'Libre+Baskerville:wght@400;700',
        'Cormorant Garamond':'Cormorant+Garamond:wght@400;500;600;700', 'Inter':'Inter:wght@300;400;500;600;700',
        'Roboto':'Roboto:wght@300;400;500;700', 'Lato':'Lato:wght@300;400;700', 'Source Sans 3':'Source+Sans+3:wght@300;400;600;700',
        'Montserrat':'Montserrat:wght@400;500;600;700', 'Poppins':'Poppins:wght@400;500;600;700', 'Raleway':'Raleway:wght@300;400;500;600;700',
        'Nunito':'Nunito:wght@300;400;600;700', 'Open Sans':'Open+Sans:wght@300;400;600;700'
      };
      const raw = [settings.fontTitle, settings.fontSubtitle, settings.fontBody, settings.fontAccent].filter(Boolean);
      const baseNames = [...new Set(raw.map(f=> (f||'').split(',')[0].replace(/"/g,'').trim()))];
      const families = baseNames.map(n=> map[n]).filter(Boolean);
      if(!families.length) return '';
      return `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?${families.map(f=> 'family='+f).join('&')}&display=swap" rel="stylesheet">`;
    }
  const { titleFont, bodyFont, subtitleFont, accentFont } = resolveFonts(settings);
  const colorVars = resolveColorVars(settings);
    const style = `
      ${fontAssets(settings)}
      <style>
        :root { --ink:${colorVars.textColor}; --muted:${colorVars.textMutedColor}; --line:${colorVars.borderColor}; --brand:${colorVars.brandColor}; --accent:${colorVars.accentColor}; --bg:${colorVars.backgroundColor}; --surface:${colorVars.surfaceColor}; }
        body { font-family: ${bodyFont}; color: var(--ink); margin: 0; background:var(--bg); }
        .company-name, .estimate-title, h3, .info-block h4, .table th, .desc-title, .notes-block h4, .terms-block h4 { font-family: ${titleFont}; color:var(--ink); }
        .company-name { font-size: 2.2rem; font-weight: 700; letter-spacing: 1px; color:var(--brand); }
        .estimate-title { font-size: 1.5rem; font-weight: 600; text-align: right; color:var(--brand); }
        .info-blocks { display: flex; gap: 16px; margin-bottom: 18px; }
        .info-block { flex: 1; border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px; background: var(--surface); }
        .info-block h4 { margin: 0 0 8px 0; font-size: 1.05rem; font-weight: 700; letter-spacing: 0.5px; font-family:${subtitleFont}; color:var(--brand); }
        .info-block strong { font-size: 1.08rem; }
        .table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        .table th, .table td { padding: 10px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
        .table th { font-size: 1rem; font-weight: 600; color: var(--ink); background: var(--surface); }
        .table td { font-size: 0.98rem; }
        .desc-title { font-weight: 600; font-size: 1.05rem; margin-bottom: 2px; font-family:${accentFont}; color:var(--brand); }
        .desc-specs { font-size: 0.97rem; color: var(--muted); white-space: pre-line; }
        .notes-block, .terms-block { margin-top: 18px; font-size: 0.98rem; }
        .notes-block h4, .terms-block h4 { font-size: 1.05rem; font-weight: 700; margin-bottom: 6px; color:var(--brand); }
      </style>
    `;

    // Company Info
    // Usa el nombre de la empresa correctamente
    const companyLine = s.company;
    const addressLine = [s.addressLine1, s.addressLine2].filter(Boolean).join(", ");
    const cityStateZip = [s.city, s.state, s.zip].filter(Boolean).join(", ");
    // Company summary block (only required fields: name, address, city/state/zip, phone)
    const summaryBlock = `
  <div style=\"font-size:1.2em;font-weight:700;font-family:${titleFont};color:var(--brand);\">${companyLine || ''}</div>
      ${addressLine ? `<div>${addressLine}</div>` : ''}
      ${cityStateZip ? `<div>${cityStateZip}</div>` : ''}
      ${s.phone ? `<div>${s.phone}</div>` : ''}
      ${s.email ? `<div>${s.email}</div>` : ''}
      ${s.website ? `<div>${s.website}</div>` : ''}
    `;

    function specLines(sp) {
      if (!sp) return "";
      const dims = sp.dimensions || {};
      const arr = [];
      if (sp.material) arr.push(`Material: ${sp.material}`);
  // Finish + voltage + wattage + sockets ahora se expresan en oraciones dinámicas (dynamicFixtureLines)
      const dimsLine = [dims.w, dims.h, dims.d].some(Boolean)
        ? `Dimensions: ${dims.w || "-"} W × ${dims.h || "-"} H × ${dims.d || "-"} D ${dims.unit || ""}` : "";
      if (dimsLine) arr.push(dimsLine);
      return arr.join("<br>");
    }

      // Dynamic descriptive bullet lines per item (fixture logic)
      function dynamicFixtureLines(it){
        const sp = it.specsSnapshot || {};
        const catRaw = (sp.categoria || sp.category || it.category || '').toLowerCase();
        const category = catRaw;
        const ulYes = (sp.ulListed || it.ulListed || '').toString().toUpperCase()==='YES';
        const lines = [];
        const isLampshade = /lampshade|lamp\s*shade/.test(category);

        // Helper to push only if value is truthy
        const add = (cond, text)=>{ if(cond && text) lines.push(text.replace(/,+$/,'') + ','); };

        // Fabrication
        add(it.type==='fabrication' || category==='fabrication' || sp.fabrication==='yes', 'Labor and Material to fabricate');

        if(!isLampshade){
          if(ulYes){
            add(true,'Labor and materials to wire for U/L label test and list');
            add(true,'Retrofit as needed to comply with U/L specification');
          } else if(sp.rewireAmerican==='yes' || /sconce|chandelier|pendant|flush|lantern|table|floor/.test(category)){
            add(true,'Labor and materials to rewire for American standard');
          }
        }

        // Combine sockets + voltage + wattage into a single sentence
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

        // Mounting retrofit (category implies or explicit flag)
        add(sp.retrofitMounting==='yes' || (!isLampshade && /sconce|chandelier|pendant|flush|lantern/.test(category)), 'Retrofit as needed for mounting');

        // Plugin (table/floor) extras
        if(/table\s*lamp/.test(category) || /floor\s*lamp/.test(category)){
          add(sp.switchDistance, `With switch on cord ${sp.switchDistance} off the base`);
          add(sp.adjustableCenterRod==='yes', 'With adjustable center rod');
          add(sp.cordType, `Use ${sp.cordType} cord`);
          add(sp.keepOverallHeight==='yes', 'Keep overall height');
        }

        // Hardwire chain/canopy
        if(/chandelier|pendant|lantern|flush/.test(category)){
          add(sp.chainLength, `Provide ${sp.chainLength} ${(sp.chainType||'standard rectangular')} chain`);
          if(sp.canopyAction && sp.canopyStyle){
            if(sp.canopyAction==='provide') add(true, `Provide a ${sp.canopyStyle} canopy`);
            if(sp.canopyAction==='replace') add(true, `Replace canopy with a ${sp.canopyStyle} canopy`);
          }
          add(sp.keepOverallHeight==='yes', 'Keep overall height');
        }

        // Candle sleeves
        if(sp.candleSleeveMaterial){
          let sleeve = `Provide candle sleeve in ${sp.candleSleeveMaterial}`;
          if(sp.candleSleeveHeight) sleeve += `, ${sp.candleSleeveHeight}\" height`;
          add(true, sleeve.replace(/, $/,''));
        }

        // Finish variants (codes)
        if(sp.finishCode){
          add(sp.finishWithLacquer==='yes', `Finish #${sp.finishCode} with lacquer`);
          add(sp.finishNoLacquer==='yes', `Finish #${sp.finishCode} no lacquer`);
        }
        // Simple finish (sin código) convertido a oración
        if(sp.finish && !sp.finishCode){
          const lacquerPart = sp.finishNoLacquer==='yes' ? ', no lacquer' : (sp.finishWithLacquer==='yes' ? ', with lacquer' : '');
          add(true, `With finish ${sp.finish}${lacquerPart}`);
        }
        // Matching color
        add(sp.matchColorBody==='yes', 'Match color with body');

        // Overall height (solo si hay dimensión h)
        const dims = sp.dimensions || {};
        if(dims.h){
          let unit = dims.unit || '"';
          let val = dims.h + (unit.includes('"') ? '' : unit) + (unit.includes('"')? '' : '"');
          add(true, `Overall height ${val}`);
        }

        // Lampshade pricing omitted unless explicitly requested later (avoid clutter when little info)
        if(isLampshade && sp.showShadePricing==='yes'){
          lines.push('Pricing by largest dimension:');
          lines.push('Extra Small (3” - 6”) Paper $225 | Linen $275 | Silk $325 | Trim $50-$100');
          lines.push('Small (7” - 10”) Paper $300 | Linen $350 | Silk $400 | Diffuser $100-$150 | Trim $50-$100');
          lines.push('Medium (11” - 14”) Paper $350 | Linen $400 | Silk $450 | Diffuser $100-$150 | Trim $50-$100');
          lines.push('Large (15” - 19”) Paper $400 | Linen $450 | Silk $500 | Diffuser $125-$175 | Trim $75-$150');
          lines.push('Extra Large (20” - 25”) Paper $450-$500 | Linen $500-$550 | Silk $550-$600 | Diffuser $150-$200 | Trim $100-$175');
        }

        // De-duplicate while preserving order
        const seen = new Set();
        const finalLines = [];
        for(const l of lines){
          const key = l.trim().toLowerCase();
          if(!seen.has(key)){ seen.add(key); finalLines.push(l); }
        }
        return finalLines.join('\n');
      }

    const itemsRows = items.map(it => `
      <tr>
        <td>
          ${it.imageUrl
  ? `<img class="thumb" src="${it.imageUrl.startsWith('http') || it.imageUrl.startsWith('data:') ? it.imageUrl : 'http://localhost:4000/' + it.imageUrl.replace(/^\/+/, '')}" />`
  : `<div class="thumb" style="display:flex;align-items:center;justify-content:center;color:#999">No image</div>`
}
        </td>
        <td>
          <div><strong>${it.description || it.name || (it.type === "product" ? "Product" : "Custom item")}</strong></div>
          <div class="specs">${specLines(it.specsSnapshot || {})}</div>
          ${it.notes ? `<div class="notes">${it.notes}</div>` : ""}
        </td>
        <td class="right">${Number(it.qty || 0)}</td>
        <td class="right">$${Number(it.price || 0).toFixed(2)}</td>
        <td class="right">$${((Number(it.qty)||0)*(Number(it.price)||0)).toFixed(2)}</td>
      </tr>
    `).join("");

    // Totals
    const { subtotal, discount, shipping, tax, total, deposit, balance } = totalsOf(estimate);

    // Notas y términos por defecto
    const defaultNotes = `Payment methods accepted: Check, Wire transfer, Zelle.\nIf there are changes to the estimate, the total will be modified accordingly.`;
    const notesBlock = estimate.notes?.trim() ? estimate.notes : defaultNotes;
    // Términos por defecto
    const validityDays = estimate.validityDays || 30;
    const defaultTerms = `This estimate is valid for ${validityDays} days from the issue date.`;
    const termsBlock = (estimate.terms?.trim() ? estimate.terms : defaultTerms).trim();

  const sloganHtml = s.slogan ? `<div style="font-size:12px;color:#555;margin-top:4px;">${s.slogan}</div>` : '';
  const createdByHtml = estimate.createdBy ? `<div style='margin-top:6px;font-size:12px;'>Created by: <strong>${estimate.createdBy}</strong></div>` : '';
  return `
<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${estimate.number || "Estimate"}</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${css()}</style>
${style}
</head>
<body>
  <div class="wrap">
    <header style="display:flex;justify-content:space-between;align-items:flex-start;gap:32px;">
      <div style="flex:1;min-width:220px;">
        ${s.logoUrl ? `<img src="${s.logoUrl}" style="height:54px;object-fit:contain" />` : ""}
  <div style="font-size:2.2em;font-weight:900;margin-top:8px;font-family:${titleFont};color:var(--brand);">${companyLine}</div>
        ${sloganHtml}
      </div>
      <div style="text-align:right;min-width:220px;">
  <div style="font-size:1.5em;font-weight:700;font-family:${titleFont};color:var(--brand);">Estimate</div>
        <div style="margin-top:4px;">${estimate.number ? `<span class=\"badge\">${estimate.number}</span>` : ""}</div>
        <div style="margin-top:6px;">Date: <strong>${estimate.date || ""}</strong></div>
        ${createdByHtml}
      </div>
    </header>

    <div style="display:flex; gap:18px; margin-top:16px;">
  <div class="card" style="flex:1;background:#fff;">
  <h3>Bill To</h3>
        <div class="billto">${billTo}</div>
  </div>
  <div class="card" style="flex:1;background:#fff;">
  <h3>Company Info</h3>
        <div class="company">${summaryBlock}</div>
      </div>
    </div>

    <table class="items">
      <thead>
        <tr>
          <th style="width:150px">Photo</th>
          <th>Description</th>
          <th class="right" style="width:90px">Qty</th>
          <th class="right" style="width:100px">Unit Price</th>
          <th class="right" style="width:120px">Subtotal</th>
        </tr>
      </thead>
      <tbody>${items.map(it => {
        const raw = it.imageUrl || "";
        let src = raw;
        if (raw && !(raw.startsWith('http') || raw.startsWith('data:'))) {
          // asegurar prefijo host y quitar /api si se añadió
            const cleaned = raw.replace(/^\/+/,'');
            src = `http://localhost:4000/${cleaned}`;
        }
        const dyn = dynamicFixtureLines(it);
        return `
        <tr>
          <td>
            ${raw ? `<img class="thumb" src="${src}" alt="">` : `<div class=\"thumb\" style=\"display:flex;align-items:center;justify-content:center;color:#999;background:#fafafa\">No image</div>`}
          </td>
          <td>
            <div><strong>${it.description || it.name || (it.type === "product" ? "Product" : "Custom item")}</strong></div>
            <div class="specs">${specLines(it.specsSnapshot || {})}</div>
            ${dyn ? `<div class="notes" style="margin-top:6px;white-space:pre-line">${dyn}</div>`: ''}
            ${it.notes ? `<div class="notes" style="margin-top:6px;">${it.notes}</div>` : ""}
          </td>
          <td class="right">${Number(it.qty || 0)}</td>
          <td class="right">$${Number(it.price || 0).toFixed(2)}</td>
          <td class="right">$${((Number(it.qty)||0)*(Number(it.price)||0)).toFixed(2)}</td>
        </tr>`; }).join("")}
      </tbody>
    </table>

    <div style="display:flex; justify-content:flex-end; margin-top:16px;">
      <div class="summary">
        <table>
          <tr><td>Subtotal</td><td class="right">$${subtotal.toFixed(2)}</td></tr>
          ${discount>0 ? `<tr><td>Discount</td><td class="right">- $${discount.toFixed(2)}</td></tr>`:''}
          ${shipping>0 ? `<tr><td>Shipping</td><td class="right">$${shipping.toFixed(2)}</td></tr>`:''}
          ${(estimate.applyTaxes && tax>0) ? `<tr><td>Tax</td><td class="right">$${tax.toFixed(2)}</td></tr>`:''}
          <tr class="total"><td>Total</td><td class="right accent">$${total.toFixed(2)}</td></tr>
          ${deposit>0 ? `<tr><td>Deposit</td><td class="right">- $${deposit.toFixed(2)}</td></tr>`:''}
          <tr><td>Balance</td><td class="right">$${balance.toFixed(2)}</td></tr>
        </table>
      </div>
    </div>

  <div class="card" style="margin-top:16px;background:#fff;"><strong>Notes:</strong><br/>${notesBlock.replace(/\n/g,"<br/>")}</div>
    <footer>${termsBlock.replace(/\n/g,"<br/>")}</footer>
  </div>
</body>
</html>
    `;
  }
  // --------- CRUD ---------
  r.get("/", async (_req, res) => {
    res.json(await readJson(FILE, []));
  });

  // Preview (static sample) HTML – MUST be before :id/html to avoid param route capturing 'preview'
  r.get("/preview/html", async (req, res) => {
    const settings = await loadSettings();
    const variant = Number(req.query.variant||1);
    const sampleEstimate = {
      id: 'preview_est',
      seq: 0,
      number: 'EST-2025-000',
      date: new Date().toISOString().slice(0,10),
      clientId: '',
      clientName: 'Sample Client LLC',
      contactName: 'Jane Client',
      status: 'Draft',
      applyTaxes: true,
      taxRate: settings.taxRateNYC || 0.08875,
      discount: { type: 'percent', value: 5 },
      shipping: 120,
      deposit: { type: 'percent', value: 30 },
      leadTime: '6-8 weeks',
      validityWeeks: 4,
      notes: 'Custom brass fixture with antique finish. Includes installation hardware.',
      terms: 'This estimate is valid for 30 days.',
      items: [
        { id:'i1', type:'product', qty:2, price:850, description:'Pendant Fixture – Large', imageUrl:'', specsSnapshot:{ material:'Brass', finish:'Antique', voltage:'120V', wattage:'60W', dimensions:{ w:20, h:28, d:20, unit:'in' } }, notes:'Include extra downrod.' },
        { id:'i2', type:'custom', qty:4, price:180, description:'Custom Glass Shade', specsSnapshot:{ material:'Glass', finish:'Frosted', dimensions:{ w:6, h:6, d:6, unit:'in' } }, notes:'' }
      ]
    };
    res.setHeader('Content-Type','text/html');
    res.send(await html(sampleEstimate, settings, { DATA }));
  });

  r.post("/", async (req, res) => {
    const list = await readJson(FILE, []);
    // Si el body trae un id válido, úsalo; si no, genera uno único
    let id = req.body.id;
    // Patch: always assign a unique id if missing, empty, or null
    if (!id || typeof id !== 'string' || !id.startsWith('est_')) {
      id = nextId(list);
    }

    // NO asignamos número si el cliente manda uno explícito (p.ej. migraciones).
    // Por defecto, asignamos número al crear (guardar).
  const settings = await loadSettings();
  const seq = nextSeq(list);
  const number = req.body.number || formatNumber(list, settings);

    const est = {
      id,
      seq,
      number,
      date: req.body.date || new Date().toISOString().slice(0, 10),
      clientId: req.body.clientId || "",
      clientName: req.body.clientName || "",
      contactId: req.body.contactId || "",
      contactName: req.body.contactName || "",
  status: req.body.status || "Draft", // Nuevo campo de estado
  sidemark: req.body.sidemark || "",
  po: req.body.po || "",
  createdBy: req.body.createdBy || "",
      applyTaxes: !!req.body.applyTaxes,
      taxRate: Number(req.body.taxRate || 0),
      discount: req.body.discount || { type: "amount", value: 0 },
      shipping: Number(req.body.shipping || 0),
      deposit: req.body.deposit || { type: "percent", value: 0 },
      leadTime: req.body.leadTime || "",
      validityWeeks: Number(req.body.validityWeeks || 0),
      notes: req.body.notes || "",
      terms: req.body.terms || "",
      items: Array.isArray(req.body.items) ? req.body.items : [],
    };

    // Auto-generate sidemark if empty
    if (!est.sidemark || !String(est.sidemark).trim()) {
      est.sidemark = est.number || `EST-${est.id}`;
    }

    list.push(est);
    await writeJson(FILE, list);
    res.json(est);
  });

  // Endpoint para HTML de estimate
  r.get("/:id/html", async (req, res) => {
    const list = await readJson(FILE, []);
    const settings = await loadSettings();
    const est = list.find(e => String(e.id) === String(req.params.id));
    if (!est) return res.status(404).send("Estimate not found");
    res.setHeader("Content-Type", "text/html");
    res.send(await html(est, settings, { DATA }));
  });


  // Endpoint para PDF de estimate
  r.get("/:id/pdf", async (req, res) => {
    const list = await readJson(FILE, []);
    const settings = await loadSettings();
    const est = list.find(e => String(e.id) === String(req.params.id));
    if (!est) return res.status(404).send("Estimate not found");
    const htmlContent = await html(est, settings, { DATA });

  // PDF alta fidelidad (screen media, fuentes & assets listos) con márgenes razonables
    const browser = await puppeteer.launch();
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1300, height: 1800, deviceScaleFactor: 2 });
      await page.setContent(htmlContent, { waitUntil: "networkidle0" });
      await page.emulateMediaType('screen');
      // Esperar fuentes
      try { await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve())); } catch {}
      // Esperar imágenes pendientes
      try { await page.evaluate(async () => { const imgs=[...document.images]; await Promise.all(imgs.map(i=> i.complete && i.naturalWidth>0 ? Promise.resolve() : new Promise(r=>{i.addEventListener('load',r,{once:true}); i.addEventListener('error',r,{once:true});}))); }); } catch {}
      // Inyectar @page para asegurar margen 0 si no existe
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

  r.put("/:id", async (req, res) => {
    const list = await readJson(FILE, []);
    const idx = list.findIndex(e => String(e.id) === String(req.params.id));
    if (idx === -1) return res.status(404).send("Estimate not found");

    // Actualiza el estimate con los datos recibidos
  const incoming = { ...req.body };
  if (incoming.status === undefined) delete incoming.status; // mantener status previo si no viene
  // preserve existing metadata if fields omitted
  ["sidemark","po","createdBy"].forEach(k=> { if (incoming[k] === undefined) delete incoming[k]; });
  // Permitir almacenar referencias a workOrderId e invoiceId si se envían
  // (no hacer nada especial; simplemente se sobrescriben si vienen)
  list[idx] = { ...list[idx], ...incoming, id: list[idx].id, seq: list[idx].seq, number: list[idx].number };
    await writeJson(FILE, list);
    res.json(list[idx]);
  });

  return r;
}
