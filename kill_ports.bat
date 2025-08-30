@echo off
setlocal EnableExtensions
title kill_ports (4000/5173)
cd /d "%~dp0"
echo Cerrando puertos 4000, 5173, 5174, 5175 si estan en uso...
for %%P in (4000 5173 5174 5175) do (
  for /f "tokens=5" %%i in ('netstat -aon ^| findstr /r /c:":%%P[ ]" ^| findstr LISTENING') do (
    echo Terminando PID %%i en puerto %%P...
    taskkill /f /pid %%i >nul 2>&1
  )
)
echo Listo.
pause
