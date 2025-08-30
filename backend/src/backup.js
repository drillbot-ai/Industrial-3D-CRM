// backend/src/backup.js
// Automatic backup utility for CRM app

import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '../data');
const BACKUP_DIR = path.join(__dirname, '../data/backups');
const INTERVAL_MINUTES = 60; // backup every 60 minutes

async function backupData() {
  await fs.ensureDir(BACKUP_DIR);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFolder = path.join(BACKUP_DIR, `backup-${timestamp}`);
  await fs.ensureDir(backupFolder);

  // List of files to backup
  const files = [
    'clients.json', 'components.json', 'contacts.json', 'estimates.json',
    'inventory.json', 'invoices.json', 'orders.json', 'products.json',
    'projects.json', 'purchases.json', 'settings.json', 'lunvyr.sqlite3',
    'lunvyr.sqlite3-shm', 'lunvyr.sqlite3-wal'
  ];

  for (const file of files) {
    const src = path.join(DATA_DIR, file);
    if (await fs.pathExists(src)) {
      await fs.copy(src, path.join(backupFolder, file));
    }
  }
  console.log(`[BACKUP] Backup completed: ${backupFolder}`);
}

function startAutoBackup() {
  backupData().catch(console.error);
  setInterval(() => {
    backupData().catch(console.error);
  }, INTERVAL_MINUTES * 60 * 1000);
}

// ESM: Only run auto-backup if called directly
if (import.meta.url === process.argv[1] || import.meta.url === `file://${process.argv[1]}`) {
  startAutoBackup();
}

export { backupData, startAutoBackup };
