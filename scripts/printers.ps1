# printers.ps1 — Lista las impresoras instaladas en Windows.
# Copia el valor de "Name" al campo "os" de agent.config.json (modo usb-printer).
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\printers.ps1

Write-Host "Impresoras instaladas (usa el 'Name' exacto en 'os'):" -ForegroundColor Cyan
Get-Printer | Select-Object Name, DriverName, PortName, Shared | Format-Table -AutoSize

Write-Host ""
Write-Host "Ejemplo en agent.config.json:" -ForegroundColor Cyan
Write-Host '  { "name": "venta", "mode": "usb-printer", "os": "PEGA_AQUI_EL_NAME" }'
