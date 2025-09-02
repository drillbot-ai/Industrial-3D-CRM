@echo off
setlocal ENABLEDELAYEDEXPANSION
cd /d %~dp0
echo ==============================================
echo CRM Launcher (start-server.bat)
echo Working dir: %CD%
echo ==============================================

if not exist node_modules (
  echo [start-server] ERROR: node_modules not found. Installation incomplete.
  echo Expected dependencies under: %CD%\node_modules
  goto :fail
)

if not exist server.cjs (
  echo [start-server] ERROR: server.cjs not found.
  goto :fail
)

if not exist config.json (
  echo {"mode":"server","port":4000,"host":"0.0.0.0","dataDir":"./data"} > config.json
  echo [start-server] Created default config.json
)

for /f "usebackq tokens=2 delims=:," %%A in (`findstr /r /c:"\"mode\"" config.json`) do (
  set RAWMODE=%%~A
)
set MODE=!RAWMODE: =!
set MODE=!MODE:"=!
if "!MODE!"=="" set MODE=server
echo [start-server] Detected mode: !MODE!

REM Allow override of PORT via argument: start-server.bat 4100
if not "%1"=="" set PORT=%1
if "%PORT%"=="" set PORT=4000
set DATA_DIR=%CD%\data
if not exist "%DATA_DIR%" mkdir "%DATA_DIR%"

REM Portable Node detection (runtime\node directory with node.exe)
set PORTABLE_NODE_DIR=%CD%\runtime\node
set PORTABLE_NODE_EXE=%PORTABLE_NODE_DIR%\node.exe
if exist "%PORTABLE_NODE_EXE%" (
  echo [start-server] Using bundled portable Node: %PORTABLE_NODE_EXE%
  set "NODE_CMD=%PORTABLE_NODE_EXE%"
) else (
  where node >nul 2>nul
  if errorlevel 1 (
    echo [start-server] ERROR: No bundled node.exe and Node.js not in PATH.
    goto :fail
  )
  set "NODE_CMD=node"
)

echo [start-server] Launching: "%NODE_CMD%" server.cjs (PORT=%PORT%)
echo --------------------------------------------------
"%NODE_CMD%" server.cjs
if errorlevel 1 goto :fail
goto :eof

:fail
echo.
echo [start-server] Launch failed. Press any key to close.
pause >nul
exit /b 1
endlocal
