// backend/src/routes/settings.js
import { Router } from "express";
import path from "path";
import { readJson, writeJson } from "../util/db.js";

export default function settingsRouter(app) {
  const DATA = app.get("DATA_DIR");
  const FILE = path.join(DATA, "settings.json");

  const r = Router();

  r.get("/", async (_req, res) => {
  const def = { brand: "", brandColor: "#111827", taxRateNYC: 0.08875,
      backgroundColor:'#f8fafc', surfaceColor:'#ffffff', textColor:'#111111', textMutedColor:'#4b5563', borderColor:'#e5e7eb',
  // Sidebar explicit overrides (optional)
  sidebarBgColor:'#141922', sidebarTitleColor:'#ffffff', sidebarItemColor:'#e8e8e8',
      fontTitle:'"Cinzel", serif', fontSubtitle:'"Cinzel", serif', fontBody:'system-ui, sans-serif', fontAccent:'"Cinzel", serif',
  customPalettes: [],
  modules: { clients:true, contacts:true, components:true, products:true, inventory:true, estimates:true, orders:true, invoices:true, projects:true, purchases:true, purchaseorders:true, vendors:true, externalquotes:true, samples:true, ulservice:true, accounting:true, receivedpickup:true, dashboard:true, files:true, settings:true },
  security: { users: [] },
      numbering: {
        estimates:       { prefix:'EST', year:true, pad:3, startAt:1 },
        invoices:        { prefix:'INV', year:true, pad:3, startAt:1 },
        workOrders:      { prefix:'WO',  year:true, pad:3, startAt:1 },
        pickups:         { prefix:'PU',  year:true, pad:3, startAt:1 },
        ul:              { prefix:'UL',  year:true, pad:3, startAt:1 },
        purchaseOrders:  { prefix:'PO',  year:true, pad:4, startAt:1 }
      },
      notifications: {
        emailEnabled: false,
        emailFrom: '',
        lowStockAlert: false,
        lowStockThreshold: 5,
        dailySummary: false
      },
      dataRendering: {
        showCompanyPhone: true,
        showCompanyEmail: true,
        showItemImages: true,
        showItemSpecs: true,
        showNotes: true,
        showTerms: true
      },
      localization: {
        language: 'en',
        dateFormat: 'YYYY-MM-DD',
        currency: 'USD',
        currencySymbol: '$',
        decimalSeparator: '.',
        thousandSeparator: ',',
        timezone: 'UTC'
      },
      advanced: {
        debug: false,
        cacheDocuments: false,
        experimentalPdf: false
      }
    };
  const data = await readJson(FILE, def);
  // ensure customPalettes array sanity
  if(!Array.isArray(data.customPalettes)) data.customPalettes = [];
  data.customPalettes = data.customPalettes.filter(p=> p && typeof p==='object' && typeof p.id==='string').slice(0,50);
    // ensure all default module keys exist (merge)
    data.modules = { ...def.modules, ...(data.modules||{}) };
    data.numbering = { ...def.numbering, ...(data.numbering||{}) };
  data.security = { users: Array.isArray(data.security?.users) ? data.security.users : [] };
  data.notifications = { ...def.notifications, ...(data.notifications||{}) };
  data.dataRendering = { ...def.dataRendering, ...(data.dataRendering||{}) };
  data.localization = { ...def.localization, ...(data.localization||{}) };
  data.advanced = { ...def.advanced, ...(data.advanced||{}) };
    // ensure backup defaults
    data.backup = {
      auto: false,
      intervalMinutes: 60,
      retention: { maxBackups: 30, maxDays: 90, maxTotalSizeMB: 1024 },
      ...(data.backup||{})
    };
    res.json(data);
  });

  r.put("/", async (req, res) => {
    try {
      // Basic guard: ensure JSON body parsed
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({ error: 'Invalid or missing JSON body. Include header Content-Type: application/json and a JSON object.' });
      }
      const prev = await readJson(FILE, {});
      let incomingModules = req.body.modules;
      if (incomingModules && typeof incomingModules === 'object') {
        // sanitize to booleans only
        const sanitized = {};
        Object.keys(incomingModules).forEach(k => { sanitized[k] = !!incomingModules[k]; });
        req.body.modules = sanitized;
      }
      // sanitize backup config
      let backup = req.body.backup;
      if (backup && typeof backup === 'object') {
        backup = {
          auto: !!backup.auto,
          intervalMinutes: Math.max(5, Math.min(24*60, Number(backup.intervalMinutes||60))),
          retention: {
            maxBackups: Math.max(0, Number(backup.retention?.maxBackups||30)),
            maxDays: Math.max(0, Number(backup.retention?.maxDays||90)),
            maxTotalSizeMB: Math.max(0, Number(backup.retention?.maxTotalSizeMB||1024))
          }
        };
        req.body.backup = backup;
      }
      // sanitize numbering config
      if (req.body.numbering && typeof req.body.numbering === 'object') {
        const out = {};
        const defNum = {
      estimates:{}, invoices:{}, workOrders:{}, pickups:{}, ul:{}, purchaseOrders:{}
        };
        Object.assign(defNum, req.body.numbering);
        for (const [k,v] of Object.entries(defNum)) {
          if (!v || typeof v !== 'object') continue;
          // Preserve intentional empty prefix: allow '' to mean "sin prefijo"
          let raw = (v.prefix===undefined||v.prefix===null) ? '' : String(v.prefix);
          // If user supplied only whitespace treat as empty
          raw = raw.trim();
          // Sanitize characters but keep result possibly empty
          let cleaned = raw.replace(/[^A-Za-z0-9]/g,'').toUpperCase();
          if(raw==='' ) cleaned = ''; // keep empty (no prefix)
          const prefix = cleaned;
          out[k] = {
            prefix,
            year: !!v.year,
            pad: Math.max(1, Math.min(8, Number(v.pad||3))),
            startAt: Math.max(1, Math.min(99999999, Number(v.startAt||1)))
          };
        }
        req.body.numbering = out;
      }
      if (req.body.notifications && typeof req.body.notifications === 'object') {
        const n = req.body.notifications;
        req.body.notifications = {
          emailEnabled: !!n.emailEnabled,
          emailFrom: String(n.emailFrom||'').slice(0,200),
          lowStockAlert: !!n.lowStockAlert,
          lowStockThreshold: Math.max(0, Number(n.lowStockThreshold||5)),
          dailySummary: !!n.dailySummary
        };
      }
      if (req.body.dataRendering && typeof req.body.dataRendering === 'object') {
        const d = req.body.dataRendering;
        req.body.dataRendering = {
          showCompanyPhone: !!d.showCompanyPhone,
          showCompanyEmail: !!d.showCompanyEmail,
          showItemImages: !!d.showItemImages,
          showItemSpecs: !!d.showItemSpecs,
          showNotes: !!d.showNotes,
          showTerms: !!d.showTerms
        };
      }
      if (req.body.localization && typeof req.body.localization === 'object') {
        const l = req.body.localization;
        const lang = String(l.language||'en').slice(0,5);
        req.body.localization = {
          language: ['en','es'].includes(lang)? lang : 'en',
          dateFormat: String(l.dateFormat||'YYYY-MM-DD').slice(0,20),
          currency: String(l.currency||'USD').slice(0,6).toUpperCase(),
          currencySymbol: String(l.currencySymbol||'$').slice(0,5),
          decimalSeparator: l.decimalSeparator === ',' ? ',' : '.',
          thousandSeparator: l.thousandSeparator === '.' ? '.' : ',',
          timezone: String(l.timezone||'UTC').slice(0,60)
        };
      }
      if (req.body.advanced && typeof req.body.advanced === 'object') {
        const a = req.body.advanced;
        req.body.advanced = {
          debug: !!a.debug,
          cacheDocuments: !!a.cacheDocuments,
          experimentalPdf: !!a.experimentalPdf
        };
      }
      // sanitize customPalettes
      if (Array.isArray(req.body.customPalettes)) {
        const clean = [];
        const seen = new Set();
        const hex = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;
        for (const p of req.body.customPalettes.slice(0,50)) {
          if(!p || typeof p !== 'object') continue;
          let name = String(p.name||'').trim().slice(0,40);
          let id = String(p.id||name||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50) || Date.now().toString(36);
          if(seen.has(id)) continue; seen.add(id);
          const values = p.values && typeof p.values==='object' ? p.values : {};
          const palette = {
            id,
            name: name || id,
            values: {
              backgroundColor: hex.test(values.backgroundColor||'')? values.backgroundColor : '#ffffff',
              surfaceColor: hex.test(values.surfaceColor||'')? values.surfaceColor : '#ffffff',
              brandColor: hex.test(values.brandColor||'')? values.brandColor : '#111111',
              accentColor: hex.test(values.accentColor||'')? values.accentColor : '#555555',
              textColor: hex.test(values.textColor||'')? values.textColor : '#111111',
              textMutedColor: hex.test(values.textMutedColor||'')? values.textMutedColor : '#666666',
              borderColor: hex.test(values.borderColor||'')? values.borderColor : '#d4d4d8'
            }
          };
          clean.push(palette);
        }
        req.body.customPalettes = clean;
      }
      const next = { ...prev, ...req.body };
      if (next.security && typeof next.security === 'object') {
        const users = Array.isArray(next.security.users) ? next.security.users : [];
        next.security = {
          users: users.map(u => ({
            id: String(u.id || u.name || '').slice(0,50),
            name: String(u.name || '').slice(0,120),
            role: String(u.role || '').slice(0,40)
          })).filter(u => u.id && u.name)
        };
      }
      await writeJson(FILE, next);
      res.json(next);
    } catch(err){
      console.error('[settings:put] error', err);
      res.status(500).json({ error: err.message || 'Settings save failed' });
    }
  });

  return r;
}
