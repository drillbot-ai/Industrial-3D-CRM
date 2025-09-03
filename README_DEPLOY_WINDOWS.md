# Deploy Multi-Usuario Windows (.EXE) – CRM

Guía práctica para que tu equipo ejecute la app con doble clic y comparta una única base de datos en red/local (sin pisarse).

---
## 1. Estrategia recomendada (Server / Client Mode)

El ejecutable soporta dos modos mediante `config.json`:

| modo   | qué hace                                          | dónde |
|--------|---------------------------------------------------|-------|
| server | Levanta API + frontend, usa `dataDir`             | PC designado (único) |
| client | Abre navegador a `serverUrl`, no escribe datos    | PCs usuarios |

Plantillas generadas en `release/` (al construir):
```jsonc
// config.server.template.json
{ "mode": "server", "port": 4000, "host": "0.0.0.0", "dataDir": "./data" }

---
## 2. Carpeta de datos compartida

Los archivos JSON viven en `backend/data` (en el bundle final: `release/data`). Puedes mover esa carpeta a una ruta compartida de red (ej: `\\SERVIDOR\CRM_DATA`) o a una carpeta sincronizada (OneDrive/Dropbox). Luego arrancas el servidor con:

```
set DATA_DIR=\\SERVIDOR\CRM_DATA
node server.js
```

El backend ya soporta `DATA_DIR` (usa esa ruta para leer/escribir). Asegúrate de que:
- Todos los usuarios tengan permisos de lectura/escritura.
- Sólo **un proceso servidor** esté escribiendo (los demás NO ejecutan backend).

Backups automáticos seguirán apareciendo dentro de `DATA_DIR/backups`.

---
## 3. Construir el bundle release (genera plantillas config)

Desde la raíz del repo:
```
npm run build:release
```
Esto genera la carpeta `release/` con:
- `server.js`
---
## 2. Carpeta de datos compartida

Los archivos JSON viven en `backend/data` (en el bundle final: `release/data`). Puedes mover esa carpeta a una ruta compartida de red (ej: `\\SERVIDOR\CRM_DATA`) o a una carpeta sincronizada (OneDrive/Dropbox). Luego arrancas el servidor con:

```
set DATA_DIR=\\SERVIDOR\CRM_DATA
node server.js
```

El backend soporta `DATA_DIR` (usa esa ruta para leer/escribir). Asegúrate de que:
- Todos los usuarios tengan permisos de lectura/escritura.
- Sólo **un proceso servidor** esté escribiendo.

Backups automáticos aparecerán dentro de `DATA_DIR/backups`.

---
## 3. Construir el bundle release

Desde la raíz del repo:
```
npm run build:release
```
Genera la carpeta `release/` con:
- `server.js`
- `data/`
- `package.json` minimal
- `node_modules/` runtime

Probar:
```
cd release
node server.js
```
Abrir http://localhost:4000

Para indicar un API base distinto en build (ej. detrás de un dominio):
```
VITE_API_BASE=http://crm.midominio.com/api npm run build:release
```

---
## 4. Crear .EXE con pkg

Instala (si no está):
```
npm i -D pkg
```
Empaqueta:
```
npx pkg release/package.json --targets node18-win-x64 --output dist_exe/crm-app
```
Obtienes `dist_exe/crm-app.exe`.

Servidor (exe o node):
1. Copia `config.server.template.json` → `config.json`
2. Ajusta `dataDir` si quieres ruta externa.
3. Ejecuta `crm-app.exe` (o `node server.js`).
4. Accede desde otras PCs: `http://IP_SERVIDOR:4000`.

Cliente:
1. Copia carpeta release.
2. Copia `config.client.template.json` → `config.json`.
3. Edita `serverUrl`.
4. Ejecuta exe (abre navegador y finaliza).

### Nota Puppeteer
Puppeteer descarga un binario de Chromium. En modo pkg puede requerir definir:
```
set PUPPETEER_DISABLE_HEADLESS_WARNING=1
```
Si hay problemas de PDF dentro del exe, alternativa: desactivar PDFs temporalmente o usar Chrome instalado con `PUPPETEER_EXECUTABLE_PATH`.

---
## 5. Firewall y red

En el PC servidor permitir puerto 4000 (entrada) en Firewall de Windows.
Otros equipos acceden por IP: `http://IP_DEL_SERVIDOR:4000`.

Fija IP local (o reserva DHCP) para no cambiar cada día.

