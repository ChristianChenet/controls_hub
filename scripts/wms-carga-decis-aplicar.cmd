@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\wms-carga-decis.mjs" aplicar > "C:\Control S Hub\logs\wms-carga-decis-aplicar.log" 2>&1
