# info.ps1 - Diagnostico del agente de impresion.
# Muestra: si esta escuchando, su /status, el servicio/autostart, la config y
# las impresoras de Windows. No cambia nada; solo informa.
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\info.ps1

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$cfgPath = Join-Path $root 'agent.config.json'

function Section($t) { Write-Host ""; Write-Host "=== $t ===" -ForegroundColor Cyan }

# Puerto desde la config (default 9100)
$port = 9100
if (Test-Path $cfgPath) {
  try { $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json; if ($cfg.port) { $port = $cfg.port } } catch {}
}

Section "Agente escuchando? (puerto $port)"
$conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($conn) {
  $procName = (Get-Process -Id $conn[0].OwningProcess).ProcessName
  Write-Host "SI - escuchando en 127.0.0.1:$port  (PID $($conn[0].OwningProcess) = $procName)" -ForegroundColor Green
} else {
  Write-Host "NO - nada escuchando en el puerto $port. El agente esta corriendo?" -ForegroundColor Yellow
}

Section "GET /status"
try {
  $st = Invoke-RestMethod -Uri "http://127.0.0.1:$port/status" -TimeoutSec 4
  $st | ConvertTo-Json -Depth 6
} catch {
  Write-Host "No respondio /status: $($_.Exception.Message)" -ForegroundColor Yellow
}

Section "Servicio de Windows (NSSM)"
$svc = Get-Service -Name 'ThermalPrintAgent' -ErrorAction SilentlyContinue
if ($svc) {
  $mode = (Get-CimInstance Win32_Service -Filter "Name='ThermalPrintAgent'").StartMode
  Write-Host "Servicio 'ThermalPrintAgent': $($svc.Status) (arranque: $mode)" -ForegroundColor Green
} else {
  Write-Host "No instalado como servicio."
}

Section "Autostart (HKCU\Run)"
$run = Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'ThermalPrintAgent' -ErrorAction SilentlyContinue
if ($run) { Write-Host "Registrado: $($run.ThermalPrintAgent)" -ForegroundColor Green } else { Write-Host "No registrado en HKCU\Run." }

Section "Config ($cfgPath)"
if (Test-Path $cfgPath) { Get-Content $cfgPath -Raw } else { Write-Host "No existe agent.config.json" -ForegroundColor Yellow }

Section "Impresoras instaladas en Windows (para el campo 'os')"
Get-Printer | Select-Object Name, DriverName, PortName | Format-Table -AutoSize
