@echo off
setlocal EnableExtensions
title Industrial 3D-FE
cd /d "%~dp0"

set "NPMCMD="
if exist "C:\nvm4w\nodejs\npm.cmd" set "NPMCMD=C:\nvm4w\nodejs\npm.cmd"
if "%NPMCMD%"=="" if exist "%ProgramFiles%\nodejs\npm.cmd" set "NPMCMD=%ProgramFiles%\nodejs\npm.cmd"
if "%NPMCMD%"=="" for /f "delims=" %%A in ('where npm.cmd 2^>nul') do set "NPMCMD=%%A"
if "%NPMCMD%"=="" (
  echo [x] npm.cmd no encontrado. Asegura NVM o Node instalado.
  pause
  exit /b 1
)

pushd frontend
if not exist package.json (
  echo [x] No se encontro frontend\package.json
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando dependencias del frontend...
  call "%NPMCMD%" install || (
    echo [x] Error instalando deps del frontend
    pause
    exit /b 1
  )
)

echo Iniciando frontend en http://localhost:5173 ...
call "%NPMCMD%" run dev
echo (frontend finalizo con errorlevel %errorlevel%)
pause