---
## 6. Servicio automático (opcional)

Para que arranque al prender la PC servidor:
1. Crea un archivo `start-crm.bat` dentro de `release/`:
   ```bat
   @echo off
   set DATA_DIR=\\SERVIDOR\CRM_DATA
   cd /d %~dp0
   node server.js
   ```
2. Coloca un acceso directo en la carpeta Inicio de Windows (shell:startup).

Para algo más robusto usa NSSM (Non-Sucking Service Manager) para registrar como servicio Windows:
```
nssm install CRMApp "C:\ruta\node.exe" "C:\ruta\release\server.js"
```
Configura variable de entorno DATA_DIR en la pestaña de Environment.

---
## 7. Multi-escritura y bloqueos

El backend actual escribe JSON sin locking avanzado. Un solo proceso central minimiza colisiones. Para alta concurrencia futura considera migrar a SQLite o Postgres.

---
## 8. Migración futura a SQLite

Ventajas: locking interno, mejores consultas.
Pasos futuros (resumen):
1. Añadir dependencia `better-sqlite3`.
2. Crear capa DAO que mapea JSON a tablas.
3. Script de migración.
4. Reemplazar `readJson/writeJson` por queries.

---
## 9. Chequeo rápido de salud

`GET /api/health` devuelve `{ ok: true }`.

---
## 10. Resumen rápido (modos)

Servidor:
1. `npm run build:release`
2. Duplicar plantilla server → `config.json`
3. Ajustar `dataDir` (opcional)
4. Ejecutar exe o `node server.js`
5. Ver http://localhost:4000
6. Compartir IP/hostname

Cliente:
1. Duplicar plantilla client → `config.json`
2. Editar `serverUrl`
3. Ejecutar exe (abre navegador)

---
## 11. Preguntas frecuentes

Q: ¿Puedo poner la carpeta release en Dropbox y abrir .exe en cada PC?  
A: Podrías, pero si cada uno ejecuta su propio backend habrá conflictos. Usa **un solo backend**.

Q: ¿Necesito instalar Node en las PCs de los usuarios?  
A: Si usas `crm-app.exe` no. Solo en el PC que hace el empaquetado.

Q: ¿Cómo cambio el puerto?  
A: `set PORT=5000` antes de ejecutar.

---
## 12. Comandos útiles (PowerShell)
```powershell
# Build release
npm run build:release

# Arrancar con carpeta de datos externa
$env:DATA_DIR='\\SERVIDOR\CRM_DATA'; node server.js

# Empaquetar exe
npm i -D pkg
npx pkg release/package.json --targets node18-win-x64 --output dist_exe/crm-app

# Ejecutar exe con datos compartidos
$env:DATA_DIR='\\SERVIDOR\CRM_DATA'; .\dist_exe\crm-app.exe
```

---
## 13. Checklist antes de compartir
- [ ] Release construido sin errores
- [ ] `config.json` server creado y probado
- [ ] Carpeta DATA_DIR segura (backup inicial)
- [ ] Firewall permite puerto 4000
- [ ] Cliente con `config.json` client abre navegador correcto
- [ ] Crear/editar registros desde dos clientes (consistencia)
- [ ] PDF generado correctamente
- [ ] Backup verificado

Listo. Cualquier mejora futura: migrar a SQLite y añadir auth real.
- `data/`
- `package.json` minimal
- `node_modules/` runtime

Probar:
```
cd release
node server.js
A: Si usas `crm-app.exe` no. Solo en el PC que hace el empaquetado.
Abrir http://localhost:4000

Para indicar un API base distinto en build (ej. si servirás detrás de un dominio):
```
VITE_API_BASE=http://crm.midominio.com/api npm run build:release
```

---
## 4. Crear .EXE con pkg

npx pkg release/package.json --targets node18-win-x64 --output dist_exe/crm-app
```
npm i -D pkg
```
Empaqueta:
```
npx pkg release/package.json --targets node18-win-x64 --output dist_exe/lunvyr-crm
```
Obtienes `dist_exe/lunvyr-crm.exe`.

Servidor (exe o node):
1. Copia `config.server.template.json` → `config.json`
2. Ajusta `dataDir` si quieres ruta externa.
3. Ejecuta `lunvyr-crm.exe` (o `node server.js`).
4. Accede desde otras PCs: `http://IP_SERVIDOR:4000`.

