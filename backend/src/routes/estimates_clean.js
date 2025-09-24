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
