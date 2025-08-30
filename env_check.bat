@echo off
setlocal EnableExtensions
title env_check
cd /d "%~dp0"
echo === env_check ===
where node
where npm
where npm.cmd
echo node -v:
node -v
echo npm -v:
npm -v
echo.
echo Si ves versiones arriba, Node/NPM estan OK.
pause
