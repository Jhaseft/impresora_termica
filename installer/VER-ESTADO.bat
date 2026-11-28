@echo off
title Estado de ThermalPrintAgent
cd /d "%~dp0"

REM Solo informa (no necesita administrador).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0info.ps1"

echo.
pause
