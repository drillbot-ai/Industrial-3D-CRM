#!/usr/bin/env node
import fs from 'fs';
import fse from 'fs-extra';
import path from 'path';
import { execSync } from 'child_process';

const root = path.resolve('.');
const release = path.join(root,'release');
const outDir = path.join(root,'release_pkg');

// Clean target
fse.emptyDirSync(outDir);

// Copy runtime data & public assets
fse.copySync(path.join(release,'data'), path.join(outDir,'data'));
fse.copySync(path.join(release,'src','public'), path.join(outDir,'src','public'));

// Copy & transform backend src (remove top-level await/import.meta) prior to Babel transpile
const releaseSrc = path.join(release,'src');
const tempSrc = path.join(outDir,'src');
fse.ensureDirSync(tempSrc);

function transformCode(code, file){
  // Remove top-level await import in client mode (convert to promise chain)
  if(file.endsWith('index.js')){
    code = code.replace(/const \{ exec \} = await import\('child_process'\);[\r\n]+\s*const url = serverUrl[\s\S]*?console\.log\('Client mode: opening',[\s\S]*?;\n\s*}/m,
      `import('child_process').then(({ exec })=>{\n        const _url = serverUrl.replace(/\\/$/, '');\n        const _cmd = process.platform === 'win32' ? 'start "" "' + _url + '"' : (process.platform === 'darwin' ? 'open "' + _url + '"' : 'xdg-open "' + _url + '"');\n        exec(_cmd, err=>{ if(err) console.error('Failed to open browser:', err.message); });\n        console.log('Client mode: opening', _url, 'and exiting.');\n      }).catch(e=> console.error('Failed launching browser in client mode:', e.message));\n    }`);
  }
  // Replace fileURLToPath(import.meta.url) usages with process.argv[1] surrogate
  code = code.replace(/fileURLToPath\(import\.meta\.url\)/g, 'process.argv[1]');
  // Neutralize "import.meta.url" direct comparisons
  code = code.replace(/import\.meta\.url/g, 'process.argv[1]');
  return code;
}

function walk(dir){
  for(const entry of fs.readdirSync(dir)){
    const full = path.join(dir, entry);
    const rel = path.relative(releaseSrc, full);
    const dest = path.join(tempSrc, rel);
    const stat = fs.statSync(full);
    if(stat.isDirectory()){
      fse.ensureDirSync(dest);
      walk(full);
    } else if(full.endsWith('.js')) {
      let code = fs.readFileSync(full,'utf8');
      code = transformCode(code, full);
      // Write temporary transformed file for Babel transpile stage
      const tmpIn = path.join(root,'.__pkg_tmp.js');
      fs.writeFileSync(tmpIn, code);
      // Write babel config inline once
      if(!fs.existsSync(path.join(root,'.babelrc'))){
        fs.writeFileSync(path.join(root,'.babelrc'),'{"presets":[["@babel/preset-env",{"targets":{"node":"18"}}]]}');
      }
      execSync(`npx babel ${tmpIn} --out-file ${dest}`, { stdio:'inherit' });
      fs.unlinkSync(tmpIn);
    } else {
      // Copy other assets (e.g., css, html) inside src/public already handled earlier; skip large bundles
      if(rel.startsWith('public')) continue;
      fse.copySync(full, dest);
    }
  }
}

walk(releaseSrc);

// Create launcher (CommonJS)
fs.writeFileSync(path.join(outDir,'server.js'), `#!/usr/bin/env node\nrequire('./src/index.js');\n`);

// Build package.json for pkg
const releasePkg = JSON.parse(fs.readFileSync(path.join(release,'package.json'),'utf8'));
const pkg = {
  name: 'crm-runtime-pkg',
  version: releasePkg.version,
  main: 'server.js',
  bin: { 'crm-app': 'server.js' },
  dependencies: releasePkg.dependencies,
  pkg: {
    assets: [ 'data/**/*', 'src/public/**/*', 'node_modules/puppeteer/.local-chromium/**/*' ]
  }
};
fs.writeFileSync(path.join(outDir,'package.json'), JSON.stringify(pkg,null,2));

// Install production dependencies so pkg can resolve them
console.log('Installing runtime dependencies in release_pkg ...');
execSync('npm install --omit=dev', { cwd: outDir, stdio:'inherit' });

console.log('Prepared release_pkg for pkg packaging.');
