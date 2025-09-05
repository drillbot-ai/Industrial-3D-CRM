// backend/src/routes/purchaseorders.js
// Purchase Orders (external vendor POs) distinct from internal work orders and simple purchases log.
// Each PO groups multiple line items ordered from a vendor and tracks received quantities.
// Basic workflow statuses: Draft -> Sent -> Acknowledged -> Partially Received -> Received -> Closed / Cancelled.
// Auto-transition logic: if all qtyReceived >= qty => Received; if some received => Partially Received.

import { Router } from 'express';
import path from 'path';
import { readJson, writeJson, nextId } from '../util/db.js';
import { generateNextNumber } from "../util/numbering.js";
import { fontAssets, resolveFonts, resolveColorVars } from "../util/typography.js";
import { formatDateOut } from "../util/dateFormat.js";

console.log('[load] purchaseorders router module loaded');
export default function purchaseOrdersRouter({ DATA_DIR }) {
  console.log('[init] purchaseorders router init with DATA_DIR', DATA_DIR);
  const r = Router();
  const FILE = path.join(DATA_DIR, 'purchaseorders.json');
  const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
  const VENDORS_FILE = path.join(DATA_DIR, 'vendors.json');

  async function readList() { return (await readJson(FILE, [])) || []; }
  async function writeList(list){ await writeJson(FILE, list); }
  async function loadSettings(){ return await readJson(SETTINGS_FILE, {}); }
  async function loadVendors(){ return await readJson(VENDORS_FILE, []); }

  function nextSeq(list){ return list.reduce((m,o)=> Math.max(m, Number(o.seq||0)), 0) + 1; }
  function nextNumber(list, settings){
    const cfg = settings?.numbering?.purchaseOrders || { prefix:'PO', year:true, pad:4, startAt:1 };
    return generateNextNumber(list, cfg);
  }

  function computeTotals(po){
    const items = po.items || [];
    const subtotal = items.reduce((s,it)=> s + (Number(it.qty)||0) * (Number(it.unitCost)||0), 0);
    const ordered = subtotal; // backward compat
    const received = items.reduce((s,it)=> s + (Math.min(Number(it.qtyReceived)||0, Number(it.qty)||0)) * (Number(it.unitCost)||0), 0);
    const shipping = Number(po.shipping)||0;
    const discount = Number(po.discount)||0; // allow negative or positive, treat as absolute subtraction
    const taxRate = (po.taxRate !== undefined ? Number(po.taxRate) : Number(po.taxRateNYC || 0) ) || 0;
    const taxableBase = Math.max(0, subtotal + shipping - Math.abs(discount));
    const tax = taxableBase * taxRate;
    const total = taxableBase + tax;
    const payments = Array.isArray(po.payments)? po.payments : [];
    const paymentsTotal = payments.reduce((s,p)=> s + (Number(p.amount)||0), 0);
    const balance = total - paymentsTotal;
    return { ordered, received, subtotal, shipping, discount, taxRate, tax, total, paymentsTotal, balance };
  }

  function autoStatus(po){
    const items = po.items || [];
    if(['Cancelled','Closed'].includes(po.status)) return po.status;
    const anyRecv = items.some(it=> (Number(it.qtyReceived)||0) > 0);
    const allFull = items.length>0 && items.every(it=> (Number(it.qtyReceived)||0) >= (Number(it.qty)||0));
    if (anyRecv) return allFull ? 'Received' : 'Partially Received';
    return po.status || 'Draft';
  }

  // Per-router logger
  r.use((req,_res,next)=> { console.log('[po]', req.method, req.originalUrl); next(); });

  // List all POs
  r.get('/', async (_req,res)=> {
    try { res.json(await readList()); }
    catch(e){ res.status(500).json({ error: e.message }); }
  });

  async function loadSettings(){ return await readJson(SETTINGS_FILE, {}); }

  function poHtml(po, settings){
    // Unified layout + typography (mirrors Orders / Estimates / Invoices)
    const { titleFont, bodyFont, subtitleFont, accentFont } = resolveFonts(settings);
    const colors = resolveColorVars(settings);
    function cssBase(){return `:root{--line:${colors.borderColor};--muted:${colors.textMutedColor};--brand:${colors.brandColor};--accent:${colors.accentColor};--bg:${colors.backgroundColor};--surface:${colors.surfaceColor};--ink:${colors.textColor};}
*{box-sizing:border-box}
body{margin:0;font-family:${bodyFont};background:var(--bg);color:var(--ink);}
.wrap{width:900px;max-width:100%;margin:24px auto;padding:24px;background:var(--surface);}
header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;border-bottom:2px solid var(--line);padding-bottom:16px;}
.company-name{font-size:2.2rem;font-weight:900;letter-spacing:1px;font-family:${titleFont};color:var(--brand);}
.doc-title{font-size:1.5rem;font-weight:700;font-family:${titleFont};color:var(--brand);}
 h3{margin:0 0 8px 0;font-size:14px;letter-spacing:.06em;text-transform:uppercase;font-family:${subtitleFont};color:var(--brand);}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px;}
.card{border:1px solid var(--line);border-radius:12px;padding:14px;background:var(--surface);}
table.items{width:100%;border-collapse:collapse;margin-top:20px;}
table.items th,table.items td{border-bottom:1px solid var(--line);padding:10px 8px;vertical-align:top;font-size:13px;}
table.items th{text-align:left;letter-spacing:.06em;text-transform:uppercase;font-weight:600;font-family:${titleFont};color:var(--brand);background:var(--surface);font-size:11px;}
.thumb{width:120px;height:120px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:#fff;}
.right{text-align:right}.center{text-align:center}
.badge{display:inline-block;padding:3px 10px;border-radius:999px;background:var(--accent);color:#fff;font-size:12px;letter-spacing:.05em;font-family:${accentFont};}
.muted{color:var(--muted);font-size:12px;}
footer{margin-top:32px;font-size:12px;color:var(--muted);border-top:1px solid var(--line);padding-top:16px;}
.totals-table{width:100%;border-collapse:collapse;}
.totals-table td{padding:6px 0;font-size:13px;border-bottom:1px solid var(--line);} 
.totals-table tr:last-child td{border-bottom:none;}
.balance{font-size:16px;font-weight:700;}
.payments-table{width:100%;border-collapse:collapse;}
.payments-table th,.payments-table td{padding:6px 4px;border-bottom:1px solid var(--line);font-size:12px;text-align:left;}
.payments-table th.right,.payments-table td.right{text-align:right;}
@media print{.wrap{margin:0;padding:16px;} .card{page-break-inside:avoid;}}
`;}
    
    // --- helper for image cell (unchanged) ---
    function imgCell(url){ if(!url) return `<div class='thumb' style='display:flex;align-items:center;justify-content:center;color:#999;font-size:10px'>No image</div>`; const src = (url.startsWith('http')||url.startsWith('data:'))? url : `http://localhost:4000/${url.replace(/^\/+/,'')}`; return `<img class='thumb' src='${src}' />`; }
    const totals = computeTotals(po);
    const itemsRows = (po.items||[]).map(it=> {
      const lineSubtotal = (Number(it.qty)||0)*(Number(it.unitCost)||0);
      return `<tr>
        <td style='width:130px'>${imgCell(it.imageUrl||'')}</td>
        <td><div><strong>${it.description||'Item'}</strong></div>${it.notes?`<div class='muted' style='margin-top:4px;white-space:pre-wrap'>${it.notes}</div>`:''}</td>
        <td class='center' style='width:80px'>${it.qty||0}</td>
        <td class='right' style='width:100px'>$${Number(it.unitCost||0).toFixed(2)}</td>
        <td class='right' style='width:120px'>$${lineSubtotal.toFixed(2)}</td>
      </tr>`;
    }).join('') || `<tr><td colspan='5' class='muted'>No items</td></tr>`;

    // Vendor details (attempt to parse vendorRef or look for vendorId vendor object) – simplified
    let vendorHtml = '';
    const vName = po.vendor || '';
    vendorHtml += `<div><strong>${vName}</strong></div>`;
    if(po.vendorRef) vendorHtml += `<div class='muted'>Ref: ${po.vendorRef}</div>`;
    if(po.vendorContact) vendorHtml += `<div>${po.vendorContact}</div>`;
    if(po.vendorAddress) vendorHtml += `<div style='white-space:pre-wrap'>${po.vendorAddress}</div>`;
    if(po.vendorCity || po.vendorState || po.vendorZip) vendorHtml += `<div>${[po.vendorCity, po.vendorState, po.vendorZip].filter(Boolean).join(', ')}</div>`;
    if(po.vendorPhone) vendorHtml += `<div>Tel: ${po.vendorPhone}</div>`;
    if(po.vendorEmail) vendorHtml += `<div>Email: ${po.vendorEmail}</div>`;
    if(po.vendorWebsite) vendorHtml += `<div>${po.vendorWebsite}</div>`;

    const companyInfo = (()=>{
      const lines = [];
      const name = settings.company || settings.legalName || '';
      if(name) lines.push(`<div><strong>${name}</strong></div>`);
      const slogan = settings.slogan ? `<div style='font-size:12px;color:#555;margin-top:2px;'>${settings.slogan}</div>` : '';
      if(slogan) lines.push(slogan);
      const address = [settings.addressLine1, settings.addressLine2].filter(Boolean).join(', ');
      if(address) lines.push(`<div>${address}</div>`);
      const cityLine = [settings.city, settings.state, settings.zip].filter(Boolean).join(', ');
      if(cityLine) lines.push(`<div>${cityLine}</div>`);
      if(settings.phone) lines.push(`<div>${settings.phone}</div>`);
      if(settings.email) lines.push(`<div>${settings.email}</div>`);
      if(settings.website) lines.push(`<div>${settings.website}</div>`);
      return lines.join('');
    })();

  const paymentsRows = (Array.isArray(po.payments)? po.payments: []).map(p=> `<tr><td>${p.id||''}</td><td>${formatDateOut(p.date, settings)}</td><td>${p.type||''}</td><td>${p.description||''}</td><td class='right'>$${Number(p.amount||0).toFixed(2)}</td></tr>`).join('') || `<tr><td colspan='5' class='muted'>No payments</td></tr>`;

    const summaryHtml = `<table class='totals-table' style='width:100%;'>
      <tr><td>Subtotal</td><td class='right'>$${totals.subtotal.toFixed(2)}</td></tr>
      <tr><td>Shipping</td><td class='right'>$${totals.shipping.toFixed(2)}</td></tr>
      <tr><td>Discount</td><td class='right'>-$${Math.abs(totals.discount).toFixed(2)}</td></tr>
      <tr><td>Taxes (${(totals.taxRate*100).toFixed(2)}%)</td><td class='right'>$${totals.tax.toFixed(2)}</td></tr>
      <tr><td class='summary-strong'>Total</td><td class='right summary-strong'>$${totals.total.toFixed(2)}</td></tr>
      <tr><td>Payments Total</td><td class='right'>$${totals.paymentsTotal.toFixed(2)}</td></tr>
      <tr><td class='balance'>Balance</td><td class='right balance'>$${totals.balance.toFixed(2)}</td></tr>
    </table>`;

    const terms = (settings.terms && (settings.terms.purchase || settings.terms.order || settings.terms.invoice || settings.terms.estimate)) || '';

    const sloganHtml = settings.slogan ? `<div style='font-size:12px;color:#555;margin-top:4px;'>${settings.slogan}</div>` : '';
  return `<!doctype html><html><head><meta charset='utf-8'/><title>PO ${po.number}</title><meta name='viewport' content='width=device-width,initial-scale=1'/>${fontAssets(settings)}<style>${cssBase()}</style></head><body><div class='wrap'>
      <header>
        <div style='flex:1;min-width:220px;'>
            ${settings.logoUrl?`<img src='${settings.logoUrl}' style='height:54px;object-fit:contain' />`:''}
            <div class='company-name' style='margin-top:6px;'>${settings.company || settings.legalName || ''}</div>
          ${sloganHtml}
        </div>
          <div style='text-align:right;min-width:220px;'>
            <div class='doc-title'>Purchase Order</div>
          <div style='margin-top:4px'>No. <span class='badge'>${po.number}</span></div>
          <div style='margin-top:6px'>Date: <strong>${formatDateOut(po.date, settings)}</strong></div>
          ${po.expectedDate?`<div style='margin-top:4px'>Expected: <strong>${formatDateOut(po.expectedDate, settings)}</strong></div>`:''}
          ${po.status?`<div style='margin-top:6px'>Status: <strong>${po.status}</strong></div>`:''}
          ${po.createdBy?`<div style='margin-top:6px;font-size:12px;'>Created by: <strong>${po.createdBy}</strong></div>`:''}
        </div>
      </header>
      <div class='grid-2'>
        <div class='card'><h3 class='section-title'>Bill To</h3>${vendorHtml}</div>
  <div class='card'><h3 class='section-title'>Company Info</h3><div>${companyInfo.replace('<strong','<strong').replace(/<div><strong>(.*?)<\/strong><\/div>/,'<div><strong>$1</strong></div>')}</div></div>
      </div>
      <table class='items'>
        <thead><tr><th style='width:130px'>Photo</th><th>Description</th><th style='width:80px' class='center'>Qty</th><th style='width:100px' class='right'>Unit Price</th><th style='width:120px' class='right'>Subtotal</th></tr></thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <div class='grid' style='grid-template-columns:1fr 1fr;align-items:start;margin-top:24px;'>
        <div class='card'>
          <h3 class='section-title'>Payments Sent</h3>
          <table class='payments-table' style='width:100%;border-collapse:collapse;'>
            <thead><tr><th style='width:60px'>ID</th><th style='width:80px'>Date</th><th style='width:80px'>Type</th><th>Description</th><th style='width:90px' class='right'>Amount</th></tr></thead>
            <tbody>${paymentsRows}</tbody>
          </table>
        </div>
        <div class='card'>
          <h3 class='section-title'>Summary</h3>
          ${summaryHtml}
        </div>
      </div>
      ${po.notes?`<div class='card' style='margin-top:24px;'><h3 class='section-title'>Notes</h3><div style='font-size:13px;white-space:pre-wrap;'>${po.notes}</div></div>`:''}
      ${terms?`<div class='card' style='margin-top:16px;'><h3 class='section-title'>Terms</h3><div style='font-size:12px;white-space:pre-wrap;'>${terms}</div></div>`:''}
      <footer>Generated ${new Date().toLocaleString()}</footer>
    </div></body></html>`;
  }

  // HTML export
  r.get('/:id/html', async (req,res)=>{
    try {
      const list = await readList();
      const po = list.find(p=> String(p.id) === String(req.params.id));
      if(!po) return res.status(404).send('Not found');
      const settings = await loadSettings();
      res.setHeader('Content-Type','text/html');
      res.send(poHtml(po, settings));
    } catch(e){ res.status(500).send(e.message); }
  });

  // PDF export (dynamic puppeteer import so server can start without module present until needed)
  r.get('/:id/pdf', async (req,res)=>{
    try {
      const list = await readList();
      const po = list.find(p=> String(p.id) === String(req.params.id));
      if(!po) return res.status(404).send('Not found');
      const settings = await loadSettings();
      const html = poHtml(po, settings);
      let puppeteer;
      try { puppeteer = (await import('puppeteer')).default; }
      catch(e){ return res.status(500).send('PDF generation unavailable (puppeteer not installed)'); }
      let browser;
      try {
        browser = await puppeteer.launch();
      } catch(launchErr){
        return res.status(500).send('Launch failed: '+launchErr.message);
      }
      try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1300, height: 1800, deviceScaleFactor: 2 });
        await page.setContent(html, { waitUntil:'networkidle0' });
        await page.emulateMediaType('screen');
        try { await page.evaluate(()=> document.fonts? document.fonts.ready : null); } catch {}
        const pdf = await page.pdf({ format:'A4', printBackground:true, margin:{ top:'18mm', right:'12mm', bottom:'18mm', left:'12mm' } });
        res.setHeader('Content-Type','application/pdf');
        res.send(pdf);
      } catch(e){
        res.status(500).send(e.message);
      } finally { try { await browser?.close(); } catch {} }
    } catch(e){ res.status(500).send(e.message); }
  });

  // Get single PO (JSON)
  r.get('/:id', async (req,res)=> {
    try {
      const list = await readList();
      const po = list.find(p=> String(p.id) === String(req.params.id));
      if(!po) return res.status(404).json({ error:'Not found' });
      res.json(po);
    } catch(e){ res.status(500).json({ error:e.message }); }
  });

  // Create PO
  r.post('/', async (req,res)=> {
    try {
      const payload = req.body || {};
      const list = await readList();
      const settings = await loadSettings();
      const seq = nextSeq(list);
  const number = payload.number || nextNumber(list, settings);
      const id = nextId(list);
      const items = Array.isArray(payload.items)? payload.items : [];
      const po = {
        id, seq, number,
        date: payload.date || new Date().toISOString().slice(0,10),
  vendor: payload.vendor || '',
  vendorId: payload.vendorId || '',
        vendorRef: payload.vendorRef || '',
  vendorContact: payload.vendorContact || '',
  vendorAddress: payload.vendorAddress || payload.vendorAddr || '',
  vendorCity: payload.vendorCity || '',
  vendorState: payload.vendorState || '',
  vendorZip: payload.vendorZip || '',
  vendorPhone: payload.vendorPhone || '',
  vendorEmail: payload.vendorEmail || '',
  vendorWebsite: payload.vendorWebsite || '',
        expectedDate: payload.expectedDate || '',
        status: payload.status || 'Draft',
        notes: payload.notes || '',
        shipping: Number(payload.shipping)||0,
        discount: Number(payload.discount)||0,
        taxRate: payload.taxRate !== undefined ? Number(payload.taxRate) : undefined,
        payments: Array.isArray(payload.payments)? payload.payments.map(p=> ({ id: p.id || nextId([]), date: p.date || new Date().toISOString().slice(0,10), type: p.type || '', description: p.description || '', amount: Number(p.amount)||0 })) : [],
        items: items.map(it=> ({
          id: it.id || Math.random().toString(36).slice(2),
          type: it.type || 'custom',
          productId: it.productId || '',
          description: it.description || it.name || 'Item',
          qty: Number(it.qty)||0,
          qtyReceived: Number(it.qtyReceived)||0,
            unitCost: Number(it.unitCost)||0,
          imageUrl: it.imageUrl || '',
          notes: it.notes || '',
          specsSnapshot: it.specsSnapshot ? { ...it.specsSnapshot } : undefined
        })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      po.status = autoStatus(po);
      const totals = computeTotals(po);
      po.totalOrdered = totals.ordered; // legacy
      po.totalReceived = totals.received; // legacy
      po.subtotal = totals.subtotal;
      po.tax = totals.tax;
      po.total = totals.total;
  po.paymentsTotal = totals.paymentsTotal;
  po.balance = totals.balance;
      list.push(po);
      await writeList(list);
      res.json(po);
    } catch(e){ res.status(500).json({ error:e.message }); }
  });

  // Update PO
  r.put('/:id', async (req,res)=> {
    try {
      const list = await readList();
      const idx = list.findIndex(p=> String(p.id) === String(req.params.id));
      if(idx === -1) return res.status(404).json({ error:'Not found' });
      const prev = list[idx];
      const patch = req.body || {};
      const items = Array.isArray(patch.items) ? patch.items.map(it=> ({
        id: it.id || Math.random().toString(36).slice(2),
        type: it.type || 'custom',
        productId: it.productId || '',
        description: it.description || it.name || 'Item',
        qty: Number(it.qty)||0,
        qtyReceived: Number(it.qtyReceived)||0,
        unitCost: Number(it.unitCost)||0,
        imageUrl: it.imageUrl || '',
        notes: it.notes || '',
        specsSnapshot: it.specsSnapshot ? { ...it.specsSnapshot } : undefined
      })) : prev.items;
      const po = { ...prev, ...patch,
        shipping: Number(patch.shipping ?? prev.shipping)||0,
        discount: Number(patch.discount ?? prev.discount)||0,
        taxRate: patch.taxRate !== undefined ? Number(patch.taxRate) : prev.taxRate,
        payments: Array.isArray(patch.payments)? patch.payments.map(p=> ({ id: p.id || nextId(prev.payments||[]), date: p.date || new Date().toISOString().slice(0,10), type: p.type || '', description: p.description || '', amount: Number(p.amount)||0 })) : (prev.payments||[]),
  vendorContact: patch.vendorContact !== undefined ? patch.vendorContact : prev.vendorContact,
  vendorAddress: patch.vendorAddress !== undefined ? patch.vendorAddress : prev.vendorAddress,
  vendorCity: patch.vendorCity !== undefined ? patch.vendorCity : prev.vendorCity,
  vendorState: patch.vendorState !== undefined ? patch.vendorState : prev.vendorState,
  vendorZip: patch.vendorZip !== undefined ? patch.vendorZip : prev.vendorZip,
  vendorPhone: patch.vendorPhone !== undefined ? patch.vendorPhone : prev.vendorPhone,
  vendorEmail: patch.vendorEmail !== undefined ? patch.vendorEmail : prev.vendorEmail,
  vendorWebsite: patch.vendorWebsite !== undefined ? patch.vendorWebsite : prev.vendorWebsite,
        items,
        id: prev.id, seq: prev.seq, number: prev.number, updatedAt: new Date().toISOString() };
      const totals = computeTotals(po);
      po.totalOrdered = totals.ordered; po.totalReceived = totals.received;
  po.subtotal = totals.subtotal; po.tax = totals.tax; po.total = totals.total; po.paymentsTotal = totals.paymentsTotal; po.balance = totals.balance;
      po.status = autoStatus(po);
      if(po.status === 'Received' && !po.receivedDate) po.receivedDate = new Date().toISOString().slice(0,10);
      list[idx] = po;
      await writeList(list);
      res.json(po);
    } catch(e){ res.status(500).json({ error:e.message }); }
  });

  // Receive items incrementally: body { items:[{id, add}...] }
  r.post('/:id/receive', async (req,res)=> {
    try {
      const list = await readList();
      const idx = list.findIndex(p=> String(p.id) === String(req.params.id));
      if(idx === -1) return res.status(404).json({ error:'Not found' });
      const po = list[idx];
      const adds = new Map();
      (Array.isArray(req.body?.items)? req.body.items: []).forEach(it=> { if(it && it.id) adds.set(String(it.id), Number(it.add)||0); });
      po.items = (po.items||[]).map(it=> {
        if(adds.has(String(it.id))){
          const add = adds.get(String(it.id));
          const next = { ...it, qtyReceived: (Number(it.qtyReceived)||0) + add };
          if(next.qtyReceived < 0) next.qtyReceived = 0;
          if(next.qtyReceived > Number(next.qty)||0) next.qtyReceived = Number(next.qty)||0;
          return next;
        }
        return it;
      });
      const totals = computeTotals(po);
      po.totalOrdered = totals.ordered; po.totalReceived = totals.received;
  po.subtotal = totals.subtotal; po.tax = totals.tax; po.total = totals.total; po.paymentsTotal = totals.paymentsTotal; po.balance = totals.balance;
      po.status = autoStatus(po);
      po.updatedAt = new Date().toISOString();
      if(po.status === 'Received' && !po.receivedDate) po.receivedDate = new Date().toISOString().slice(0,10);
      list[idx] = po;
      await writeList(list);
      res.json(po);
    } catch(e){ res.status(500).json({ error:e.message }); }
  });

  // Delete
  r.delete('/:id', async (req,res)=> {
    try {
      const list = await readList();
      const next = list.filter(p=> String(p.id) !== String(req.params.id));
      if(next.length === list.length) return res.status(404).json({ error:'Not found' });
      await writeList(next);
      res.json({ ok:true });
    } catch(e){ res.status(500).json({ error:e.message }); }
  });

  return r;
}
