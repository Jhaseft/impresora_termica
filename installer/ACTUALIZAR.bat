@echo off
title Actualizar ThermalPrintAgent
REM Repo root = carpeta padre de dist\
cd /d "%~dp0.."

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Pidiendo permisos de administrador...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

echo Deteniendo el agente (para liberar el .exe)...
net stop ThermalPrintAgent 2>nul

echo Bajando la ultima version...
git fetch origin
git reset --hard origin/main

echo Iniciando el agente...
net start ThermalPrintAgent 2>nul

echo.
echo ============================================================
echo  Actualizado. Tu agent.config.json se conservo (no se versiona).
echo ============================================================
pause
