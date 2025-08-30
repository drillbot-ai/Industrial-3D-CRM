@echo off
setlocal EnableExtensions
title LUNVYR CRM - run_all (fix5)
cd /d "%~dp0"

rem --- abre BE/FE en ventanas separadas usando los lanzadores dedicados ---
start "LUNVYR-BE" cmd /k "%~dp0be_only.bat"
start "LUNVYR-FE" cmd /k "%~dp0fe_only.bat"

timeout /t 2 >nul
start "" http://localhost:5173/
exit /b 0
