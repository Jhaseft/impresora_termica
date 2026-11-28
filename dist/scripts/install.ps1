# Instalador simple de ThermalPrintAgent.
# Copia el .exe + agent.config.json a %LOCALAPPDATA%\ThermalPrintAgent,
# registra autostart (HKCU Run) y lanza el agente.
#
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\install.ps1

$ErrorActionPreference = 'Stop'

$dest = Join-Path $env:LOCALAPPDATA 'ThermalPrintAgent'
$srcDir = Join-Path $PSScriptRoot '..\dist'
$exe = Join-Path $srcDir 'ThermalPrintAgent.exe'
$cfg = Join-Path $srcDir 'agent.config.json'

if (-not (Test-Path $exe)) {
  Write-Host "No se encontro $exe. Corre primero: npm run build" -ForegroundColor Red
  exit 1
}

New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item $exe -Destination $dest -Force
if (Test-Path $cfg) {
  $destCfg = Join-Path $dest 'agent.config.json'
  if (-not (Test-Path $destCfg)) { Copy-Item $cfg -Destination $dest -Force }
}

$destExe = Join-Path $dest 'ThermalPrintAgent.exe'

# Autostart
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
New-ItemProperty -Path $runKey -Name 'ThermalPrintAgent' -Value "`"$destExe`"" -PropertyType String -Force | Out-Null
Write-Host "Autostart registrado." -ForegroundColor Green

# Lanzar
Start-Process -FilePath $destExe
Write-Host "ThermalPrintAgent instalado en $dest y ejecutandose." -ForegroundColor Green
Write-Host "Prueba: curl http://127.0.0.1:9100/status"
