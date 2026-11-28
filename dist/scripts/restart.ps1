# restart.ps1 — Reinicia el agente.
# Si está instalado como servicio, reinicia el servicio (auto-eleva). Si no,
# reinicia el proceso que escucha en el puerto (lo mata y lo vuelve a lanzar).
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\restart.ps1
param(
  [string]$ServiceName = "ThermalPrintAgent"
)

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot

$svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($svc) {
  $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltinRole]::Administrator)
  if (-not $isAdmin) {
    Start-Process powershell -Verb RunAs -ArgumentList "-ExecutionPolicy Bypass -File `"$PSCommandPath`" -ServiceName `"$ServiceName`""
    exit
  }
  Restart-Service -Name $ServiceName -Force
  Write-Host "Servicio '$ServiceName' reiniciado." -ForegroundColor Green
  exit
}

# Sin servicio: reiniciar el proceso del puerto.
$port = 9100
$cfgPath = Join-Path $root 'agent.config.json'
if (Test-Path $cfgPath) { try { $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json; if ($cfg.port) { $port = $cfg.port } } catch {} }

$conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($conn) { Stop-Process -Id $conn[0].OwningProcess -Force; Write-Host "Proceso en el puerto $port detenido." -ForegroundColor Yellow; Start-Sleep -Seconds 1 }

$exe = $null
foreach ($c in @((Join-Path $root 'ThermalPrintAgent.exe'), (Join-Path $root 'dist\ThermalPrintAgent.exe'))) {
  if (Test-Path $c) { $exe = $c; break }
}
if ($exe) {
  Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe) -WindowStyle Hidden
  Write-Host "Agente relanzado desde el .exe." -ForegroundColor Green
} else {
  Start-Process -FilePath 'node' -ArgumentList 'src/index.js' -WorkingDirectory $root -WindowStyle Hidden
  Write-Host "Agente relanzado con node (modo dev)." -ForegroundColor Green
}
