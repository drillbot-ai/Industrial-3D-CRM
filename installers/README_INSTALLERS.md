# Installers (Server / Client Mode)

Two example installer scripts (you can rename them to remove brand traces):

1. `LunvyrCRM.iss`  (Inno Setup) – choose Server or Client mode (rename to `CRM.iss` if white‑labeling).
2. `LunvyrCRM.nsi`  (NSIS) – alternative script (rename to `CRM.nsi`).

Both create a `config.json` at install time.

Server config example:
```json
{ "mode": "server", "port": 4000, "host": "0.0.0.0", "dataDir": "C:/CRMData" }
```
Client config example:
```json
{ "mode": "client", "serverUrl": "http://SERVER_OR_IP:4000" }
```

## Prerequisites

Build the executable (or run with Node directly):

```powershell
npm run build:release
npm i -D pkg
npx pkg release/package.json --targets node18-win-x64 --output dist_exe/crm-app.exe
```

You will have:
```
dist_exe/crm-app.exe
release/config.server.template.json
release/config.client.template.json
```

## Inno Setup Usage

1. Install Inno Setup.
2. Open `LunvyrCRM.iss` (rename to `CRM.iss` if desired).
3. Adjust `SourceExePath` if needed.
4. Compile → output `Output/CRMSetup.exe`.

Wizard steps:
- Pick Server or Client.
- Server: choose Data Directory.
- Client: enter Server URL.

## NSIS Usage

1. Install NSIS 3+.
2. Open `LunvyrCRM.nsi` (or renamed `CRM.nsi`).
3. Adjust `!define EXE_SOURCE` if path differs.
4. Compile → `CRMSetup.exe`.

Pages: Mode selection → (Server) data dir → (Client) server URL.

## Post-Install

Server: shortcut launches executable; serves on configured port; data stored under chosen directory.

Client: shortcut launches executable in client mode; it opens browser pointing to configured server URL.

Edit `config.json` to switch modes manually (change `mode` and either `dataDir` or `serverUrl`).

## Updating

Rebuild exe, compile new installer, run in Server mode targeting SAME data directory (it keeps existing data). For client machines just reinstall over previous directory.

## Silent Install (Inno Setup)

```powershell
CRMSetup.exe /VERYSILENT /TASKS="modeServer" /DIR="C:\CRMApp" /LOG=install.log
```

Then (optional) drop a pre-generated `config.json` before first launch.

## Notes

- Rename scripts / output filenames to align with your branding.
- Add code signing via `SignTool=` (Inno) or `/SIGNTOOL` (NSIS with plugins) if required.
- To slim a pure client installer you can omit server public assets.
- Future DB migration should not affect installer (config schema stable).
