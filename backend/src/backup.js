// backend/src/backup.js
// Automatic backup utility for CRM app

import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '../data');
const BACKUP_DIR = path.join(__dirname, '../data/backups');

/**
 * Perform a backup copying key data files into timestamped folder.
 * Returns the created folder path.
 */
export async function backupData() {
  await fs.ensureDir(BACKUP_DIR);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFolder = path.join(BACKUP_DIR, `backup-${timestamp}`);
  await fs.ensureDir(backupFolder);
  const files = [
    'clients.json','components.json','contacts.json','estimates.json',
    'inventory.json','invoices.json','orders.json','products.json',
  'projects.json','purchases.json','purchaseorders.json','settings.json','crm.sqlite3',
  'crm.sqlite3-shm','crm.sqlite3-wal'
  ];
  for (const f of files) {
    const src = path.join(DATA_DIR, f);
    if (await fs.pathExists(src)) {
      await fs.copy(src, path.join(backupFolder, f));
    }
  }
  console.log(`[BACKUP] Completed: ${path.basename(backupFolder)}`);
  return backupFolder;
}

/** Calculate folder size in bytes */
async function folderSize(dir){
  let total = 0;
  const entries = await fs.readdir(dir);
  for (const e of entries){
    const full = path.join(dir, e);
    const st = await fs.stat(full);
    if (st.isFile()) total += st.size;
  }
  return total;
}

/** Enforce retention policy (maxBackups, maxDays, maxTotalSizeMB) */
export async function enforceRetention(cfg = {}) {
  const { retention = {} } = cfg || {};
  const { maxBackups = 0, maxDays = 0, maxTotalSizeMB = 0 } = retention;
  await fs.ensureDir(BACKUP_DIR);
  const entries = await fs.readdir(BACKUP_DIR);
  const folders = [];
  for (const name of entries){
    const full = path.join(BACKUP_DIR, name);
    const st = await fs.stat(full);
    if (st.isDirectory()) {
      const size = await folderSize(full);
      folders.push({ name, full, mtime: st.mtime, size });
    }
  }
  folders.sort((a,b)=> b.mtime - a.mtime); // newest first
  const now = Date.now();
  const toDelete = new Set();
  if (maxBackups > 0 && folders.length > maxBackups){
    folders.slice(maxBackups).forEach(f=> toDelete.add(f.full));
  }
  if (maxDays > 0){
    const cutoff = now - maxDays * 24*60*60*1000;
    folders.filter(f=> f.mtime.getTime() < cutoff).forEach(f=> toDelete.add(f.full));
  }
  if (maxTotalSizeMB > 0){
    let acc = 0;
    for (const f of folders){
      acc += f.size / (1024*1024);
      if (acc > maxTotalSizeMB) toDelete.add(f.full);
    }
  }
  for (const full of toDelete){
    try { await fs.remove(full); console.log('[BACKUP] Removed (retention):', path.basename(full)); } catch(e){ console.warn('Retention delete failed', full, e.message); }
  }
  return { deleted: Array.from(toDelete).map(f=> path.basename(f)) };
}

let timer = null;
let getSettingsRef = null;

async function runScheduled(){
  try {
    const settings = getSettingsRef ? await getSettingsRef() : {};
    const cfg = settings.backup || {};
    const folder = await backupData();
    await enforceRetention(cfg);
    if (cfg.logLastRun !== false) console.log('[BACKUP] Auto backup done at', new Date().toISOString(), '->', path.basename(folder));
  } catch (e){
    console.error('[BACKUP] Auto backup error', e);
  }
}

export async function reconfigureAutoBackup(){
  if (!getSettingsRef) return;
  if (timer){ clearInterval(timer); timer = null; }
  const settings = await getSettingsRef();
  const cfg = settings.backup || {};
  if (!cfg.auto){
    console.log('[BACKUP] Auto backup disabled');
    return;
  }
  const minutes = Math.max(5, Number(cfg.intervalMinutes || 60));
  console.log(`[BACKUP] Auto backup enabled every ${minutes} min`);
  // initial run optional: only if cfg.runOnStartup !== false
  if (cfg.runOnStartup !== false) runScheduled();
  timer = setInterval(runScheduled, minutes * 60 * 1000);
}

export function initAutoBackup(getSettings){
  getSettingsRef = getSettings;
  reconfigureAutoBackup().catch(console.error);
  return { reconfigureAutoBackup };
}

export function getBackupDirectory(){ return BACKUP_DIR; }

// If executed directly, use default ad-hoc settings
if (import.meta.url === process.argv[1] || import.meta.url === `file://${process.argv[1]}`){
  initAutoBackup(async ()=> ({ backup:{ auto:true, intervalMinutes:60, retention:{ maxBackups:50, maxDays:90, maxTotalSizeMB:500 } } }));
}
