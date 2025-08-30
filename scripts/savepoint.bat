@echo off
setlocal
REM Pasa todos los argumentos al script de PowerShell
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0savepoint.ps1" %*
endlocal
