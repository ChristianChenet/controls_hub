@echo off
if not exist "C:\Control S Hub\tailscale-cert" mkdir "C:\Control S Hub\tailscale-cert"
"C:\Program Files\Tailscale\tailscale.exe" cert --cert-file "C:\Control S Hub\tailscale-cert\control-s-hub.crt" --key-file "C:\Control S Hub\tailscale-cert\control-s-hub.key" control-s-hub.tailc5ae65.ts.net > "C:\Control S Hub\logs\tailscale-cert.log" 2>&1
