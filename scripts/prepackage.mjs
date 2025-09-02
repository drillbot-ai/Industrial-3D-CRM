#!/usr/bin/env node
import esbuild from 'esbuild';
import { builtinModules } from 'module';
import fs from 'fs';
import path from 'path';

const entry = 'backend/src/index.js';
const outFile = 'release/bundle.cjs';

await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  outfile: outFile,
  external: [
    ...builtinModules,
  ],
});

// Minimal wrapper for dynamic import usage removed by bundling.
fs.writeFileSync('release/run.js', "#!/usr/bin/env node\nrequire('./bundle.cjs');\n");

// Adjust release/package.json for pkg bundling of bundle.cjs only.
const pkgPath = path.resolve('release/package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath,'utf8'));
pkg.main = 'run.js';
pkg.bin = { 'crm-app': 'run.js' };
// Limit scripts/assets to data + public assets (already inside bundle for code)
if (pkg.pkg){
  pkg.pkg.scripts = ['run.js','bundle.cjs'];
  pkg.pkg.assets = pkg.pkg.assets || [];
  // Keep data & public assets patterns
  pkg.pkg.assets = [ 'data/**/*', 'src/public/**/*', 'node_modules/puppeteer/.local-chromium/**/*' ];
}
fs.writeFileSync(pkgPath, JSON.stringify(pkg,null,2));
console.log('Prepackage bundling complete.');
