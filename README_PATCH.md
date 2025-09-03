# Guía Rápida: Build y Patch

## 1. Preparar build para parche
En la máquina de desarrollo:
```powershell
npm run patch:quick
```
Esto ejecuta:
1. build:release (compila frontend y copia backend a `release/`)
2. patch:build (genera ZIP en `dist_patches/` con: index.js, public, routes, util)

Salida esperada: `dist_patches/patch-YYYYMMDD-HHMMSS.zip`

## 2. Transferir el patch al servidor
Copia el ZIP al directorio donde está instalado (donde vive `start-server.bat`).

## 3. Detener servicio
Cerrar la ventana de consola del servidor o presionar Ctrl+C.

## 4. Aplicar el patch
En el servidor (PowerShell en la carpeta de instalación):
```powershell
node scripts/apply_patch.mjs .\patch-YYYYMMDD-HHMMSS.zip --backup
```
`--backup` crea carpeta `backup_before_patch_<timestamp>` con snapshot de `src/index.js`, `src/public`, `src/routes`, `src/util`.

## 5. Reiniciar
```powershell
./start-server.bat
```
Abrir navegador (Ctrl+F5 para evitar cache) hacia `http://IP_DEL_SERVIDOR:3000`.

## 6. Verificación rápida
- Página principal carga sin errores (F12 Console limpia)
- Funciona módulo actualizado
- Generación de PDF (si aplica)

## 7. Rollback (si algo falla)
- Detener servicio
- Borrar `src/index.js`, `src/public`, `src/routes`, `src/util`
- Restaurar desde la carpeta backup correspondiente
- Relanzar `start-server.bat`

## 8. ¿Cuándo NO usar patch?
- Cambios en otras carpetas backend (rutas nuevas, util, settings.js, etc.)
- Nuevas dependencias npm
- Migraciones de datos o estructura JSON
En esos casos genera un instalador completo:
```powershell
npm run installer:standard
```

## 9. Buenas prácticas
- Nombrar el patch al enviarlo (ej: "Patch 2025-09-02 Fix PDF")
- Conservar últimos 3 backups, borrar más antiguos
- Probar primero en un servidor staging si existe

## 10. Extender alcance del patch (opcional futuro)
Si necesitas incluir más archivos backend, se puede modificar `scripts/make_patch.mjs` para agregar carpetas adicionales.

---
Checklist mínima antes de generar patch:
- [ ] Commit de cambios en repositorio
- [ ] `npm run patch:quick` sin errores
- [ ] Zip generado pesa lo esperado (>10KB normalmente)
- [ ] Probado localmente con `start-server.bat` dentro de `release/` (opcional)
