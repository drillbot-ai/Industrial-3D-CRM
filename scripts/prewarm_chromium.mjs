#!/usr/bin/env node
// Pre-descarga Chromium de Puppeteer dentro de release/node_modules/puppeteer/.local-chromium
// Uso: node scripts/prewarm_chromium.mjs
// Opciones:
//   --force  Fuerza relanzar aunque exista chrome.exe
//   --headful  Lanza con UI (debug)
// Devuelve ruta del ejecutable.

import fs from 'fs';
import path from 'path';

const root = process.cwd();
const releaseDir = path.join(root, 'release');
if(!fs.existsSync(releaseDir)){
  console.error('[prewarm] ERROR: No existe carpeta release/. Ejecuta el build primero.');
  process.exit(1);
}
process.chdir(releaseDir);

let puppeteer;
try {
  puppeteer = await import('puppeteer');
} catch (e){
  console.error('[prewarm] ERROR: puppeteer no está instalado en release/node_modules.');
  process.exit(1);
}

// Detect existing chrome.exe
function findChrome(base){
  const p = path.join(base, 'node_modules','puppeteer','.local-chromium');
  if(!fs.existsSync(p)) return null;
  const entries = fs.readdirSync(p);
  for(const rev of entries){
    const winPath = path.join(p, rev, 'win64-*'.replace('*',''), 'chrome-win','chrome.exe'); // coarse pattern
    // Fallback: search recursively limited depth
    const chrome = findChromeDepth(path.join(p, rev));
    if(chrome) return chrome;
  }
  return null;
}
function findChromeDepth(dir, depth=0){
  if(depth>5) return null;
  if(!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir);
  for(const f of files){
    const full = path.join(dir,f);
    const stat = fs.statSync(full);
    if(stat.isFile() && f.toLowerCase()==='chrome.exe') return full;
    if(stat.isDirectory()){
      const found = findChromeDepth(full, depth+1);
      if(found) return found;
    }
  }
  return null;
}

const force = process.argv.includes('--force');
const headful = process.argv.includes('--headful');
const existing = findChrome(releaseDir);
if(existing && !force){
  console.log('[prewarm] Ya existe Chromium en:', existing);
  process.exit(0);
}

console.log('[prewarm] Lanzando Puppeteer para forzar descarga de Chromium...');
const browser = await puppeteer.default.launch({ headless: headful? false : 'new' }).catch(e=>{
  console.error('[prewarm] ERROR lanzando Puppeteer:', e.message);
  process.exit(1);
});
try {
  const proc = browser.process();
  console.log('[prewarm] Ejecutable:', proc?.spawnfile || '(desconocido)');
} finally {
  await browser.close();
}
const chrome2 = findChrome(releaseDir);
if(chrome2){
  const rel = path.relative(releaseDir, chrome2);
  console.log('[prewarm] Descarga lista en release/' + rel);
  console.log('[prewarm] OK');
  process.exit(0);
} else {
  console.warn('[prewarm] No se localizó chrome.exe tras el lanzamiento (puede ser otra plataforma).');
  process.exit(0);
}
