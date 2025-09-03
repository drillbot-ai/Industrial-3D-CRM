@echo off
setlocal EnableExtensions
title CRM - run_all
cd /d "%~dp0"

rem --- abre BE/FE en ventanas separadas usando los lanzadores dedicados ---
start "CRM-BE" cmd /k "%~dp0be_only.bat"
start "CRM-FE" cmd /k "%~dp0fe_only.bat"

timeout /t 2 >nul
start "" http://localhost:5173/
exit /b 0
