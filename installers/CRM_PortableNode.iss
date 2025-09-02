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
Source: "..\release\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion; Excludes: "data\backups*;*.log"
; Incluye start-server.bat explícitamente por si .gitignore lo omitía durante build
Source: "..\release\start-server.bat"; DestDir: "{app}"; Flags: ignoreversion overwritereadonly
; Config templates
Source: "config_server.json"; DestDir: "{app}"; DestName: "config.json"; Tasks: modeServer; Flags: ignoreversion
Source: "config_client.json"; DestDir: "{app}"; DestName: "config.json"; Tasks: modeClient; Flags: ignoreversion

[Dirs]
Name: "{app}\data"
Name: "{app}\data\backups"
Name: "{app}\data\uploads"

[Icons]
; /k mantiene la ventana abierta para ver logs; el usuario puede cerrarla manualmente
Name: "{group}\CRM"; Filename: "{cmd}"; Parameters: "/k start-server.bat"; WorkingDir: "{app}"; IconFilename: "{sys}\shell32.dll"; IconIndex: 2
Name: "{commondesktop}\CRM"; Filename: "{cmd}"; Parameters: "/k start-server.bat"; WorkingDir: "{app}"; Tasks: modeClient or modeServer; IconFilename: "{sys}\shell32.dll"; IconIndex: 2

[Run]
Filename: "{cmd}"; Parameters: "/k start-server.bat"; WorkingDir: "{app}"; Description: "Launch CRM"; Flags: postinstall skipifsilent

; End portable variant