Cliente:
1. Copia carpeta release.
2. Copia `config.client.template.json` → `config.json`.
3. Edita `serverUrl`.
4. Ejecuta exe (abre navegador y finaliza).

### Nota Puppeteer
Puppeteer descarga un binario de Chromium. En modo pkg puede requerir definir:
```
set PUPPETEER_DISABLE_HEADLESS_WARNING=1
```
Si hay problemas de PDF dentro del exe, alternativa: no empaquetar Puppeteer (desactivar PDFs) o instalar Chrome y usar `PUPPETEER_EXECUTABLE_PATH`.

---
## 5. Firewall y red

En el PC servidor permitir puerto 4000 (entrada) en Firewall de Windows.
Otros equipos acceden por IP: `http://IP_DEL_SERVIDOR:4000`.

Fija IP local (o reserva DHCP) para no cambiar cada día.

---
## 6. Servicio automático (opcional)

Para que arranque al prender la PC servidor:
1. Crea un archivo `start-crm.bat` dentro de `release/`:
   ```bat
   @echo off
   set DATA_DIR=\\SERVIDOR\CRM_DATA
   cd /d %~dp0
   node server.js
   ```
2. Coloca un acceso directo en la carpeta Inicio de Windows (shell:startup).

Para algo más robusto usa NSSM (Non-Sucking Service Manager) para registrar como servicio Windows:
```
nssm install LunvyrCRM "C:\ruta\node.exe" "C:\ruta\release\server.js"
```
Configura variable de entorno DATA_DIR en la pestaña de Environment.

---
## 7. Multi-escritura y bloqueos

El backend actual escribe JSON sin locking avanzado. Un solo proceso central minimiza colisiones. Si varias peticiones simultáneas llegan casi a la vez, fs-extra escribe atómicamente (usa writeFile a temp). Riesgo bajo, pero para alta concurrencia considera migrar a SQLite o Postgres.

---
## 8. Migración futura a SQLite (recomendada si crece)

Ventajas: locking interno, consultas más potentes. Pasos resumidos (futuro):
1. Añadir dependencia `better-sqlite3`.
2. Crear capa DAO que mapea tus JSON a tablas.
3. Script de migración que lee cada `*.json` y vuelca a DB.
4. Reemplazar `readJson/writeJson` por queries.

---
## 9. Chequeo rápido de salud

`GET /api/health` devuelve `{ ok: true }`.

---
## 10. Resumen rápido para tu equipo (modos)

Servidor:
1. `npm run build:release`
2. Duplicar plantilla server → `config.json`
3. Ajustar `dataDir` (opcional)
4. Ejecutar exe o `node server.js`
5. Verificar http://localhost:4000
6. Compartir IP/hostname

Cliente:
1. Duplicar plantilla client → `config.json`
2. Editar `serverUrl`
3. Ejecutar exe (abre navegador)

---
## 11. Preguntas frecuentes

Q: ¿Puedo poner la carpeta release en Dropbox y abrir .exe en cada PC?  
A: Podrías, pero si cada uno ejecuta su propio backend habrá conflictos en JSON. Usa **un solo backend**.

Q: ¿Necesito instalar Node en las PCs de los usuarios?  
A: Si usas `lunvyr-crm.exe` no. Solo en el PC que hace el empaquetado.

Q: ¿Cómo cambio el puerto?  
A: `set PORT=5000` antes de ejecutar.

---
## 12. Comandos útiles (PowerShell)
```powershell
# Build release
npm run build:release

# Arrancar con carpeta de datos externa
$env:DATA_DIR='\\\SERVIDOR\CRM_DATA'; node server.js

# Empaquetar exe
npm i -D pkg
npx pkg release/package.json --targets node18-win-x64 --output dist_exe/lunvyr-crm

# Ejecutar exe con datos compartidos
$env:DATA_DIR='\\\SERVIDOR\CRM_DATA'; .\dist_exe\lunvyr-crm.exe
```

---
## 13. Checklist antes de compartir
- [ ] Release construido sin errores
- [ ] `config.json` server creado y probado
- [ ] Carpeta DATA_DIR segura (backup inicial)
- [ ] Firewall permite puerto 4000
- [ ] Cliente con `config.json` client abre navegador correcto
- [ ] Crear/editar registros desde dos clientes (consistencia)
- [ ] PDF generado correctamente
- [ ] Backup verificado

Listo. Cualquier mejora futura: migrar a SQLite y añadir auth real.
