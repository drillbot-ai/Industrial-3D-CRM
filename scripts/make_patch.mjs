#!/usr/bin/env node
// Empaca un "parche" incremental para desplegar en el servidor sin reinstalar.
// Contiene:
//   - backend/src/index.js
//   - backend/src/routes/**/* (si existe en build)
//   - backend/src/util/**/* (si existe en build)
//   - frontend compilado: release/src/public (ejecuta antes: npm run build:release)
// Salida: dist_patches/patch-YYYYMMDD-HHmmss.zip
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import AdmZip from 'adm-zip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');
const releasePublic = path.join(root,'release','src','public');
const releaseIndex = path.join(root,'release','src','index.js');
const releaseRoutes = path.join(root,'release','src','routes');
const releaseUtil = path.join(root,'release','src','util');

if(!fs.existsSync(releasePublic) || !fs.existsSync(releaseIndex)){
  console.error('[make_patch] Necesitas ejecutar primero: npm run build:release');
  process.exit(1);
}

const outDir = path.join(root,'dist_patches');
fs.mkdirSync(outDir,{recursive:true});
const ts = new Date();
const stamp = ts.toISOString().replace(/[-:]/g,'').replace(/\..+/,'').replace('T','-');
const outFile = path.join(outDir, `patch-${stamp}.zip`);

const zip = new AdmZip();

// Añadir index.js
zip.addFile('src/index.js', fs.readFileSync(releaseIndex));

// Añadir public assets y carpetas backend extra
function addDir(rel, abs){
  const entries = fs.readdirSync(abs, {withFileTypes:true});
  for(const ent of entries){
    const absPath = path.join(abs, ent.name);
    const relPath = path.posix.join(rel, ent.name);
    if(ent.isDirectory()) addDir(relPath, absPath);
    else zip.addFile(relPath.replace(/\\/g,'/'), fs.readFileSync(absPath));
  }
}
addDir('src/public', releasePublic);
if(fs.existsSync(releaseRoutes)) addDir('src/routes', releaseRoutes);
if(fs.existsSync(releaseUtil)) addDir('src/util', releaseUtil);

zip.writeZip(outFile);
console.log('[make_patch] Creado:', outFile);
console.log('\nAplicación manual del parche (en servidor):');
console.log('1. Copiar ZIP a la carpeta de instalación (ej: C:\\Program Files (x86)\\CRMApp)');
console.log('2. Hacer backup previo de src\\ (index.js, public, routes, util) si se desea reversión.');
console.log('3. Extraer sobrescribiendo archivos.');
console.log('4. Reiniciar start-server.bat.');
