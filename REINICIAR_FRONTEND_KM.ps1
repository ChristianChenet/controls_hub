$ErrorActionPreference = 'Stop'
Restart-Service -Name 'ControlSHubFrontend' -Force
