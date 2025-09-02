@echo off
setlocal ENABLEDELAYEDEXPANSION
cd /d %~dp0
set WORKDIR=%CD%
echo ==============================================
echo CRM Launcher (start-server.bat)
echo Working dir: %WORKDIR%
echo ==============================================

if exist node_modules goto nm_ok
echo [start-server] ERROR: node_modules not found. Installation incomplete.
echo Expected dependencies under: %WORKDIR%\node_modules
goto :fail
:nm_ok

if exist server.cjs goto sc_ok
echo [start-server] ERROR: server.cjs not found.
goto :fail
:sc_ok

if exist config.json goto cfg_ok
echo {"mode":"server","port":4000,"host":"0.0.0.0","dataDir":"./data"} > config.json
echo [start-server] Created default config.json
:cfg_ok

set MODE=
for /f "usebackq tokens=2 delims=:," %%A in (`findstr /r /c:"\"mode\"" config.json 2^>nul`) do set RAWMODE=%%~A
if defined RAWMODE set MODE=%RAWMODE: =%
if defined MODE set MODE=%MODE:"=%
if not defined MODE set MODE=server
echo [start-server] Detected mode: %MODE%

REM Allow override of PORT via argument: start-server.bat 4100
if not "%1"=="" set PORT=%1
if "%PORT%"=="" set PORT=4000
set DATA_DIR=%WORKDIR%\data
if not exist "%DATA_DIR%" mkdir "%DATA_DIR%" >nul 2>nul

REM Portable Node detection (runtime\node directory with node.exe)
set PORTABLE_NODE_EXE=%WORKDIR%\runtime\node\node.exe
set NODE_CMD=
if exist "%PORTABLE_NODE_EXE%" set NODE_CMD=%PORTABLE_NODE_EXE%
if not defined NODE_CMD where node >nul 2>nul && set NODE_CMD=node
if not defined NODE_CMD (
  echo [start-server] ERROR: No bundled node.exe and Node.js not in PATH.
  goto :fail
)
if /i "%NODE_CMD%"=="node" (
  echo [start-server] Using system Node in PATH
)
if /i not "%NODE_CMD%"=="node" (
  echo [start-server] Using bundled portable Node: "%NODE_CMD%"
)

echo [start-server] Launching: "%NODE_CMD%" server.cjs (PORT=%PORT%)
echo --------------------------------------------------
call "%NODE_CMD%" server.cjs
if errorlevel 1 goto :fail
goto :eof

:fail
echo.
echo [start-server] Launch failed. Press any key to close.
pause >nul
exit /b 1
endlocal
