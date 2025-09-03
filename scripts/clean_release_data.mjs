#!/usr/bin/env node
/**
 * Limpia datos de ejemplo de la carpeta release para instalar "en blanco".
 * Borra todos los *.json dentro de release/data excepto (opcional) settings.json si se pasa --keep-settings.
 * Uso:
 *   node scripts/clean_release_data.mjs [--keep-settings] [--path ./release/data]
 */
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const keepSettings = args.includes('--keep-settings');
const pathArgIndex = args.indexOf('--path');
let dataDir = path.resolve('release', 'data');
if (pathArgIndex !== -1 && args[pathArgIndex+1]) {
  dataDir = path.resolve(args[pathArgIndex+1]);
}

if (!fs.existsSync(dataDir)) {
  console.error('[clean_release_data] No existe dataDir:', dataDir);
  process.exit(0);
}

const entries = fs.readdirSync(dataDir);
let removed = 0;
for (const f of entries) {
  if (!f.toLowerCase().endsWith('.json')) continue;
  if (keepSettings && f === 'settings.json') continue;
  try {
    fs.unlinkSync(path.join(dataDir, f));
    removed++;
  } catch (e) {
    console.warn('[clean_release_data] No se pudo borrar', f, e.message);
  }
}
console.log(`[clean_release_data] Eliminados ${removed} archivos JSON de ejemplo${keepSettings ? ' (manteniendo settings.json)' : ''}.`);
console.log('[clean_release_data] Directorio listo para build limpio.');
