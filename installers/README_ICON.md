## Icono Personalizado para Accesos Directos e Instalador

1. Crea `installers/app.ico` con tamaños: 16, 32, 48, 64, 128, 256 (RGBA 32-bit).
2. Vuelve a compilar el instalador (`CRM.iss` o `CRM_PortableNode.iss`).
3. El instalador copiará `app.ico` a la carpeta de instalación y lo usará en los accesos directos.
4. Si no existe `app.ico`, los accesos directos mostrarán el icono genérico.

Para también usarlo como icono del instalador (EXE), añade en `[Setup]`:
```
SetupIconFile=app.ico
```
asegurando que el archivo esté listado en `[Files]` (ya está contemplado con la entrada opcional).

### Generar ICO (ejemplo con ImageMagick)
```powershell
magick logo.png -resize 256x256 -define icon:auto-resize=256,128,64,48,32,16 app.ico
```

### Notas
- Mantén el fondo transparente para mejor integración.
- Evita detalles muy finos: a 16x16 se pierde legibilidad.
- Si cambias el icono, recompila para que los accesos directos nuevos lo adopten automáticamente.
