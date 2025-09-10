@echo off
setlocal EnableExtensions
title CRM - run_all
cd /d "%~dp0"

rem --- abre BE/FE en ventanas separadas usando los lanzadores dedicados ---
start "CRM-BE" cmd /k "%~dp0be_4100.bat"
start "CRM-FE" cmd /k "%~dp0fe_5200.bat"

timeout /t 2 >nul
start "" http://localhost:5200/
exit /b 0
