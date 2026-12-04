@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\validar-conferencia-http.mjs" > "C:\Control S Hub\logs\validar-conferencia-http.log" 2>&1
