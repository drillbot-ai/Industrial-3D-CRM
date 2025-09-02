#!/usr/bin/env node
// Copia la carpeta .local-chromium junto al exe porque pkg no la incrusta completa.
import fs from 'fs';
import fse from 'fs-extra';
import path from 'path';

const src = path.join('release','node_modules','puppeteer','.local-chromium');
const dest = path.join('dist_exe','puppeteer','.local-chromium');

if(!fs.existsSync('dist_exe/crm-app.exe')){
  console.error('[copy-chromium] No se encontró dist_exe/crm-app.exe');
  process.exit(1);
}
if(!fs.existsSync(src)){
  console.warn('[copy-chromium] No existe', src, '¿Se instaló puppeteer?');
  process.exit(0);
}
(async ()=>{
  await fse.ensureDir(path.dirname(dest));
  await fse.copy(src, dest, { overwrite: true });
  console.log('[copy-chromium] Copiado Chromium portable a', dest);
  console.log('Si hay problemas PDF, exporta variable:');
  console.log('  set PUPPETEER_EXECUTABLE_PATH=%CD%\\puppeteer\\.local-chromium\\win64-*/chrome-win\\chrome.exe');
})();
