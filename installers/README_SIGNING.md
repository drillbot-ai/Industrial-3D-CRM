# Code Signing (Quitar "Unknown Publisher" y reducir advertencias SmartScreen)

Para eliminar / reducir el aviso de Windows *"Publisher: Unknown"* y la pantalla de SmartScreen, necesitas **firmar digitalmente** el instalador (y opcionalmente los binarios internos) con un certificado de una Autoridad de Certificación (CA) reconocida.

## Opciones de Certificado

| Tipo | Nombre común | Ventajas | Desventajas |
|------|--------------|----------|-------------|
| OV (Organization Validation) | Code Signing estándar | Más barato, fácil de obtener | SmartScreen construye reputación lentamente (usuarios iniciales verán advertencia) |
| EV (Extended Validation) | EV Code Signing | SmartScreen casi siempre confía desde el inicio | Más caro, requiere token hardware / proceso más estricto |
| Self‑signed | Certificado propio | Gratis, útil interno | Windows seguirá mostrando advertencias a usuarios externos |

## Flujo Recomendado (Producción)
1. **Comprar certificado** (DigiCert, Sectigo, GlobalSign, SSL.com, etc.). Para mínima fricción con SmartScreen: EV.
2. **Exportar a .pfx** (con clave privada) o usar el token hardware (EV) mediante su herramienta.
3. Instalar el Windows SDK (signtool.exe) o usar PowerShell `Set-AuthenticodeSignature` (menos flexible).
4. Colocar el .pfx en `certs/code_signing.pfx` (NO subir a Git) y configurar la contraseña vía variable de entorno `SIGN_PFX_PASS`.
5. Descomentar la línea `SignTool=` en el `[Setup]` de `CRM.iss` y/o `CRM_PortableNode.iss`.
6. Compilar con Inno Setup → el postproceso firmará el EXE y el desinstalador.
7. Verificar la firma:
   ```powershell
   signtool verify /pa /all .\Output\CRMSetup.exe
   signtool verify /pa /all .\Output\CRMSetup_PortableNode.exe
   ```
8. Distribuir. Las primeras descargas pueden aún mostrar *"Windows protected your PC"* si es OV; conforme se descargue/ejecute con pocos rechazos, la reputación mejora.

## Firma Manual (si no usas la integración Inno)
```powershell
signtool sign /fd sha256 /f certs\code_signing.pfx /p "PASSWORD" /tr http://timestamp.digicert.com /td sha256 Output\CRMSetup.exe
```

## EV (Token Hardware)
- Normalmente usas un cliente que expone un proveedor (CSP/KSP). El comando cambia a `/a` seleccionando automáticamente el certificado:
  ```powershell
  signtool sign /fd sha256 /a /tr http://timestamp.digicert.com /td sha256 Output\CRMSetup.exe
  ```

## Timestamps
Siempre incluye `/tr` (RFC 3161) y `/td sha256` para que la firma siga válida tras expirar el certificado.

## Buenas Prácticas
- No guardes la contraseña del .pfx en el repositorio; usar variable de entorno.
- Crear script de CI que sólo firme en la pipeline de release (no en cada build local).
- Re-firmar si re-empaquetas; la firma se invalida si cambia el binario.
- Si agregas un EXE adicional, también fírmalo antes de empaquetar (o después si no está comprimido).

## ¿Por qué Google Drive dice "might be dangerous"?
Es un aviso genérico de Drive para archivos ejecutables y no depende de la firma. La firma ayuda en Windows (propiedades del archivo, SmartScreen), no elimina advertencias genéricas de plataformas de almacenamiento.

## Self-Signed (Uso Interno)
```powershell
$cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject "CN=Dev Test" -CertStoreLocation Cert:\CurrentUser\My
Export-PfxCertificate -Cert $cert -FilePath certs\dev-test.pfx -Password (ConvertTo-SecureString "1234" -AsPlainText -Force)
```
Usar sólo en entornos controlados; clientes seguirán viendo advertencias.

## Actualiza Publisher
Edita `MyAppPublisher` o `AppPublisher` para que coincida EXACTAMENTE con el Subject del certificado; si no coincide verás inconsistencias al inspeccionar la firma.

## Resumen Rápido
1. Compra (o crea) certificado.
2. Configura `.pfx` y password env.
3. Descomenta `SignTool=`.
4. Compila.
5. Verifica con `signtool verify`.
6. Publica instalador firmado.
