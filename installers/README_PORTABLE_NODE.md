# Portable Node Variant

This variant bundles a portable Node runtime so target machines do NOT need Node pre-installed.

## Steps
1. Download Windows 64-bit Node.js ZIP (LTS) from official site (example: node-v20.x.x-win-x64.zip).
2. Extract only the `node.exe` and the `lib`, `deps` etc. directories into `release/runtime/node/` so that you have:
```
release/
  runtime/
    node/
      node.exe
      LICENSE
      lib/  (if present)
      ...
```
(Keeping only `node.exe` is usually enough, but shipping full folder is safest for native modules.)

3. Ensure `start-server.bat` (already updated) autodetects portable node.
4. Build the normal release (if needed) so `release/` is up to date.
5. Open `CRM_PortableNode.iss` in Inno Setup and compile.
6. Distribute the generated `CRMSetup_PortableNode.exe`.

## Size Tips
- You can delete `npm`, `npx` executables and `node_modules/npm*` inside the portable node path to shrink size (the app only needs `node.exe`).
- Ensure puppeteer has already downloaded its Chromium before packaging (run the server once) or include the `.local-chromium`/`chrome-win` folder if required.

## Verification
After install on a clean machine without Node installed, launch the shortcut; it should show `[start-server] Using bundled portable Node:` message.

