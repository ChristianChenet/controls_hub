$ErrorActionPreference = 'Stop'
Set-Location 'C:\Control S Hub'
$serviceConfig = Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Services\ControlSHubBackend\Parameters'
$databaseEntry = @($serviceConfig.AppEnvironmentExtra) | Where-Object { $_ -like 'BANCO_URL=*' } | Select-Object -First 1
if (-not $databaseEntry) { throw 'BANCO_URL do backend nao encontrada.' }
$env:DATABASE_URL = $databaseEntry.Substring('BANCO_URL='.Length)
& 'C:\Program Files\nodejs\node.exe' 'C:\Control S Hub\scripts\extract_alfa_portal_data.mjs' `
  *> 'C:\Control S Hub\alfa_portal_data.log'
exit $LASTEXITCODE
