Industrial 3D run scripts (fix5)

Archivos:
- run_all.bat    -> abre Industrial 3D-BE y Industrial 3D-FE en ventanas separadas (usa be_only/fe_only)
- be_only.bat    -> corre SOLO el backend (queda abierto)
- fe_only.bat    -> corre SOLO el frontend (queda abierto)
- env_check.bat  -> verifica node/npm
- kill_ports.bat -> libera 4000, 5173, 5174, 5175
- backend\src\db.js -> versión corregida (fs-extra CJS)

Instalación:
1) Copia TODO el contenido del zip en C:\Industrial3D\CRM\industrial3d_crm_modular_starter\industrial3d_crm_modular\
   (Acepta sobrescribir scripts si te lo pide).
2) (Muy recomendado) Sobrescribe backend\src\db.js por el incluido.
3) Ejecuta: kill_ports.bat (opcional), luego run_all.bat

Si algo falla, ejecuta be_only.bat y fe_only.bat por separado para ver logs.
