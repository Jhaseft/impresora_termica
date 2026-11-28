# install-service.ps1 — Instala el agente como SERVICIO de Windows con NSSM.
# El servicio corre invisible, arranca con la PC (antes del login) y se reinicia
# solo si se cae. Requiere permisos de administrador (se auto-eleva).
#
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\install-service.ps1
#   opcional:  -ExePath "C:\ruta\ThermalPrintAgent.exe"
param(
  [string]$ExePath = "",
  [string]$ServiceName = "ThermalPrintAgent"
)

$ErrorActionPreference = 'Stop'

# --- Auto-elevar a administrador ---
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltinRole]::Administrator)
if (-not $isAdmin) {
  Write-Host "Elevando a administrador..." -ForegroundColor Yellow
  $argline = "-ExecutionPolicy Bypass -File `"$PSCommandPath`" -ServiceName `"$ServiceName`""
  if ($ExePath) { $argline += " -ExePath `"$ExePath`"" }
  Start-Process powershell -Verb RunAs -ArgumentList $argline
  exit
}

$root = Split-Path -Parent $PSScriptRoot

# --- Resolver el .exe (kit: junto a este script | dev: en dist\) ---
if (-not $ExePath) {
  foreach ($c in @((Join-Path $root 'ThermalPrintAgent.exe'), (Join-Path $root 'dist\ThermalPrintAgent.exe'))) {
    if (Test-Path $c) { $ExePath = $c; break }
  }
}
if (-not $ExePath -or -not (Test-Path $ExePath)) {
  Write-Host "No se encontro ThermalPrintAgent.exe junto a este kit ni en dist\." -ForegroundColor Red
  Write-Host "Copia el .exe a esta carpeta (o compilalo con: npm run build)." -ForegroundColor Yellow
  pause
  exit 1
}
$ExePath = (Resolve-Path $ExePath).Path
$ExeDir = Split-Path -Parent $ExePath
Write-Host "Ejecutable: $ExePath" -ForegroundColor Cyan

# --- Resolver / descargar NSSM ---
function Resolve-Nssm {
  $cmd = Get-Command nssm -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $local = Join-Path $PSScriptRoot 'nssm.exe'
  if (Test-Path $local) { return $local }

  Write-Host "NSSM no encontrado. Descargando de nssm.cc..." -ForegroundColor Yellow
  try {
    $zip = Join-Path $env:TEMP 'nssm.zip'
    $dst = Join-Path $env:TEMP 'nssm_extract'
    Invoke-WebRequest -Uri 'https://nssm.cc/release/nssm-2.24.zip' -OutFile $zip -UseBasicParsing
    if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
    Expand-Archive -Path $zip -DestinationPath $dst -Force
    $arch = if ([Environment]::Is64BitOperatingSystem) { 'win64' } else { 'win32' }
    Copy-Item (Join-Path $dst "nssm-2.24\$arch\nssm.exe") $local -Force
    return $local
  } catch {
    Write-Host "No se pudo descargar NSSM: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Descargalo manual de https://nssm.cc/download y pon nssm.exe en la carpeta scripts\." -ForegroundColor Yellow
    exit 1
  }
}
$nssm = Resolve-Nssm
Write-Host "NSSM: $nssm" -ForegroundColor Cyan

# --- Instalar / reconfigurar el servicio ---
$exists = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($exists) {
  Write-Host "El servicio ya existe; se reconfigura." -ForegroundColor Yellow
  & $nssm stop $ServiceName | Out-Null
} else {
  & $nssm install $ServiceName "$ExePath"
}
& $nssm set $ServiceName AppDirectory "$ExeDir"
& $nssm set $ServiceName Start SERVICE_AUTO_START
& $nssm set $ServiceName DisplayName "Thermal Print Agent"
& $nssm set $ServiceName Description "Agente local de impresion termica ESC/POS (punto de venta)."
# Reinicio automatico si se cae.
& $nssm set $ServiceName AppExit Default Restart
& $nssm start $ServiceName

Start-Sleep -Seconds 1
$svc = Get-Service -Name $ServiceName
Write-Host ""
Write-Host "Servicio '$ServiceName' instalado y $($svc.Status)." -ForegroundColor Green
Write-Host "Arrancara solo con Windows. Verifica con: scripts\info.ps1" -ForegroundColor Green
