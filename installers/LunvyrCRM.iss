; Inno Setup Script for Lunvyr CRM (Server / Client Mode)
; Build with Inno Setup Compiler

#define MyAppName "Lunvyr CRM"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Lunvyr"
#define MyAppExeName "lunvyr-crm.exe"
; Adjust path to compiled exe (relative or absolute)
; Example assumes you ran pkg and have dist_exe\lunvyr-crm.exe
#define SourceExePath "..\\dist_exe\\lunvyr-crm.exe"

[Setup]
AppId={{5F7D145F-3C69-4F0D-9D01-8F6F8F0AB0A6}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={pf}\\LunvyrCRM
DefaultGroupName=Lunvyr CRM
DisableProgramGroupPage=yes
OutputDir=Output
OutputBaseFilename=LunvyrCRMSetup
Compression=lzma
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: modeServer; Description: "Install as Server"; GroupDescription: "Installation Mode"; Flags: exclusive
Name: modeClient; Description: "Install as Client"; GroupDescription: "Installation Mode"; Flags: exclusive

[Files]
Source: "{#SourceExePath}"; DestDir: "{app}"; Flags: ignoreversion
; Optionally include release/public for static assets if needed when running server
Source: "..\\release\\src\\public\\*"; DestDir: "{app}\\public"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{group}\\Lunvyr CRM"; Filename: "{app}\\{#MyAppExeName}"; WorkingDir: "{app}"
Name: "{commondesktop}\\Lunvyr CRM"; Filename: "{app}\\{#MyAppExeName}"; Tasks: modeClient or modeServer

[Run]
Filename: "{app}\\{#MyAppExeName}"; Description: "Launch {#MyAppName}"; Flags: nowait postinstall skipifsilent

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
    // toggle pages after tasks chosen
  end;
  if CurPageID = DataDirPage.ID then begin
    // nothing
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
    DataDirPage.Visible := WizardIsTaskSelected('modeServer');
    ServerUrlPage.Visible := WizardIsTaskSelected('modeClient');
    if WizardIsTaskSelected('modeServer') then
      DataDirPage.Values[0] := ExpandConstant('{app}') + '\\data';
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Conf, DataDir, ServerUrl, ConfigPath: string;
begin
  if CurStep = ssPostInstall then begin
    ConfigPath := ExpandConstant('{app}\\config.json');
    if WizardIsTaskSelected('modeServer') then begin
      DataDir := DataDirPage.Values[0];
      if DataDir = '' then DataDir := ExpandConstant('{app}') + '\\data';
      Conf := '{"mode":"server","port":4000,"host":"0.0.0.0","dataDir":"' + DataDir + '"}';
      SaveStringToFile(ConfigPath, Conf, False);
      ForceDirectories(DataDir);
    end
    else if WizardIsTaskSelected('modeClient') then begin
      ServerUrl := ServerUrlPage.Values[0];
      if ServerUrl = '' then ServerUrl := 'http://localhost:4000';
      Conf := '{"mode":"client","serverUrl":"' + ServerUrl + '"}';
      SaveStringToFile(ConfigPath, Conf, False);
    end;
  end;
end;
