#!/usr/bin/env node
/**
 * Build script para generar un bundle "auto-contenido" backend + frontend listo para ejecutar.
 * Pasos:
 * 1. Construye frontend (vite build) -> frontend/dist
 * 2. Copia dist al backend/src/public
 * 3. Copia data de ejemplo si no existe
 * 4. Genera carpeta release/ con:
 *    - package.json minimal (solo deps necesarias para runtime)
 *    - node_modules (instalación limpia) -> (opcional: los usuarios finales usarán un .exe empaquetado)
 *    - server.js (backend compilado = reutilizamos código fuente directamente)
 * 5. Opcional: Empaqueta con pkg en carpeta dist_exe/
 *
 * Para crear un .exe se sugiere instalar global o dev dep: pkg
 *    npm i -D pkg
 * Luego:  npx pkg release/package.json --targets node18-win-x64 --output dist_exe/crm-app
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import fse from 'fs-extra';
import path from 'node:path';
import url from 'node:url';

const root = path.resolve('.');
const backendDir = path.join(root,'backend');
const frontendDir = path.join(root,'frontend');
const releaseDir = path.join(root,'release');

const apiBase = process.env.VITE_API_BASE || process.argv.find(a=> a.startsWith('--api-base='))?.split('=')[1];
if(apiBase){
  process.env.VITE_API_BASE = apiBase; // Vite lo leerá
  console.log('[build] Override VITE_API_BASE =', apiBase);
}

function run(cmd, cwd=root){
  console.log('\n> '+cmd);
  execSync(cmd, { stdio:'inherit', cwd });
}

(async ()=>{
  console.log('== Build release CRM ==');
  // 1. Build frontend
  run('npm install', frontendDir);
  run('npm run build', frontendDir);

  // 2. Copiar frontend build a backend/src/public
  const publicDir = path.join(backendDir,'src','public');
  await fse.emptyDir(publicDir);
  await fse.copy(path.join(frontendDir,'dist'), publicDir);
  console.log('[build] Frontend copiado a backend/src/public');

  // 3. Preparar release/
  await fse.emptyDir(releaseDir);
  await fse.copy(path.join(backendDir,'src'), path.join(releaseDir,'src'));
  await fse.copy(path.join(backendDir,'data'), path.join(releaseDir,'data'));
  // Mantener backups y uploads vacíos
  await fse.ensureDir(path.join(releaseDir,'data','backups'));
  await fse.ensureDir(path.join(releaseDir,'data','uploads'));

  // 3b. Add config templates if not existing
  const serverTemplate = {
    mode: 'server',
    port: 4000,
    host: '0.0.0.0',
    dataDir: './data'
  };
  const clientTemplate = {
    mode: 'client',
    serverUrl: 'http://YOUR_SERVER_HOST_OR_IP:4000'
  };
  fs.writeFileSync(path.join(releaseDir,'config.server.template.json'), JSON.stringify(serverTemplate,null,2));
  fs.writeFileSync(path.join(releaseDir,'config.client.template.json'), JSON.stringify(clientTemplate,null,2));

  // 4. package.json minimal para runtime
  const backendPkg = JSON.parse(fs.readFileSync(path.join(backendDir,'package.json'),'utf8'));
  const runtimePkg = {
    name: 'crm-runtime',
    version: backendPkg.version,
    type: 'module',
  main: 'server.cjs',
  bin: { 'crm-app': 'server.cjs' },
    dependencies: backendPkg.dependencies,
    pkg: {
      // Explicitly list scripts so pkg includes them in snapshot
      scripts: [
    'server.cjs',
        'src/**/*.js'
      ],
      assets: [
        'src/**/*',
        'data/**/*',
        // Incluir binario de Chromium para Puppeteer dentro del exe
        'node_modules/puppeteer/.local-chromium/**/*'
      ]
    }
  };
  fs.writeFileSync(path.join(releaseDir,'package.json'), JSON.stringify(runtimePkg,null,2));

  // 5. Crear server.cjs lanzador (CommonJS wrapper para cargar ESM index.js)
  const serverCjs = `#!/usr/bin/env node\n(async () => {\n  await import('./src/index.js');\n})().catch(e=>{ console.error(e); process.exit(1); });\n`;
  fs.writeFileSync(path.join(releaseDir,'server.cjs'), serverCjs);

  console.log('[build] Instalando dependencias para runtime...');
  run('npm install --omit=dev', releaseDir);

  console.log('\n[build] Release listo en ./release');
  console.log('Para empaquetar en .exe (requiere pkg):');
  console.log('  npm i -D pkg');
  console.log('  npx pkg release/package.json --targets node18-win-x64 --output dist_exe/crm-app');
})();
