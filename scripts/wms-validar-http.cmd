@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\wms-validar-http.mjs" > "C:\Control S Hub\logs\wms-validar-http.log" 2>&1
