// backend/src/routes/admin.js
import { Router } from 'express';
import fs from 'fs-extra';
import path from 'path';
import { backupData, getBackupDirectory } from '../backup.js';
import { spawn } from 'child_process';
import { readJson, writeJson } from '../util/db.js';

export default function adminRouter(app){
  const r = Router();
  const DATA_DIR = app.get('DATA_DIR');
  const BACKUP_DIR = path.join(DATA_DIR, 'backups');

  // List backups
  r.get('/backups', async (_req, res) => {
    try {
      await fs.ensureDir(BACKUP_DIR);
      const entries = await fs.readdir(BACKUP_DIR);
      const folders = [];
      for (const name of entries) {
        const full = path.join(BACKUP_DIR, name);
        const stat = await fs.stat(full);
        if (stat.isDirectory()) {
          const fileCount = (await fs.readdir(full)).length;
            folders.push({ name, mtime: stat.mtime, fileCount });
        }
      }
      folders.sort((a,b)=> b.mtime - a.mtime);
      res.json({ backups: folders, backupRoot: BACKUP_DIR });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // Manual backup now
  r.post('/backup-now', async (_req, res) => {
    try { await backupData(); res.json({ ok:true }); }
    catch(e){ res.status(500).json({ error: e.message }); }
  });

  // Export a specific backup folder as .tar.gz (zip-like)
  r.get('/backups/:folder/export', async (req, res) => {
    try {
      const folder = req.params.folder;
      if(!folder) return res.status(400).json({ error:'Missing folder'});
      const target = path.join(BACKUP_DIR, folder);
      if(!target.startsWith(BACKUP_DIR)) return res.status(400).json({ error:'Invalid path'});
      const exists = await fs.pathExists(target);
      if(!exists) return res.status(404).json({ error:'Backup not found'});
      // Use system tar if available (simpler than adding dependency).
      const { spawn } = await import('child_process');
      const tarName = `${folder}.tar.gz`;
      res.setHeader('Content-Type','application/gzip');
      res.setHeader('Content-Disposition',`attachment; filename="${tarName}"`);
      const tar = spawn(process.platform === 'win32' ? 'tar.exe' : 'tar', ['-czf','-','-C', BACKUP_DIR, folder]);
      tar.stdout.pipe(res);
      tar.stderr.on('data', d=> console.error('tar err', d.toString()));
      tar.on('error', e=> { console.error('tar spawn error', e); if(!res.headersSent) res.status(500).end(); });
    } catch(e){ res.status(500).json({ error: e.message }); }
  });

  // Simple off-site sync (copy latest backup to a configured external path)
  r.post('/backup-sync', async (req, res) => {
    try {
      const { targetDir } = req.body || {};
      if(!targetDir) return res.status(400).json({ error:'Missing targetDir'});
      await fs.ensureDir(BACKUP_DIR);
      const entries = await fs.readdir(BACKUP_DIR);
      const folders = [];
      for (const name of entries){
        const full = path.join(BACKUP_DIR, name);
        const st = await fs.stat(full);
        if(st.isDirectory()) folders.push({ name, mtime: st.mtime, full });
      }
      if(!folders.length) return res.status(400).json({ error:'No backups to sync'});
      folders.sort((a,b)=> b.mtime - a.mtime);
      const latest = folders[0];
      const dest = path.join(targetDir, latest.name);
      await fs.ensureDir(targetDir);
      await fs.copy(latest.full, dest, { overwrite:true });
      res.json({ ok:true, synced: latest.name, destination: dest });
    } catch(e){ res.status(500).json({ error: e.message }); }
  });

  // Restore backup
  r.post('/restore', async (req, res) => {
    try {
      const { folder } = req.body || {};
      if(!folder) return res.status(400).json({ error:'Missing folder'});
      const target = path.join(BACKUP_DIR, folder);
      if(!target.startsWith(BACKUP_DIR)) return res.status(400).json({ error:'Invalid path'});
      const exists = await fs.pathExists(target);
      if(!exists) return res.status(404).json({ error:'Backup not found'});
      const files = await fs.readdir(target);
      for (const f of files) {
        await fs.copy(path.join(target,f), path.join(DATA_DIR, f));
      }
      res.json({ ok:true, restored: files.length });
    } catch(e){ res.status(500).json({ error: e.message }); }
  });

  // Reset database (moves earlier logic here; keep shape simple arrays)
  r.post('/reset', async (_req, res) => {
    try {
      const files = [
        'clients.json','contacts.json','components.json','products.json',
  'estimates.json','orders.json','invoices.json','projects.json','purchases.json','purchaseorders.json'
      ];
      for (const f of files) await writeJson(path.join(DATA_DIR, f), []);
      await writeJson(path.join(DATA_DIR, 'settings.json'), {});
      res.json({ ok:true });
    } catch(e){ res.status(500).json({ error: e.message }); }
  });

  // Delete backup folder
  r.delete('/backups/:folder', async (req, res) => {
    try {
      const folder = req.params.folder;
      if(!folder) return res.status(400).json({ error:'Missing folder'});
      const target = path.join(BACKUP_DIR, folder);
      if(!target.startsWith(BACKUP_DIR)) return res.status(400).json({ error:'Invalid path'});
      const exists = await fs.pathExists(target);
      if(!exists) return res.status(404).json({ error:'Backup not found'});
      await fs.remove(target);
      res.json({ ok:true });
    } catch(e){ res.status(500).json({ error: e.message }); }
  });

  // Open backup root folder on host OS (local dev convenience)
  r.post('/open-backup-root', async (_req, res) => {
    try {
      const dir = BACKUP_DIR;
      if (process.platform === 'win32') {
        spawn('explorer', [dir]);
      } else if (process.platform === 'darwin') {
        spawn('open', [dir]);
      } else {
        spawn('xdg-open', [dir]);
      }
      res.json({ ok:true, path: dir });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  return r;
}
