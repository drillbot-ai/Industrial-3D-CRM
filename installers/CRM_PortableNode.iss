; CRM Portable Node (sin macros)

[Setup]
AppId={{9E9F5D54-1F8A-4E8F-AB73-3F7E4A0E55A2}}
AppName=CRM
AppVersion=1.0.0
AppPublisher=Your Company Name
DefaultDirName={autopf}\CRMApp
DefaultGroupName=CRM
DisableProgramGroupPage=yes
OutputDir=Output
OutputBaseFilename=CRMSetup_PortableNode
Compression=lzma
SolidCompression=yes
WizardStyle=modern
; --- Code Signing (opcional) ---
;SignTool=sign /fd sha256 /f "certs\\code_signing.pfx" /p $q$ENV(SIGN_PFX_PASS)$q /tr http://timestamp.digicert.com /td sha256 $f
;SignedUninstaller=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: modeServer; Description: "Install as Server"; GroupDescription: "Installation Mode"; Flags: exclusive
Name: modeClient; Description: "Install as Client"; GroupDescription: "Installation Mode"; Flags: exclusive

[Files]
; Asegúrate que la carpeta ..\release existe y contiene 'start-server.bat' y la carpeta runtime\node con node.exe
Source: "..\release\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion; Excludes: "data\backups\*;data\*.json;*.log"
; Igual que versión estándar: sin datos de ejemplo JSON.
; Incluye start-server.bat explícitamente por si .gitignore lo omitía durante build
Source: "..\release\start-server.bat"; DestDir: "{app}"; Flags: ignoreversion overwritereadonly
; Nota: start-server.bat redirige automáticamente DATA_DIR a %LOCALAPPDATA% si se instala bajo Program Files.
; Config templates
Source: "config_server.json"; DestDir: "{app}"; DestName: "config.json"; Tasks: modeServer; Flags: ignoreversion
Source: "config_client.json"; DestDir: "{app}"; DestName: "config.json"; Tasks: modeClient; Flags: ignoreversion
; Icono opcional
Source: "app.ico"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist

[Dirs]
Name: "{app}\data"
Name: "{app}\data\backups"
Name: "{app}\data\uploads"

[Icons]
; /k mantiene la ventana abierta para ver logs. Usa app.ico si presente.
Name: "{group}\CRM"; Filename: "{cmd}"; Parameters: "/k start-server.bat"; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"; IconIndex: 0
Name: "{commondesktop}\CRM"; Filename: "{cmd}"; Parameters: "/k start-server.bat"; WorkingDir: "{app}"; Tasks: modeClient or modeServer; IconFilename: "{app}\app.ico"; IconIndex: 0

[Run]
Filename: "{cmd}"; Parameters: "/k start-server.bat"; WorkingDir: "{app}"; Description: "Launch CRM"; Flags: postinstall skipifsilent

; End portable variant