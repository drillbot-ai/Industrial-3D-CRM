#!/usr/bin/env node
/**
 * Aplica un patch ZIP generado por make_patch.mjs.
 * Uso: node scripts/apply_patch.mjs ruta\al\patch.zip
 * - Verifica que el ZIP contenga src/index.js y src/public
 * - Extrae sobrescribiendo.
 * - Crea backup previo opcional (flag --backup)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import AdmZip from 'adm-zip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
if(args.length === 0){
  console.error('Uso: node scripts/apply_patch.mjs patch.zip [--backup]');
  process.exit(1);
}
const patchPath = path.resolve(process.cwd(), args[0]);
const doBackup = args.includes('--backup');

if(!fs.existsSync(patchPath)){
  console.error('No existe el archivo:', patchPath);
  process.exit(1);
}

const zip = new AdmZip(patchPath);
const entries = zip.getEntries().map(e=>e.entryName);
if(!entries.some(e=>e === 'src/index.js')){
  console.error('ZIP inválido: falta src/index.js');
  process.exit(1);
}
if(!entries.some(e=>e.startsWith('src/public/'))){
  console.error('ZIP inválido: faltan assets en src/public');
  process.exit(1);
}

if(doBackup){
  const backupDir = path.join(root, 'backup_before_patch_' + Date.now());
  fs.mkdirSync(backupDir);
  // Copia index.js
  const srcIndex = path.join(root,'src','index.js');
  if(fs.existsSync(srcIndex)){
    const destIdxDir = path.join(backupDir,'src');
    fs.mkdirSync(destIdxDir,{recursive:true});
    fs.copyFileSync(srcIndex, path.join(destIdxDir,'index.js'));
  }
  // Copia carpeta public (si existe)
  const srcPublic = path.join(root,'src','public');
  if(fs.existsSync(srcPublic)){
    const destPub = path.join(backupDir,'src','public');
    copyDir(srcPublic, destPub);
  }
  console.log('[apply_patch] Backup creado en', backupDir);
}

function copyDir(from, to){
  fs.mkdirSync(to,{recursive:true});
  for(const ent of fs.readdirSync(from, {withFileTypes:true})){
    const a = path.join(from, ent.name);
    const b = path.join(to, ent.name);
    if(ent.isDirectory()) copyDir(a,b); else fs.copyFileSync(a,b);
  }
}

console.log('[apply_patch] Extrayendo patch...');
zip.getEntries().forEach(en => {
  if(en.isDirectory) return; // adm-zip property name: isDirectory?
  const target = path.join(root, en.entryName);
  fs.mkdirSync(path.dirname(target), {recursive:true});
  fs.writeFileSync(target, en.getData());
});
console.log('[apply_patch] Patch aplicado correctamente. Reinicia el servicio.');
