# Release / Instaladores

## Flujo rápido
1. Construir release limpio (frontend + backend):
```
npm run prep:release
```
Esto ejecuta:
- build_release.mjs (compila frontend y arma carpeta `release/`)
- clean_release_data.mjs (remueve JSON de datos de ejemplo, mantiene `settings.json` si existe)

2. Generar instaladores (requiere Inno Setup Compiler instalado y `iscc` en PATH):
```
npm run installer:all
```
Esto crea:
- `Output/CRMSetup.exe` (instalador estándar)
- `Output/CRMSetup_PortableNode.exe` (portátil con runtime opcional si lo agregaste previamente)

3. Probar instalación:
- Instala en `C:\Program Files (x86)\CRMApp`.
- Ejecuta acceso directo: debe crear `config.json` apuntando a `%LOCALAPPDATA%\CRMApp\data`.
- Guarda cambios en Settings para generar `settings.json`.

## Scripts útiles
- `npm run build:release:api` (personaliza base API con `VITE_API_BASE`).
- `npm run clean:release:data` (limpia data JSON en `release/data`).
- `npm run installer:standard` / `npm run installer:portable` para construir cada variante.

## Agregar Node portátil
Coloca `node.exe` (versión soportada) en `release/runtime/node/node.exe` antes de ejecutar `installer:portable`.

## Icono y firma
- Añade `installers/app.ico` para incluir icono.
- Configura `SignTool` en los .iss si cuentas con certificado.

## Ubicación de datos en producción
- Si se instala en Program Files: datos en `%LOCALAPPDATA%\CRMApp\data`.
- Si se instala en otra ruta no protegida: datos en `<instalación>\data`.

## Chromium (Puppeteer)
Ejecuta (antes de `prep:release`) un script de prewarm si lo requieres para entornos offline (ya incluido previamente si aplicaste esa parte).

## Limpieza
Para regenerar desde cero:
```
rd /s /q release
rd /s /q Output
npm run prep:release
npm run installer:all
```

## Notas
- Ajusta versión en `installers/CRM.iss` y `CRM_PortableNode.iss` si cambias la versión del producto.
- Evita subir `Output/` y `release/` al repositorio (usa `.gitignore`).
