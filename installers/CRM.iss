; Inno Setup Script for CRM (Server / Client Mode)
; Build with Inno Setup Compiler

#define MyAppName "CRM"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Your Company Name"
#define MyAppExeName "start-server.bat"
; Ahora empaquetamos la carpeta release completa (incluye public, src, node_modules, server.cjs, start-server.bat)
; Si añades node portable colócalo dentro de release\runtime\node antes de compilar.

[Setup]
; AppId uses double braces so inner braces become literal
AppId={{5F7D145F-3C69-4F0D-9D01-8F6F8F0AB0A6}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={pf}\\CRMApp
DefaultGroupName=CRM
DisableProgramGroupPage=yes
OutputDir=Output
OutputBaseFilename=CRMSetup
Compression=lzma
SolidCompression=yes
WizardStyle=modern
; --- Code Signing (opcional) ---
; Descomenta y ajusta para firmar automáticamente tras compilar.
; Requisitos: tener signtool.exe (Windows SDK) y un certificado (.pfx) válido.
; 1) Coloca tu certificado: certs\code_signing.pfx
; 2) Establece variable de entorno SIGN_PFX_PASS con la contraseña (o reemplaza /p ...)
; 3) Quita el punto y coma de la línea SignTool.
;SignTool=sign /fd sha256 /f "certs\\code_signing.pfx" /p $q$ENV(SIGN_PFX_PASS)$q /tr http://timestamp.digicert.com /td sha256 $f
;SignedUninstaller=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "spanish"; MessagesFile: "compiler:Languages\\Spanish.isl"

[Tasks]
Name: modeServer; Description: "Install as Server"; GroupDescription: "Installation Mode"; Flags: exclusive
Name: modeClient; Description: "Install as Client"; GroupDescription: "Installation Mode"; Flags: exclusive

[Files]
; Copiar todo release excepto respaldos (backups) y logs para reducir tamaño.
; Si necesita incluir backups elimine Excludes.
Source: "..\\release\\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion; Excludes: "data\\backups\\*;data\\*.json;*.log" 
; Excludes ahora omite cualquier JSON inicial de data (clientes, productos, etc.) para instalar limpio.
; Icono opcional (coloca installers\app.ico antes de compilar)
Source: "app.ico"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist

[Dirs]
; Asegurar carpetas de datos críticas aun si quedaron vacías (no usar ignoreversion en Dirs)
Name: "{app}\\data"
Name: "{app}\\data\\backups"
Name: "{app}\\data\\uploads"

[Icons]
; /k mantiene la consola abierta para ver logs. Usa app.ico si existe, si no mostrará icono genérico.
Name: "{group}\\CRM"; Filename: "{cmd}"; Parameters: "/k {#MyAppExeName}"; WorkingDir: "{app}"; IconFilename: "{app}\\app.ico"; IconIndex: 0
Name: "{commondesktop}\\CRM"; Filename: "{cmd}"; Parameters: "/k {#MyAppExeName}"; WorkingDir: "{app}"; Tasks: modeClient or modeServer; IconFilename: "{app}\\app.ico"; IconIndex: 0
[Run]
Filename: "{cmd}"; Parameters: "/k {#MyAppExeName}"; WorkingDir: "{app}"; Description: "Launch {#MyAppName}"; Flags: postinstall skipifsilent
[Code]
var
  DataDirPage: TInputDirWizardPage;
  ServerUrlPage: TInputQueryWizardPage;

procedure InitializeWizard;
begin
  DataDirPage := CreateInputDirPage(wpSelectTasks,
    'Data Directory', 'Choose where the server will store data',
    'Select the folder that will contain JSON data (backups/uploads).', False, '');
  DataDirPage.Add('Data directory:');
  DataDirPage.Visible := False;

  ServerUrlPage := CreateInputQueryWizardPage(wpSelectTasks,
    'Server URL', 'Enter the existing server base URL',
    'Example: http://SERVER_HOST:4000');
  ServerUrlPage.Add('Server URL:', False);
  ServerUrlPage.Values[0] := 'http://SERVER_OR_IP:4000';
  ServerUrlPage.Visible := False;
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpSelectTasks then begin
  end;
  if CurPageID = DataDirPage.ID then begin
  end;
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := False;
  if PageID = DataDirPage.ID then
    Result := not WizardIsTaskSelected('modeServer');
  if PageID = ServerUrlPage.ID then
    Result := not WizardIsTaskSelected('modeClient');
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if CurPageID = wpSelectTasks then begin
    if (not WizardIsTaskSelected('modeServer')) and (not WizardIsTaskSelected('modeClient')) then begin
      MsgBox('Debe seleccionar ''Install as Server'' o ''Install as Client'' antes de continuar.', mbError, MB_OK);
      Result := False;
      exit;
    end;
    DataDirPage.Visible := WizardIsTaskSelected('modeServer');
    ServerUrlPage.Visible := WizardIsTaskSelected('modeClient');
    if WizardIsTaskSelected('modeServer') then
      DataDirPage.Values[0] := ExpandConstant('{app}') + '\\data';
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Conf, DataDir, ServerUrl, ConfigPath: string;
  AppPath: string;
begin
  if CurStep = ssPostInstall then begin
    ConfigPath := ExpandConstant('{app}\\config.json');
    AppPath := ExpandConstant('{app}');
    if WizardIsTaskSelected('modeServer') then begin
      DataDir := DataDirPage.Values[0];
      if DataDir = '' then DataDir := ExpandConstant('{app}') + '\\data';
      { Si instalación en Program Files y usuario dejó la ruta por defecto, redirigir a LocalAppData }
      if (Pos('Program Files', AppPath) > 0) and (Pos(ExpandConstant('{app}'), DataDir) = 1) then begin
        DataDir := ExpandConstant('{localappdata}\\CRMApp\\data');
      end;
      Conf := '{"mode":"server","port":4000,"host":"0.0.0.0","dataDir":"' + DataDir + '"}';
      SaveStringToFile(ConfigPath, Conf, False);
  ForceDirectories(DataDir);
  ForceDirectories(DataDir + '\\backups');
  ForceDirectories(DataDir + '\\uploads');
    end
    else if WizardIsTaskSelected('modeClient') then begin
      ServerUrl := ServerUrlPage.Values[0];
      if ServerUrl = '' then ServerUrl := 'http://localhost:4000';
      Conf := '{"mode":"client","serverUrl":"' + ServerUrl + '"}';
      SaveStringToFile(ConfigPath, Conf, False);
    end;
  end;
end;
