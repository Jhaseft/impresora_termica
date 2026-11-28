@echo off
title Reiniciar ThermalPrintAgent
cd /d "%~dp0"

REM Auto-elevar (reiniciar el servicio necesita administrador).
net session >nul 2>&1
if %errorlevel% neq 0 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\restart.ps1"

echo.
pause
