// ...existing code...
// backend/src/routes/estimates.js
import { Router } from "express";
import path from "path";
import { readJson, writeJson, nextId } from "../util/db.js";
import { generateNextNumber } from "../util/numbering.js";
import puppeteer from "puppeteer";
import { fontAssets, resolveFonts, resolveColorVars } from "../util/typography.js";
import { formatDateOut } from "../util/dateFormat.js";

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

  // Enhanced CSS for modern professional design (Variant 2)
  function cssBaseVar2() {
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
    
    .summary .total td {
      font-weight: 700;
      font-size: 16px;
      background: linear-gradient(135deg, var(--accent-light) 0%, #e0f2fe 100%);
      color: var(--brand);
    }
    
    .summary .deposit td {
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

  // Completely new design (Variant 3) - Clean minimalist approach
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
    
    .company-details {
      font-size: 14px;
      color: var(--muted);
      line-height: 1.4;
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
    
    .doc-meta {
      text-align: right;
      font-size: 14px;
      line-height: 1.8;
    }
    
    .doc-number {
      font-size: 18px;
      font-weight: 600;
      color: var(--brand);
    }
    
    .parties {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 60px;
      margin: 50px 0;
    }
    
    .party-section h3 {
      font-size: 16px;
      font-weight: 600;
      color: var(--brand);
      margin: 0 0 15px 0;
      text-transform: uppercase;
      letter-spacing: 1px;
      border-bottom: 2px solid var(--accent);
      padding-bottom: 5px;
      display: inline-block;
    }
    
    .party-details {
      font-size: 15px;
      line-height: 1.7;
      color: var(--ink);
    }
    
    .items-section {
      margin: 50px 0;
    }
    
    .section-title {
      font-size: 20px;
      font-weight: 600;
      color: var(--brand);
      margin: 0 0 25px 0;
      text-align: center;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    
    table.items {
      width: 100%;
      border-collapse: collapse;
      margin: 0;
    }
    
    table.items th {
      background: var(--brand);
      color: white;
      font-size: 13px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      padding: 18px 15px;
      text-align: left;
      border: none;
    }
    
    table.items td {
      padding: 20px 15px;
      vertical-align: top;
      font-size: 14px;
      border-bottom: 1px solid var(--line);
    }
    
    table.items tr:hover td {
      background: var(--surface-alt);
    }
    
    .item-image {
      text-align: center;
    }
    
    .thumb {
      width: 100px;
      height: 100px;
      object-fit: contain;
      border: 1px solid var(--line);
      background: white;
    }
    
    .item-description {
      font-weight: 600;
      font-size: 15px;
      color: var(--brand);
      margin-bottom: 8px;
    }
    
    .item-specs {
      color: var(--muted);
      font-size: 12px;
      line-height: 1.5;
      margin: 8px 0;
      font-style: italic;
    }
    
    .item-notes {
      font-size: 13px;
      color: var(--ink);
      margin-top: 10px;
      padding: 8px;
      background: var(--accent-light);
      border-radius: 3px;
    }
    
    .right {
      text-align: right;
      font-weight: 600;
    }
    
    .center {
      text-align: center;
      font-weight: 600;
    }
    
    .totals {
      margin: 40px 0;
      display: flex;
      justify-content: flex-end;
    }
    
    .summary {
      width: 350px;
      border: 2px solid var(--brand);
    }
    
    .summary table {
      width: 100%;
      border-collapse: collapse;
    }
    
    .summary td {
      padding: 12px 20px;
      font-size: 15px;
      border-bottom: 1px solid var(--line);
    }
    
    .summary td:first-child {
      font-weight: 600;
    }
    
    .summary .right {
      text-align: right;
    }
    
    .summary tr:last-child td {
      border-bottom: none;
    }
    
    .summary .total td {
      background: var(--brand);
      color: white;
      font-weight: 700;
      font-size: 18px;
    }
    
    .summary .balance td {
      background: var(--accent);
      color: white;
      font-weight: 700;
      font-size: 16px;
    }
    
    .terms-notes {
      margin-top: 50px;
      padding-top: 30px;
      border-top: 2px solid var(--line);
    }
    
    .terms-title {
      font-size: 18px;
      font-weight: 600;
      color: var(--brand);
      margin: 0 0 20px 0;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    
    .terms-content {
      font-size: 14px;
      line-height: 1.7;
      color: var(--ink);
    }
    
    footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid var(--line);
      font-size: 12px;
      color: var(--muted);
      text-align: center;
      font-style: italic;
    }
    
    @media print {
      body { background: white; }
      .wrap { padding: 20px; }
    }
    `;
  }

  // Default CSS function (now points to Variant 2)
  function cssBase() {
    return cssBaseVar2();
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

  const { titleFont, bodyFont, subtitleFont, accentFont } = resolveFonts(settings);
  const colorVars = resolveColorVars(settings);
  const style = `\n${fontAssets(settings)}\n<style>\n:root { --ink:${colorVars.textColor}; --muted:${colorVars.textMutedColor}; --line:${colorVars.borderColor}; --brand:${colorVars.brandColor}; --accent:${colorVars.accentColor}; --bg:${colorVars.backgroundColor}; --surface:${colorVars.surfaceColor}; }\nbody{font-family:${bodyFont};background:var(--bg);color:var(--ink);} .company-name,.doc-title,h3,table.items th{font-family:${titleFont};color:var(--brand);} h3{font-family:${subtitleFont};} .badge{font-family:${accentFont};background:var(--accent);color:#fff;} table.items th,table.items td{border-bottom:1px solid var(--line);} .specs,.notes{font-family:${bodyFont};color:var(--muted);} </style>`;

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

    // Continue with items and table generation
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

  const { titleFont, bodyFont, subtitleFont, accentFont } = resolveFonts(settings);
  const colorVars = resolveColorVars(settings);
  const style = `\n${fontAssets(settings)}\n<style>\n:root { --ink:${colorVars.textColor}; --muted:${colorVars.textMutedColor}; --line:${colorVars.borderColor}; --brand:${colorVars.brandColor}; --accent:${colorVars.accentColor}; --bg:${colorVars.backgroundColor}; --surface:${colorVars.surfaceColor}; }\nbody{font-family:${bodyFont};background:var(--bg);color:var(--ink);} .company-name,.doc-title,h3,table.items th{font-family:${titleFont};color:var(--brand);} h3{font-family:${subtitleFont};} .badge{font-family:${accentFont};background:var(--accent);color:#fff;} table.items th,table.items td{border-bottom:1px solid var(--line);} .specs,.notes{font-family:${bodyFont};color:var(--muted);} </style>`;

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

  async function htmlVar3(estimate, settings, { mode = "client", DATA } = {}) {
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
    
    const s = settings;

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

    // Company Info
    const companyLine = s.company;
    const addressLine = [s.addressLine1, s.addressLine2].filter(Boolean).join(", ");
    const cityStateZip = [s.city, s.state, s.zip].filter(Boolean).join(", ");
    const companyDetails = [
      addressLine,
      cityStateZip,
      s.phone,
      s.email,
      s.website
    ].filter(Boolean).join(" • ");

    // Totals
    const { subtotal, discount, shipping, tax, total, deposit, balance } = totalsOf(estimate);

    // Notes
    const defaultNotes = `Payment methods accepted: Check, Wire transfer, Zelle.\nIf there are changes to the estimate, the total will be modified accordingly.`;
    const notesBlock = estimate.notes?.trim() ? estimate.notes : defaultNotes;
    const validityDays = estimate.validityDays || 30;
    const defaultTerms = `This estimate is valid for ${validityDays} days from the issue date.`;
    const termsBlock = (estimate.terms?.trim() ? estimate.terms : defaultTerms).trim();

    return `
<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${estimate.number || 'Estimate'}</title>
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>${cssBaseVar3()}</style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="company-section">
        ${s.logoUrl ? `<img src="${s.logoUrl}" style="height:80px;object-fit:contain;margin-bottom:20px;" alt="Company Logo" />` : ''}
        <div class="company-name">${companyLine || ''}</div>
        ${s.slogan ? `<div style="font-size:14px;color:var(--muted);font-style:italic;margin-top:5px;">${s.slogan}</div>` : ''}
        <div class="company-details">${companyDetails}</div>
      </div>
      
      <div class="document-info">
        <div class="doc-title">Estimate</div>
        <div class="doc-meta">
          ${estimate.number ? `<div class="doc-number">No. ${estimate.number}</div>` : ''}
          <div><strong>Date:</strong> ${formatDateOut(estimate.date, settings)}</div>
          ${estimate.status ? `<div><strong>Status:</strong> ${estimate.status}</div>` : ''}
          ${estimate.createdBy ? `<div><strong>Created by:</strong> ${estimate.createdBy}</div>` : ''}
        </div>
      </div>
    </header>

    <div class="parties">
      <div class="party-section">
        <h3>Bill To</h3>
        <div class="party-details">${billTo}</div>
      </div>
      <div class="party-section">
        <h3>From</h3>
        <div class="party-details">
          <strong>${s.company || ''}</strong><br>
          ${addressLine ? `${addressLine}<br>` : ''}
          ${cityStateZip ? `${cityStateZip}<br>` : ''}
          ${s.phone ? `Phone: ${s.phone}<br>` : ''}
          ${s.email ? `Email: ${s.email}<br>` : ''}
          ${s.website ? `Web: ${s.website}` : ''}
        </div>
      </div>
    </div>

    <div class="items-section">
      <div class="section-title">Items & Services</div>
      
      <table class="items">
        <thead>
          <tr>
            <th style="width:120px;">Image</th>
            <th>Description</th>
            <th style="width:80px;" class="center">Qty</th>
            <th style="width:120px;" class="right">Unit Price</th>
            <th style="width:120px;" class="right">Total</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(it => {
            const raw = it.imageUrl || '';
            let src = raw;
            if (raw && !(raw.startsWith('http') || raw.startsWith('data:'))) {
              src = `http://localhost:4000/${raw.replace(/^\/+/, '')}`;
            }
            const specs = specLines(it.specsSnapshot || {});
            const dyn = dynamicFixtureLines(it);
            
            return `
            <tr>
              <td class="item-image">
                ${raw ? 
                  `<img class="thumb" src="${src}" alt="Product Image" />` : 
                  `<div class="thumb" style="display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:11px;text-align:center;border-style:dashed;">No Image</div>`
                }
              </td>
              <td>
                <div class="item-description">
                  ${it.description || it.name || (it.type === 'product' ? 'Product' : 'Custom item')}
                </div>
                ${specs ? `<div class="item-specs">${specs}</div>` : ''}
                ${dyn ? `<div class="item-notes">${dyn}</div>` : ''}
                ${it.notes ? `<div class="item-notes">${it.notes}</div>` : ''}
              </td>
              <td class="center">${Number(it.qty || 0)}</td>
              <td class="right">$${Number(it.price || 0).toFixed(2)}</td>
              <td class="right">$${((Number(it.qty) || 0) * (Number(it.price) || 0)).toFixed(2)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>

    <div class="totals">
      <div class="summary">
        <table>
          <tbody>
            <tr><td>Subtotal</td><td class="right">$${subtotal.toFixed(2)}</td></tr>
            ${discount > 0 ? `<tr><td>Discount</td><td class="right">-$${discount.toFixed(2)}</td></tr>` : ''}
            ${shipping > 0 ? `<tr><td>Shipping</td><td class="right">$${shipping.toFixed(2)}</td></tr>` : ''}
            ${(estimate.applyTaxes && tax > 0) ? `<tr><td>Tax</td><td class="right">$${tax.toFixed(2)}</td></tr>` : ''}
            <tr class="total">
              <td>Total Amount</td>
              <td class="right">$${total.toFixed(2)}</td>
            </tr>
            ${deposit > 0 ? `<tr><td>Deposit Required</td><td class="right">$${deposit.toFixed(2)}</td></tr>` : ''}
            <tr class="balance">
              <td>Balance Due</td>
              <td class="right">$${balance.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="terms-notes">
      <div class="terms-title">Terms & Conditions</div>
      <div class="terms-content">
        <strong>Notes:</strong><br>
        ${notesBlock.replace(/\n/g, '<br>')}<br><br>
        <strong>Terms:</strong><br>
        ${termsBlock.replace(/\n/g, '<br>')}
      </div>
    </div>

    <footer>
      Thank you for considering our services. We appreciate your business.
    </footer>
  </div>
</body>
</html>`;
  }

  // --------- CRUD ---------
<html>
<head>
  <meta charset="utf-8" />
  <title>${estimate.number || 'Estimate'}</title>
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>${cssBase()}</style>
  ${style}
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        ${s.logoUrl ? `<img src="${s.logoUrl}" style="height:60px;object-fit:contain;margin-bottom:8px;" alt="Company Logo" />` : ''}
        <div class="company-name">${companyLine || ''}</div>
        ${sloganHtml}
      </div>
      <div class="meta">
        <div class="doc-title">Estimate</div>
        ${estimate.number ? `<div class="doc-number">No. <span class="badge">${estimate.number}</span></div>`:''}
        <div class="doc-date">Date: <strong>${formatDateOut(estimate.date, settings)}</strong></div>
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
          <div class="company">${summaryBlock}</div>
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
        <tbody>
          ${items.map(it => {
            const raw = it.imageUrl || '';
            let src = raw;
            if (raw && !(raw.startsWith('http') || raw.startsWith('data:'))) {
              src = `http://localhost:4000/${raw.replace(/^\/+/, '')}`;
            }
            const dyn = dynamicFixtureLines(it);
            const specs = specLines(it.specsSnapshot || {});
            
            return `
            <tr>
              <td style="text-align:center;">
                ${raw ? 
                  `<img class="thumb" src="${src}" alt="Product Image" />` : 
                  `<div class="thumb" style="display:flex;align-items:center;justify-content:center;color:var(--light-muted);background:var(--surface-alt);font-size:11px;text-align:center;">No Image<br>Available</div>`
                }
              </td>
              <td>
                <div style="font-weight:600;color:var(--brand);font-size:15px;margin-bottom:8px;">
                  ${it.description || it.name || (it.type === 'product' ? 'Product' : 'Custom item')}
                </div>
                ${specs ? `<div class="specs">${specs}</div>` : ''}
                ${dyn ? `<div class="notes">${dyn}</div>` : ''}
                ${it.notes ? `<div style="margin-top:8px;padding:6px;background:var(--accent-light);border-radius:4px;font-size:12px;color:var(--brand);">${it.notes}</div>` : ''}
              </td>
              <td class="center" style="font-weight:600;">${Number(it.qty || 0)}</td>
              <td class="right" style="font-weight:600;">$${Number(it.price || 0).toFixed(2)}</td>
              <td class="right" style="font-weight:600;color:var(--brand);">$${((Number(it.qty) || 0) * (Number(it.price) || 0)).toFixed(2)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>

      <div class="summary">
        <table>
          <tbody>
            <tr><td>Subtotal</td><td class="right">$${subtotal.toFixed(2)}</td></tr>
            ${discount > 0 ? `<tr><td>Discount</td><td class="right" style="color:var(--success);">- $${discount.toFixed(2)}</td></tr>` : ''}
            ${shipping > 0 ? `<tr><td>Shipping & Handling</td><td class="right">$${shipping.toFixed(2)}</td></tr>` : ''}
            ${(estimate.applyTaxes && tax > 0) ? `<tr><td>Tax (${((estimate.taxRate || 0) * 100).toFixed(2)}%)</td><td class="right">$${tax.toFixed(2)}</td></tr>` : ''}
            <tr class="total">
              <td style="font-size:18px;">Total Amount</td>
              <td class="right" style="font-size:18px;">$${total.toFixed(2)}</td>
            </tr>
            ${deposit > 0 ? `<tr class="deposit"><td>Deposit Required</td><td class="right">$${deposit.toFixed(2)}</td></tr>` : ''}
            <tr class="balance">
              <td>Balance Due</td>
              <td class="right">$${balance.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="notes-section">
        <h3>Terms & Notes</h3>
        <div class="notes-content">${notesBlock.replace(/\n/g, '<br>')}</div>
      </div>
      
      <footer>
        <div class="footer-terms">${termsBlock.replace(/\n/g, '<br>')}</div>
        <div style="margin-top:12px;font-size:11px;">
          Thank you for your business! For questions about this estimate, please contact us at ${s.phone || s.email || 'your convenience'}.
        </div>
      </footer>
    </div>
  </div>
</body>
</html>`;
  }
  // --------- CRUD ---------
  r.get("/", async (_req, res) => {
    res.json(await readJson(FILE, []));
  });

  // Preview HTML with variant selection
  r.get("/preview/html", async (req, res) => {
    const settings = await loadSettings();
    const variant = Number(req.query.variant || 2); // Default to variant 2
    const sampleEstimate = {
      id: 'preview_est',
      seq: 0,
      number: 'EST-2025-000',
      date: new Date().toISOString().slice(0,10),
      clientId: '',
      clientName: 'Tech Manufacturing Group',
      contactName: 'Alex Rivera',
      status: 'Draft',
      applyTaxes: true,
      taxRate: settings.taxRateNYC || 0.08875,
      discount: { type: 'percent', value: 5 },
      shipping: 85,
      deposit: { type: 'percent', value: 40 },
      leadTime: 'Production timeline: 10 business days after approval',
      validityWeeks: 4,
      notes: 'Scope covers concept development, visualization, and two functional SLA prototypes. Deliverables include STEP, STL, and glTF files.',
      terms: 'This estimate is valid for 30 days. Work begins with a 40% deposit and remaining balance is due upon delivery of approved assets.',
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
          },
          notes: 'Includes two design review sessions and revision cycle.'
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
          },
          notes: 'Optimized for marketing decks and immersive demos.'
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
          },
          notes: 'Includes support removal, sanding, and UV curing.'
        }
      ]
    };
    
    try {
      let htmlContent;
      if (variant === 3) {
        htmlContent = await htmlVar3(sampleEstimate, settings, { DATA });
      } else {
        // Default to variant 2 (existing template)
        htmlContent = await html(sampleEstimate, settings, { DATA });
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(htmlContent);
    } catch (error) {
      console.error('Error generating estimate preview:', error);
      res.status(500).json({ error: 'Failed to generate preview', details: error.message });
    }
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
