@echo off
cd /d "C:\Control S Hub"
if not exist "logs" mkdir "logs"
"C:\Control S Hub\tools\cloudflared.exe" tunnel --no-autoupdate --url http://127.0.0.1:8080 1>"C:\Control S Hub\logs\cloudflared-km.log" 2>&1
