@echo off
title Instalar ThermalPrintAgent
cd /d "%~dp0"

REM Auto-elevar a administrador (sale el UAC; acepta y listo).
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Pidiendo permisos de administrador...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-service.ps1"

echo.
echo ============================================================
echo  Instalacion terminada. El agente queda corriendo invisible
echo  y arranca solo con Windows. Puedes cerrar esta ventana.
echo ============================================================
pause
