@echo off
title Desinstalar ThermalPrintAgent
cd /d "%~dp0"

REM Auto-elevar a administrador.
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Pidiendo permisos de administrador...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\uninstall-service.ps1"

echo.
echo ============================================================
echo  Desinstalado. El agente ya no arranca con Windows.
echo  Puedes borrar esta carpeta si quieres.
echo ============================================================
pause
