# Installers (Server / Client Mode)

This folder contains two example installer scripts:

1. `LunvyrCRM.iss`  (Inno Setup) – single installer offering Server or Client mode.
2. `LunvyrCRM.nsi`  (NSIS) – alternative script with similar behavior.

Both generate a `config.json` at install time:

Server config:
```json
{ "mode": "server", "port": 4000, "host": "0.0.0.0", "dataDir": "C:/LunvyrData" }
```
Client config:
```json
{ "mode": "client", "serverUrl": "http://SERVER_OR_IP:4000" }
```

## Prerequisites

Build the executable first (or use Node runtime):

```powershell
npm run build:release
npm i -D pkg
npx pkg release/package.json --targets node18-win-x64 --output dist_exe/lunvyr-crm.exe
```

You will have:
```
dist_exe/lunvyr-crm.exe
release/config.server.template.json
release/config.client.template.json
```

## Inno Setup Usage

1. Install Inno Setup (https://jrsoftware.org/isinfo.php).
2. Open `LunvyrCRM.iss`.
3. Adjust the constant `SourceExePath` if needed (points to built exe).
4. Compile → produces `Output/LunvyrCRMSetup.exe`.

During installation user selects:
* Install as Server OR Client.
* (Server) picks Data Directory.
* (Client) enters Server URL.

Installer writes `config.json` accordingly.

## NSIS Usage

1. Install NSIS (https://nsis.sourceforge.io/Download).
2. Open `LunvyrCRM.nsi` in MakeNSISW.
3. Adjust the `!define EXE_SOURCE` path if needed.
4. Compile → `LunvyrCRMSetup.exe`.

NSIS script shows pages for Mode selection, Data dir / Server URL.

## Post-Install

Server: Creates Start Menu shortcut launching the exe (working dir = install dir). Data directory can be external (UNC or drive path).

Client: Shortcut launches exe; exe reads `config.json` (mode client) and opens browser to server URL.

## Updating

To upgrade: stop server, run new installer (Server mode) pointing to SAME existing data directory; config.json preserved unless you choose to overwrite.

## Silent Install (Inno Setup)

```
LunvyrCRMSetup.exe /VERYSILENT /TASKS="modeServer" /DIR="C:\\LunvyrCRM" /LOG=install.log
```
Then drop a prepared `config.json` in place or use a post-install script.

## Notes
* If distributing only client, you can strip server-only files to reduce size.
* For code signing integrate signtool in the installer script (Inno: `SignTool=` directive).
* For future DB migration you won’t need installer changes (config schema stable).
