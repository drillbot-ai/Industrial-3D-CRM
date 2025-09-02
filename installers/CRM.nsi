; NSIS Script for CRM (Server / Client Mode)
; Requires NSIS 3+

!define APPNAME "CRM"
!define APPVER "1.0.0"
!define EXE_NAME "crm-app.exe"
!define EXE_SOURCE "..\dist_exe\crm-app.exe"
!define PUBLIC_DIR "..\release\src\public"

OutFile "CRMSetup.exe"
InstallDir "$PROGRAMFILES\CRMApp"
RequestExecutionLevel admin
Name "${APPNAME}"

Var MODE
Var DATADIR
Var SERVERURL

Page components
Page directory
Page custom ModePageCreate ModePageLeave
Page custom ServerPageCreate ServerPageLeave
Page custom ClientPageCreate ClientPageLeave
Page instfiles

Section "Core Files" SEC01
  SetOutPath "$INSTDIR"
  File /oname=${EXE_NAME} "${EXE_SOURCE}"
SectionEnd

; Frontend assets (always include so client-mode could theoretically serve local if switched)
Section "Frontend Assets" SEC_ASSETS
  SetOutPath "$INSTDIR\public"
  File /r "${PUBLIC_DIR}\*.*"
SectionEnd

Section "Start Menu Shortcut" SEC02
  CreateShortCut "$SMPROGRAMS\CRM.lnk" "$INSTDIR\${EXE_NAME}" "" "$INSTDIR\${EXE_NAME}" 0
SectionEnd

; ----- Mode selection page -----
Var MODE_PAGE
Function ModePageCreate
  nsDialogs::Create 1018
  Pop $MODE_PAGE
  ${If} $MODE_PAGE == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 24u "Select installation mode:"
  Pop $0
  ${NSD_CreateRadioButton} 0 24u 100% 12u "Server"
  Pop $1
  ${NSD_CreateRadioButton} 0 40u 100% 12u "Client"
  Pop $2
  SendMessage $1 ${BM_SETCHECK} ${BST_CHECKED} 0
  nsDialogs::Show
FunctionEnd

Function ModePageLeave
  ${NSD_GetState} $1 $0
  StrCmp $0 ${BST_CHECKED} 0 +3
    StrCpy $MODE "server"
    Return
  StrCpy $MODE "client"
FunctionEnd

; Server data dir page
Var SERVER_PAGE
Function ServerPageCreate
  StrCmp $MODE "server" 0 done
  nsDialogs::Create 1018
  Pop $SERVER_PAGE
  ${NSD_CreateLabel} 0 0 100% 24u "Select data directory (JSON storage):"
  Pop $0
  ${NSD_CreateDirRequest} 0 24u 80% 12u "$INSTDIR\data"
  Pop $1
  nsDialogs::Show
  done:
FunctionEnd

Function ServerPageLeave
  StrCmp $MODE "server" 0 done
  ${NSD_GetText} $1 $DATADIR
  StrCmp $DATADIR "" 0 done
    StrCpy $DATADIR "$INSTDIR\data"
  done:
FunctionEnd

; Client server URL page
Var CLIENT_PAGE
Function ClientPageCreate
  StrCmp $MODE "client" 0 done
  nsDialogs::Create 1018
  Pop $CLIENT_PAGE
  ${NSD_CreateLabel} 0 0 100% 24u "Enter server URL (e.g. http://SERVER:4000):"
  Pop $0
  ${NSD_CreateText} 0 24u 80% 12u "http://SERVER_OR_IP:4000"
  Pop $1
  nsDialogs::Show
  done:
FunctionEnd

Function ClientPageLeave
  StrCmp $MODE "client" 0 done
  ${NSD_GetText} $1 $SERVERURL
  StrCmp $SERVERURL "" 0 done
    StrCpy $SERVERURL "http://localhost:4000"
  done:
FunctionEnd

; Write config.json after install
Section -Post
  StrCmp $MODE "server" 0 +5
    IfFileExists "$DATADIR" +2 0
      CreateDirectory "$DATADIR"
  CreateDirectory "$DATADIR\uploads"
  CreateDirectory "$DATADIR\backups"
    FileOpen $0 "$INSTDIR\config.json" w
    FileWrite $0 '{"mode":"server","port":4000,"host":"0.0.0.0","dataDir":"'$DATADIR'"}'
    Goto +7
  StrCmp $MODE "client" 0 +6
    FileOpen $0 "$INSTDIR\config.json" w
    FileWrite $0 '{"mode":"client","serverUrl":"'$SERVERURL'"}'
    Goto +2
  FileClose $0
SectionEnd

Section -Cleanup
SectionEnd

; EOF
