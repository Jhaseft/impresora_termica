# uninstall-service.ps1 — Detiene y elimina el servicio del agente.
# Requiere administrador (se auto-eleva).
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\uninstall-service.ps1
param(
  [string]$ServiceName = "ThermalPrintAgent"
)

$ErrorActionPreference = 'SilentlyContinue'

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltinRole]::Administrator)
if (-not $isAdmin) {
  Start-Process powershell -Verb RunAs -ArgumentList "-ExecutionPolicy Bypass -File `"$PSCommandPath`" -ServiceName `"$ServiceName`""
  exit
}

$svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if (-not $svc) { Write-Host "El servicio '$ServiceName' no existe." -ForegroundColor Yellow; exit }

# Resolver nssm (PATH o scripts\nssm.exe); si no, usar sc.exe.
$nssm = (Get-Command nssm -ErrorAction SilentlyContinue).Source
if (-not $nssm) { $local = Join-Path $PSScriptRoot 'nssm.exe'; if (Test-Path $local) { $nssm = $local } }

if ($nssm) {
  & $nssm stop $ServiceName
  & $nssm remove $ServiceName confirm
} else {
  sc.exe stop $ServiceName | Out-Null
  sc.exe delete $ServiceName | Out-Null
}
Write-Host "Servicio '$ServiceName' eliminado." -ForegroundColor Green
