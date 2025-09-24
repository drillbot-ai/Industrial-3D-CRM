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
      --line: #e5e7eb;
      --brand: #1e40af;
      --accent: #3b82f6;
      --accent-light: #dbeafe;
      --warning: #f59e0b;
      --success: #10b981;
      --light-line: #f3f4f6;
      --light-muted: #9ca3af;
      --surface: #ffffff;
      --surface-alt: #f8fafc;
    }
    
    * { 
      box-sizing: border-box; 
    }
    
    body {
      margin: 0;
      color: var(--ink);
      background: #f9fafb;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      line-height: 1.5;
    }
    
    .wrap {
      max-width: 800px;
      margin: 20px auto;
      background: var(--surface);
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
    }
    
    header {
      background: linear-gradient(135deg, var(--brand) 0%, var(--accent) 100%);
      color: white;
      padding: 32px;
      position: relative;
    }
    
    header::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><pattern id="grain" patternUnits="userSpaceOnUse" width="100" height="100"><circle cx="20" cy="20" r="1" fill="white" opacity="0.1"/><circle cx="80" cy="80" r="1" fill="white" opacity="0.1"/><circle cx="40" cy="60" r="1" fill="white" opacity="0.08"/></pattern></defs><rect width="100" height="100" fill="url(%23grain)"/></svg>');
      pointer-events: none;
    }
    
    .brand {
      position: relative;
      z-index: 1;
    }
    
    .company-name {
      font-size: 1.8rem;
      font-weight: 700;
      margin: 0 0 4px 0;
      text-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    }
    
    .meta {
      position: relative;
      z-index: 1;
      text-align: right;
      margin-top: 16px;
    }
    
    .doc-title {
      font-size: 2.2rem;
      font-weight: 800;
      margin: 0 0 8px 0;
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
      color: rgba(255, 255, 255, 0.9);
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
    
    @media print {
      body { background: white; }
      .wrap { padding: 20px; }
    }
    `;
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

  // Default CSS function (now points to Variant 2)
  function cssBase() {
    return cssBaseVar2();
  }

  // HTML function that uses configured template variant
  async function html(estimate, settings, { mode = "client", DATA } = {}) {
    const items = estimate.items || [];
    
    // Get the configured variant for estimates (default to 2)
    const configuredVariant = settings.templates?.estimates?.variant || 2;
    
    // Choose CSS based on configured variant
    const cssToUse = configuredVariant === 3 ? cssBaseVar3() : cssBaseVar2();
    
    return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${estimate.number || 'Estimate'}</title>
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>${cssToUse}</style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        <div class="company-name">${settings.company || 'CRM Company'}</div>
      </div>
      <div class="meta">
        <div class="doc-title">Estimate</div>
        <div class="doc-number">${estimate.number || 'DRAFT'}</div>
        <div class="doc-date">Date: ${estimate.date || new Date().toLocaleDateString()}</div>
      </div>
    </header>

    <div class="content">
      <div class="grid">
        <div class="card">
          <h3>Bill To</h3>
          <div class="billto">
            <strong>${estimate.contactName || estimate.clientName || 'Client Name'}</strong><br>
            Company Address
          </div>
        </div>
        <div class="card">
          <h3>Company Info</h3>
          <div class="company">
            Company Details
          </div>
        </div>
      </div>

      <table class="items">
        <thead>
          <tr>
            <th>Description</th>
            <th>Qty</th>
            <th>Price</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(item => `
            <tr>
              <td>${item.description || 'Item'}</td>
              <td>${item.qty || 1}</td>
              <td>$${(item.price || 0).toFixed(2)}</td>
              <td>$${((item.qty || 1) * (item.price || 0)).toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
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
          price: 750,
          description: '3D Prototype Printing (2x units)',
          imageUrl: '',
          specsSnapshot: {
            material: 'PLA Pro',
            resolution: '0.2mm layer height',
            finish: 'Sanded and painted'
          },
          notes: 'Final prototypes ready for client presentation.'
        }
      ]
    };

    try {
      let htmlContent;
      if (variant === 3) {
        htmlContent = await htmlVar3(sampleEstimate, settings, { DATA });
      } else {
        htmlContent = await html(sampleEstimate, settings, { DATA });
      }
      res.set("Content-Type", "text/html");
      res.send(htmlContent);
    } catch (err) {
      console.error("Preview error:", err);
      res.status(500).send("Error generating preview");
    }
  });

  // Simple htmlVar3 function
  async function htmlVar3(estimate, settings, { mode = "client", DATA } = {}) {
    return `<!doctype html>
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
        <div class="company-name">CRM Company</div>
        <div>Classic Template - Variant 3</div>
      </div>
      <div class="document-info">
        <div class="doc-title">Estimate</div>
        <div class="doc-meta">
          <div class="doc-number">${estimate.number || 'DRAFT'}</div>
          <div>Date: ${estimate.date || new Date().toLocaleDateString()}</div>
        </div>
      </div>
    </header>

    <div class="parties">
      <div class="party-section">
        <h3>Bill To</h3>
        <div>${estimate.contactName || estimate.clientName || 'Client Name'}</div>
      </div>
      <div class="party-section">
        <h3>From</h3>
        <div>Company Details</div>
      </div>
    </div>

    <div class="items-section">
      <h3>Items & Services</h3>
      <!-- Items table would go here -->
      <p>Classic green template - Coming soon...</p>
    </div>
  </div>
</body>
</html>`;
  }

  r.get("/:id", async (req, res) => {
    const list = await readJson(FILE, []);
    const item = list.find((e) => String(e.id) === String(req.params.id));
    if (!item) return res.status(404).send("Not found");
    res.json(item);
  });

  r.post("/", async (req, res) => {
    const list = await readJson(FILE, []);
    const settings = await loadSettings();
    const item = {
      id: nextId(list),
      seq: nextSeq(list),
      ...req.body,
      createdAt: new Date().toISOString(),
    };
    if (!item.number) {
      item.number = formatNumber(list, settings);
    }
    list.push(item);
    await writeJson(FILE, list);
    res.json(item);
  });

  r.put("/:id", async (req, res) => {
    const list = await readJson(FILE, []);
    const idx = list.findIndex((e) => String(e.id) === String(req.params.id));
    if (idx === -1) return res.status(404).send("Not found");
    const updated = { ...list[idx], ...req.body, updatedAt: new Date().toISOString() };
    list[idx] = updated;
    await writeJson(FILE, list);
    res.json(updated);
  });

  return r;
}